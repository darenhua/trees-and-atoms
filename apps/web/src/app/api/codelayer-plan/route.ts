import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

async function loadCreatePlanPrompt(): Promise<string> {
  // Use process.cwd() which points to the app root (apps/web) in Next.js
  // This works regardless of where the compiled code lives
  const promptPath = join(
    process.cwd(),
    "src/app/atoms/(components)/(search-tree)/codelayer-plan/create-plan-prompt.txt"
  );
  return readFile(promptPath, "utf-8");
}

function buildFullPrompt(templatePrompt: string, userRequest: string): string {
  return `${templatePrompt}

---

## User Request

${userRequest}

---

Please create a detailed implementation plan following the template above for this request.`;
}

export async function POST(request: Request) {
  try {
    const { userRequest } = await request.json();

    if (!userRequest || typeof userRequest !== "string") {
      return new Response(
        JSON.stringify({ error: "userRequest is required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const templatePrompt = await loadCreatePlanPrompt();
    const fullPrompt = buildFullPrompt(templatePrompt, userRequest);

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        // Send the full prompt first as metadata
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "prompt", content: fullPrompt })}\n\n`
          )
        );

        try {
          const result = query({
            prompt: fullPrompt,
            options: {},
          });

          for await (const message of result) {
            if (message.type === "assistant" && message.message?.content) {
              for (const block of message.message.content) {
                if (block.type === "text") {
                  controller.enqueue(
                    encoder.encode(
                      `data: ${JSON.stringify({ type: "text", content: block.text })}\n\n`
                    )
                  );
                }
              }
            } else if (message.type === "result") {
              if (message.subtype === "success") {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "done", success: true })}\n\n`
                  )
                );
              } else {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "error", error: `Agent error: ${message.subtype}` })}\n\n`
                  )
                );
              }
            }
          }
        } catch (error) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", error: error instanceof Error ? error.message : "Unknown error" })}\n\n`
            )
          );
        }

        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
