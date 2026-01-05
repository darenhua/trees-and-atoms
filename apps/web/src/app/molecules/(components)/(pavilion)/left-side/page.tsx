"use client";

import {
  Background,
  type Edge,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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

// ============== TYPES ==============

type ProblemStatus =
  | "not-started"
  | "in-progress"
  | "completed"
  | "approved"
  | "blocked";

function deriveProblemStatus(problem: Problem): ProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "not-started";
}

// ============== SHARED UTILITIES ==============

function buildProblemTree(flatProblems: Problem[]): ProblemWithChildren[] {
  const problemMap = new Map<string, ProblemWithChildren>();
  const roots: ProblemWithChildren[] = [];

  for (const problem of flatProblems) {
    problemMap.set(problem.id, { ...problem, children: [] });
  }

  for (const problem of flatProblems) {
    const node = problemMap.get(problem.id);
    if (!node) continue;

    if (problem.parentProblemId === null) {
      roots.push(node);
    } else {
      const parent = problemMap.get(problem.parentProblemId);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    }
  }

  return roots;
}

// ============== EDIT VIEW COMPONENTS ==============

type EditProblemStatus = "pending" | "in-progress" | "completed";

function getEditProblemStatus(problem: Problem): EditProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "pending";
}

function StatusBadge({
  status,
  small,
}: {
  status: EditProblemStatus;
  small?: boolean;
}) {
  const config: Record<
    EditProblemStatus,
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
  const status = getEditProblemStatus(problem);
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

// ============== VIEW (TREE VIZ) COMPONENTS ==============

const nodeWidth = 200;
const nodeHeight = 50;

const branchColors = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#14b8a6",
];

const statusStyles: Record<
  ProblemStatus,
  { background: string; color: string; borderStyle: string; opacity: number }
> = {
  "not-started": {
    background: "#f3f4f6",
    color: "#374151",
    borderStyle: "solid",
    opacity: 1,
  },
  "in-progress": {
    background: "#fef3c7",
    color: "#92400e",
    borderStyle: "solid",
    opacity: 1,
  },
  completed: {
    background: "#d1fae5",
    color: "#065f46",
    borderStyle: "solid",
    opacity: 1,
  },
  approved: {
    background: "#dbeafe",
    color: "#1e40af",
    borderStyle: "solid",
    opacity: 1,
  },
  blocked: {
    background: "#fee2e2",
    color: "#991b1b",
    borderStyle: "dashed",
    opacity: 0.8,
  },
};

function computeDepthFromLeaves(
  roots: ProblemWithChildren[]
): Map<string, number> {
  const depthMap = new Map<string, number>();

  function computeDepth(node: ProblemWithChildren): number {
    if (node.children.length === 0) {
      depthMap.set(node.id, 0);
      return 0;
    }
    const maxChildDepth = Math.max(...node.children.map(computeDepth));
    const depth = maxChildDepth + 1;
    depthMap.set(node.id, depth);
    return depth;
  }

  for (const root of roots) {
    computeDepth(root);
  }

  return depthMap;
}

function convertProblemsToGraph(
  roots: ProblemWithChildren[],
  _flatProblems: Problem[]
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const depthMap = computeDepthFromLeaves(roots);

  const rootBranchMap = new Map<string, number>();

  function assignBranchColors(
    node: ProblemWithChildren,
    branchIndex: number
  ): void {
    rootBranchMap.set(node.id, branchIndex);
    for (const child of node.children) {
      assignBranchColors(child, branchIndex);
    }
  }

  roots.forEach((root, index) => {
    assignBranchColors(root, index % branchColors.length);
  });

  function processNode(node: ProblemWithChildren): void {
    const status = deriveProblemStatus(node);
    const statusStyle = statusStyles[status];
    const branchIndex = rootBranchMap.get(node.id) ?? 0;
    const borderColor = branchColors[branchIndex];
    const isRoot = node.parentProblemId === null;
    const depth = depthMap.get(node.id) ?? 0;

    nodes.push({
      id: node.id,
      data: {
        label: node.title,
        status,
        description: node.description,
        isRoot,
        depth,
        problem: node,
      },
      position: { x: 0, y: 0 },
      style: {
        background: statusStyle.background,
        color: statusStyle.color,
        border: `2px ${statusStyle.borderStyle} ${isRoot ? "#1f2937" : borderColor}`,
        borderWidth: isRoot ? "3px" : "2px",
        opacity: statusStyle.opacity,
        borderRadius: "8px",
        padding: "8px 12px",
        fontSize: "12px",
        fontWeight: isRoot ? "600" : "500",
        minWidth: `${nodeWidth}px`,
        textAlign: "center" as const,
      },
    });

    for (const child of node.children) {
      edges.push({
        id: `e${node.id}-${child.id}`,
        source: node.id,
        target: child.id,
        style: { stroke: borderColor, strokeWidth: 2 },
        animated: deriveProblemStatus(child) === "in-progress",
      });
      processNode(child);
    }
  }

  for (const root of roots) {
    processNode(root);
  }

  return { nodes, edges };
}

function getLayoutedElements(
  nodes: Node[],
  edges: Edge[]
): { nodes: Node[]; edges: Edge[] } {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  dagreGraph.setGraph({
    rankdir: "RL",
    nodesep: 30,
    ranksep: 80,
    marginx: 50,
    marginy: 50,
  });

  for (const node of nodes) {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  }

  for (const edge of edges) {
    dagreGraph.setEdge(edge.source, edge.target);
  }

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      sourcePosition: "left" as const,
      targetPosition: "right" as const,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

interface ProblemNodeData {
  label: string;
  status: ProblemStatus;
  description: string;
  isRoot: boolean;
  depth: number;
  problem: Problem;
}

// ============== MAIN COMPONENT ==============

type ViewMode = "view" | "edit";

function LeftSideContent() {
  const [viewMode, setViewMode] = useState<ViewMode>("view");
  const [project, setProject] = useState<StartedProject | null>(null);
  const [problemsList, setProblemsList] = useState<Problem[]>([]);
  const [problemTree, setProblemTree] = useState<ProblemWithChildren[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit mode state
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // View mode state
  const [nodes, setNodes] = useNodesState<Node>([]);
  const [edges, setEdges] = useEdgesState<Edge>([]);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const proj = await getRandomStartedProject();
      setProject(proj);
      if (proj) {
        const data = await getProblemsByProject(proj.id);
        setProblemsList(data);
        setProblemTree(buildProblemTree(data));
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

  // Update tree when problemsList change
  useEffect(() => {
    setProblemTree(buildProblemTree(problemsList));
  }, [problemsList]);

  // Update graph when problemsList change (for view mode)
  useEffect(() => {
    if (problemsList.length === 0) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const tree = buildProblemTree(problemsList);
    const { nodes: graphNodes, edges: graphEdges } = convertProblemsToGraph(
      tree,
      problemsList
    );
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      graphNodes,
      graphEdges
    );
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  }, [problemsList, setNodes, setEdges]);

  // Keyboard shortcut to toggle view mode
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "e" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
        setViewMode((prev) => (prev === "view" ? "edit" : "view"));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ============== EDIT MODE HANDLERS ==============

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

  function getAncestors(problemId: string): string[] {
    const ancestors: string[] = [];
    let currentId: string | null = problemId;
    while (currentId) {
      const current = problemsList.find((p) => p.id === currentId);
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

    // Switch to edit mode when typing in search
    if (query.trim() && viewMode === "view") {
      setViewMode("edit");
    }

    if (!query.trim()) {
      setHighlightedId(null);
      setExpandedIds(new Set(problemsList.map((p) => p.id)));
      return;
    }

    const lowerQuery = query.toLowerCase();
    const match = problemsList.find(
      (p) =>
        p.title.toLowerCase().includes(lowerQuery) ||
        p.description.toLowerCase().includes(lowerQuery)
    );

    if (match) {
      const ancestorIds = getAncestors(match.id);
      setExpandedIds(new Set(ancestorIds));
      setHighlightedId(match.id);
    } else {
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
          setProblemsList((prev) =>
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
          setProblemsList((prev) => [...prev, result.problem!]);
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
        const idsToRemove = new Set<string>();
        function collectIds(id: string) {
          idsToRemove.add(id);
          for (const p of problemsList) {
            if (p.parentProblemId === id) {
              collectIds(p.id);
            }
          }
        }
        collectIds(deletingProblem.id);
        setProblemsList((prev) => prev.filter((p) => !idsToRemove.has(p.id)));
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

  async function handleStartEdit(problem: Problem) {
    try {
      const result = await startProblem(problem.id);
      if (result.success && result.problem) {
        setProblemsList((prev) =>
          prev.map((p) => (p.id === problem.id ? result.problem! : p))
        );
      } else {
        setError(result.error ?? "Failed to start problem");
      }
    } catch {
      setError("An unexpected error occurred");
    }
  }

  async function handleCompleteEdit(problem: Problem) {
    try {
      const result = await completeProblem(problem.id);
      if (result.success && result.problem) {
        setProblemsList((prev) =>
          prev.map((p) => (p.id === problem.id ? result.problem! : p))
        );
      } else {
        setError(result.error ?? "Failed to complete problem");
      }
    } catch {
      setError("An unexpected error occurred");
    }
  }

  // ============== VIEW MODE HANDLERS ==============

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    setSelectedNode(node);
    setSheetOpen(true);
  }, []);

  async function handleStartProblemView() {
    if (!selectedNode) return;
    const problemData = selectedNode.data as ProblemNodeData;

    setIsUpdating(true);
    try {
      const result = await startProblem(problemData.problem.id);
      if (result.success && result.problem) {
        setProblemsList((prev) =>
          prev.map((p) => (p.id === result.problem!.id ? result.problem! : p))
        );
        setSelectedNode((prev) =>
          prev
            ? {
                ...prev,
                data: {
                  ...prev.data,
                  status: "in-progress",
                  problem: result.problem,
                },
              }
            : null
        );
      } else {
        setError(result.error ?? "Failed to start problem");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleCompleteProblemView() {
    if (!selectedNode) return;
    const problemData = selectedNode.data as ProblemNodeData;

    setIsUpdating(true);
    try {
      const result = await completeProblem(problemData.problem.id);
      if (result.success && result.problem) {
        setProblemsList((prev) =>
          prev.map((p) => (p.id === result.problem!.id ? result.problem! : p))
        );
        setSelectedNode((prev) =>
          prev
            ? {
                ...prev,
                data: {
                  ...prev.data,
                  status: "completed",
                  problem: result.problem,
                },
              }
            : null
        );
      } else {
        setError(result.error ?? "Failed to complete problem");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsUpdating(false);
    }
  }

  // ============== DERIVED STATE ==============

  const parentProblem = parentProblemId
    ? problemsList.find((p) => p.id === parentProblemId)
    : null;

  function countDescendants(id: string): number {
    let count = 0;
    for (const p of problemsList) {
      if (p.parentProblemId === id) {
        count += 1 + countDescendants(p.id);
      }
    }
    return count;
  }

  const descendantCount = deletingProblem
    ? countDescendants(deletingProblem.id)
    : 0;
  const selectedNodeData = selectedNode?.data as ProblemNodeData | undefined;

  // ============== RENDER ==============

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">
          No started projects found. Start a project first.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Mode Toggle Header */}
      <div className="flex items-center justify-between border-b p-3">
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setViewMode("view")}
            size="sm"
            variant={viewMode === "view" ? "default" : "ghost"}
          >
            <Eye className="mr-1 h-4 w-4" />
            View
          </Button>
          <Button
            onClick={() => setViewMode("edit")}
            size="sm"
            variant={viewMode === "edit" ? "default" : "ghost"}
          >
            <Pencil className="mr-1 h-4 w-4" />
            Edit
          </Button>
          <span className="ml-2 text-muted-foreground text-xs">
            Press <kbd className="rounded border bg-muted px-1">E</kbd> to
            toggle
          </span>
        </div>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="w-64 pl-9"
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search problems..."
            value={searchQuery}
          />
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

      {/* VIEW MODE */}
      {viewMode === "view" && (
        <div className="h-0 min-h-0 flex-1">
          <ReactFlow
            edges={edges}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            maxZoom={2}
            minZoom={0.1}
            nodes={nodes}
            nodesDraggable={false}
            onNodeClick={onNodeClick}
          >
            <Background />
          </ReactFlow>

          <Sheet onOpenChange={setSheetOpen} open={sheetOpen}>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>{selectedNodeData?.label}</SheetTitle>
                <SheetDescription>
                  {selectedNodeData?.isRoot ? "Root Problem" : "Subproblem"}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-6 p-6">
                <div>
                  <span className="font-medium text-sm">Status</span>
                  <div className="mt-1">
                    <span
                      className="inline-block rounded px-3 py-1 text-sm"
                      style={{
                        background:
                          statusStyles[
                            selectedNodeData?.status ?? "not-started"
                          ].background,
                        color:
                          statusStyles[
                            selectedNodeData?.status ?? "not-started"
                          ].color,
                      }}
                    >
                      {selectedNodeData?.status ?? "not-started"}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-medium text-sm">Description</span>
                  <p className="mt-1 text-muted-foreground text-sm">
                    {selectedNodeData?.description || "No description"}
                  </p>
                </div>

                <div>
                  <span className="font-medium text-sm">Tree Depth</span>
                  <p className="mt-1 text-muted-foreground text-sm">
                    {selectedNodeData?.depth === 0
                      ? "Leaf node (smallest subproblem)"
                      : `${selectedNodeData?.depth} level${(selectedNodeData?.depth ?? 0) > 1 ? "s" : ""} from leaves`}
                  </p>
                </div>

                <div className="flex gap-2 pt-4">
                  {selectedNodeData?.status === "not-started" && (
                    <Button
                      className="flex-1"
                      disabled={isUpdating}
                      onClick={handleStartProblemView}
                    >
                      {isUpdating ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="mr-2 h-4 w-4" />
                      )}
                      Start Problem
                    </Button>
                  )}
                  {selectedNodeData?.status === "in-progress" && (
                    <Button
                      className="flex-1"
                      disabled={isUpdating}
                      onClick={handleCompleteProblemView}
                      variant="default"
                    >
                      {isUpdating ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                      )}
                      Complete Problem
                    </Button>
                  )}
                  {selectedNodeData?.status === "completed" && (
                    <div className="flex-1 rounded-lg bg-green-50 p-3 text-center text-green-700 text-sm">
                      This problem has been completed
                    </div>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      )}

      {/* EDIT MODE */}
      {viewMode === "edit" && (
        <>
          <div className="flex-1 overflow-auto p-4">
            {problemTree.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12">
                <p className="mb-4 text-muted-foreground">
                  No problems yet for this project
                </p>
                <Button
                  onClick={() => openCreateDialog(null)}
                  variant="outline"
                >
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
                    onComplete={handleCompleteEdit}
                    onDelete={openDeleteDialog}
                    onEdit={openEditDialog}
                    onStart={handleStartEdit}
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

          <Dialog
            onOpenChange={setIsDeleteDialogOpen}
            open={isDeleteDialogOpen}
          >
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
                  <span className="mt-1 block">
                    This action cannot be undone.
                  </span>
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
        </>
      )}
    </div>
  );
}

export default function LeftSidePage() {
  return (
    <ReactFlowProvider>
      <LeftSideContent />
    </ReactFlowProvider>
  );
}
