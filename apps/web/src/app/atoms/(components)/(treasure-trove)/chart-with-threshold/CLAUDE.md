# Atoms

Self-contained app section at `/atoms`.

## Quick Reference

- **Dev**: `bun run dev` (from repo root, runs on port 3001)
- **Lint**: `bun x ultracite fix`
- **Check**: `bun x ultracite check`

## Stack

- Next.js 16 App Router (React 19)
- Tailwind CSS 4
- Base UI + CVA for component variants
- oRPC + TanStack Query for data fetching
- Vercel AI SDK (if needed)

## Imports

```
@/components/ui/*  - Button, Input, Card, etc.
@/lib/utils        - cn() for class merging
@/utils/orpc       - orpc client for API calls
```

## Patterns

- Pages are `page.tsx`, layouts are `layout.tsx`
- Client components need `"use client"` directive
- Use `cn()` from `@/lib/utils` for conditional classes
