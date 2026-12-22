// The frame's time, held in the certified run (#1899). For six weeks every count CI holds fell while the frame went from about 8 ms to 23:
// calls and triangles were stand-ins for time, and time is what was lost. CI draws in software and can't time a frame, but the certified run is
// local and one at a time (#1774), so tools/certify.mjs measures the branch's build and main's with `node tools/perf.mjs --short` (as the
// laptop, at the three spots below) and holds the branch to the rule here. This is the pure part, tested in tests/frameCheck.test.js.
import { LOCAL_BUDGETS } from './perfReport.mjs';

/** Where the certified run times a frame: the game as it opens, the yard and the village street, the farm's three busiest places to stand. */
export const SHORT_SPOTS = ['spawn', 'yard', 'village'];

/** The laptop's frame (#1779): a spot over it fails, unless main is over it there too or the branch is within the noise of main's (#2063). */
export const TARGET_MS = LOCAL_BUDGETS.laptopMs;

/**
 * How far apart five measurements of the same build came at a spot, as a share of their median, the largest of the three spots
 * (docs/decisions/performance.md, "A pull request's frame time in the certified run (#1899)"): `idle` with the Mac otherwise quiet, `busy` with
 * one other session working beside it (a unit-test run on half the cores, the rest of the Mac at 900 to 1,160% CPU), each rounded up to a whole
 * point. Quiet: spawn 1.0%, yard 6.1%, village 3.1%. Busy: spawn 16.1%, yard 13.7%, village 9.5%, and every frame 30 to 40% slower than quiet.
 * (`--laptop`, the load slowed too, read 10.5% quiet and 15.0% busy at its worst spot.) A branch slower than main by more than this at a spot is
 * slower, not unlucky.
 */
// Quiet is wider than five runs in a row showed: in the certified run itself, main's build and the branch's, the same game, read 23.0 and 20.3 ms
// at the spawn (11.7%), as the Mac drifts from one minute to the next, so it is set at 12%.
export const NOISE = { idle: 0.12, busy: 0.17 };

/** A machine noisier than this when busy is only reported on, never failed (the issue's 15%). */
export const NOISY_OVER = 0.15;

/** The Mac counts as busy when the processes outside the run use more than this much CPU (100 is one core), as `ps` gives it. Quiet, the
 * window server, the music and the editors come to about 100. */
export const BUSY_CPU = 300;

/** The ms a frame the issue's `Cost:` line allows the change to add, as "<n> ms a frame"; 0 with no such line. */
export function costAllowance(body = '') {
  const line = /^[\s>*_-]*cost:\**[ \t]*(.*)$/im.exec(body ?? '')?.[1] ?? '';
  const ms = /(\d+(?:\.\d+)?)\s*ms (?:a|per) frame/i.exec(line);
  return ms ? Number(ms[1]) : 0;
}

const ms1 = (v) => v.toFixed(1);

/** The stage that grew most from main's to the branch's frame at a spot, as words, or '' with no stages to compare. */
export function grewMost(branch, main) {
  const before = new Map(main?.stages ?? []);
  let best = null;
  for (const [name, ms] of branch?.stages ?? []) {
    const d = ms - (before.get(name) ?? 0);
    if (!best || d > best.d) best = { name, d };
  }
  return best && best.d > 0 ? `"${best.name}" grew most, ${best.d.toFixed(2)} ms` : '';
}

/**
 * The rule. `branch` and `main` are `perf.mjs --short` results (`{ spots: { [spot]: { ms, worstMs, stages } } }`), `busy` whether the Mac was
 * busy while they were measured, `allowMs` what the issue's Cost: line allows. Returns `{ failures, notes, moved, noise, noisy }`: a failure
 * names its spot and the stage that grew most; on a machine too noisy to judge the failures are moved to `notes` (reported, never failed);
 * `moved` is whether any spot's frame moved by more than the noise either way, which puts the table in the pull request.
 */
export function frameVerdict({ branch, main, busy = false, allowMs = 0, noiseOf = NOISE }) {
  const noise = busy ? noiseOf.busy : noiseOf.idle;
  const noisy = busy && noise > NOISY_OVER;
  const failures = [];
  const notes = [];
  let moved = false;
  for (const spot of SHORT_SPOTS) {
    const b = branch?.spots?.[spot];
    const m = main?.spots?.[spot];
    if (b?.ms === undefined || m?.ms === undefined) {
      failures.push(`${spot}: not measured on ${b?.ms === undefined ? 'the branch' : 'main'}`);
      continue;
    }
    if (Math.abs(b.ms - m.ms) > m.ms * noise) moved = true;
    const stage = grewMost(b, m);
    const why = stage ? `; ${stage}` : '';
    // Over the line where main is under it only counts when the branch is also slower than main by more than the noise (#2063): main itself
    // reads either side of 33 ms at the village, so a branch within the noise of a main just under the line would cross it by chance. A run too
    // noisy to judge only reports, and reports a crossing beyond the quiet noise, so a branch over the line still shows in its notes.
    if (b.ms > TARGET_MS && m.ms <= TARGET_MS && b.ms > m.ms * (1 + (noisy ? noiseOf.idle : noise))) {
      failures.push(`${spot}: ${ms1(b.ms)} ms a frame as the laptop, over its ${TARGET_MS} ms, where main is ${ms1(m.ms)}${why}`);
    } else if (b.ms > m.ms * (1 + noise) + allowMs) {
      const pct = Math.round(((b.ms - m.ms) / m.ms) * 100);
      const allowed = allowMs ? `, and the issue's Cost: line allows ${allowMs} ms` : '';
      failures.push(`${spot}: ${ms1(b.ms)} ms a frame as the laptop against main's ${ms1(m.ms)}, ${pct}% slower, more than the noise (${Math.round(noise * 100)}%)${allowed}${why}`);
    }
  }
  if (noisy) return { failures: [], notes: failures.map((f) => `${f} (not failed: the Mac was busy, and busy it measures ${Math.round(noise * 100)}% apart)`), moved, noise, noisy };
  return { failures, notes, moved, noise, noisy };
}

/** A failing measurement counts only if a second one fails too, as a timed test is run again once (.claude/rules/checking.md): the second's verdict stands. */
export function confirmed(first, second) {
  return first.failures.length ? second : first;
}

/** How the step's outcome reads in certify's output: what it found at each spot, then its failures or notes. */
export function frameLines({ branch, main, verdict, busy }) {
  const lines = SHORT_SPOTS.map((spot) => {
    const b = branch?.spots?.[spot];
    const m = main?.spots?.[spot];
    return `  ${spot}: main ${m?.ms === undefined ? '?' : ms1(m.ms)} ms, branch ${b?.ms === undefined ? '?' : ms1(b.ms)} ms a frame (worst ${b?.worstMs === undefined ? '?' : ms1(b.worstMs)})`;
  });
  lines.push(`  measured with the Mac ${busy ? 'busy' : 'quiet'}, so a change under ${Math.round(verdict.noise * 100)}% is noise`);
  for (const f of verdict.failures) lines.push(`  FAILED ${f}`);
  for (const n of verdict.notes) lines.push(`  ${n}`);
  return lines;
}
