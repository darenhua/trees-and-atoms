"use server";

import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { and, eq, isNotNull } from "drizzle-orm";

export interface Problem {
  id: string;
  projectIdeaId: string;
  title: string;
  description: string;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

export interface StartedProject {
  id: string;
  title: string;
}

export async function getRandomStartedProject(): Promise<StartedProject | null> {
  const results = await db
    .select({ id: projectIdeas.id, title: projectIdeas.title })
    .from(projectIdeas)
    .where(isNotNull(projectIdeas.startedAt))
    .limit(1);
  return results[0] ?? null;
}

export async function getProblemsByProject(
  projectIdeaId: string
): Promise<Problem[]> {
  return db
    .select()
    .from(problems)
    .where(eq(problems.projectIdeaId, projectIdeaId));
}

export async function createProblem(data: {
  projectIdeaId: string;
  title: string;
  description: string;
}): Promise<{ success: boolean; problem?: Problem; error?: string }> {
  try {
    // Verify project exists and is started
    const project = await db
      .select()
      .from(projectIdeas)
      .where(
        and(
          eq(projectIdeas.id, data.projectIdeaId),
          isNotNull(projectIdeas.startedAt)
        )
      )
      .limit(1);

    if (project.length === 0) {
      return { success: false, error: "Project not found or not started" };
    }

    const results = await db
      .insert(problems)
      .values({
        projectIdeaId: data.projectIdeaId,
        title: data.title,
        description: data.description,
      })
      .returning();
    return { success: true, problem: results[0] };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to create problem",
    };
  }
}

export async function updateProblem(
  id: string,
  data: {
    title?: string;
    description?: string;
  }
): Promise<{ success: boolean; problem?: Problem; error?: string }> {
  try {
    const results = await db
      .update(problems)
      .set(data)
      .where(eq(problems.id, id))
      .returning();
    if (results.length === 0) {
      return { success: false, error: "Problem not found" };
    }
    return { success: true, problem: results[0] };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to update problem",
    };
  }
}

export async function deleteProblem(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const results = await db
      .delete(problems)
      .where(eq(problems.id, id))
      .returning();
    if (results.length === 0) {
      return { success: false, error: "Problem not found" };
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to delete problem",
    };
  }
}

export async function startProblem(
  id: string
): Promise<{ success: boolean; problem?: Problem; error?: string }> {
  try {
    const results = await db
      .update(problems)
      .set({ startedAt: new Date() })
      .where(eq(problems.id, id))
      .returning();
    if (results.length === 0) {
      return { success: false, error: "Problem not found" };
    }
    return { success: true, problem: results[0] };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to start problem",
    };
  }
}

export async function completeProblem(
  id: string
): Promise<{ success: boolean; problem?: Problem; error?: string }> {
  try {
    // Verify problem is started
    const existing = await db
      .select()
      .from(problems)
      .where(and(eq(problems.id, id), isNotNull(problems.startedAt)))
      .limit(1);

    if (existing.length === 0) {
      return { success: false, error: "Problem not found or not started" };
    }

    const results = await db
      .update(problems)
      .set({ completedAt: new Date() })
      .where(eq(problems.id, id))
      .returning();
    return { success: true, problem: results[0] };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to complete problem",
    };
  }
}
