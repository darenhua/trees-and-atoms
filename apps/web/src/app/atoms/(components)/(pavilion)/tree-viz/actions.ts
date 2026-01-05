"use server";

import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { Problem, StartedProject } from "./types";

// Re-export types from shared file
export type {
  Problem,
  ProblemStatus,
  ProblemWithChildren,
  StartedProject,
} from "./types";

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

export async function getRootProblemsByProject(
  projectIdeaId: string
): Promise<Problem[]> {
  return db
    .select()
    .from(problems)
    .where(
      and(
        eq(problems.projectIdeaId, projectIdeaId),
        isNull(problems.parentProblemId)
      )
    );
}

export async function getChildProblems(parentId: string): Promise<Problem[]> {
  return db
    .select()
    .from(problems)
    .where(eq(problems.parentProblemId, parentId));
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
