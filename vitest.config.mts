import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // The integration tests may start an in-memory MongoDB, which can take a while the first time.
    hookTimeout: 120_000,
  },
});
