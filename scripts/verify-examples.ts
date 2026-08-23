// Verify that all example .agent files parse and execute successfully.
import { TaskForge } from "./packages/sdk/src/runner";
import { loadAgentFile } from "./packages/sdk/src/parser";
import { join } from "node:path";

const examples = ["lint-and-fix", "test-runner", "pr-summary"];
let ok = true;

async function main() {
  for (const name of examples) {
    const path = join(process.cwd(), "examples", `${name}.agent.yml`);
    try {
      const parsed = loadAgentFile(path);
      const tf = new TaskForge();
      const trace = await tf.run(parsed.spec, { cwd: process.cwd(), timeoutMs: 30000 });
      const statuses = trace.steps.map((s) => `${s.id}=${s.status}`);
      console.log(`✓ ${name}: parsed + ran → ${trace.status} [${statuses.join(", ")}]`);
    } catch (e: any) {
      console.error(`✗ ${name}: ${e.message}`);
      ok = false;
    }
  }
  console.log(ok ? "\nAll examples verified." : "\nSome examples failed.");
  process.exit(ok ? 0 : 1);
}

main();
