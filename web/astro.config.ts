import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

/**
 * Swift's marketing site (see docs/decisions/0001-marketing-site-and-app-split.md at the repo root).
 *
 * Static output only: every page is pre-rendered HTML, so search engines and link previews read the real page.
 * It shares the app's design tokens by importing the app's own `src/index.css` (see `src/styles/global.css`).
 */
export default defineConfig({
  site: "https://tryswift.io",
  output: "static",
  // Every page is a folder with an index.html, so /coaches and /coaches/ both work on Vercel without rewrites.
  trailingSlash: "ignore",
  build: {
    // Never inline CSS into the page: the CSP allows styles from our own origin only (vercel.json, tests/headers.test.ts).
    inlineStylesheets: "never",
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Never inline small assets as data URLs into scripts or styles; keep every asset a file from our own origin.
      assetsInlineLimit: 0,
    },
    resolve: {
      alias: {
        // The app's index.css starts with `@import "tailwindcss"`, resolved from the repo root, where this project's
        // dependencies are not installed on Vercel (only web/ is). Resolve it from this project's node_modules.
        tailwindcss: fileURLToPath(new URL("./node_modules/tailwindcss", import.meta.url)),
      },
    },
    server: {
      // The shared tokens, wordmark, favicons and screenshots live outside web/; let the dev server read them.
      fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] },
    },
  },
});
