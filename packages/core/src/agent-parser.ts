import YAML from "yaml";
import type { AgentFile } from "./types";
import { TaskForgeError } from "./types";

/**
 * Parse a `.agent.yml` file into a validated `AgentFile` object.
 *
 * This is the entry point for all agent definitions. It validates the top-level
 * structure (apiVersion, kind, metadata, spec) and returns the parsed agent.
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

    const metadata = obj.metadata as { name?: string; [k: string]: unknown } | undefined;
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

    return {
      apiVersion: obj.apiVersion as "taskforge.dev/v1",
      kind: "Agent",
      metadata: {
        name: metadata.name,
        namespace: metadata.namespace as string | undefined,
      },
      spec: {
        description: spec.description as string | undefined,
        model: spec.model,
        triggers: spec.triggers as AgentFile["spec"]["triggers"],
        prompts: spec.prompts as AgentFile["spec"]["prompts"],
        tools: spec.tools as AgentFile["spec"]["tools"],
        outputs: spec.outputs as AgentFile["spec"]["outputs"],
        timeout: spec.timeout as string | undefined,
        retry: spec.retry as AgentFile["spec"]["retry"],
      },
    };
  }
}

export function parseAgent(content: string): AgentFile {
  return new AgentParser().parse(content);
}

export function parseAgentSync(content: string): AgentFile {
  return new AgentParser().parse(content);
}
