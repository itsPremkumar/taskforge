import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import YAML from "yaml";
import {
  AGENT_API_VERSION,
  AgentSpec,
  ParsedAgent,
  Trigger,
  ToolConfig,
  Step,
  Output,
  ModelRef,
  TriggerEvent,
  TriggerAction,
} from "./types.js";
import { FileParseError, SchemaError } from "./errors.js";

type YamlDoc = Record<string, unknown>;

/**
 * Parse a YAML `.agent` document. Uses the `yaml` package (full-featured,
 * supports block scalars `|`, lists, anchors, comments, etc).
 */
function parseYaml(input: string): YamlDoc {
  try {
    return (YAML.parse(input) ?? {}) as YamlDoc;
  } catch (e) {
    throw e;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asStr(v: unknown, field: string): string {
  if (typeof v !== "string") throw new SchemaError(`field '${field}' must be a string`);
  return v;
}
function asStrRecord(v: unknown, field: string): Record<string, string> {
  if (!isRecord(v)) throw new SchemaError(`field '${field}' must be a mapping`);
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v)) out[k] = asStr(val, `${field}.${k}`);
  return out;
}
function asStrArray(v: unknown, field: string): string[] {
  if (!Array.isArray(v)) throw new SchemaError(`field '${field}' must be a list`);
  return v.map((x) => asStr(x, field));
}
function asRecordArray<T>(v: unknown, field: string, map: (x: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(v)) throw new SchemaError(`field '${field}' must be a list`);
  return v.map((item) => {
    if (!isRecord(item)) throw new SchemaError(`field '${field}' entries must be maps`);
    return map(item);
  });
}

function parseModel(v: unknown): string | ModelRef {
  if (typeof v === "string") return v;
  if (isRecord(v)) {
    const out: ModelRef = { id: asStr(v.id, "model.id") };
    if (v.maxTokens !== undefined) out.maxTokens = Number(v.maxTokens);
    if (v.temperature !== undefined) out.temperature = Number(v.temperature);
    return out;
  }
  throw new SchemaError("field 'model' must be a string or object");
}

function parseTriggers(v: unknown | undefined): Trigger[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new SchemaError("field 'spec.triggers' must be a list");
  return v.map((t, i) => {
    if (!isRecord(t)) throw new SchemaError(`spec.triggers[${i}] must be a map`);
    const out: Trigger = { event: asStr(t.event, `spec.triggers[${i}].event`) as TriggerEvent };
    if (Array.isArray(t.actions)) out.actions = asStrArray(t.actions, `spec.triggers[${i}].actions`) as unknown as TriggerAction[];
    if (Array.isArray(t.paths)) out.paths = asStrArray(t.paths, `spec.triggers[${i}].paths`);
    return out;
  });
}

function parseTools(v: unknown | undefined): ToolConfig[] {
  if (v === undefined) return [];
  return asRecordArray(v, "spec.tools", (t) => ({
    name: asStr(t.name, "tools.name"),
    config: t.config && isRecord(t.config) ? (t.config as Record<string, unknown>) : undefined,
  }));
}

function parseSteps(v: unknown | undefined): Step[] {
  if (v === undefined) throw new SchemaError("field 'spec.steps' is required");
  return asRecordArray(v, "spec.steps", (s) => ({
    id: asStr(s.id, "steps.id"),
    name: asStr(s.name, "steps.name"),
    run: asStr(s.run, "steps.run"),
    env: s.env ? asStrRecord(s.env, "steps.env") : undefined,
    dependsOn: s.depends_on !== undefined ? (asStrArray(s.depends_on, "steps.depends_on") as unknown as string[]) : (s.dependsOn ? asStrArray(s.dependsOn, "steps.dependsOn") : undefined),
    description: s.description ? asStr(s.description, "steps.description") : undefined,
  }));
}

function parseOutputs(v: unknown | undefined): Output[] {
  if (v === undefined) return [];
  return asRecordArray(v, "spec.outputs", (o) => {
    const type = asStr(o.type, "outputs.type") as Output["type"];
    return {
      type,
      name: o.name ? asStr(o.name, "outputs.name") : undefined,
      trace: o.trace === true,
    };
  });
}

function parsePrompts(v: unknown | undefined): { system: string; onEvent: string; steps?: Record<string, string> } {
  if (v === undefined || v === null) throw new SchemaError("field 'spec.prompts' is required");
  if (!isRecord(v)) throw new SchemaError("field 'spec.prompts' must be a mapping");
  const system = asStr(v.system, "spec.prompts.system");
  // Accept both onEvent (camelCase) and on_event (snake_case) aliases.
  const onEventRaw = v.on_event !== undefined ? v.on_event : v.onEvent;
  const onEvent = asStr(onEventRaw, "spec.prompts.on_event");
  const steps = v.steps && isRecord(v.steps)
    ? asStrRecord(v.steps as Record<string, unknown>, "spec.prompts.steps")
    : undefined;
  return { system, onEvent, steps };
}

/** Shared builder: turns a raw parsed doc into a validated {@link AgentSpec}. */
function buildSpec(doc: YamlDoc, sourcePath: string): ParsedAgent {
  if (!isRecord(doc)) throw new SchemaError("Top-level .agent document must be a mapping");
  const apiVersion = asStr(doc.apiVersion, "apiVersion");
  if (apiVersion !== AGENT_API_VERSION) {
    throw new SchemaError(`Unsupported apiVersion '${apiVersion}'. Expected '${AGENT_API_VERSION}'.`);
  }
  const kind = asStr(doc.kind, "kind");
  if (kind !== "Agent") throw new SchemaError(`Unsupported kind '${kind}'. Expected 'Agent'.`);

  if (!isRecord(doc.spec)) throw new SchemaError("Missing or invalid 'spec' mapping");
  if (!isRecord(doc.metadata)) throw new SchemaError("Missing or invalid 'metadata' mapping");
  const rawSpec = doc.spec as Record<string, unknown>;
  const metaIn = doc.metadata as Record<string, unknown>;

  const spec: AgentSpec = {
    apiVersion,
    kind: "Agent",
    metadata: {
      name: asStr(metaIn.name, "metadata.name"),
      version: metaIn.version ? asStr(metaIn.version, "metadata.version") : undefined,
      description: metaIn.description ? asStr(metaIn.description, "metadata.description") : undefined,
      labels: metaIn.labels && isRecord(metaIn.labels) ? asStrRecord(metaIn.labels, "metadata.labels") : undefined,
      author: metaIn.author ? asStr(metaIn.author, "metadata.author") : undefined,
    },
    spec: {
      description: asStr(rawSpec.description, "spec.description"),
      model: parseModel(rawSpec.model),
      prompts: parsePrompts(rawSpec.prompts),
      tools: parseTools(rawSpec.tools),
      steps: parseSteps(rawSpec.steps),
      outputs: parseOutputs(rawSpec.outputs),
      triggers: parseTriggers(rawSpec.triggers),
      env: rawSpec.env ? asStrRecord(rawSpec.env, "spec.env") : undefined,
    },
  };

  // Cross-field validation
  const errors: string[] = [];
  if (!spec.metadata.name) errors.push("metadata.name must not be empty");
  if (!spec.spec.description) errors.push("spec.description must not be empty");
  if (!spec.spec.prompts.system) errors.push("spec.prompts.system must not be empty");
  if (spec.spec.steps.length === 0) errors.push("spec.steps must contain at least one step");

  const seen = new Set<string>();
  for (const s of spec.spec.steps) {
    if (seen.has(s.id)) errors.push(`duplicate step id: ${s.id}`);
    seen.add(s.id);
  }
  for (const s of spec.spec.steps) {
    for (const dep of s.dependsOn ?? []) {
      if (!seen.has(dep)) errors.push(`step '${s.id}' depends on unknown step '${dep}'`);
    }
  }
  if (errors.length) throw new SchemaError("Agent definition failed validation:", { errors });

  return { spec, sourcePath: resolve(sourcePath), errors: [] };
}

/** Load and validate an `.agent` file from disk.
 *
 * @param filePath absolute or cwd-relative path to a `.agent.yml` file
 * @returns a {@link ParsedAgent} with the validated spec
 * @throws {FileParseError} the file cannot be read or is not valid YAML
 * @throws {SchemaError} the YAML is structurally invalid
 */
export function loadAgentFile(filePath: string): ParsedAgent {
  let raw: string;
  try {
    raw = readFileSync(resolve(filePath), "utf-8");
  } catch (e) {
    throw new FileParseError(`Cannot read agent file: ${filePath}`, e);
  }
  let doc: YamlDoc;
  try {
    doc = parseYaml(raw);
  } catch (e) {
    throw new FileParseError(`Invalid YAML in ${filePath}`, e);
  }
  return buildSpec(doc, filePath);
}

/** Convenience for loading an agent from an in-memory YAML string. */
export function parseAgentSource(yaml: string, sourcePath = "<memory>"): ParsedAgent {
  let doc: YamlDoc;
  try {
    doc = parseYaml(yaml);
  } catch (e) {
    throw new FileParseError(`Invalid YAML in ${sourcePath}`, e);
  }
  return buildSpec(doc, sourcePath);
}

/** Return the directory containing an agent source path. */
export function agentDir(sourcePath: string): string {
  return dirname(resolve(sourcePath));
}
