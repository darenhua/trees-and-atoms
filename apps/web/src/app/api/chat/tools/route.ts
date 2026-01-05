import { google } from "@ai-sdk/google";
import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { convertToModelMessages, streamText, tool, type UIMessage } from "ai";
import { and, eq, ilike, isNotNull, or } from "drizzle-orm";
import { z } from "zod";

export const maxDuration = 60;

// Helper to build hierarchical markdown from flat problem list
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

// Get the first project idea (for now)
async function getFirstProjectIdea() {
  const result = await db
    .select()
    .from(projectIdeas)
    .where(isNotNull(projectIdeas.startedAt))
    .limit(1);
  return result[0] ?? null;
}

export async function POST(req: Request) {
  const {
    messages,
    system,
  }: {
    messages: UIMessage[];
    system?: string;
  } = await req.json();

  const result = streamText({
    model: google("gemini-2.0-flash"),
    system:
      system ||
      `You are a helpful assistant that manages a problem tree for project planning.

You have tools to:
- get_overview: View the entire problem hierarchy as markdown
- get_id: Search for problems by fuzzy title match
- add_node: Create a new problem under a parent node
- update_edge: Move a problem to a different parent
- propose_description_update: Propose a diff-style update to the project description

When making changes, always confirm success and show the updated state.
Use get_overview first to understand the current structure before making modifications.

Legend for problem status: [ ] = pending, [~] = in progress, [x] = completed`,
    messages: await convertToModelMessages(messages),
    maxSteps: 10,
    tools: {
      get_overview: tool({
        description:
          "Get a hierarchical markdown overview of all problems in the current project. Shows the tree structure with status indicators.",
        inputSchema: z.object({}),
        execute: async () => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found" };
          }

          const problemList = await db
            .select()
            .from(problems)
            .where(eq(problems.projectIdeaId, project.id));

          const markdown = buildHierarchyMarkdown(problemList, project.title);
          return {
            projectId: project.id,
            projectTitle: project.title,
            problemCount: problemList.length,
            hierarchy: markdown,
          };
        },
      }),

      get_id: tool({
        description:
          "Search for problems by fuzzy title match. Returns matching problem IDs and titles. Useful before add_node or update_edge to find the correct ID.",
        inputSchema: z.object({
          query: z
            .string()
            .describe("Search query to fuzzy match against problem titles"),
        }),
        execute: async ({ query }) => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found", matches: [] };
          }

          // Simple fuzzy: split query into words and match any
          const words = query.toLowerCase().split(/\s+/).filter(Boolean);
          const conditions = words.map((w) => ilike(problems.title, `%${w}%`));

          const matches = await db
            .select({
              id: problems.id,
              title: problems.title,
              parentProblemId: problems.parentProblemId,
            })
            .from(problems)
            .where(
              and(eq(problems.projectIdeaId, project.id), or(...conditions))
            );

          return {
            query,
            matches: matches.map((m) => ({
              id: m.id,
              shortId: m.id.slice(0, 8),
              title: m.title,
              hasParent: m.parentProblemId !== null,
            })),
          };
        },
      }),

      add_node: tool({
        description:
          "Create a new problem node. Can be a root problem (no parent) or a child of an existing problem.",
        inputSchema: z.object({
          title: z.string().describe("Title of the new problem"),
          description: z
            .string()
            .describe("Description of what needs to be done"),
          parentProblemId: z
            .string()
            .uuid()
            .optional()
            .describe(
              "UUID of the parent problem. Omit for root-level problems."
            ),
        }),
        execute: async ({ title, description, parentProblemId }) => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found" };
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
                error: `Parent problem ${parentProblemId} not found in this project`,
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
            success: true,
            created: {
              id: created.id,
              shortId: created.id.slice(0, 8),
              title: created.title,
              description: created.description,
              parentProblemId: created.parentProblemId,
            },
          };
        },
      }),

      update_edge: tool({
        description:
          "Move a problem to a different parent. Use this to reorganize the tree structure.",
        inputSchema: z.object({
          problemId: z.string().uuid().describe("UUID of the problem to move"),
          newParentProblemId: z
            .string()
            .uuid()
            .nullable()
            .describe(
              "UUID of the new parent problem, or null to make it a root problem"
            ),
        }),
        execute: async ({ problemId, newParentProblemId }) => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found" };
          }

          // Check problem exists
          const existing = await db
            .select()
            .from(problems)
            .where(
              and(
                eq(problems.id, problemId),
                eq(problems.projectIdeaId, project.id)
              )
            )
            .limit(1);

          if (existing.length === 0) {
            return { error: `Problem ${problemId} not found` };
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
              return { error: `New parent ${newParentProblemId} not found` };
            }

            // Prevent cycles: new parent can't be a descendant of this node
            // Simple check: walk up from newParentProblemId
            let current = newParentProblemId;
            const visited = new Set<string>();
            while (current) {
              if (current === problemId) {
                return {
                  error:
                    "Cannot move a problem under its own descendant (would create cycle)",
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
            success: true,
            updated: {
              id: updated.id,
              shortId: updated.id.slice(0, 8),
              title: updated.title,
              oldParentId: existing[0].parentProblemId,
              newParentId: updated.parentProblemId,
            },
          };
        },
      }),

      propose_description_update: tool({
        description: `Propose a diff-style update to the project description. Instead of replacing the entire description, you specify blocks to insert at specific locations. The update is NOT applied automatically - it returns a preview that needs user approval.

Use this for incremental updates like adding new sections, appending details, or inserting clarifications.`,
        inputSchema: z.object({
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
        }),
        execute: async ({ operations }) => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found" };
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
                  errors.push(
                    `Anchor not found: "${op.anchor.slice(0, 30)}..."`
                  );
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
                  errors.push(
                    `Anchor not found: "${op.anchor.slice(0, 30)}..."`
                  );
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

          // Return preview without applying
          return {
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
          };
        },
      }),

      apply_description_update: tool({
        description:
          "Apply a previously proposed description update. Only use after propose_description_update.",
        inputSchema: z.object({
          projectId: z.string().uuid().describe("Project ID to update"),
          newDescription: z
            .string()
            .describe("The new description content to apply"),
        }),
        execute: async ({ projectId, newDescription }) => {
          const [updated] = await db
            .update(projectIdeas)
            .set({ description: newDescription })
            .where(eq(projectIdeas.id, projectId))
            .returning();

          if (!updated) {
            return { error: `Project ${projectId} not found` };
          }

          return {
            success: true,
            projectId: updated.id,
            projectTitle: updated.title,
            newDescriptionLength: updated.description.length,
          };
        },
      }),

      get_project_description: tool({
        description:
          "Get the current project description. Useful before proposing updates.",
        inputSchema: z.object({}),
        execute: async () => {
          const project = await getFirstProjectIdea();
          if (!project) {
            return { error: "No started project found" };
          }

          return {
            projectId: project.id,
            projectTitle: project.title,
            description: project.description,
            exactDescription: project.exactDescription,
          };
        },
      }),
    },
  });

  return result.toUIMessageStreamResponse();
}
