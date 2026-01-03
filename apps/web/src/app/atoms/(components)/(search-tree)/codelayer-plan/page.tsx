"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type StreamState = {
  status: "idle" | "streaming" | "done" | "error";
  fullPrompt: string;
  markdownOutput: string;
  error?: string;
};

function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBlockContent: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          <pre
            className="my-4 overflow-x-auto rounded-md bg-muted p-4"
            key={`code-${i}`}
          >
            <code className="font-mono text-sm">
              {codeBlockContent.join("\n")}
            </code>
          </pre>
        );
        codeBlockContent = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockContent.push(line);
      continue;
    }

    if (line.startsWith("# ")) {
      elements.push(
        <h1 className="mt-8 mb-4 font-bold text-3xl" key={i}>
          {line.slice(2)}
        </h1>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2 className="mt-6 mb-3 font-semibold text-2xl" key={i}>
          {line.slice(3)}
        </h2>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <h3 className="mt-4 mb-2 font-semibold text-xl" key={i}>
          {line.slice(4)}
        </h3>
      );
    } else if (line.startsWith("#### ")) {
      elements.push(
        <h4 className="mt-3 mb-2 font-medium text-lg" key={i}>
          {line.slice(5)}
        </h4>
      );
    } else if (line.startsWith("- [ ] ")) {
      elements.push(
        <div className="flex items-center gap-2 py-1" key={i}>
          <input className="h-4 w-4" disabled type="checkbox" />
          <span className="text-sm">{line.slice(6)}</span>
        </div>
      );
    } else if (line.startsWith("- [x] ") || line.startsWith("- [X] ")) {
      elements.push(
        <div className="flex items-center gap-2 py-1" key={i}>
          <input checked className="h-4 w-4" disabled type="checkbox" />
          <span className="text-sm">{line.slice(6)}</span>
        </div>
      );
    } else if (line.startsWith("- ")) {
      elements.push(
        <li className="ml-4 list-disc py-0.5 text-sm" key={i}>
          {line.slice(2)}
        </li>
      );
    } else if (line.startsWith("> ")) {
      elements.push(
        <blockquote
          className="my-2 border-muted-foreground border-l-4 pl-4 text-muted-foreground italic"
          key={i}
        >
          {line.slice(2)}
        </blockquote>
      );
    } else if (line.startsWith("---")) {
      elements.push(<hr className="my-6 border-border" key={i} />);
    } else if (line.trim() === "") {
      elements.push(<div className="h-2" key={i} />);
    } else {
      const parts = line.split(/(`[^`]+`)/);
      const rendered = parts.map((part, j) => {
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm"
              key={j}
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        const boldParts = part.split(/(\*\*[^*]+\*\*)/);
        return boldParts.map((boldPart, k) => {
          if (boldPart.startsWith("**") && boldPart.endsWith("**")) {
            return (
              <strong className="font-semibold" key={`${j}-${k}`}>
                {boldPart.slice(2, -2)}
              </strong>
            );
          }
          return boldPart;
        });
      });
      elements.push(
        <p className="py-1 text-sm leading-relaxed" key={i}>
          {rendered}
        </p>
      );
    }
  }

  // Handle unclosed code block at the end (streaming)
  if (inCodeBlock && codeBlockContent.length > 0) {
    elements.push(
      <pre
        className="my-4 overflow-x-auto rounded-md bg-muted p-4"
        key="code-unclosed"
      >
        <code className="font-mono text-sm">{codeBlockContent.join("\n")}</code>
      </pre>
    );
  }

  return (
    <div className="prose prose-sm dark:prose-invert max-w-none">
      {elements}
    </div>
  );
}

export default function CodelayerPlanPage() {
  const [userRequest, setUserRequest] = useState("");
  const [streamState, setStreamState] = useState<StreamState>({
    status: "idle",
    fullPrompt: "",
    markdownOutput: "",
  });
  const abortControllerRef = useRef<AbortController | null>(null);

  const sampleRequest = `Create a CRUD feature for managing user profiles with the following requirements:
- Users should be able to view, create, edit, and delete their profiles
- Profile fields: name, email, bio, avatar URL
- Use the existing database schema patterns
- Add proper validation and error handling
- Include API endpoints and frontend components`;

  const handleGenerate = useCallback(async () => {
    if (!userRequest.trim()) return;

    // Abort any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    setStreamState({
      status: "streaming",
      fullPrompt: "",
      markdownOutput: "",
    });

    try {
      const response = await fetch("/api/codelayer-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRequest }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json();
        setStreamState((prev) => ({
          ...prev,
          status: "error",
          error: errorData.error || "Failed to generate plan",
        }));
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setStreamState((prev) => ({
          ...prev,
          status: "error",
          error: "No response body",
        }));
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "prompt") {
                setStreamState((prev) => ({
                  ...prev,
                  fullPrompt: data.content,
                }));
              } else if (data.type === "text") {
                setStreamState((prev) => ({
                  ...prev,
                  markdownOutput: prev.markdownOutput + data.content,
                }));
              } else if (data.type === "done") {
                setStreamState((prev) => ({
                  ...prev,
                  status: "done",
                }));
              } else if (data.type === "error") {
                setStreamState((prev) => ({
                  ...prev,
                  status: "error",
                  error: data.error,
                }));
              }
            } catch {
              // Ignore JSON parse errors for partial data
            }
          }
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setStreamState((prev) => ({
        ...prev,
        status: "error",
        error: error instanceof Error ? error.message : "Unknown error",
      }));
    }
  }, [userRequest]);

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setStreamState((prev) => ({
        ...prev,
        status: "done",
      }));
    }
  }, []);

  const isStreaming = streamState.status === "streaming";
  const hasOutput = streamState.markdownOutput.length > 0;
  const showOutput =
    (streamState.status === "streaming" ||
      streamState.status === "done" ||
      streamState.status === "error") &&
    hasOutput;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Codelayer Plan Generator</h1>
        <p className="text-muted-foreground text-sm">
          Generate detailed implementation plans using Claude AI with a
          structured planning template
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label
            className="mb-2 block font-medium text-sm"
            htmlFor="userRequest"
          >
            What would you like to plan?
          </label>
          <Textarea
            className="min-h-[150px] font-mono text-sm"
            disabled={isStreaming}
            id="userRequest"
            name="userRequest"
            onChange={(e) => setUserRequest(e.target.value)}
            placeholder="Describe the feature or task you want to create a plan for..."
            value={userRequest}
          />
        </div>

        <div className="flex gap-2">
          {isStreaming ? (
            <Button onClick={handleStop} variant="destructive">
              Stop Generation
            </Button>
          ) : (
            <Button disabled={!userRequest.trim()} onClick={handleGenerate}>
              Generate Plan
            </Button>
          )}
          <Button
            disabled={isStreaming}
            onClick={() => setUserRequest(sampleRequest)}
            variant="outline"
          >
            Load Sample
          </Button>
        </div>
      </div>

      {isStreaming && !hasOutput && (
        <div className="mt-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-primary" />
                Connecting to Claude...
              </CardTitle>
              <CardDescription>
                Preparing to generate your implementation plan
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      )}

      {showOutput && (
        <div className="mt-8">
          <Tabs defaultValue="output">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="output">
                Plan Output
                {isStreaming && (
                  <span className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-primary" />
                )}
              </TabsTrigger>
              <TabsTrigger value="prompt">Full Prompt</TabsTrigger>
            </TabsList>

            <TabsContent className="mt-4" value="output">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    Implementation Plan
                    {isStreaming && (
                      <span className="font-normal text-muted-foreground text-sm">
                        (streaming...)
                      </span>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {isStreaming
                      ? "Generating plan in real-time..."
                      : "Generated plan based on your request"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <MarkdownRenderer content={streamState.markdownOutput} />
                  {isStreaming && (
                    <span className="inline-block h-4 w-1 animate-pulse bg-primary" />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent className="mt-4" value="prompt">
              <Card>
                <CardHeader>
                  <CardTitle>Full Prompt Sent to Claude</CardTitle>
                  <CardDescription>
                    The complete prompt including the planning template
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 font-mono text-xs">
                    {streamState.fullPrompt || "Loading prompt..."}
                  </pre>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}

      {streamState.status === "error" && (
        <div className="mt-8">
          <Card className="border-destructive">
            <CardHeader>
              <CardTitle className="text-destructive">Error</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-sm">
                {streamState.error}
              </p>
              {streamState.fullPrompt && (
                <details className="mt-4">
                  <summary className="cursor-pointer font-medium text-sm">
                    View Full Prompt
                  </summary>
                  <pre className="mt-2 max-h-[300px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 font-mono text-xs">
                    {streamState.fullPrompt}
                  </pre>
                </details>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
