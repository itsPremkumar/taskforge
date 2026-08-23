import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getApp, getRun, getRunTrace, listApps, listRuns } from "@/api/client";
import type { AgentFile, RunTrace } from "@/api/types";

const FIVE_MINUTES = 5 * 60 * 1000;

/** Fetch a single agent definition. */
export function useApp(id: string, enabled = true) {
  return useQuery({
    queryKey: ["app", id],
    queryFn: () => getApp(id),
    enabled: !!id && enabled,
    staleTime: FIVE_MINUTES,
  });
}

/** Fetch the raw YAML source for an agent. */
export function useAppSource(id: string, enabled = true) {
  return useQuery({
    queryKey: ["app-source", id],
    queryFn: () => fetch(`/api/apps/${encodeURIComponent(id)}/raw`).then((r) => r.text()),
    enabled: !!id && enabled,
    staleTime: FIVE_MINUTES,
  });
}

/** Paginated list of all registered agents. */
export function useApps() {
  return useInfiniteQuery({
    queryKey: ["apps"],
    queryFn: async ({ pageParam }) => listApps(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: FIVE_MINUTES,
  });
}

/** Paginated list of runs, optionally filtered to one agent. */
export function useRuns(agentId?: string) {
  return useInfiniteQuery({
    queryKey: ["runs", agentId ?? "all"],
    queryFn: async ({ pageParam }) =>
      listRuns({ agentId, cursor: pageParam, limit: 30 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 60_000,
    // Poll lightly — run status can change after the run is listed.
    refetchInterval: 15_000,
  });
}

/** Fetch a single run trace. Auto-refetches when the run is still active. */
export function useRun(runId: string, enabled = true) {
  return useQuery<RunTrace>({
    queryKey: ["run", runId],
    queryFn: () => getRun(runId),
    enabled: !!runId && enabled,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const run = query.state.data;
      // While a run is in a terminal state, stop polling.
      if (run && (run.status === "succeeded" || run.status === "failed" || run.status === "canceled")) {
        return false;
      }
      return 5_000;
    },
  });
}

/** Fetch the trace-event stream for a completed run. */
export function useHistory(runId: string, enabled = true) {
  return useQuery({
    queryKey: ["run-history", runId],
    queryFn: () => getRunTrace(runId),
    enabled: !!runId && enabled,
    staleTime: 5 * FIVE_MINUTES,
  });
}
