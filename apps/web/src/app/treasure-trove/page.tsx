"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  CalendarIcon,
  CircleDotIcon,
  EyeIcon,
  ScanIcon,
  TagIcon,
  TextIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DataTableFilter,
  useDataTableFilters,
} from "@/components/data-table-filter";
import { createColumnConfigHelper } from "@/components/data-table-filter/core/filters";
import {
  createTSTColumns,
  createTSTFilters,
} from "@/components/data-table-filter/integrations/tanstack-table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { orpc } from "@/utils/orpc";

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

type ProjectStatus = "in-progress" | "not-started" | "completed";

function getStatus(idea: ProjectIdea): ProjectStatus {
  if (idea.completedAt) return "completed";
  if (idea.startedAt) return "in-progress";
  return "not-started";
}

function truncateText(text: string, maxLength = 50): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}

const dtf = createColumnConfigHelper<ProjectIdea>();

const columnsConfig = [
  dtf
    .text()
    .id("title")
    .accessor((row) => row.title)
    .displayName("Title")
    .icon(TextIcon)
    .build(),
  dtf
    .option()
    .id("status")
    .accessor((row) => getStatus(row))
    .displayName("Status")
    .icon(CircleDotIcon)
    .options([
      { label: "In Progress", value: "in-progress" },
      { label: "Not Started", value: "not-started" },
      { label: "Completed", value: "completed" },
    ])
    .build(),
  dtf
    .multiOption()
    .id("tags")
    .accessor((row) => row.tags)
    .displayName("Tags")
    .icon(TagIcon)
    .options([])
    .build(),
  dtf
    .date()
    .id("createdAt")
    .accessor((row) => row.createdAt)
    .displayName("Created At")
    .icon(CalendarIcon)
    .build(),
] as const;

const columnHelper = createColumnHelper<ProjectIdea>();

function StatusBadge({ status }: { status: ProjectStatus }) {
  const config: Record<
    ProjectStatus,
    { bg: string; text: string; icon: string; label: string }
  > = {
    "in-progress": {
      bg: "bg-yellow-100",
      text: "text-yellow-700",
      icon: "\u25CF",
      label: "In Progress",
    },
    "not-started": {
      bg: "bg-gray-100",
      text: "text-gray-600",
      icon: "\u25CB",
      label: "Not Started",
    },
    completed: {
      bg: "bg-green-100",
      text: "text-green-700",
      icon: "\u2713",
      label: "Completed",
    },
  };

  const { bg, text, icon, label } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-medium text-xs ${bg} ${text}`}
    >
      <span>{icon}</span>
      {label}
    </span>
  );
}

export default function TreasureTrovePage() {
  const [selectedIdea, setSelectedIdea] = useState<ProjectIdea | null>(null);

  const { data: ideas = [], isLoading } = useQuery({
    ...orpc.projectIdeas.list.queryOptions(),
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
      columnHelper.display({
        id: "status",
        header: "Status",
        cell: (info) => <StatusBadge status={getStatus(info.row.original)} />,
      }),
      columnHelper.accessor("createdAt", {
        header: "Created",
        cell: (info) => (
          <span className="text-muted-foreground">
            {new Date(info.getValue()).toLocaleDateString()}
          </span>
        ),
      }),
    ],
    []
  );

  const { columns, filters, actions, strategy } = useDataTableFilters({
    strategy: "client",
    data: ideas,
    columnsConfig,
  });

  const tstColumns = useMemo(
    () => createTSTColumns({ columns: tstColumnDefs, configs: columns }),
    [columns, tstColumnDefs]
  );
  const tstFilters = useMemo(() => createTSTFilters(filters), [filters]);

  const table = useReactTable({
    data: ideas,
    columns: tstColumns,
    state: { columnFilters: tstFilters },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  if (isLoading) {
    return (
      <div className="px-6 py-8">
        <p className="text-muted-foreground">Loading project ideas...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-6 py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-bold text-2xl">Treasure Trove</h1>
          <p className="text-muted-foreground">
            Browse and filter your project ideas
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/treasure-trove/review">
              <EyeIcon className="mr-2 h-4 w-4" />
              Review
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/treasure-trove/scan">
              <ScanIcon className="mr-2 h-4 w-4" />
              Scan
            </Link>
          </Button>
        </div>
      </div>

      <DataTableFilter
        actions={actions}
        columns={columns}
        filters={filters}
        strategy={strategy}
      />

      <div className="rounded-md border">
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
                  No project ideas found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="text-muted-foreground text-sm">
        Showing {table.getRowModel().rows.length} of {ideas.length} ideas
      </div>

      <Dialog
        onOpenChange={(open) => !open && setSelectedIdea(null)}
        open={!!selectedIdea}
      >
        <DialogContent className="max-h-[50vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedIdea?.title}</DialogTitle>
            <DialogDescription>
              Created on{" "}
              {selectedIdea?.createdAt &&
                new Date(selectedIdea.createdAt).toLocaleDateString()}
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
            <div>
              <h4 className="mb-1 font-medium text-sm">Status</h4>
              {selectedIdea && <StatusBadge status={getStatus(selectedIdea)} />}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
