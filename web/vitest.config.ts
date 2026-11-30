import { defineConfig } from "vitest/config";

// Tests read the built site in dist/, so `npm test` builds first (package.json). Node, not jsdom: nothing here renders.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
