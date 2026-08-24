import type { AgentFile, TriggerSpec, TriggerAction } from "@taskforge/core";
import { parseAgent } from "@taskforge/core";
import { TaskForgeError } from "@taskforge/core";

/**
 * Agent definition file discovery for a GitHub repository.
 *
 * Per the TaskForge spec, `.agent` files live at either:
 *   - `.taskforge/agents/<name>.agent.yml`
 *   - root-level `<name>.agent.yml`
 *
 * This module discovers and parses those files from a repository's file tree.
 */
export class AgentDiscovery {
  /**
   * Discover all `.agent.yml` files from a filesystem representation.
   *
   * @param fileMap - a map of relative path -> file content
   */
  discoverAll(fileMap: Map<string, string>): { path: string; agent: AgentFile }[] {
    const results: { path: string; agent: AgentFile }[] = [];

    for (const [path, content] of fileMap) {
      if (this.isAgentFile(path)) {
        const agent = parseAgent(content);
        results.push({ path, agent });
      }
    }

    return results;
  }

  /**
   * Discover a single agent by name. Looks in both canonical locations.
   */
  discoverByName(fileMap: Map<string, string>, name: string): { path: string; agent: AgentFile } | null {
    const candidates = [
      `.taskforge/agents/${name}.agent.yml`,
      `${name}.agent.yml`,
    ];

    for (const path of candidates) {
      const content = fileMap.get(path);
      if (content !== undefined) {
        const agent = parseAgent(content);
        return { path, agent };
      }
    }

    return null;
  }

  /**
   * Filter discovered agents to those whose triggers match the given event.
   */
  matchTriggers(
    agents: { path: string; agent: AgentFile }[],
    event: "pull_request" | "issue_comment" | "push" | "schedule",
    action: string,
  ): { path: string; agent: AgentFile }[] {
    return agents.filter((entry) => {
      const triggers = entry.agent.spec.triggers ?? [];
      return triggers.some(
        (t: TriggerSpec) => t.event === event && (t.actions === undefined || t.actions.includes(action as TriggerAction)),
      );
    });
  }

  private isAgentFile(path: string): boolean {
    return path.endsWith(".agent.yml") || path.endsWith(".agent.yaml");
  }
}

export type { AgentFile };
export { parseAgent, TaskForgeError };
