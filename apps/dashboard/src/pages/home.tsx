import { Link } from "react-router-dom";
import { useApps, useRuns } from "@/api/hooks";
import { Badge, Button, Card, CardContent, CardTitle, Icons } from "@/components/ui";
import { StatusIndicator, toStatusVariant } from "@/components/ui/status-indicator";

export function Home() {
  const { data: apps, isLoading: appsLoading } = useApps();
  const { data: runs, isLoading: runsLoading } = useRuns();

  const flatApps = apps?.pages.flatMap((p) => p.items) ?? [];
  const flatRuns = runs?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">
          TaskForge Dashboard
        </h2>
        <p className="mt-1 text-neutral-600">
          Monitor your agents, runs, and traces in real time.
        </p>
      </div>

      <Card>
        <CardTitle className="flex items-center justify-between">
          <span>App Registry</span>
          <Link to="/apps">
            <Button variant="ghost" size="sm">
              View all
            </Button>
          </Link>
        </CardTitle>
        <CardContent>
          {appsLoading ? (
            <p className="text-sm text-neutral-500">Loading apps…</p>
          ) : flatApps.length === 0 ? (
            <p className="text-sm text-neutral-500">No agents registered yet.</p>
          ) : (
            <ul className="space-y-2">
              {flatApps.slice(0, 5).map((app) => (
                <li
                  key={app.id}
                  className="flex items-center justify-between rounded-md border border-neutral-200 px-3 py-2"
                >
                  <span className="font-medium">{app.name}</span>
                  <StatusIndicator status="succeeded" label="ready" />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardTitle className="flex items-center justify-between">
          <span>Recent Runs</span>
          <Link to="/runs">
            <Button variant="ghost" size="sm">
              View all
            </Button>
          </Link>
        </CardTitle>
        <CardContent>
          {runsLoading ? (
            <p className="text-sm text-neutral-500">Loading runs…</p>
          ) : flatRuns.length === 0 ? (
            <p className="text-sm text-neutral-500">No runs yet.</p>
          ) : (
            <ul className="space-y-2">
              {flatRuns.slice(0, 5).map((run) => (
                <li
                  key={run.id}
                  className="flex items-center justify-between rounded-md border border-neutral-200 px-3 py-2"
                >
                  <Link
                    to={`/runs/${run.id}`}
                    className="font-medium text-primary-700 hover:underline"
                  >
                    {run.agentName}
                  </Link>
                  <StatusIndicator status={toStatusVariant(run.status)} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
