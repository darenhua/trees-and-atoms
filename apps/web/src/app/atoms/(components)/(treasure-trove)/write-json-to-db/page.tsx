"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { importProjectIdeasToDb, loadProjectIdeasFromJson } from "./actions";

interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  exactDescription: string;
  tags: string[];
  obsidianFilepath: string | null;
  obsidianTitle: string | null;
  completedAt: string | null;
  startedAt: string | null;
  createdAt: string;
}

export default function WriteJsonToDbPage() {
  const [ideas, setIdeas] = useState<ProjectIdea[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    success: boolean;
    inserted: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLoadJson = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const loadedIdeas = await loadProjectIdeasFromJson();
      setIdeas(loadedIdeas);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load JSON");
    } finally {
      setIsLoading(false);
    }
  };

  const handleImport = async () => {
    setIsImporting(true);
    setError(null);
    try {
      const result = await importProjectIdeasToDb();
      setImportResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Write JSON to Database</h1>
        <p className="text-muted-foreground text-sm">
          Load project ideas from project-ideas.json and import them to the
          database
        </p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Actions</CardTitle>
          <CardDescription>
            First load the JSON to preview, then import to database
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4">
            <Button disabled={isLoading} onClick={handleLoadJson}>
              {isLoading ? "Loading..." : "Load JSON File"}
            </Button>
            <Button
              disabled={isImporting || ideas.length === 0}
              onClick={handleImport}
              variant="default"
            >
              {isImporting ? "Importing..." : `Import ${ideas.length} Ideas`}
            </Button>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-destructive text-sm">
              {error}
            </div>
          )}

          {importResult && (
            <div className="rounded-md bg-green-100 p-3 text-green-800 text-sm dark:bg-green-900/20 dark:text-green-400">
              Successfully imported {importResult.inserted} of{" "}
              {importResult.total} ideas to the database!
            </div>
          )}
        </CardContent>
      </Card>

      {ideas.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Preview: {ideas.length} Ideas</CardTitle>
            <CardDescription>
              Ideas loaded from project-ideas.json
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-[600px] space-y-3 overflow-y-auto">
              {ideas.map((idea) => (
                <div className="rounded-md border p-3" key={idea.id}>
                  <h3 className="font-medium">{idea.title}</h3>
                  <p className="text-muted-foreground text-sm">
                    {idea.description}
                  </p>
                  {idea.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {idea.tags.map((tag) => (
                        <span
                          className="rounded-full bg-muted px-2 py-0.5 text-xs"
                          key={tag}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
