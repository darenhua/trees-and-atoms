"use server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface UsageLogEntry {
  timestamp: string;
  session: number;
  weekly: number;
}

export async function getUsageLogData(): Promise<UsageLogEntry[]> {
  try {
    // The log file is at the root of the web app (apps/web/)
    const logPath = join(process.cwd(), "claude-usage-log.json");
    const content = await readFile(logPath, "utf-8");
    return JSON.parse(content) as UsageLogEntry[];
  } catch {
    // File doesn't exist yet or is invalid
    return [];
  }
}
