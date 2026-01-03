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

export type ExtractObsidianResult =
  | { success: true; data: ObsidianExtraction }
  | { success: false; error: string };
