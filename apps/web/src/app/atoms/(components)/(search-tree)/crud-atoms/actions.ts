"use server";

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface Atom {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

const ATOMS_FILE_PATH = join(process.cwd(), "atoms-data.json");

async function readAtomsFile(): Promise<Atom[]> {
  try {
    const content = await readFile(ATOMS_FILE_PATH, "utf-8");
    return JSON.parse(content) as Atom[];
  } catch {
    return [];
  }
}

async function writeAtomsFile(atoms: Atom[]): Promise<void> {
  await writeFile(ATOMS_FILE_PATH, JSON.stringify(atoms, null, 2), "utf-8");
}

export async function getAtoms(): Promise<Atom[]> {
  return readAtomsFile();
}

export async function createAtom(
  title: string,
  description: string
): Promise<{ success: boolean; atom?: Atom; error?: string }> {
  try {
    const atoms = await readAtomsFile();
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
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete atom",
    };
  }
}
