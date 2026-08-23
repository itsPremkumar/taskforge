import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useRuns } from "@/api/hooks";
import type { RunTrace } from "@/api/types";
import { Badge, Button, Card, CardContent, Icons } from "@/components/ui";
import {
  StatusIndicator,
  toStatusVariant,
} from "@/components/ui/status-indicator";

export function RunHistory() {
  const {
    data,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useRuns();
  const runs = data?.pages.flatMap((p) => p.items) ?? [];
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query) return runs;
    const q = query.toLowerCase();
    return runs.filter(
      (r) =>
        r.agentName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.status ?? "").toLowerCase().includes(q),
    );
  }, [runs, query]);

  if (isLoading) return <LoadingState label="Loading runs…" />;
  if (isError)
    return (
      <ErrorState
        message="Could not load runs."
        retryLabel="Retry"
        onRetry={() => window.location.reload()}
      />
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-neutral-900">Run History</h2>
        <Link to="/runs">
          <Badge variant="secondary">{filtered.length} runs</Badge>
        </Link>
      </div>

      <div className="relative">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by agent name, run id, or status…"
          className="w-full rounded-md border border-neutral-300 bg-white pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          aria-label="Filter runs"
        />
        <Icons.search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Icons.externalLink className="h-10 w-10 text-neutral-300" />
          <h3 className="mt-4 text-lg font-medium text-neutral-900">
            No matching runs
          </h3>
          <p className="mt-1 text-sm text-neutral-500">
            {query
              ? "No runs matched your filter."
              : "No runs have been executed yet."}
          </p>
        </div>
      ) : (
        <Card>
          <CardContent className="pt-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 text-xs font-medium text-neutral-600 uppercase">
                <tr>
                  <th className="py-3 pr-4">Agent</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Run ID</th>
                  <th className="py-3 pr-4">Started</th>
                  <th className="py-3 pr-4">Duration</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map((run) => (
                  <RunRow key={run.id} run={run} />
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {hasNextPage && (
        <div className="flex justify-center py-4">
          <Button
            variant="outline"
            loading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

function RunRow({ run }: { run: RunTrace }) {
  const navigate = useNavigate();
  const status = toStatusVariant(run.status);
  const started = run.startedAt
    ? new Date(run.startedAt).toLocaleString()
    : "—";
  const duration =
    run.endedAt && run.startedAt
      ? `${Math.max(
          0,
          (new Date(run.endedAt).getTime() -
            new Date(run.startedAt).getTime()) /
            1000,
        ).toFixed(1)}s`
      : run.status === "running"
        ? "…"
        : "—";

  return (
    <tr className="hover:bg-neutral-50">
      <td className="py-3 pr-4 font-medium text-neutral-900">
        {run.agentName}
      </td>
      <td className="py-3 pr-4">
        <StatusIndicator status={status} />
      </td>
      <td className="py-3 pr-4 text-neutral-600 font-mono text-xs">
        {run.id.slice(0, 8)}
      </td>
      <td className="py-3 pr-4 text-neutral-600">{started}</td>
      <td className="py-3 pr-4 text-neutral-600">{duration}</td>
      <td className="py-3 pl-4 text-right">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate(`/runs/${run.id}`)}
        >
          View
        </Button>
      </td>
    </tr>
  );
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-neutral-500">
      <Icons.play className="mr-2 h-4 w-4 animate-bounce" />
      {label}
    </div>
  );
}

function ErrorState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <p className="text-neutral-600">{message}</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}
