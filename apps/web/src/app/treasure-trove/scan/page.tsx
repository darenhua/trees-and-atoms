"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  type BusinessIdea,
  extractIdeasFromFile,
  type FileNode,
  type LoadFilesResult,
  loadMarkdownFiles,
  loadProjectIdeas,
  pushIdeasToDatabase,
  resetJsonFiles,
} from "./actions";

type ProjectIdea = {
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

type FileState = {
  node: FileNode;
  status: "pending" | "processing" | "success" | "empty" | "error";
  ideas: BusinessIdea[];
  error?: string;
};

const CONCURRENT_EXTRACTIONS = 3;
const PAGE_SIZE = 10;
const FETCH_MORE_THRESHOLD = 6;

function getStatusColor(status: FileState["status"]): string {
  switch (status) {
    case "pending":
      return "bg-blue-500/20 border-blue-500/50";
    case "processing":
      return "bg-yellow-500/20 border-yellow-500/50";
    case "success":
      return "bg-green-500/20 border-green-500/50";
    case "empty":
      return "bg-gray-500/20 border-gray-500/50";
    case "error":
      return "bg-red-500/20 border-red-500/50";
  }
}

function getStatusBadge(status: FileState["status"]): React.ReactNode {
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center rounded-full bg-blue-500/20 px-2 py-0.5 font-medium text-blue-600 text-xs dark:text-blue-400">
          Pending
        </span>
      );
    case "processing":
      return (
        <span className="inline-flex items-center rounded-full bg-yellow-500/20 px-2 py-0.5 font-medium text-xs text-yellow-600 dark:text-yellow-400">
          Processing...
        </span>
      );
    case "success":
      return (
        <span className="inline-flex items-center rounded-full bg-green-500/20 px-2 py-0.5 font-medium text-green-600 text-xs dark:text-green-400">
          Ideas Found
        </span>
      );
    case "empty":
      return (
        <span className="inline-flex items-center rounded-full bg-gray-500/20 px-2 py-0.5 font-medium text-gray-600 text-xs dark:text-gray-400">
          No Ideas
        </span>
      );
    case "error":
      return (
        <span className="inline-flex items-center rounded-full bg-red-500/20 px-2 py-0.5 font-medium text-red-600 text-xs dark:text-red-400">
          Error
        </span>
      );
  }
}

function IdeaCard({ idea }: { idea: BusinessIdea }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">{idea.title}</CardTitle>
        <CardDescription>{idea.summary}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <p className="mb-1 font-medium text-muted-foreground text-xs">Tags</p>
          <div className="flex flex-wrap gap-1">
            {idea.tags.map((tag) => (
              <span
                className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary text-xs"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 font-medium text-muted-foreground text-xs">
            Original Notes
          </p>
          <div className="rounded-md bg-muted/50 p-2">
            <p className="whitespace-pre-wrap text-xs">
              {idea.exactDescription}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function FileCard({ file }: { file: FileState }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-lg border p-3 transition-colors ${getStatusColor(file.status)}`}
    >
      <div className="flex items-center justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-sm">
              {file.node.name}
            </span>
            {getStatusBadge(file.status)}
          </div>
          <p className="truncate text-muted-foreground text-xs">
            {file.node.path}
          </p>
        </div>
        {file.ideas.length > 0 && (
          <Button
            className="ml-2 shrink-0"
            onClick={() => setExpanded(!expanded)}
            size="sm"
            variant="secondary"
          >
            {expanded
              ? "Hide"
              : `Show ${file.ideas.length} idea${file.ideas.length > 1 ? "s" : ""}`}
          </Button>
        )}
      </div>

      {file.error && (
        <p className="mt-2 text-red-600 text-xs dark:text-red-400">
          {file.error}
        </p>
      )}

      {expanded && file.ideas.length > 0 && (
        <div className="mt-3 space-y-3">
          {file.ideas.map((idea) => (
            <IdeaCard idea={idea} key={idea.title} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ScanPage() {
  const [dirPath, setDirPath] = useState("");
  const [files, setFiles] = useState<Map<string, FileState>>(new Map());
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalFiles, setTotalFiles] = useState(0);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [savedIdeas, setSavedIdeas] = useState<ProjectIdea[]>([]);
  const [isPushingToDb, setIsPushingToDb] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  // Refs for managing the extraction queue
  const currentPageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const isFetchingRef = useRef(false);
  const activeExtractionsRef = useRef(0);
  const queueRef = useRef<FileNode[]>([]);
  const processedPathsRef = useRef<Set<string>>(new Set());

  const filesList = Array.from(files.values());
  const stats = {
    total: filesList.length,
    pending: filesList.filter((f) => f.status === "pending").length,
    processing: filesList.filter((f) => f.status === "processing").length,
    success: filesList.filter((f) => f.status === "success").length,
    empty: filesList.filter((f) => f.status === "empty").length,
    error: filesList.filter((f) => f.status === "error").length,
    totalIdeas: filesList.reduce((acc, f) => acc + f.ideas.length, 0),
  };

  const unprocessedCount = stats.pending + stats.processing;

  const updateFileState = useCallback(
    (path: string, update: Partial<FileState>) => {
      setFiles((prev) => {
        const next = new Map(prev);
        const existing = next.get(path);
        if (existing) {
          next.set(path, { ...existing, ...update });
        }
        return next;
      });
    },
    []
  );

  const addFiles = useCallback((newFiles: FileNode[]) => {
    setFiles((prev) => {
      const next = new Map(prev);
      for (const node of newFiles) {
        if (!next.has(node.path)) {
          next.set(node.path, {
            node,
            status: "pending",
            ideas: [],
          });
        }
      }
      return next;
    });
  }, []);

  const processNextInQueue = useCallback(async () => {
    const node = queueRef.current.shift();
    if (!node) {
      return;
    }

    if (processedPathsRef.current.has(node.path)) {
      processNextInQueue();
      return;
    }

    processedPathsRef.current.add(node.path);
    activeExtractionsRef.current++;

    updateFileState(node.path, { status: "processing" });

    try {
      const result = await extractIdeasFromFile(
        node.path,
        node.name,
        node.content
      );

      updateFileState(node.path, {
        status: result.status,
        ideas: result.ideas,
        error: result.error,
      });
    } catch (err) {
      updateFileState(node.path, {
        status: "error",
        error: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      activeExtractionsRef.current--;
    }
  }, [updateFileState]);

  const fetchMoreFiles = useCallback(
    async (dirPathValue: string) => {
      if (isFetchingRef.current || !hasMoreRef.current) {
        return;
      }

      isFetchingRef.current = true;

      try {
        const result: LoadFilesResult = await loadMarkdownFiles(
          dirPathValue,
          currentPageRef.current,
          PAGE_SIZE
        );

        currentPageRef.current++;
        hasMoreRef.current = result.hasMore;
        setTotalFiles(result.total);

        addFiles(result.files);
        queueRef.current.push(...result.files);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load more files"
        );
      } finally {
        isFetchingRef.current = false;
      }
    },
    [addFiles]
  );

  const runExtractionLoop = useCallback(
    async (dirPathValue: string) => {
      while (true) {
        const currentUnprocessed =
          queueRef.current.length + activeExtractionsRef.current;
        if (currentUnprocessed < FETCH_MORE_THRESHOLD && hasMoreRef.current) {
          await fetchMoreFiles(dirPathValue);
        }

        while (
          activeExtractionsRef.current < CONCURRENT_EXTRACTIONS &&
          queueRef.current.length > 0
        ) {
          processNextInQueue();
        }

        if (
          queueRef.current.length === 0 &&
          activeExtractionsRef.current === 0 &&
          !hasMoreRef.current
        ) {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    },
    [fetchMoreFiles, processNextInQueue]
  );

  async function handleProcess() {
    if (!dirPath.trim()) {
      setError("Please enter a directory path");
      return;
    }

    setFiles(new Map());
    setError(null);
    setIsProcessing(true);
    setTotalFiles(0);
    currentPageRef.current = 0;
    hasMoreRef.current = true;
    isFetchingRef.current = false;
    activeExtractionsRef.current = 0;
    queueRef.current = [];
    processedPathsRef.current = new Set();

    try {
      // Reset JSON files before processing
      const resetResult = await resetJsonFiles();
      if (!resetResult.success) {
        setError(resetResult.error ?? "Failed to reset JSON files");
        setIsProcessing(false);
        return;
      }

      await fetchMoreFiles(dirPath);
      await runExtractionLoop(dirPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process files");
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleOpenModal() {
    setPushMessage(null);
    const result = await loadProjectIdeas();
    if (result.success) {
      setSavedIdeas(result.ideas);
    }
    setIsModalOpen(true);
  }

  async function handlePushToDatabase() {
    if (savedIdeas.length === 0) return;

    setIsPushingToDb(true);
    setPushMessage(null);

    try {
      const result = await pushIdeasToDatabase(savedIdeas);

      if (result.success) {
        setPushMessage(`Successfully pushed ${result.count} ideas to database`);
      } else {
        setPushMessage(`Error: ${result.error}`);
      }
    } catch (err) {
      setPushMessage(
        `Error: ${err instanceof Error ? err.message : "Failed to push"}`
      );
    } finally {
      setIsPushingToDb(false);
    }
  }

  return (
    <div className="container mx-auto max-w-4xl p-6">
      <div className="my-3 flex items-center gap-4">
        <Button asChild size="sm" variant="ghost">
          <Link href="/treasure-trove">
            <ArrowLeftIcon className="mr-2 h-4 w-4" />
            Back
          </Link>
        </Button>
      </div>

      <h1 className="mb-2 font-bold text-2xl">Scan & Extract Business Ideas</h1>
      <p className="mb-6 text-muted-foreground text-sm">
        Scan your Obsidian vault and extract business ideas from each markdown
        file using Claude AI. Clicking Process will reset the JSON files first.
      </p>

      <div className="mb-6 flex gap-4">
        <Input
          className="flex-1"
          onChange={(e) => setDirPath(e.target.value)}
          placeholder="Enter directory path (e.g., /path/to/obsidian/vault)"
          type="text"
          value={dirPath}
        />
        <Button disabled={isProcessing} onClick={handleProcess}>
          {isProcessing ? "Processing..." : "Process"}
        </Button>
      </div>

      <div className="mb-6 flex items-center gap-2">
        {stats.totalIdeas > 0 && (
          <span className="text-muted-foreground text-sm">
            {stats.totalIdeas} ideas saved to project-ideas.json
          </span>
        )}
        <Button onClick={handleOpenModal} variant="outline">
          View Saved Ideas
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-md bg-red-100 p-4 text-red-700 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {(stats.total > 0 || totalFiles > 0) && (
        <div className="mb-6 flex flex-wrap gap-4 rounded-lg border bg-muted/30 p-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Total Files:</span>{" "}
            <span className="font-medium">
              {stats.total}
              {totalFiles > stats.total && ` / ${totalFiles}`}
            </span>
          </div>
          {stats.pending > 0 && (
            <div className="text-sm">
              <span className="text-blue-600 dark:text-blue-400">Pending:</span>{" "}
              <span className="font-medium">{stats.pending}</span>
            </div>
          )}
          {stats.processing > 0 && (
            <div className="text-sm">
              <span className="text-yellow-600 dark:text-yellow-400">
                Processing:
              </span>{" "}
              <span className="font-medium">{stats.processing}</span>
            </div>
          )}
          <div className="text-sm">
            <span className="text-green-600 dark:text-green-400">
              With Ideas:
            </span>{" "}
            <span className="font-medium">{stats.success}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-600 dark:text-gray-400">No Ideas:</span>{" "}
            <span className="font-medium">{stats.empty}</span>
          </div>
          {stats.error > 0 && (
            <div className="text-sm">
              <span className="text-red-600 dark:text-red-400">Errors:</span>{" "}
              <span className="font-medium">{stats.error}</span>
            </div>
          )}
          <div className="text-sm">
            <span className="text-primary">Total Ideas:</span>{" "}
            <span className="font-medium">{stats.totalIdeas}</span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {filesList.map((file) => (
          <FileCard file={file} key={file.node.path} />
        ))}
      </div>

      {!isProcessing && stats.total > 0 && unprocessedCount === 0 && (
        <div className="mt-6 text-muted-foreground text-sm">
          Completed processing {stats.total} file{stats.total !== 1 ? "s" : ""}.
          Found {stats.totalIdeas} business idea
          {stats.totalIdeas !== 1 ? "s" : ""}.
        </div>
      )}

      <Dialog onOpenChange={setIsModalOpen} open={isModalOpen}>
        <DialogContent className="max-h-[80vh] max-w-4xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>Saved Project Ideas</DialogTitle>
            <DialogDescription>
              {savedIdeas.length} ideas saved to project-ideas.json
            </DialogDescription>
          </DialogHeader>

          {pushMessage && (
            <div
              className={`rounded-md p-3 text-sm ${
                pushMessage.startsWith("Error")
                  ? "bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                  : "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400"
              }`}
            >
              {pushMessage}
            </div>
          )}

          <div className="max-h-[50vh] overflow-auto">
            <pre className="rounded-md bg-muted p-4 font-mono text-xs">
              {JSON.stringify(savedIdeas, null, 2)}
            </pre>
          </div>

          <DialogFooter>
            {savedIdeas.length > 0 && (
              <Button disabled={isPushingToDb} onClick={handlePushToDatabase}>
                {isPushingToDb
                  ? "Pushing..."
                  : `Push ${savedIdeas.length} Ideas to Database`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
