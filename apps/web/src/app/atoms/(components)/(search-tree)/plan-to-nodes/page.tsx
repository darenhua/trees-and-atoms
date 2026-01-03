"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { extractPlanPhases, readPlanFile } from "./actions";
import type { Phase } from "./types";

export default function PlanToNodesPage() {
  const [planContent, setPlanContent] = useState<string>("");
  const [phases, setPhases] = useState<Phase[]>([]);
  const [selectedPhase, setSelectedPhase] = useState<Phase | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadPlanFile() {
      const result = await readPlanFile();
      if (result.success) {
        setPlanContent(result.content);
      } else {
        setError(result.error);
      }
      setIsLoadingFile(false);
    }
    loadPlanFile();
  }, []);

  async function handleExtract() {
    if (!planContent) return;

    setIsLoading(true);
    setError(null);

    const result = await extractPlanPhases(planContent);
    console.log(result);

    if (result.success) {
      setPhases(result.data.phases);
    } else {
      setError(result.error);
    }

    setIsLoading(false);
  }

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold text-2xl">Plan to Nodes</h1>
        <Button
          disabled={isLoading || isLoadingFile || !planContent}
          onClick={handleExtract}
        >
          {isLoading ? "Extracting..." : "Extract Phases"}
        </Button>
      </div>

      {error && (
        <div className="mx-4 mt-4 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-600">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Left side: Plan text */}
        <div className="flex w-1/2 flex-col border-r">
          <div className="border-b bg-muted/50 px-4 py-2">
            <h2 className="font-semibold text-muted-foreground text-sm">
              plan.txt
            </h2>
          </div>
          <div className="flex-1 overflow-auto p-4">
            {isLoadingFile ? (
              <p className="text-muted-foreground">Loading plan file...</p>
            ) : (
              <pre className="whitespace-pre-wrap font-mono text-sm">
                {planContent}
              </pre>
            )}
          </div>
        </div>

        {/* Right side: Extracted nodes */}
        <div className="flex w-1/2 flex-col">
          <div className="border-b bg-muted/50 px-4 py-2">
            <h2 className="font-semibold text-muted-foreground text-sm">
              Extracted Phases {phases.length > 0 && `(${phases.length})`}
            </h2>
          </div>
          <div className="flex-1 overflow-auto p-4">
            {phases.length === 0 ? (
              <p className="text-muted-foreground">
                Click "Extract Phases" to analyze the plan
              </p>
            ) : (
              <div className="grid gap-3">
                {phases.map((phase, index) => (
                  <Card
                    className="cursor-pointer transition-colors hover:bg-accent/50"
                    key={index}
                    onClick={() => setSelectedPhase(phase)}
                  >
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">
                        <span className="mr-2 text-muted-foreground">
                          {index + 1}.
                        </span>
                        {phase.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="line-clamp-2 text-muted-foreground text-sm">
                        {phase.description}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet
        onOpenChange={(open) => !open && setSelectedPhase(null)}
        open={!!selectedPhase}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{selectedPhase?.title}</SheetTitle>
            <SheetDescription>Phase Details</SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            <p className="whitespace-pre-wrap text-sm">
              {selectedPhase?.description}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
