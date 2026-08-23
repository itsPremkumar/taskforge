# Guide: Patterns & Best Practices

How to write `.agent` files that are robust, reviewable, and fast.

---

## Pattern 1: Fail fast with `depends_on`

Structure long agent runs as a dependency chain so a failure stops the train:

```yaml
steps:
  - id: fetch     # cheap, no side effects
    run: git
  - id: typecheck # catches errors before expensive work
    run: "tsc --noEmit"
    depends_on: [fetch]
  - id: tests     # only runs if typecheck passed
    run: "npm test"
    depends_on: [typecheck]
  - id: report
    run: github
    depends_on: [tests]
```

Without `depends_on`, the runner may execute steps in any order. Use it to make
intent explicit and to make code review easier.

## Pattern 2: Separate read and write steps

A reviewer should be able to tell at a glance which steps mutate state. Keep
read-only steps (lint, typecheck, read) separate from write steps (fix, apply,
comment):

```yaml
steps:
  - id: analyze    # reads only
    run: "npx tsx scripts/analyze.ts"
  - id: apply      # writes — gated behind analyze
    run: "npx tsx scripts/auto-fix.ts"
    depends_on: [analyze]
```

## Pattern 3: Output to artifact + PR comment

Every agent should emit both a trace artifact (for the auditable record) and a
human-readable PR comment (for the contributor):

```yaml
outputs:
  - type: pr_comment     # human summary
  - type: artifact
    name: trace
    trace: true          # machine-readable full trace
```

## Pattern 4: Template your prompts

Use `{{.PR.*}}` variables so your system prompt adapts to each event. Keep the
system prompt constant and push all context into `on_event`:

```yaml
prompts:
  system: |
    You are a helpful assistant that reviews code.
  on_event: |
    Context:
    {{ if .PR.Diff }}Diff:
    {{ .PR.Diff }}
    {{ else }}No diff available.{{ end }}
```

## Pattern 5: Pin your model + temperature

Floating model strings drift. Pin to a version and a low temperature for
review-style agents (deterministic output); higher temperature for
exploratory tasks:

```yaml
model:
  id: "anthropic/claude-3.5-sonnet-20241022"
  temperature: 0.2
```

## Pattern 6: Use env for secrets — never inline them

Reference GitHub secrets via `env` resolution, never commit tokens:

```yaml
env:
  GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
  API_KEY: ${{ secrets.MY_API_KEY }}
```

The runner resolves `${{ secrets.X }}` at runtime against the GitHub Actions
`secrets.*` context. For local runs, populate a `.env` file (see `.env.example`).

---

## Testing your agent

1. **Syntax check** — `taskforge validate path/to/agent.agent.yml`.
2. **Dry run** — `taskforge run path/to/agent.agent.yml --dry-run`.
3. **Local run with a fixture event** —
   `taskforge run path/to/agent.agent.yml --event testdata/pr.json --trace trace.json`.
4. **Snapshot the trace** — commit the JSON and diff it in CI to catch
   unexpected behavior changes.

## Performance tips

- Prefer `shell` tool for batched commands (one shell call with `&&` beats many
  round-trips).
- Set a per-step timeout in the tool `config`:
  ```yaml
  tools:
    - name: shell
      config: { timeout: "120s" }
  ```
- Use `paths` filters on `triggers` so the agent only fires when relevant files
  change — this cuts wasted runs dramatically.

## When to split agents

If your `.agent.yml` has more than ~8 steps or mixes unrelated responsibilities,
split it into two agents that share context via a trace artifact:

```yaml
# Agent A produces a trace artifact
outputs:
  - type: artifact
    name: analysis
    trace: true

# Agent B consumes it
steps:
  - id: load-trace
    run: "cat .taskforge/traces/analysis.json"
```
