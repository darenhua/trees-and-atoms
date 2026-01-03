"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getLogData } from "./actions";

interface LogEntry {
  timestamp: string;
  numbers: {
    a: number;
    b: number;
    c: number;
  };
}

export default function TrackingCronPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchLogs() {
    setLoading(true);
    setError(null);
    try {
      const data = await getLogData();
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load logs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="container mx-auto max-w-4xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-bold text-2xl">Tracking Cron Logs</h1>
        <Button disabled={loading} onClick={fetchLogs}>
          {loading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-md bg-red-100 p-4 text-red-700 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {logs.length === 0 && !loading && !error && (
        <div className="text-muted-foreground">
          No log entries yet. The cron job writes every 15 minutes.
        </div>
      )}

      <div className="space-y-4">
        {logs
          .slice()
          .reverse()
          .map((entry, index) => (
            <Card className="p-4" key={`${entry.timestamp}-${index}`}>
              <div className="mb-2 font-medium text-muted-foreground text-sm">
                {new Date(entry.timestamp).toLocaleString()}
              </div>
              <div className="flex gap-6">
                <div className="text-center">
                  <div className="font-bold text-2xl">{entry.numbers.a}</div>
                  <div className="text-muted-foreground text-xs">A</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-2xl">{entry.numbers.b}</div>
                  <div className="text-muted-foreground text-xs">B</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-2xl">{entry.numbers.c}</div>
                  <div className="text-muted-foreground text-xs">C</div>
                </div>
              </div>
            </Card>
          ))}
      </div>

      {logs.length > 0 && (
        <div className="mt-6 text-muted-foreground text-sm">
          {logs.length} log entr{logs.length !== 1 ? "ies" : "y"} total
        </div>
      )}
    </div>
  );
}
