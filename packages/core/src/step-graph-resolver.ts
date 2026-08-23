import type {
  Step,
  StepConcurrency,
  StepStatus,
} from "./types";
import { TaskForgeError } from "./types";

/**
 * The step graph resolver.
 *
 * Given a list of `Step` definitions, this module:
 *   1. Validates the graph (no cycles, no missing dependencies).
 *   2. Computes a topological ordering of "waves" — groups of steps that can run
 *      in parallel. Within a wave, all `dependsOn` prerequisites have completed
 *      in an earlier wave.
 *
 * A step with `concurrency: "serial"` forces a new wave even if no dependency
 * requires it, ensuring it runs alone.
 *
 * The resolver is pure (no I/O); the orchestrator consumes the wave list to
 * schedule work.
 */
export class StepGraphResolver {
  constructor(private readonly steps: Step[]) {}

  /** Validate structural integrity of the graph. Throws on any error. */
  validate(): void {
    const ids = new Set<string>();
    for (const step of this.steps) {
      if (ids.has(step.id)) {
        throw new TaskForgeError(
          `Duplicate step id "${step.id}"`,
          "DUPLICATE_STEP",
        );
      }
      ids.add(step.id);
    }

    for (const step of this.steps) {
      if (step.dependsOn) {
        for (const dep of step.dependsOn) {
          if (!ids.has(dep)) {
            throw new TaskForgeError(
              `Step "${step.id}" depends on unknown step "${dep}"`,
              "MISSING_DEPENDENCY",
            );
          }
        }
      }
    }

    const cycle = detectCycle(this.steps);
    if (cycle) {
      throw new TaskForgeError(
        `Step graph has a cycle: ${cycle.join(" -> ")}`,
        "CYCLIC_GRAPH",
      );
    }
  }

  /**
   * Compute the topological wave ordering.
   * Each wave is a set of step ids that may run concurrently.
   * Returns an array of waves (each wave is a list of step objects).
   */
  resolve(): Step[][] {
    this.validate();

    const remaining = new Set(this.steps.map((s) => s.id));
    const completed = new Set<string>();
    const waves: Step[][] = [];

    while (remaining.size > 0) {
      const waveIds = this.computeReadyWave(remaining, completed);

      if (waveIds.length === 0) {
        // Should not happen after validate(), but guard anyway.
        const leftover = [...remaining].join(", ");
        throw new TaskForgeError(
          `Unresolvable steps remain: ${leftover}`,
          "UNRESOLVABLE_GRAPH",
        );
      }

      const wave: Step[] = [];
      for (const id of waveIds) {
        const step = this.steps.find((s) => s.id === id);
        if (step) wave.push(step);
        remaining.delete(id);
        completed.add(id);
      }

      // A serial step gets its own wave (force isolation).
      const serialStep = wave.find((s) => s.concurrency === "serial");
      if (serialStep) {
        // Re-split: serial step alone, others go to next wave.
        waves.push([serialStep]);
        // Put the rest back into remaining for the next iteration.
        for (const s of wave) {
          if (s.id !== serialStep.id) {
            remaining.add(s.id);
            completed.delete(s.id);
          }
        }
        // Re-add the serial step to completed (already in wave).
        continue;
      }

      waves.push(wave);
    }

    return waves;
  }

  private computeReadyWave(remaining: Set<string>, completed: Set<string>): string[] {
    const ready: string[] = [];
    for (const id of remaining) {
      const step = this.steps.find((s) => s.id === id);
      if (!step) continue;
      const deps = step.dependsOn ?? [];
      if (deps.every((d) => completed.has(d))) {
        ready.push(id);
      }
    }
    return ready;
  }
}

// ---------------------------------------------------------------------------
// Cycle detection (DFS-based)
// ---------------------------------------------------------------------------

interface DepAdj {
  [id: string]: string[];
}

function buildAdjacency(steps: Step[]): DepAdj {
  const adj: DepAdj = {};
  for (const step of steps) {
    adj[step.id] = step.dependsOn ?? [];
  }
  return adj;
}

function detectCycle(steps: Step[]): string[] | null {
  const adj = buildAdjacency(steps);
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color: Record<string, number> = {};
  for (const s of steps) color[s.id] = WHITE;

  let cyclePath: string[] | null = null;

  const dfs = (node: string, path: string[]): boolean => {
    color[node] = GRAY;
    path.push(node);

    const deps = adj[node] ?? [];
    for (const dep of deps) {
      if (color[dep] === GRAY) {
        // Found a cycle. Extract the cycle portion.
        const cycleStart = path.indexOf(dep);
        cyclePath = path.slice(cycleStart).concat(dep);
        return true;
      }
      if (color[dep] === WHITE && dfs(dep, path)) return true;
    }

    path.pop();
    color[node] = BLACK;
    return false;
  };

  for (const s of steps) {
    if (color[s.id] === WHITE) {
      if (dfs(s.id, [])) return cyclePath;
    }
  }

  return null;
}
