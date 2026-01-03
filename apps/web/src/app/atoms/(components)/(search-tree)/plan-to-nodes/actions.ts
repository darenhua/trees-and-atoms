"use server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { type ExtractPlanResult, PlanExtractionSchema } from "./types";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function readPlanFile(): Promise<
  { success: true; content: string } | { success: false; error: string }
> {
  try {
    const filePath = join(
      process.cwd(),
      "src/app/atoms/(components)/(search-tree)/plan-to-nodes/plan.txt"
    );
    const content = await readFile(filePath, "utf-8");
    return { success: true, content };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to read plan file",
    };
  }
}

function buildPrompt(planContent: string): string {
  return `You are analyzing a technical implementation plan. Your task is to extract ONLY the actionable implementation phases.

IMPORTANT RULES:
- Extract ONLY phases that describe concrete implementation work (coding, setup, configuration, testing)
- DO NOT include metadata sections (frontmatter, dates, authors, git info)
- DO NOT include introductory/summary sections that just describe what the document is about
- DO NOT include "Research Question", "Summary", "Overview", "Background", or "Prerequisites" as phases
- DO NOT include "Open Questions" or conclusion sections as phases
- Focus on numbered steps, "Phase X", "Step X", or clearly actionable sections

Each phase should represent a discrete unit of implementation work that could be assigned as a task.

For each phase, extract:
- title: A concise action-oriented title (e.g., "Setup Database Schema", "Implement API Endpoint")
- description: What specific work needs to be done in this phase

Plan content:
---
${planContent}
---

Extract only the actionable implementation phases.`;
}

export async function extractPlanPhases(
  planContent: string
): Promise<ExtractPlanResult> {
  if (!planContent.trim()) {
    return { success: false, error: "Plan content cannot be empty" };
  }

  try {
    const completion = await openai.chat.completions.parse({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content:
            "You are an expert at analyzing technical plans and extracting structured information.",
        },
        {
          role: "user",
          content: buildPrompt(planContent),
        },
      ],
      response_format: zodResponseFormat(
        PlanExtractionSchema,
        "plan_extraction"
      ),
    });

    const message = completion.choices[0]?.message;

    if (message?.refusal) {
      return { success: false, error: `Model refused: ${message.refusal}` };
    }

    if (!message?.parsed) {
      return { success: false, error: "No structured output returned" };
    }

    return { success: true, data: message.parsed };
  } catch (error) {
    console.error("OpenAI API error:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}
