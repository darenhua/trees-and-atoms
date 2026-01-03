"use server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const PROJECT_IDEAS_FILE = "project-ideas.json";
const OBSIDIAN_NOTES_FILE = "obsidian-notes.json";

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

export async function loadObsidianNotesFromJson(): Promise<{
  success: boolean;
  notes: ObsidianNoteStatus[];
  error?: string;
}> {
  const filePath = join(process.cwd(), OBSIDIAN_NOTES_FILE);

  try {
    const content = await readFile(filePath, "utf-8");
    const notes = JSON.parse(content) as ObsidianNoteStatus[];
    return { success: true, notes };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { success: true, notes: [] };
    }
    return {
      success: false,
      notes: [],
      error: error instanceof Error ? error.message : "Failed to read file",
    };
  }
}

export async function loadProjectIdeasFromJson(): Promise<{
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
