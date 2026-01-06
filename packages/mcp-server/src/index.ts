#!/usr/bin/env bun
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { and, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";

const server = new McpServer({
  name: "problem-tree-server",
  version: "1.0.0",
});

async function getProjectById(projectId: string) {
  const result = await db
    .select()
    .from(projectIdeas)
    .where(eq(projectIdeas.id, projectId))
    .limit(1);
  return result[0] ?? null;
}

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

// Tool: get_overview
server.tool(
  "get_overview",
  "Get a hierarchical markdown overview of all problems in the specified project. Shows the tree structure with status indicators: [ ] = pending, [~] = in progress, [x] = completed.",
  {
    projectId: z
      .string()
      .uuid()
      .describe("UUID of the project to get overview for"),
  },
  async ({ projectId }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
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

// Tool: get_id
server.tool(
  "get_id",
  "Search for problems by fuzzy title match. Returns matching problem IDs and titles. Useful before add_node or update_edge to find the correct ID.",
  {
    projectId: z.string().uuid().describe("UUID of the project to search in"),
    query: z
      .string()
      .describe("Search query to fuzzy match against problem titles"),
  },
  async ({ projectId, query }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              error: `Project ${projectId} not found`,
              matches: [],
            }),
          },
        ],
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

// Tool: add_node
server.tool(
  "add_node",
  "Create a new problem node. Can be a root problem (no parent) or a child of an existing problem.",
  {
    projectId: z
      .string()
      .uuid()
      .describe("UUID of the project to add the problem to"),
    title: z.string().describe("Title of the new problem"),
    description: z.string().describe("Description of what needs to be done"),
    parentProblemId: z
      .string()
      .uuid()
      .optional()
      .describe("UUID of the parent problem. Omit for root-level problems."),
  },
  async ({ projectId, title, description, parentProblemId }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
        isError: true,
      };
    }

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

// Tool: update_edge
server.tool(
  "update_edge",
  "Move a problem to a different parent. Use this to reorganize the tree structure.",
  {
    projectId: z
      .string()
      .uuid()
      .describe("UUID of the project containing the problem"),
    problemId: z.string().uuid().describe("UUID of the problem to move"),
    newParentProblemId: z
      .string()
      .uuid()
      .nullable()
      .describe(
        "UUID of the new parent problem, or null to make it a root problem"
      ),
  },
  async ({ projectId, problemId, newParentProblemId }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
        isError: true,
      };
    }

    const existing = await db
      .select()
      .from(problems)
      .where(
        and(eq(problems.id, problemId), eq(problems.projectIdeaId, project.id))
      )
      .limit(1);

    if (existing.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Problem ${problemId} not found` }),
          },
        ],
        isError: true,
      };
    }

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
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: `New parent ${newParentProblemId} not found`,
              }),
            },
          ],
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
                  error:
                    "Cannot move a problem under its own descendant (would create cycle)",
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

// Tool: get_project_description
server.tool(
  "get_project_description",
  "Get the project description. Useful before proposing updates.",
  {
    projectId: z
      .string()
      .uuid()
      .describe("UUID of the project to get description for"),
  },
  async ({ projectId }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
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
            exactDescription: project.exactDescription,
          }),
        },
      ],
    };
  }
);

// Tool: propose_description_update
server.tool(
  "propose_description_update",
  `Propose a diff-style update to the project description. Instead of replacing the entire description, you specify blocks to insert at specific locations. The update is NOT applied automatically - it returns a preview that needs user approval.

Use this for incremental updates like adding new sections, appending details, or inserting clarifications.`,
  {
    projectId: z
      .string()
      .uuid()
      .describe("UUID of the project to update description for"),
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
  async ({ projectId, operations }) => {
    const project = await getProjectById(projectId);
    if (!project) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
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

// Tool: apply_description_update
server.tool(
  "apply_description_update",
  "Apply a previously proposed description update. Only use after propose_description_update.",
  {
    projectId: z.string().uuid().describe("Project ID to update"),
    newDescription: z.string().describe("The new description content to apply"),
  },
  async ({ projectId, newDescription }) => {
    const [updated] = await db
      .update(projectIdeas)
      .set({ description: newDescription })
      .where(eq(projectIdeas.id, projectId))
      .returning();

    if (!updated) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Project ${projectId} not found` }),
          },
        ],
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

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Problem Tree MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
