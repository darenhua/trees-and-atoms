# Workshop Detail Page - Task Context

## Overview
This page (`/workshop/[title]`) displays a single atom's implementation tree. It allows users to create a tree from scratch or view/manage an existing tree.

## Current Implementation

### File Structure
```
/workshop/
├── page.tsx          # Dashboard - lists all atoms with CRUD
├── actions.ts        # Server actions for atoms + tree persistence
└── [title]/
    └── page.tsx      # Detail page (this file)
```

### Data Flow
1. **Atoms** stored in `workshop-data/atoms.json`
2. **Trees** stored in `workshop-data/tree-{atomId}.json` per atom
3. Uses `multiple-plans` module for:
   - `extractPlanNodes` - extracts structured nodes from plan text
   - `partialMergeNodeLists` - merges nodes from multiple plans into tree

### Key Features Implemented
- [x] Header with atom title, description, back button
- [x] Load existing tree on mount
- [x] Pre-fill prompt with atom description for new trees
- [x] Creation stepper UI (Prompt → Generate → Extract → Build Tree)
- [x] Plan generation via `/api/codelayer-plan-parallel` streaming endpoint
- [x] Node extraction from generated plans
- [x] Tree building (merge plans into unified tree)
- [x] Auto-save after tree creation
- [x] Manual save button
- [x] Reset tree button (delete and start over)
- [x] Tabs: Prompt | Generated Plans | Action Tree (List) | Action Tree (Graph)
- [x] ReactFlow graph visualization
- [x] List view with collapsible source nodes
- [x] Node status cycling (not-approved → not-started → in-progress → completed)
- [x] Approve All button
- [x] Node detail sheet panel

## Remaining Work / Future Improvements

### UI Polish
- [ ] Better loading states during plan generation
- [ ] Progress indicators for extraction/merge steps
- [ ] Error recovery options (retry failed plans)
- [ ] Confirmation dialog before resetting tree

### Functionality
- [ ] Edit prompt and regenerate without full reset
- [ ] Selective plan regeneration (regenerate just one plan)
- [ ] Export tree as markdown/JSON
- [ ] Copy node details to clipboard
- [ ] Keyboard shortcuts for status changes
- [ ] Undo/redo for status changes

### Tree Visualization
- [ ] Custom node rendering in ReactFlow (show status colors)
- [ ] Zoom to fit on load
- [ ] Minimap for large trees
- [ ] Search/filter nodes
- [ ] Collapse/expand branches

### Plans View
- [ ] Side-by-side diff view of similar nodes
- [ ] Highlight differences between merged nodes
- [ ] Jump from tree node to source plan section

## Key Types

```typescript
interface Atom {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

interface SavedTreeData {
  mergeResult: PartialMergeResult;
  nodeStatuses: Record<string, NodeStatus>;
  userPrompt: string;
  generatedPlans: GeneratedPlan[];
  plans: PlanData[];
  savedAt: string;
}

type NodeStatus = "not-started" | "in-progress" | "completed" | "not-approved";
```

## API Endpoints Used
- `POST /api/codelayer-plan-parallel` - Streams multiple plan generations in parallel

## Dependencies
- `@xyflow/react` - ReactFlow for graph visualization
- `dagre` - Graph layout algorithm
- `lucide-react` - Icons
- shadcn/ui components (Card, Badge, Button, Tabs, Sheet, Dialog, etc.)

## Notes
- TypeScript errors exist (same as other pages using ReactFlow) - related to generic type constraints
- The page copies patterns from `molecules/(components)/(search-tree)/persist-tree/page.tsx`
- Tree data is per-atom (each atom has its own tree file)
