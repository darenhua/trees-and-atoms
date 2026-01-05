"use client";

import { Thread } from "@/components/assistant-ui/thread";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ClaudeRuntimeProvider } from "./claude-runtime-provider";

export default function GoodCopilotPage() {
  return (
    <TooltipProvider>
      <ClaudeRuntimeProvider>
        <div className="h-screen">
          <Thread />
        </div>
      </ClaudeRuntimeProvider>
    </TooltipProvider>
  );
}
