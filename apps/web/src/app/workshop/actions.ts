"use server";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  extractPlanNodes as extractPlanNodesImpl,
  partialMergeNodeLists as partialMergeNodeListsImpl,
} from "../molecules/(components)/(search-tree)/multiple-plans/actions";
import type {
  Node,
  PartialMergeResult,
  PlanData,
} from "../molecules/(components)/(search-tree)/multiple-plans/types";

// Wrapper functions to re-export from "use server" file
export async function extractPlanNodes(planContent: string) {
  return extractPlanNodesImpl(planContent);
}

export async function partialMergeNodeLists(
  planNodesMap: Record<string, Node[]>
) {
  return partialMergeNodeListsImpl(planNodesMap);
}

export interface Atom {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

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

const WORKSHOP_DATA_DIR = join(process.cwd(), "workshop-data");
const ATOMS_FILE_PATH = join(WORKSHOP_DATA_DIR, "atoms.json");

async function ensureDataDir(): Promise<void> {
  try {
    await mkdir(WORKSHOP_DATA_DIR, { recursive: true });
  } catch {
    // Directory may already exist
  }
}

function getTreeFilePath(atomId: string): string {
  return join(WORKSHOP_DATA_DIR, `tree-${atomId}.json`);
}

async function readAtomsFile(): Promise<Atom[]> {
  try {
    await ensureDataDir();
    const content = await readFile(ATOMS_FILE_PATH, "utf-8");
    return JSON.parse(content) as Atom[];
  } catch {
    return [];
  }
}

async function writeAtomsFile(atoms: Atom[]): Promise<void> {
  await ensureDataDir();
  await writeFile(ATOMS_FILE_PATH, JSON.stringify(atoms, null, 2), "utf-8");
}

export async function getAtoms(): Promise<Atom[]> {
  return readAtomsFile();
}

export async function getAtomByTitle(title: string): Promise<Atom | null> {
  const atoms = await readAtomsFile();
  return atoms.find((a) => a.title === title) ?? null;
}

export async function createAtom(
  title: string,
  description: string
): Promise<{ success: boolean; atom?: Atom; error?: string }> {
  try {
    const atoms = await readAtomsFile();

    // Check for duplicate title
    if (atoms.some((a) => a.title.toLowerCase() === title.toLowerCase())) {
      return {
        success: false,
        error: "An atom with this title already exists",
      };
    }

    const now = new Date().toISOString();
    const newAtom: Atom = {
      id: crypto.randomUUID(),
      title,
      description,
      createdAt: now,
      updatedAt: now,
    };
    atoms.push(newAtom);
    await writeAtomsFile(atoms);
    return { success: true, atom: newAtom };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create atom",
    };
  }
}

export async function updateAtom(
  id: string,
  title: string,
  description: string
): Promise<{ success: boolean; atom?: Atom; error?: string }> {
  try {
    const atoms = await readAtomsFile();
    const index = atoms.findIndex((a) => a.id === id);
    if (index === -1) {
      return { success: false, error: "Atom not found" };
    }

    // Check for duplicate title (excluding current atom)
    if (
      atoms.some(
        (a) => a.id !== id && a.title.toLowerCase() === title.toLowerCase()
      )
    ) {
      return {
        success: false,
        error: "An atom with this title already exists",
      };
    }

    const updatedAtom: Atom = {
      ...atoms[index],
      title,
      description,
      updatedAt: new Date().toISOString(),
    };
    atoms[index] = updatedAtom;
    await writeAtomsFile(atoms);
    return { success: true, atom: updatedAtom };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update atom",
    };
  }
}

export async function deleteAtom(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const atoms = await readAtomsFile();
    const filteredAtoms = atoms.filter((a) => a.id !== id);
    if (filteredAtoms.length === atoms.length) {
      return { success: false, error: "Atom not found" };
    }
    await writeAtomsFile(filteredAtoms);

    // Also try to delete the associated tree file
    try {
      const { unlink } = await import("node:fs/promises");
      await unlink(getTreeFilePath(id));
    } catch {
      // Tree file may not exist
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete atom",
    };
  }
}

// Tree persistence functions
export async function saveAtomTree(
  atomId: string,
  mergeResult: PartialMergeResult,
  nodeStatuses: Record<string, NodeStatus>,
  userPrompt: string,
  generatedPlans: GeneratedPlan[],
  plans: PlanData[]
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    await ensureDataDir();

    const data: SavedTreeData = {
      mergeResult,
      nodeStatuses,
      userPrompt,
      generatedPlans,
      plans,
      savedAt: new Date().toISOString(),
    };

    await writeFile(
      getTreeFilePath(atomId),
      JSON.stringify(data, null, 2),
      "utf-8"
    );
    return { success: true };
  } catch (error) {
    console.error("Failed to save tree:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to save tree",
    };
  }
}

export async function loadAtomTree(
  atomId: string
): Promise<
  { success: true; data: SavedTreeData } | { success: false; error: string }
> {
  try {
    const content = await readFile(getTreeFilePath(atomId), "utf-8");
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

export async function deleteAtomTree(
  atomId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { unlink } = await import("node:fs/promises");
    await unlink(getTreeFilePath(atomId));
    return { success: true };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return { success: true }; // Already doesn't exist
    }
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete tree",
    };
  }
}
