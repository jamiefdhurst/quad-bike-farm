// The game's version, for the frame report (#1780) and the play log (#1786).
import { currentBuild } from '../start/sinceLast.ts';

/* global __GIT_LOG_HASHES__ */

/** The game's version: the release's, which the build it was zipped from carries in `VERSION` beside the page (release.yml), else the
 * build's newest commit, else that it is a dev build. */
export async function gameVersion(): Promise<string> {
  try {
    const r = await fetch('VERSION', { cache: 'no-store' });
    const t = r.ok ? (await r.text()).trim() : '';
    if (/^\d+\.\d+\.\d+$/.test(t)) return `v${t}`;
  } catch {
    // not served: a build run from the checkout
  }
  const hash = currentBuild(typeof __GIT_LOG_HASHES__ === 'string' ? __GIT_LOG_HASHES__ : '');
  return hash ? `build ${hash}` : 'a dev build';
}
