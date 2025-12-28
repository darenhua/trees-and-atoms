import { eventIterator } from "@orpc/server";
import { z } from "zod";
import { publicProcedure } from "../index";

const streamEventSchema = z.object({
  id: z.number(),
  message: z.string(),
  timestamp: z.string(),
  type: z.enum(["info", "data", "progress", "complete"]),
  data: z.record(z.string(), z.unknown()).optional(),
});

export type StreamEvent = z.infer<typeof streamEventSchema>;

export const streamingRouter = {
  randomStream: publicProcedure
    .output(eventIterator(streamEventSchema))
    .handler(async function* () {
      const messages = [
        "Initializing stream...",
        "Processing data...",
        "Analyzing patterns...",
        "Computing results...",
        "Generating insights...",
        "Almost done...",
        "Stream complete!",
      ];

      for (let i = 0; i < messages.length; i++) {
        const isLast = i === messages.length - 1;
        const event: StreamEvent = {
          id: i + 1,
          message: messages[i],
          timestamp: new Date().toISOString(),
          type: isLast ? "complete" : i === 0 ? "info" : "progress",
          data: {
            progress: Math.round(((i + 1) / messages.length) * 100),
            randomValue: Math.random(),
          },
        };

        yield event;

        if (!isLast) {
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }
    }),
};
