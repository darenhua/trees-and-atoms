"use client";

import {
  CheckCircle2,
  Loader2,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  completeProblem,
  createProblem,
  deleteProblem,
  getProblemsByProject,
  getRandomStartedProject,
  type Problem,
  type StartedProject,
  startProblem,
  updateProblem,
} from "./actions";

type ProblemStatus = "pending" | "in-progress" | "completed";

function getProblemStatus(problem: Problem): ProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "pending";
}

function StatusBadge({ status }: { status: ProblemStatus }) {
  const config: Record<
    ProblemStatus,
    {
      variant: "default" | "secondary" | "destructive" | "outline";
      label: string;
    }
  > = {
    pending: { variant: "secondary", label: "Pending" },
    "in-progress": { variant: "default", label: "In Progress" },
    completed: { variant: "outline", label: "Completed" },
  };

  return <Badge variant={config[status].variant}>{config[status].label}</Badge>;
}

export default function CrudProblemsPage() {
  const [project, setProject] = useState<StartedProject | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingProblem, setEditingProblem] = useState<Problem | null>(null);
  const [deletingProblem, setDeletingProblem] = useState<Problem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const proj = await getRandomStartedProject();
      setProject(proj);
      if (proj) {
        const data = await getProblemsByProject(proj.id);
        setProblems(data);
      }
    } catch {
      setError("Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateDialog() {
    setEditingProblem(null);
    setTitle("");
    setDescription("");
    setError(null);
    setIsDialogOpen(true);
  }

  function openEditDialog(problem: Problem) {
    setEditingProblem(problem);
    setTitle(problem.title);
    setDescription(problem.description);
    setError(null);
    setIsDialogOpen(true);
  }

  function openDeleteDialog(problem: Problem) {
    setDeletingProblem(problem);
    setIsDeleteDialogOpen(true);
  }

  async function handleSave() {
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    if (!description.trim()) {
      setError("Description is required");
      return;
    }
    if (!project) {
      setError("No project selected");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      if (editingProblem) {
        const result = await updateProblem(editingProblem.id, {
          title: title.trim(),
          description: description.trim(),
        });
        if (result.success && result.problem) {
          setProblems((prev) =>
            prev.map((p) => (p.id === editingProblem.id ? result.problem! : p))
          );
          setIsDialogOpen(false);
        } else {
          setError(result.error ?? "Failed to update problem");
        }
      } else {
        const result = await createProblem({
          projectIdeaId: project.id,
          title: title.trim(),
          description: description.trim(),
        });
        if (result.success && result.problem) {
          setProblems((prev) => [...prev, result.problem!]);
          setIsDialogOpen(false);
        } else {
          setError(result.error ?? "Failed to create problem");
        }
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingProblem) return;

    setIsDeleting(true);
    try {
      const result = await deleteProblem(deletingProblem.id);
      if (result.success) {
        setProblems((prev) => prev.filter((p) => p.id !== deletingProblem.id));
        setIsDeleteDialogOpen(false);
        setDeletingProblem(null);
      } else {
        setError(result.error ?? "Failed to delete problem");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleStart(problem: Problem) {
    try {
      const result = await startProblem(problem.id);
      if (result.success && result.problem) {
        setProblems((prev) =>
          prev.map((p) => (p.id === problem.id ? result.problem! : p))
        );
      } else {
        setError(result.error ?? "Failed to start problem");
      }
    } catch {
      setError("An unexpected error occurred");
    }
  }

  async function handleComplete(problem: Problem) {
    try {
      const result = await completeProblem(problem.id);
      if (result.success && result.problem) {
        setProblems((prev) =>
          prev.map((p) => (p.id === problem.id ? result.problem! : p))
        );
      } else {
        setError(result.error ?? "Failed to complete problem");
      }
    } catch {
      setError("An unexpected error occurred");
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">
          No started projects found. Start a project first to add problems.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <div>
          <h1 className="font-bold text-2xl">Problems</h1>
          <p className="text-muted-foreground text-sm">
            Managing problems for: {project.title}
          </p>
        </div>
        <Button className="gap-2" onClick={openCreateDialog}>
          <Plus className="h-4 w-4" />
          New Problem
        </Button>
      </div>

      {error && (
        <div className="mx-4 mt-4 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
          <button
            className="ml-2 text-red-600 hover:text-red-800"
            onClick={() => setError(null)}
            type="button"
          >
            <X className="inline h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        {problems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <p className="mb-4 text-muted-foreground">
              No problems yet for this project
            </p>
            <Button onClick={openCreateDialog} variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              Add your first problem
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {problems.map((problem) => {
              const status = getProblemStatus(problem);
              return (
                <Card
                  className="group transition-shadow hover:shadow-md"
                  key={problem.id}
                >
                  <CardContent className="flex items-center gap-4 p-4">
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="mb-1 flex items-center gap-2">
                        <h3 className="truncate font-medium">
                          {problem.title}
                        </h3>
                        <StatusBadge status={status} />
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      {status === "pending" && (
                        <Button
                          className="hover:bg-blue-100 hover:text-blue-700"
                          onClick={() => handleStart(problem)}
                          size="icon"
                          title="Start problem"
                          variant="ghost"
                        >
                          <Play className="h-4 w-4" />
                        </Button>
                      )}
                      {status === "in-progress" && (
                        <Button
                          className="hover:bg-green-100 hover:text-green-700"
                          onClick={() => handleComplete(problem)}
                          size="icon"
                          title="Complete problem"
                          variant="ghost"
                        >
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                        </Button>
                      )}
                      <Button
                        className="hover:bg-blue-100 hover:text-blue-700"
                        onClick={() => openEditDialog(problem)}
                        size="icon"
                        title="Edit problem"
                        variant="ghost"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        className="hover:bg-red-100 hover:text-red-700"
                        onClick={() => openDeleteDialog(problem)}
                        size="icon"
                        title="Delete problem"
                        variant="ghost"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            <Card
              className="flex cursor-pointer items-center justify-center border-dashed p-4 transition-colors hover:bg-accent/50"
              onClick={openCreateDialog}
            >
              <div className="flex items-center gap-2 text-muted-foreground">
                <Plus className="h-5 w-5" />
                <span>Add another problem</span>
              </div>
            </Card>
          </div>
        )}
      </div>

      <Dialog onOpenChange={setIsDialogOpen} open={isDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingProblem ? "Edit Problem" : "Create New Problem"}
            </DialogTitle>
            <DialogDescription>
              {editingProblem
                ? "Update the details of this problem."
                : "Add a new problem to break down this project."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="font-medium text-sm" htmlFor="title">
                Title *
              </label>
              <Input
                id="title"
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter problem title..."
                value={title}
              />
            </div>
            <div className="space-y-2">
              <label className="font-medium text-sm" htmlFor="description">
                Description *
              </label>
              <Textarea
                className="min-h-[80px]"
                id="description"
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the problem..."
                value={description}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={isSaving}
              onClick={() => setIsDialogOpen(false)}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              disabled={isSaving || !title.trim() || !description.trim()}
              onClick={handleSave}
            >
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : editingProblem ? (
                "Update"
              ) : (
                "Create"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setIsDeleteDialogOpen} open={isDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Problem</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &quot;{deletingProblem?.title}
              &quot;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              disabled={isDeleting}
              onClick={() => setIsDeleteDialogOpen(false)}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              disabled={isDeleting}
              onClick={handleDelete}
              variant="destructive"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
