import { z } from "zod";

// Schema for a single business idea
export const BusinessIdeaSchema = z.object({
  title: z.string().describe("Short name of the business idea"),
  summary: z.string().describe("A brief summary of the business idea"),
  tags: z
    .array(z.string())
    .describe(
      "Relevant tags extracted from the business idea. IE: Sales / Manhwa / AI / Social"
    ),
  exactDescription: z
    .string()
    .describe("Extract exactly what I wrote in my notes about this idea"),
});

// Schema for the structured output (array of ideas)
export const ObsidianExtractionSchema = z.object({
  ideas: z
    .array(BusinessIdeaSchema)
    .describe("Array of business ideas extracted from the notes"),
});

export type BusinessIdea = z.infer<typeof BusinessIdeaSchema>;
export type ObsidianExtraction = z.infer<typeof ObsidianExtractionSchema>;

// File node with extraction status
export type FileNode = {
  path: string;
  name: string;
  content: string;
};

// Result of processing a single file
export type ProcessedFile = {
  path: string;
  name: string;
  status: "success" | "empty" | "error";
  ideas: BusinessIdea[];
  error?: string;
};

// Project idea matching the database schema
export type ProjectIdea = {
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
};
