import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // e2e/ belongs to Playwright (npm run test:e2e).
  test: { include: ["tests/**/*.test.ts"] },
  resolve: {
    // Lets tests use the same "@/..." imports as the app.
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
});
