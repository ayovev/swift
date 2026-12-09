/**
 * Which commit this copy of Swift was built from, so anyone can tie the page they are using to its source.
 *
 * The README tells people to verify the privacy claims in the code; that only helps if they can tell which code the
 * live site is running. Vercel sets `VERCEL_GIT_COMMIT_SHA` (and the repository's owner and name) at build time, and
 * `vite.config.ts` bakes them in as `__SWIFT_BUILD__`. Settings → Privacy shows the short commit, linked to that
 * commit on GitHub. A build anywhere else (local, a fork's own host) has no commit and says so, rather than guessing
 * from a working tree that may have uncommitted changes.
 *
 * The values come from the build environment, not from the athlete, and are checked to look like a commit and a
 * repository before they go into a URL. Nothing here is sent anywhere: it is a link the athlete may follow.
 */

export type BuildSource = { commit: string; short: string; url: string };

const COMMIT = /^[0-9a-f]{40}$/;
const REPO_PART = /^[A-Za-z0-9._-]+$/;
const DEFAULT_REPO = { owner: "ayovev", slug: "swift" };

/** The commit and its GitHub URL, or null when the build carries no (valid) commit. */
export function buildSource(raw: { commit: string; owner: string; slug: string }): BuildSource | null {
  const commit = raw.commit.trim().toLowerCase();
  if (!COMMIT.test(commit)) return null;
  const owner = REPO_PART.test(raw.owner) ? raw.owner : DEFAULT_REPO.owner;
  const slug = REPO_PART.test(raw.slug) ? raw.slug : DEFAULT_REPO.slug;
  return { commit, short: commit.slice(0, 7), url: `https://github.com/${owner}/${slug}/commit/${commit}` };
}

/** The repository's home on GitHub, for builds with no commit. */
export const SOURCE_URL = `https://github.com/${DEFAULT_REPO.owner}/${DEFAULT_REPO.slug}`;

/** This build's source. */
export function currentBuildSource(): BuildSource | null {
  return buildSource(__SWIFT_BUILD__);
}
