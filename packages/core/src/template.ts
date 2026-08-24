/**
 * Minimal template engine for .agent prompt substitution.
 *
 * Supports Go-style `{{.Field.Path}}` variables using a lightweight
 * recursive descent parser. This avoids a heavy dependency while
 * providing the templating surface the .agent spec requires.
 *
 * Context variables are resolved against a data object using dotted paths:
 *   {{.PR.Title}}     → data.PR.Title
 *   {{.StepName.Output}} → data.StepName.Output
 *   {{.Repo.Owner}}    → data.Repo.Owner
 */

export type TemplateData = Record<string, unknown>;

/**
 * Render a template string, substituting `{{.Field.Path}}` variables.
 *
 * Unknown variables are silently replaced with an empty string.
 * `{{` escapes are handled via `replaceTemplateLiterals`.
 */
export function renderTemplate(template: string, data: TemplateData): string {
  if (!template) return "";
  let result = "";
  let i = 0;

  while (i < template.length) {
    // Look for {{
    if (template[i] === "{" && template[i + 1] === "{") {
      const end = template.indexOf("}}", i + 2);
      if (end === -1) {
        // No closing }} — emit literally
        result += template.slice(i);
        break;
      }
      const inner = template.slice(i + 2, end).trim();
      // Check for field access (starts with .)
      const pathMatch = /^(\.)(.+)$/.exec(inner);
      if (pathMatch) {
        const value = resolvePath(data, pathMatch[2]);
        result += formatValue(value);
      } else if (inner.startsWith(".") === false) {
        // Not a valid template var — emit literally
        result += template.slice(i, end + 2);
      } else {
        // Bare . — emit empty
        result += "";
      }
      i = end + 2;
    } else {
      result += template[i];
      i++;
    }
  }
  return result;
}

/**
 * Render the system prompt from an AgentFile's prompts.system field.
 */
export function renderSystemPrompt(system: string | undefined, data: TemplateData): string {
  return renderTemplate(system ?? "", data);
}

/**
 * Render the on_event prompt from an AgentFile's prompts.onEvent field.
 */
export function renderEventPrompt(onEvent: string | undefined, data: TemplateData): string {
  return renderTemplate(onEvent ?? "", data);
}

// ---------------------------------------------------------------------------
// Path resolution
// ---------------------------------------------------------------------------

function resolvePath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return JSON.stringify(val);
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}
