/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** PostHog project key. Empty in .env.example — analytics no-op without it. */
  readonly VITE_PUBLIC_POSTHOG_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Set in `vite.config.ts` from Vercel's build environment; empty strings outside Vercel. See `src/lib/buildInfo.ts`. */
declare const __SWIFT_BUILD__: { commit: string; owner: string; slug: string };
