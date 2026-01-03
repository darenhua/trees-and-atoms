"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { orpc, queryClient } from "@/utils/orpc";

export default function ProjectIdeasPage() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [exactDescription, setExactDescription] = useState("");
  const [tags, setTags] = useState("");

  const { data: ideas, isLoading } = useQuery({
    ...orpc.projectIdeas.list.queryOptions(),
  });

  const createMutation = useMutation({
    ...orpc.projectIdeas.create.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projectIdeas", "list"] });
      setTitle("");
      setDescription("");
      setExactDescription("");
      setTags("");
    },
  });

  const deleteMutation = useMutation({
    ...orpc.projectIdeas.delete.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projectIdeas", "list"] });
    },
  });

  const updateMutation = useMutation({
    ...orpc.projectIdeas.update.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projectIdeas", "list"] });
    },
  });

  const handleCreate = () => {
    if (!(title && description && exactDescription)) return;
    createMutation.mutate({
      title,
      description,
      exactDescription,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
  };

  const handleMarkStarted = (id: string) => {
    updateMutation.mutate({ id, startedAt: new Date() });
  };

  const handleMarkCompleted = (id: string) => {
    updateMutation.mutate({ id, completedAt: new Date() });
  };

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Project Ideas</h1>
        <p className="text-muted-foreground text-sm">
          Track and manage your project ideas
        </p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Add New Idea</CardTitle>
          <CardDescription>Create a new project idea entry</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            value={title}
          />
          <Textarea
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            value={description}
          />
          <Textarea
            onChange={(e) => setExactDescription(e.target.value)}
            placeholder="Exact Description"
            value={exactDescription}
          />
          <Input
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma-separated)"
            value={tags}
          />
          <Button
            disabled={
              createMutation.isPending ||
              !title ||
              !description ||
              !exactDescription
            }
            onClick={handleCreate}
          >
            {createMutation.isPending ? "Creating..." : "Create Idea"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All Ideas</CardTitle>
          <CardDescription>
            {isLoading ? "Loading..." : `${ideas?.length ?? 0} ideas`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground">Loading ideas...</p>
          ) : ideas?.length === 0 ? (
            <p className="text-muted-foreground">
              No ideas yet. Create one above!
            </p>
          ) : (
            <div className="space-y-4">
              {ideas?.map((idea) => (
                <Card key={idea.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{idea.title}</CardTitle>
                        <CardDescription>
                          Created:{" "}
                          {new Date(idea.createdAt).toLocaleDateString()}
                          {idea.startedAt &&
                            ` | Started: ${new Date(idea.startedAt).toLocaleDateString()}`}
                          {idea.completedAt &&
                            ` | Completed: ${new Date(idea.completedAt).toLocaleDateString()}`}
                        </CardDescription>
                      </div>
                      <div className="flex gap-2">
                        {!idea.startedAt && (
                          <Button
                            disabled={updateMutation.isPending}
                            onClick={() => handleMarkStarted(idea.id)}
                            size="sm"
                            variant="outline"
                          >
                            Start
                          </Button>
                        )}
                        {!idea.completedAt && idea.startedAt && (
                          <Button
                            disabled={updateMutation.isPending}
                            onClick={() => handleMarkCompleted(idea.id)}
                            size="sm"
                            variant="outline"
                          >
                            Complete
                          </Button>
                        )}
                        <Button
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate({ id: idea.id })}
                          size="sm"
                          variant="destructive"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="mb-2 text-sm">{idea.description}</p>
                    <p className="mb-2 text-muted-foreground text-xs">
                      {idea.exactDescription}
                    </p>
                    {idea.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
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
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
