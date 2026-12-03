import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: [
      "app/**/*.test.{ts,tsx}",
      "components/**/*.test.{ts,tsx}",
      "features/**/*.test.{ts,tsx}",
      "lib/**/*.test.{ts,tsx}",
      "packages/**/*.test.{ts,tsx}",
    ],
    environment: "node",
  },
});
