import { z } from "zod";

// Schema for a single phase
export const PhaseSchema = z.object({
  title: z.string().describe("The title/name of this phase"),
  description: z.string().describe("A description of what this phase involves"),
});

// Schema for the full extraction result
export const PlanExtractionSchema = z.object({
  phases: z
    .array(PhaseSchema)
    .describe("Array of phases extracted from the plan"),
});

export type Phase = z.infer<typeof PhaseSchema>;
export type PlanExtraction = z.infer<typeof PlanExtractionSchema>;

export type ExtractPlanResult =
  | { success: true; data: PlanExtraction }
  | { success: false; error: string };
