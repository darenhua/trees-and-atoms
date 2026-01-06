"use client";

import { AssistantRuntimeProvider } from "@assistant-ui/react";
import {
  AssistantChatTransport,
  useChatRuntime,
} from "@assistant-ui/react-ai-sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { Thread } from "@/components/assistant-ui/thread";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  Loader2,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { Label } from "@/components/ui/label";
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
  createComponentFolder,
  createProblem,
  deleteProblem,
  getProblemsByProject,
  getProjectById,
  type Problem,
  type ProblemStatus,
  type ProblemWithChildren,
  type Project,
  startProblem,
  updateProblem,
  updateProject,
} from "../actions";

// ============== CONSTANTS ==============

function deriveProblemStatus(problem: Problem): ProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "not-started";
}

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

// ============== UTILITY FUNCTIONS ==============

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

function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

// ============== TYPES ==============

interface ProblemNodeData {
  label: string;
  status: ProblemStatus;
  description: string;
  isRoot: boolean;
  depth: number;
  problem: Problem;
}

type ViewMode = "view" | "edit";
type SidebarPanel = "notepad" | "copilot" | null;
type EditProblemStatus = "pending" | "in-progress" | "completed";
type NotepadSaveStatus = "idle" | "saving" | "saved" | "error";

function getEditProblemStatus(problem: Problem): EditProblemStatus {
  if (problem.completedAt) return "completed";
  if (problem.startedAt) return "in-progress";
  return "pending";
}

// ============== EDIT MODE COMPONENTS ==============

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

// ============== NOTEPAD PANEL COMPONENT ==============

function NotepadPanel({ project }: { project: Project | null }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState("");
  const [saveStatus, setSaveStatus] = useState<NotepadSaveStatus>("idle");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const projectId = project?.id;

  const mutation = useMutation({
    mutationFn: (description: string) => {
      if (!projectId) throw new Error("No project found");
      return updateProject(projectId, { description });
    },
    onMutate: () => {
      setSaveStatus("saving");
    },
    onSuccess: (result) => {
      if (result.success) {
        setSaveStatus("saved");
        setHasUnsavedChanges(false);
        queryClient.invalidateQueries({
          queryKey: ["project", projectId],
        });

        if (savedIndicatorTimerRef.current) {
          clearTimeout(savedIndicatorTimerRef.current);
        }
        savedIndicatorTimerRef.current = setTimeout(() => {
          setSaveStatus("idle");
        }, 2000);
      } else {
        setSaveStatus("error");
      }
    },
    onError: () => {
      setSaveStatus("error");
    },
  });

  useEffect(() => {
    if (project?.description && !hasUnsavedChanges) {
      setContent(project.description);
    }
  }, [project?.description, hasUnsavedChanges]);

  const debouncedSave = useCallback(
    (value: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        mutation.mutate(value);
      }, 1000);
    },
    [mutation]
  );

  function handleContentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const newValue = e.target.value;
    setContent(newValue);
    setHasUnsavedChanges(true);
    setSaveStatus("idle");
    debouncedSave(newValue);
  }

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (savedIndicatorTimerRef.current) {
        clearTimeout(savedIndicatorTimerRef.current);
      }
    };
  }, []);

  function renderSaveIndicator() {
    switch (saveStatus) {
      case "saving":
        return (
          <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Saving...</span>
          </div>
        );
      case "saved":
        return (
          <div className="flex items-center gap-1.5 text-green-600 text-sm">
            <Check className="h-4 w-4" />
            <span>Saved</span>
          </div>
        );
      case "error":
        return (
          <div className="flex items-center gap-1.5 text-red-600 text-sm">
            <CloudOff className="h-4 w-4" />
            <span>Error saving</span>
          </div>
        );
      default:
        if (hasUnsavedChanges) {
          return (
            <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
              <Cloud className="h-4 w-4" />
              <span>Unsaved changes</span>
            </div>
          );
        }
        return (
          <div className="flex items-center gap-1.5 text-muted-foreground/50 text-sm">
            <Cloud className="h-4 w-4" />
            <span>Auto-save enabled</span>
          </div>
        );
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b px-4 py-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm">
            {project?.title ?? "Project Notes"}
          </span>
          {renderSaveIndicator()}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <Textarea
          className="h-full min-h-0 resize-none rounded-none border-0 p-4 text-sm leading-relaxed focus-visible:ring-0 focus-visible:ring-offset-0"
          onChange={handleContentChange}
          placeholder="Start writing your notes..."
          value={content}
        />
      </div>
    </div>
  );
}

// ============== COPILOT PANEL COMPONENT ==============

function ClaudeRuntimeProvider({
  children,
  projectId,
}: {
  children: ReactNode;
  projectId: string;
}) {
  const runtime = useChatRuntime({
    transport: new AssistantChatTransport({
      api: "/api/chat/claude-agent",
      body: { projectId },
    }),
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}

function CopilotPanel({ projectId }: { projectId: string }) {
  return (
    <TooltipProvider>
      <ClaudeRuntimeProvider projectId={projectId}>
        <div className="h-full">
          <Thread />
        </div>
      </ClaudeRuntimeProvider>
    </TooltipProvider>
  );
}

// ============== MAIN COMPONENT ==============

function ProjectDetailContent() {
  const params = useParams();
  const projectId = params.projectId as string;

  const [viewMode, setViewMode] = useState<ViewMode>("view");
  const [problemsList, setProblemsList] = useState<Problem[]>([]);
  const [problemTree, setProblemTree] = useState<ProblemWithChildren[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Floating sidebar state
  const [sidebarPanel, setSidebarPanel] = useState<SidebarPanel>(null);

  // Fetch project data
  const {
    data: project,
    isLoading: isLoadingProject,
    error: projectError,
  } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProjectById(projectId),
    enabled: Boolean(projectId),
  });

  // Fetch problems for this project
  const { data: problemsData, isLoading: isLoadingProblems } = useQuery({
    queryKey: ["problems", projectId],
    queryFn: () => getProblemsByProject(projectId),
    enabled: Boolean(projectId),
  });

  // Update local state when problems data changes
  useEffect(() => {
    if (problemsData) {
      setProblemsList(problemsData);
      setProblemTree(buildProblemTree(problemsData));
      setExpandedIds(new Set(problemsData.map((p) => p.id)));
    }
  }, [problemsData]);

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

  // Start problem modal state (with component folder creation)
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [startingProblem, setStartingProblem] = useState<Problem | null>(null);
  const [componentType, setComponentType] = useState<"atom" | "molecule">(
    "atom"
  );
  const [componentSlug, setComponentSlug] = useState("");

  // Update tree when problemsList changes
  useEffect(() => {
    setProblemTree(buildProblemTree(problemsList));
  }, [problemsList]);

  // Update graph when problemsList changes (for view mode)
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

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

      switch (e.key) {
        case "e":
          setViewMode((prev) => (prev === "view" ? "edit" : "view"));
          break;
        case "c":
          toggleSidebar("notepad");
          break;
        case "r":
          toggleSidebar("copilot");
          break;
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarPanel]);

  // ============== FLOATING SIDEBAR ==============

  function toggleSidebar(panel: SidebarPanel) {
    if (sidebarPanel === panel) {
      setSidebarPanel(null);
    } else {
      setSidebarPanel(panel);
    }
  }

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

  function getAncestors(problemIdParam: string): string[] {
    const ancestors: string[] = [];
    let currentId: string | null = problemIdParam;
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

  // Open start modal with component folder creation
  function openStartModal(problem: Problem) {
    setStartingProblem(problem);
    setComponentSlug(titleToSlug(problem.title));
    setComponentType("atom");
    setStartModalOpen(true);
  }

  async function handleCreateAndStart() {
    if (!(startingProblem && project)) return;

    setIsUpdating(true);
    try {
      const createResult = await createComponentFolder(
        componentType,
        componentSlug,
        project.id
      );
      if (!createResult.success) {
        setError(createResult.error ?? "Failed to create component folder");
        setIsUpdating(false);
        return;
      }

      const result = await startProblem(startingProblem.id);
      if (result.success && result.problem) {
        setProblemsList((prev) =>
          prev.map((p) => (p.id === result.problem!.id ? result.problem! : p))
        );
        // Update selected node if in view mode
        if (selectedNode && selectedNode.id === startingProblem.id) {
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
        }
        setStartModalOpen(false);
        setStartingProblem(null);
      } else {
        setError(result.error ?? "Failed to start problem");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsUpdating(false);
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

  function handleStartProblemView() {
    if (!selectedNode) return;
    const problemData = selectedNode.data as ProblemNodeData;
    openStartModal(problemData.problem);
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

  const isLoading = isLoadingProject || isLoadingProblems;

  // ============== RENDER ==============

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (projectError || !project) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">
          Project not found or failed to load.
        </p>
        <Button asChild variant="outline">
          <Link href="/pavilion">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to projects
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen flex-col">
      {/* Error Banner */}
      {error && (
        <div className="absolute top-4 right-4 z-50 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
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

      {/* Floating Dock at bottom */}
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-full border bg-background/95 px-1.5 py-1 shadow-lg backdrop-blur-sm">
              <Button
                className="h-8 w-8 rounded-full"
                onClick={() => toggleSidebar("notepad")}
                size="icon"
                title="Notepad"
                variant={sidebarPanel === "notepad" ? "default" : "ghost"}
              >
                <NotebookPen className="h-4 w-4" />
              </Button>
              <Button
                className="h-8 w-8 rounded-full"
                onClick={() => toggleSidebar("copilot")}
                size="icon"
                title="AI Copilot"
                variant={sidebarPanel === "copilot" ? "default" : "ghost"}
              >
                <Bot className="h-4 w-4" />
              </Button>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <div className="flex flex-col gap-1">
              <span>
                <kbd className="mr-1 rounded border bg-muted px-1 text-muted-foreground">
                  E
                </kbd>{" "}
                toggle view mode
              </span>
              <span>
                <kbd className="mr-1 rounded border bg-muted px-1 text-muted-foreground">
                  C
                </kbd>{" "}
                notepad
              </span>
              <span>
                <kbd className="mr-1 rounded border bg-muted px-1 text-muted-foreground">
                  R
                </kbd>{" "}
                chat
              </span>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Full-height sidebar panel */}
      <div
        className={`fixed top-3 right-3 bottom-3 z-30 transition-all duration-300 ${
          sidebarPanel
            ? "translate-x-0 opacity-100"
            : "pointer-events-none translate-x-full opacity-0"
        }`}
      >
        <div className="flex h-full w-80 flex-col rounded-xl border bg-background/95 shadow-xl backdrop-blur-sm">
          {/* Sidebar header with close button */}
          <div className="flex items-center justify-between border-b p-4">
            <h3 className="font-semibold">
              {sidebarPanel === "notepad" ? "Notepad" : "AI Copilot"}
            </h3>
            <Button
              className="h-8 w-8"
              onClick={() => setSidebarPanel(null)}
              size="icon"
              variant="ghost"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Sidebar content */}
          <div className="min-h-0 flex-1 overflow-hidden">
            {sidebarPanel === "notepad" && <NotepadPanel project={project} />}

            {sidebarPanel === "copilot" && (
              <CopilotPanel projectId={projectId} />
            )}
          </div>
        </div>
      </div>

      {/* Mode Toggle Header */}
      <div className="flex items-center justify-between border-b p-3">
        <div className="flex items-center gap-2">
          <Button asChild className="h-8 w-8" size="icon" variant="ghost">
            <Link href="/pavilion">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <span className="font-medium">{project.title}</span>
        </div>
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
      </div>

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
                  onComplete={handleCompleteEdit}
                  onDelete={openDeleteDialog}
                  onEdit={openEditDialog}
                  onStart={openStartModal}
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
      )}

      {/* Create/Edit Problem Dialog */}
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

      {/* Delete Problem Dialog */}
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

      {/* Start Problem Modal (with component folder creation) */}
      <Dialog onOpenChange={setStartModalOpen} open={startModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Component Folder</DialogTitle>
            <DialogDescription>
              Create a new {componentType} folder for this problem. This will
              also mark the problem as started.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="componentType">Type</Label>
              <div className="flex gap-2">
                <Button
                  onClick={() => setComponentType("atom")}
                  size="sm"
                  variant={componentType === "atom" ? "default" : "outline"}
                >
                  Atom
                </Button>
                <Button
                  onClick={() => setComponentType("molecule")}
                  size="sm"
                  variant={componentType === "molecule" ? "default" : "outline"}
                >
                  Molecule
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                onChange={(e) => setComponentSlug(e.target.value)}
                placeholder="my-component"
                value={componentSlug}
              />
              <p className="text-muted-foreground text-xs">
                Folder will be created at: {componentType}s/(components)/(
                {project?.codebaseName})/{componentSlug || "..."}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={isUpdating}
              onClick={() => setStartModalOpen(false)}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              disabled={!componentSlug || isUpdating}
              onClick={handleCreateAndStart}
            >
              {isUpdating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Create & Start
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <ReactFlowProvider>
      <ProjectDetailContent />
    </ReactFlowProvider>
  );
}
