"use server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface LogEntry {
  timestamp: string;
  numbers: {
    a: number;
    b: number;
    c: number;
  };
}

export async function getLogData(): Promise<LogEntry[]> {
  try {
    // The log.json file is at the root of the monorepo
    const logPath = join(process.cwd(), "../../log.json");
    const content = await readFile(logPath, "utf-8");
    return JSON.parse(content) as LogEntry[];
  } catch {
    // File doesn't exist yet or is invalid
    return [];
  }
}
