"use server";

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const PROJECT_IDEAS_FILE = "project-ideas.json";
const OBSIDIAN_NOTES_FILE = "obsidian-notes.json";
const CLAUDE_USAGE_LOG_FILE =
  "src/app/molecules/(components)/(treasure-trove)/claude-code-collect/claude-usage-log.json";

// Schema for a single business idea
const BusinessIdeaSchema = z.object({
  title: z.string().describe("Short name of the business idea"),
  summary: z
    .string()
    .describe(
      "Brief description of why this matters, what solution/value it provides."
    ),
  tags: z
    .array(z.string())
    .describe(
      "Relevant tags extracted from the business idea. IE: Sales / Manhwa / AI / Social"
    ),
  exactDescription: z
    .string()
    .describe("Extract exactly what I wrote in my notes about this idea"),
});

const ObsidianExtractionSchema = z.object({
  ideas: z
    .array(BusinessIdeaSchema)
    .describe("Array of business ideas extracted from the notes"),
});

export type BusinessIdea = z.infer<typeof BusinessIdeaSchema>;

export type FileNode = {
  path: string;
  name: string;
  content: string;
};

export type ProcessedFile = {
  path: string;
  name: string;
  status: "success" | "empty" | "error";
  ideas: BusinessIdea[];
  error?: string;
};

type ObsidianNoteStatus = {
  obsidianPath: string;
  obsidianTitle: string;
  completionStatus: "No Ideas" | "Ideas Found" | "Error" | null;
  numIdeasFound: number | null;
};

type ProjectIdea = {
  id: string;
  title: string;
  description: string;
  exactDescription: string;
  tags: string[];
  obsidianFilepath: string | null;
  obsidianTitle: string | null;
  completedAt: string | null;
  startedAt: string | null;
  createdAt: string;
};

const BUSINESS_IDEA_SCHEMA = {
  type: "object" as const,
  properties: {
    title: {
      type: "string",
      description: "Short name of the business idea",
    },
    summary: {
      type: "string",
      description: "A brief summary of the business idea",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description:
        "Relevant tags extracted from the business idea. IE: Sales / Manhwa / AI / Social",
    },
    exactDescription: {
      type: "string",
      description:
        "Extract exactly what was written in the notes about this idea",
    },
  },
  required: ["title", "summary", "tags", "exactDescription"],
};

const OUTPUT_SCHEMA = {
  type: "object" as const,
  properties: {
    ideas: {
      type: "array",
      items: BUSINESS_IDEA_SCHEMA,
      description: "Array of business ideas extracted from the notes",
    },
  },
  required: ["ideas"],
};

function buildPrompt(content: string): string {
  return `
  1. First read the markdown note that I took and see if it is about business ideas.

  2a. If it is NOT about business ideas, startup projects, programming projects, any idea etc, return an empty array.

  2b. If it IS a project idea:  Analyze the Obsidian note and extract ALL business ideas. For each idea found, extract the title, summary, relevant tags, and the exact description as written in the notes.

Content to analyze:
---
${content}
---

Extract all business ideas found in these notes. IMPORTANT: Many are likely not about business ideas at all so you MUST ignore them by returning an empty array.`;
}

function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Reset JSON files used by Treasure Trove + Claude usage tracking to empty arrays
export async function resetJsonFiles(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    // Use process.cwd() which points to the app root (apps/web) in Next.js
    // This is consistent with how other functions in this file work
    const obsidianNotesPath = join(process.cwd(), OBSIDIAN_NOTES_FILE);
    const claudeUsageLogPath = join(process.cwd(), CLAUDE_USAGE_LOG_FILE);

    await Promise.all([
      writeFile(obsidianNotesPath, "[]", "utf-8"),
      writeFile(claudeUsageLogPath, "[]", "utf-8"),
    ]);

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to reset files",
    };
  }
}

async function collectAllFiles(dirPath: string): Promise<FileNode[]> {
  const files: FileNode[] = [];
  const entries = await readdir(dirPath);
  const sortedEntries = entries.sort();

  for (const entry of sortedEntries) {
    const fullPath = join(dirPath, entry);
    const stats = await stat(fullPath);

    if (stats.isDirectory()) {
      const subFiles = await collectAllFiles(fullPath);
      files.push(...subFiles);
    } else if (entry.endsWith(".md")) {
      const content = await readFile(fullPath, "utf-8");
      files.push({
        path: fullPath,
        name: entry,
        content,
      });
    }
  }

  return files;
}

export type LoadFilesResult = {
  files: FileNode[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
};

export async function loadMarkdownFiles(
  dirPath: string,
  page = 0,
  pageSize = 10
): Promise<LoadFilesResult> {
  const allFiles = await collectAllFiles(dirPath);
  const start = page * pageSize;
  const end = start + pageSize;
  const files = allFiles.slice(start, end);

  return {
    files,
    total: allFiles.length,
    page,
    pageSize,
    hasMore: end < allFiles.length,
  };
}

async function loadObsidianNotes(): Promise<ObsidianNoteStatus[]> {
  const filePath = join(process.cwd(), OBSIDIAN_NOTES_FILE);
  try {
    const content = await readFile(filePath, "utf-8");
    return JSON.parse(content) as ObsidianNoteStatus[];
  } catch {
    return [];
  }
}

async function appendObsidianNoteStatus(
  noteStatus: ObsidianNoteStatus
): Promise<void> {
  const filePath = join(process.cwd(), OBSIDIAN_NOTES_FILE);
  const existingNotes = await loadObsidianNotes();

  const existingIndex = existingNotes.findIndex(
    (n) => n.obsidianPath === noteStatus.obsidianPath
  );

  if (existingIndex >= 0) {
    existingNotes[existingIndex] = noteStatus;
  } else {
    existingNotes.push(noteStatus);
  }

  await writeFile(filePath, JSON.stringify(existingNotes, null, 2), "utf-8");
}

async function loadExistingProjectIdeas(): Promise<ProjectIdea[]> {
  const filePath = join(process.cwd(), PROJECT_IDEAS_FILE);
  try {
    const content = await readFile(filePath, "utf-8");
    return JSON.parse(content) as ProjectIdea[];
  } catch {
    return [];
  }
}

type SaveIdeaInput = {
  title: string;
  summary: string;
  exactDescription: string;
  tags: string[];
  obsidianFilepath: string;
  obsidianTitle: string;
};

async function appendProjectIdeas(
  ideas: SaveIdeaInput[]
): Promise<{ success: boolean; count: number; filePath: string }> {
  const filePath = join(process.cwd(), PROJECT_IDEAS_FILE);
  const existingIdeas = await loadExistingProjectIdeas();

  const newProjectIdeas: ProjectIdea[] = ideas.map((idea) => ({
    id: generateUUID(),
    title: idea.title,
    description: idea.summary,
    exactDescription: idea.exactDescription,
    tags: idea.tags,
    obsidianFilepath: idea.obsidianFilepath,
    obsidianTitle: idea.obsidianTitle,
    completedAt: null,
    startedAt: null,
    createdAt: new Date().toISOString(),
  }));

  const allIdeas = [...existingIdeas, ...newProjectIdeas];
  await writeFile(filePath, JSON.stringify(allIdeas, null, 2), "utf-8");

  return {
    success: true,
    count: newProjectIdeas.length,
    filePath,
  };
}

export async function extractIdeasFromFile(
  filePath: string,
  fileName: string,
  content: string
): Promise<ProcessedFile> {
  try {
    const result = query({
      prompt: buildPrompt(content),
      options: {
        outputFormat: {
          type: "json_schema",
          schema: OUTPUT_SCHEMA,
        },
      },
    });

    for await (const message of result) {
      if (message.type === "result") {
        if (message.subtype === "success" && message.structured_output) {
          const parseResult = ObsidianExtractionSchema.safeParse(
            message.structured_output
          );

          if (!parseResult.success) {
            await appendObsidianNoteStatus({
              obsidianPath: filePath,
              obsidianTitle: fileName,
              completionStatus: "Error",
              numIdeasFound: null,
            });

            return {
              path: filePath,
              name: fileName,
              status: "error",
              ideas: [],
              error: `Validation error: ${parseResult.error.message}`,
            };
          }

          const ideas = parseResult.data.ideas;
          const hasIdeas = ideas.length > 0;

          await appendObsidianNoteStatus({
            obsidianPath: filePath,
            obsidianTitle: fileName,
            completionStatus: hasIdeas ? "Ideas Found" : "No Ideas",
            numIdeasFound: hasIdeas ? ideas.length : 0,
          });

          if (hasIdeas) {
            await appendProjectIdeas(
              ideas.map((idea) => ({
                title: idea.title,
                summary: idea.summary,
                exactDescription: idea.exactDescription,
                tags: idea.tags,
                obsidianFilepath: filePath,
                obsidianTitle: fileName,
              }))
            );
          }

          return {
            path: filePath,
            name: fileName,
            status: hasIdeas ? "success" : "empty",
            ideas,
          };
        }

        await appendObsidianNoteStatus({
          obsidianPath: filePath,
          obsidianTitle: fileName,
          completionStatus: "Error",
          numIdeasFound: null,
        });

        return {
          path: filePath,
          name: fileName,
          status: "error",
          ideas: [],
          error: `Agent error: ${message.subtype}`,
        };
      }
    }

    await appendObsidianNoteStatus({
      obsidianPath: filePath,
      obsidianTitle: fileName,
      completionStatus: "Error",
      numIdeasFound: null,
    });

    return {
      path: filePath,
      name: fileName,
      status: "error",
      ideas: [],
      error: "No structured output returned",
    };
  } catch (error) {
    await appendObsidianNoteStatus({
      obsidianPath: filePath,
      obsidianTitle: fileName,
      completionStatus: "Error",
      numIdeasFound: null,
    });

    return {
      path: filePath,
      name: fileName,
      status: "error",
      ideas: [],
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export async function loadProjectIdeas(): Promise<{
  success: boolean;
  ideas: ProjectIdea[];
  error?: string;
}> {
  const filePath = join(process.cwd(), PROJECT_IDEAS_FILE);

  try {
    const content = await readFile(filePath, "utf-8");
    const ideas = JSON.parse(content) as ProjectIdea[];
    return { success: true, ideas };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { success: true, ideas: [] };
    }
    return {
      success: false,
      ideas: [],
      error: error instanceof Error ? error.message : "Failed to read file",
    };
  }
}

export async function pushIdeasToDatabase(
  ideas: ProjectIdea[]
): Promise<{ success: boolean; count: number; error?: string }> {
  const { projectIdeasRouter } = await import(
    "@product/api/routers/project-ideas"
  );

  try {
    if (ideas.length === 0) {
      return { success: true, count: 0 };
    }

    let successCount = 0;
    for (const idea of ideas) {
      await projectIdeasRouter.create.handler({
        input: {
          title: idea.title,
          description: idea.description,
          exactDescription: idea.exactDescription,
          tags: idea.tags,
          obsidianFilepath: idea.obsidianFilepath,
          obsidianTitle: idea.obsidianTitle,
        },
        context: {},
      });
      successCount++;
    }

    return { success: true, count: successCount };
  } catch (error) {
    return {
      success: false,
      count: 0,
      error: error instanceof Error ? error.message : "Failed to insert",
    };
  }
}
