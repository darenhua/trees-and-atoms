"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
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
import {
  loadObsidianNotesFromJson,
  loadProjectIdeasFromJson,
  pushIdeasToDatabase,
} from "./actions";

type ObsidianNoteStatus = {
  obsidianPath: string;
  obsidianTitle: string;
  completionStatus: "No Ideas" | "Ideas Found" | "Error" | null;
  numIdeasFound: number | null;
};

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
  path: string;
  name: string;
  status: "success" | "empty" | "error";
  ideas: ProjectIdea[];
};

function getStatusColor(status: FileState["status"]): string {
  switch (status) {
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

function IdeaCard({ idea }: { idea: ProjectIdea }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">{idea.title}</CardTitle>
        <CardDescription>{idea.description}</CardDescription>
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
            <span className="truncate font-medium text-sm">{file.name}</span>
            {getStatusBadge(file.status)}
          </div>
          <p className="truncate text-muted-foreground text-xs">{file.path}</p>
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

      {expanded && file.ideas.length > 0 && (
        <div className="mt-3 space-y-3">
          {file.ideas.map((idea) => (
            <IdeaCard idea={idea} key={idea.id} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReviewPage() {
  const [files, setFiles] = useState<FileState[]>([]);
  const [allIdeas, setAllIdeas] = useState<ProjectIdea[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPushingToDb, setIsPushingToDb] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        const [obsidianResult, ideasResult] = await Promise.all([
          loadObsidianNotesFromJson(),
          loadProjectIdeasFromJson(),
        ]);

        if (!obsidianResult.success) {
          setError(obsidianResult.error ?? "Failed to load obsidian notes");
          setIsLoading(false);
          return;
        }

        if (!ideasResult.success) {
          setError(ideasResult.error ?? "Failed to load project ideas");
          setIsLoading(false);
          return;
        }

        setAllIdeas(ideasResult.ideas);

        // Group ideas by obsidian file
        const ideasByFile = new Map<string, ProjectIdea[]>();
        for (const idea of ideasResult.ideas) {
          const filePath = idea.obsidianFilepath ?? "unknown";
          const existing = ideasByFile.get(filePath) ?? [];
          existing.push(idea);
          ideasByFile.set(filePath, existing);
        }

        // Build file states from obsidian notes
        const fileStates: FileState[] = obsidianResult.notes.map(
          (note: ObsidianNoteStatus) => {
            const ideas = ideasByFile.get(note.obsidianPath) ?? [];
            let status: FileState["status"] = "empty";
            if (note.completionStatus === "Error") {
              status = "error";
            } else if (note.completionStatus === "Ideas Found") {
              status = "success";
            }

            return {
              path: note.obsidianPath,
              name: note.obsidianTitle,
              status,
              ideas,
            };
          }
        );

        setFiles(fileStates);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const stats = {
    total: files.length,
    success: files.filter((f) => f.status === "success").length,
    empty: files.filter((f) => f.status === "empty").length,
    error: files.filter((f) => f.status === "error").length,
    totalIdeas: allIdeas.length,
  };

  async function handleOpenModal() {
    setPushMessage(null);
    setIsModalOpen(true);
  }

  async function handlePushToDatabase() {
    if (allIdeas.length === 0) return;

    setIsPushingToDb(true);
    setPushMessage(null);

    try {
      const result = await pushIdeasToDatabase(allIdeas);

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

  if (isLoading) {
    return (
      <div className="container mx-auto max-w-4xl p-6">
        <p className="text-muted-foreground">Loading saved data...</p>
      </div>
    );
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

      <h1 className="mb-2 font-bold text-2xl">Review Saved Ideas</h1>
      <p className="mb-6 text-muted-foreground text-sm">
        Review previously extracted business ideas from your Obsidian vault
      </p>

      <div className="mb-6 flex items-center gap-2">
        {stats.totalIdeas > 0 && (
          <span className="text-muted-foreground text-sm">
            {stats.totalIdeas} ideas in project-ideas.json
          </span>
        )}
        <Button onClick={handleOpenModal} variant="outline">
          View All Ideas
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-md bg-red-100 p-4 text-red-700 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {stats.total > 0 && (
        <div className="mb-6 flex flex-wrap gap-4 rounded-lg border bg-muted/30 p-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Total Files:</span>{" "}
            <span className="font-medium">{stats.total}</span>
          </div>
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
        {files.map((file) => (
          <FileCard file={file} key={file.path} />
        ))}
      </div>

      {files.length === 0 && !error && (
        <div className="text-muted-foreground text-sm">
          No saved data found. Use the Scan feature to extract ideas from your
          Obsidian vault.
        </div>
      )}

      <Dialog onOpenChange={setIsModalOpen} open={isModalOpen}>
        <DialogContent className="max-h-[80vh] max-w-4xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>Saved Project Ideas</DialogTitle>
            <DialogDescription>
              {allIdeas.length} ideas saved to project-ideas.json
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
              {JSON.stringify(allIdeas, null, 2)}
            </pre>
          </div>

          <DialogFooter>
            {allIdeas.length > 0 && (
              <Button disabled={isPushingToDb} onClick={handlePushToDatabase}>
                {isPushingToDb
                  ? "Pushing..."
                  : `Push ${allIdeas.length} Ideas to Database`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
