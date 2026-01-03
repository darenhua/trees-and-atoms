"use server";

import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

export type FileNode = {
  path: string;
  name: string;
  type: "file" | "directory";
  preview?: string;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function* traverseFileSystem(dirPath: string): AsyncGenerator<FileNode> {
  const entries = await readdir(dirPath);
  const sortedEntries = entries.sort();

  for (const entry of sortedEntries) {
    const fullPath = join(dirPath, entry);
    const stats = await stat(fullPath);

    if (stats.isDirectory()) {
      yield* traverseFileSystem(fullPath);
    } else if (entry.endsWith(".md")) {
      await delay(1000);

      const content = await readFile(fullPath, "utf-8");
      const preview = content.slice(0, 100);

      yield {
        path: fullPath,
        name: entry,
        type: "file",
        preview,
      };
    }
  }
}

export async function processFileSystem(
  dirPath: string
): Promise<ReadableStream<string>> {
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      try {
        for await (const node of traverseFileSystem(dirPath)) {
          controller.enqueue(encoder.encode(JSON.stringify(node) + "\n"));
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
