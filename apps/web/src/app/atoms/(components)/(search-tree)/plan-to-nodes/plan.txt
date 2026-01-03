---
date: 2025-12-27T16:30:00-08:00
researcher: Claude
git_commit: 3799ea8ad619febbf08d3bb21872e778998e8053
branch: main
repository: ai-engi-hacks
topic: "Claude Code Usage Monitor Implementation"
tags: [research, codebase, claude-code, usage-monitor, api-integration]
status: complete
last_updated: 2025-12-27
last_updated_by: Claude
---

# Research: Claude Code Usage Monitor Implementation

**Date**: 2025-12-27T16:30:00-08:00
**Researcher**: Claude
**Git Commit**: 3799ea8ad619febbf08d3bb21872e778998e8053
**Branch**: main
**Repository**: ai-engi-hacks

## Research Question
How does this codebase implement the Claude Code usage monitor? Document all files and code needed to clone this feature into another codebase.

## Summary

The Claude Code usage monitor is a feature that displays real-time usage statistics from the Anthropic OAuth API. It consists of:
1. A **backend FastAPI endpoint** that retrieves the OAuth token from system credentials and fetches usage data from `https://api.anthropic.com/api/oauth/usage`
2. A **frontend React component** that displays session (5-hour) and weekly (7-day) usage as progress bars

## Files Required to Clone This Feature

### Backend Files (Python/FastAPI)

#### 1. `backend/stats_routes.py` - Main Usage Statistics Endpoint

This is the core backend file that fetches Claude Code usage data.

```python
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import subprocess
import json
import httpx
import platform
from pathlib import Path
from datetime import datetime
from typing import Optional

# Router
stats_router = APIRouter(prefix="/stats", tags=["stats"])


class UsageStats(BaseModel):
    session: int  # 0-100
    weekly: int  # 0-100


class WorkSession(BaseModel):
    start_time: Optional[str]
    end_time: Optional[str]
    idea_id: Optional[int]
    duration_seconds: int


class StatsResponse(BaseModel):
    usage_stats: UsageStats
    work_session: WorkSession


# Track current work session
current_session: dict = {
    "start_time": None,
    "end_time": None,
    "idea_id": None,
}


def get_claude_token() -> str:
    """Retrieves Claude Code OAuth token from system credentials storage"""
    system = platform.system()

    if system == "Darwin":
        return _get_token_macos()
    elif system == "Linux":
        return _get_token_linux()
    else:
        raise HTTPException(
            status_code=500,
            detail=f"Unsupported platform: {system}. Only macOS and Linux are supported."
        )


def _get_token_macos() -> str:
    """Retrieves Claude Code OAuth token from macOS Keychain"""
    try:
        result = subprocess.run(
            ["security", "find-generic-password", "-s", "Claude Code-credentials", "-w"],
            capture_output=True,
            text=True,
            check=True
        )
        credentials_json = result.stdout.strip()
        credentials = json.loads(credentials_json)
        return credentials["claudeAiOauth"]["accessToken"]
    except subprocess.CalledProcessError as e:
        if "could not be found" in str(e.stderr):
            raise HTTPException(
                status_code=500,
                detail="Claude Code credentials not found in Keychain. Please run `claude` and complete the login flow first."
            )
        raise HTTPException(status_code=500, detail=f"Failed to retrieve token: {e.stderr}")
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse credentials: {str(e)}")
    except KeyError as e:
        raise HTTPException(status_code=500, detail=f"Invalid credentials format: missing {str(e)}")


def _get_token_linux() -> str:
    """Retrieves Claude Code OAuth token from Linux credentials file"""
    credentials_paths = [
        Path.home() / ".claude" / ".credentials.json",
        Path.home() / ".claude" / "credentials.json",
    ]

    credentials_file = None
    for path in credentials_paths:
        if path.exists():
            credentials_file = path
            break

    if not credentials_file:
        raise HTTPException(
            status_code=500,
            detail="Claude Code credentials not found. Please run `claude` and complete the login flow first. "
                   f"Expected file at: {credentials_paths[0]}"
        )

    try:
        with open(credentials_file, "r") as f:
            credentials = json.load(f)
        return credentials["claudeAiOauth"]["accessToken"]
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse credentials: {str(e)}")
    except KeyError as e:
        raise HTTPException(status_code=500, detail=f"Invalid credentials format: missing {str(e)}")
    except PermissionError:
        raise HTTPException(status_code=500, detail=f"Permission denied reading credentials file: {credentials_file}")


async def fetch_usage_limits(token: str) -> dict:
    """Fetches usage limits from Claude API"""
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(
                "https://api.anthropic.com/api/oauth/usage",
                headers={
                    "Accept": "application/json, text/plain, */*",
                    "Content-Type": "application/json",
                    "User-Agent": "claude-code/2.0.31",
                    "Authorization": f"Bearer {token}",
                    "anthropic-beta": "oauth-2025-04-20",
                    "Accept-Encoding": "gzip, compress, deflate, br",
                }
            )

            if response.status_code != 200:
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"API request failed: {response.text}"
                )

            return response.json()
        except httpx.RequestError as e:
            raise HTTPException(status_code=500, detail=f"Failed to fetch usage data: {str(e)}")



@stats_router.get("/", response_model=StatsResponse)
async def get_stats():
    """Get usage statistics and current work session info"""
    # Get Claude token from Keychain
    token = get_claude_token()

    # Fetch usage data from API
    usage_data = await fetch_usage_limits(token)

    # Extract usage percentages
    session_usage = 0
    weekly_usage = 0

    if usage_data.get("five_hour"):
        session_usage = int(usage_data["five_hour"].get("utilization", 0))

    if usage_data.get("seven_day"):
        weekly_usage = int(usage_data["seven_day"].get("utilization", 0))

    # Calculate session duration
    duration_seconds = 0
    if current_session["start_time"]:
        start = datetime.fromisoformat(current_session["start_time"])
        end = datetime.fromisoformat(current_session["end_time"]) if current_session["end_time"] else datetime.now()
        duration_seconds = int((end - start).total_seconds())

    return StatsResponse(
        usage_stats=UsageStats(
            session=session_usage,
            weekly=weekly_usage,
        ),
        work_session=WorkSession(
            start_time=current_session["start_time"],
            end_time=current_session["end_time"],
            idea_id=current_session["idea_id"],
            duration_seconds=duration_seconds
        )
    )
```

#### 2. Register Router in `backend/main.py`

Add this import and router registration:

```python
from stats_routes import stats_router

# In your FastAPI app setup:
app.include_router(stats_router)
```

#### Backend Dependencies

Add to `requirements.txt`:
```
fastapi
pydantic
httpx
```

---

### Frontend Files (React/TypeScript)

#### 1. `src/lib/api.ts` - Type Definitions and API Client

```typescript
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8001";

// Types matching the FastAPI backend models
export interface UsageStats {
    session: number; // 0-100
    weekly: number; // 0-100
}

export interface WorkSession {
    start_time: string | null;
    end_time: string | null;
    idea_id: number | null;
    duration_seconds: number;
}

export interface StatsResponse {
    usage_stats: UsageStats;
    work_session: WorkSession;
}

// API error class
export class ApiError extends Error {
    constructor(public status: number, message: string) {
        super(message);
        this.name = "ApiError";
    }
}

// Generic fetch wrapper with type safety
async function apiFetch<T>(
    endpoint: string,
    options?: RequestInit
): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: {
            "Content-Type": "application/json",
            ...options?.headers,
        },
        ...options,
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new ApiError(response.status, errorText || response.statusText);
    }

    return response.json();
}

// Stats API
export const statsApi = {
    getStats: () => apiFetch<StatsResponse>("/stats/"),
};
```

#### 2. `src/components/sheet-provider.tsx` - Sheet State Context

```typescript
import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

type SheetContextType = {
    isOpen: boolean;
    setIsOpen: (open: boolean) => void;
};

const SheetContext = createContext<SheetContextType | undefined>(undefined);

export function SheetProvider({ children }: { children: ReactNode }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <SheetContext.Provider value={{ isOpen, setIsOpen }}>
            {children}
        </SheetContext.Provider>
    );
}

export function useSheetState() {
    const context = useContext(SheetContext);
    if (context === undefined) {
        throw new Error("useSheetState must be used within a SheetProvider");
    }
    return context;
}
```

#### 3. `src/components/agents-sheet.tsx` - Usage Monitor Component

```typescript
import { useSheetState } from "@/components/sheet-provider";
import { useEffect, useState } from "react";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from "@/components/ui/sheet";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8001";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

interface StatsResponse {
    usage_stats: {
        session: number;
        weekly: number;
    };
    work_session: {
        start_time: string | null;
        end_time: string | null;
        idea_id: string | null;
        duration_seconds: number;
    };
}

function ProgressBar({ value, label }: { value: number; label: string }) {
    return (
        <div className="space-y-2">
            <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium">{value}%</span>
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                    className="h-full bg-purple-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(value, 100)}%` }}
                />
            </div>
        </div>
    );
}

export default function AgentsSheet() {
    const { isOpen, setIsOpen } = useSheetState();

    const { data: stats, isLoading, error } = useQuery<StatsResponse>({
        queryKey: ['stats'],
        queryFn: async () => {
            const response = await fetch(`${API_BASE_URL}/stats`);
            if (!response.ok) {
                throw new Error('Failed to fetch stats');
            }
            return response.json();
        },
        refetchInterval: 5000, // Poll every 5 seconds
    });

    return (
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>Claude Code Usage</SheetTitle>
                    <SheetDescription>
                        Real-time Claude Code usage statistics
                    </SheetDescription>
                </SheetHeader>

                <div className="mt-6 space-y-6 px-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm">Usage Stats</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {isLoading ? (
                                <div className="flex items-center justify-center py-4">
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                </div>
                            ) : error ? (
                                <div className="text-sm text-destructive">
                                    Failed to load stats
                                </div>
                            ) : stats ? (
                                <>
                                    <ProgressBar
                                        value={stats.usage_stats.session}
                                        label="Session (5-hour)"
                                    />
                                    <ProgressBar
                                        value={stats.usage_stats.weekly}
                                        label="Weekly (7-day)"
                                    />
                                </>
                            ) : null}
                        </CardContent>
                    </Card>
                </div>
            </SheetContent>
        </Sheet>
    );
}
```

#### 4. UI Components Required (shadcn/ui)

You'll need these shadcn/ui components:
- `@/components/ui/sheet` - Side drawer component
- `@/components/ui/card` - Card container components

Install with:
```bash
npx shadcn@latest add sheet card
```

#### 5. Wrap App with SheetProvider

In your root layout/app file:

```typescript
import { SheetProvider } from "@/components/sheet-provider";

function App() {
    return (
        <SheetProvider>
            {/* Your app content */}
            <AgentsSheet />
        </SheetProvider>
    );
}
```

#### Frontend Dependencies

```bash
npm install @tanstack/react-query lucide-react
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Frontend (React)                             │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  AgentsSheet Component                                       │   │
│  │  - Uses useQuery with 5s refetch interval                   │   │
│  │  - Displays ProgressBar for session/weekly usage            │   │
│  └─────────────────────┬───────────────────────────────────────┘   │
│                        │ GET /stats                                 │
└────────────────────────┼────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        Backend (FastAPI)                            │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  stats_routes.py                                             │   │
│  │  - get_claude_token() - retrieves OAuth from keychain       │   │
│  │  - fetch_usage_limits() - calls Anthropic API               │   │
│  │  - GET /stats/ endpoint                                      │   │
│  └─────────────────────┬───────────────────────────────────────┘   │
│                        │                                            │
└────────────────────────┼────────────────────────────────────────────┘
                         │ Authorization: Bearer {token}
                         ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   Anthropic OAuth API                               │
│  https://api.anthropic.com/api/oauth/usage                         │
│  Returns:                                                           │
│  {                                                                  │
│    "five_hour": { "utilization": 45 },                             │
│    "seven_day": { "utilization": 23 }                              │
│  }                                                                  │
└─────────────────────────────────────────────────────────────────────┘
```

## Key Implementation Details

### OAuth Token Retrieval

The system retrieves the OAuth token that Claude Code stores locally:

- **macOS**: Uses `security find-generic-password -s "Claude Code-credentials" -w` to read from Keychain
- **Linux**: Reads from `~/.claude/.credentials.json` or `~/.claude/credentials.json`

Token location in JSON:
```json
{
  "claudeAiOauth": {
    "accessToken": "..."
  }
}
```

### Anthropic Usage API

The endpoint `https://api.anthropic.com/api/oauth/usage` requires:
- `Authorization: Bearer {token}` header
- `anthropic-beta: oauth-2025-04-20` header
- User-Agent header (e.g., `claude-code/2.0.31`)

Returns usage utilization as percentages (0-100) for:
- `five_hour.utilization` - Session usage limit
- `seven_day.utilization` - Weekly usage limit

### Polling Strategy

The frontend polls every 5 seconds using React Query's `refetchInterval`:
```typescript
useQuery({
    queryKey: ['stats'],
    queryFn: fetchStats,
    refetchInterval: 5000,
});
```

## Code References

- `backend/stats_routes.py:1-178` - Complete stats router implementation
- `client/apps/web/src/components/agents-sheet.tsx:1-143` - Usage display component
- `client/apps/web/src/lib/api.ts:1-99` - API client and types
- `client/apps/web/src/components/sheet-provider.tsx:1-28` - Sheet state context

## Prerequisites

1. **Claude Code CLI installed** - The user must have Claude Code installed and logged in
2. **Valid OAuth session** - User must have completed the Claude Code login flow
3. **Active Anthropic subscription** - The OAuth API only works with valid subscriptions

## Open Questions

- Token refresh handling is not implemented - tokens may expire
- Windows support is not implemented (only macOS and Linux)
- Error handling for expired tokens could be more graceful
