import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    // Lets tests use the same "@/..." imports as the app.
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
});
