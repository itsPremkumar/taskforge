# Getting Started with TaskForge

TaskForge lets you declare an agent as a single `.agent.yml` file in your repo,
and it runs automatically on GitHub events — observable, auditable, and
version-controlled like any other source file.

This guide gets you from zero to your first agent in five minutes.

---

## 1. Install

### From npm (recommended)

```bash
npm install -g taskforge
```

### From source

```bash
git clone https://github.com/itsPremkumar/taskforge
cd taskforge
npm install
npm run build
npm link   # links the `taskforge` CLI to your PATH
```

### Verify

```bash
taskforge --version        # → TaskForge v0.1.0 (apiVersion: taskforge.dev/v1)
taskforge --help
```

---

## 2. Add your first agent

Create a `.agent.yml` file in your repo. The canonical location is
`.taskforge/agents/<name>.agent.yml`, but root-level files work too.

```bash
mkdir -p .taskforge/agents
cat > .taskforge/agents/pr-summary.agent.yml <<'EOF'
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: pr-summary
  description: Summarizes a PR for the release notes
  version: 0.1.0
spec:
  description: Posts a summary of each PR as a comment.
  model: "anthropic/claude-3.5-sonnet"
  prompts:
    system: |
      You are a release-notes writer. Summarize this PR in three bullets.
    on_event: |
      PR title: {{.PR.Title}}
      Author: {{.PR.Author}}
      ---
      {{.PR.Body}}
  tools:
    - name: github
    - name: git
  steps:
    - id: summarize
      name: "Write summary"
      run: github
      description: Posts a 3-bullet summary as a PR comment.
  outputs:
    - type: pr_comment
EOF
```

---

## 3. Run it locally

Run the agent against the current repo to validate it before wiring up GitHub:

```bash
taskforge run .taskforge/agents/pr-summary.agent.yml --on pr --trace trace.json
```

You should see a JSON trace written to `trace.json` with one step recorded.

### Validate without running

```bash
taskforge validate .taskforge/agents/pr-summary.agent.yml
# → ✓ valid agent: pr-summary (taskforge.dev/v1)
```

---

## 4. Use the SDK programmatically

The TaskForge SDK (`@taskforge/sdk`) gives you a programmatic API to load,
execute, and observe agents from any Node.js / TypeScript project — no CLI
required.

```bash
npm install @taskforge/sdk
```

```ts
import { TaskForge, loadAgent } from "@taskforge/sdk";

// Option A: load from a .agent.yml file on disk
const agent = await loadAgent(".taskforge/agents/pr-summary.agent.yml");

// Option B: build a spec in-memory (handy for tests)
import { parseAgentSource } from "@taskforge/sdk/parser";
const { spec } = parseAgentSource(myYaml, "inline.agent.yml");

// Execute with event hooks
const trace = await agent.run({
  cwd: "/path/to/repo",
  hooks: {
    onStep: ({ trace, step }) => {
      console.log(`${step.name}: ${step.status}`);
    },
    onComplete: ({ trace }) => {
      console.log(`Run ${trace.status}: ${trace.summary}`);
    },
    onError: ({ error }) => {
      console.error("Run failed:", error.message);
    },
  },
});

console.log(JSON.stringify(trace, null, 2));
```

---

## 5. Wire up the GitHub App

1. Install the [TaskForge GitHub App](https://github.com/apps/taskforge) on
   your repository.
2. Commit a `.agent.yml` file to the branch you want the agent to run on.
3. Open a pull request — the agent runs automatically and posts its result as
   a PR comment.

See the [CI/CD integration guide](15-guides/ci-cd-integration.md) for
self-hosted and Action-based setups.

---

## Next steps

- Read the [concepts guide](05-concepts.md) to understand apps, steps,
  services, and context.
- Browse the [`.agent` file reference](10-agent-file-reference.md) for the
  full schema.
- Check out the [working examples](../examples/) for copy-pasteable agents.
