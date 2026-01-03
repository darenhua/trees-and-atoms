"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { extractObsidianContent } from "./actions";
import type {
  BusinessIdea,
  ExtractObsidianResult,
  ObsidianExtraction,
} from "./types";

function IdeaCard({ idea }: { idea: BusinessIdea }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{idea.title}</CardTitle>
        <CardDescription>{idea.summary}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="mb-2 font-medium text-muted-foreground text-sm">Tags</p>
          <div className="flex flex-wrap gap-2">
            {idea.tags.map((tag) => (
              <span
                className="inline-flex items-center rounded-md bg-primary/10 px-2 py-1 font-medium text-primary text-xs"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 font-medium text-muted-foreground text-sm">
            Original Notes
          </p>
          <div className="rounded-md bg-muted/50 p-3">
            <p className="whitespace-pre-wrap text-sm">
              {idea.exactDescription}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ExtractionResultDisplay({ data }: { data: ObsidianExtraction }) {
  return (
    <div className="space-y-6">
      {data.ideas.map((idea) => (
        <IdeaCard idea={idea} key={idea.title} />
      ))}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      {[1, 2].map((i) => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="mt-2 h-4 w-full" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Skeleton className="mb-2 h-4 w-12" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-16 rounded-md" />
                <Skeleton className="h-6 w-20 rounded-md" />
                <Skeleton className="h-6 w-14 rounded-md" />
              </div>
            </div>
            <div>
              <Skeleton className="mb-2 h-4 w-24" />
              <Skeleton className="h-24 w-full rounded-md" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

const initialState: ExtractObsidianResult = { success: false, error: "" };

async function extractAction(
  _prevState: ExtractObsidianResult,
  formData: FormData
): Promise<ExtractObsidianResult> {
  const content = formData.get("content") as string;
  return extractObsidianContent(content);
}

export default function ExtractObsidianPage() {
  const [state, formAction, pending] = useActionState(
    extractAction,
    initialState
  );
  const [content, setContent] = useState("");

  const sampleContent = `## Business Ideas

### AI-Powered Manhwa Translation
Use AI to automatically translate Korean manhwa to English while preserving art style and text placement. Could partner with Webtoon or Tapas.

### Social Sales Platform
A platform that combines social media with e-commerce - influencers can sell directly through their content. Think TikTok Shop but better UX.

### Developer Tool Subscription Box
Monthly curated tools, courses, and resources for developers. Physical swag + digital content bundle.`;

  const ideaCount = state.success && state.data ? state.data.ideas.length : 0;

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Business Idea Extractor</h1>
        <p className="text-muted-foreground text-sm">
          Extract and structure business ideas from your Obsidian notes using
          Claude AI
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <div>
          <Textarea
            className="min-h-[200px] font-mono text-sm"
            name="content"
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste your Obsidian notes containing business ideas..."
            value={content}
          />
        </div>

        <div className="flex gap-2">
          <Button disabled={pending || !content.trim()} type="submit">
            {pending ? "Extracting..." : "Extract Ideas"}
          </Button>
          <Button
            onClick={() => setContent(sampleContent)}
            type="button"
            variant="outline"
          >
            Load Sample
          </Button>
        </div>
      </form>

      {pending && (
        <div className="mt-8">
          <p className="mb-4 text-muted-foreground text-sm">
            Analyzing notes with Claude...
          </p>
          <LoadingSkeleton />
        </div>
      )}

      {!pending && state.success && state.data && (
        <div className="mt-8">
          <h2 className="mb-4 font-semibold text-lg">
            Extracted Business Ideas ({ideaCount})
          </h2>
          <ExtractionResultDisplay data={state.data} />
        </div>
      )}

      {!(pending || state.success) && state.error && (
        <div className="mt-8">
          <Card className="border-destructive">
            <CardHeader>
              <CardTitle className="text-destructive">Error</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-sm">{state.error}</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
