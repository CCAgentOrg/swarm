import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // PGlite WASM instances run in parallel per test file; under load
    // individual tests can exceed 30s even though each is fast standalone.
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
