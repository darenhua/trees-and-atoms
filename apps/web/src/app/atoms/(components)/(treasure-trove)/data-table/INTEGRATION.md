# Data Table Filter Integration Guide

## What This Demo Demonstrates

This project is a reference implementation for integrating the **bazza/ui data-table-filter** component with TanStack Table. It demonstrates:

- How to install and configure the bazza/ui filter components via shadcn CLI
- How to define filter column configurations using the fluent builder API
- How to connect the filter state to TanStack Table's filtering system
- How to render a styled table with the shadcn/ui Table components
- A working example with 6 different column types: text, option, multiOption, date, and number

## Essential Files to Read

### 1. The Demo Implementation
```
src/app/atoms/data-table/page.tsx
```
The complete working example. Read this to understand:
- Data type definition and sample data structure
- Filter column configuration using `createColumnConfigHelper`
- TanStack Table column definitions with custom cell renderers
- How `useDataTableFilters`, `createTSTColumns`, and `createTSTFilters` work together
- Rendering the `<DataTableFilter>` component and the table

### 2. Filter Component Exports
```
src/components/data-table-filter/index.tsx
```
Exports `useDataTableFilters` and `DataTableFilter` - the two main APIs you'll use.

### 3. Column Config Helper
```
src/components/data-table-filter/core/filters.ts
```
Contains `createColumnConfigHelper` - the fluent builder for defining filterable columns. Read this to understand available column types and configuration options.

### 4. TanStack Table Integration
```
src/components/data-table-filter/integrations/tanstack-table/index.tsx
```
Exports `createTSTColumns` and `createTSTFilters` - adapters that connect bazza/ui filter state to TanStack Table's column filters.

### 5. Type Definitions
```
src/components/data-table-filter/core/types.ts
```
All TypeScript interfaces. Read this to understand `ColumnConfig`, `FilterModel`, column data types, and operator types.

## Things to Beware Of

### Installation Issues

1. **Package manager detection**: The shadcn CLI may not detect your package manager correctly. If using bun, run:
   ```bash
   bunx --bun shadcn@latest add https://ui.bazza.dev/r/filters --overwrite
   bunx --bun shadcn@latest add https://ui.bazza.dev/r/filters/tst --overwrite
   bun add @tanstack/react-table
   ```

2. **JSON locale files**: JavaScript (non-TypeScript) projects have a known issue where `locales/en.json` doesn't install. You may need to manually copy it.

3. **Existing component conflicts**: The filter installation may overwrite existing shadcn/ui components (button, input, checkbox, etc.). Use `--overwrite` flag or manually merge changes.

### Import Path Differences

The README.md shows simplified imports, but the actual exports are split:

```tsx
// What the README shows (simplified)
import { createColumnConfigHelper, useDataTableFilters, DataTableFilter } from "@/components/data-table-filter"

// What you actually need
import { useDataTableFilters, DataTableFilter } from "@/components/data-table-filter"
import { createColumnConfigHelper } from "@/components/data-table-filter/core/filters"
import { createTSTColumns, createTSTFilters } from "@/components/data-table-filter/integrations/tanstack-table"
```

### Column ID Matching

The `id` in your filter column config **must match** the column ID in your TanStack Table definition:

```tsx
// Filter config
dtf.option().id("status")  // <-- this ID

// TanStack column
columnHelper.accessor("status", { ... })  // <-- must match
```

If they don't match, filtering won't work silently.

### Icon Requirement

Every filter column requires an `icon` property. Use Lucide icons:

```tsx
import { TextIcon, CircleDotIcon } from "lucide-react"

dtf.text().id("title").icon(TextIcon).build()
```

Omitting the icon will throw at build time.

### Options vs Dynamic Data

For `option` and `multiOption` columns, you can either:

1. **Provide static options** (recommended for known enum values):
   ```tsx
   .options([
     { label: "Backlog", value: "backlog" },
     { label: "Done", value: "done" },
   ])
   ```

2. **Let it derive from data** (client strategy only):
   Omit `.options()` and provide a `.transformOptionFn()` if your data shape differs from `{ label, value }`.

For server-side strategy, static options are required.

### Filter State Shape

The filter state is an array of `FilterModel` objects:
```tsx
[
  { columnId: "status", type: "option", operator: "is", values: ["done"] },
  { columnId: "priority", type: "option", operator: "is any of", values: ["high", "urgent"] }
]
```

If persisting to URL or server, this is the shape you'll serialize.

### Date Handling

Date columns expect actual `Date` objects from your accessor, not strings:
```tsx
.accessor((row) => row.createdAt)  // Must return Date, not string
```

If your API returns ISO strings, parse them first in your data layer.
