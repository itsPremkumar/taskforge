import { TaskForge } from "./runner.js";
import { parseAgentSource } from "./parser.js";
import { SchemaError } from "./errors.js";
import { describe, it, expect } from "vitest";

/**
 * A fixture `.agent` definition in YAML form. Mirrors the schema in
 * docs/10-agent-file-reference.md so the smoke test doubles as a schema test.
 * Uses snake_case aliases (`on_event`, `depends_on`) — the parser normalises
 * both snake_case and camelCase for ergonomic YAML authoring.
 */
const fixtureYaml = `
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: lint-and-fix
  description: "Run a linter then auto-fix issues"
  version: "0.1.0"
spec:
  description: "Runs eslint then prettier --write on the changed files."
  model: "anthropic/claude-3.5-sonnet"
  triggers:
    - event: pull_request
      actions: [opened, synchronize]
  prompts:
    system: |
      You are an automated code reviewer. Run lint, fix what you can,
      and summarize.
    on_event: |
      PR: {{.PR.Title}}
  tools:
    - name: shell
    - name: fs
  steps:
    - id: lint
      name: "Run eslint"
      run: shell
      description: "Check for lint errors"
    - id: fix
      name: "Auto-fix"
      run: "echo 'no lint errors found'"
      depends_on: [lint]
  outputs:
    - type: pr_comment
    - type: artifact
      name: lint-report
`;

describe("TaskForge SDK smoke test", () => {
  it("parses + validates a well-formed .agent definition", () => {
    const parsed = parseAgentSource(fixtureYaml, "lint-and-fix.agent.yml");
    expect(parsed.spec.metadata.name).toBe("lint-and-fix");
    expect(parsed.spec.metadata.version).toBe("0.1.0");
    expect(parsed.spec.spec.model).toBe("anthropic/claude-3.5-sonnet");
    expect(parsed.spec.spec.prompts.system).toContain("automated code reviewer");
    expect(parsed.spec.spec.tools.length).toBe(2);
    expect(parsed.spec.spec.steps.length).toBe(2);
    expect(parsed.spec.spec.triggers?.[0]?.event).toBe("pull_request");
    expect(parsed.errors).toEqual([]);
  });

  it("executes steps respecting dependsOn ordering", async () => {
    const parsed = parseAgentSource(fixtureYaml, "lint-and-fix.agent.yml");
    const tf = new TaskForge();
    const trace = await tf.run(parsed.spec, {
      cwd: "/tmp",
      hooks: {
        onStep: (e) => {
          expect(e.step.status).not.toBe("running");
        },
      },
    });
    expect(trace.status).toBe("succeeded");
    expect(trace.steps.map((s) => s.id)).toEqual(["lint", "fix"]);
  });

  it("records tool calls on shell steps", async () => {
    const parsed = parseAgentSource(fixtureYaml, "lint-and-fix.agent.yml");
    const tf = new TaskForge();
    const trace = await tf.run(parsed.spec, { cwd: "/tmp" });
    const fixStep = trace.steps.find((s) => s.id === "fix");
    expect(fixStep?.toolCalls?.length).toBeGreaterThan(0);
    expect(fixStep?.toolCalls?.[0].name).toBe("shell");
  });

  it("reports schema errors for a broken definition", () => {
    // Missing the required `steps` field and empty prompts → validation error
    const bad = `
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: bad
spec:
  description: "missing steps"
  model: "gpt-4"
  prompts:
    system: ""
    on_event: ""
  tools: []
  outputs: []
`;
    expect(() => parseAgentSource(bad)).toThrow(SchemaError);
  });

  it("exposes static version + apiVersion", () => {
    expect(TaskForge.version).toBe("0.1.0");
    expect(TaskForge.apiVersion).toBe("taskforge.dev/v1");
  });
});
