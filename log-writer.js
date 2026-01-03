import { readFile, writeFile } from "node:fs/promises";

const LOG_FILE = "log.json";
const INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

function generateRandomObject() {
  return {
    timestamp: new Date().toISOString(),
    numbers: {
      a: Math.floor(Math.random() * 1000),
      b: Math.floor(Math.random() * 1000),
      c: Math.floor(Math.random() * 1000),
    },
  };
}

async function writeLog() {
  try {
    let logs = [];

    try {
      const existing = await readFile(LOG_FILE, "utf-8");
      logs = JSON.parse(existing);
    } catch {
      // File doesn't exist or is invalid, start fresh
    }

    const newEntry = generateRandomObject();
    logs.push(newEntry);

    await writeFile(LOG_FILE, JSON.stringify(logs, null, 2));
    console.log(`[${newEntry.timestamp}] Wrote entry:`, newEntry.numbers);
  } catch (error) {
    console.error("Error writing log:", error);
  }
}

console.log("Log writer started. Writing every 15 minutes...");
console.log("Press Ctrl+C to stop.\n");

// Write immediately on start
await writeLog();

// Then write every 15 minutes
setInterval(writeLog, INTERVAL_MS);
