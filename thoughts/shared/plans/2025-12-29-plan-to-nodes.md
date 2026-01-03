# Plan-to-Nodes Implementation Plan

## Overview

Parse a text-based implementation plan using OpenAI's structured output API to extract an array of `Phase` objects, then display them as clickable cards that open a horizontal sheet with details.

## Current State Analysis

- **Location**: `apps/web/src/app/atoms/(search-tree)/plan-to-nodes/`
- **Existing files**: `plan.txt` (source content), empty `page.tsx`
- **Codebase patterns**: Uses Claude Agent SDK for structured output elsewhere, but user wants OpenAI
- **UI components available**: Card, Sheet components in `components/ui/`

## Desired End State

- Server action that takes plan text and returns `Phase[]` via OpenAI structured output
- UI displaying phases as cards in a grid
- Clicking a card opens a Sheet (side drawer) showing the phase details
- Clean, type-safe implementation following codebase conventions

## What We're NOT Doing

- No database storage of phases
- No editing/CRUD operations
- No complex nested phase structure (just title + description)
- No streaming (simple request/response)

## Implementation Approach

Use OpenAI's `beta.chat.completions.parse()` with `zodResponseFormat()` for guaranteed schema compliance. Display results using existing Card and Sheet UI components.

---

## Phase 1: Setup Dependencies & Environment

### Overview
Add OpenAI package and configure API key.

### Changes Required:

#### 1. Install OpenAI package
```bash
cd apps/web && bun add openai
```

#### 2. Add environment variable
**File**: `apps/web/.env.local`
```
OPENAI_API_KEY=sk-...
```

**File**: `apps/web/.env.example`
```
OPENAI_API_KEY=
```

### Success Criteria:

#### Automated Verification:
- [ ] `openai` package appears in `apps/web/package.json`
- [ ] No TypeScript errors when importing `openai`

#### Manual Verification:
- [ ] User has added their OpenAI API key to `.env.local`

---

## Phase 2: Create Type Definitions

### Overview
Define the Phase schema using Zod for type safety and OpenAI structured output.

### Changes Required:

#### 1. Create types file
**File**: `apps/web/src/app/atoms/(search-tree)/plan-to-nodes/types.ts`

```typescript
import { z } from "zod";

// Schema for a single phase
export const PhaseSchema = z.object({
  title: z.string().describe("The title/name of this phase"),
  description: z.string().describe("A description of what this phase involves"),
});

// Schema for the full extraction result
export const PlanExtractionSchema = z.object({
  phases: z.array(PhaseSchema).describe("Array of phases extracted from the plan"),
});

export type Phase = z.infer<typeof PhaseSchema>;
export type PlanExtraction = z.infer<typeof PlanExtractionSchema>;

export type ExtractPlanResult =
  | { success: true; data: PlanExtraction }
  | { success: false; error: string };
```

### Success Criteria:

#### Automated Verification:
- [ ] TypeScript compiles without errors
- [ ] Types are exported correctly

---

## Phase 3: Create Server Action with OpenAI Structured Output

### Overview
Build the server action that calls OpenAI's structured output API.

### Changes Required:

#### 1. Create actions file
**File**: `apps/web/src/app/atoms/(search-tree)/plan-to-nodes/actions.ts`

```typescript
"use server";

import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { type ExtractPlanResult, PlanExtractionSchema } from "./types";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

function buildPrompt(planContent: string): string {
  return `Analyze the following implementation plan or research document and extract the main phases/sections.

For each distinct phase or section, extract:
- title: A concise title for this phase
- description: A summary of what this phase covers or involves

Look for natural section breaks, headers, numbered steps, or logical groupings.

Plan content:
---
${planContent}
---

Extract all phases found in this plan.`;
}

export async function extractPlanPhases(
  planContent: string
): Promise<ExtractPlanResult> {
  if (!planContent.trim()) {
    return { success: false, error: "Plan content cannot be empty" };
  }

  try {
    const completion = await openai.beta.chat.completions.parse({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content: "You are an expert at analyzing technical plans and extracting structured information.",
        },
        {
          role: "user",
          content: buildPrompt(planContent),
        },
      ],
      response_format: zodResponseFormat(PlanExtractionSchema, "plan_extraction"),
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
      error: error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}
```

### Success Criteria:

#### Automated Verification:
- [ ] TypeScript compiles without errors
- [ ] Server action is properly marked with "use server"

#### Manual Verification:
- [ ] Can call the action and get structured phases back

---

## Phase 4: Build UI Page

### Overview
Create the page with card grid and sheet for phase details.

### Changes Required:

#### 1. Create page component
**File**: `apps/web/src/app/atoms/(search-tree)/plan-to-nodes/page.tsx`

```tsx
"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { extractPlanPhases } from "./actions";
import type { Phase } from "./types";

// The plan content - could also be loaded from file or user input
const PLAN_CONTENT = `... contents of plan.txt ...`;

export default function PlanToNodesPage() {
  const [phases, setPhases] = useState<Phase[]>([]);
  const [selectedPhase, setSelectedPhase] = useState<Phase | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExtract() {
    setIsLoading(true);
    setError(null);

    const result = await extractPlanPhases(PLAN_CONTENT);

    if (result.success) {
      setPhases(result.data.phases);
    } else {
      setError(result.error);
    }

    setIsLoading(false);
  }

  return (
    <div className="container mx-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-bold text-2xl">Plan to Nodes</h1>
        <Button disabled={isLoading} onClick={handleExtract}>
          {isLoading ? "Extracting..." : "Extract Phases"}
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {phases.map((phase, index) => (
          <Card
            className="cursor-pointer transition-colors hover:bg-accent/50"
            key={index}
            onClick={() => setSelectedPhase(phase)}
          >
            <CardHeader>
              <CardTitle className="text-lg">{phase.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="line-clamp-3 text-muted-foreground text-sm">
                {phase.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Sheet
        onOpenChange={(open) => !open && setSelectedPhase(null)}
        open={!!selectedPhase}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{selectedPhase?.title}</SheetTitle>
            <SheetDescription>Phase Details</SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            <p className="whitespace-pre-wrap text-sm">
              {selectedPhase?.description}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
```

### Success Criteria:

#### Automated Verification:
- [ ] TypeScript compiles without errors
- [ ] Page renders without runtime errors

#### Manual Verification:
- [ ] Clicking "Extract Phases" calls OpenAI and displays cards
- [ ] Clicking a card opens the sheet with phase details
- [ ] Sheet closes when clicking outside or X button

---

## Testing Strategy

### Manual Testing Steps:
1. Add OPENAI_API_KEY to `.env.local`
2. Run `bun run dev`
3. Navigate to `/atoms/plan-to-nodes`
4. Click "Extract Phases" button
5. Verify cards appear with phase titles
6. Click a card, verify sheet opens with description
7. Close sheet, verify it closes properly

## References

- OpenAI Structured Output docs: https://platform.openai.com/docs/guides/structured-outputs
- Existing pattern: `apps/web/src/app/atoms/(treasure-trove)/extract-obsidian/`
- UI components: `apps/web/src/components/ui/card.tsx`, `sheet.tsx`
