/**
 * Output sink handlers for the TaskForge orchestration engine.
 *
 * After an agent run completes, the runner can write results to declared
 * output sinks:
 * - `pr_comment`: Write a trace summary to a markdown file (for PR comments)
 * - `artifact`: Write the trace JSON to an artifacts directory
 * - `env_file`: Write context data as shell env vars
 * - `log`: Write step trace to a log file
 */

import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunResult, AgentFile } from "./types";

/** Context passed to output writers. */
export interface OutputContext {
  /** Directory to write output files to. */
  outputDir: string;
  /** GitHub context for pr_comment sink. */
  github?: {
    owner: string;
    repo: string;
    prNumber: number;
    token?: string;
    apiUrl?: string;
  };
}

/** Result of writing outputs. */
export interface OutputResult {
  ok: boolean;
  files: string[];
  errors: string[];
}

/** Format a trace result into a markdown PR comment. */
export function formatTrace(result: RunResult | null, agent: AgentFile): string {
  if (!result) {
    return `## TaskForge — ${agent.metadata.name}\n\n❌ Run failed to start.`;
  }

  const statusIcon = result.status === "succeeded" ? "✅" : "❌";
  const stepCount = Object.keys(result.steps).length;
  const traceLinks = result.trace
    .filter((e) => e.kind.startsWith("step."))
    .map((e) => `- ${e.kind}: ${e.message ?? e.stepId ?? ""}`)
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
}

/**
 * Write all declared outputs for a run.
 * Returns a result with written files and any errors.
 */
export async function writeOutputs(
  agent: AgentFile,
  result: RunResult,
  ctx: OutputContext,
): Promise<OutputResult> {
  const files: string[] = [];
  const errors: string[] = [];

  const outputs = agent.spec.outputs ?? [];
  if (outputs.length === 0) {
    return { ok: true, files, errors };
  }

  for (const output of outputs) {
    try {
      switch (output.type) {
        case "pr_comment": {
          const content = formatTrace(result, agent);
          const filePath = join(ctx.outputDir, `taskforge-${agent.metadata.name}-pr-comment.md`);
          ensureDir(dirname(filePath));
          writeFileSync(filePath, content, "utf-8");
          files.push(filePath);
          break;
        }
        case "artifact": {
          const content = JSON.stringify(result, null, 2);
          const name = output.name ?? agent.metadata.name;
          const filePath = join(ctx.outputDir, "artifacts", `${name}.json`);
          ensureDir(dirname(filePath));
          writeFileSync(filePath, content, "utf-8");
          files.push(filePath);
          break;
        }
        case "trace": {
          const content = JSON.stringify(result, null, 2);
          const filePath = join(ctx.outputDir, "traces", `${agent.metadata.name}.json`);
          ensureDir(dirname(filePath));
          writeFileSync(filePath, content, "utf-8");
          files.push(filePath);
          break;
        }
        case "env_file": {
          // Write context data as env vars
          const lines: string[] = [];
          for (const [key, value] of Object.entries(result.finalContext)) {
            const val = typeof value === "string" ? value : JSON.stringify(value);
            lines.push(`export ${key.toUpperCase()}=${val}`);
          }
          const filePath = join(ctx.outputDir, "env", `${agent.metadata.name}.env`);
          ensureDir(dirname(filePath));
          writeFileSync(filePath, lines.join("\n") + "\n", "utf-8");
          files.push(filePath);
          break;
        }
        case "log": {
          const content = result.trace.map((e) =>
            `[${e.timestamp}] ${e.kind}: ${e.message ?? ""}`,
          ).join("\n");
          const filePath = join(ctx.outputDir, "logs", `${agent.metadata.name}.log`);
          ensureDir(dirname(filePath));
          writeFileSync(filePath, content + "\n", "utf-8");
          files.push(filePath);
          break;
        }
        default:
          errors.push(`Unknown output type: ${output.type}`);
      }
    } catch (e: any) {
      errors.push(`${output.type}: ${e.message ?? String(e)}`);
    }
  }

  return {
    ok: errors.length === 0,
    files,
    errors,
  };
}

function dirname(p: string): string {
  const parts = p.split(/[\\/]/);
  parts.pop();
  return parts.join("/");
}

function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}
