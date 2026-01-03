# bazza.dev Data Table Filter Integration

## Overview

The **bazza/ui data-table-filter** is a Linear-inspired filtering component that works with any table library (or none). As of v0.2, it's library-agnostic and supports both client-side and server-side filtering strategies.

## Installation

### Prerequisites

Your project uses Base UI components, but bazza/ui is built on shadcn/ui. You may need to install additional shadcn/ui dependencies.

```bash
# Install the filters component
pnpm dlx shadcn@latest add https://ui.bazza.dev/r/filters

# If using TanStack Table for the actual table
pnpm dlx shadcn@latest add https://ui.bazza.dev/r/filters/tst
bun add @tanstack/react-table
```

### Known Issue

JavaScript projects have a known issue where JSON locale files don't install correctly. Workaround:

1. Run the installation command (it will error)
2. Manually create the `locales` directory in the component root
3. Copy the `locales/en.json` file into it

## Basic Integration

```tsx
"use client"

import { useMemo, useState } from "react"
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  flexRender,
  createColumnHelper,
} from "@tanstack/react-table"
import {
  createColumnConfigHelper,
  useDataTableFilters,
  DataTableFilter,
} from "@/components/data-table-filter"
import { createTSTColumns, createTSTFilters } from "@/components/data-table-filter/tst"

// 1. Define your data type
interface Task {
  id: string
  title: string
  status: "backlog" | "in-progress" | "done"
  priority: "low" | "medium" | "high"
  createdAt: Date
}

// 2. Sample data
const tasks: Task[] = [
  { id: "1", title: "Build data table", status: "in-progress", priority: "high", createdAt: new Date() },
  // ... more data
]

// 3. Create filter column config
const dtf = createColumnConfigHelper<Task>()

const columnsConfig = [
  dtf.text().id("title").accessor((row) => row.title).displayName("Title").build(),
  dtf.option().id("status").accessor((row) => row.status).displayName("Status")
    .options([
      { label: "Backlog", value: "backlog" },
      { label: "In Progress", value: "in-progress" },
      { label: "Done", value: "done" },
    ]).build(),
  dtf.option().id("priority").accessor((row) => row.priority).displayName("Priority")
    .options([
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" },
    ]).build(),
] as const

// 4. TanStack Table column definitions
const columnHelper = createColumnHelper<Task>()
const tstColumnDefs = [
  columnHelper.accessor("title", { header: "Title" }),
  columnHelper.accessor("status", { header: "Status" }),
  columnHelper.accessor("priority", { header: "Priority" }),
]

export default function DataTablePage() {
  // 5. Initialize bazza filter hook
  const { columns, filters, actions, strategy } = useDataTableFilters({
    strategy: "client",
    data: tasks,
    columnsConfig,
  })

  // 6. Integrate with TanStack Table
  const tstColumns = useMemo(
    () => createTSTColumns({ columns: tstColumnDefs, configs: columns }),
    [columns]
  )
  const tstFilters = useMemo(() => createTSTFilters(filters), [filters])

  const table = useReactTable({
    data: tasks,
    columns: tstColumns,
    state: { columnFilters: tstFilters },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

  return (
    <div className="p-4">
      {/* Filter UI */}
      <DataTableFilter
        filters={filters}
        columns={columns}
        actions={actions}
        strategy={strategy}
      />

      {/* Table */}
      <table className="mt-4 w-full border-collapse">
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th key={header.id} className="border p-2 text-left">
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="border p-2">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

## Key Concepts

| Feature | Description |
|---------|-------------|
| **Strategy** | `"client"` (local filtering) or `"server"` (API filtering) |
| **Column Types** | `text`, `number`, `date`, `option`, `multiOption` |
| **No Table Required** | bazza/ui v0.2+ works without TanStack Table |
| **URL Persistence** | Optional `nuqs` integration for shareable filter URLs |

## Column Configuration API

The column config uses a fluent builder pattern similar to Zod:

```tsx
const dtf = createColumnConfigHelper<YourDataType>()

// Text column
dtf.text()
  .id("title")
  .accessor((row) => row.title)
  .displayName("Title")
  .icon(Heading1Icon)
  .build()

// Option column (single select)
dtf.option()
  .id("status")
  .accessor((row) => row.status.id)
  .displayName("Status")
  .options([
    { label: "Backlog", value: "backlog", color: "#gray" },
    { label: "In Progress", value: "in-progress", color: "#blue" },
    { label: "Done", value: "done", color: "#green" },
  ])
  .build()

// Multi-option column
dtf.multiOption()
  .id("labels")
  .accessor((row) => row.labels.map(l => l.id))
  .displayName("Labels")
  .options(labelOptions)
  .build()

// Number column with range
dtf.number()
  .id("estimatedHours")
  .accessor((row) => row.estimatedHours)
  .displayName("Estimated Hours")
  .min(0)
  .max(100)
  .build()

// Date column
dtf.date()
  .id("createdAt")
  .accessor((row) => row.createdAt)
  .displayName("Created At")
  .build()
```

## Supported Data Types

| Type | Operators |
|------|-----------|
| `text` | is, is not, contains, does not contain, starts with, ends with |
| `number` | is, is not, is greater than, is less than, is between |
| `date` | is, is before, is after, is between |
| `option` | is, is not |
| `multiOption` | includes, does not include, includes all, includes none |

## URL State Persistence (Optional)

Use `nuqs` for shareable filter URLs:

```tsx
import { useQueryState, parseAsJson } from 'nuqs'

const [filters, setFilters] = useQueryState<FiltersState>(
  'filters',
  parseAsJson(filtersSchema.parse).withDefault([]),
)

const { columns, actions, strategy } = useDataTableFilters({
  strategy: 'client',
  data: issues,
  columnsConfig,
  filters,
  onFiltersChange: setFilters,
})
```

## Server-Side Filtering

For large datasets, use server-side filtering:

```tsx
const { columns, filters, actions, strategy } = useDataTableFilters({
  strategy: "server",
  data: serverData,
  columnsConfig,
})

// Use `filters` state to send to your API
// The component won't filter locally - you handle filtering on the server
```

## Important Notes

1. **shadcn/ui Dependency**: The component expects shadcn/ui primitives. This project uses Base UI - you may need to add shadcn/ui Table components or adapt the styling

2. **Files Installed**: The CLI adds components to `@/components/data-table-filter/`

3. **Localization**: English locale included by default. Additional locales available: French, Chinese (Simplified/Traditional), Dutch, German

## Sources

- [Data table filter — bazza/ui](https://ui.bazza.dev/docs/data-table-filter)
- [Getting Started — bazza/ui](https://ui.bazza.dev/docs/getting-started)
- [v0.2 Changelog](https://ui.bazza.dev/changelog/2025-05-05-v0.2)
- [GitHub - bazzalabs/ui](https://github.com/bazzalabs/ui)
- [TanStack Table Docs](https://tanstack.com/table/latest)
