"use server";

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PartialMergeResult, PlanData } from "../multiple-plans/types";

const TREE_FILE_PATH = join(
  process.cwd(),
  "src/app/molecules/(components)/(search-tree)/persist-tree/saved-tree.json"
);

type NodeStatus = "not-started" | "in-progress" | "completed" | "not-approved";

interface GeneratedPlan {
  planId: string;
  content: string;
  status: "generating" | "done" | "error";
  error?: string;
  logs: string[];
}

export interface SavedTreeData {
  mergeResult: PartialMergeResult;
  nodeStatuses: Record<string, NodeStatus>;
  userPrompt: string;
  generatedPlans: GeneratedPlan[];
  plans: PlanData[];
  savedAt: string;
}

export async function saveTree(
  mergeResult: PartialMergeResult,
  nodeStatuses: Record<string, NodeStatus>,
  userPrompt: string,
  generatedPlans: GeneratedPlan[],
  plans: PlanData[]
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const data: SavedTreeData = {
      mergeResult,
      nodeStatuses,
      userPrompt,
      generatedPlans,
      plans,
      savedAt: new Date().toISOString(),
    };

    await writeFile(TREE_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
    return { success: true };
  } catch (error) {
    console.error("Failed to save tree:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to save tree",
    };
  }
}

export async function loadTree(): Promise<
  { success: true; data: SavedTreeData } | { success: false; error: string }
> {
  try {
    const content = await readFile(TREE_FILE_PATH, "utf-8");
    const data = JSON.parse(content) as SavedTreeData;
    return { success: true, data };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return { success: false, error: "No saved tree found" };
    }
    console.error("Failed to load tree:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to load tree",
    };
  }
}
