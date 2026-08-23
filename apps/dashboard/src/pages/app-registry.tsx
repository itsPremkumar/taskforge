import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApps } from "@/api/hooks";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Icons,
  StatusIndicator,
} from "@/components/ui";
import { toStatusVariant } from "@/components/ui/status-indicator";
import type { AgentSummary } from "@/api/types";

export function AppRegistry() {
  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useApps();
  const apps = data?.pages.flatMap((p) => p.items) ?? [];
  const [query, setQuery] = useState("");

  const filtered = query
    ? apps.filter(
        (a) =>
          a.name.toLowerCase().includes(query.toLowerCase()) ||
          (a.description?.toLowerCase().includes(query.toLowerCase()) ?? false) ||
          (a.labels &&
            Object.values(a.labels).some((v) =>
              v.toLowerCase().includes(query.toLowerCase()),
            )),
      )
    : apps;

  if (isLoading) return <LoadingState label="Loading apps…" />;
  if (isError)
    return <ErrorState message="Could not load apps." retryLabel="Retry" onRetry={() => {}} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-neutral-900">App Registry</h2>
        <Link to="/apps/new">
          <Button leadingIcon={Icons.externalLink}>Register agent</Button>
        </Link>
      </div>

      <div className="relative">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name, label, or description…"
          className="w-full rounded-md border border-neutral-300 bg-white pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          aria-label="Filter apps"
        />
        <Icons.search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching agents"
          description="No .agent files matched your filters."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((app) => (
            <AppCard key={app.id} app={app} />
          ))}
        </div>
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

function AppCard({ app }: { app: AgentSummary }) {
  const navigate = useNavigate();
  return (
    <Card className="flex flex-col gap-3">
      <CardContent className="flex flex-col gap-2 pt-6">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold text-neutral-900">
            {app.name}
          </h3>
          <Badge variant="secondary">{app.model}</Badge>
        </div>

        {app.description && (
          <p className="text-sm text-neutral-600 line-clamp-2">
            {app.description}
          </p>
        )}

        {app.labels && Object.keys(app.labels).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(app.labels).map(([k, v]) => (
              <Badge key={k} variant="outline">
                {k}: {v}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-1.5">
            {app.triggers?.map((t, i) => (
              <Badge key={i} variant="info">
                {t.event}
              </Badge>
            ))}
          </div>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={Icons.play}
            onClick={() => navigate(`/apps/${app.id}`)}
          >
            Open
          </Button>
        </div>
      </CardContent>
    </Card>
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

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Icons.fileText className="h-10 w-10 text-neutral-300" />
      <h3 className="mt-4 text-lg font-medium text-neutral-900">{title}</h3>
      <p className="mt-1 text-sm text-neutral-500">{description}</p>
    </div>
  );
}
