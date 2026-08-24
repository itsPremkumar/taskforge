import type { AgentFile, RunResult } from "@taskforge/core";

/**
 * Format type for trace-to-comment conversion.
 */
export type TraceFormatter = (result: RunResult | null, agent: AgentFile) => string;

/**
 * Formats a `RunResult` trace into a human-readable PR comment.
 *
 * The formatter produces a markdown block that summarizes:
 *   - Agent name and status
 *   - Step-by-step execution timeline
 *   - Tool calls and results
 *   - Errors (if any)
 */
export const formatTrace: TraceFormatter = (result, agent) => {
  if (!result) {
    return formatError("Run failed to start — no result returned.", agent);
  }

  const statusEmoji = result.status === "succeeded" ? "✅" : result.status === "failed" ? "❌" : "⚪";

  const stepExecutions = Object.values(result.steps);

  const lines: string[] = [];

  lines.push(`## TaskForge — ${agent.metadata.name}`);
  lines.push("");
  lines.push(
    `${statusEmoji} **Run ${result.status}** — ${stepExecutions.length} step(s)`,
  );
  lines.push("");

  if (result.error) {
    lines.push(`> ⚠️ ${result.error}`);
    lines.push("");
  }

  // Step summary table
  if (stepExecutions.length > 0) {
    lines.push("### Steps");
    lines.push("");
    lines.push("| Step | Status | Duration |");
    lines.push("|------|--------|----------|");

    for (const exec of stepExecutions) {
      const stepName = exec.step.name ?? exec.step.id;
      const status = statusLabel(exec.status);
      lines.push(`| ${stepName} | ${status} | ${dur(exec)} |`);
    }
    lines.push("");
  }

  // Trace link
  lines.push("---");
  lines.push(`_Run ID: \`${result.runId}\`_\n`);

  return lines.join("\n");
};

function formatError(message: string, agent: AgentFile): string {
  return [
    `## TaskForge — ${agent.metadata.name}`,
    "",
    "❌ **Run failed**",
    "",
    `> ${message}`,
    "",
    "---",
  ].join("\n");
}

function statusLabel(status: string): string {
  switch (status) {
    case "succeeded":
      return "✅ succeeded";
    case "failed":
      return "❌ failed";
    case "skipped":
      return "⊘ skipped";
    case "running":
      return "⏳ running";
    default:
      return status;
  }
}

function dur(exec: { startedAt?: string; endedAt?: string }): string {
  if (!exec.startedAt || !exec.endedAt) return "—";
  const start = new Date(exec.startedAt).getTime();
  const end = new Date(exec.endedAt).getTime();
  if (isNaN(start) || isNaN(end)) return "—";
  return `${((end - start) / 1000).toFixed(1)}s`;
}
