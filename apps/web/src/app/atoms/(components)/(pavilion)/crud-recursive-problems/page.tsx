"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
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
  type ProblemWithChildren,
  type StartedProject,
  startProblem,
  updateProblem,
} from "./actions";

// Build a tree structure from flat problems array
function buildProblemTree(flatProblems: Problem[]): ProblemWithChildren[] {
  const problemMap = new Map<string, ProblemWithChildren>();
  const roots: ProblemWithChildren[] = [];

  // First pass: create all nodes with empty children arrays
  for (const problem of flatProblems) {
    problemMap.set(problem.id, { ...problem, children: [] });
  }

  // Second pass: link children to parents
  for (const problem of flatProblems) {
    const node = problemMap.get(problem.id)!;
    if (problem.parentProblemId === null) {
      roots.push(node);
    } else {
      const parent = problemMap.get(problem.parentProblemId);
      if (parent) {
        parent.children.push(node);
      } else {
        // Parent not found, treat as root
        roots.push(node);
      }
    }
  }

  return roots;
}

type ProblemStatus = "pending" | "in-progress" | "completed";

function getProblemStatus(problem: Problem): ProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "pending";
}

function StatusBadge({
  status,
  small,
}: {
  status: ProblemStatus;
  small?: boolean;
}) {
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

  return (
    <Badge
      className={small ? "px-1.5 py-0 text-[10px]" : ""}
      variant={config[status].variant}
    >
      {config[status].label}
    </Badge>
  );
}

interface ProblemCardProps {
  problem: ProblemWithChildren;
  depth: number;
  onEdit: (problem: Problem) => void;
  onDelete: (problem: Problem) => void;
  onStart: (problem: Problem) => void;
  onComplete: (problem: Problem) => void;
  onAddChild: (parentId: string) => void;
  expandedIds: Set<string>;
  toggleExpanded: (id: string) => void;
  highlightedId: string | null;
}

function ProblemCard({
  problem,
  depth,
  onEdit,
  onDelete,
  onStart,
  onComplete,
  onAddChild,
  expandedIds,
  toggleExpanded,
  highlightedId,
}: ProblemCardProps) {
  const status = getProblemStatus(problem);
  const hasChildren = problem.children.length > 0;
  const isExpanded = expandedIds.has(problem.id);
  const isRoot = depth === 0;
  const isHighlighted = problem.id === highlightedId;

  return (
    <div className={isRoot ? "" : "ml-4 border-muted border-l-2 pl-3"}>
      <Card
        className={`group transition-shadow hover:shadow-md ${
          isRoot ? "" : "bg-muted/30"
        } ${isHighlighted ? "ring-2 ring-primary ring-offset-2" : ""}`}
      >
        <CardContent
          className={`flex items-center gap-3 ${isRoot ? "p-4" : "p-3"}`}
        >
          {hasChildren ? (
            <Button
              className="h-6 w-6 shrink-0"
              onClick={() => toggleExpanded(problem.id)}
              size="icon"
              variant="ghost"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          ) : (
            <div className="w-6 shrink-0" />
          )}

          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="mb-1 flex items-center gap-2">
              <h3 className={`truncate font-medium ${isRoot ? "" : "text-sm"}`}>
                {problem.title}
              </h3>
              <StatusBadge small={!isRoot} status={status} />
              {hasChildren && (
                <span className="text-muted-foreground text-xs">
                  ({problem.children.length} sub)
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              className="h-7 w-7 hover:bg-purple-100 hover:text-purple-700"
              onClick={() => onAddChild(problem.id)}
              size="icon"
              title="Add subproblem"
              variant="ghost"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            {status === "pending" && (
              <Button
                className="h-7 w-7 hover:bg-blue-100 hover:text-blue-700"
                onClick={() => onStart(problem)}
                size="icon"
                title="Start problem"
                variant="ghost"
              >
                <Play className="h-3.5 w-3.5" />
              </Button>
            )}
            {status === "in-progress" && (
              <Button
                className="h-7 w-7 hover:bg-green-100 hover:text-green-700"
                onClick={() => onComplete(problem)}
                size="icon"
                title="Complete problem"
                variant="ghost"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
              </Button>
            )}
            <Button
              className="h-7 w-7 hover:bg-blue-100 hover:text-blue-700"
              onClick={() => onEdit(problem)}
              size="icon"
              title="Edit problem"
              variant="ghost"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              className="h-7 w-7 hover:bg-red-100 hover:text-red-700"
              onClick={() => onDelete(problem)}
              size="icon"
              title="Delete problem"
              variant="ghost"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {hasChildren && isExpanded && (
        <div className="mt-2 space-y-2">
          {problem.children.map((child) => (
            <ProblemCard
              depth={depth + 1}
              expandedIds={expandedIds}
              highlightedId={highlightedId}
              key={child.id}
              onAddChild={onAddChild}
              onComplete={onComplete}
              onDelete={onDelete}
              onEdit={onEdit}
              onStart={onStart}
              problem={child}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CrudRecursiveProblemsPage() {
  const [project, setProject] = useState<StartedProject | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [problemTree, setProblemTree] = useState<ProblemWithChildren[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingProblem, setEditingProblem] = useState<Problem | null>(null);
  const [deletingProblem, setDeletingProblem] = useState<Problem | null>(null);
  const [parentProblemId, setParentProblemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const proj = await getRandomStartedProject();
      setProject(proj);
      if (proj) {
        const data = await getProblemsByProject(proj.id);
        setProblems(data);
        setProblemTree(buildProblemTree(data));
        // Auto-expand all nodes by default
        setExpandedIds(new Set(data.map((p) => p.id)));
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

  // Update tree when problems change
  useEffect(() => {
    setProblemTree(buildProblemTree(problems));
  }, [problems]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  // Get ancestors of a problem (parent chain up to root)
  function getAncestors(problemId: string): string[] {
    const ancestors: string[] = [];
    let currentId: string | null = problemId;
    while (currentId) {
      const current = problems.find((p) => p.id === currentId);
      if (current?.parentProblemId) {
        ancestors.push(current.parentProblemId);
        currentId = current.parentProblemId;
      } else {
        break;
      }
    }
    return ancestors;
  }

  function handleSearch(query: string) {
    setSearchQuery(query);

    if (!query.trim()) {
      // Clear search: expand all, no highlight
      setHighlightedId(null);
      setExpandedIds(new Set(problems.map((p) => p.id)));
      return;
    }

    const lowerQuery = query.toLowerCase();
    // Find first matching problem (by title or description)
    const match = problems.find(
      (p) =>
        p.title.toLowerCase().includes(lowerQuery) ||
        p.description.toLowerCase().includes(lowerQuery)
    );

    if (match) {
      // Expand only ancestors of the match
      const ancestorIds = getAncestors(match.id);
      setExpandedIds(new Set(ancestorIds));
      setHighlightedId(match.id);
    } else {
      // No match: collapse all, no highlight
      setExpandedIds(new Set());
      setHighlightedId(null);
    }
  }

  function openCreateDialog(parentId: string | null = null) {
    setEditingProblem(null);
    setParentProblemId(parentId);
    setTitle("");
    setDescription("");
    setError(null);
    setIsDialogOpen(true);
  }

  function openEditDialog(problem: Problem) {
    setEditingProblem(problem);
    setParentProblemId(problem.parentProblemId);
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
          parentProblemId,
          title: title.trim(),
          description: description.trim(),
        });
        if (result.success && result.problem) {
          setProblems((prev) => [...prev, result.problem!]);
          // Auto-expand parent if creating a subproblem
          if (parentProblemId) {
            setExpandedIds((prev) => new Set([...prev, parentProblemId]));
          }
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
        // Remove the deleted problem and all its descendants
        const idsToRemove = new Set<string>();
        function collectIds(id: string) {
          idsToRemove.add(id);
          for (const p of problems) {
            if (p.parentProblemId === id) {
              collectIds(p.id);
            }
          }
        }
        collectIds(deletingProblem.id);
        setProblems((prev) => prev.filter((p) => !idsToRemove.has(p.id)));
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

  // Find parent problem title for dialog context
  const parentProblem = parentProblemId
    ? problems.find((p) => p.id === parentProblemId)
    : null;

  // Count descendants for delete warning
  function countDescendants(id: string): number {
    let count = 0;
    for (const p of problems) {
      if (p.parentProblemId === id) {
        count += 1 + countDescendants(p.id);
      }
    }
    return count;
  }

  const descendantCount = deletingProblem
    ? countDescendants(deletingProblem.id)
    : 0;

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
          <h1 className="font-bold text-2xl">Recursive Problems</h1>
          <p className="text-muted-foreground text-sm">
            Managing hierarchical problems for: {project.title}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="w-64 pl-9"
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search problems..."
              value={searchQuery}
            />
          </div>
          <Button className="gap-2" onClick={() => openCreateDialog(null)}>
            <Plus className="h-4 w-4" />
            New Root Problem
          </Button>
        </div>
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
        {problemTree.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <p className="mb-4 text-muted-foreground">
              No problems yet for this project
            </p>
            <Button onClick={() => openCreateDialog(null)} variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              Add your first problem
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {problemTree.map((problem) => (
              <ProblemCard
                depth={0}
                expandedIds={expandedIds}
                highlightedId={highlightedId}
                key={problem.id}
                onAddChild={openCreateDialog}
                onComplete={handleComplete}
                onDelete={openDeleteDialog}
                onEdit={openEditDialog}
                onStart={handleStart}
                problem={problem}
                toggleExpanded={toggleExpanded}
              />
            ))}
            <Card
              className="flex cursor-pointer items-center justify-center border-dashed p-4 transition-colors hover:bg-accent/50"
              onClick={() => openCreateDialog(null)}
            >
              <div className="flex items-center gap-2 text-muted-foreground">
                <Plus className="h-5 w-5" />
                <span>Add another root problem</span>
              </div>
            </Card>
          </div>
        )}
      </div>

      <Dialog onOpenChange={setIsDialogOpen} open={isDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingProblem
                ? "Edit Problem"
                : parentProblem
                  ? "Add Subproblem"
                  : "Create Root Problem"}
            </DialogTitle>
            <DialogDescription>
              {editingProblem
                ? "Update the details of this problem."
                : parentProblem
                  ? `Adding a subproblem under "${parentProblem.title}"`
                  : "Add a new top-level problem to break down this project."}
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
              &quot;?
              {descendantCount > 0 && (
                <span className="mt-2 block font-medium text-red-600">
                  This will also delete {descendantCount} subproblem
                  {descendantCount > 1 ? "s" : ""}!
                </span>
              )}
              <span className="mt-1 block">This action cannot be undone.</span>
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
