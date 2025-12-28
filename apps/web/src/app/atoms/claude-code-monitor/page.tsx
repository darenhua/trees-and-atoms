"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const getColorClass = (val: number) => {
    if (val >= 90) return "bg-red-500";
    if (val >= 70) return "bg-yellow-500";
    return "bg-purple-600";
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{value}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            getColorClass(value)
          )}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
    </div>
  );
}

function UsageCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Usage Stats</CardTitle>
        <CardDescription>Claude Code API usage limits</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-8" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
        <div className="space-y-2">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-8" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function ClaudeCodeMonitorPage() {
  const {
    data: stats,
    isLoading,
    error,
    refetch,
  } = useQuery({
    ...orpc.stats.getClaudeUsage.queryOptions(),
    refetchInterval: 5000,
  });

  return (
    <div className="container mx-auto max-w-xl px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Claude Code Monitor</h1>
        <p className="text-muted-foreground text-sm">
          Real-time Claude Code usage statistics
        </p>
      </div>

      {isLoading ? (
        <UsageCardSkeleton />
      ) : error ? (
        <Card>
          <CardHeader>
            <CardTitle>Usage Stats</CardTitle>
            <CardDescription>Claude Code API usage limits</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-destructive text-sm">
              Failed to load usage stats
            </div>
            <p className="mt-1 text-muted-foreground text-xs">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
            <button
              className="mt-3 text-primary text-xs hover:underline"
              onClick={() => refetch()}
            >
              Try again
            </button>
          </CardContent>
        </Card>
      ) : stats ? (
        <Card>
          <CardHeader>
            <CardTitle>Usage Stats</CardTitle>
            <CardDescription>Claude Code API usage limits</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ProgressBar
              label="Session (5-hour)"
              value={stats.usage_stats.session}
            />
            <ProgressBar
              label="Weekly (7-day)"
              value={stats.usage_stats.weekly}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
