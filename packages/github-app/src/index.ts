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

export { GitHubAppServer, defaultTraceFormatter } from "./github-app-server.js";
export type {
  PullRequestEvent,
  GitHubAppServerOptions,
  TraceFormatter,
} from "./github-app-server.js";

export { RunOrchestrator } from "./run-orchestrator.js";
export { AgentDiscovery } from "./agent-discovery.js";
export { formatTrace } from "./trace-formatter.js";
export type { TraceFormatter as FormatTraceFn } from "./trace-formatter.js";
export { buildTemplateContext, getChangedFiles, globMatch, matchesPathFilter } from "./webhook-utils.js";
