import type {
  AgentFile,
  RunResult,
  Step,
  ToolRegistry,
} from "@taskforge/core";
import { AgentRunner, DefaultToolRegistry, registerBuiltins } from "@taskforge/core";
import type { Octokit } from "octokit";

/**
 * Coordinates agent execution for GitHub App events.
 *
 * Key responsibilities:
 *   - Maintain a registry of in-flight runs per repo+PR (concurrent PRs).
 *   - Instantiate an `AgentRunner` with a `ToolRegistry`.
 *   - Execute the agent's step graph against a PR event context.
 *   - Serialize results into a trace and a summary for PR comments.
 *
 * Concurrent PR runs are isolated: each `runAgent` call creates its own
 * `Context`, its own trace, and does not share mutable state with other runs.
 */
export class RunOrchestrator {
  /** In-flight runs keyed by a unique run id. */
  private readonly activeRuns = new Map<string, RunResult>();

  /** Per-repo PR lock: "owner/repo#prNumber" -> runId, prevents duplicate runs. */
  private readonly prLocks = new Map<string, string>();

  constructor(
    private readonly defaultTools: ToolRegistry = (() => {
      const r = new DefaultToolRegistry();
      registerBuiltins(r);
      return r;
    })(),
  ) {}

  /**
   * Run an agent in response to a PR event.
   *
   * @param agent - the parsed agent definition
   * @param event - the GitHub event payload (enriched with diff, etc.)
   * @param repoKey - "owner/repo" for namespacing
   * @param prNumber - the PR number
   * @param tools - optional per-run tool registry override
   * @returns the full `RunResult` with trace
   */
  async runAgent(
    agent: AgentFile,
    event: Record<string, unknown>,
    repoKey: string,
    prNumber: number,
    tools?: ToolRegistry,
    octokit?: Octokit,
  ): Promise<RunResult> {
    // Deduplicate: if a run is already active for this PR, skip.
    const prKey = `${repoKey}#${prNumber}`;
    if (this.prLocks.has(prKey)) {
      const existingRunId = this.prLocks.get(prKey)!;
      return {
        runId: existingRunId,
        agent: agent.metadata.name,
        status: "succeeded",
        steps: {},
        finalContext: {},
        trace: [],
        error: "Skipped: a run is already in progress for this PR",
        startedAt: new Date().toISOString(),
      };
    }

    const runId = crypto.randomUUID();
    this.prLocks.set(prKey, runId);

    try {
      // Build the step graph from the agent's tools/outputs.
      const steps = this.stepsFromAgent(agent);
      const registry = tools ?? this.defaultTools;
      const runner = new AgentRunner(steps, registry, agent.metadata.name);

      const result = await runner.run(event);
      // Override the runner's runId with the orchestrator's for consistent tracking.
      result.runId = runId;

      this.activeRuns.set(runId, result);
      return result;
    } catch (err) {
      const errorResult: RunResult = {
        runId,
        agent: agent.metadata.name,
        status: "failed",
        steps: {},
        finalContext: {},
        trace: [],
        error: err instanceof Error ? err.message : String(err),
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
      };
      this.activeRuns.set(runId, errorResult);
      return errorResult;
    } finally {
      this.prLocks.delete(prKey);
    }
  }

  /**
   * Cancel a run by id. Marks it as cancelled.
   */
  async cancelRun(runId: string): Promise<boolean> {
    const run = this.activeRuns.get(runId);
    if (!run) return false;

    run.status = "cancelled";
    run.error = "Run cancelled by user";
    return true;
  }

  /** Get a run result by id (for trace retrieval). */
  getRun(runId: string): RunResult | undefined {
    return this.activeRuns.get(runId);
  }

  /**
   * Build step definitions from an agent's tool specs.
   *
   * This is the bridge between the declarative `.agent.yml` and the core
   * engine's step graph. Each tool in the agent spec becomes a step that
   * invokes that tool.
   */
  private stepsFromAgent(agent: AgentFile): Step[] {
    const steps: Step[] = [];
    const tools = agent.spec.tools ?? [];

    for (const toolSpec of tools) {
      const stepId = `step-${toolSpec.name}`;
      steps.push({
        id: stepId,
        name: `Run ${toolSpec.name} tool`,
        run: {
          tool: toolSpec.name,
          with: toolSpec.config ?? {},
        },
        dependsOn: [],
        concurrency: "serial",
        retry: agent.spec.retry ?? { maxAttempts: 3, backoff: "exponential" },
        outputs: [{ id: `${toolSpec.name}Output` }],
      });
    }

    return steps;
  }
}

export type { AgentFile, RunResult, ToolRegistry };
export type { Octokit };
