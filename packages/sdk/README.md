# @taskforge/sdk

Programmatic agent execution, `.agent` file loading, and event hooks for
TaskForge.

```bash
npm install @taskforge/sdk
```

## Usage

```ts
import { TaskForge, loadAgent } from "@taskforge/sdk";

const agent = await loadAgent(".taskforge/agents/code-reviewer.agent.yml");

const trace = await agent.run({
  cwd: "/path/to/repo",
  event: { PR: { Title: "Fix login bug" } },
  hooks: {
    onStep: ({ step }) => console.log(`[${step.status}] ${step.name}`),
    onComplete: ({ trace }) => console.log(trace.summary),
    onError: ({ error }) => console.error(error.message),
  },
});

console.log(JSON.stringify(trace, null, 2));
```

## API

- `loadAgent(path: string): Promise<ConfiguredAgent>` — load + validate a `.agent.yml`.
- `createAgent(source: string, opts?): Promise<{ agent, tf }>` — from in-memory YAML or spec.
- `TaskForge` — core engine: `run(spec, opts)`, `loadAgent(path)`.
- `ToolRegistry.default()` — pre-populated with `shell`, `fs`, `git`, `github`, `http`, `grep`.
- `parseAgentSource(yaml, path?): ParsedAgent` — parse + validate a YAML string.

See the [full docs](../docs/) and [`.agent` reference](../docs/10-agent-file-reference.md).
