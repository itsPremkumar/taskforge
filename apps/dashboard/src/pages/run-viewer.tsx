import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useRun, useHistory } from "@/api/hooks";
import { useRunStream } from "@/api/stream";
import { reduceStream, INITIAL_STATE } from "@/lib/stream-reducer";
import { Badge, Button, Card, CardContent, Icons } from "@/components/ui";
import { StatusIndicator, toStatusVariant } from "@/components/ui/status-indicator";
import type { RunTrace, StepTrace, TraceEvent } from "@/api/types";

interface LiveRunViewerProps {
  /** The run id to display. Defaults to the URL param `id`. */
  runId?: string;
}

/**
 * Live Run Viewer — displays a single agent run in real time.
 *
 * Subscribes to the engine's SSE trace-event stream and merges incoming
 * events into a live-updating trace. Falls back to polling the REST
 * `getRun` endpoint (via `useRun`) until the stream attaches, and once
 * the run is terminal shows the full event history via `useHistory`.
 */
export function LiveRunViewer({ runId: runIdProp }: LiveRunViewerProps) {
  const params = useParams();
  const runId = runIdProp ?? params.id;
  const [tab, setTab] = useState<"trace" | "steps" | "raw">("trace");

  // Poll the REST endpoint — gives us the authoritative run + step list
  // while the SSE stream is still connecting.
  const { data: polled, isLoading: runLoading } = useRun(runId ?? "");
  const { data: history, isLoading: historyLoading } = useHistory(runId ?? "", !!runId);

  // Live SSE stream — fires only while the run is actually executing.
  const { trace: streamed, events: streamEvents, status, error } = useRunStream(
    runId ?? "",
  );

  // Merge: prefer the live stream when available, otherwise the polled trace.
  const trace: RunTrace | null = useMemo(() => {
    if (streamed) return streamed;
    if (polled) return polled;
    return null;
  }, [streamed, polled]);

  const isLive = status === "open" || status === "connecting";

  if (!runId) {
    return <div className="p-6 text-neutral-600">No run id provided.</div>;
  }

  if (runLoading && !trace) {
    return (
      <div className="p-6 flex items-center gap-2 text-neutral-500">
        <Icons.play className="animate-bounce h-4 w-4" />
        Loading run…
      </div>
    );
  }

  if (!trace) {
    return (
      <EmptyState message="Run not found." onRetry={() => window.location.reload()} />
    );
  }

  return (
    <div className="space-y-6">
      <RunHeader trace={trace} isLive={isLive} streamStatus={status} streamError={error} />

      <div className="flex gap-4 border-b border-neutral-200">
        <TabButton
          active={tab === "trace"}
          onClick={() => setTab("trace")}
          label="Trace stream"
        />
        <TabButton
          active={tab === "steps"}
          onClick={() => setTab("steps")}
          label="Steps"
        />
        <TabButton
          active={tab === "raw"}
          onClick={() => setTab("raw")}
          label="Event log"
        />
      </div>

      {tab === "trace" && (
        <TraceView
          events={streamEvents.length ? streamEvents : (history?.events ?? [])}
          loading={streamEvents.length === 0 && historyLoading}
        />
      )}
      {tab === "steps" && <StepsView trace={trace} />}
      {tab === "raw" && (
        <RawView events={streamEvents.length ? streamEvents : (history?.events ?? [])} />
      )}
    </div>
  );
}

function RunHeader({
  trace,
  isLive,
  streamStatus,
  streamError,
}: {
  trace: RunTrace;
  isLive: boolean;
  streamStatus: string;
  streamError: Error | null;
}) {
  const status = toStatusVariant(trace.status);
  const started = trace.startedAt
    ? new Date(trace.startedAt).toLocaleString()
    : "—";

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-neutral-900">
                {trace.agentName}
              </h2>
              <StatusIndicator status={status} />
            </div>
            <p className="mt-1 text-sm text-neutral-600">
              Run ID:{" "}
              <span className="font-mono text-neutral-800">{trace.id}</span>
            </p>
            <p className="text-sm text-neutral-600">Started: {started}</p>
          </div>
          <div className="flex items-center gap-2">
            {isLive && (
              <Badge variant="info" className="animate-pulse">
                LIVE
              </Badge>
            )}
            {streamError && (
              <Badge variant="error">{streamError.message}</Badge>
            )}
            <Badge variant="outline">{streamStatus}</Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
        active
          ? "border-primary-600 text-primary-700"
          : "border-transparent text-neutral-600 hover:text-neutral-900 hover:border-neutral-300"
      }}`}
    >
      {label}
    </button>
  );
}

function StepsView({ trace }: { trace: RunTrace }) {
  const steps = Object.values(trace.steps ?? {});
  if (steps.length === 0) {
    return <p className="text-sm text-neutral-500">No steps recorded.</p>;
  }
  return (
    <div className="space-y-3">
      {steps.map((step) => (
        <StepCard key={step.id} step={step} />
      ))}
    </div>
  );
}

function StepCard({ step }: { step: StepTrace }) {
  const status = toStatusVariant(step.status);
  const duration =
    step.startedAt && step.endedAt
      ? `${Math.max(
          0,
          (new Date(step.endedAt).getTime() -
            new Date(step.startedAt).getTime()) /
            1000,
        ).toFixed(2)}s`
      : "—";

  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icons.play className="h-4 w-4 text-neutral-400" />
            <span className="font-medium">{step.name ?? step.id}</span>
            <Badge variant="secondary">{step.id}</Badge>
          </div>
          <StatusIndicator status={status} />
        </div>
        {(step.output || step.error) && (
          <pre
            className="mt-2 overflow-x-auto rounded-md bg-neutral-50 p-3 text-xs text-neutral-800"
            aria-label={`Step ${step.name ?? step.id} output`}
          >
            {step.error ?? step.output}
          </pre>
        )}
        <p className="mt-2 text-xs text-neutral-500">Duration: {duration}</p>
      </CardContent>
    </Card>
  );
}

function TraceView({
  events,
  loading,
}: {
  events: TraceEvent[];
  loading: boolean;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollTo({ top: endRef.current.scrollHeight, behavior: "smooth" });
  }, [events]);

  if (loading && events.length === 0) {
    return (
      <div className="flex items-center gap-2 text-sm text-neutral-500 py-4">
        <Icons.play className="animate-bounce h-4 w-4" />
        Awaiting trace events…
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex items-center gap-2 text-sm text-neutral-500 py-4">
        <Icons.fileText className="h-5 w-5 text-neutral-300" />
        No trace events yet.
      </div>
    );
  }

  return (
    <Card>
      <CardContent className="pt-0">
        <div
          ref={endRef}
          className="max-h-[500px] overflow-y-auto font-mono text-xs"
        >
          <ul className="divide-y divide-neutral-200 py-2">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="flex items-start gap-3 px-3 py-2"
              >
                <Badge variant="secondary" className="mt-0.5">
                  {ev.kind}
                </Badge>
                <div className="flex-1">
                  <span className="text-neutral-800">{ev.message ?? ""}</span>
                  {ev.stepId && (
                    <span className="ml-2 text-neutral-500">
                      step={ev.stepId}
                    </span>
                  )}
                  {ev.payload && Object.keys(ev.payload).length > 0 && (
                    <pre className="mt-1 max-w-full overflow-x-auto rounded bg-neutral-100 p-2 text-[10px] text-neutral-700">
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  )}
                </div>
                <time className="shrink-0 text-neutral-500">
                  {ev.timestamp
                    ? new Date(ev.timestamp).toLocaleTimeString()
                    : ""}
                </time>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

function RawView({ events }: { events: TraceEvent[] }) {
  if (events.length === 0) {
    return (
      <pre className="text-xs text-neutral-500 p-4">
        {"{}"}
      </pre>
    );
  }
  return (
    <pre
      className="overflow-x-auto rounded-md bg-neutral-50 p-4 text-xs text-neutral-800"
      aria-label="Raw event log"
    >
      {JSON.stringify(events, null, 2)}
    </pre>
  );
}

function EmptyState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Icons.externalLink className="h-10 w-10 text-neutral-300" />
      <p className="mt-4 text-neutral-600">{message}</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
