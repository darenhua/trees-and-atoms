"use server";

import { query } from "@anthropic-ai/claude-agent-sdk";
import { type ExtractObsidianResult, ObsidianExtractionSchema } from "./types";

const BUSINESS_IDEA_SCHEMA = {
  type: "object" as const,
  properties: {
    title: {
      type: "string",
      description: "Short name of the business idea",
    },
    summary: {
      type: "string",
      description: "A brief summary of the business idea",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description:
        "Relevant tags extracted from the business idea. IE: Sales / Manhwa / AI / Social",
    },
    exactDescription: {
      type: "string",
      description:
        "Extract exactly what was written in the notes about this idea",
    },
  },
  required: ["title", "summary", "tags", "exactDescription"],
};

const OUTPUT_SCHEMA = {
  type: "object" as const,
  properties: {
    ideas: {
      type: "array",
      items: BUSINESS_IDEA_SCHEMA,
      description: "Array of business ideas extracted from the notes",
    },
  },
  required: ["ideas"],
};

function buildPrompt(content: string): string {
  return `
  1. First read the markdown note that I took and see if it is about business ideas. 

  2a. If it is NOT about business ideas, startup projects, programming projects, any idea etc, return an empty array.

  2b. If it IS a project idea:  Analyze the Obsidian note and extract ALL business ideas. For each idea found, extract the title, summary, relevant tags, and the exact description as written in the notes.

Content to analyze:
---
${content}
---

Extract all business ideas found in these notes. IMPORTANT: Many are likely not about business ideas at all so you MUST ignore them by returning an empty array.`;
}

function handleResultMessage(message: {
  subtype: string;
  structured_output?: unknown;
}): ExtractObsidianResult | null {
  if (message.subtype === "success" && message.structured_output) {
    const parseResult = ObsidianExtractionSchema.safeParse(
      message.structured_output
    );

    if (!parseResult.success) {
      console.error("Validation error:", parseResult.error);
      return {
        success: false,
        error: `Invalid response format: ${parseResult.error.message}`,
      };
    }

    return { success: true, data: parseResult.data };
  }

  if (message.subtype === "error_max_turns") {
    return { success: false, error: "Agent exceeded maximum turns" };
  }

  if (message.subtype === "error_during_execution") {
    return { success: false, error: "Error during agent execution" };
  }

  if (message.subtype === "error_max_structured_output_retries") {
    return {
      success: false,
      error: "Could not produce valid structured output",
    };
  }

  return null;
}

export async function extractObsidianContent(
  content: string
): Promise<ExtractObsidianResult> {
  if (!content.trim()) {
    return { success: false, error: "Content cannot be empty" };
  }

  try {
    const result = query({
      prompt: buildPrompt(content),
      options: {
        outputFormat: {
          type: "json_schema",
          schema: OUTPUT_SCHEMA,
        },
      },
    });

    for await (const message of result) {
      if (message.type === "result") {
        const handledResult = handleResultMessage(message);
        if (handledResult) {
          return handledResult;
        }
      }
    }

    return { success: false, error: "No structured output returned" };
  } catch (error) {
    console.error("Claude Agent SDK error:", error);

    return {
      success: false,
      error:
        error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}
