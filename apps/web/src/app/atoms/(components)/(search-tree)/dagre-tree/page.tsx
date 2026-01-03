"use client";

import {
  Background,
  type Edge,
  type Node,
  type NodeMouseHandler,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { useCallback, useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const nodeWidth = 172;
const nodeHeight = 36;

const branchColors = [
  "#ef4444", // red
  "#f97316", // orange
  "#eab308", // yellow
  "#22c55e", // green
  "#06b6d4", // cyan
  "#3b82f6", // blue
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#f43f5e", // rose
  "#14b8a6", // teal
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

const statuses: NodeStatus[] = [
  "not-started",
  "in-progress",
  "completed",
  "not-approved",
];

function getRandomStatus(): NodeStatus {
  return statuses[Math.floor(Math.random() * statuses.length)];
}

function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  direction = "TB"
): { nodes: Node[]; edges: Edge[] } {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const isHorizontal = direction === "LR";
  dagreGraph.setGraph({ rankdir: direction });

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

function generateRandomTree(
  nodeCount: number,
  maxChildrenPerNode = 3
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const nodeBranchMap = new Map<string, number>();

  // Create root node
  const rootStatus = getRandomStatus();
  const rootStatusStyle = statusStyles[rootStatus];
  nodes.push({
    id: "1",
    data: { label: "Root", status: rootStatus },
    position: { x: 0, y: 0 },
    style: {
      background: rootStatusStyle.background,
      color: rootStatusStyle.color,
      border: `2px ${rootStatusStyle.borderStyle} #6b7280`,
      opacity: rootStatusStyle.opacity,
    },
  });

  let branchColorIndex = 0;

  // Create remaining nodes and connect them to random parents
  for (let i = 2; i <= nodeCount; i++) {
    const nodeId = String(i);

    // Pick a random parent from existing nodes that don't have too many children
    const parentCandidates = nodes.filter((n) => {
      const childCount = edges.filter((e) => e.source === n.id).length;
      return childCount < maxChildrenPerNode;
    });

    const parentIndex = Math.floor(Math.random() * parentCandidates.length);
    const parent = parentCandidates[parentIndex];

    // Determine branch color
    let branchColor: number;
    if (parent.id === "1") {
      // Direct child of root - assign new branch color
      branchColor = branchColorIndex % branchColors.length;
      branchColorIndex++;
    } else {
      // Inherit branch color from parent (first assigned wins)
      branchColor = nodeBranchMap.get(parent.id) ?? 0;
    }
    nodeBranchMap.set(nodeId, branchColor);

    const borderColor = branchColors[branchColor];
    const status = getRandomStatus();
    const statusStyle = statusStyles[status];

    nodes.push({
      id: nodeId,
      data: { label: `Node ${i}`, status },
      position: { x: 0, y: 0 },
      style: {
        background: statusStyle.background,
        color: statusStyle.color,
        border: `2px ${statusStyle.borderStyle} ${borderColor}`,
        opacity: statusStyle.opacity,
      },
    });

    edges.push({
      id: `e${parent.id}-${nodeId}`,
      source: parent.id,
      target: nodeId,
      style: { stroke: borderColor, strokeWidth: 2 },
    });
  }

  return { nodes, edges };
}

function DagreTreeFlow() {
  const [nodes, setNodes] = useNodesState<Node>([]);
  const [edges, setEdges] = useEdgesState<Edge>([]);
  const [direction, setDirection] = useState<"TB" | "LR">("TB");
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const regenerateTree = useCallback(() => {
    const nodeCount = Math.floor(Math.random() * 10) + 8; // 8-17 nodes
    const { nodes: initialNodes, edges: initialEdges } =
      generateRandomTree(nodeCount);
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      initialNodes,
      initialEdges,
      direction
    );
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  }, [direction, setNodes, setEdges]);

  useEffect(() => {
    regenerateTree();
  }, [regenerateTree]);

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

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    setSelectedNode(node);
    setSheetOpen(true);
  }, []);

  return (
    <div style={{ width: "100%", height: "100vh" }}>
      <ReactFlow
        edges={edges}
        fitView
        maxZoom={2}
        minZoom={0.3}
        nodes={nodes}
        nodesDraggable={false}
        onNodeClick={onNodeClick}
        translateExtent={[
          [-1000, -1000],
          [2000, 2000],
        ]}
      >
        <Background />
        <Panel position="top-right">
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              onClick={() => onLayout("TB")}
              style={{
                padding: "8px 16px",
                background: direction === "TB" ? "#3b82f6" : "#e5e7eb",
                color: direction === "TB" ? "white" : "black",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
              type="button"
            >
              Vertical
            </button>
            <button
              onClick={() => onLayout("LR")}
              style={{
                padding: "8px 16px",
                background: direction === "LR" ? "#3b82f6" : "#e5e7eb",
                color: direction === "LR" ? "white" : "black",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
              type="button"
            >
              Horizontal
            </button>
            <button
              onClick={regenerateTree}
              style={{
                padding: "8px 16px",
                background: "#10b981",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
              type="button"
            >
              New Tree
            </button>
          </div>
        </Panel>
      </ReactFlow>

      <Sheet onOpenChange={setSheetOpen} open={sheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {selectedNode?.data?.label as string | undefined}
            </SheetTitle>
            <SheetDescription>Node details</SheetDescription>
          </SheetHeader>
          <div className="p-6">
            <div className="space-y-4">
              <div>
                <span className="font-medium">ID:</span> {selectedNode?.id}
              </div>
              <div>
                <span className="font-medium">Status:</span>{" "}
                <span
                  className="inline-block rounded px-2 py-0.5 text-xs"
                  style={{
                    background:
                      statusStyles[
                        (selectedNode?.data?.status as NodeStatus) ??
                          "not-started"
                      ].background,
                    color:
                      statusStyles[
                        (selectedNode?.data?.status as NodeStatus) ??
                          "not-started"
                      ].color,
                  }}
                >
                  {(selectedNode?.data?.status as string) ?? "not-started"}
                </span>
              </div>
              <div>
                <span className="font-medium">Position:</span> x:{" "}
                {selectedNode?.position.x.toFixed(0)}, y:{" "}
                {selectedNode?.position.y.toFixed(0)}
              </div>
              <div>
                <span className="font-medium">Connected edges:</span>{" "}
                {
                  edges.filter(
                    (e) =>
                      e.source === selectedNode?.id ||
                      e.target === selectedNode?.id
                  ).length
                }
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function DagreTreePage() {
  return (
    <ReactFlowProvider>
      <DagreTreeFlow />
    </ReactFlowProvider>
  );
}
