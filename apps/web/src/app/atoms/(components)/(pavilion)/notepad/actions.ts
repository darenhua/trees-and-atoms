"use server";

import { db } from "@product/db";
import { projectIdeas } from "@product/db/schema/index";
import { eq } from "drizzle-orm";

export interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  exactDescription: string;
  tags: string[];
  obsidianFilepath: string | null;
  obsidianTitle: string | null;
  completedAt: Date | null;
  startedAt: Date | null;
  createdAt: Date;
}

export async function getProjectIdea(id: string): Promise<ProjectIdea | null> {
  const results = await db
    .select()
    .from(projectIdeas)
    .where(eq(projectIdeas.id, id))
    .limit(1);
  return results[0] ?? null;
}

export async function getFirstProjectIdea(): Promise<ProjectIdea | null> {
  const results = await db.select().from(projectIdeas).limit(1);
  return results[0] ?? null;
}

export async function updateProjectDescription(
  id: string,
  description: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const results = await db
      .update(projectIdeas)
      .set({ description })
      .where(eq(projectIdeas.id, id))
      .returning();
    if (results.length === 0) {
      return { success: false, error: "Project not found" };
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to update description",
    };
  }
}
