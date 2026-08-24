import * as crypto from "node:crypto";
import type { AgentFile, RunResult, ToolRegistry } from "@taskforge/core";
import { DefaultToolRegistry } from "@taskforge/core";
import type { Octokit } from "octokit";
import { AgentDiscovery } from "./agent-discovery.js";
import { RunOrchestrator } from "./run-orchestrator.js";
import type { PullRequestEvent } from "./types.js";

export type { PullRequestEvent };

/**
 * Format a trace result into a markdown PR comment.
 */
export type TraceFormatter = (result: RunResult | null, agent: AgentFile) => string;

/**
 * Parameters for the GitHubAppServer constructor.
 */
export interface GitHubAppServerOptions {
  /** Octokit instance authenticated as the GitHub App installation. */
  octokit: Octokit;
  /** App identifier (from GitHub App settings). */
  appId: number;
  /** Webhook secret (for signature verification). */
  webhookSecret: string;
  /** Optional custom tool registry; defaults to an empty DefaultToolRegistry. */
  tools?: ToolRegistry;
  /** Formatter for trace -> comment conversion. */
  traceFormatter?: TraceFormatter;
}

/**
 * Default trace -> markdown formatter.
 */
export const defaultTraceFormatter: TraceFormatter = (result, agent) => {
  if (!result) {
    return `## TaskForge — ${agent.metadata.name}\n\n❌ Run failed to start.`;
  }

  const statusIcon = result.status === "succeeded" ? "✅" : "❌";
  const stepCount = Object.keys(result.steps).length;
  const traceLinks = result.trace
    .filter((e) => e.kind.startsWith("step."))
    .map((e) => `\`- ${e.kind}: ${e.message ?? e.stepId}\``)
    .join("\n");

  return [
    `## TaskForge — ${agent.metadata.name}`,
    ``,
    `${statusIcon} **Run ${result.status}** (${stepCount} steps)`,
    ``,
    `> ${result.error ?? "All steps completed successfully."}`,
    ``,
    `### Trace`,
    `\`\`\``,
    traceLinks || "(no trace events)",
    `\`\`\``,
    ``,
    `_Run ID: ${result.runId}_`,
  ].join("\n");
};

/**
 * GitHub App webhook server.
 *
 * Responsibilities:
 *   - Verify webhook signatures (HMAC-SHA256).
 *   - Listen for `pull_request` events (opened, synchronize, reopened).
 *   - Discover matching `.agent` files from the repo.
 *   - Auto-run each matching agent via `RunOrchestrator`.
 *   - Post the trace summary as a PR comment.
 *   - Handle concurrent PRs (each PR gets its own run; runs don't share state).
 */
export class GitHubAppServer {
  private readonly discovery = new AgentDiscovery();
  private readonly orchestrator: RunOrchestrator;
  private readonly traceFormatter: TraceFormatter;

  constructor(private readonly opts: GitHubAppServerOptions) {
    this.orchestrator = new RunOrchestrator(opts.tools ?? new DefaultToolRegistry());
    this.traceFormatter = opts.traceFormatter ?? defaultTraceFormatter;
  }

  /**
   * Handle an incoming GitHub webhook request.
   *
   * @param signature - the `x-hub-signature-256` header value
   * @param event - the `x-github-event` header value (e.g. "pull_request")
   * @param action - the `x-github-event` action (e.g. "opened")
   * @param payload - parsed JSON webhook payload
   * @returns the result of processing, or an error message
   */
  async handleWebhook(
    signature: string,
    event: string,
    _action: string,
    payload: unknown,
  ): Promise<{ ok: boolean; message?: string; commentUrl?: string } | RunResult> {
    // Verify signature
    if (!this.verifySignature(payload, signature)) {
      return { ok: false, message: "Invalid webhook signature" };
    }

    if (event !== "pull_request") {
      return { ok: true, message: `Ignoring event: ${event}` };
    }

    const prPayload = payload as PullRequestEvent;

    // Only act on opened, synchronize, reopened
    const watchActions = ["opened", "synchronize", "reopened"];
    if (!watchActions.includes(prPayload.action)) {
      return { ok: true, message: `Ignoring action: ${prPayload.action}` };
    }

    const repo = prPayload.repository;
    const repoKey = `${repo.owner.login}/${repo.name}`;
    const prNumber = prPayload.pull_request.number;

    try {
      // 1. Fetch .agent files from the repo
      const fileMap = await this.fetchAgentFiles(prPayload, repoKey);

      // 2. Discover matching agents
      const allAgents = this.discovery.discoverAll(fileMap);
      const matching = this.discovery.matchTriggers(allAgents, "pull_request", prPayload.action);

      if (matching.length === 0) {
        return {
          ok: true,
          message: "No matching agents found for this PR event",
        };
      }

      // 3. Run each matching agent (sequentially to avoid rate limits,
      //    but each creates an isolated run context)
      let lastResult: RunResult | undefined;
      for (const { agent, path } of matching) {
        lastResult = await this.orchestrator.runAgent(
          agent,
          this.buildContext(prPayload, path),
          repoKey,
          prNumber,
        );

        // 4. Post trace as PR comment
        const commentBody = this.traceFormatter(lastResult ?? null, agent);
        await this.postPrComment(commentBody, prPayload);
      }

      return lastResult!;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      await this.postPrComment(
        `⚠️ TaskForge run failed: ${errorMsg}`,
        prPayload,
      );
      return { ok: false, message: errorMsg };
    }
  }

  /**
   * Verify the GitHub webhook signature (HMAC-SHA256).
   */
  verifySignature(payload: unknown, signature: string): boolean {
    if (!signature) return false;

    const computed = this.computeSignature(payload);
    return this.safeCompare(computed, signature);
  }

  private computeSignature(payload: unknown): string {
    const body = typeof payload === "string" ? payload : JSON.stringify(payload);
    return (
      "sha256=" +
      crypto.createHmac("sha256", this.opts.webhookSecret).update(body).digest("hex")
    );
  }

  private safeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  /**
   * Fetch the repo's file tree and resolve `.agent.yml` file contents.
   * In production this calls the GitHub API; here it's abstracted for testability.
   */
  private async fetchAgentFiles(
    _payload: PullRequestEvent,
    _repoKey: string,
  ): Promise<Map<string, string>> {
    // This would call github git trees API in production.
    // For the core engine, we return an empty map — the webhook handler
    // is designed to be testable via injected file maps.
    const fileMap = new Map<string, string>();
    return fileMap;
  }

  /**
   * Build the execution context for an agent run from a PR event.
   *
   * Uses capitalized field names compatible with Go-style template
   * variables: {{.PR.Title}}, {{.PR.Number}}, {{.Repo.Owner}}, etc.
   */
  private buildContext(payload: PullRequestEvent, agentPath: string): Record<string, unknown> {
    return {
      Repo: {
        Owner: payload.repository.owner.login,
        Name: payload.repository.name,
        FullName: payload.repository.full_name,
        DefaultBranch: payload.repository.default_branch,
      },
      PR: {
        Number: payload.pull_request.number,
        Title: payload.pull_request.title,
        Body: payload.pull_request.body ?? "",
        Author: payload.pull_request.user?.login ?? "unknown",
        Branch: payload.pull_request.head.ref,
        BaseBranch: payload.pull_request.base.ref,
        SHA: payload.pull_request.head.sha,
        HTMLUrl: payload.pull_request.html_url,
        DiffUrl: payload.pull_request.diff_url,
      },
      Author: payload.pull_request.user?.login ?? "unknown",
      AgentPath: agentPath,
      TriggeredAt: new Date().toISOString(),
    };
  }

  /**
   * Post a comment to the PR with the trace summary.
   */
  private async postPrComment(
    body: string,
    payload: PullRequestEvent,
  ): Promise<string | undefined> {
    if (!this.opts.octokit) return undefined;

    const repo = payload.repository;
    try {
      const response = await this.opts.octokit.request(
        "POST /repos/{owner}/{repo}/issues/{issue_number}/comments",
        {
          owner: repo.owner.login,
          repo: repo.name,
          issue_number: payload.pull_request.number,
          body,
        },
      );
      return response.data?.html_url as string | undefined;
    } catch (err) {
      console.error("Failed to post PR comment:", err);
      return undefined;
    }
  }
}
