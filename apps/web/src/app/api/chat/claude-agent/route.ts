import path from "node:path";
import {
  type Options,
  query,
  type SDKAssistantMessage,
  type SDKMessage,
  type SDKPartialAssistantMessage,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
  type UIMessageChunk,
} from "ai";

export const maxDuration = 120;

interface MapContext {
  currentTextId: string | null;
  toolCallIds: Map<string, string>;
  onTextStart: (id: string) => void;
  onTextEnd: () => void;
}

// Get the absolute path to the MCP server
const mcpServerPath = path.resolve(
  process.cwd(),
  "../../packages/mcp-server/src/index.ts"
);

export async function POST(req: Request) {
  const {
    messages,
    system,
    projectId,
  }: {
    messages: UIMessage[];
    system?: string;
    projectId?: string;
  } = await req.json();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const prompt = formatMessagesToPrompt(messages);
      const messageId = `msg_${Date.now()}`;

      let currentTextId: string | null = null;
      const toolCallIds = new Map<string, string>();

      const ctx: MapContext = {
        currentTextId,
        toolCallIds,
        onTextStart: (id) => {
          currentTextId = id;
          ctx.currentTextId = id;
        },
        onTextEnd: () => {
          currentTextId = null;
          ctx.currentTextId = null;
        },
      };

      const projectContext = projectId
        ? `\n\nCURRENT PROJECT ID: ${projectId}\nYou MUST use this projectId for ALL MCP tool calls. Never ask the user for a project ID.`
        : "";

      const options: Options = {
        model: "claude-sonnet-4-20250514",
        maxTurns: 10,
        allowedTools: [
          "Read",
          "Write",
          "Edit",
          "Bash",
          "Grep",
          "Glob",
          "mcp__problem_tree__get_overview",
          "mcp__problem_tree__get_id",
          "mcp__problem_tree__add_node",
          "mcp__problem_tree__update_edge",
          "mcp__problem_tree__get_project_description",
          "mcp__problem_tree__propose_description_update",
          "mcp__problem_tree__apply_description_update",
        ],
        includePartialMessages: true,
        systemPrompt:
          system ||
          `You are a helpful assistant that manages a problem tree for project planning.

You have MCP tools to:
- get_overview: View the entire problem hierarchy as markdown
- get_id: Search for problems by fuzzy title match
- add_node: Create a new problem under a parent node
- update_edge: Move a problem to a different parent
- get_project_description: Get the current project description
- propose_description_update: Propose a diff-style update to the project description
- apply_description_update: Apply a previously proposed description update

When making changes, always confirm success and show the updated state.
Use get_overview first to understand the current structure before making modifications.

Legend for problem status: [ ] = pending, [~] = in progress, [x] = completed${projectContext}`,
        permissionMode: "bypassPermissions",
        mcpServers: {
          problem_tree: {
            command: "bun",
            args: ["run", mcpServerPath],
            env: {
              DATABASE_URL: process.env.DATABASE_URL ?? "",
            },
          },
        },
      };

      writer.write({ type: "start", messageId });

      for await (const message of query({ prompt, options })) {
        const chunks = mapMessage(message, messageId, ctx);
        for (const chunk of chunks) {
          writer.write(chunk);
        }
      }

      if (currentTextId) {
        writer.write({ type: "text-end", id: currentTextId });
      }

      writer.write({ type: "finish" });
    },
  });

  return createUIMessageStreamResponse({ stream });
}

function formatMessagesToPrompt(messages: UIMessage[]): string {
  return messages
    .map((msg) => {
      const role = msg.role === "user" ? "Human" : "Assistant";
      const text = msg.parts
        ?.filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join("");
      return text ? `${role}: ${text}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function mapMessage(
  message: SDKMessage,
  messageId: string,
  ctx: MapContext
): UIMessageChunk[] {
  const chunks: UIMessageChunk[] = [];

  switch (message.type) {
    case "stream_event": {
      const event = (message as SDKPartialAssistantMessage).event;

      if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block.type === "text") {
          const textId = `${messageId}-text-${event.index}`;
          ctx.onTextStart(textId);
          chunks.push({ type: "text-start", id: textId });
        } else if (block.type === "tool_use") {
          // End current text before tool
          if (ctx.currentTextId) {
            chunks.push({ type: "text-end", id: ctx.currentTextId });
            ctx.onTextEnd();
          }
        }
      } else if (event.type === "content_block_delta") {
        if (event.delta.type === "text_delta" && ctx.currentTextId) {
          chunks.push({
            type: "text-delta",
            id: ctx.currentTextId,
            delta: event.delta.text,
          });
        }
      } else if (event.type === "content_block_stop" && ctx.currentTextId) {
        chunks.push({ type: "text-end", id: ctx.currentTextId });
        ctx.onTextEnd();
      }
      break;
    }

    case "assistant": {
      // Emit tool inputs from complete message
      const content = (message as SDKAssistantMessage).message?.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === "tool_use") {
            chunks.push({
              type: "tool-input-available",
              toolCallId: block.id,
              toolName: block.name,
              input: block.input,
            });
          }
        }
      }
      break;
    }

    case "user": {
      // Emit tool results
      const content = (message as SDKUserMessage).message?.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === "tool_result") {
            if (block.is_error) {
              chunks.push({
                type: "tool-output-error",
                toolCallId: block.tool_use_id,
                errorText: String(block.content),
              });
            } else {
              chunks.push({
                type: "tool-output-available",
                toolCallId: block.tool_use_id,
                output: block.content,
              });
            }
          }
        }
      }
      break;
    }
  }

  return chunks;
}
