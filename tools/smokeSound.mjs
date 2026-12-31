// The smoke test's watch on the sound (#2015). GitHub's Smoke play job has failed on the browser's own words, "The AudioContext encountered
// an error from the audio device or the WebAudio renderer", printed at the end with nothing to say when it came or whether the sound carried
// on. So every audio context the page makes is watched from before the game loads: each error is kept with what the run was doing then
// (`window.smokeDoing`, which the smoke test and smokeActions.mjs set as they go), the game's time and the context's state, and at the end
// the run fails with a line for each saying that and whether the context was running again. It fails as well as the browser's line, never
// instead of it, so a browser that logged nothing still fails. Tested in tests/smokeSound.test.js.
//
// On a Mac the line also says when it was the device and not the game (#2192). There the error has come when macOS's audio server
// (coreaudiod) could not start the stream's IO: it locks an 80 KB buffer in memory with mlock, which fails (errno 35) once the Mac's wired
// memory is at its limit (sysctl vm.global_user_wire_limit), so its IO thread never starts, and Chrome passes that on as the context's error.
// Its own words are in the system log, so after a run with any error the log is read from when the page began to load, and each error is
// matched to the latest failure before it that no other error has claimed, however long before (Jamie, 24 December 2026: a page busy loading
// handed one on over 3 s late, and a window missed it). The log can't say whose stream it was, so the try may be another Chrome's on the
// same Mac (the other smoke part's, say), but that is the same wired memory at its limit. It still fails the run: the line says what to look at, and the game's own failures read as before.
import { execFileSync } from 'node:child_process';

/** How long after a context's error the audio server's failure can be stamped and still be its cause: the page and the log read the one
 * clock, so this is only the log's rounding and the wait to write it. There is no limit before: the error waits on the page's thread. */
export const DEVICE_AFTER_MS = 500;
/** The audio server's lines for one try at starting a stream come within a few ms (mlock, then the IO thread); Chrome's next try is 100 ms or more on. */
export const DEVICE_TRY_MS = 50;

/** The audio server's words for the failures that stop a stream, and what each means in the line. */
export const DEVICE_WORDS = [
  ['mlock failed', 'could not lock its buffer in memory'],
  ['IO thread failed to start', 'could not start its IO thread'],
];

/** Run in the page before it loads (`page.evaluateOnNewDocument`): every context made from now on is watched for its own error. */
export function installSoundWatch() {
  const Base = window.AudioContext;
  if (!Base) return;
  const errors = (window.__soundErrors = []);
  const contexts = (window.__soundContexts = []);
  window.__soundSince = Date.now(); // when the page began to load: no failure before it was any context of the page's (#2192)
  // Still the browser's class to the game (an instance of it), with a listener added as each is made.
  window.AudioContext = class extends Base {
    constructor(...args) {
      super(...args);
      const index = contexts.push(this) - 1;
      this.addEventListener('error', () => {
        // `wall`: the clock the system log keeps, to find the audio server's own failure beside it (#2192).
        errors.push({ context: index, doing: window.smokeDoing || 'loading, before any stage began', at: window.smokeGameTime ? window.smokeGameTime() : null, state: this.state, wall: Date.now() });
      });
    }
  };
}

/** Run in the page at the end: the errors kept, and each context's state now. */
export function readSoundWatch() {
  return { errors: window.__soundErrors ?? [], states: (window.__soundContexts ?? []).map((c) => c.state), since: window.__soundSince };
}

/** A failure line for each error: what the run was doing, when, the context's state then, and whether it was running again by the end; and,
 * where the audio server failed before it (`device`, from readDeviceFailures) in a try no other error has claimed, that it was the device. */
export function soundErrorLines({ errors, states, since }, device = []) {
  const claimed = claimTries(errors, tries(device ?? []).filter((t) => since === undefined || t.at >= since));
  return errors.map((e, i) => {
    const end = states[e.context];
    const after = end === 'running' ? 'running again by the end' : `still ${end ?? 'unknown'} by the end`;
    const when = e.at === null ? '' : `, ${Math.round(e.at)} s of game time`;
    const what = `the audio context's own error came while ${e.doing}${when}, the context ${e.state} then and ${after}`;
    const cause = claimed.get(i);
    if (!cause) return `sound: ${what}`;
    return `sound: the audio device failed, not the game: macOS's audio server ${cause.whats.join(' and ')} ${Math.max(0, Math.round(e.wall - cause.end))} ms before ${what}. `
      + 'That is the Mac\'s wired memory at its limit (vm_stat\'s "wired down" pages against sysctl vm.global_user_wire_limit), not the branch';
  });
}

/** Chrome's own words for a context's error, as the console gives them. */
const BROWSER_WORDS = 'The AudioContext encountered an error from the audio device or the WebAudio renderer';

/**
 * Whether the sound's errors are only a warning: on GitHub (`ci`), whose runners have no sound card, when every context that failed was running
 * again by the end (Jamie, 31 December 2026: "all these stupid little transient errors shouldn't flake out on every build"). Off GitHub, or with a
 * context still not running, they fail the run as they did.
 */
export const soundRecovered = ({ errors, states }, ci) => Boolean(ci) && errors.length > 0 && errors.every((e) => states[e.context] === 'running');

/** Takes the browser's own line for each of `count` recovered errors out of what a run noted (`seen`, a line to its count), and no other line. */
export function forgetBrowserLines(seen, count) {
  let left = count;
  for (const [line, n] of [...seen]) {
    if (!left || !line.startsWith('console.error') || !line.includes(BROWSER_WORDS)) continue;
    const taken = Math.min(n, left);
    left -= taken;
    if (n > taken) seen.set(line, n - taken);
    else seen.delete(line);
  }
}

/** The audio server's failures for a page's errors (readSoundWatch), read from when the page began to load, and only after an error: [] with
 * none, so a run with working sound pays nothing. Used for both of the smoke test's loads. */
export function deviceFailuresFor(sound, read = readDeviceFailures) {
  return sound.errors.length ? read(sound.since, Date.now()) : [];
}

/** The failures (sorted by time) grouped into the audio server's tries at starting a stream: each try's lines come within DEVICE_TRY_MS. */
function tries(device) {
  const out = [];
  for (const d of device) {
    const last = out.at(-1);
    if (last && d.at - last.end <= DEVICE_TRY_MS) {
      last.end = d.at;
      if (!last.whats.includes(d.what)) last.whats.push(d.what);
    } else out.push({ at: d.at, end: d.at, whats: [d.what] });
  }
  return out;
}

/** Each error, earliest first, claims the latest try before it (or up to DEVICE_AFTER_MS after) that no earlier error has: error index to
 * try. The line times it from the try's last line, the IO thread failing, which is when the stream was lost. */
function claimTries(errors, list) {
  const claimed = new Map();
  const taken = new Set();
  const order = errors.map((e, i) => i).filter((i) => errors[i].wall !== undefined).sort((a, b) => errors[a].wall - errors[b].wall);
  for (const i of order) {
    const t = list.findLast((t) => !taken.has(t) && t.at <= errors[i].wall + DEVICE_AFTER_MS);
    if (!t) continue;
    taken.add(t);
    claimed.set(i, t);
  }
  return claimed;
}

/** The audio server's failures in `log show --style ndjson` output, each with its time in ms and what it means. */
export function deviceFailuresFrom(ndjson) {
  const out = [];
  for (const line of ndjson.split('\n')) {
    if (!line.startsWith('{')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const words = DEVICE_WORDS.find(([w]) => entry.eventMessage?.includes(w));
    const at = stampMs(entry.timestamp ?? '');
    if (words && at !== null) out.push({ at, what: words[1] });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** "2026-12-24 10:09:40.103608+0000", as the log gives it, in ms. */
export function stampMs(stamp) {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(\.\d{1,3})?\d*([+-]\d\d)(\d\d)$/.exec(stamp);
  return m ? Date.parse(`${m[1]}T${m[2]}${m[3] ?? ''}${m[4]}:${m[5]}`) : null;
}

/** The log's start and end, in the Mac's local time, as `log show` takes them. */
function localStamp(ms) {
  const d = new Date(ms);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** The audio server's failures between two times (ms), from the system log, read from a little before `from` (the log's rounding): [] when it logged none, null off a Mac or if the log can't be read. */
export function readDeviceFailures(from, to, { platform = process.platform, run = execFileSync } = {}) {
  if (platform !== 'darwin') return null;
  const predicate = `process == "coreaudiod" AND (${DEVICE_WORDS.map(([w]) => `eventMessage CONTAINS "${w}"`).join(' OR ')})`;
  try {
    const args = ['show', '--start', localStamp(from - DEVICE_AFTER_MS), '--end', localStamp(to + 1000), '--style', 'ndjson', '--predicate', predicate];
    return deviceFailuresFrom(run('log', args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 << 20 }));
  } catch {
    return null;
  }
}
