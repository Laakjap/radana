import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  // Next's tsconfig keeps JSX as-is for its own compiler; tests render pages, so compile it here.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { NODE_ENV: "test", SESSION_SECRET: "test-secret-test-secret-test-secret-0123", IP_HASH_SALT: "test-salt", CRON_SECRET: "cron-secret-for-tests-only" },
    testTimeout: 20000,
    // With TEST_DATABASE_URL (npm run test:postgres) every file shares one local database: run files one at a time.
    globalSetup: ["tests/pg-setup.ts"],
    fileParallelism: !process.env.TEST_DATABASE_URL,
  },
});
