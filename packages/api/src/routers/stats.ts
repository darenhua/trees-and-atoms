import { ORPCError } from "@orpc/client";
import { execSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { homedir, platform } from "os";
import { join } from "path";
import { z } from "zod";
import { publicProcedure } from "../index";

// Response schemas
const usageStatsSchema = z.object({
  session: z.number().min(0).max(100),
  weekly: z.number().min(0).max(100),
});

const claudeUsageResponseSchema = z.object({
  usage_stats: usageStatsSchema,
  raw_response: z.record(z.string(), z.unknown()).optional(),
});

type ClaudeUsageResponse = z.infer<typeof claudeUsageResponseSchema>;

function createError(message: string): never {
  throw new ORPCError("INTERNAL_SERVER_ERROR", { message });
}

function getClaudeToken(): string {
  const system = platform();

  if (system === "darwin") {
    return getTokenMacOS();
  }
  if (system === "linux") {
    return getTokenLinux();
  }
  createError(
    `Unsupported platform: ${system}. Only macOS and Linux are supported.`
  );
}

function getTokenMacOS(): string {
  try {
    const result = execSync(
      'security find-generic-password -s "Claude Code-credentials" -w',
      { encoding: "utf-8" }
    ).trim();

    const credentials = JSON.parse(result);
    return credentials.claudeAiOauth.accessToken;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("could not be found")
    ) {
      createError(
        "Claude Code credentials not found in Keychain. Please run `claude` and complete the login flow first."
      );
    }
    if (error instanceof SyntaxError) {
      createError("Failed to parse Claude Code credentials from Keychain.");
    }
    createError(
      `Failed to retrieve token: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

function getTokenLinux(): string {
  const credentialsPaths = [
    join(homedir(), ".claude", ".credentials.json"),
    join(homedir(), ".claude", "credentials.json"),
  ];

  let credentialsFile: string | null = null;
  for (const path of credentialsPaths) {
    if (existsSync(path)) {
      credentialsFile = path;
      break;
    }
  }

  if (!credentialsFile) {
    createError(
      `Claude Code credentials not found. Please run \`claude\` and complete the login flow first. Expected file at: ${credentialsPaths[0]}`
    );
  }

  try {
    const content = readFileSync(credentialsFile, "utf-8");
    const credentials = JSON.parse(content);
    return credentials.claudeAiOauth.accessToken;
  } catch (error) {
    if (error instanceof SyntaxError) {
      createError("Failed to parse Claude Code credentials file.");
    }
    createError(
      `Failed to read credentials: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

async function fetchUsageLimits(
  token: string
): Promise<Record<string, unknown>> {
  const response = await fetch("https://api.anthropic.com/api/oauth/usage", {
    method: "GET",
    headers: {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/json",
      "User-Agent": "claude-code/2.0.31",
      Authorization: `Bearer ${token}`,
      "anthropic-beta": "oauth-2025-04-20",
      "Accept-Encoding": "gzip, compress, deflate, br",
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    createError(`API request failed (${response.status}): ${errorText}`);
  }

  return response.json() as Promise<Record<string, unknown>>;
}

export const statsRouter = {
  getClaudeUsage: publicProcedure
    .output(claudeUsageResponseSchema)
    .handler(async (): Promise<ClaudeUsageResponse> => {
      const token = getClaudeToken();
      const usageData = await fetchUsageLimits(token);

      let sessionUsage = 0;
      let weeklyUsage = 0;

      const fiveHour = usageData.five_hour as
        | { utilization?: number }
        | undefined;
      const sevenDay = usageData.seven_day as
        | { utilization?: number }
        | undefined;

      if (fiveHour?.utilization !== undefined) {
        sessionUsage = Math.round(fiveHour.utilization);
      }

      if (sevenDay?.utilization !== undefined) {
        weeklyUsage = Math.round(sevenDay.utilization);
      }

      return {
        usage_stats: {
          session: sessionUsage,
          weekly: weeklyUsage,
        },
        raw_response: usageData,
      };
    }),
};
