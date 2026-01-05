"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Cloud, CloudOff, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { getFirstProjectIdea, updateProjectDescription } from "./actions";

type SaveStatus = "idle" | "saving" | "saved" | "error";

export default function NotepadPage() {
  const queryClient = useQueryClient();
  const [content, setContent] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const { data: projectIdea, isLoading } = useQuery({
    queryKey: ["firstProjectIdea"],
    queryFn: () => getFirstProjectIdea(),
  });

  const projectId = projectIdea?.id;

  const mutation = useMutation({
    mutationFn: (description: string) => {
      if (!projectId) throw new Error("No project found");
      return updateProjectDescription(projectId, description);
    },
    onMutate: () => {
      setSaveStatus("saving");
    },
    onSuccess: (result) => {
      if (result.success) {
        setSaveStatus("saved");
        setHasUnsavedChanges(false);
        queryClient.invalidateQueries({
          queryKey: ["firstProjectIdea"],
        });

        if (savedIndicatorTimerRef.current) {
          clearTimeout(savedIndicatorTimerRef.current);
        }
        savedIndicatorTimerRef.current = setTimeout(() => {
          setSaveStatus("idle");
        }, 2000);
      } else {
        setSaveStatus("error");
      }
    },
    onError: () => {
      setSaveStatus("error");
    },
  });

  useEffect(() => {
    if (projectIdea?.description && !hasUnsavedChanges) {
      setContent(projectIdea.description);
    }
  }, [projectIdea?.description, hasUnsavedChanges]);

  const debouncedSave = useCallback(
    (value: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        mutation.mutate(value);
      }, 1000);
    },
    [mutation]
  );

  function handleContentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const newValue = e.target.value;
    setContent(newValue);
    setHasUnsavedChanges(true);
    setSaveStatus("idle");
    debouncedSave(newValue);
  }

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (savedIndicatorTimerRef.current) {
        clearTimeout(savedIndicatorTimerRef.current);
      }
    };
  }, []);

  function renderSaveIndicator() {
    switch (saveStatus) {
      case "saving":
        return (
          <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Saving...</span>
          </div>
        );
      case "saved":
        return (
          <div className="flex items-center gap-1.5 text-green-600 text-sm">
            <Check className="h-4 w-4" />
            <span>Saved</span>
          </div>
        );
      case "error":
        return (
          <div className="flex items-center gap-1.5 text-red-600 text-sm">
            <CloudOff className="h-4 w-4" />
            <span>Error saving</span>
          </div>
        );
      default:
        if (hasUnsavedChanges) {
          return (
            <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
              <Cloud className="h-4 w-4" />
              <span>Unsaved changes</span>
            </div>
          );
        }
        return (
          <div className="flex items-center gap-1.5 text-muted-foreground/50 text-sm">
            <Cloud className="h-4 w-4" />
            <span>Auto-save enabled</span>
          </div>
        );
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex h-screen items-center justify-center bg-background/50 p-4">
      <Card className="flex h-[calc(100vh-2rem)] w-full max-w-sm flex-col shadow-2xl">
        <CardHeader className="shrink-0 border-b pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {projectIdea?.title ?? "Project Notes"}
            </CardTitle>
            {renderSaveIndicator()}
          </div>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          <Textarea
            className="h-full min-h-0 flex-1 resize-none rounded-none border-0 p-4 text-base leading-relaxed focus-visible:ring-0 focus-visible:ring-offset-0"
            onChange={handleContentChange}
            placeholder="Start writing your notes..."
            value={content}
          />
        </CardContent>
      </Card>
    </div>
  );
}
