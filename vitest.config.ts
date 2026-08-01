import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      NODE_ENV: "test",
      MONGODB_URI: ""
    },
    exclude: ["node_modules/**", "dist/**", "coverage/**"],
    globals: true,
    restoreMocks: true
  }
});
