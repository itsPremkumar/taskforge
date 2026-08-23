import { TaskForge, RunOptions } from "./runner.js";
import { AgentSpec, ParsedAgent, RunTrace } from "./types.js";

export { TaskForge, RunOptions, RunTrace } from "./runner.js";
export type { AgentSpec, ParsedAgent };

/** A configured agent ready for execution. */
export interface ConfiguredAgent {
  /** The validated agent spec. */
  readonly spec: AgentSpec;
  /** Path the agent was loaded from (or `<memory>`). */
  readonly sourcePath: string;
  /** Execute the agent. Returns the finished run trace. */
  run(opts?: RunOptions): Promise<RunTrace>;
}

/**
 * Load a `.agent` file from disk and return a {@link ConfiguredAgent}.
 *
 * @example
 * ```ts
 * const agent = await loadAgent(".taskforge/agents/lint-and-fix.agent.yml");
 * const trace = await agent.run({ onStep: s => console.log(s.step.name) });
 * ```
 */
export async function loadAgent(filePath: string): Promise<ConfiguredAgent> {
  const tf = new TaskForge();
  const parsed: ParsedAgent = await tf.loadAgent(filePath);
  return createConfiguredAgent(tf, parsed.spec, parsed.sourcePath);
}

/**
 * Create a {@link ConfiguredAgent} from an in-memory YAML string or a
 * pre-parsed spec. Handy for tests, example runners, and the SDK smoke test.
 *
 * @example
 * ```ts
 * const yaml = readFileSync("lint.agent.yml", "utf-8");
 * const { createAgent } = await import("@taskforge/sdk");
 * const agent = await createAgent(yaml, { event: { prTitle: "fix: x" } });
 * ```
 */
export async function createAgent(
  source: string,
  opts: { sourcePath?: string; parseYaml?: boolean } = {},
): Promise<{ agent: ConfiguredAgent; tf: TaskForge }> {
  const tf = new TaskForge();
  let spec: AgentSpec;
  if (opts.parseYaml) {
    const { parseAgentSource } = await import("./parser.js");
    const parsed = parseAgentSource(source, opts.sourcePath ?? "<memory>");
    spec = parsed.spec;
  } else {
    spec = source as unknown as AgentSpec;
  }
  const agent = createConfiguredAgent(tf, spec, opts.sourcePath ?? "<memory>");
  return { agent, tf };
}

function createConfiguredAgent(tf: TaskForge, spec: AgentSpec, sourcePath: string): ConfiguredAgent {
  return {
    spec,
    sourcePath,
    run(opts?: RunOptions): Promise<RunTrace> {
      return tf.run(spec, opts);
    },
  };
}

export default loadAgent;
