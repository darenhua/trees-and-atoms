"use server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import {
  type ExtractResult,
  type MergeNodesResult,
  MergeResultSchema,
  type Node,
  type PartialMergeNodesResult,
  type PartialMergeResult,
  PlanExtractionSchema,
  type StepClusteringResult,
  StepClusteringResultSchema,
  type TreeBranch,
  type TreeNode,
} from "./types";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const PLAN_FILES = ["plan1.txt", "plan2.txt", "plan3.txt"] as const;

export async function readPlanFiles(): Promise<
  | { success: true; plans: { name: string; content: string }[] }
  | { success: false; error: string }
> {
  try {
    const basePath = join(
      process.cwd(),
      "src/app/molecules/(components)/(search-tree)/multiple-plans"
    );

    const plans = await Promise.all(
      PLAN_FILES.map(async (filename) => {
        try {
          const content = await readFile(join(basePath, filename), "utf-8");
          return { name: filename, content };
        } catch {
          return { name: filename, content: "" };
        }
      })
    );

    return { success: true, plans };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to read plan files",
    };
  }
}

function buildExtractionPrompt(planContent: string): string {
  return `You are analyzing a technical implementation plan. Your task is to extract ONLY the actionable implementation steps as discrete nodes.

IMPORTANT RULES:
- Extract ONLY steps that describe concrete implementation work (coding, setup, configuration, testing)
- DO NOT include metadata sections (frontmatter, dates, authors, git info)
- DO NOT include introductory/summary sections that just describe what the document is about
- DO NOT include "Research Question", "Summary", "Overview", "Background", or "Prerequisites" as nodes
- DO NOT include "Open Questions" or conclusion sections as nodes
- Focus on numbered steps, "Phase X", "Step X", or clearly actionable sections
- Generate a unique ID for each node (e.g., "node-1", "node-2", etc.)

Each node should represent a discrete unit of implementation work that could be assigned as a task.

For each node, extract:
- id: A unique identifier (e.g., "node-1", "node-2")
- title: A concise action-oriented title (e.g., "Setup Database Schema", "Implement API Endpoint")
- description: What specific work needs to be done in this step

Plan content:
---
${planContent}
---

Extract only the actionable implementation nodes.`;
}

export async function extractPlanNodes(
  planContent: string
): Promise<ExtractResult> {
  if (!planContent.trim()) {
    return { success: false, error: "Plan content cannot be empty" };
  }

  try {
    const completion = await openai.chat.completions.parse({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content:
            "You are an expert at analyzing technical plans and extracting structured information.",
        },
        {
          role: "user",
          content: buildExtractionPrompt(planContent),
        },
      ],
      response_format: zodResponseFormat(
        PlanExtractionSchema,
        "plan_extraction"
      ),
    });

    const message = completion.choices[0]?.message;

    if (message?.refusal) {
      return { success: false, error: `Model refused: ${message.refusal}` };
    }

    if (!message?.parsed) {
      return { success: false, error: "No structured output returned" };
    }

    return { success: true, data: message.parsed };
  } catch (error) {
    console.error("OpenAI API error:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}

function buildMergePrompt(planNodesMap: Record<string, Node[]>): string {
  const planEntries = Object.entries(planNodesMap);
  const plansDescription = planEntries
    .map(
      ([name, nodes]) =>
        `## ${name}\n${nodes.map((n, i) => `${i + 1}. [${n.id}] ${n.title}: ${n.description}`).join("\n")}`
    )
    .join("\n\n");

  return `You are building a TREE of plan actions by finding the shared prefix across multiple implementation plans.

Your task is to create a tree structure:
- TRUNK (sharedPrefix): The contiguous sequence of similar nodes from the START
- BRANCHES: Where plans diverge and continue independently

CRITICAL RULES:
1. Only merge CONTIGUOUS nodes starting from position 1
2. Compare node 1 across all plans - if similar, merge them
3. Then compare node 2 across all plans - if similar, merge them
4. Continue until you find a position where nodes are NOT similar across all plans
5. STOP merging at that point - even if later nodes (e.g., node 4) happen to be similar
6. All remaining nodes after the divergence point go into branches

Example:
- Node 1: All plans similar → MERGE into sharedPrefix
- Node 2: All plans similar → MERGE into sharedPrefix
- Node 3: Plans differ → STOP HERE, this is the branch point
- Node 4: Even if similar, do NOT merge - it goes into branches

Think of it as a git history:
- The trunk is the common ancestor commits
- Once branches diverge, they stay separate even if they happen to have similar commits later

Plans to analyze:
---
${plansDescription}
---

For sharedPrefix (the trunk), create merged nodes with:
- id: Use format "trunk-N" (e.g., "trunk-1", "trunk-2")
- title: Unified title capturing the essence of all source nodes
- description: Combined description synthesizing all source nodes into one coherent step
- sourceNodes: Array of original nodes that were merged:
  - planName: Which plan this came from
  - originalNodeId: The original node's ID
  - originalTitle: The original title
  - originalDescription: The original description
- similarityReason: Brief explanation of why these nodes were considered similar

For branches, list each plan's remaining nodes after the shared prefix ends:
- planName: The plan name
- nodes: Array of remaining nodes (with original id, title, description)

For branchPointDescription: Explain where plans diverge and why (e.g., "After setting up the database, Plan A focuses on API development while Plan B focuses on UI components")`;
}

export async function mergeNodeLists(
  planNodesMap: Record<string, Node[]>
): Promise<MergeNodesResult> {
  const planNames = Object.keys(planNodesMap);
  if (planNames.length === 0) {
    return { success: false, error: "No plans provided" };
  }

  // Check if all plans have nodes
  const emptyPlans = planNames.filter(
    (name) => planNodesMap[name].length === 0
  );
  if (emptyPlans.length > 0) {
    return {
      success: false,
      error: `These plans have no nodes: ${emptyPlans.join(", ")}`,
    };
  }

  try {
    const completion = await openai.chat.completions.parse({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content:
            "You are an expert at analyzing implementation plans and identifying shared patterns. You excel at finding semantic similarities between differently-worded descriptions of the same task.",
        },
        {
          role: "user",
          content: buildMergePrompt(planNodesMap),
        },
      ],
      response_format: zodResponseFormat(MergeResultSchema, "merge_result"),
    });

    const message = completion.choices[0]?.message;

    if (message?.refusal) {
      return { success: false, error: `Model refused: ${message.refusal}` };
    }

    if (!message?.parsed) {
      return { success: false, error: "No structured output returned" };
    }

    return { success: true, data: message.parsed };
  } catch (error) {
    console.error("OpenAI API error:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}

// ===== PARTIAL MERGE FUNCTIONS (2+ plan clustering) =====

interface NodePosition {
  planName: string;
  nodeIndex: number;
  nodeId: string;
  title: string;
  description: string;
}

function buildClusteringPrompt(nodePositions: NodePosition[]): string {
  const nodesDescription = nodePositions
    .map((np) => `[${np.planName}] "${np.title}": ${np.description}`)
    .join("\n");

  return `You are analyzing nodes from multiple implementation plans at the same step position.

Task: Group these nodes into CLUSTERS based on semantic similarity.

RULES:
1. Nodes describing the SAME or VERY SIMILAR work should be in the SAME cluster
2. A cluster can have 1 to N plans
3. Single-plan clusters mean that plan's node is UNIQUE at this position
4. Focus on WHAT the node accomplishes, not exact wording
5. Be generous with similarity - if nodes accomplish related goals, cluster them

Nodes at current position:
${nodesDescription}

For EACH cluster:
- planNames: Which plans are in this cluster
- mergedTitle: A unified title (use the original title if single-plan)
- mergedDescription: Combined description (use original if single-plan)
- similarityReason: Why these are similar (or why this one is unique)
- sourceNodes: The original node details for each plan in the cluster`;
}

async function clusterNodesAtStep(
  nodePositions: NodePosition[]
): Promise<
  | { success: true; data: StepClusteringResult }
  | { success: false; error: string }
> {
  try {
    const completion = await openai.chat.completions.parse({
      model: "gpt-4o-2024-08-06",
      messages: [
        {
          role: "system",
          content:
            "You are an expert at finding semantic similarities between implementation steps. You cluster similar nodes together.",
        },
        {
          role: "user",
          content: buildClusteringPrompt(nodePositions),
        },
      ],
      response_format: zodResponseFormat(
        StepClusteringResultSchema,
        "step_clustering"
      ),
    });

    const message = completion.choices[0]?.message;

    if (message?.refusal) {
      return { success: false, error: `Model refused: ${message.refusal}` };
    }

    if (!message?.parsed) {
      return { success: false, error: "No structured output returned" };
    }

    return { success: true, data: message.parsed };
  } catch (error) {
    console.error("OpenAI clustering error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Clustering failed",
    };
  }
}

interface ActiveBranch {
  id: string;
  planPointers: Map<string, number>;
  branch: TreeBranch;
}

export async function partialMergeNodeLists(
  planNodesMap: Record<string, Node[]>
): Promise<PartialMergeNodesResult> {
  const planNames = Object.keys(planNodesMap);

  if (planNames.length === 0) {
    return { success: false, error: "No plans provided" };
  }

  if (planNames.length === 1) {
    const planName = planNames[0];
    const nodes = planNodesMap[planName];
    const rootBranch: TreeBranch = {
      id: "root",
      planNames: [planName],
      nodes: nodes.map((node) => ({
        id: node.id,
        type: "single" as const,
        title: node.title,
        description: node.description,
        contributingPlans: [planName],
      })),
      children: [],
    };
    return { success: true, data: { rootBranch, totalSteps: 0 } };
  }

  const rootBranch: TreeBranch = {
    id: "root",
    planNames: [...planNames],
    nodes: [],
    children: [],
  };

  const queue: ActiveBranch[] = [
    {
      id: "root",
      planPointers: new Map(planNames.map((p) => [p, 0])),
      branch: rootBranch,
    },
  ];

  let stepCount = 0;
  const maxSteps = 50;

  while (queue.length > 0 && stepCount < maxSteps) {
    const current = queue.shift()!;

    const nodePositions: NodePosition[] = [];
    for (const [planName, index] of current.planPointers) {
      const nodes = planNodesMap[planName];
      if (index < nodes.length) {
        nodePositions.push({
          planName,
          nodeIndex: index,
          nodeId: nodes[index].id,
          title: nodes[index].title,
          description: nodes[index].description,
        });
      }
    }

    if (nodePositions.length === 0) {
      continue;
    }

    if (nodePositions.length === 1) {
      const planName = nodePositions[0].planName;
      const startIndex = current.planPointers.get(planName)!;
      const remainingNodes = planNodesMap[planName].slice(startIndex);

      for (const node of remainingNodes) {
        current.branch.nodes.push({
          id: `${planName}-${node.id}`,
          type: "single",
          title: node.title,
          description: node.description,
          contributingPlans: [planName],
        });
      }
      continue;
    }

    stepCount++;
    const clusterResult = await clusterNodesAtStep(nodePositions);

    if (!clusterResult.success) {
      return { success: false, error: clusterResult.error };
    }

    const { clusters } = clusterResult.data;

    for (const cluster of clusters) {
      const currentPlanSet = new Set(current.planPointers.keys());

      const isFullMatch =
        cluster.planNames.length === currentPlanSet.size &&
        cluster.planNames.every((p) => currentPlanSet.has(p));

      if (cluster.planNames.length >= 2) {
        const treeNode: TreeNode = {
          id: `merged-${stepCount}-${cluster.planNames.join("-")}`,
          type: "merged",
          title: cluster.mergedTitle,
          description: cluster.mergedDescription,
          contributingPlans: cluster.planNames,
          sourceNodes: cluster.sourceNodes,
          similarityReason: cluster.similarityReason,
        };

        if (isFullMatch) {
          current.branch.nodes.push(treeNode);

          for (const planName of cluster.planNames) {
            current.planPointers.set(
              planName,
              current.planPointers.get(planName)! + 1
            );
          }

          queue.push(current);
        } else {
          const childBranch: TreeBranch = {
            id: `branch-${stepCount}-${cluster.planNames.join("-")}`,
            planNames: cluster.planNames,
            nodes: [treeNode],
            children: [],
            branchReason: `Plans ${cluster.planNames.join(", ")} share: "${cluster.mergedTitle}"`,
          };

          current.branch.children.push(childBranch);

          const newPointers = new Map<string, number>();
          for (const planName of cluster.planNames) {
            newPointers.set(planName, current.planPointers.get(planName)! + 1);
            current.planPointers.delete(planName);
          }

          queue.push({
            id: childBranch.id,
            planPointers: newPointers,
            branch: childBranch,
          });
        }
      } else {
        const planName = cluster.planNames[0];
        const startIndex = current.planPointers.get(planName)!;
        const remainingNodes = planNodesMap[planName].slice(startIndex);

        const childBranch: TreeBranch = {
          id: `branch-${stepCount}-${planName}`,
          planNames: [planName],
          nodes: remainingNodes.map((node) => ({
            id: `${planName}-${node.id}`,
            type: "single" as const,
            title: node.title,
            description: node.description,
            contributingPlans: [planName],
          })),
          children: [],
          branchReason: `${planName} diverges: "${cluster.sourceNodes[0]?.originalTitle}"`,
        };

        current.branch.children.push(childBranch);
        current.planPointers.delete(planName);
      }
    }

    if (current.planPointers.size >= 2) {
      let hasNodes = false;
      for (const [planName, index] of current.planPointers) {
        if (index < planNodesMap[planName].length) {
          hasNodes = true;
          break;
        }
      }
      if (hasNodes && !queue.includes(current)) {
        queue.push(current);
      }
    } else if (current.planPointers.size === 1) {
      const [planName, index] = [...current.planPointers.entries()][0];
      const remainingNodes = planNodesMap[planName].slice(index);

      if (remainingNodes.length > 0) {
        const childBranch: TreeBranch = {
          id: `branch-final-${planName}`,
          planNames: [planName],
          nodes: remainingNodes.map((node) => ({
            id: `${planName}-${node.id}`,
            type: "single" as const,
            title: node.title,
            description: node.description,
            contributingPlans: [planName],
          })),
          children: [],
          branchReason: `${planName} continues independently`,
        };
        current.branch.children.push(childBranch);
      }
    }
  }

  const result: PartialMergeResult = {
    rootBranch,
    totalSteps: stepCount,
  };

  return { success: true, data: result };
}
