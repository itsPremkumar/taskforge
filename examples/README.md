# TaskForge Examples

Copy-pasteable `.agent.yml` definitions that run on any repo with Node.js +
npm installed. Each uses only built-in tools (`shell`, `git`, `fs`) so no
external API keys are required for a local dry-run.

| Example | Purpose |
|---------|---------|
| [`lint-and-fix.agent.yml`](./lint-and-fix.agent.yml) | eslint + prettier --write, then re-check. |
| [`test-runner.agent.yml`](./test-runner.agent.yml) | Runs the test suite and reports pass/fail. |
| [`pr-summary.agent.yml`](./pr-summary.agent.yml) | Generates a 3-bullet PR summary as a comment. |

## Run an example locally

```bash
# from the taskforge repo root
npx taskforge run examples/lint-and-fix.agent.yml \
  --on pr \
  --trace trace.json
```

## Validate an example

```bash
taskforge validate examples/test-runner.agent.yml
# → ✓ valid agent: test-runner (taskforge.dev/v1)
```

## Run via the SDK

```ts
import { loadAgent } from "@taskforge/sdk";

const agent = await loadAgent("examples/pr-summary.agent.yml");
const trace = await agent.run({
  cwd: "/path/to/your/repo",
  event: { PR: { Title: "Add README" } },
});
console.log(trace.status); // => "succeeded"
```
