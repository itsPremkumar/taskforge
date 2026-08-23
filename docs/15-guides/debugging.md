# Guide: Debugging Agents

When an agent behaves unexpectedly, TaskForge gives you several levers for
reproducing and diagnosing the issue. This guide walks through them.

---

## 1. Run locally with `--trace`

The fastest way to reproduce a GitHub-triggered failure is to run the same
`.agent` file locally with a captured trace:

```bash
taskforge run .taskforge/agents/my-agent.agent.yml \
  --on pr \
  --trace ./trace.json
```

The `--trace` file is the same JSON the GitHub App attaches to a PR comment.
Open it in your editor or pipe it through `jq`:

```bash
jq '.steps[] | {id, status, output}' trace.json
```

## 2. Inspect step status and tool calls

Every step trace records:

- `status` — `succeeded` / `failed` / `skipped` / `running`.
- `startedAt` / `endedAt` — timestamps.
- `toolCalls` — each tool invocation with its `input`, `output`, `ok` flag.
- `output` — the final captured output.

A failing step shows `status: "failed"` and its `output` contains the error
message. If a step was *skipped*, it had a failed dependency — inspect its
`dependsOn` parents.

## 3. Use the SDK event hooks for live debugging

The SDK exposes `onStep`, `onComplete`, and `onError` hooks so you can observe
a run as it happens:

```ts
import { TaskForge } from "@taskforge/sdk";

const tf = new TaskForge();
const { spec } = await tf.loadAgent(".taskforge/agents/my-agent.agent.yml");

const trace = await tf.run(spec, {
  hooks: {
    onStep: ({ trace, step }) => {
      console.log(`[${step.status}] ${step.name}`);
      if (step.toolCalls) {
        for (const tc of step.toolCalls) {
          console.log(`  tool: ${tc.name} ok=${tc.ok}`);
          if (!tc.ok) console.log(`  output: ${JSON.stringify(tc.output)}`);
        }
      }
    },
    onError: ({ error }) => console.error("RUN ERROR:", error.message),
    onComplete: ({ trace }) => console.log("Final:", trace.status, trace.summary),
  },
  timeoutMs: 120_000,
});
```

## 4. Reproduce with a fixed event payload

GitHub events are templated into `prompts.on_event` via `{{.PR.*}}` variables.
To reproduce exactly what happened on GitHub, pass the same event to `--on`:

```bash
taskforge run .taskforge/agents/my-agent.agent.yml \
  --on pr \
  --event ./testdata/pr-123.json \
  --trace trace.json
```

The `--event` flag injects a JSON document whose keys are substituted into the
prompt template — e.g. `{ "PR": { "Title": "...", "Diff": "..." } }`.

## 5. Dry-run with `--dry-run`

Validate the agent definition and resolve its step graph without executing any
tool calls:

```bash
taskforge run .taskforge/agents/my-agent.agent.yml --dry-run
```

Output:

```
✓ parsed: my-agent (taskforge.dev/v1)
→ steps (2): fetch → review
→ tools: shell, fs, git
→ outputs: pr_comment, artifact(lint-report)
```

## 6. Common failure patterns

| Symptom                       | Likely cause                        | Fix                                  |
|-------------------------------|-------------------------------------|--------------------------------------|
| `step 'x' depends on unknown step 'y'` | Typo in `depends_on`         | Match the `id` exactly.              |
| `field 'model' must be a string or object` | Malformed model field    | Use `"provider/model"` shorthand.    |
| Step is `skipped`             | A dependency failed                 | Fix the failed dependency first.     |
| `No shell tool registered`    | `tools:` list omitted `shell`       | Add `- name: shell` to `tools:`.     |
| Empty `on_event` template     | `{{.PR.Diff}}` not substituted      | Pass `--event` with PR payload.     |

## 7. Logging configuration

Set `TASKFORGE_LOG=debug` for verbose runner internals (step scheduling, tool
dispatch, template resolution). The variable is read once at startup.

```bash
TASKFORGE_LOG=debug taskforge run .taskforge/agents/my-agent.agent.yml
```
