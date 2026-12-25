import { net } from "electron";

import { log } from "./log";
import { channelOf, compareVersions } from "./prepare";

/** apps/web/src/lib/updates.ts renders these. `date` is an ISO string. Keep both copies in step. */
export type ReleaseNote = { version: string; markdown: string; date?: string };

const RELEASES_URL =
  "https://api.github.com/repos/tai210507/FaceID-Taekwondo-UIT/releases?per_page=100";
const TIMEOUT_MS = 5_000;
const TAG = /^faceid@(\d+\.\d+\.\d+(?:-canary\.\d+)?)$/;

type GitHubRelease = { tag_name: string; body: string | null; published_at: string };

export const toOffer = (version: string, releaseNotes: ReleaseNote[] = []) =>
  releaseNotes.length ? { version, releaseNotes } : { version };

/**
 * The offered channel's notes published after `installed` and before `offered`, newest first.
 * Gives null when GitHub cannot be read, so the caller can try again later.
 */
async function skippedReleases(installed: string, offered: string): Promise<ReleaseNote[] | null> {
  try {
    const response = await net.fetch(RELEASES_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const releases = (await response.json()) as GitHubRelease[];

    return releases
      .flatMap(({ tag_name, body, published_at }) => {
        const version = TAG.exec(tag_name)?.[1];
        return version && body?.trim() ? [{ version, markdown: body, date: published_at }] : [];
      })
      .filter(
        ({ version }) =>
          channelOf(version) === channelOf(offered) &&
          compareVersions(version, installed) > 0 &&
          compareVersions(version, offered) < 0
      )
      .toSorted((a, b) => compareVersions(b.version, a.version));
  } catch (error) {
    log(`[updater] could not read skipped release notes: ${error}`);
    return null;
  }
}

type Manifest = { version: string; releaseNotes?: unknown; releaseDate?: string };

/**
 * Turns a manifest into an offer with the notes of every release since `installed`, newest first.
 * The manifest describes only its own release, so GitHub supplies the ones in between, once per offered version.
 */
export function offerReader(installed: string) {
  let skipped: { before: string; notes: ReleaseNote[] } | null = null;

  return async ({ version, releaseNotes, releaseDate }: Manifest) => {
    if (skipped?.before !== version) {
      const notes = await skippedReleases(installed, version);
      skipped = notes && { before: version, notes };
    }

    const newest =
      typeof releaseNotes === "string" && releaseNotes.trim()
        ? [{ version, markdown: releaseNotes, date: releaseDate }]
        : [];
    return toOffer(version, [...newest, ...(skipped?.notes ?? [])]);
  };
}
