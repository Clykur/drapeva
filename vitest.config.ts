import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "frontend"),
    },
  },
  test: {
    environment: "node",
    include: ["frontend/__tests__/**/*.test.ts", "backend/__tests__/**/*.test.ts"],
  },
});
