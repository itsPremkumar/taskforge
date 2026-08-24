import YAML from "yaml";
import type {
  AgentFile,
  Step,
  TriggerSpec,
  TriggerAction,
  PromptSpec,
  ToolSpec,
  OutputSpec,
} from "./types";
import { TaskForgeError } from "./types";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Parse a `.agent.yml` file into a validated `AgentFile` object.
 *
 * This is the entry point for all agent definitions. It validates the top-level
 * structure (apiVersion, kind, metadata, spec) and returns the parsed agent.
 *
 * The parser supports two step formats for backward compatibility:
 *   1. SDK-style (snake_case, string run):  run: shell, depends_on: [stepA]
 *   2. Core-style (camelCase, object run):  run: { tool: "shell" }, dependsOn: [stepA]
 *
 * Both are normalized to the core Step type.
 */
export class AgentParser {
  /**
   * Parse raw YAML string content into an `AgentFile`.
   * Throws `TaskForgeError` if the YAML is malformed or the structure is invalid.
   */
  parse(content: string): AgentFile {
    let parsed: unknown;
    try {
      parsed = YAML.parse(content);
    } catch (err) {
      throw new TaskForgeError(
        `Invalid YAML: ${err instanceof Error ? err.message : String(err)}`,
        "YAML_PARSE_ERROR",
      );
    }

    if (parsed === null || typeof parsed !== "object") {
      throw new TaskForgeError("Agent file is empty or not a valid object", "INVALID_AGENT_FILE");
    }

    return this.validate(parsed as Record<string, unknown>);
  }

  /**
   * Parse an `AgentFile` from a JS object (useful for programmatic composition
   * or test fixtures).
   */
  validate(obj: Record<string, unknown>): AgentFile {
    if (obj.apiVersion !== "taskforge.dev/v1") {
      throw new TaskForgeError(
        `Expected apiVersion "taskforge.dev/v1", got "${obj.apiVersion}"`,
        "INVALID_API_VERSION",
      );
    }

    if (obj.kind !== "Agent") {
      throw new TaskForgeError(`Expected kind "Agent", got "${obj.kind}"`, "INVALID_KIND");
    }

    const metadata = obj.metadata as { name?: string; namespace?: string; [k: string]: unknown } | undefined;
    if (!metadata || !metadata.name) {
      throw new TaskForgeError("metadata.name is required", "MISSING_METADATA_NAME");
    }

    const spec = obj.spec as {
      model?: string;
      prompts?: unknown;
      tools?: unknown;
      [k: string]: unknown;
    } | undefined;
    if (!spec) {
      throw new TaskForgeError("spec is required", "MISSING_SPEC");
    }

    if (!spec.model) {
      throw new TaskForgeError("spec.model is required", "MISSING_MODEL");
    }

    if (!spec.prompts) {
      throw new TaskForgeError("spec.prompts is required", "MISSING_PROMPTS");
    }

    if (!spec.tools || !Array.isArray(spec.tools)) {
      throw new TaskForgeError("spec.tools must be an array", "INVALID_TOOLS");
    }

    // Normalize triggers
    const rawTriggers = spec.triggers as unknown[] | undefined;
    const triggers: TriggerSpec[] | undefined = rawTriggers
      ? rawTriggers.map((t) => ({
          event: this.normalizeTriggerEvent(t as Record<string, unknown>),
          actions: this.normalizeTriggerActions(t as Record<string, unknown>) as TriggerAction[] | undefined,
          paths: this.normalizeTriggerPaths(t as Record<string, unknown>),
        }))
      : undefined;

    // Normalize prompts
    const rawPrompts = spec.prompts as Record<string, unknown>;
    const prompts: PromptSpec = {
      system: rawPrompts.system as string | undefined,
      onEvent: (rawPrompts.on_event ?? rawPrompts.onEvent) as string | undefined,
      steps: (rawPrompts.steps as Record<string, string> | undefined) ?? {},
    };

    // Normalize tools
    const rawTools = spec.tools as unknown[] | undefined;
    const tools: ToolSpec[] = rawTools
      ? rawTools.map((t) => this.normalizeToolSpec(t as Record<string, unknown>))
      : [];

    // Normalize outputs
    const rawOutputs = spec.outputs as unknown[] | undefined;
    const outputs: OutputSpec[] | undefined = rawOutputs
      ? rawOutputs.map((o) => this.normalizeOutputSpec(o as Record<string, unknown>)) as OutputSpec[]
      : undefined;

    // Normalize steps
    const rawSteps = spec.steps as unknown[] | undefined;
    const steps = rawSteps ? rawSteps.map((s, i) => this.normalizeStep(s as Record<string, unknown>, i)) : [];

    return {
      apiVersion: obj.apiVersion as "taskforge.dev/v1",
      kind: "Agent",
      metadata: {
        name: metadata.name,
        namespace: metadata.namespace,
      },
      spec: {
        description: spec.description as string | undefined,
        model: spec.model,
        triggers,
        prompts,
        tools,
        outputs,
        env: spec.env as Record<string, string> | undefined,
        steps,
        timeout: spec.timeout as string | undefined,
        retry: spec.retry as AgentFile["spec"]["retry"],
      },
    };
  }

  /** Normalize the event field of a trigger spec. */
  private normalizeTriggerEvent(t: Record<string, unknown>): TriggerSpec["event"] {
    const event = String(t.event ?? t.type ?? "pull_request");
    const validEvents: TriggerSpec["event"][] = ["pull_request", "issue_comment", "push", "schedule", "workflow_dispatch"];
    if (validEvents.includes(event as TriggerSpec["event"])) {
      return event as TriggerSpec["event"];
    }
    return "pull_request"; // fallback
  }

  /** Normalize the actions field of a trigger spec. */
  private normalizeTriggerActions(t: Record<string, unknown>): string[] | undefined {
    if (t.actions) {
      return Array.isArray(t.actions) ? t.actions.map(String) : [String(t.actions)];
    }
    return undefined;
  }

  /** Normalize the paths field of a trigger spec. */
  private normalizeTriggerPaths(t: Record<string, unknown>): string[] | undefined {
    if (t.paths) {
      return Array.isArray(t.paths) ? t.paths.map(String) : [String(t.paths)];
    }
    return undefined;
  }

  /** Normalize a tool spec. Supports { name: "shell" } and { name: "shell", config: {} }. */
  private normalizeToolSpec(t: Record<string, unknown>): ToolSpec {
    return {
      name: String(t.name ?? t.tool ?? ""),
      config: t.config as Record<string, unknown> | undefined,
    };
  }

  /** Normalize an output spec. */
  private normalizeOutputSpec(o: Record<string, unknown>): OutputSpec {
    return {
      type: o.type as OutputSpec["type"],
      name: o.name ? String(o.name) : undefined,
      description: o.description ? String(o.description) : undefined,
    };
  }

  /**
   * Normalize a step definition from the YAML format to the core Step type.
   *
   * Supports two formats:
   *   SDK-style: { id: "step1", name: "Do thing", run: "shell", with: {...}, depends_on: ["step0"] }
   *   Core-style: { id: "step1", name: "Do thing", run: { tool: "shell", with: {...}, prompt: "..." }, dependsOn: ["step0"] }
   *
   * Both are normalized to the core Step interface.
   */
  private normalizeStep(raw: Record<string, unknown>, index: number): Step {
    const id = String(raw.id ?? raw.name ?? `step-${index}`);

    // Normalize `run` field — can be a string or an object
    let run: Step["run"];
    const rawRun = raw.run;
    if (typeof rawRun === "string") {
      // SDK-style: `run: "shell"` or `run: "echo hello"`
      // If it looks like a command (has spaces or starts with known commands), treat as inline shell
      if (rawRun.includes(" ") || rawRun.startsWith("echo") || rawRun.startsWith("git") || rawRun.startsWith("npx")) {
        run = {
          tool: "shell",
          with: { run: rawRun },
        };
      } else {
        run = { tool: rawRun };
      }
    } else if (rawRun && typeof rawRun === "object" && !Array.isArray(rawRun)) {
      const rr = rawRun as Record<string, unknown>;
      const withParams: Record<string, unknown> = {};
      if (rr.with && typeof rr.with === "object" && !Array.isArray(rr.with)) {
        Object.assign(withParams, rr.with);
      }
      if (rr.prompt) {
        withParams.prompt = rr.prompt;
      }
      run = {
        agent: rr.agent as string | undefined,
        tool: rr.tool ? String(rr.tool) : undefined,
        prompt: rr.prompt as string | undefined,
        with: Object.keys(withParams).length > 0 ? withParams : undefined,
      };
    } else {
      run = { tool: String(rawRun ?? "") };
    }

    // Normalize `depends_on` / `dependsOn`
    const rawDeps = raw.depends_on ?? raw.dependsOn;
    const dependsOn = rawDeps
      ? Array.isArray(rawDeps) ? rawDeps.map(String) : [String(rawDeps)]
      : undefined;

    // Normalize step-level `with` (when run was a string, step-level with is on the step)
    const stepWith = raw.with as Record<string, unknown> | undefined;
    if (stepWith && typeof rawRun === "string") {
      run = { ...run, with: { ...(run.with as Record<string, unknown> | undefined), ...stepWith } };
    }

    return {
      id,
      name: raw.name as string | undefined,
      description: raw.description as string | undefined,
      run,
      dependsOn,
      concurrency: (raw.concurrency as Step["concurrency"]) ?? "parallel",
      retry: raw.retry as Step["retry"] ?? undefined,
      timeout: raw.timeout as string | undefined,
      outputs: raw.outputs
        ? (raw.outputs as unknown[]).map((o) => {
            const out = o as Record<string, unknown>;
            return { id: String(out.id ?? ""), description: out.description as string | undefined };
          })
        : undefined,
    } as Step;
  }
}

/**
 * Parse a `.agent.yml` file content string into an `AgentFile`.
 */
export function parseAgent(content: string): AgentFile {
  return new AgentParser().parse(content);
}

/**
 * Parse a `.agent.yml` file content string into an `AgentFile`.
 * (Alias for {@link parseAgent}, for backward compatibility with the SDK.)
 */
export function parseAgentSync(content: string): AgentFile {
  return new AgentParser().parse(content);
}

/**
 * Load and parse an `.agent.yml` file from the filesystem.
 *
 * @param filePath Path to the .agent.yml file (relative to cwd if not absolute)
 * @param cwd Working directory to resolve relative paths from (defaults to process.cwd())
 */
export function loadAgentFile(filePath: string, cwd: string = process.cwd()): AgentFile {
  const absPath = resolve(cwd, filePath);
  if (!existsSync(absPath)) {
    throw new TaskForgeError(`Agent file not found: ${absPath}`, "FILE_NOT_FOUND");
  }
  const content = readFileSync(absPath, "utf-8");
  return new AgentParser().parse(content);
}
