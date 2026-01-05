"use server";

import { db } from "@product/db";
import { projectIdeas } from "@product/db/schema/index";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

export interface Project {
  id: string;
  title: string;
  description: string;
  exactDescription: string;
  codebaseName: string;
  tags: string[];
  obsidianFilepath: string | null;
  obsidianTitle: string | null;
  completedAt: Date | null;
  startedAt: Date | null;
  createdAt: Date;
}

export async function getActiveProjects(): Promise<Project[]> {
  return db
    .select()
    .from(projectIdeas)
    .where(
      and(isNotNull(projectIdeas.startedAt), isNull(projectIdeas.completedAt))
    );
}

export async function createProject(data: {
  title: string;
  description: string;
  exactDescription: string;
  codebaseName: string;
  tags: string[];
  startedAt?: Date | null;
}): Promise<{ success: boolean; project?: Project; error?: string }> {
  try {
    const results = await db
      .insert(projectIdeas)
      .values({
        title: data.title,
        description: data.description,
        exactDescription: data.exactDescription,
        codebaseName: data.codebaseName,
        tags: data.tags,
        startedAt: data.startedAt ?? new Date(),
      })
      .returning();
    return { success: true, project: results[0] };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to create project",
    };
  }
}

export async function updateProject(
  id: string,
  data: {
    title?: string;
    description?: string;
    exactDescription?: string;
    codebaseName?: string;
    tags?: string[];
    completedAt?: Date | null;
    startedAt?: Date | null;
  }
): Promise<{ success: boolean; project?: Project; error?: string }> {
  try {
    const results = await db
      .update(projectIdeas)
      .set(data)
      .where(eq(projectIdeas.id, id))
      .returning();
    if (results.length === 0) {
      return { success: false, error: "Project not found" };
    }
    return { success: true, project: results[0] };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to update project",
    };
  }
}

export async function deleteProject(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const results = await db
      .delete(projectIdeas)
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
        error instanceof Error ? error.message : "Failed to delete project",
    };
  }
}

export async function markProjectComplete(
  id: string
): Promise<{ success: boolean; project?: Project; error?: string }> {
  return updateProject(id, { completedAt: new Date() });
}
