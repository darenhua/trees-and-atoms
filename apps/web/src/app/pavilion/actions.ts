"use server";

import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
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

// ============== GET PROJECT BY ID ==============

export async function getProjectById(id: string): Promise<Project | null> {
  const results = await db
    .select()
    .from(projectIdeas)
    .where(eq(projectIdeas.id, id))
    .limit(1);
  return results[0] ?? null;
}

// ============== PROBLEM TYPES ==============

export type ProblemStatus =
  | "not-started"
  | "in-progress"
  | "completed"
  | "approved"
  | "blocked";

export interface Problem {
  id: string;
  projectIdeaId: string;
  parentProblemId: string | null;
  title: string;
  description: string;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

export interface ProblemWithChildren extends Problem {
  children: ProblemWithChildren[];
}

// ============== PROBLEM QUERIES ==============

export async function getProblemsByProject(
  projectIdeaId: string
): Promise<Problem[]> {
  return db
    .select()
    .from(problems)
    .where(eq(problems.projectIdeaId, projectIdeaId));
}

export async function getChildProblems(parentId: string): Promise<Problem[]> {
  return db
    .select()
    .from(problems)
    .where(eq(problems.parentProblemId, parentId));
}

// ============== PROBLEM CRUD ==============

export async function createProblem(data: {
  projectIdeaId: string;
  parentProblemId?: string | null;
  title: string;
  description: string;
}): Promise<{ success: boolean; problem?: Problem; error?: string }> {
  try {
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

    if (data.parentProblemId) {
      const parentProblem = await db
        .select()
        .from(problems)
        .where(eq(problems.id, data.parentProblemId))
        .limit(1);

      if (parentProblem.length === 0) {
        return { success: false, error: "Parent problem not found" };
      }
    }

    const results = await db
      .insert(problems)
      .values({
        projectIdeaId: data.projectIdeaId,
        parentProblemId: data.parentProblemId ?? null,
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
  data: { title?: string; description?: string }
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
    const children = await getChildProblems(id);
    for (const child of children) {
      await deleteProblem(child.id);
    }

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

// ============== PROBLEM STATUS UPDATES ==============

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

// ============== COMPONENT FOLDER CREATION ==============

const COMPONENTS_BASE_PATH =
  "/Users/lellyo/Desktop/cool-projects/atoms-trees/treasure-trove/product/apps/web/src/app";

function toPascalCase(str: string): string {
  return str
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
}

export async function createComponentFolder(
  type: "atom" | "molecule",
  slug: string,
  projectId: string
): Promise<{ success: boolean; path?: string; error?: string }> {
  const { mkdir, access, writeFile } = await import("node:fs/promises");

  try {
    const validSlug = slug
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    if (!validSlug) {
      return { success: false, error: "Invalid slug" };
    }

    const project = await db
      .select({ codebaseName: projectIdeas.codebaseName })
      .from(projectIdeas)
      .where(eq(projectIdeas.id, projectId))
      .limit(1);

    if (project.length === 0) {
      return { success: false, error: "Project not found" };
    }

    const projectFolder = project[0].codebaseName;

    const basePath =
      type === "atom"
        ? `${COMPONENTS_BASE_PATH}/atoms/(components)/(${projectFolder})`
        : `${COMPONENTS_BASE_PATH}/molecules/(components)/(${projectFolder})`;

    try {
      await access(basePath);
    } catch {
      return {
        success: false,
        error: `Project folder not found: (${projectFolder}). Make sure the project exists.`,
      };
    }

    const folderPath = `${basePath}/${validSlug}`;

    try {
      await access(folderPath);
      return { success: false, error: `Folder already exists: ${validSlug}` };
    } catch {
      // Folder doesn't exist, which is what we want
    }

    await mkdir(folderPath, { recursive: true });

    const pageContent = `"use client";

export default function ${toPascalCase(validSlug)}Page() {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <div className="text-center">
        <h1 className="text-2xl font-bold">${validSlug}</h1>
        <p className="text-muted-foreground mt-2">Start building your ${type} here</p>
      </div>
    </div>
  );
}
`;

    await writeFile(`${folderPath}/page.tsx`, pageContent, "utf-8");

    return {
      success: true,
      path: folderPath,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create component folder",
    };
  }
}
