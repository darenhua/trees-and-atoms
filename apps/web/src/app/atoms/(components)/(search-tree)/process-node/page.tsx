"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  type AgentMessage,
  type CompleteNodeResult,
  completeNode,
  getNodes,
  type PlanNode,
} from "./actions";

interface CompletionState {
  success: boolean;
  workDir?: string;
  result?: string;
  messages?: AgentMessage[];
  costUsd?: number;
  durationMs?: number;
  error?: string;
}

export default function ProcessNodePage() {
  const [nodes, setNodes] = useState<PlanNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<PlanNode | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingNode, setCompletingNode] = useState<string | null>(null);
  const [completionState, setCompletionState] =
    useState<CompletionState | null>(null);
  const [showMessages, setShowMessages] = useState(false);

  useEffect(() => {
    async function loadNodes() {
      const result = await getNodes();
      if (result.success) {
        setNodes(result.nodes);
      } else {
        setError(result.error);
      }
      setIsLoading(false);
    }
    loadNodes();
  }, []);

  async function handleComplete(node: PlanNode) {
    setCompletingNode(node.title);
    setCompletionState(null);
    setShowMessages(false);

    const result = await completeNode(node);

    if (result.success) {
      const successResult = result as CompleteNodeResult;
      setCompletionState({
        success: true,
        workDir: successResult.workDir,
        result: successResult.result,
        messages: successResult.messages,
        costUsd: successResult.costUsd,
        durationMs: successResult.durationMs,
      });
    } else {
      setCompletionState({
        success: false,
        error: result.error,
      });
    }

    setCompletingNode(null);
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading nodes...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold text-2xl">Process Nodes</h1>
        <span className="text-muted-foreground text-sm">
          Right-click a node to complete it
        </span>
      </div>

      {completingNode && (
        <div className="mx-4 mt-4 rounded-lg border border-blue-500/50 bg-blue-500/10 p-4 text-blue-600">
          <div className="flex items-center gap-2">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <span>Claude agent is working on: {completingNode}</span>
          </div>
        </div>
      )}

      {completionState && (
        <div
          className={`mx-4 mt-4 rounded-lg border p-4 ${
            completionState.success
              ? "border-green-500/50 bg-green-500/10"
              : "border-red-500/50 bg-red-500/10"
          }`}
        >
          {completionState.success ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-green-600">
                  Task Completed
                </span>
                {completionState.costUsd !== undefined && (
                  <span className="text-muted-foreground text-xs">
                    Cost: ${completionState.costUsd.toFixed(4)} | Duration:{" "}
                    {((completionState.durationMs ?? 0) / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
              <p className="text-muted-foreground text-sm">
                Workspace: {completionState.workDir}
              </p>
              {completionState.result && (
                <p className="text-sm">{completionState.result}</p>
              )}
              {completionState.messages &&
                completionState.messages.length > 0 && (
                  <div>
                    <button
                      className="text-muted-foreground text-xs underline"
                      onClick={() => setShowMessages(!showMessages)}
                      type="button"
                    >
                      {showMessages ? "Hide" : "Show"} agent messages (
                      {completionState.messages.length})
                    </button>
                    {showMessages && (
                      <div className="mt-2 max-h-48 space-y-1 overflow-auto rounded border bg-muted/50 p-2">
                        {completionState.messages.map((msg, i) => (
                          <div
                            className="font-mono text-xs"
                            key={`${msg.timestamp}-${i}`}
                          >
                            <span
                              className={`mr-2 ${
                                msg.type === "error"
                                  ? "text-red-500"
                                  : msg.type === "tool_use"
                                    ? "text-blue-500"
                                    : "text-muted-foreground"
                              }`}
                            >
                              [{msg.type}]
                            </span>
                            <span className="text-foreground">
                              {msg.content.slice(0, 200)}
                              {msg.content.length > 200 ? "..." : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
            </div>
          ) : (
            <p className="text-red-600">{completionState.error}</p>
          )}
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        <div className="grid gap-3">
          {nodes.map((node, index) => (
            <ContextMenu key={node.title}>
              <ContextMenuTrigger asChild>
                <Card
                  className="cursor-pointer transition-colors hover:bg-accent/50"
                  onClick={() => setSelectedNode(node)}
                >
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      <span className="mr-2 text-muted-foreground">
                        {index + 1}.
                      </span>
                      {node.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-2 text-muted-foreground text-sm">
                      {node.description}
                    </p>
                  </CardContent>
                </Card>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem
                  disabled={completingNode !== null}
                  onClick={() => handleComplete(node)}
                >
                  {completingNode === node.title
                    ? "Running..."
                    : completingNode
                      ? "Agent busy..."
                      : "Complete"}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))}
        </div>
      </div>

      <Sheet
        onOpenChange={(open) => !open && setSelectedNode(null)}
        open={!!selectedNode}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{selectedNode?.title}</SheetTitle>
            <SheetDescription>Node Details</SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            <p className="whitespace-pre-wrap text-sm">
              {selectedNode?.description}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
