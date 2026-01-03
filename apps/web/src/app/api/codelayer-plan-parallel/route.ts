import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

const WORKSPACES_DIR = join(process.cwd(), ".claude-workspaces");

async function createEmptyWorkspace(): Promise<string> {
  const workspaceId = `plan-session-${Date.now()}`;
  const workspacePath = join(WORKSPACES_DIR, workspaceId);
  await mkdir(workspacePath, { recursive: true });
  return workspacePath;
}

async function loadCreatePlanPrompt(): Promise<string> {
  // Use process.cwd() which points to the app root (apps/web) in Next.js
  // This works regardless of where the compiled code lives
  const promptPath = join(
    process.cwd(),
    "src/app/atoms/(components)/(search-tree)/codelayer-plan/create-plan-prompt.txt"
  );
  return readFile(promptPath, "utf-8");
}

function buildFullPrompt(
  templatePrompt: string,
  userRequest: string,
  planIndex: number
): string {
  return `${templatePrompt}

---

## User Request

${userRequest}

---

You are planning agent #${planIndex + 1}. Generate a UNIQUE implementation plan that takes a different approach than other agents might.
Be creative in your architectural decisions, technology choices, and implementation sequence while still achieving the same goal.
Focus on a distinct perspective - for example: performance-first, simplicity-first, scalability-first, security-first, or maintainability-first approach.

Please create a detailed implementation plan following the template above for this request.`;
}

interface PlanGenerationResult {
  planId: string;
  content: string;
  success: boolean;
  error?: string;
  logs: string[];
}

type LogCallback = (planId: string, message: string) => void;

async function generateSinglePlan(
  templatePrompt: string,
  userRequest: string,
  planIndex: number,
  workspacePath: string,
  onLog: LogCallback
): Promise<PlanGenerationResult> {
  const planId = `plan-${planIndex + 1}`;
  const fullPrompt = buildFullPrompt(templatePrompt, userRequest, planIndex);
  const logs: string[] = [];

  const log = (msg: string) => {
    const timestamp = new Date().toISOString().slice(11, 23);
    const logMsg = `[${timestamp}] ${msg}`;
    logs.push(logMsg);
    console.log(`[${planId}] ${msg}`);
    onLog(planId, logMsg);
  };

  log("Starting generation...");
  const startTime = Date.now();

  try {
    let content = "";
    const result = query({
      prompt: fullPrompt,
      options: {
        workingDirectory: workspacePath,
      },
    });

    for await (const message of result) {
      const msgType =
        message.type === "result"
          ? `${message.type} (${message.subtype})`
          : message.type;
      log(`Message: ${msgType}`);

      if (message.type === "assistant" && message.message?.content) {
        for (const block of message.message.content) {
          if (block.type === "text") {
            content += block.text;
            const preview = block.text.slice(0, 50).replace(/\n/g, " ");
            const truncated = block.text.length > 50 ? "..." : "";
            log(
              `+${block.text.length} chars (${content.length} total) "${preview}${truncated}"`
            );
          }
        }
      } else if (message.type === "result" && message.subtype !== "success") {
        log(`Failed after ${Date.now() - startTime}ms`);
        return {
          planId,
          content: "",
          success: false,
          error: `Agent error: ${message.subtype}`,
          logs,
        };
      }
    }

    log(`Completed in ${Date.now() - startTime}ms (${content.length} chars)`);

    return { planId, content, success: true, logs };
  } catch (error) {
    log(`Error: ${error instanceof Error ? error.message : "Unknown error"}`);
    return {
      planId,
      content: "",
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
      logs,
    };
  }
}

export async function POST(request: Request) {
  try {
    const { userRequest, planCount = 5 } = await request.json();

    if (!userRequest || typeof userRequest !== "string") {
      return new Response(
        JSON.stringify({ error: "userRequest is required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const numPlans = Math.min(Math.max(Number(planCount) || 5, 2), 10);
    const templatePrompt = await loadCreatePlanPrompt();
    const workspacePath = await createEmptyWorkspace();

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "start", planCount: numPlans })}\n\n`
          )
        );

        // Log callback that streams to client
        const onLog: LogCallback = (planId, message) => {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "log", planId, message })}\n\n`
            )
          );
        };

        // Generate all plans in parallel
        const planPromises = Array.from({ length: numPlans }, (_, i) =>
          generateSinglePlan(
            templatePrompt,
            userRequest,
            i,
            workspacePath,
            onLog
          ).then((result) => {
            // Stream each plan result as it completes
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "plan", ...result })}\n\n`
              )
            );
            return result;
          })
        );

        const results = await Promise.all(planPromises);
        const successfulPlans = results.filter((r) => r.success);

        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "done",
              success: true,
              totalPlans: numPlans,
              successfulPlans: successfulPlans.length,
            })}\n\n`
          )
        );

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
