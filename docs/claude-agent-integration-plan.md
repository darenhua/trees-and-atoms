# Claude Agent SDK + Vercel AI SDK + assistant-ui Integration Plan

## Overview

This document describes the 3-layer integration architecture for building an AI chat interface powered by Claude's agent capabilities.

```
┌─────────────────────────────────────┐
│  assistant-ui (Frontend)            │  useChatRuntime + AssistantChatTransport
│  @assistant-ui/react-ai-sdk         │  → Consumes UIMessageChunk stream
└────────────────┬────────────────────┘
                 │ HTTP POST /api/chat
                 ▼
┌─────────────────────────────────────┐
│  Vercel AI SDK (Mapper)             │  createUIMessageStream +
│  ai                                 │  createUIMessageStreamResponse
└────────────────┬────────────────────┘
                 │ Maps SDKMessage → UIMessageChunk
                 ▼
┌─────────────────────────────────────┐
│  Claude Agent SDK (Engine)          │  query() with includePartialMessages
│  @anthropic-ai/claude-agent-sdk     │  → Yields SDKMessage async generator
└─────────────────────────────────────┘
```

## Layer 1: Claude Agent SDK (Engine)

### Package
```bash
npm install @anthropic-ai/claude-agent-sdk
```

### Core Function: `query()`

The primary function for interacting with Claude Code. Creates an async generator that streams messages.

```typescript
import { query, type Options, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({ prompt, options })) {
  // Handle each SDKMessage
}
```

### SDKMessage Types

```typescript
type SDKMessage =
  | SDKAssistantMessage      // Complete assistant response
  | SDKUserMessage           // User input / tool results
  | SDKPartialAssistantMessage  // Streaming events (requires includePartialMessages)
  | SDKResultMessage         // Final result with usage stats
  | SDKSystemMessage;        // System initialization
```

### SDKPartialAssistantMessage Events

When `includePartialMessages: true`, you receive streaming events:

| Event Type | Description |
|------------|-------------|
| `content_block_start` | Start of text or tool_use block |
| `content_block_delta` | Incremental content (text_delta, input_json_delta) |
| `content_block_stop` | End of content block |
| `message_start` | Message begins |
| `message_delta` | Message metadata updates |
| `message_stop` | Message complete |

### Key Options

```typescript
const options: Options = {
  model: "claude-sonnet-4-20250514",
  maxTurns: 10,
  allowedTools: ["Read", "Write", "Edit", "Bash", "Grep", "Glob"],
  includePartialMessages: true,  // Enable streaming
  systemPrompt: "Your system prompt",
  permissionMode: "bypassPermissions",  // For automated use
};
```

## Layer 2: Vercel AI SDK (Mapper)

### Package
```bash
npm install ai
```

### Core Functions

#### `createUIMessageStream`

Creates a readable stream of UI message chunks.

```typescript
import { createUIMessageStream } from "ai";

const stream = createUIMessageStream({
  execute: async ({ writer }) => {
    writer.write({ type: "start", messageId: "msg_123" });
    writer.write({ type: "text-start", id: "text_1" });
    writer.write({ type: "text-delta", id: "text_1", delta: "Hello" });
    writer.write({ type: "text-end", id: "text_1" });
    writer.write({ type: "finish" });
  },
});
```

#### `createUIMessageStreamResponse`

Wraps the stream in an HTTP Response with proper headers.

```typescript
import { createUIMessageStreamResponse } from "ai";

return createUIMessageStreamResponse({ stream });
```

### UIMessageChunk Types

```typescript
type UIMessageChunk =
  // Message lifecycle
  | { type: "start"; messageId?: string }
  | { type: "finish"; finishReason?: string }
  | { type: "error"; errorText: string }

  // Text streaming
  | { type: "text-start"; id: string }
  | { type: "text-delta"; id: string; delta: string }
  | { type: "text-end"; id: string }

  // Tool calls
  | { type: "tool-input-available"; toolCallId: string; toolName: string; input: unknown }
  | { type: "tool-output-available"; toolCallId: string; output: unknown }
  | { type: "tool-output-error"; toolCallId: string; errorText: string }

  // Reasoning (extended thinking)
  | { type: "reasoning-start"; id: string }
  | { type: "reasoning-delta"; id: string; delta: string }
  | { type: "reasoning-end"; id: string }

  // Step boundaries
  | { type: "start-step" }
  | { type: "finish-step" };
```

## Layer 3: assistant-ui (Frontend)

### Packages
```bash
npm install @assistant-ui/react @assistant-ui/react-ai-sdk
```

### Runtime Setup

```typescript
"use client";

import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useChatRuntime, AssistantChatTransport } from "@assistant-ui/react-ai-sdk";

export function MyRuntimeProvider({ children }: { children: React.ReactNode }) {
  const runtime = useChatRuntime({
    transport: new AssistantChatTransport({
      api: "/api/chat/claude-agent",
    }),
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}
```

### UI Components

assistant-ui provides primitive components for building chat UIs:

- `ThreadPrimitive.Root` - Chat container
- `ThreadPrimitive.Messages` - Message list
- `MessagePrimitive.Content` - Message content renderer
- `ComposerPrimitive.Root` - Input composer
- `ActionBarPrimitive.Root` - Action buttons

## Implementation: Message Mapper

The critical piece is mapping Claude Agent SDK messages to Vercel AI SDK chunks.

### Mapping Logic

```typescript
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
      } else if (event.type === "content_block_stop") {
        if (ctx.currentTextId) {
          chunks.push({ type: "text-end", id: ctx.currentTextId });
          ctx.onTextEnd();
        }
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
```

## Complete API Route Example

```typescript
// apps/web/src/app/api/chat/claude-agent/route.ts
import {
  query,
  type Options,
  type SDKMessage,
  type SDKAssistantMessage,
  type SDKUserMessage,
  type SDKPartialAssistantMessage,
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

export async function POST(req: Request) {
  const { messages, system }: { messages: UIMessage[]; system?: string } =
    await req.json();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const prompt = formatMessagesToPrompt(messages);
      const messageId = `msg_${Date.now()}`;

      let currentTextId: string | null = null;
      const toolCallIds = new Map<string, string>();

      const ctx: MapContext = {
        currentTextId,
        toolCallIds,
        onTextStart: (id) => { currentTextId = id; ctx.currentTextId = id; },
        onTextEnd: () => { currentTextId = null; ctx.currentTextId = null; },
      };

      const options: Options = {
        model: "claude-sonnet-4-20250514",
        maxTurns: 10,
        allowedTools: ["Read", "Write", "Edit", "Bash", "Grep", "Glob"],
        includePartialMessages: true,
        systemPrompt: system,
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
  // Implementation from above
}
```

## File Structure

```
apps/web/src/
├── app/
│   └── api/
│       └── chat/
│           └── claude-agent/
│               └── route.ts          # API route with mapper
├── components/
│   └── assistant-ui/
│       ├── thread.tsx                # Chat UI components
│       └── tooltip-icon-button.tsx
└── providers/
    └── runtime-provider.tsx          # assistant-ui runtime setup
```

## Dependencies

```json
{
  "dependencies": {
    "@anthropic-ai/claude-agent-sdk": "^0.1.x",
    "@assistant-ui/react": "^0.11.x",
    "@assistant-ui/react-ai-sdk": "^0.11.x",
    "ai": "^6.0.x"
  }
}
```

## References

- [Claude Agent SDK TypeScript Reference](https://platform.claude.com/docs/en/agent-sdk/typescript)
- [Vercel AI SDK createUIMessageStream](https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream)
- [Vercel AI SDK createUIMessageStreamResponse](https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream-response)
- [assistant-ui React AI SDK Integration](https://www.assistant-ui.com/docs/runtimes/ai-sdk/use-chat)
- [AI SDK 5 Announcement](https://vercel.com/blog/ai-sdk-5)
