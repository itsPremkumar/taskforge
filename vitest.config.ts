import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["packages/**/tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
  resolve: {
    alias: {
      "@taskforge/core": resolve(__dirname, "packages/core/src"),
      "@taskforge/github-app": resolve(__dirname, "packages/github-app/src"),
      "@taskforge/test-fixtures": resolve(__dirname, "packages/test-fixtures/src"),
    },
  },
});
