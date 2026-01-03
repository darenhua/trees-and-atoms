"use server";

import fs from "node:fs/promises";
import path from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

export interface PlanNode {
  title: string;
  description: string;
}

export interface AgentMessage {
  type: string;
  content: string;
  timestamp: number;
}

export interface CompleteNodeResult {
  success: true;
  workDir: string;
  sessionId?: string;
  result?: string;
  messages: AgentMessage[];
  costUsd?: number;
  durationMs?: number;
}

export async function getNodes(): Promise<
  | {
      success: true;
      nodes: PlanNode[];
    }
  | { success: false; error: string }
> {
  try {
    const filePath = path.join(
      process.cwd(),
      "src/app/atoms/(components)/(search-tree)/process-node/nodes.json"
    );
    const content = await fs.readFile(filePath, "utf-8");
    const nodes = JSON.parse(content) as PlanNode[];
    return { success: true, nodes };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to read nodes",
    };
  }
}

export async function completeNode(
  node: PlanNode
): Promise<CompleteNodeResult | { success: false; error: string }> {
  try {
    // Create a sanitized directory name from the node title
    const sanitizedTitle = node.title
      .toLowerCase()
      .replaceAll(/[^\w\s-]/g, "")
      .replaceAll(/\s+/g, "-")
      .slice(0, 50);

    const timestamp = Date.now();
    const dirName = `${sanitizedTitle}-${timestamp}`;

    // Create the working directory
    const baseDir = path.join(process.cwd(), ".claude-workspaces");
    const workDir = path.join(baseDir, dirName);

    await fs.mkdir(workDir, { recursive: true });

    // Create a CLAUDE.md file with task context
    const claudeMdContent = `# Task: ${node.title}

## Description
${node.description}

## Instructions
Please implement the above task according to the description provided.
Create all necessary files in this directory.
`;

    await fs.writeFile(path.join(workDir, "CLAUDE.md"), claudeMdContent);

    // Build the prompt for the Claude agent
    const prompt = `You are working on the following task:

Title: ${node.title}

Description: ${node.description}

Please implement this task. Create the necessary files and write the code according to the description.
Work within the current directory. Be thorough and create production-ready code.`;

    // Invoke the Claude Agent SDK
    const messages: AgentMessage[] = [];
    let sessionId: string | undefined;
    let finalResult: string | undefined;
    let costUsd: number | undefined;
    let durationMs: number | undefined;

    for await (const message of query({
      prompt,
      options: {
        cwd: workDir,
        allowedTools: [
          "Read",
          "Write",
          "Edit",
          "Bash",
          "Glob",
          "Grep",
          "TodoWrite",
        ],
        permissionMode: "acceptEdits",
        maxTurns: 20,
        maxThinkingTokens: 10_000,
      },
    })) {
      if (message.type === "system" && message.subtype === "init") {
        sessionId = message.session_id;
        messages.push({
          type: "system",
          content: `Session started: ${message.session_id}`,
          timestamp: Date.now(),
        });
      }

      if (message.type === "assistant" && message.message) {
        const content = message.message.content;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === "text") {
              messages.push({
                type: "assistant",
                content: block.text,
                timestamp: Date.now(),
              });
            } else if (block.type === "tool_use") {
              messages.push({
                type: "tool_use",
                content: `Using tool: ${block.name}`,
                timestamp: Date.now(),
              });
            }
          }
        }
      }

      if (message.type === "result") {
        if (message.subtype === "success") {
          finalResult = message.result;
          costUsd = message.total_cost_usd;
          durationMs = message.duration_ms;
          messages.push({
            type: "result",
            content: message.result ?? "Task completed",
            timestamp: Date.now(),
          });
        } else if (message.subtype === "error") {
          const errorMessages = message.errors?.join(", ") ?? "Unknown error";
          messages.push({
            type: "error",
            content: errorMessages,
            timestamp: Date.now(),
          });
        }
      }
    }

    return {
      success: true,
      workDir,
      sessionId,
      result: finalResult,
      messages,
      costUsd,
      durationMs,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to complete node",
    };
  }
}
