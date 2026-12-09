import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The commit this build came from, shown in Settings → Privacy so the live site can be tied to its source
  // (src/lib/buildInfo.ts). Vercel sets these at build time; anywhere else they are empty and Settings says so.
  define: {
    __SWIFT_BUILD__: JSON.stringify({
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
      owner: process.env.VERCEL_GIT_REPO_OWNER ?? "",
      slug: process.env.VERCEL_GIT_REPO_SLUG ?? "",
    }),
  },
  build: {
    rolldownOptions: {
      output: {
        // Without a named group Rolldown lays chunks out by who imports what, and that moves: with a PostHog key set, about 70 kB
        // of dialog and Radix code landed in the entry chunk. React gets a file of its own, so it is the same on every build and a
        // deploy of app code leaves it cached. Recharts deliberately has no group: one was tried, and it pulled Recharts into the entry
        // chunk's static imports (the upload screen would have paid for every chart). Left alone it stays behind the lazy Dashboard.
        // See CLAUDE.md, "Architecture: the bundle split".
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
