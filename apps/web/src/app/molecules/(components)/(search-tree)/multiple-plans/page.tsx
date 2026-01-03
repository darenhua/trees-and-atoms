"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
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
import {
  extractPlanNodes,
  partialMergeNodeLists,
  readPlanFiles,
} from "./actions";
import type {
  Node,
  PartialMergeResult,
  PlanData,
  TreeBranch,
  TreeNode,
} from "./types";

const PLAN_COLORS: Record<string, string> = {
  "plan1.txt": "bg-blue-500",
  "plan2.txt": "bg-green-500",
  "plan3.txt": "bg-purple-500",
};

const PLAN_BORDER_COLORS: Record<string, string> = {
  "plan1.txt": "border-blue-400",
  "plan2.txt": "border-green-400",
  "plan3.txt": "border-purple-400",
};

// Recursive component to render a tree branch
function RenderBranch({
  branch,
  depth,
  expandedNodes,
  onToggleExpand,
  onSelectNode,
}: {
  branch: TreeBranch;
  depth: number;
  expandedNodes: Set<string>;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (node: TreeNode) => void;
}) {
  const borderColor =
    branch.planNames.length === 1
      ? (PLAN_BORDER_COLORS[branch.planNames[0]] ?? "border-gray-400")
      : "border-gray-400";

  return (
    <div style={{ marginLeft: depth > 0 ? 16 : 0 }}>
      {/* Branch header */}
      {depth > 0 && (
        <div className="mt-4 mb-2">
          <div className="mb-1 flex items-center gap-2">
            <div className="flex gap-1">
              {branch.planNames.map((name) => (
                <div
                  className={`h-3 w-3 rounded-full ${PLAN_COLORS[name] ?? "bg-gray-500"}`}
                  key={name}
                  title={name}
                />
              ))}
            </div>
            <span className="font-medium text-sm">
              {branch.planNames.join(" + ")}
            </span>
            <Badge variant="outline">{branch.nodes.length}</Badge>
          </div>
          {branch.branchReason && (
            <p className="text-muted-foreground text-xs italic">
              {branch.branchReason}
            </p>
          )}
        </div>
      )}

      {/* Nodes in this branch */}
      <div className={`space-y-2 border-l-4 pl-4 ${borderColor}`}>
        {branch.nodes.map((node) => (
          <Collapsible
            key={node.id}
            onOpenChange={() => onToggleExpand(node.id)}
            open={expandedNodes.has(node.id)}
          >
            <Card
              className={`${
                node.type === "merged"
                  ? "border-2 border-amber-300 bg-amber-50/50 dark:bg-amber-950/20"
                  : "bg-muted/30"
              }`}
            >
              <CardHeader className="p-3 pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      {node.type === "merged" ? (
                        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                          Merged
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Single</Badge>
                      )}
                      <div className="flex gap-1">
                        {node.contributingPlans.map((name) => (
                          <div
                            className={`h-2.5 w-2.5 rounded-full ${PLAN_COLORS[name] ?? "bg-gray-500"}`}
                            key={name}
                            title={name}
                          />
                        ))}
                      </div>
                    </div>
                    <CardTitle className="text-sm">{node.title}</CardTitle>
                  </div>
                  {node.type === "merged" && node.sourceNodes && (
                    <CollapsibleTrigger asChild>
                      <Button size="sm" variant="ghost">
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
                <p
                  className="cursor-pointer text-sm"
                  onClick={() => onSelectNode(node)}
                >
                  {node.description}
                </p>

                {node.type === "merged" && node.sourceNodes && (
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
        ))}
      </div>

      {/* Child branches */}
      {branch.children.length > 0 && (
        <div className="mt-2">
          {branch.children.length > 1 && (
            <div className="my-3 ml-4 flex items-center gap-2">
              <div className="h-px flex-1 bg-orange-400" />
              <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300">
                Branches
              </Badge>
              <div className="h-px flex-1 bg-orange-400" />
            </div>
          )}
          <div className={branch.children.length > 1 ? "flex gap-4" : ""}>
            {branch.children.map((child) => (
              <div
                className={branch.children.length > 1 ? "flex-1" : ""}
                key={child.id}
              >
                <RenderBranch
                  branch={child}
                  depth={depth + 1}
                  expandedNodes={expandedNodes}
                  onSelectNode={onSelectNode}
                  onToggleExpand={onToggleExpand}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Helper to count total nodes in tree
function countTreeNodes(branch: TreeBranch): number {
  let count = branch.nodes.length;
  for (const child of branch.children) {
    count += countTreeNodes(child);
  }
  return count;
}

// Helper to count total branches
function countBranches(branch: TreeBranch): number {
  let count = branch.children.length;
  for (const child of branch.children) {
    count += countBranches(child);
  }
  return count;
}

export default function MultiplePlansPage() {
  const [plans, setPlans] = useState<PlanData[]>([]);
  const [mergeResult, setMergeResult] = useState<PartialMergeResult | null>(
    null
  );
  const [selectedNode, setSelectedNode] = useState<Node | TreeNode | null>(
    null
  );
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [isLoadingFiles, setIsLoadingFiles] = useState(true);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("plans");

  useEffect(() => {
    async function loadPlanFiles() {
      const result = await readPlanFiles();
      if (result.success) {
        setPlans(
          result.plans.map((p) => ({
            name: p.name,
            content: p.content,
            nodes: [],
            isLoading: false,
            error: null,
          }))
        );
      } else {
        setError(result.error);
      }
      setIsLoadingFiles(false);
    }
    loadPlanFiles();
  }, []);

  async function handleExtractAll() {
    setIsExtracting(true);
    setError(null);
    setMergeResult(null);

    const updatedPlans = [...plans];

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
      setActiveTab("merged");
    } else {
      setError(result.error);
    }

    setIsMerging(false);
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

  const hasExtractedNodes = plans.some((p) => p.nodes.length > 0);
  const allPlansHaveNodes =
    plans.length > 0 && plans.every((p) => p.nodes.length > 0 || !p.content);

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold text-2xl">Plan Tree Builder</h1>
        <div className="flex gap-2">
          <Button
            disabled={
              isLoadingFiles || isExtracting || plans.every((p) => !p.content)
            }
            onClick={handleExtractAll}
            variant="outline"
          >
            {isExtracting ? "Extracting..." : "Extract All Nodes"}
          </Button>
          <Button
            disabled={!hasExtractedNodes || isMerging || !allPlansHaveNodes}
            onClick={handleMerge}
          >
            {isMerging ? "Building Tree..." : "Build Tree (Partial Merge)"}
          </Button>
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
            <TabsTrigger value="plans">Plans ({plans.length})</TabsTrigger>
            <TabsTrigger disabled={!mergeResult} value="merged">
              Action Tree
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="plans">
          <div className="flex h-full">
            {isLoadingFiles ? (
              <div className="flex flex-1 items-center justify-center text-muted-foreground">
                Loading plan files...
              </div>
            ) : (
              plans.map((plan) => (
                <div
                  className="flex flex-1 flex-col border-r last:border-r-0"
                  key={plan.name}
                >
                  <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2">
                    <div
                      className={`h-3 w-3 rounded-full ${PLAN_COLORS[plan.name] ?? "bg-gray-500"}`}
                    />
                    <h2 className="font-semibold text-muted-foreground text-sm">
                      {plan.name}
                    </h2>
                    {plan.nodes.length > 0 && (
                      <Badge variant="secondary">{plan.nodes.length}</Badge>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col overflow-hidden">
                    <div className="flex-1 overflow-auto border-b p-3">
                      {plan.content ? (
                        <pre className="whitespace-pre-wrap font-mono text-xs">
                          {plan.content}
                        </pre>
                      ) : (
                        <p className="text-muted-foreground text-sm">
                          No content (file may be missing)
                        </p>
                      )}
                    </div>

                    <div className="flex-1 overflow-auto p-3">
                      {plan.isLoading ? (
                        <p className="text-muted-foreground text-sm">
                          Extracting...
                        </p>
                      ) : plan.error ? (
                        <p className="text-red-500 text-sm">{plan.error}</p>
                      ) : plan.nodes.length === 0 ? (
                        <p className="text-muted-foreground text-sm">
                          No nodes extracted yet
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {plan.nodes.map((node, idx) => (
                            <Card
                              className="cursor-pointer transition-colors hover:bg-accent/50"
                              key={node.id}
                              onClick={() => setSelectedNode(node)}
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
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent className="mt-0 flex-1 overflow-hidden" value="merged">
          {mergeResult && (
            <div className="flex h-full">
              {/* Left: Tree visualization */}
              <div className="flex w-2/3 flex-col border-r">
                <div className="border-b bg-muted/50 px-4 py-2">
                  <h2 className="font-semibold text-muted-foreground text-sm">
                    Action Tree (Partial Merge)
                  </h2>
                </div>
                <div className="flex-1 overflow-auto p-4">
                  {/* Root branch header */}
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex gap-1">
                      {mergeResult.rootBranch.planNames.map((name) => (
                        <div
                          className={`h-4 w-4 rounded-full ${PLAN_COLORS[name] ?? "bg-gray-500"}`}
                          key={name}
                          title={name}
                        />
                      ))}
                    </div>
                    <h3 className="font-semibold text-sm">
                      Root ({mergeResult.rootBranch.planNames.join(" + ")})
                    </h3>
                  </div>

                  <RenderBranch
                    branch={mergeResult.rootBranch}
                    depth={0}
                    expandedNodes={expandedNodes}
                    onSelectNode={setSelectedNode}
                    onToggleExpand={toggleNodeExpanded}
                  />
                </div>
              </div>

              {/* Right: Analysis */}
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
                          Total nodes:
                        </span>{" "}
                        <span className="font-medium">
                          {countTreeNodes(mergeResult.rootBranch)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-sm">
                          Total branches:
                        </span>{" "}
                        <span className="font-medium">
                          {countBranches(mergeResult.rootBranch)}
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
                      <CardTitle className="text-base">How It Works</CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm">
                      <p className="text-muted-foreground">
                        At each step, nodes are clustered by similarity. If 2+
                        plans have similar nodes, they merge and continue
                        together. Plans with unique nodes branch off
                        independently.
                      </p>
                    </CardContent>
                  </Card>

                  {/* Legend */}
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
                      <div className="mt-2 border-t pt-2">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-amber-100 text-amber-800">
                            Merged
                          </Badge>
                          <span className="text-muted-foreground text-xs">
                            2+ plans combined
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <Badge variant="secondary">Single</Badge>
                          <span className="text-muted-foreground text-xs">
                            Plan-specific node
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Sheet
        onOpenChange={(open) => !open && setSelectedNode(null)}
        open={!!selectedNode}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{selectedNode?.title}</SheetTitle>
            <SheetDescription>
              {"contributingPlans" in (selectedNode ?? {})
                ? `Contributing: ${(selectedNode as TreeNode).contributingPlans.join(", ")}`
                : "Node Details"}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            <p className="whitespace-pre-wrap text-sm">
              {selectedNode?.description}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
