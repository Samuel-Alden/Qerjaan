import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Playwright specs live in tests/e2e and run with `pnpm test:e2e`.
    exclude: ["node_modules", "tests/e2e/**"],
  },
});
