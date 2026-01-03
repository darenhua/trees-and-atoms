# Claude Code Monitor - Integration Guide

## What This Demo Demonstrates

This project serves as a reference implementation for:

1. **oRPC + TanStack Query integration** - Type-safe API calls from a Next.js App Router frontend to a backend procedure, with automatic caching and polling
2. **shadcn/ui with Base UI + Tailwind CSS 4** - Using the `radix-mira` style with Hugeicons icon library and OKLCH color variables
3. **Sidebar layout pattern** - Implementing a collapsible sidebar with mobile sheet support using shadcn's sidebar component

The Claude Code Monitor specifically demonstrates fetching real-time usage statistics from the Anthropic OAuth API and displaying them with auto-refresh polling.

---

## Essential Files to Read

### Backend (oRPC Router)

```
packages/api/src/routers/stats.ts      # The Claude usage endpoint implementation
packages/api/src/routers/index.ts      # How to register routes in the appRouter
packages/api/src/index.ts              # Base procedure definition (publicProcedure)
```

### Frontend (Page + Data Fetching)

```
apps/web/src/app/atoms/claude-code-monitor/page.tsx   # React component using oRPC + TanStack Query
apps/web/src/utils/orpc.ts                            # oRPC client setup with TanStack Query utils
```

### shadcn Configuration

```
apps/web/components.json               # shadcn config (style, icons, aliases)
apps/web/src/index.css                 # CSS variables (OKLCH colors, sidebar theming)
apps/web/src/lib/utils.ts              # cn() utility for class merging
```

### Sidebar Implementation

```
apps/web/src/components/ui/sidebar.tsx     # Base shadcn sidebar UI component
apps/web/src/components/app-sidebar.tsx    # Application-specific sidebar (menu items)
apps/web/src/app/layout.tsx                # Root layout integrating SidebarProvider
```

---

## Potential Integration Issues

### 1. Zod Version Mismatch (v3 vs v4)

This project uses **Zod v4**, which has breaking API changes:

```typescript
// Zod v3 (common in most projects)
z.record(z.unknown())

// Zod v4 (required here)
z.record(z.string(), z.unknown())
```

If you're on Zod v3, adjust the schema syntax accordingly.

### 2. oRPC Error Constructor

The `ORPCError` is imported from `@orpc/client`, not `@orpc/server`:

```typescript
import { ORPCError } from "@orpc/client";  // Correct
import { ORPCError } from "@orpc/server";  // Re-exported, but types come from client
```

### 3. Icon Library Dependency

This project uses `@hugeicons/react` instead of Lucide icons. The shadcn components import icons like:

```typescript
import { SidebarLeftIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
```

If using Lucide, you'll need to swap these imports throughout.

### 4. Tailwind CSS 4 Syntax

The CSS uses Tailwind v4 features:

```css
@import "tailwindcss";
@import "shadcn/tailwind.css";
@custom-variant dark (&:is(.dark *));
```

Tailwind v3 projects need different configuration.

### 5. Claude Code Credentials

The backend requires Claude Code to be installed and logged in:

- **macOS**: Reads from Keychain (`security find-generic-password`)
- **Linux**: Reads from `~/.claude/.credentials.json`

The endpoint will fail if credentials aren't present. Handle this gracefully in production.

### 6. Base UI vs Radix Primitives

The sidebar component uses `radix-ui` Slot directly:

```typescript
import { Slot } from "radix-ui";
```

Some shadcn setups use `@radix-ui/react-slot` instead. Check your imports match.

### 7. CSS Variable Naming (OKLCH)

Colors use OKLCH color space, not HSL:

```css
--primary: oklch(0.7686 0.1647 70.0804);
```

If your project uses HSL variables, the theme won't work without conversion.
