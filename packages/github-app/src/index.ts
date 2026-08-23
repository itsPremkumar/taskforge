/**
 * TaskForge GitHub App — GitHub-native integration.
 *
 * Imports:
 *   - `GitHubAppServer` — webhook server for PR events
 *   - `RunOrchestrator` — coordinates concurrent agent runs
 *   - `AgentDiscovery` — discovers `.agent.yml` files in a repo
 *   - `formatTrace` — trace-to-markdown formatter for PR comments
 *
 * @packageDocumentation
 */

export { GitHubAppServer, defaultTraceFormatter } from "./github-app-server";
export type {
  PullRequestEvent,
  GitHubAppServerOptions,
  TraceFormatter,
} from "./github-app-server";

export { RunOrchestrator } from "./run-orchestrator";
export { AgentDiscovery } from "./agent-discovery";
export { formatTrace } from "./trace-formatter";
export type { TraceFormatter as FormatTraceFn } from "./trace-formatter";
