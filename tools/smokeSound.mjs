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
// Its own words are in the system log, so after a run with any error the log is read for the run's minutes, and an error with such a failure
// just before it is named as the device's. It still fails the run: the line says what to look at, and the game's own failures read as before.
import { execFileSync } from 'node:child_process';

/** How long before a context's error the audio server's failure can come and still be its cause (the event waits on the page's thread), and after (the log's rounding). */
export const DEVICE_BEFORE_MS = 3000;
export const DEVICE_AFTER_MS = 500;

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
  return { errors: window.__soundErrors ?? [], states: (window.__soundContexts ?? []).map((c) => c.state) };
}

/** A failure line for each error: what the run was doing, when, the context's state then, and whether it was running again by the end; and,
 * where the audio server failed just before it (`device`, from readDeviceFailures), that it was the device. */
export function soundErrorLines({ errors, states }, device = []) {
  return errors.map((e) => {
    const end = states[e.context];
    const after = end === 'running' ? 'running again by the end' : `still ${end ?? 'unknown'} by the end`;
    const when = e.at === null ? '' : `, ${Math.round(e.at)} s of game time`;
    const what = `the audio context's own error came while ${e.doing}${when}, the context ${e.state} then and ${after}`;
    const cause = e.wall === undefined ? [] : (device ?? []).filter((d) => d.at >= e.wall - DEVICE_BEFORE_MS && d.at <= e.wall + DEVICE_AFTER_MS);
    if (!cause.length) return `sound: ${what}`;
    const said = [...new Set(cause.map((d) => d.what))].join(' and ');
    return `sound: the audio device failed, not the game: macOS's audio server ${said} ${Math.max(0, Math.round(e.wall - nearest(cause, e.wall).at))} ms before ${what}. `
      + 'That is the Mac\'s wired memory at its limit (vm_stat\'s "wired down" pages against sysctl vm.global_user_wire_limit), not the branch';
  });
}

/** Of the failures in the window, the one nearest the error: Chrome tries again every 2 s, so the window can hold the try before too. */
function nearest(cause, wall) {
  return cause.reduce((a, b) => (Math.abs(b.at - wall) < Math.abs(a.at - wall) ? b : a));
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

/** The audio server's failures between two times (ms), from the system log: [] when it logged none, null off a Mac or if the log can't be read. */
export function readDeviceFailures(from, to, { platform = process.platform, run = execFileSync } = {}) {
  if (platform !== 'darwin') return null;
  const predicate = `process == "coreaudiod" AND (${DEVICE_WORDS.map(([w]) => `eventMessage CONTAINS "${w}"`).join(' OR ')})`;
  try {
    const args = ['show', '--start', localStamp(from - DEVICE_BEFORE_MS), '--end', localStamp(to + 1000), '--style', 'ndjson', '--predicate', predicate];
    return deviceFailuresFrom(run('log', args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 << 20 }));
  } catch {
    return null;
  }
}
