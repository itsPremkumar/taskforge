import { useEffect, useState } from "react";
import { subscribeRun } from "@/api/client";
import { reduceStream, INITIAL_STATE } from "@/lib/stream-reducer";
import type { TraceEvent } from "@/api/types";

/**
 * Subscribe to a run's real-time trace-event stream.
 *
 * Returns the accumulated trace state: the run trace (rebuilt from events)
 * plus the raw event list, connection status, and any error.
 */
export function useRunStream(runId: string) {
  const [state, setState] = useState(INITIAL_STATE);
  const [status, setStatus] = useState<
    "idle" | "connecting" | "open" | "closed" | "error"
  >("idle");
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!runId) {
      setStatus("idle");
      return;
    }

    setStatus("connecting");
    setError(null);

    const unsubscribe = subscribeRun(
      runId,
      (event: TraceEvent) => {
        setState((prev) => reduceStream(prev, event));
        setStatus("open");
      },
      () => setStatus("open"),
      (err: Error) => {
        setError(err);
        setStatus("error");
      },
    );

    return () => {
      unsubscribe();
      setStatus("closed");
    };
  }, [runId]);

  return {
    trace: state.trace,
    events: state.events,
    status,
    error,
  };
}
