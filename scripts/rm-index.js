// Remove node_modules and dist from the git index using Node.js child_process.
const { execSync } = require("child_process");
const { readdirSync, statSync } = require("fs");
const path = require("path");

const root = process.cwd();
let removed = 0;

function walk(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.name === "node_modules" || e.name === "dist") {
      // remove this entire directory tree from the index
      const rel = path.relative(root, full);
      try {
        execSync(`git rm -r --cached -- "${rel}"`, { stdio: "pipe" });
        removed++;
        console.log(`removed from index: ${rel}`);
      } catch (e) {
        // maybe empty or already removed
      }
      continue;
    }
    if (e.isDirectory()) walk(full);
  }
}

walk(root);
console.log(`Total directories removed from index: ${removed}`);
