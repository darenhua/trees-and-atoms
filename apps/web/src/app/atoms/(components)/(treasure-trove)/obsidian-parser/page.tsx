"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { type FileNode, processFileSystem } from "./actions";

export default function ObsidianParserPage() {
  const [dirPath, setDirPath] = useState("");
  const [nodes, setNodes] = useState<FileNode[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function handleProcess() {
    if (!dirPath.trim()) {
      setError("Please enter a directory path");
      return;
    }

    setNodes([]);
    setError(null);
    setIsProcessing(true);

    startTransition(async () => {
      try {
        const stream = await processFileSystem(dirPath);
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.trim()) {
              const node = JSON.parse(line) as FileNode;
              setNodes((prev) => [...prev, node]);
            }
          }
        }

        if (buffer.trim()) {
          const node = JSON.parse(buffer) as FileNode;
          setNodes((prev) => [...prev, node]);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to process files"
        );
      } finally {
        setIsProcessing(false);
      }
    });
  }

  return (
    <div className="container mx-auto max-w-4xl p-6">
      <h1 className="mb-6 font-bold text-2xl">Obsidian Parser</h1>

      <div className="mb-6 flex gap-4">
        <Input
          className="flex-1"
          onChange={(e) => setDirPath(e.target.value)}
          placeholder="Enter directory path (e.g., /path/to/obsidian/vault)"
          type="text"
          value={dirPath}
        />
        <Button disabled={isProcessing || isPending} onClick={handleProcess}>
          {isProcessing ? "Processing..." : "Process"}
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-md bg-red-100 p-4 text-red-700 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {isProcessing && (
        <div className="mb-4 text-muted-foreground">
          {nodes.length === 0
            ? "Starting traversal..."
            : `Processing... ${nodes.length} file${nodes.length !== 1 ? "s" : ""} processed`}
        </div>
      )}

      <div className="space-y-4">
        {nodes.map((node, index) => (
          <Card className="p-4" key={`${node.path}-${index}`}>
            <div className="mb-1 font-medium text-muted-foreground text-sm">
              {node.name}
            </div>
            <div className="mb-2 truncate text-muted-foreground/60 text-xs">
              {node.path}
            </div>
            {node.preview && (
              <div className="whitespace-pre-wrap rounded bg-muted/50 p-3 font-mono text-sm">
                {node.preview}
                {node.preview.length >= 100 && "..."}
              </div>
            )}
          </Card>
        ))}
      </div>

      {!isProcessing && nodes.length > 0 && (
        <div className="mt-6 text-muted-foreground text-sm">
          Processed {nodes.length} file{nodes.length !== 1 ? "s" : ""}
        </div>
      )}
    </div>
  );
}
