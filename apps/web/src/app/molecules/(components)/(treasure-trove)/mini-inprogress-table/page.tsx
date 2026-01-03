"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { CalendarIcon, TagIcon, TextIcon } from "lucide-react";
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
    .multiOption()
    .id("tags")
    .accessor((row) => row.tags)
    .displayName("Tags")
    .icon(TagIcon)
    .options([])
    .build(),
  dtf
    .date()
    .id("startedAt")
    .accessor((row) => row.startedAt)
    .displayName("Started At")
    .icon(CalendarIcon)
    .build(),
] as const;

const columnHelper = createColumnHelper<ProjectIdea>();

export default function MiniInProgressTablePage() {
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
      <div className="container mx-auto py-8">
        <p className="text-muted-foreground">Loading in-progress ideas...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-4 py-8">
      <div>
        <h1 className="font-bold text-2xl">In Progress Projects</h1>
        <p className="text-muted-foreground">
          Projects that have been started but not yet completed
        </p>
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
                  No in-progress projects found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="text-muted-foreground text-sm">
        Showing {table.getRowModel().rows.length} of {ideas.length} in-progress
        projects
      </div>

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
    </div>
  );
}
