"use client";

import {
  Background,
  type Edge,
  type Node as FlowNode,
  type NodeMouseHandler,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  MergedNode,
  TreeNode as MergeTreeNode,
  Node,
  PartialMergeResult,
  PlanData,
  SourceContribution,
  TreeBranch,
} from "../../molecules/(components)/(search-tree)/multiple-plans/types";
import {
  type Atom,
  deleteAtomTree,
  extractPlanNodes,
  getAtomByTitle,
  loadAtomTree,
  partialMergeNodeLists,
  saveAtomTree,
} from "../actions";

const nodeWidth = 200;
const nodeHeight = 50;

const PLAN_COLORS: Record<string, string> = {
  "plan-1": "bg-blue-500",
  "plan-2": "bg-green-500",
  "plan-3": "bg-purple-500",
  "plan-4": "bg-orange-500",
  "plan-5": "bg-cyan-500",
  "plan-6": "bg-pink-500",
  "plan-7": "bg-yellow-500",
  "plan-8": "bg-teal-500",
  "plan-9": "bg-red-500",
  "plan-10": "bg-indigo-500",
};

const PLAN_BORDER_COLORS: Record<string, string> = {
  "plan-1": "border-blue-400",
  "plan-2": "border-green-400",
  "plan-3": "border-purple-400",
  "plan-4": "border-orange-400",
  "plan-5": "border-cyan-400",
  "plan-6": "border-pink-400",
  "plan-7": "border-yellow-400",
  "plan-8": "border-teal-400",
  "plan-9": "border-red-400",
  "plan-10": "border-indigo-400",
};

const branchColors = [
  "#3b82f6", // blue
  "#22c55e", // green
  "#8b5cf6", // violet
  "#f97316", // orange
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#eab308", // yellow
  "#14b8a6", // teal
  "#ef4444", // red
  "#6366f1", // indigo
];

type NodeStatus = "not-started" | "in-progress" | "completed" | "not-approved";

const statusStyles: Record<
  NodeStatus,
  {
    background: string;
    color: string;
    borderStyle: string;
    opacity: number;
  }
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
  "not-approved": {
    background: "#f9fafb",
    color: "#9ca3af",
    borderStyle: "dashed",
    opacity: 0.6,
  },
};

interface TreeNodeData {
  label: string;
  status: NodeStatus;
  description?: string;
  sourceNodes?: MergedNode["sourceNodes"];
  isTrunk?: boolean;
  planName?: string;
}

interface GeneratedPlan {
  planId: string;
  content: string;
  status: "generating" | "done" | "error";
  error?: string;
  logs: string[];
}

function getLayoutedElements(
  nodes: FlowNode<TreeNodeData>[],
  edges: Edge[],
  direction = "TB"
): { nodes: FlowNode<TreeNodeData>[]; edges: Edge[] } {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const isHorizontal = direction === "LR";
  dagreGraph.setGraph({ rankdir: direction, nodesep: 50, ranksep: 80 });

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
      targetPosition: isHorizontal ? ("left" as const) : ("top" as const),
      sourcePosition: isHorizontal ? ("right" as const) : ("bottom" as const),
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

function buildTreeFromMergeResult(
  mergeResult: PartialMergeResult,
  nodeStatuses: Record<string, NodeStatus>
): { nodes: FlowNode<TreeNodeData>[]; edges: Edge[] } {
  const nodes: FlowNode<TreeNodeData>[] = [];
  const edges: Edge[] = [];
  let branchColorIndex = 0;

  function processBranch(
    branch: TreeBranch,
    prevNodeId: string | null,
    depth: number
  ): string | null {
    const branchColor =
      depth === 0
        ? "#6b7280"
        : branchColors[branchColorIndex++ % branchColors.length];
    let lastNodeId: string | null = prevNodeId;

    for (const treeNode of branch.nodes) {
      const nodeId = treeNode.id;
      const status = nodeStatuses[nodeId] ?? "not-approved";
      const statusStyle = statusStyles[status];
      const isMerged = treeNode.type === "merged";

      const sourceNodesData: SourceContribution[] | undefined =
        treeNode.sourceNodes?.map((sn) => ({
          planName: sn.planName,
          originalNodeId: sn.originalNodeId,
          originalTitle: sn.originalTitle,
          originalDescription: sn.originalDescription,
        }));

      nodes.push({
        id: nodeId,
        data: {
          label: treeNode.title,
          status,
          description: treeNode.description,
          sourceNodes: sourceNodesData,
          isTrunk: depth === 0,
          planName:
            treeNode.contributingPlans.length === 1
              ? treeNode.contributingPlans[0]
              : undefined,
        },
        position: { x: 0, y: 0 },
        style: {
          background: statusStyle.background,
          color: statusStyle.color,
          border: `2px ${statusStyle.borderStyle} ${branchColor}`,
          opacity: statusStyle.opacity,
          borderRadius: "8px",
          padding: "8px 12px",
          fontSize: "12px",
          fontWeight: isMerged ? 600 : 500,
          width: nodeWidth,
          textAlign: "center" as const,
        },
      });

      if (lastNodeId) {
        edges.push({
          id: `e${lastNodeId}-${nodeId}`,
          source: lastNodeId,
          target: nodeId,
          style: { stroke: branchColor, strokeWidth: 2 },
        });
      }
      lastNodeId = nodeId;
    }

    for (const child of branch.children) {
      processBranch(child, lastNodeId, depth + 1);
    }

    return lastNodeId;
  }

  processBranch(mergeResult.rootBranch, null, 0);

  return { nodes, edges };
}

function TreeBranchRenderer({
  branch,
  depth,
  nodeStatuses,
  expandedNodes,
  toggleNodeExpanded,
  toggleNodeStatus,
  onNodeClick,
}: {
  branch: TreeBranch;
  depth: number;
  nodeStatuses: Record<string, NodeStatus>;
  expandedNodes: Set<string>;
  toggleNodeExpanded: (nodeId: string) => void;
  toggleNodeStatus: (nodeId: string) => void;
  onNodeClick: (node: MergeTreeNode) => void;
}) {
  const branchColor =
    depth === 0 ? "#6b7280" : branchColors[depth % branchColors.length];

  return (
    <div className={depth > 0 ? "mt-4" : ""}>
      {depth > 0 && (
        <div className="mb-3 flex items-center gap-2">
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: branchColor }}
          />
          <span className="font-medium text-sm">
            {branch.planNames.join(", ")}
          </span>
          <Badge variant="outline">{branch.nodes.length} nodes</Badge>
          {branch.branchReason && (
            <span className="text-muted-foreground text-xs italic">
              {branch.branchReason}
            </span>
          )}
        </div>
      )}

      <div
        className="space-y-3 border-l-4 pl-4"
        style={{ borderColor: branchColor }}
      >
        {branch.nodes.map((node, idx) => {
          const status = nodeStatuses[node.id] ?? "not-approved";
          const statusStyle = statusStyles[status];
          const isMerged = node.type === "merged";

          return (
            <Collapsible
              key={node.id}
              onOpenChange={() => toggleNodeExpanded(node.id)}
              open={expandedNodes.has(node.id)}
            >
              <Card
                className="cursor-pointer border-2 transition-all hover:bg-accent/30"
                onClick={() => onNodeClick(node)}
                style={{
                  background: statusStyle.background,
                  borderColor: branchColor,
                  borderStyle: statusStyle.borderStyle,
                  opacity: statusStyle.opacity,
                }}
              >
                <CardHeader className="p-3 pb-2">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <Badge variant="secondary">Step {idx + 1}</Badge>
                        {isMerged && (
                          <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300">
                            Merged
                          </Badge>
                        )}
                        <Badge
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNodeStatus(node.id);
                          }}
                          variant={
                            status === "completed" ? "default" : "outline"
                          }
                        >
                          {status === "completed" && (
                            <Check className="mr-1 h-3 w-3" />
                          )}
                          {status}
                        </Badge>
                        <div className="flex gap-1">
                          {node.contributingPlans.map((planName) => (
                            <div
                              className={`h-2.5 w-2.5 rounded-full ${PLAN_COLORS[planName] ?? "bg-gray-500"}`}
                              key={planName}
                              title={planName}
                            />
                          ))}
                        </div>
                      </div>
                      <CardTitle
                        className="text-sm"
                        style={{ color: statusStyle.color }}
                      >
                        {node.title}
                      </CardTitle>
                    </div>
                    {node.sourceNodes && node.sourceNodes.length > 0 && (
                      <CollapsibleTrigger asChild>
                        <Button
                          onClick={(e) => e.stopPropagation()}
                          size="sm"
                          variant="ghost"
                        >
                          {expandedNodes.has(node.id) ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                      </CollapsibleTrigger>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-3 pt-0">
                  <p className="text-sm" style={{ color: statusStyle.color }}>
                    {node.description}
                  </p>

                  {node.sourceNodes && node.sourceNodes.length > 0 && (
                    <CollapsibleContent>
                      <div className="mt-3 space-y-2 border-t pt-3">
                        {node.similarityReason && (
                          <p className="text-muted-foreground text-xs italic">
                            {node.similarityReason}
                          </p>
                        )}
                        <div className="space-y-2">
                          {node.sourceNodes.map((source) => (
                            <div
                              className={`rounded border-l-4 bg-muted/50 p-2 ${PLAN_BORDER_COLORS[source.planName] ?? "border-gray-300"}`}
                              key={`${source.planName}-${source.originalNodeId}`}
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className={`h-2 w-2 rounded-full ${PLAN_COLORS[source.planName] ?? "bg-gray-500"}`}
                                />
                                <span className="font-medium text-xs">
                                  {source.planName}
                                </span>
                              </div>
                              <p className="mt-1 text-muted-foreground text-xs">
                                {source.originalDescription}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </CollapsibleContent>
                  )}
                </CardContent>
              </Card>
            </Collapsible>
          );
        })}
      </div>

      {branch.children.length > 0 && (
        <div className="mt-4 ml-4 flex flex-wrap gap-4">
          {branch.children.map((child) => (
            <div className="min-w-[250px] flex-1" key={child.id}>
              <TreeBranchRenderer
                branch={child}
                depth={depth + 1}
                expandedNodes={expandedNodes}
                nodeStatuses={nodeStatuses}
                onNodeClick={onNodeClick}
                toggleNodeExpanded={toggleNodeExpanded}
                toggleNodeStatus={toggleNodeStatus}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DagreTreeFlow({
  mergeResult,
  nodeStatuses,
  onNodeClick,
  onApproveAll,
  onSave,
  isSaving,
}: {
  mergeResult: PartialMergeResult;
  nodeStatuses: Record<string, NodeStatus>;
  onNodeClick: (node: FlowNode<TreeNodeData>) => void;
  onApproveAll: () => void;
  onSave: () => void;
  isSaving: boolean;
}) {
  const [nodes, setNodes] = useNodesState<FlowNode<TreeNodeData>>([]);
  const [edges, setEdges] = useEdgesState<Edge>([]);
  const [direction, setDirection] = useState<"TB" | "LR">("TB");

  const buildTree = useCallback(() => {
    const { nodes: treeNodes, edges: treeEdges } = buildTreeFromMergeResult(
      mergeResult,
      nodeStatuses
    );
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      treeNodes,
      treeEdges,
      direction
    );
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  }, [mergeResult, nodeStatuses, direction, setNodes, setEdges]);

  useEffect(() => {
    buildTree();
  }, [buildTree]);

  const onLayout = useCallback(
    (dir: "TB" | "LR") => {
      setDirection(dir);
      const { nodes: layoutedNodes, edges: layoutedEdges } =
        getLayoutedElements(nodes, edges, dir);
      setNodes([...layoutedNodes]);
      setEdges([...layoutedEdges]);
    },
    [nodes, edges, setNodes, setEdges]
  );

  const handleNodeClick: NodeMouseHandler<FlowNode<TreeNodeData>> = useCallback(
    (_event, node) => {
      onNodeClick(node);
    },
    [onNodeClick]
  );

  const allApproved = Object.values(nodeStatuses).every(
    (status) => status !== "not-approved"
  );

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        edges={edges}
        fitView
        maxZoom={2}
        minZoom={0.3}
        nodes={nodes}
        nodesDraggable={false}
        onNodeClick={handleNodeClick}
      >
        <Background />
        <Panel position="top-right">
          <div className="flex gap-2">
            <Button
              onClick={() => onLayout("TB")}
              size="sm"
              variant={direction === "TB" ? "default" : "outline"}
            >
              Vertical
            </Button>
            <Button
              onClick={() => onLayout("LR")}
              size="sm"
              variant={direction === "LR" ? "default" : "outline"}
            >
              Horizontal
            </Button>
            <Button
              className="gap-1"
              disabled={allApproved}
              onClick={onApproveAll}
              size="sm"
              variant="default"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve All
            </Button>
            <Button
              className="gap-1"
              disabled={isSaving}
              onClick={onSave}
              size="sm"
              variant="secondary"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save
            </Button>
          </div>
        </Panel>
        <Panel position="bottom-left">
          <Card className="p-3">
            <div className="space-y-2">
              <div className="font-medium text-sm">Status Legend</div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(statusStyles).map(([status, style]) => (
                  <div className="flex items-center gap-1" key={status}>
                    <div
                      className="h-3 w-3 rounded"
                      style={{
                        background: style.background,
                        border: `1px ${style.borderStyle} #666`,
                        opacity: style.opacity,
                      }}
                    />
                    <span className="text-muted-foreground text-xs">
                      {status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </Panel>
      </ReactFlow>
    </div>
  );
}

// Stepper component for creation flow
function CreationStepper({
  currentStep,
  steps,
}: {
  currentStep: number;
  steps: { label: string; description: string }[];
}) {
  return (
    <div className="mb-6 flex items-center justify-center gap-2">
      {steps.map((step, index) => (
        <div className="flex items-center gap-2" key={step.label}>
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full font-medium text-sm transition-colors ${
              index < currentStep
                ? "bg-green-500 text-white"
                : index === currentStep
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {index < currentStep ? <Check className="h-4 w-4" /> : index + 1}
          </div>
          <span
            className={`text-sm ${
              index === currentStep ? "font-medium" : "text-muted-foreground"
            }`}
          >
            {step.label}
          </span>
          {index < steps.length - 1 && (
            <div className="mx-2 h-px w-8 bg-border" />
          )}
        </div>
      ))}
    </div>
  );
}

export default function WorkshopDetailPage() {
  const params = useParams();
  const title = decodeURIComponent(params.title as string);

  const [atom, setAtom] = useState<Atom | null>(null);
  const [userPrompt, setUserPrompt] = useState("");
  const [planCount, setPlanCount] = useState(5);
  const [generatedPlans, setGeneratedPlans] = useState<GeneratedPlan[]>([]);
  const [plans, setPlans] = useState<PlanData[]>([]);
  const [mergeResult, setMergeResult] = useState<PartialMergeResult | null>(
    null
  );
  const [selectedNode, setSelectedNode] = useState<
    Node | MergedNode | FlowNode<TreeNodeData> | null
  >(null);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("prompt");
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>(
    {}
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [hasExistingTree, setHasExistingTree] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Creation flow step tracking
  const creationSteps = [
    { label: "Prompt", description: "Enter your implementation prompt" },
    { label: "Generate", description: "Generate multiple plans" },
    { label: "Extract", description: "Extract nodes from plans" },
    { label: "Build Tree", description: "Merge plans into tree" },
  ];

  const currentCreationStep = mergeResult
    ? 4
    : plans.some((p) => p.nodes.length > 0)
      ? 3
      : generatedPlans.some((p) => p.status === "done")
        ? 2
        : userPrompt.trim()
          ? 1
          : 0;

  // Load atom and tree data on mount
  useEffect(() => {
    async function loadData() {
      const atomData = await getAtomByTitle(title);
      if (atomData) {
        setAtom(atomData);

        // Try to load existing tree
        const treeResult = await loadAtomTree(atomData.id);
        if (treeResult.success) {
          setMergeResult(treeResult.data.mergeResult);
          setNodeStatuses(treeResult.data.nodeStatuses);
          setUserPrompt(treeResult.data.userPrompt);
          setGeneratedPlans(treeResult.data.generatedPlans);
          setPlans(treeResult.data.plans);
          setSavedAt(treeResult.data.savedAt);
          setHasExistingTree(true);
          setActiveTab("tree");
        } else {
          // Pre-fill prompt with atom description
          setUserPrompt(atomData.description);
        }
      }
      setIsLoading(false);
    }
    loadData();
  }, [title]);

  const handleSave = useCallback(async () => {
    if (!(mergeResult && atom)) return;

    setIsSaving(true);
    const result = await saveAtomTree(
      atom.id,
      mergeResult,
      nodeStatuses,
      userPrompt,
      generatedPlans,
      plans
    );
    if (result.success) {
      setSavedAt(new Date().toISOString());
      setHasExistingTree(true);
    } else {
      setError(result.error);
    }
    setIsSaving(false);
  }, [mergeResult, atom, nodeStatuses, userPrompt, generatedPlans, plans]);

  const handleDeleteTree = useCallback(async () => {
    if (!atom) return;

    setIsDeleting(true);
    const result = await deleteAtomTree(atom.id);
    if (result.success) {
      setMergeResult(null);
      setNodeStatuses({});
      setGeneratedPlans([]);
      setPlans([]);
      setSavedAt(null);
      setHasExistingTree(false);
      setActiveTab("prompt");
      setUserPrompt(atom.description);
    } else {
      setError(result.error ?? "Failed to delete tree");
    }
    setIsDeleting(false);
  }, [atom]);

  async function handleGenerate() {
    if (!userPrompt.trim()) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    setIsGenerating(true);
    setError(null);
    setMergeResult(null);
    setPlans([]);
    setGeneratedPlans(
      Array.from({ length: planCount }, (_, i) => ({
        planId: `plan-${i + 1}`,
        content: "",
        status: "generating" as const,
        logs: [],
      }))
    );

    try {
      const response = await fetch("/api/codelayer-plan-parallel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRequest: userPrompt, planCount }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json();
        setError(errorData.error || "Failed to generate plans");
        setIsGenerating(false);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setError("No response body");
        setIsGenerating(false);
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

              if (data.type === "log") {
                setGeneratedPlans((prev) =>
                  prev.map((p) =>
                    p.planId === data.planId
                      ? { ...p, logs: [...p.logs, data.message] }
                      : p
                  )
                );
              } else if (data.type === "plan") {
                setGeneratedPlans((prev) =>
                  prev.map((p) =>
                    p.planId === data.planId
                      ? {
                          ...p,
                          content: data.content,
                          status: data.success ? "done" : "error",
                          error: data.error,
                          logs: data.logs || p.logs,
                        }
                      : p
                  )
                );
              } else if (data.type === "done") {
                setIsGenerating(false);
                if (data.successfulPlans >= 2) {
                  setActiveTab("plans");
                }
              }
            } catch {
              // Ignore JSON parse errors for partial data
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setError(err instanceof Error ? err.message : "Unknown error");
      setIsGenerating(false);
    }
  }

  function handleStop() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsGenerating(false);
      setGeneratedPlans((prev) =>
        prev.map((p) =>
          p.status === "generating"
            ? {
                ...p,
                status: "error",
                error: "Aborted",
                logs: [...p.logs, "[Aborted by user]"],
              }
            : p
        )
      );
    }
  }

  function convertToPlanData(): PlanData[] {
    return generatedPlans
      .filter((p) => p.status === "done" && p.content.trim())
      .map((p) => ({
        name: p.planId,
        content: p.content,
        nodes: [],
        isLoading: false,
        error: null,
      }));
  }

  async function handleExtractAll() {
    const planData = convertToPlanData();
    if (planData.length < 2) {
      setError("Need at least 2 generated plans to extract nodes");
      return;
    }

    setIsExtracting(true);
    setError(null);
    setMergeResult(null);
    setPlans(planData);

    const updatedPlans = [...planData];

    await Promise.all(
      updatedPlans.map(async (plan, index) => {
        if (!plan.content) {
          updatedPlans[index] = {
            ...plan,
            error: "No content to extract",
          };
          return;
        }

        updatedPlans[index] = { ...plan, isLoading: true };
        setPlans([...updatedPlans]);

        const result = await extractPlanNodes(plan.content);

        if (result.success) {
          updatedPlans[index] = {
            ...plan,
            nodes: result.data.nodes,
            isLoading: false,
            error: null,
          };
        } else {
          updatedPlans[index] = {
            ...plan,
            nodes: [],
            isLoading: false,
            error: result.error,
          };
        }
        setPlans([...updatedPlans]);
      })
    );

    setIsExtracting(false);
  }

  async function handleMerge() {
    const plansWithNodes = plans.filter((p) => p.nodes.length > 0);
    if (plansWithNodes.length < 2) {
      setError("Need at least 2 plans with extracted nodes to merge");
      return;
    }

    setIsMerging(true);
    setError(null);

    const planNodesMap: Record<string, Node[]> = {};
    for (const plan of plansWithNodes) {
      planNodesMap[plan.name] = plan.nodes;
    }

    const result = await partialMergeNodeLists(planNodesMap);

    if (result.success) {
      setMergeResult(result.data);

      const initialStatuses: Record<string, NodeStatus> = {};
      const collectNodeStatuses = (branch: TreeBranch) => {
        for (const node of branch.nodes) {
          initialStatuses[node.id] = "not-approved";
        }
        for (const child of branch.children) {
          collectNodeStatuses(child);
        }
      };
      collectNodeStatuses(result.data.rootBranch);
      setNodeStatuses(initialStatuses);
      setActiveTab("tree");

      // Auto-save after building the tree
      if (atom) {
        const saveResult = await saveAtomTree(
          atom.id,
          result.data,
          initialStatuses,
          userPrompt,
          generatedPlans,
          plans
        );
        if (saveResult.success) {
          setSavedAt(new Date().toISOString());
          setHasExistingTree(true);
        }
      }
    } else {
      setError(result.error);
    }

    setIsMerging(false);
  }

  function handleApproveAll() {
    setNodeStatuses((prev) => {
      const updated: Record<string, NodeStatus> = {};
      for (const key of Object.keys(prev)) {
        updated[key] = "not-started";
      }
      return updated;
    });
  }

  function handleNodeClick(node: FlowNode<TreeNodeData>) {
    setSelectedNode(node);
    setSheetOpen(true);
  }

  function toggleNodeStatus(nodeId: string) {
    setNodeStatuses((prev) => {
      const currentStatus = prev[nodeId] ?? "not-approved";
      const statusCycle: NodeStatus[] = [
        "not-approved",
        "not-started",
        "in-progress",
        "completed",
      ];
      const currentIndex = statusCycle.indexOf(currentStatus);
      const nextIndex = (currentIndex + 1) % statusCycle.length;
      return { ...prev, [nodeId]: statusCycle[nextIndex] };
    });
  }

  function toggleNodeExpanded(nodeId: string) {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }

  const successfulPlansCount = generatedPlans.filter(
    (p) => p.status === "done"
  ).length;
  const hasExtractedNodes = plans.some((p) => p.nodes.length > 0);
  const allPlansHaveNodes =
    plans.length > 0 && plans.every((p) => p.nodes.length > 0 || !p.content);
  const canExtract = successfulPlansCount >= 2;

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!atom) {
    return (
      <div className="flex h-screen flex-col items-center justify-center">
        <p className="mb-4 text-muted-foreground">Atom not found</p>
        <Link href="/workshop">
          <Button variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Workshop
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <div className="flex items-center gap-4">
          <Link href="/workshop">
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="font-bold text-xl">{atom.title}</h1>
            <p className="text-muted-foreground text-sm">
              {atom.description || "No description"}
            </p>
          </div>
          {savedAt && (
            <span className="text-muted-foreground text-xs">
              Saved: {new Date(savedAt).toLocaleString()}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {hasExistingTree && (
            <Button
              className="gap-1"
              disabled={isDeleting}
              onClick={handleDeleteTree}
              size="sm"
              variant="destructive"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Reset Tree
            </Button>
          )}
          {activeTab === "prompt" && !hasExistingTree && (
            <>
              {isGenerating ? (
                <Button onClick={handleStop} variant="destructive">
                  Stop Generation
                </Button>
              ) : (
                <Button disabled={!userPrompt.trim()} onClick={handleGenerate}>
                  Generate {planCount} Plans
                </Button>
              )}
            </>
          )}
          {activeTab === "plans" && (
            <>
              <Button
                disabled={!canExtract || isExtracting}
                onClick={handleExtractAll}
                variant="outline"
              >
                {isExtracting ? "Extracting..." : "Extract All Nodes"}
              </Button>
              <Button
                disabled={!hasExtractedNodes || isMerging || !allPlansHaveNodes}
                onClick={handleMerge}
              >
                {isMerging ? "Building Tree..." : "Build Tree"}
              </Button>
            </>
          )}
          {(activeTab === "merged" || activeTab === "tree") && mergeResult && (
            <Button
              className="gap-1"
              disabled={isSaving}
              onClick={handleSave}
              variant="secondary"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Tree
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-4 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
        </div>
      )}

      {/* Show stepper only when creating new tree */}
      {!(hasExistingTree || mergeResult) && (
        <div className="border-b py-4">
          <CreationStepper
            currentStep={currentCreationStep}
            steps={creationSteps}
          />
        </div>
      )}

      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        onValueChange={setActiveTab}
        value={activeTab}
      >
        <div className="border-b px-4">
          <TabsList>
            <TabsTrigger value="prompt">Prompt</TabsTrigger>
            <TabsTrigger disabled={generatedPlans.length === 0} value="plans">
              Generated Plans ({successfulPlansCount}/{planCount})
            </TabsTrigger>
            <TabsTrigger disabled={!mergeResult} value="merged">
              Action Tree (List)
            </TabsTrigger>
            <TabsTrigger disabled={!mergeResult} value="tree">
              Action Tree (Graph)
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent className="mt-0 flex-1 overflow-auto p-4" value="prompt">
          {hasExistingTree ? (
            <div className="mx-auto max-w-3xl space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Original Prompt</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="whitespace-pre-wrap font-mono text-sm">
                    {userPrompt}
                  </pre>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Create Implementation Tree</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="userPrompt">
                      What would you like to implement for &quot;{atom.title}
                      &quot;?
                    </Label>
                    <Textarea
                      className="mt-2 min-h-[200px] font-mono text-sm"
                      disabled={isGenerating}
                      id="userPrompt"
                      onChange={(e) => setUserPrompt(e.target.value)}
                      placeholder="Describe the feature or task you want to create implementation plans for..."
                      value={userPrompt}
                    />
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="planCount">Number of Plans:</Label>
                      <Input
                        className="w-20"
                        disabled={isGenerating}
                        id="planCount"
                        max={10}
                        min={2}
                        onChange={(e) =>
                          setPlanCount(
                            Math.min(
                              10,
                              Math.max(2, Number(e.target.value) || 5)
                            )
                          )
                        }
                        type="number"
                        value={planCount}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {isGenerating && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Generating Plans...
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-2">
                      {generatedPlans.map((plan) => (
                        <div
                          className="flex items-center gap-3 rounded-lg border p-3"
                          key={plan.planId}
                        >
                          <div
                            className={`h-4 w-4 rounded-full ${PLAN_COLORS[plan.planId] ?? "bg-gray-500"}`}
                          />
                          <span className="font-medium">{plan.planId}</span>
                          {plan.status === "generating" && (
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          )}
                          {plan.status === "done" && (
                            <Badge variant="secondary">Complete</Badge>
                          )}
                          {plan.status === "error" && (
                            <Badge variant="destructive">Error</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Empty state with create button */}
              {!isGenerating && generatedPlans.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Plus className="mb-4 h-12 w-12 text-muted-foreground" />
                  <p className="mb-2 font-medium">No tree yet</p>
                  <p className="mb-6 text-muted-foreground text-sm">
                    Enter a prompt above and generate plans to create your
                    implementation tree
                  </p>
                  <Button
                    disabled={!userPrompt.trim()}
                    onClick={handleGenerate}
                    size="lg"
                  >
                    Generate {planCount} Plans
                  </Button>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="plans">
          <div className="flex h-full">
            {generatedPlans
              .filter((p) => p.status === "done" || p.status === "generating")
              .map((genPlan) => {
                const planData = plans.find((p) => p.name === genPlan.planId);
                return (
                  <div
                    className="flex flex-1 flex-col border-r last:border-r-0"
                    key={genPlan.planId}
                  >
                    <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2">
                      <div
                        className={`h-3 w-3 rounded-full ${PLAN_COLORS[genPlan.planId] ?? "bg-gray-500"}`}
                      />
                      <h2 className="font-semibold text-muted-foreground text-sm">
                        {genPlan.planId}
                      </h2>
                      {planData && planData.nodes.length > 0 && (
                        <Badge variant="secondary">
                          {planData.nodes.length}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col overflow-hidden">
                      <div className="flex-1 overflow-auto border-b p-3">
                        {genPlan.content ? (
                          <pre className="whitespace-pre-wrap font-mono text-xs">
                            {genPlan.content}
                          </pre>
                        ) : genPlan.status === "generating" ? (
                          <div className="flex items-center gap-2 text-muted-foreground text-sm">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Generating plan...
                          </div>
                        ) : (
                          <p className="text-muted-foreground text-sm">
                            No content generated yet
                          </p>
                        )}
                      </div>

                      <div className="flex-1 overflow-auto p-3">
                        {planData?.isLoading ? (
                          <p className="text-muted-foreground text-sm">
                            Extracting...
                          </p>
                        ) : planData?.error ? (
                          <p className="text-red-500 text-sm">
                            {planData.error}
                          </p>
                        ) : planData?.nodes.length === 0 ? (
                          <p className="text-muted-foreground text-sm">
                            No nodes extracted yet
                          </p>
                        ) : planData ? (
                          <div className="space-y-2">
                            {planData.nodes.map((node, idx) => (
                              <Card
                                className="cursor-pointer transition-colors hover:bg-accent/50"
                                key={node.id}
                                onClick={() => {
                                  setSelectedNode(node);
                                  setSheetOpen(true);
                                }}
                              >
                                <CardHeader className="p-3 pb-1">
                                  <CardTitle className="text-sm">
                                    <span className="mr-2 text-muted-foreground">
                                      {idx + 1}.
                                    </span>
                                    {node.title}
                                  </CardTitle>
                                </CardHeader>
                                <CardContent className="p-3 pt-0">
                                  <p className="line-clamp-2 text-muted-foreground text-xs">
                                    {node.description}
                                  </p>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </TabsContent>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="merged">
          {mergeResult && (
            <div className="flex h-full">
              <div className="flex w-2/3 flex-col border-r">
                <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2">
                  <h2 className="font-semibold text-muted-foreground text-sm">
                    Action Tree
                  </h2>
                  <div className="flex gap-2">
                    <Button
                      className="gap-1"
                      onClick={handleApproveAll}
                      size="sm"
                      variant="outline"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve All
                    </Button>
                    <Button
                      className="gap-1"
                      disabled={isSaving}
                      onClick={handleSave}
                      size="sm"
                      variant="secondary"
                    >
                      {isSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save
                    </Button>
                  </div>
                </div>
                <div className="flex-1 overflow-auto p-4">
                  <TreeBranchRenderer
                    branch={mergeResult.rootBranch}
                    depth={0}
                    expandedNodes={expandedNodes}
                    nodeStatuses={nodeStatuses}
                    onNodeClick={(node) => {
                      setSelectedNode(node as Node);
                      setSheetOpen(true);
                    }}
                    toggleNodeExpanded={toggleNodeExpanded}
                    toggleNodeStatus={toggleNodeStatus}
                  />
                </div>
              </div>

              <div className="flex w-1/3 flex-col">
                <div className="border-b bg-muted/50 px-4 py-2">
                  <h2 className="font-semibold text-muted-foreground text-sm">
                    Tree Analysis
                  </h2>
                </div>
                <div className="flex-1 overflow-auto p-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Summary</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Root nodes:
                        </span>{" "}
                        <span className="font-medium">
                          {mergeResult.rootBranch.nodes.length} steps
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Child branches:
                        </span>{" "}
                        <span className="font-medium">
                          {mergeResult.rootBranch.children.length}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Clustering steps:
                        </span>{" "}
                        <span className="font-medium">
                          {mergeResult.totalSteps}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="mt-4">
                    <CardHeader>
                      <CardTitle className="text-base">
                        Approval Status
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {Object.entries(statusStyles).map(([status, style]) => {
                        const count = Object.values(nodeStatuses).filter(
                          (s) => s === status
                        ).length;
                        return (
                          <div
                            className="flex items-center justify-between"
                            key={status}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className="h-3 w-3 rounded"
                                style={{
                                  background: style.background,
                                  border: `1px ${style.borderStyle} #666`,
                                  opacity: style.opacity,
                                }}
                              />
                              <span className="text-sm">{status}</span>
                            </div>
                            <Badge variant="outline">{count}</Badge>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>

                  <Card className="mt-4">
                    <CardHeader>
                      <CardTitle className="text-base">Legend</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {generatedPlans
                        .filter((p) => p.status === "done")
                        .map((plan) => (
                          <div
                            className="flex items-center gap-2"
                            key={plan.planId}
                          >
                            <div
                              className={`h-3 w-3 rounded-full ${PLAN_COLORS[plan.planId] ?? "bg-gray-500"}`}
                            />
                            <span className="text-sm">{plan.planId}</span>
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="tree">
          {mergeResult && (
            <ReactFlowProvider>
              <DagreTreeFlow
                isSaving={isSaving}
                mergeResult={mergeResult}
                nodeStatuses={nodeStatuses}
                onApproveAll={handleApproveAll}
                onNodeClick={handleNodeClick}
                onSave={handleSave}
              />
            </ReactFlowProvider>
          )}
        </TabsContent>
      </Tabs>

      <Sheet onOpenChange={setSheetOpen} open={sheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>
              {selectedNode &&
                ("data" in selectedNode
                  ? (selectedNode as FlowNode<TreeNodeData>).data.label
                  : (selectedNode as Node | MergedNode).title)}
            </SheetTitle>
            <SheetDescription>
              {selectedNode && "sourceNodes" in selectedNode
                ? `Merged from ${(selectedNode as MergedNode).sourceNodes.length} plans`
                : selectedNode &&
                    "data" in selectedNode &&
                    (selectedNode as FlowNode<TreeNodeData>).data.sourceNodes
                  ? `Merged from ${(selectedNode as FlowNode<TreeNodeData>).data.sourceNodes?.length} plans`
                  : "Node Details"}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {selectedNode && "data" in selectedNode && (
              <>
                <div>
                  <span className="font-medium">Status:</span>{" "}
                  <Badge
                    className="cursor-pointer"
                    onClick={() =>
                      toggleNodeStatus(
                        (selectedNode as FlowNode<TreeNodeData>).id
                      )
                    }
                    variant={
                      (selectedNode as FlowNode<TreeNodeData>).data.status ===
                      "completed"
                        ? "default"
                        : "outline"
                    }
                  >
                    {(selectedNode as FlowNode<TreeNodeData>).data.status ===
                      "completed" && <Check className="mr-1 h-3 w-3" />}
                    {(selectedNode as FlowNode<TreeNodeData>).data.status}
                  </Badge>
                </div>
                {(selectedNode as FlowNode<TreeNodeData>).data.planName && (
                  <div>
                    <span className="font-medium">Plan:</span>{" "}
                    <span>
                      {(selectedNode as FlowNode<TreeNodeData>).data.planName}
                    </span>
                  </div>
                )}
              </>
            )}
            <p className="whitespace-pre-wrap text-sm">
              {selectedNode &&
                ("data" in selectedNode
                  ? (selectedNode as FlowNode<TreeNodeData>).data.description
                  : (selectedNode as Node | MergedNode).description)}
            </p>
            {selectedNode &&
              "data" in selectedNode &&
              (selectedNode as FlowNode<TreeNodeData>).data.sourceNodes && (
                <div className="space-y-2 border-t pt-4">
                  <h4 className="font-medium text-sm">Source Nodes</h4>
                  {(
                    selectedNode as FlowNode<TreeNodeData>
                  ).data.sourceNodes?.map((source) => (
                    <div
                      className={`rounded border-l-4 bg-muted/50 p-2 ${PLAN_BORDER_COLORS[source.planName] ?? "border-gray-300"}`}
                      key={`${source.planName}-${source.originalNodeId}`}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`h-2 w-2 rounded-full ${PLAN_COLORS[source.planName] ?? "bg-gray-500"}`}
                        />
                        <span className="font-medium text-xs">
                          {source.planName}
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground text-xs">
                        {source.originalDescription}
                      </p>
                    </div>
                  ))}
                </div>
              )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
