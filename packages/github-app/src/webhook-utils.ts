/**
 * Webhook utility functions for the GitHub App.
 *
 * Provides template context building from GitHub webhook payloads,
 * so .agent prompt templates can reference {{.PR.Title}}, {{.PR.Body}}, etc.
 */

import type { PullRequestEvent } from "./types.js";

/**
 * Build a template context object from a GitHub PR webhook payload.
 *
 * The context object maps directly to the `{{.FieldName}}` template variables
 * used in .agent.yml prompt templates:
 *   {{.Repo.Owner}}    → repo owner login
 *   {{.Repo.Name}}     → repo name
 *   {{.Repo.FullName}} → repo full name (owner/repo)
 *   {{.PR.Number}}     → PR number
 *   {{.PR.Title}}      → PR title
 *   {{.PR.Body}}       → PR body
 *   {{.PR.Author}}     → PR author login
 *   {{.PR.Branch}}     → PR head branch
 *   {{.PR.BaseBranch}} → PR base branch
 *   {{.PR.SHA}}        → PR head SHA
 *   {{.PR.DiffUrl}}    → PR diff URL
 *   {{.PR.HTMLUrl}}    → PR HTML URL
 */
export function buildTemplateContext(
  payload: PullRequestEvent,
  agentPath: string,
): Record<string, unknown> {
  return {
    Repo: {
      Owner: payload.repository.owner.login,
      Name: payload.repository.name,
      FullName: payload.repository.full_name,
      DefaultBranch: payload.repository.default_branch,
    },
    PR: {
      Number: payload.pull_request.number,
      Title: payload.pull_request.title,
      Body: payload.pull_request.body ?? "",
      Author: payload.pull_request.user?.login ?? "unknown",
      Branch: payload.pull_request.head.ref,
      BaseBranch: payload.pull_request.base.ref,
      SHA: payload.pull_request.head.sha,
      HTMLUrl: payload.pull_request.html_url,
      DiffUrl: payload.pull_request.diff_url,
    },
    Author: payload.pull_request.user?.login ?? "unknown",
    AgentPath: agentPath,
    TriggeredAt: new Date().toISOString(),
  };
}

/**
 * Get the list of changed files from a PR's diff.
 * For production use, this fetches the diff from the GitHub API.
 * For testing, it can be provided directly.
 */
export function getChangedFiles(diff: string | undefined): string[] {
  if (!diff) return [];

  const lines = diff.split("\n");
  const files: string[] = [];
  for (const line of lines) {
    // Git diff format: "diff --git a/src/file.ts b/src/file.ts"
    const match = line.match(/^diff --git\s+["']?(a\/)?(.+?)["']?\s+["']?(b\/)?(.+?)["']?/);
    if (match) {
      const filePath = match[2];
      if (filePath && !files.includes(filePath)) {
        files.push(filePath);
      }
    }
  }
  return files;
}

/**
 * Simple glob matcher supporting ** and * patterns.
 * Used for trigger path filtering.
 */
export function globMatch(pattern: string, path: string): boolean {
  let regex = "^";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*") {
      if (pattern[i + 1] === "*") {
        regex += ".*";
        i++;
        if (pattern[i + 1] === "/") i++;
      } else {
        regex += "[^/]*";
      }
    } else if (c === "?") {
      regex += "[^/]";
    } else if (c === "." || c === "+" || c === "^" || c === "$" || c === "(" || c === ")" || c === "[" || c === "]" || c === "{" || c === "}" || c === "|" || c === "\\") {
      regex += "\\" + c;
    } else {
      regex += c;
    }
  }
  regex += "$";
  return new RegExp(regex).test(path);
}

/**
 * Check if any of the changed files match the path filter patterns.
 */
export function matchesPathFilter(paths: string[] | undefined, changedFiles: string[]): boolean {
  if (!paths || paths.length === 0) return true;
  return changedFiles.some((file) => paths.some((pattern) => globMatch(pattern, file)));
}
