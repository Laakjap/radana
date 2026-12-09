import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { NODE_ENV: "test", SESSION_SECRET: "test-secret-test-secret-test-secret-0123", IP_HASH_SALT: "test-salt", CRON_SECRET: "cron-secret-for-tests-only" },
    testTimeout: 20000,
  },
});
