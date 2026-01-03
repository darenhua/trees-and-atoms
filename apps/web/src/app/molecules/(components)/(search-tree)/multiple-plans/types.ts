import { z } from "zod";

// Schema for a single node/phase
export const NodeSchema = z.object({
  id: z.string().describe("Unique identifier for the node"),
  title: z.string().describe("The title/name of this step"),
  description: z.string().describe("A description of what this step involves"),
});

// Schema for the full extraction result
export const PlanExtractionSchema = z.object({
  nodes: z.array(NodeSchema).describe("Array of nodes extracted from the plan"),
});

// Schema for a source node that contributed to a merged node
export const SourceContributionSchema = z.object({
  planName: z.string().describe("Name of the plan this node came from"),
  originalNodeId: z.string().describe("Original node ID from the source plan"),
  originalTitle: z.string().describe("Original title from the source plan"),
  originalDescription: z
    .string()
    .describe("Original description from the source plan"),
});

// Schema for merged node in the shared prefix (trunk of the tree)
export const MergedNodeSchema = z.object({
  id: z.string().describe("Unique identifier for the merged node"),
  title: z
    .string()
    .describe("Unified title that captures the essence of all source nodes"),
  description: z
    .string()
    .describe(
      "Combined description synthesizing all source nodes into one coherent step"
    ),
  sourceNodes: z
    .array(SourceContributionSchema)
    .describe("Original nodes from each plan that were merged"),
  similarityReason: z
    .string()
    .describe("Brief explanation of why these nodes were considered similar"),
});

// Schema for a plan's branch (divergent nodes after shared prefix)
export const PlanBranchSchema = z.object({
  planName: z.string().describe("Name of the plan this branch belongs to"),
  nodes: z
    .array(NodeSchema)
    .describe("Remaining nodes for this plan after the shared prefix"),
});

// Schema for the merge result - tree structure
export const MergeResultSchema = z.object({
  sharedPrefix: z
    .array(MergedNodeSchema)
    .describe(
      "The trunk: contiguous merged nodes from the START that all plans share"
    ),
  branches: z
    .array(PlanBranchSchema)
    .describe("The branches: remaining nodes for each plan after divergence"),
  branchPointDescription: z
    .string()
    .describe("Description of where and why plans diverge"),
});

export type Node = z.infer<typeof NodeSchema>;
export type PlanExtraction = z.infer<typeof PlanExtractionSchema>;
export type SourceContribution = z.infer<typeof SourceContributionSchema>;
export type MergedNode = z.infer<typeof MergedNodeSchema>;
export type PlanBranch = z.infer<typeof PlanBranchSchema>;
export type MergeResult = z.infer<typeof MergeResultSchema>;

export type ExtractResult =
  | { success: true; data: PlanExtraction }
  | { success: false; error: string };

export type MergeNodesResult =
  | { success: true; data: MergeResult }
  | { success: false; error: string };

export interface PlanData {
  name: string;
  content: string;
  nodes: Node[];
  isLoading: boolean;
  error: string | null;
}

// ===== PARTIAL MERGE SCHEMAS (for 2+ plan clustering) =====

// Clustering result from OpenAI at each step
export const ClusterGroupSchema = z.object({
  planNames: z
    .array(z.string())
    .describe("Plans that have similar nodes at this position"),
  mergedTitle: z
    .string()
    .describe("Unified title for the merged node (if 2+ plans)"),
  mergedDescription: z.string().describe("Combined description (if 2+ plans)"),
  similarityReason: z
    .string()
    .describe("Why these nodes are similar, or why this node is unique"),
  sourceNodes: z
    .array(SourceContributionSchema)
    .describe("Original node details from each contributing plan"),
});

export const StepClusteringResultSchema = z.object({
  clusters: z
    .array(ClusterGroupSchema)
    .describe(
      "Groups of plans with similar nodes. Single-plan groups = unique nodes."
    ),
  reasoning: z
    .string()
    .describe("Explanation of how nodes were clustered at this step"),
});

// Tree node (merged or single-plan) - used in the tree structure
export const TreeNodeSchema = z.object({
  id: z.string().describe("Unique identifier"),
  type: z
    .enum(["merged", "single"])
    .describe("Whether this is a merged or single-plan node"),
  title: z.string(),
  description: z.string(),
  contributingPlans: z
    .array(z.string())
    .describe("Which plans contributed to this node"),
  sourceNodes: z
    .array(SourceContributionSchema)
    .optional()
    .describe("Original node details (for merged nodes)"),
  similarityReason: z
    .string()
    .optional()
    .describe("Why nodes were merged (for merged nodes)"),
});

// Tree branch - represents a path of merged execution
// Note: We define the interface manually since z.lazy() doesn't work with OpenAI
export interface TreeBranch {
  id: string;
  planNames: string[];
  nodes: TreeNode[];
  children: TreeBranch[];
  branchReason?: string;
}

// Final partial merge result
export interface PartialMergeResult {
  rootBranch: TreeBranch;
  totalSteps: number;
}

export type ClusterGroup = z.infer<typeof ClusterGroupSchema>;
export type StepClusteringResult = z.infer<typeof StepClusteringResultSchema>;
export type TreeNode = z.infer<typeof TreeNodeSchema>;

export type PartialMergeNodesResult =
  | { success: true; data: PartialMergeResult }
  | { success: false; error: string };
