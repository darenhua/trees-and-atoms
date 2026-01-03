#!/usr/bin/env npx ts-node

/**
 * Claude Code Usage Collector Script
 *
 * This script polls Claude Code usage stats and logs them to a JSON file.
 * Run with: npx ts-node apps/web/src/app/molecules/claude-code-collect/collect.ts
 *
 * The script will poll every 15 minutes and append entries to claude-usage-log.json
 */

import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";

interface UsageLogEntry {
  timestamp: string;
  session: number;
  weekly: number;
}

const LOG_FILE_PATH = join(process.cwd(), "claude-usage-log.json");
const POLL_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

function getClaudeToken(): string {
  const system = platform();

  if (system === "darwin") {
    return getTokenMacOS();
  }
  if (system === "linux") {
    return getTokenLinux();
  }
  throw new Error(
    `Unsupported platform: ${system}. Only macOS and Linux are supported.`
  );
}

function getTokenMacOS(): string {
  const result = execSync(
    'security find-generic-password -s "Claude Code-credentials" -w',
    { encoding: "utf-8" }
  ).trim();

  const credentials = JSON.parse(result);
  return credentials.claudeAiOauth.accessToken;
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
    throw new Error(
      `Claude Code credentials not found. Expected file at: ${credentialsPaths[0]}`
    );
  }

  const content = readFileSync(credentialsFile, "utf-8");
  const credentials = JSON.parse(content);
  return credentials.claudeAiOauth.accessToken;
}

async function fetchUsageStats(): Promise<{ session: number; weekly: number }> {
  const token = getClaudeToken();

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
    throw new Error(`API request failed (${response.status}): ${errorText}`);
  }

  const usageData = (await response.json()) as Record<string, unknown>;

  let sessionUsage = 0;
  let weeklyUsage = 0;

  const fiveHour = usageData.five_hour as { utilization?: number } | undefined;
  const sevenDay = usageData.seven_day as { utilization?: number } | undefined;

  if (fiveHour?.utilization !== undefined) {
    sessionUsage = Math.round(fiveHour.utilization);
  }

  if (sevenDay?.utilization !== undefined) {
    weeklyUsage = Math.round(sevenDay.utilization);
  }

  return { session: sessionUsage, weekly: weeklyUsage };
}

function readExistingLog(): UsageLogEntry[] {
  if (!existsSync(LOG_FILE_PATH)) {
    return [];
  }
  const content = readFileSync(LOG_FILE_PATH, "utf-8");
  return JSON.parse(content) as UsageLogEntry[];
}

function writeLog(entries: UsageLogEntry[]): void {
  writeFileSync(LOG_FILE_PATH, JSON.stringify(entries, null, 2));
}

async function collectAndLog(): Promise<void> {
  const now = new Date().toISOString();
  console.log(`[${now}] Collecting Claude usage stats...`);

  const stats = await fetchUsageStats();

  const entry: UsageLogEntry = {
    timestamp: now,
    session: stats.session,
    weekly: stats.weekly,
  };

  const existingLog = readExistingLog();
  existingLog.push(entry);

  // Keep only last 7 days of data (assuming 15 min intervals = 672 entries)
  const maxEntries = 672;
  const trimmedLog =
    existingLog.length > maxEntries
      ? existingLog.slice(-maxEntries)
      : existingLog;

  writeLog(trimmedLog);

  console.log(
    `[${now}] Logged: session=${stats.session}%, weekly=${stats.weekly}%`
  );
  console.log(`Total entries: ${trimmedLog.length}`);
}

async function main(): Promise<void> {
  console.log("Claude Code Usage Collector started");
  console.log(`Log file: ${LOG_FILE_PATH}`);
  console.log(`Poll interval: ${POLL_INTERVAL_MS / 1000 / 60} minutes`);
  console.log("Press Ctrl+C to stop\n");

  // Initial collection
  await collectAndLog();

  // Set up interval for continuous collection
  setInterval(async () => {
    await collectAndLog();
  }, POLL_INTERVAL_MS);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
