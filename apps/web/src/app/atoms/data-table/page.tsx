"use client";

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
  ClockIcon,
  SignalIcon,
  TagIcon,
  TextIcon,
} from "lucide-react";
import { useMemo } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// 1. Define the data type
interface Task {
  id: string;
  title: string;
  status: "backlog" | "todo" | "in-progress" | "in-review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  labels: string[];
  createdAt: Date;
  estimatedHours: number;
}

// 2. Sample dummy data
const tasks: Task[] = [
  {
    id: "TASK-001",
    title: "Implement user authentication flow",
    status: "in-progress",
    priority: "high",
    labels: ["feature", "security"],
    createdAt: new Date("2024-12-15"),
    estimatedHours: 16,
  },
  {
    id: "TASK-002",
    title: "Fix mobile navigation menu bug",
    status: "todo",
    priority: "medium",
    labels: ["bug", "mobile"],
    createdAt: new Date("2024-12-18"),
    estimatedHours: 4,
  },
  {
    id: "TASK-003",
    title: "Design new dashboard layout",
    status: "in-review",
    priority: "medium",
    labels: ["design", "feature"],
    createdAt: new Date("2024-12-10"),
    estimatedHours: 24,
  },
  {
    id: "TASK-004",
    title: "Add dark mode support",
    status: "done",
    priority: "low",
    labels: ["feature", "ui"],
    createdAt: new Date("2024-12-01"),
    estimatedHours: 8,
  },
  {
    id: "TASK-005",
    title: "Critical performance regression",
    status: "in-progress",
    priority: "urgent",
    labels: ["bug", "performance"],
    createdAt: new Date("2024-12-20"),
    estimatedHours: 12,
  },
  {
    id: "TASK-006",
    title: "Update API documentation",
    status: "backlog",
    priority: "low",
    labels: ["docs"],
    createdAt: new Date("2024-11-28"),
    estimatedHours: 6,
  },
  {
    id: "TASK-007",
    title: "Implement search functionality",
    status: "todo",
    priority: "high",
    labels: ["feature"],
    createdAt: new Date("2024-12-12"),
    estimatedHours: 20,
  },
  {
    id: "TASK-008",
    title: "Refactor database queries",
    status: "backlog",
    priority: "medium",
    labels: ["refactor", "performance"],
    createdAt: new Date("2024-12-05"),
    estimatedHours: 10,
  },
];

// 3. Filter column configuration
const dtf = createColumnConfigHelper<Task>();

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
    .accessor((row) => row.status)
    .displayName("Status")
    .icon(CircleDotIcon)
    .options([
      { label: "Backlog", value: "backlog" },
      { label: "Todo", value: "todo" },
      { label: "In Progress", value: "in-progress" },
      { label: "In Review", value: "in-review" },
      { label: "Done", value: "done" },
    ])
    .build(),
  dtf
    .option()
    .id("priority")
    .accessor((row) => row.priority)
    .displayName("Priority")
    .icon(SignalIcon)
    .options([
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" },
      { label: "Urgent", value: "urgent" },
    ])
    .build(),
  dtf
    .multiOption()
    .id("labels")
    .accessor((row) => row.labels)
    .displayName("Labels")
    .icon(TagIcon)
    .options([
      { label: "Feature", value: "feature" },
      { label: "Bug", value: "bug" },
      { label: "Design", value: "design" },
      { label: "Docs", value: "docs" },
      { label: "Refactor", value: "refactor" },
      { label: "Performance", value: "performance" },
      { label: "Security", value: "security" },
      { label: "Mobile", value: "mobile" },
      { label: "UI", value: "ui" },
    ])
    .build(),
  dtf
    .date()
    .id("createdAt")
    .accessor((row) => row.createdAt)
    .displayName("Created At")
    .icon(CalendarIcon)
    .build(),
  dtf
    .number()
    .id("estimatedHours")
    .accessor((row) => row.estimatedHours)
    .displayName("Est. Hours")
    .icon(ClockIcon)
    .min(0)
    .max(100)
    .build(),
] as const;

// 4. TanStack Table column definitions
const columnHelper = createColumnHelper<Task>();

const tstColumnDefs = [
  columnHelper.accessor("id", {
    header: "ID",
    cell: (info) => (
      <span className="font-mono text-muted-foreground">{info.getValue()}</span>
    ),
  }),
  columnHelper.accessor("title", {
    header: "Title",
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: (info) => {
      const status = info.getValue();
      const colors: Record<string, string> = {
        backlog: "bg-gray-100 text-gray-700",
        todo: "bg-blue-100 text-blue-700",
        "in-progress": "bg-yellow-100 text-yellow-700",
        "in-review": "bg-purple-100 text-purple-700",
        done: "bg-green-100 text-green-700",
      };
      const labels: Record<string, string> = {
        backlog: "Backlog",
        todo: "Todo",
        "in-progress": "In Progress",
        "in-review": "In Review",
        done: "Done",
      };
      return (
        <span
          className={`inline-flex items-center rounded-full px-2 py-1 font-medium text-xs ${colors[status]}`}
        >
          {labels[status]}
        </span>
      );
    },
  }),
  columnHelper.accessor("priority", {
    header: "Priority",
    cell: (info) => {
      const priority = info.getValue();
      const colors: Record<string, string> = {
        low: "bg-slate-100 text-slate-700",
        medium: "bg-blue-100 text-blue-700",
        high: "bg-orange-100 text-orange-700",
        urgent: "bg-red-100 text-red-700",
      };
      return (
        <span
          className={`inline-flex items-center rounded-full px-2 py-1 font-medium text-xs capitalize ${colors[priority]}`}
        >
          {priority}
        </span>
      );
    },
  }),
  columnHelper.accessor("labels", {
    header: "Labels",
    cell: (info) => {
      const labels = info.getValue();
      return (
        <div className="flex flex-wrap gap-1">
          {labels.map((label) => (
            <span
              className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-xs"
              key={label}
            >
              {label}
            </span>
          ))}
        </div>
      );
    },
  }),
  columnHelper.accessor("estimatedHours", {
    header: "Est. Hours",
    cell: (info) => <span>{info.getValue()}h</span>,
  }),
  columnHelper.accessor("createdAt", {
    header: "Created",
    cell: (info) => (
      <span className="text-muted-foreground">
        {info.getValue().toLocaleDateString()}
      </span>
    ),
  }),
];

export default function DataTablePage() {
  // 5. Initialize bazza filter hook
  const { columns, filters, actions, strategy } = useDataTableFilters({
    strategy: "client",
    data: tasks,
    columnsConfig,
  });

  // 6. Integrate with TanStack Table
  const tstColumns = useMemo(
    () => createTSTColumns({ columns: tstColumnDefs, configs: columns }),
    [columns]
  );
  const tstFilters = useMemo(() => createTSTFilters(filters), [filters]);

  const table = useReactTable({
    data: tasks,
    columns: tstColumns,
    state: { columnFilters: tstFilters },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="container mx-auto space-y-4 py-8">
      <div>
        <h1 className="font-bold text-2xl">Tasks</h1>
        <p className="text-muted-foreground">
          Manage and filter your project tasks
        </p>
      </div>

      {/* Filter UI */}
      <DataTableFilter
        actions={actions}
        columns={columns}
        filters={filters}
        strategy={strategy}
      />

      {/* Table */}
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
                <TableRow key={row.id}>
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
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="text-muted-foreground text-sm">
        Showing {table.getRowModel().rows.length} of {tasks.length} tasks
      </div>
    </div>
  );
}
