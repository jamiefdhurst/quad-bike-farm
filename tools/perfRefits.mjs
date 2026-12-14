// A change of clothes timed on a real GPU, for `node tools/perf.mjs --refits` (#872): each girl on the smoke test's farm as dealt, stood
// in front of, has a jumper put on, taken off, put back on (#1835: kept built, so then taken off again unmeasured), the wax jacket put on,
// its hood up and one of her polo's buttons done or undone (as the
// Girls tab's slider does), and each change's longest frame is kept, with the frames held still beside it for comparison.
// `--day jeans` or `--day dungarees` (#1761) first dresses both in that for the day over the same top (her own if dungarees go over it,
// else her polo), so a dungarees day's changes can be set beside a jeans day's like for like.

/** The changes, in the order they are made: [name, what it does to a companion]. Kept as strings to run in the page. */
export const REFIT_CHANGES = ['jumperOn', 'jumperOff', 'jumperBack', 'coatOn', 'hoodUp', 'buttons'];

/** Runs in the page (puppeteer's evaluate): { [girl]: { still, [change]: { callMs, worstMs, landedMs, swapMs, drawExtraMs } } }, ms. */
export async function refitsInPage({ settle = 1.5, changes, day = null }) {
  const g = window.game;
  const frame = () => new Promise((ok) => requestAnimationFrame(ok));
  // Each frame's drawing (the frame breakdown's "drawing" stage), so a frame that draws something new for the first time shows on its
  // own, where the gaps between frames are rounded to the screen's 17 ms (#1832: the swap's frame uploading her new meshes).
  let drawn = [];
  const drawing = () => g.frameBreakdown?.latest.get('drawing');
  // The longest gap between frames over `seconds`, from `from` (the frame the change was made in, so its own time counts).
  const worstOver = async (seconds, from = null) => {
    let last = from ?? (await frame());
    const end = last + seconds * 1000;
    let worst = 0;
    while (last < end) {
      const t = await frame();
      worst = Math.max(worst, t - last);
      last = t;
      const d = drawing();
      if (Number.isFinite(d)) drawn.push(d);
    }
    return worst;
  };
  const make = {
    jumperOn: (c) => c.setJumper('#3b5a7a'),
    jumperOff: (c) => c.setJumper(null),
    jumperBack: (c) => c.setJumper('#3b5a7a'), // the same jumper again, after it came off (#1835)
    coatOn: (c) => c.setCoat('#4b4a32'),
    hoodUp: (c) => c.setHood(true),
    buttons: (c) => c.setPoloOpen((c.outfit.poloOpen ?? 0) < 5 ? (c.outfit.poloOpen ?? 0) + 1 : 4),
  };
  const out = {};
  for (const c of g.companions) {
    const id = c.character.id;
    const was = c.outfit.poloOpen ?? 0;
    const wasStyle = c.outfit.style;
    if (day) {
      // DUNGAREE_TOPS in outfits.js: the tops dungarees go over. Both straps up and her sides done, so only the bottoms differ.
      const kind = ['polo', 'plaid', 'doublePolo', 'rugby'].includes(wasStyle?.kind) ? wasStyle.kind : 'polo';
      c.setStyle({ ...wasStyle, kind, bottoms: 'jeans', dungarees: day === 'dungarees', strapDown: false, sideOpen: false });
      await c.fitter?.busy;
    }
    const face = () => {
      // Stood 2.5 m off, looking at her, so what she has on is drawn (and its shaders made) in the frames measured.
      const m = c.rig.root.matrixWorld.elements;
      const [x, z] = [m[12] + 2.5, m[14]];
      g.player.moveTo({ x, y: g.world.groundHeightAt(x, z), z });
      g.player.yaw = Math.atan2(x - m[12], z - m[14]);
    };
    face();
    await worstOver(1);
    const r = { still: await worstOver(settle) };
    for (const name of changes) {
      face();
      await worstOver(0.3);
      const at = await frame();
      drawn = [];
      const t = performance.now();
      make[name](c);
      const callMs = performance.now() - t;
      // A change fitted in a worker (#1641) goes on her when it lands: the window runs on until it has, and a little after.
      const busy = c.fitter?.busy;
      let landedMs;
      busy?.then(() => (landedMs = performance.now() - t));
      let worstMs = await worstOver(settle, at);
      if (busy) {
        while (landedMs === undefined) worstMs = Math.max(worstMs, await worstOver(0.25));
        worstMs = Math.max(worstMs, await worstOver(0.3));
      }
      // The swap's own time on the page, in the one frame it can't be split across (#1642): her last fitting's, as the Girls tab shows it.
      const swapMs = busy ? c.rig.lastFitting?.ms : undefined;
      // How much more the change's worst frame of drawing took than the middle one of its window.
      const sorted = [...drawn].sort((a, b) => a - b);
      const drawExtraMs = sorted.length ? sorted[sorted.length - 1] - sorted[Math.floor((sorted.length - 1) / 2)] : undefined;
      r[name] = { callMs, worstMs, landedMs, swapMs, drawExtraMs };
      if (name === 'jumperBack') {
        // Off again, unmeasured, so the coat goes on over her top as it did before this change was added.
        c.setJumper(null);
        await c.fitter?.busy;
        await worstOver(0.3);
      }
    }
    // Back as she was, unmeasured.
    c.setHood(false);
    c.setCoat(null);
    c.setPoloOpen(was);
    if (day) c.setStyle(wasStyle);
    await c.fitter?.busy;
    await worstOver(settle);
    out[id] = r;
  }
  return out;
}

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? v[Math.floor((v.length - 1) / 2)] : undefined;
};

/** Several runs' refits as one: the median of each girl's call and worst frame for each change. */
export function combineRefits(runs) {
  const out = {};
  for (const girl of new Set(runs.flatMap((r) => Object.keys(r ?? {})))) {
    const all = runs.map((r) => r?.[girl]).filter(Boolean);
    out[girl] = { still: median(all.map((r) => r.still)) };
    for (const name of REFIT_CHANGES) {
      if (!all.some((r) => r[name])) continue;
      const mid = (k) => median(all.map((r) => r[name]?.[k]));
      out[girl][name] = { callMs: mid('callMs'), worstMs: mid('worstMs'), landedMs: mid('landedMs'), swapMs: mid('swapMs'), drawExtraMs: mid('drawExtraMs') };
    }
  }
  return out;
}

/** The refits as a table: each change for each girl, its call and its worst frame, against `before` where there is one. */
export function refitReport(after, before) {
  if (!after) return '';
  const ms = (v) => (Number.isFinite(v) ? `${Math.round(v)}` : '-');
  const lines = ['', 'Refits (ms): the change itself, then the longest frame it makes' + (before ? ' (before → after)' : ''), ''];
  lines.push(`| change | ${Object.keys(after).map((g) => `${g} call | ${g} worst`).join(' | ')} |`);
  lines.push(`|---|${Object.keys(after).map(() => '---:|---:').join('|')}|`);
  for (const name of ['still', ...REFIT_CHANGES]) {
    const cells = Object.keys(after).map((girl) => {
      const a = name === 'still' ? { worstMs: after[girl].still } : after[girl][name];
      const b = name === 'still' ? { worstMs: before?.[girl]?.still } : before?.[girl]?.[name];
      const pair = (k) => (b && Number.isFinite(b[k]) ? `${ms(b[k])} → ${ms(a?.[k])}` : ms(a?.[k]));
      return `${name === 'still' ? '' : pair('callMs')} | ${pair('worstMs')}`;
    });
    lines.push(`| ${name === 'still' ? 'held still' : name} | ${cells.join(' | ')} |`);
  }
  // How long each change took to go on her, where it was fitted in a worker (#1641).
  const landed = REFIT_CHANGES.flatMap((name) => Object.keys(after).filter((g) => Number.isFinite(after[g][name]?.landedMs)).map((g) => `${g} ${name} ${ms(after[g][name].landedMs)}`));
  if (landed.length) lines.push('', `On her after (ms): ${landed.join(', ')}`);
  // And the swap's own time in its frame (#1642), against `before` where it has one.
  const swaps = REFIT_CHANGES.flatMap((name) =>
    Object.keys(after)
      .filter((g) => Number.isFinite(after[g][name]?.swapMs))
      .map((g) => {
        const b = before?.[g]?.[name]?.swapMs;
        return `${g} ${name} ${Number.isFinite(b) ? `${ms(b)} → ` : ''}${ms(after[g][name].swapMs)}`;
      }),
  );
  if (swaps.length) lines.push('', `The swap on the page (ms): ${swaps.join(', ')}`);
  // Its worst frame's drawing over the middle one of its window (#1832), to a tenth of a millisecond.
  const tenth = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
  const extra = REFIT_CHANGES.flatMap((name) =>
    Object.keys(after)
      .filter((g) => Number.isFinite(after[g][name]?.drawExtraMs))
      .map((g) => {
        const b = before?.[g]?.[name]?.drawExtraMs;
        return `${g} ${name} ${Number.isFinite(b) ? `${tenth(b)} → ` : ''}${tenth(after[g][name].drawExtraMs)}`;
      }),
  );
  if (extra.length) lines.push('', `Drawing in its worst frame over the middle one (ms): ${extra.join(', ')}`);
  return lines.join('\n');
}
