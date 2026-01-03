"use server";

import { readdir } from "node:fs/promises";
import { join } from "node:path";

type ComponentItem = { name: string; title: string };

export type Group = {
  id: string;
  title: string;
  atoms: ComponentItem[];
  molecules: ComponentItem[];
};

function toTitleCase(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function getComponentsInGroup(
  basePath: string,
  groupFolder: string
): Promise<string[]> {
  const groupPath = join(basePath, `(${groupFolder})`);
  try {
    const entries = await readdir(groupPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("("))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

export async function getGroups(): Promise<Group[]> {
  const atomsBase = join(process.cwd(), "src/app/atoms/(components)");
  const moleculesBase = join(process.cwd(), "src/app/molecules/(components)");

  // Find all group folders (folders starting with parentheses)
  const atomEntries = await readdir(atomsBase, { withFileTypes: true });
  const groupFolders = atomEntries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name.startsWith("(") &&
        entry.name.endsWith(")")
    )
    .map((entry) => entry.name.slice(1, -1));

  const groups: Group[] = await Promise.all(
    groupFolders.map(async (groupFolder) => {
      const atomNames = await getComponentsInGroup(atomsBase, groupFolder);
      const moleculeNames = await getComponentsInGroup(
        moleculesBase,
        groupFolder
      );

      return {
        id: groupFolder,
        title: toTitleCase(groupFolder),
        atoms: atomNames.map((name) => ({ name, title: toTitleCase(name) })),
        molecules: moleculeNames.map((name) => ({
          name,
          title: toTitleCase(name),
        })),
      };
    })
  );

  return groups;
}
