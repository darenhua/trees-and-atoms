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
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractPlanNodes, mergeNodeLists } from "../multiple-plans/actions";
import type {
  MergedNode,
  MergeResult,
  Node,
  PlanData,
} from "../multiple-plans/types";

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

interface PromptPlan {
  id: string;
  prompt: string;
  status: "idle" | "generating" | "done" | "error";
  content: string;
  error?: string;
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
  mergeResult: MergeResult,
  nodeStatuses: Record<string, NodeStatus>
): { nodes: FlowNode<TreeNodeData>[]; edges: Edge[] } {
  const nodes: FlowNode<TreeNodeData>[] = [];
  const edges: Edge[] = [];

  let prevTrunkId: string | null = null;
  for (const mergedNode of mergeResult.sharedPrefix) {
    const nodeId = mergedNode.id;
    const status = nodeStatuses[nodeId] ?? "not-approved";
    const statusStyle = statusStyles[status];

    nodes.push({
      id: nodeId,
      data: {
        label: mergedNode.title,
        status,
        description: mergedNode.description,
        sourceNodes: mergedNode.sourceNodes,
        isTrunk: true,
      },
      position: { x: 0, y: 0 },
      style: {
        background: statusStyle.background,
        color: statusStyle.color,
        border: `2px ${statusStyle.borderStyle} #6b7280`,
        opacity: statusStyle.opacity,
        borderRadius: "8px",
        padding: "8px 12px",
        fontSize: "12px",
        fontWeight: 500,
        width: nodeWidth,
        textAlign: "center" as const,
      },
    });

    if (prevTrunkId) {
      edges.push({
        id: `e${prevTrunkId}-${nodeId}`,
        source: prevTrunkId,
        target: nodeId,
        style: { stroke: "#6b7280", strokeWidth: 2 },
      });
    }
    prevTrunkId = nodeId;
  }

  mergeResult.branches.forEach((branch, branchIndex) => {
    const branchColor = branchColors[branchIndex % branchColors.length];
    let prevBranchNodeId: string | null = prevTrunkId;

    for (const node of branch.nodes) {
      const nodeId = `${branch.planName}-${node.id}`;
      const status = nodeStatuses[nodeId] ?? "not-approved";
      const statusStyle = statusStyles[status];

      nodes.push({
        id: nodeId,
        data: {
          label: node.title,
          status,
          description: node.description,
          planName: branch.planName,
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
          fontWeight: 500,
          width: nodeWidth,
          textAlign: "center" as const,
        },
      });

      if (prevBranchNodeId) {
        edges.push({
          id: `e${prevBranchNodeId}-${nodeId}`,
          source: prevBranchNodeId,
          target: nodeId,
          style: { stroke: branchColor, strokeWidth: 2 },
        });
      }
      prevBranchNodeId = nodeId;
    }
  });

  return { nodes, edges };
}

function DagreTreeFlow({
  mergeResult,
  nodeStatuses,
  onNodeClick,
  onApproveAll,
}: {
  mergeResult: MergeResult;
  nodeStatuses: Record<string, NodeStatus>;
  onNodeClick: (node: FlowNode<TreeNodeData>) => void;
  onApproveAll: () => void;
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

export default function PromptToTreePage() {
  const [promptPlans, setPromptPlans] = useState<PromptPlan[]>([
    { id: "plan-1", prompt: "", status: "idle", content: "" },
    { id: "plan-2", prompt: "", status: "idle", content: "" },
  ]);
  const [plans, setPlans] = useState<PlanData[]>([]);
  const [mergeResult, setMergeResult] = useState<MergeResult | null>(null);
  const [selectedNode, setSelectedNode] = useState<
    Node | MergedNode | FlowNode<TreeNodeData> | null
  >(null);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [isExtracting, setIsExtracting] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("prompts");
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>(
    {}
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const samplePrompts = [
    `Create a user authentication system with:
- Email/password login
- JWT tokens
- Password reset functionality
- Rate limiting for login attempts`,
    `Build a user authentication feature with:
- OAuth social login (Google, GitHub)
- Session management
- Two-factor authentication
- Account lockout protection`,
    `Implement user authentication including:
- Magic link login
- Refresh tokens
- Remember me functionality
- Login activity logging`,
  ];

  function addPromptPlan() {
    const newId = `plan-${promptPlans.length + 1}`;
    setPromptPlans([
      ...promptPlans,
      { id: newId, prompt: "", status: "idle", content: "" },
    ]);
  }

  function removePromptPlan(id: string) {
    if (promptPlans.length <= 2) return;
    setPromptPlans(promptPlans.filter((p) => p.id !== id));
  }

  function updatePromptPlan(id: string, prompt: string) {
    setPromptPlans(
      promptPlans.map((p) => (p.id === id ? { ...p, prompt } : p))
    );
  }

  async function generatePlan(planId: string) {
    const plan = promptPlans.find((p) => p.id === planId);
    if (!plan?.prompt.trim()) return;

    const existingController = abortControllersRef.current.get(planId);
    if (existingController) {
      existingController.abort();
    }

    const controller = new AbortController();
    abortControllersRef.current.set(planId, controller);

    setPromptPlans((prev) =>
      prev.map((p) =>
        p.id === planId
          ? { ...p, status: "generating", content: "", error: undefined }
          : p
      )
    );

    try {
      const response = await fetch("/api/codelayer-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRequest: plan.prompt }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorData = await response.json();
        setPromptPlans((prev) =>
          prev.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  status: "error",
                  error: errorData.error || "Failed to generate plan",
                }
              : p
          )
        );
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setPromptPlans((prev) =>
          prev.map((p) =>
            p.id === planId
              ? { ...p, status: "error", error: "No response body" }
              : p
          )
        );
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let content = "";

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

              if (data.type === "text") {
                content += data.content;
                setPromptPlans((prev) =>
                  prev.map((p) => (p.id === planId ? { ...p, content } : p))
                );
              } else if (data.type === "done") {
                setPromptPlans((prev) =>
                  prev.map((p) =>
                    p.id === planId ? { ...p, status: "done" } : p
                  )
                );
              } else if (data.type === "error") {
                setPromptPlans((prev) =>
                  prev.map((p) =>
                    p.id === planId
                      ? { ...p, status: "error", error: data.error }
                      : p
                  )
                );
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
      setPromptPlans((prev) =>
        prev.map((p) =>
          p.id === planId
            ? {
                ...p,
                status: "error",
                error: err instanceof Error ? err.message : "Unknown error",
              }
            : p
        )
      );
    } finally {
      abortControllersRef.current.delete(planId);
    }
  }

  async function generateAllPlans() {
    const plansToGenerate = promptPlans.filter((p) => p.prompt.trim());
    await Promise.all(plansToGenerate.map((p) => generatePlan(p.id)));
  }

  function loadSamplePrompts() {
    const newPlans: PromptPlan[] = samplePrompts.map((prompt, i) => ({
      id: `plan-${i + 1}`,
      prompt,
      status: "idle" as const,
      content: "",
    }));
    setPromptPlans(newPlans);
  }

  function convertToPlanData(): PlanData[] {
    return promptPlans
      .filter((p) => p.status === "done" && p.content.trim())
      .map((p) => ({
        name: p.id,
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

    const result = await mergeNodeLists(planNodesMap);

    if (result.success) {
      setMergeResult(result.data);

      const initialStatuses: Record<string, NodeStatus> = {};
      for (const node of result.data.sharedPrefix) {
        initialStatuses[node.id] = "not-approved";
      }
      for (const branch of result.data.branches) {
        for (const node of branch.nodes) {
          initialStatuses[`${branch.planName}-${node.id}`] = "not-approved";
        }
      }
      setNodeStatuses(initialStatuses);
      setActiveTab("tree");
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

  const hasGeneratedPlans = promptPlans.some((p) => p.status === "done");
  const hasExtractedNodes = plans.some((p) => p.nodes.length > 0);
  const allPlansHaveNodes =
    plans.length > 0 && plans.every((p) => p.nodes.length > 0 || !p.content);
  const isGenerating = promptPlans.some((p) => p.status === "generating");
  const canExtract =
    promptPlans.filter((p) => p.status === "done" && p.content.trim()).length >=
    2;

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold text-2xl">Prompt to Tree Visualizer</h1>
        <div className="flex gap-2">
          {activeTab === "prompts" && (
            <>
              <Button
                disabled={isGenerating}
                onClick={loadSamplePrompts}
                variant="outline"
              >
                Load Samples
              </Button>
              <Button
                disabled={
                  isGenerating || !promptPlans.some((p) => p.prompt.trim())
                }
                onClick={generateAllPlans}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  "Generate All Plans"
                )}
              </Button>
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
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-4 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
        </div>
      )}

      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        onValueChange={setActiveTab}
        value={activeTab}
      >
        <div className="border-b px-4">
          <TabsList>
            <TabsTrigger value="prompts">
              Prompts ({promptPlans.length})
            </TabsTrigger>
            <TabsTrigger disabled={!hasGeneratedPlans} value="plans">
              Generated Plans
            </TabsTrigger>
            <TabsTrigger disabled={!mergeResult} value="merged">
              Action Tree (List)
            </TabsTrigger>
            <TabsTrigger disabled={!mergeResult} value="tree">
              Action Tree (Graph)
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="prompts">
          <div className="flex h-full flex-col">
            <div className="flex-1 overflow-auto p-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {promptPlans.map((plan, index) => (
                  <Card
                    className={`relative ${plan.status === "generating" ? "border-primary" : ""}`}
                    key={plan.id}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-sm">
                          <div
                            className={`h-3 w-3 rounded-full ${PLAN_COLORS[plan.id] ?? "bg-gray-500"}`}
                          />
                          Plan {index + 1}
                        </CardTitle>
                        <div className="flex items-center gap-1">
                          {plan.status === "generating" && (
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          )}
                          {plan.status === "done" && (
                            <Badge variant="secondary">Generated</Badge>
                          )}
                          {plan.status === "error" && (
                            <Badge variant="destructive">Error</Badge>
                          )}
                          {promptPlans.length > 2 && (
                            <Button
                              disabled={isGenerating}
                              onClick={() => removePromptPlan(plan.id)}
                              size="sm"
                              variant="ghost"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        className="min-h-[150px] font-mono text-sm"
                        disabled={plan.status === "generating"}
                        onChange={(e) =>
                          updatePromptPlan(plan.id, e.target.value)
                        }
                        placeholder="Describe what you want to plan..."
                        value={plan.prompt}
                      />
                      {plan.error && (
                        <p className="mt-2 text-red-500 text-xs">
                          {plan.error}
                        </p>
                      )}
                      <div className="mt-2 flex gap-2">
                        <Button
                          className="flex-1"
                          disabled={
                            !plan.prompt.trim() || plan.status === "generating"
                          }
                          onClick={() => generatePlan(plan.id)}
                          size="sm"
                          variant="outline"
                        >
                          {plan.status === "generating" ? (
                            <>
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            "Generate"
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                <Card
                  className="flex min-h-[250px] cursor-pointer items-center justify-center border-dashed hover:bg-accent/50"
                  onClick={addPromptPlan}
                >
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Plus className="h-8 w-8" />
                    <span>Add another plan</span>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="plans">
          <div className="flex h-full">
            {promptPlans
              .filter((p) => p.status === "done" || p.status === "generating")
              .map((promptPlan) => {
                const planData = plans.find((p) => p.name === promptPlan.id);
                return (
                  <div
                    className="flex flex-1 flex-col border-r last:border-r-0"
                    key={promptPlan.id}
                  >
                    <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2">
                      <div
                        className={`h-3 w-3 rounded-full ${PLAN_COLORS[promptPlan.id] ?? "bg-gray-500"}`}
                      />
                      <h2 className="font-semibold text-muted-foreground text-sm">
                        {promptPlan.id}
                      </h2>
                      {planData && planData.nodes.length > 0 && (
                        <Badge variant="secondary">
                          {planData.nodes.length}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col overflow-hidden">
                      <div className="flex-1 overflow-auto border-b p-3">
                        {promptPlan.content ? (
                          <pre className="whitespace-pre-wrap font-mono text-xs">
                            {promptPlan.content}
                          </pre>
                        ) : promptPlan.status === "generating" ? (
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
                  <Button
                    className="gap-1"
                    onClick={handleApproveAll}
                    size="sm"
                    variant="outline"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve All
                  </Button>
                </div>
                <div className="flex-1 overflow-auto p-4">
                  <div className="mb-6">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="h-4 w-4 rounded bg-gray-600" />
                      <h3 className="font-semibold text-sm">
                        Trunk ({mergeResult.sharedPrefix.length} shared steps)
                      </h3>
                    </div>

                    <div className="ml-2 border-gray-400 border-l-4 pl-4">
                      {mergeResult.sharedPrefix.length === 0 ? (
                        <p className="py-2 text-muted-foreground text-sm italic">
                          No shared prefix - plans diverge from the start
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {mergeResult.sharedPrefix.map((node, idx) => {
                            const status =
                              nodeStatuses[node.id] ?? "not-approved";
                            const statusStyle = statusStyles[status];
                            return (
                              <Collapsible
                                key={node.id}
                                onOpenChange={() => toggleNodeExpanded(node.id)}
                                open={expandedNodes.has(node.id)}
                              >
                                <Card
                                  className="border-2 transition-all"
                                  style={{
                                    background: statusStyle.background,
                                    borderColor: "#9ca3af",
                                    borderStyle: statusStyle.borderStyle,
                                    opacity: statusStyle.opacity,
                                  }}
                                >
                                  <CardHeader className="p-3 pb-2">
                                    <div className="flex items-start justify-between">
                                      <div className="flex-1">
                                        <div className="mb-1 flex items-center gap-2">
                                          <Badge variant="secondary">
                                            Step {idx + 1}
                                          </Badge>
                                          <Badge
                                            className="cursor-pointer"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleNodeStatus(node.id);
                                            }}
                                            variant={
                                              status === "completed"
                                                ? "default"
                                                : "outline"
                                            }
                                          >
                                            {status === "completed" && (
                                              <Check className="mr-1 h-3 w-3" />
                                            )}
                                            {status}
                                          </Badge>
                                          <div className="flex gap-1">
                                            {node.sourceNodes.map((source) => (
                                              <div
                                                className={`h-2.5 w-2.5 rounded-full ${PLAN_COLORS[source.planName] ?? "bg-gray-500"}`}
                                                key={source.planName}
                                                title={source.planName}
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
                                      <CollapsibleTrigger asChild>
                                        <Button size="sm" variant="ghost">
                                          {expandedNodes.has(node.id) ? (
                                            <ChevronDown className="h-4 w-4" />
                                          ) : (
                                            <ChevronRight className="h-4 w-4" />
                                          )}
                                        </Button>
                                      </CollapsibleTrigger>
                                    </div>
                                  </CardHeader>
                                  <CardContent className="p-3 pt-0">
                                    <p
                                      className="text-sm"
                                      style={{ color: statusStyle.color }}
                                    >
                                      {node.description}
                                    </p>

                                    <CollapsibleContent>
                                      <div className="mt-3 space-y-2 border-t pt-3">
                                        <p className="text-muted-foreground text-xs italic">
                                          {node.similarityReason}
                                        </p>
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
                                  </CardContent>
                                </Card>
                              </Collapsible>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {mergeResult.branches.some((b) => b.nodes.length > 0) && (
                    <div className="mb-4 ml-2 flex items-center gap-2">
                      <div className="h-px flex-1 bg-orange-400" />
                      <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300">
                        Branch Point
                      </Badge>
                      <div className="h-px flex-1 bg-orange-400" />
                    </div>
                  )}

                  {mergeResult.branches.some((b) => b.nodes.length > 0) && (
                    <div className="flex gap-4">
                      {mergeResult.branches.map(({ planName, nodes }) => (
                        <div className="flex-1" key={planName}>
                          <div className="mb-2 flex items-center gap-2">
                            <div
                              className={`h-3 w-3 rounded-full ${PLAN_COLORS[planName] ?? "bg-gray-500"}`}
                            />
                            <span className="font-medium text-sm">
                              {planName}
                            </span>
                            <Badge variant="outline">{nodes.length}</Badge>
                          </div>
                          <div
                            className={`space-y-2 border-l-4 pl-3 ${PLAN_BORDER_COLORS[planName] ?? "border-gray-300"}`}
                          >
                            {nodes.map((node, idx) => {
                              const nodeId = `${planName}-${node.id}`;
                              const status =
                                nodeStatuses[nodeId] ?? "not-approved";
                              const statusStyle = statusStyles[status];
                              return (
                                <Card
                                  className="cursor-pointer transition-all hover:bg-accent/50"
                                  key={node.id}
                                  onClick={() => {
                                    setSelectedNode(node);
                                    setSheetOpen(true);
                                  }}
                                  style={{
                                    background: statusStyle.background,
                                    borderStyle: statusStyle.borderStyle,
                                    opacity: statusStyle.opacity,
                                  }}
                                >
                                  <CardHeader className="p-2 pb-1">
                                    <div className="flex items-center justify-between">
                                      <CardTitle
                                        className="text-xs"
                                        style={{ color: statusStyle.color }}
                                      >
                                        <span className="mr-1 text-muted-foreground">
                                          {mergeResult.sharedPrefix.length +
                                            idx +
                                            1}
                                          .
                                        </span>
                                        {node.title}
                                      </CardTitle>
                                      <Badge
                                        className="cursor-pointer text-xs"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleNodeStatus(nodeId);
                                        }}
                                        variant={
                                          status === "completed"
                                            ? "default"
                                            : "outline"
                                        }
                                      >
                                        {status === "completed" && (
                                          <Check className="mr-1 h-2 w-2" />
                                        )}
                                        {status}
                                      </Badge>
                                    </div>
                                  </CardHeader>
                                  <CardContent className="p-2 pt-0">
                                    <p
                                      className="line-clamp-2 text-xs"
                                      style={{ color: statusStyle.color }}
                                    >
                                      {node.description}
                                    </p>
                                  </CardContent>
                                </Card>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                          Shared trunk:
                        </span>{" "}
                        <span className="font-medium">
                          {mergeResult.sharedPrefix.length} steps
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Branches:
                        </span>{" "}
                        <span className="font-medium">
                          {
                            mergeResult.branches.filter(
                              (b) => b.nodes.length > 0
                            ).length
                          }
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Total branch nodes:
                        </span>{" "}
                        <span className="font-medium">
                          {mergeResult.branches.reduce(
                            (acc, b) => acc + b.nodes.length,
                            0
                          )}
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
                      <CardTitle className="text-base">Branch Point</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="whitespace-pre-wrap text-sm">
                        {mergeResult.branchPointDescription}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="mt-4">
                    <CardHeader>
                      <CardTitle className="text-base">Legend</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {Object.entries(PLAN_COLORS).map(([name, color]) => (
                        <div className="flex items-center gap-2" key={name}>
                          <div className={`h-3 w-3 rounded-full ${color}`} />
                          <span className="text-sm">{name}</span>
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
                mergeResult={mergeResult}
                nodeStatuses={nodeStatuses}
                onApproveAll={handleApproveAll}
                onNodeClick={handleNodeClick}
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
