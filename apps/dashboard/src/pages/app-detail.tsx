import { Link, useParams } from "react-router-dom";
import { useApp, useAppSource } from "@/api/hooks";
import { Badge, Button, Card, CardContent, Icons } from "@/components/ui";
import { StatusIndicator, toStatusVariant } from "@/components/ui/status-indicator";

/**
 * App detail page — shows the parsed .agent.yml definition and its triggers,
 * plus quick actions (run, edit). Data comes from the real engine types
 * (AgentFile) so the displayed info is always contract-faithful.
 */
export function AppDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: app, isLoading, isError } = useApp(id ?? "");
  const { data: source } = useAppSource(id ?? "", !!id);
  const ready = !!app && !isLoading;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-neutral-500">
        <Icons.play className="animate-bounce h-4 w-4" />
        Loading agent…
      </div>
    );
  }

  if (isError || !app) {
    return (
      <div className="flex items-center gap-2 py-6 text-neutral-600">
        <Icons.externalLink className="h-5 w-5 text-neutral-300" />
        Could not load agent definition.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            {app.metadata.name}
          </h2>
          <p className="mt-1 text-neutral-600">
            {app.metadata.description ?? app.spec.description ?? ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to={`/apps/${id}/edit`}>
            <Button variant="outline" leadingIcon={Icons.externalLink}>
              Edit
            </Button>
          </Link>
          <Button leadingIcon={Icons.play}>Run agent</Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-neutral-500">
                API version
              </dt>
              <dd className="font-mono text-sm text-neutral-800">
                {app.apiVersion}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-neutral-500">Kind</dt>
              <dd className="text-sm text-neutral-800">{app.kind}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-neutral-500">Model</dt>
              <dd className="text-sm text-neutral-800">
                {typeof app.spec.model === "string"
                  ? app.spec.model
                  : app.spec.model.id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-neutral-500">Status</dt>
              <dd>
                <StatusIndicator status={toStatusVariant("succeeded")} label="ready" />
              </dd>
            </div>
            {app.metadata.author && (
              <div>
                <dt className="text-xs font-medium text-neutral-500">Author</dt>
                <dd className="text-sm text-neutral-800">
                  {app.metadata.author}
                </dd>
              </div>
            )}
            {app.metadata.version && (
              <div>
                <dt className="text-xs font-medium text-neutral-500">Version</dt>
                <dd className="text-sm text-neutral-800">
                  {app.metadata.version}
                </dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      {app.spec.triggers && app.spec.triggers.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-medium text-neutral-800">Triggers</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {app.spec.triggers.map((t, i) => (
                <Badge key={i} variant="info">
                  {t.event}
                  {t.actions?.length ? ` (${t.actions.join(", ")})` : ""}
                </Badge>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {app.spec.tools && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-medium text-neutral-800">Tools</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {app.spec.tools.map((t, i) => (
                <Badge key={i} variant="secondary">
                  {t.name}
                </Badge>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {app.spec.steps && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-medium text-neutral-800">Steps</h3>
            <ol className="mt-2 space-y-2">
              {app.spec.steps.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between rounded-md border border-neutral-200 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{s.id}</Badge>
                    <span className="font-medium">{s.name ?? ""}</span>
                  </div>
                  <code className="text-xs text-neutral-600">
                    {s.run.tool ?? s.run.agent ?? JSON.stringify(s.run) ?? ""}
                  </code>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {ready && source && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-medium text-neutral-800">
              Raw source
            </h3>
            <pre
              className="mt-2 overflow-x-auto rounded-md bg-neutral-50 p-3 text-xs text-neutral-800"
              aria-label="Agent file source"
            >
              {source}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
