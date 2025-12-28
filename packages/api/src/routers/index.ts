import type { RouterClient } from "@orpc/server";

import { publicProcedure } from "../index";
import { statsRouter } from "./stats";
import { streamingRouter } from "./streaming";

export const appRouter = {
  healthCheck: publicProcedure.handler(() => {
    return "OK";
  }),
  stats: statsRouter,
  streaming: streamingRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
