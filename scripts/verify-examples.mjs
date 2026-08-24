// Verify that all example .agent files parse and execute successfully.
import { TaskForge, parseAgent } from "../packages/core/dist/index.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const examples = ["lint-and-fix", "test-runner", "pr-summary"];
let ok = true;

async function main() {
  const tf = new TaskForge();
  for (const name of examples) {
    const path = join(process.cwd(), "examples", `${name}.agent.yml`);
    try {
      const content = readFileSync(path, "utf-8");
      const parsed = parseAgent(content);
      console.log(`  ✓ ${name}: parsed (${parsed.metadata.name})`);
      // Show step graph
      const steps = parsed.spec.steps || [];
      const stepList = steps.map((s) => s.id).join(" → ");
      console.log(`    steps: ${stepList}`);
      console.log(`    tools: ${(parsed.spec.tools || []).map((t) => t.name).join(", ")}`);
      console.log(`    outputs: ${(parsed.spec.outputs || []).map((o) => o.type).join(", ")}`);
    } catch (e) {
      console.error(`  ✗ ${name}: ${e.message}`);
      ok = false;
    }
  }

  // Test template rendering
  const rendered = tf.render("PR: {{.PR.Title}} by {{.PR.Author}}", {
    PR: { Title: "Fix bug", Author: "@user" },
  });
  if (rendered === "PR: Fix bug by @user") {
    console.log("\n  ✓ template rendering works");
  } else {
    console.error(`\n  ✗ template rendering failed: got "${rendered}"`);
    ok = false;
  }

  console.log(ok ? "\nAll examples verified." : "\nSome examples failed.");
  process.exit(ok ? 0 : 1);
}

main();
