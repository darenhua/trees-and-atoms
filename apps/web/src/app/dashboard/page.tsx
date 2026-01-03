"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

// Chart types and config
interface ChartDataPoint {
  month: string;
  value: number;
  threshold: number;
}

const THRESHOLD_VALUE = 500;

const chartData: ChartDataPoint[] = [
  { month: "January", value: 186, threshold: THRESHOLD_VALUE },
  { month: "February", value: 305, threshold: THRESHOLD_VALUE },
  { month: "March", value: 237, threshold: THRESHOLD_VALUE },
  { month: "April", value: 473, threshold: THRESHOLD_VALUE },
  { month: "May", value: 609, threshold: THRESHOLD_VALUE },
  { month: "June", value: 514, threshold: THRESHOLD_VALUE },
];

const chartConfig = {
  value: {
    label: "Value",
    color: "var(--chart-1)",
  },
  threshold: {
    label: "Threshold",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

// Project idea types
interface ProjectIdea {
  id: string;
  title: string;
  description: string;
  exactDescription: string;
  tags: string[];
  completedAt: Date | null;
  startedAt: Date | null;
  createdAt: Date;
}

function truncateText(text: string, maxLength = 50): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}

// Chart components
function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{value}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full bg-primary transition-all duration-300"
          )}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
    </div>
  );
}

function UsageCardSkeleton() {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Claude Code Monitor</CardTitle>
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

function ThresholdChart() {
  return (
    <div className="w-full">
      <ChartContainer config={chartConfig}>
        <AreaChart
          accessibilityLayer
          data={chartData}
          margin={{
            left: 12,
            right: 12,
            top: 12,
            bottom: 12,
          }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="month"
            tickFormatter={(value) => value.slice(0, 3)}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis axisLine={false} tickLine={false} tickMargin={8} />
          <ChartTooltip content={<ChartTooltipContent />} cursor={false} />
          <defs>
            <linearGradient id="fillValue" x1="0" x2="0" y1="0" y2="1">
              <stop
                offset="5%"
                stopColor="var(--color-value)"
                stopOpacity={0.8}
              />
              <stop
                offset="95%"
                stopColor="var(--color-value)"
                stopOpacity={0.1}
              />
            </linearGradient>
          </defs>
          <ReferenceLine
            label={{
              value: "Threshold",
              position: "insideTopRight",
              fill: "var(--color-threshold)",
              fontSize: 12,
            }}
            stroke="var(--color-threshold)"
            strokeDasharray="5 5"
            strokeWidth={2}
            y={THRESHOLD_VALUE}
          />
          <Area
            animationDuration={0}
            dataKey="value"
            fill="url(#fillValue)"
            fillOpacity={0.4}
            isAnimationActive={false}
            stroke="var(--color-value)"
            strokeWidth={2}
            type="natural"
          />
        </AreaChart>
      </ChartContainer>
      <div className="mt-4 flex w-full items-start gap-2 text-sm">
        <div className="grid gap-2">
          <div className="flex items-center gap-2 font-medium leading-none">
            Values crossing threshold in recent months
          </div>
          <div className="flex items-center gap-2 text-muted-foreground leading-none">
            January - June 2024
          </div>
        </div>
      </div>
    </div>
  );
}

const columnHelper = createColumnHelper<ProjectIdea>();

// Claude Code Monitor Card Component
function ClaudeCodeMonitorCard() {
  const [isChartOpen, setIsChartOpen] = useState(false);

  const {
    data: stats,
    isLoading,
    error,
    refetch,
  } = useQuery({
    ...orpc.stats.getClaudeUsage.queryOptions(),
    refetchInterval: 5000,
  });

  if (isLoading) {
    return <UsageCardSkeleton />;
  }

  if (error) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Claude Code Monitor</CardTitle>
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
            type="button"
          >
            Try again
          </button>
        </CardContent>
      </Card>
    );
  }

  if (!stats) return null;

  return (
    <>
      <Card
        className="h-full cursor-pointer transition-colors hover:bg-accent/50"
        onClick={() => setIsChartOpen(true)}
      >
        <CardHeader>
          <CardTitle>Claude Code Monitor</CardTitle>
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
      <Dialog onOpenChange={setIsChartOpen} open={isChartOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Value vs Threshold</DialogTitle>
            <DialogDescription>
              Tracking values against a threshold of {THRESHOLD_VALUE}
            </DialogDescription>
          </DialogHeader>
          {isChartOpen && <ThresholdChart />}
        </DialogContent>
      </Dialog>
    </>
  );
}

// Mini In-Progress Table Component
function MiniInProgressTable() {
  const [selectedIdea, setSelectedIdea] = useState<ProjectIdea | null>(null);

  const { data: ideas = [], isLoading } = useQuery({
    ...orpc.projectIdeas.listInProgress.queryOptions(),
  });

  const tstColumnDefs = useMemo(
    () => [
      columnHelper.accessor("title", {
        header: "Title",
        cell: (info) => <span className="font-medium">{info.getValue()}</span>,
      }),
      columnHelper.accessor("exactDescription", {
        header: "Description",
        cell: (info) => (
          <span className="text-muted-foreground">
            {truncateText(info.getValue(), 50)}
          </span>
        ),
      }),
      columnHelper.accessor("tags", {
        header: "Tags",
        cell: (info) => {
          const tags = info.getValue();
          return (
            <div className="flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs"
                  key={tag}
                >
                  {tag}
                </span>
              ))}
            </div>
          );
        },
      }),
      columnHelper.accessor("startedAt", {
        header: "Started",
        cell: (info) => {
          const value = info.getValue();
          return (
            <span className="text-muted-foreground">
              {value ? new Date(value).toLocaleDateString() : "-"}
            </span>
          );
        },
      }),
    ],
    []
  );

  const table = useReactTable({
    data: ideas,
    columns: tstColumnDefs,
    getCoreRowModel: getCoreRowModel(),
  });

  if (isLoading) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle>In Progress Projects</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Loading...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="flex h-full flex-col">
        <CardHeader>
          <CardTitle>In Progress Projects</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <div className="flex-1 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      key={row.id}
                      onClick={() => setSelectedIdea(row.original)}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      className="h-24 text-center"
                      colSpan={tstColumnDefs.length}
                    >
                      No in-progress projects found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        onOpenChange={(open) => !open && setSelectedIdea(null)}
        open={!!selectedIdea}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedIdea?.title}</DialogTitle>
            <DialogDescription>
              Started on{" "}
              {selectedIdea?.startedAt &&
                new Date(selectedIdea.startedAt).toLocaleDateString()}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <h4 className="mb-1 font-medium text-sm">Description</h4>
              <p className="text-muted-foreground text-sm">
                {selectedIdea?.description}
              </p>
            </div>
            <div>
              <h4 className="mb-1 font-medium text-sm">Exact Description</h4>
              <p className="text-muted-foreground text-sm">
                {selectedIdea?.exactDescription}
              </p>
            </div>
            {selectedIdea?.tags && selectedIdea.tags.length > 0 && (
              <div>
                <h4 className="mb-1 font-medium text-sm">Tags</h4>
                <div className="flex flex-wrap gap-1">
                  {selectedIdea.tags.map((tag) => (
                    <span
                      className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs"
                      key={tag}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function DashboardPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="font-bold text-2xl">Dashboard</h1>
        <p className="text-muted-foreground">
          Overview of your Claude Code usage and projects
        </p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <ClaudeCodeMonitorCard />
        <MiniInProgressTable />
      </div>
    </div>
  );
}
