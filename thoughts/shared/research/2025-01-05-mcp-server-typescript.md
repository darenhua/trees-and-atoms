# Building an MCP Server in TypeScript

## Overview

The Model Context Protocol (MCP) SDK (`@modelcontextprotocol/sdk`) provides a high-level API for creating MCP servers that expose tools, resources, and prompts to AI clients. This document covers how to build an MCP server that exposes the problem tree management tools from `apps/web/src/app/api/chat/tools/route.ts`.

## Installation

```bash
bun add @modelcontextprotocol/sdk zod
```

## Core Concepts

### McpServer Class

The `McpServer` class is the high-level API for creating MCP servers:

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({
  name: "problem-tree-server",
  version: "1.0.0",
});
```

### Transports

MCP supports multiple transports:

- **StdioServerTransport**: For CLI tools communicating via stdin/stdout
- **StreamableHTTPServerTransport**: For HTTP-based servers

For a CLI MCP server, use stdio:

```typescript
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const transport = new StdioServerTransport();
await server.connect(transport);
```

### Registering Tools

Use `server.registerTool()` with three arguments:

1. **name**: Tool identifier (string)
2. **config**: Object with `description`, `inputSchema`, and optionally `outputSchema`
3. **callback**: Async function that executes the tool

```typescript
import { z } from "zod";

server.registerTool(
  "tool_name",
  {
    description: "What this tool does",
    inputSchema: {
      param1: z.string().describe("Parameter description"),
      param2: z.number().optional().describe("Optional parameter"),
    },
  },
  async ({ param1, param2 }) => {
    // Tool implementation
    return {
      content: [
        {
          type: "text",
          text: "Result text",
        },
      ],
    };
  }
);
```

### Tool Return Format

Tools must return a `CallToolResult` object:

```typescript
interface CallToolResult {
  content: Array<{
    type: "text" | "image" | "resource";
    text?: string;
    data?: string; // base64 for images
    mimeType?: string;
  }>;
  isError?: boolean;
  structuredContent?: object; // When using outputSchema
}
```

## Converting Existing Tools

### Source Tools (from route.ts)

The existing tools use the Vercel AI SDK `tool()` helper:

| Tool | Purpose |
|------|---------|
| `get_overview` | Get hierarchical markdown of all problems |
| `get_id` | Search problems by fuzzy title match |
| `add_node` | Create a new problem node |
| `update_edge` | Move a problem to a different parent |
| `propose_description_update` | Propose diff-style update to project description |
| `apply_description_update` | Apply a previously proposed description update |
| `get_project_description` | Get current project description |

### MCP Server Implementation

```typescript
#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { and, eq, ilike, isNotNull, or } from "drizzle-orm";

const server = new McpServer({
  name: "problem-tree-server",
  version: "1.0.0",
});

// Helper to get first started project
async function getFirstProjectIdea() {
  const result = await db
    .select()
    .from(projectIdeas)
    .where(isNotNull(projectIdeas.startedAt))
    .limit(1);
  return result[0] ?? null;
}

// Helper to build hierarchical markdown
function buildHierarchyMarkdown(
  problemList: Array<{
    id: string;
    title: string;
    description: string;
    parentProblemId: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
  }>,
  projectTitle: string
): string {
  const byParent = new Map<string | null, typeof problemList>();
  for (const p of problemList) {
    const key = p.parentProblemId;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(p);
  }

  function renderNode(node: (typeof problemList)[0], depth: number): string {
    const indent = "  ".repeat(depth);
    const status = node.completedAt ? "[x]" : node.startedAt ? "[~]" : "[ ]";
    const children = byParent.get(node.id) || [];
    const childLines = children.map((c) => renderNode(c, depth + 1)).join("\n");
    const shortId = node.id.slice(0, 8);
    return `${indent}- ${status} **${node.title}** (id: ${shortId})\n${indent}  ${node.description}${childLines ? `\n${childLines}` : ""}`;
  }

  const roots = byParent.get(null) || [];
  const tree = roots.map((r) => renderNode(r, 1)).join("\n");
  return `# ${projectTitle}\n\n${tree || "(no problems yet)"}`;
}

// ============================================
// TOOL: get_overview
// ============================================
server.registerTool(
  "get_overview",
  {
    description:
      "Get a hierarchical markdown overview of all problems in the current project. Shows the tree structure with status indicators: [ ] = pending, [~] = in progress, [x] = completed.",
    inputSchema: {},
  },
  async () => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found" }) }],
        isError: true,
      };
    }

    const problemList = await db
      .select()
      .from(problems)
      .where(eq(problems.projectIdeaId, project.id));

    const markdown = buildHierarchyMarkdown(problemList, project.title);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            projectId: project.id,
            projectTitle: project.title,
            problemCount: problemList.length,
            hierarchy: markdown,
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: get_id
// ============================================
server.registerTool(
  "get_id",
  {
    description:
      "Search for problems by fuzzy title match. Returns matching problem IDs and titles. Useful before add_node or update_edge to find the correct ID.",
    inputSchema: {
      query: z.string().describe("Search query to fuzzy match against problem titles"),
    },
  },
  async ({ query }) => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found", matches: [] }) }],
        isError: true,
      };
    }

    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const conditions = words.map((w) => ilike(problems.title, `%${w}%`));

    const matches = await db
      .select({
        id: problems.id,
        title: problems.title,
        parentProblemId: problems.parentProblemId,
      })
      .from(problems)
      .where(and(eq(problems.projectIdeaId, project.id), or(...conditions)));

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            query,
            matches: matches.map((m) => ({
              id: m.id,
              shortId: m.id.slice(0, 8),
              title: m.title,
              hasParent: m.parentProblemId !== null,
            })),
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: add_node
// ============================================
server.registerTool(
  "add_node",
  {
    description:
      "Create a new problem node. Can be a root problem (no parent) or a child of an existing problem.",
    inputSchema: {
      title: z.string().describe("Title of the new problem"),
      description: z.string().describe("Description of what needs to be done"),
      parentProblemId: z
        .string()
        .uuid()
        .optional()
        .describe("UUID of the parent problem. Omit for root-level problems."),
    },
  },
  async ({ title, description, parentProblemId }) => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found" }) }],
        isError: true,
      };
    }

    // Verify parent exists if provided
    if (parentProblemId) {
      const parent = await db
        .select({ id: problems.id })
        .from(problems)
        .where(
          and(
            eq(problems.id, parentProblemId),
            eq(problems.projectIdeaId, project.id)
          )
        )
        .limit(1);

      if (parent.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: `Parent problem ${parentProblemId} not found in this project`,
              }),
            },
          ],
          isError: true,
        };
      }
    }

    const [created] = await db
      .insert(problems)
      .values({
        projectIdeaId: project.id,
        title,
        description,
        parentProblemId: parentProblemId ?? null,
      })
      .returning();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            success: true,
            created: {
              id: created.id,
              shortId: created.id.slice(0, 8),
              title: created.title,
              description: created.description,
              parentProblemId: created.parentProblemId,
            },
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: update_edge
// ============================================
server.registerTool(
  "update_edge",
  {
    description:
      "Move a problem to a different parent. Use this to reorganize the tree structure.",
    inputSchema: {
      problemId: z.string().uuid().describe("UUID of the problem to move"),
      newParentProblemId: z
        .string()
        .uuid()
        .nullable()
        .describe("UUID of the new parent problem, or null to make it a root problem"),
    },
  },
  async ({ problemId, newParentProblemId }) => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found" }) }],
        isError: true,
      };
    }

    // Check problem exists
    const existing = await db
      .select()
      .from(problems)
      .where(
        and(eq(problems.id, problemId), eq(problems.projectIdeaId, project.id))
      )
      .limit(1);

    if (existing.length === 0) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: `Problem ${problemId} not found` }) }],
        isError: true,
      };
    }

    // Check new parent exists if provided
    if (newParentProblemId) {
      const parent = await db
        .select({ id: problems.id })
        .from(problems)
        .where(
          and(
            eq(problems.id, newParentProblemId),
            eq(problems.projectIdeaId, project.id)
          )
        )
        .limit(1);

      if (parent.length === 0) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: `New parent ${newParentProblemId} not found` }) }],
          isError: true,
        };
      }

      // Prevent cycles
      let current: string | null = newParentProblemId;
      const visited = new Set<string>();
      while (current) {
        if (current === problemId) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  error: "Cannot move a problem under its own descendant (would create cycle)",
                }),
              },
            ],
            isError: true,
          };
        }
        if (visited.has(current)) break;
        visited.add(current);
        const [node] = await db
          .select({ parentProblemId: problems.parentProblemId })
          .from(problems)
          .where(eq(problems.id, current))
          .limit(1);
        current = node?.parentProblemId ?? null;
      }
    }

    const [updated] = await db
      .update(problems)
      .set({ parentProblemId: newParentProblemId })
      .where(eq(problems.id, problemId))
      .returning();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            success: true,
            updated: {
              id: updated.id,
              shortId: updated.id.slice(0, 8),
              title: updated.title,
              oldParentId: existing[0].parentProblemId,
              newParentId: updated.parentProblemId,
            },
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: get_project_description
// ============================================
server.registerTool(
  "get_project_description",
  {
    description: "Get the current project description. Useful before proposing updates.",
    inputSchema: {},
  },
  async () => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found" }) }],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            projectId: project.id,
            projectTitle: project.title,
            description: project.description,
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: propose_description_update
// ============================================
server.registerTool(
  "propose_description_update",
  {
    description: `Propose a diff-style update to the project description. Instead of replacing the entire description, you specify blocks to insert at specific locations. The update is NOT applied automatically - it returns a preview that needs user approval.

Use this for incremental updates like adding new sections, appending details, or inserting clarifications.`,
    inputSchema: {
      operations: z
        .array(
          z.object({
            type: z
              .enum(["insert_after", "insert_before", "append", "prepend"])
              .describe("Type of insertion operation"),
            anchor: z
              .string()
              .optional()
              .describe(
                "Text to search for as anchor point (for insert_after/insert_before). Should be unique in the description."
              ),
            content: z.string().describe("Content to insert"),
          })
        )
        .describe("List of operations to apply to the description"),
    },
  },
  async ({ operations }) => {
    const project = await getFirstProjectIdea();
    if (!project) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: "No started project found" }) }],
        isError: true,
      };
    }

    let newDescription = project.description;
    const appliedOps: string[] = [];
    const errors: string[] = [];

    for (const op of operations) {
      switch (op.type) {
        case "append":
          newDescription = `${newDescription}\n\n${op.content}`;
          appliedOps.push(`Appended: "${op.content.slice(0, 50)}..."`);
          break;
        case "prepend":
          newDescription = `${op.content}\n\n${newDescription}`;
          appliedOps.push(`Prepended: "${op.content.slice(0, 50)}..."`);
          break;
        case "insert_after":
          if (!op.anchor) {
            errors.push("insert_after requires an anchor");
            break;
          }
          if (!newDescription.includes(op.anchor)) {
            errors.push(`Anchor not found: "${op.anchor.slice(0, 30)}..."`);
            break;
          }
          newDescription = newDescription.replace(
            op.anchor,
            `${op.anchor}\n${op.content}`
          );
          appliedOps.push(
            `Inserted after "${op.anchor.slice(0, 30)}...": "${op.content.slice(0, 50)}..."`
          );
          break;
        case "insert_before":
          if (!op.anchor) {
            errors.push("insert_before requires an anchor");
            break;
          }
          if (!newDescription.includes(op.anchor)) {
            errors.push(`Anchor not found: "${op.anchor.slice(0, 30)}..."`);
            break;
          }
          newDescription = newDescription.replace(
            op.anchor,
            `${op.content}\n${op.anchor}`
          );
          appliedOps.push(
            `Inserted before "${op.anchor.slice(0, 30)}...": "${op.content.slice(0, 50)}..."`
          );
          break;
      }
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            projectId: project.id,
            projectTitle: project.title,
            preview: {
              originalDescription: project.description,
              proposedDescription: newDescription,
              appliedOperations: appliedOps,
              errors: errors.length > 0 ? errors : undefined,
            },
            instruction:
              "This is a PREVIEW. Use apply_description_update with the projectId and proposedDescription to apply these changes.",
          }),
        },
      ],
    };
  }
);

// ============================================
// TOOL: apply_description_update
// ============================================
server.registerTool(
  "apply_description_update",
  {
    description:
      "Apply a previously proposed description update. Only use after propose_description_update.",
    inputSchema: {
      projectId: z.string().uuid().describe("Project ID to update"),
      newDescription: z.string().describe("The new description content to apply"),
    },
  },
  async ({ projectId, newDescription }) => {
    const [updated] = await db
      .update(projectIdeas)
      .set({ description: newDescription })
      .where(eq(projectIdeas.id, projectId))
      .returning();

    if (!updated) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: `Project ${projectId} not found` }) }],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            success: true,
            projectId: updated.id,
            projectTitle: updated.title,
            newDescriptionLength: updated.description.length,
          }),
        },
      ],
    };
  }
);

// ============================================
// MAIN
// ============================================
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Problem Tree MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
```

## Key Differences from Vercel AI SDK

| Aspect | Vercel AI SDK | MCP SDK |
|--------|---------------|---------|
| Schema format | `z.object({...})` | Raw shape `{ key: z.string() }` |
| Return type | Direct object | `{ content: [{ type: "text", text: "..." }] }` |
| Error handling | Return `{ error: "..." }` | Return with `isError: true` |
| Transport | HTTP (Next.js route) | stdio, HTTP, or custom |

## Running the Server

### As a standalone CLI

```bash
# Make executable
chmod +x ./mcp-server.ts

# Run
bun run ./mcp-server.ts
```

### Configuring in Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "problem-tree": {
      "command": "bun",
      "args": ["run", "/path/to/mcp-server.ts"],
      "env": {
        "DATABASE_URL": "your-database-url"
      }
    }
  }
}
```

## Environment Variables

The MCP server needs access to the same database as the web app. Ensure `DATABASE_URL` is available in the environment where the server runs.

## Advanced Features

### Structured Output

For machine-readable responses, use `outputSchema`:

```typescript
server.registerTool(
  "get_weather",
  {
    description: "Get weather info",
    inputSchema: { city: z.string() },
    outputSchema: {
      temperature: z.number(),
      conditions: z.string(),
    },
  },
  async ({ city }) => {
    const data = { temperature: 72, conditions: "sunny" };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: data,
    };
  }
);
```

### Logging Messages

Send progress updates to the client:

```typescript
await server.sendLoggingMessage(
  { level: "info", data: "Processing..." },
  extra.sessionId
);
```

### Tool Annotations

Add hints about tool behavior:

```typescript
server.registerTool(
  "read_data",
  {
    description: "Read data",
    inputSchema: {},
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
    },
  },
  async () => { /* ... */ }
);
```

## References

- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [MCP Specification](https://spec.modelcontextprotocol.io/)
- Package: `@modelcontextprotocol/sdk@1.25.1`
