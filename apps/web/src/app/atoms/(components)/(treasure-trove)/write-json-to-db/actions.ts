"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@product/db";
import { projectIdeas } from "@product/db/schema/index";

interface ProjectIdeaFromJson {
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
}

export async function loadProjectIdeasFromJson() {
  const jsonPath = path.join(process.cwd(), "project-ideas.json");
  const fileContent = await readFile(jsonPath, "utf-8");
  const ideas: ProjectIdeaFromJson[] = JSON.parse(fileContent);
  return ideas;
}

export async function importProjectIdeasToDb() {
  const ideas = await loadProjectIdeasFromJson();

  if (ideas.length === 0) {
    return { success: true, inserted: 0, total: 0 };
  }

  const formattedIdeas = ideas.map((idea) => ({
    title: idea.title,
    description: idea.description,
    exactDescription: idea.exactDescription,
    tags: idea.tags,
    obsidianFilepath: idea.obsidianFilepath,
    obsidianTitle: idea.obsidianTitle,
    startedAt: idea.startedAt ? new Date(idea.startedAt) : null,
    completedAt: idea.completedAt ? new Date(idea.completedAt) : null,
    createdAt: new Date(idea.createdAt),
  }));

  const results = await db
    .insert(projectIdeas)
    .values(formattedIdeas)
    .returning();

  return {
    success: true,
    inserted: results.length,
    total: ideas.length,
  };
}
