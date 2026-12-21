// What is built in a frame of play (#1787): the smoke test's play part counts every geometry, material, texture and render target made and
// every shader program linked once play is under way, names the first of the game's own functions on the stack that made it, and fails on any
// maker not in KNOWN_MAKERS. It is the check behind the rethink's rule that nothing is built on the main thread in play
// (docs/decisions/performance.md, "The rethink"), so a freeze is found by a PR's own check, not on a walk.
//
// The list is by file (by function for game.ts), each line with what it makes and the issue that will take it off, and it only shrinks, as `KNOWN_BLOCKS` does: a new
// line goes in only on Jamie's word (.claude/rules/checking.md). A failure still names the function. Which vehicles the traffic and the visitors
// build differs from run to run, so a single file can go unseen on a run of the same code: a line is stale, and fails the run until it is taken
// out, when nothing under its issue built anything (Jamie, 10 December 2026: by file, stale by issue, "as recommended").
//
// The counting runs in the page: three.js marks each thing it makes by setting `this.isBufferGeometry = true` (and `isMaterial`, `isTexture`,
// `isRenderTarget`) in its constructor, so a setter for each on Object.prototype sees every one made, of every subclass, without touching
// three.js; the first set defines the property on the object itself, so each object is seen once and reads as before. Programs are counted at
// `linkProgram`. A program says what it is too (#1950): its material, the object drawn with it and how its source differs from the nearest one
// linked before it, as the stack only ever names the frame that drew it. It needs the dev server (SMOKE_DEV=1, as CI's play job has): in a build the game is one bundle and its names are minified.

/**
 * Today's makers, by file: what each made in play on `main` (the most of two smoke runs, 10 December 2026) and the issue that will take it off, or for
 * the three kept on purpose (Jamie, 14 December 2026, #1831), the issue that settled them.
 * No vehicle builder is listed: since #1801 everything a vehicle arriving in play needs is built behind a card, so one built in play is a failure.
 * `src/game.ts` is listed by function, not as a file, as most new wiring lands there: only what it is seen to build today passes.
 */
export const KNOWN_MAKERS = {
  // Kept on purpose (#1831): what play is asked to build, which can't be known before it is asked for. Each is filed under the issue that settled it.
  'src/npc/outfit.ts': { issue: 1642, makes: 'up to 310 geometries, 166 materials, 32 textures, 6 programs in a smoke run' }, // a change of clothes' meshes from the fitting worker's arrays, a few a frame (#1642's budget); their programs asked for as they are made (#1805)
  'src/npc/headwear.ts': { issue: 1642, makes: 'up to 7 geometries in a smoke run' }, // her hat fitted again when the console, the panel or a scene changes her style or her hair (the hairwind scene); never in an ordinary game, where the day's is fitted at load and kept
  'src/npc/characterRig.ts': { issue: 867, makes: 'up to 18 geometries, 18 materials, 7 textures in a smoke run' }, // the wardrobe scene's line-up of everyone else, built when that debug scene is first run; every rig play uses is built behind the card
  // To be taken off by their issues.
  'src/vehicle/detail/belts.ts': { issue: 1781, makes: 'up to 360 geometries, 3 materials in a smoke run' },
  'src/vehicle/mirrorView.ts': { issue: 1784, makes: 'up to 38 programs, 23 textures, 11 render targets, 11 geometries, 11 materials in a smoke run' },
};

/** The kinds counted, by the flag three.js sets in each constructor. */
export const KINDS = { isBufferGeometry: 'geometry', isMaterial: 'material', isTexture: 'texture', isRenderTarget: 'render target' };

/**
 * The one maker allowed to build a vehicle in play (#2006): the console's and the panel's `spawn`, which builds one there and then on purpose (Jamie, 20 December
 * 2026: it may hold the game up for a moment, for that command alone). A record with this file anywhere on its stack is the spawn's and is not counted;
 * a vehicle built in play by anything else still fails. In the page's counter as a string too, as that is sent to the page on its own.
 */
export const SPAWN_FILE = '/src/farm/spawnVehicle.ts';

/**
 * The other maker allowed to build in play (#1895): the kit line-up (`scene kits`), which stands every piece of every kit to be looked at, built when
 * the scene is first run (Jamie, 21 December 2026, as the wardrobe's line-up is kept). A record with this file on its stack is counted with the spawn's,
 * as built on purpose; a kit piece built in play from anywhere else still fails. In the page's counter as a string too.
 */
export const LINEUP_FILE = '/src/debug/kitLineup.ts';

/**
 * Installed before the page loads (`evaluateOnNewDocument`): counts nothing until `startCounting` turns it on. Each thing made while the game
 * is not paused is kept as { kind, maker, frame, doing }: the first `src/` function on its stack, the frame it was made in (by the page's own
 * frame count) and what the smoke run was doing (`window.smokeDoing`). A program's record also has `program`, its number among all those linked
 * (`describeProgram` says how it differs from the ones before it), and, found on the next animation frame, its `material` and what it is drawn `on`.
 */
export function installBuildCounter(kinds) {
  const built = (window.__built = { on: false, frame: 0, records: [], paused: 0 });
  const tick = () => {
    built.frame++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // The first of the game's own functions on the stack: `name src/dir/file.js`, its line left off so the list holds as the file changes.
  const makerOf = (stack) => {
    for (const line of stack.split('\n').slice(1)) {
      const m = line.match(/at (?:new |async )?(?:(.+?) \()?[^\s(]*?\/(src\/[^?:)]+)/); // `Foo.bar [as baz] (`, `get mesh (` and `new Foo (` too
      if (m) return `${m[1] ?? '(anon)'} ${m[2]}`;
    }
    return '(not the game)';
  };
  // SPAWN_FILE (#2006) and LINEUP_FILE (#1895): built on purpose by `spawn` or the kit line-up, not counted
  const spawnOf = (stack) => stack.includes('/src/farm/spawnVehicle.ts') || stack.includes('/src/debug/kitLineup.ts');
  const note = (kind) => {
    if (!built.on) return null;
    if (window.game?.isPaused?.()) {
      built.paused++;
      return null;
    }
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 60;
    const stack = new Error().stack ?? '';
    Error.stackTraceLimit = limit;
    const record = { kind, maker: makerOf(stack), frame: built.frame, doing: window.smokeDoing ?? '', ...(spawnOf(stack) ? { spawn: true } : {}) };
    built.records.push(record);
    return record;
  };
  // Every program's source, from the page's start, as the numbers of its lines: there are hundreds, nearly all of their lines the same.
  const lineNumbers = new Map();
  const programs = [];
  const linesOf = (gl, p) => {
    const ids = new Set();
    for (const shader of gl.getAttachedShaders(p) ?? []) {
      for (const raw of (gl.getShaderSource(shader) ?? '').split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        if (!lineNumbers.has(line)) lineNumbers.set(line, lineNumbers.size);
        ids.add(lineNumbers.get(line));
      }
    }
    return ids;
  };
  // What draws with a program, looked for once three.js has kept it under its material; none for a shadow's own, which hangs on no object.
  const whoDraws = (p, record) => {
    const g = window.game;
    if (!g?.renderer) return;
    const kept = g.renderer.info.programs?.find((q) => q.program === p);
    if (kept) record.material = kept.name || kept.type;
    g.scene.traverse((o) => {
      if (record.on) return;
      for (const m of [o.material, o.customDepthMaterial].flat()) {
        if (!m || ![...(g.renderer.properties.get(m).programs?.values() ?? [])].some((q) => q.program === p)) continue;
        const path = [];
        for (let q = o; q && q !== g.scene && path.length < 6; q = q.parent) path.push(q.name || q.type);
        record.material = `${m.type}${m.name ? ` "${m.name}"` : ''}`;
        record.on = path.join(' < ');
        return;
      }
    });
  };
  /** How program `n` differs from the nearest linked before it: the lines only it has (`more`) and those it lacks (`less`), defines first. */
  built.describeProgram = (n) => {
    const mine = programs[n];
    let best = null;
    for (const other of programs.slice(0, n)) {
      const more = [...mine].filter((id) => !other.has(id));
      const less = [...other].filter((id) => !mine.has(id));
      if (!best || more.length + less.length < best.more.length + best.less.length) best = { more, less };
    }
    if (!best) return { more: [], less: [] };
    const text = [...lineNumbers.keys()];
    const defines = (ids) => ids.map((id) => text[id]).sort((a, b) => b.startsWith('#define') - a.startsWith('#define'));
    return { more: defines(best.more), less: defines(best.less) };
  };
  for (const [flag, kind] of Object.entries(kinds)) {
    Object.defineProperty(Object.prototype, flag, {
      configurable: true,
      get: () => undefined,
      set(v) {
        Object.defineProperty(this, flag, { value: v, writable: true, enumerable: true, configurable: true });
        note(kind);
      },
    });
  }
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    const link = C?.prototype.linkProgram;
    if (link) C.prototype.linkProgram = function (p) {
      const record = note('program');
      programs.push(linesOf(this, p));
      if (record) {
        record.program = programs.length - 1;
        requestAnimationFrame(() => whoDraws(p, record));
      }
      return link.call(this, p);
    };
  }
  built.makerOf = makerOf; // for the tests
  built.spawnOf = spawnOf;
}

/**
 * The page's `Math.random` seeded, installed before the game loads, so the game's seed, which deals the traffic, the visitors and the rest
 * (#1893), is the same on each run and they build much the same things (a run's timing still moves when each draw is made). mulberry32.
 */
export function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Once the game is Ready and has finished what it does after Ready (the ground cover, every shader and the first view's ground, the barn finds' damage, the vehicles'
 * wear), counting starts. Runs in the page.
 */
export async function startCounting() {
  const g = game;
  await g.world.buildLater?.();
  await (g.shadersReady ?? g.prepareShaders());
  await g.primeView?.();
  while (g.pendingLooks?.length) g.dressFinds();
  g.bakeWear(1e9);
  window.__built.on = true;
  window.__built.startFrame = window.__built.frame;
}

/** What was counted, read from the page. */
export function readBuilt() {
  const b = window.__built;
  b.on = false;
  for (const r of b.records) if (r.program !== undefined) r.differs = b.describeProgram(r.program);
  return { records: b.records, frames: b.frame - (b.startFrame ?? b.frame), paused: b.paused };
}

/** The file a maker is in: `fitGirlsBelts src/npc/beltSurface.ts` is `src/npc/beltSurface.ts`; a build with no game function on its stack has none. */
export const fileOf = (maker) => (maker.includes(' src/') ? maker.slice(maker.indexOf(' src/') + 1) : null);

/** The list's line a maker comes under: its own (`Game.frame src/game.ts`) if it has one, else its file's, else none. */
export const lineFor = (maker, known = KNOWN_MAKERS) => (maker in known ? maker : fileOf(maker) in known ? fileOf(maker) : null);

/** A program in words (#1950): `MeshBasicMaterial on fuel < tank-neck, the nearest before it without #define OPAQUE`. At most `most` lines a side. */
export function programWords({ material, on, differs }, most = 4) {
  const some = (lines) => lines.slice(0, most).map((l) => (l.length > 90 ? `${l.slice(0, 90)}...` : l)).join(' | ') + (lines.length > most ? ` and ${lines.length - most} more` : '');
  const parts = [`${material ?? 'a material not found'} on ${on ?? 'nothing in the scene (a shadow\'s own, or gone by the next frame)'}`];
  if (differs?.more.length) parts.push(`it has and the nearest before it has not: ${some(differs.more)}`);
  if (differs?.less.length) parts.push(`the nearest has and it has not: ${some(differs.less)}`);
  if (differs && !differs.more.length && !differs.less.length) parts.push('the same source as one before it');
  return parts.join('; ');
}

/**
 * The run's records against the list: a maker with no line on it (by its function, or by its file) fails naming the function, what it made and what the run was doing, and the
 * lines of an issue none of whose files built anything fail as stale, so the list only shrinks. Returns { makers, failures, stale, total, frames, spawned },
 * `makers` each maker's counts by kind.
 */
export function checkBuilt({ records: all, frames = 0 }, known = KNOWN_MAKERS) {
  const records = all.filter((r) => !r.spawn); // what `spawn` or the kit line-up built on purpose (#2006 SPAWN_FILE, #1895 LINEUP_FILE) is not counted
  const makers = new Map();
  for (const r of records) {
    const m = makers.get(r.maker) ?? { maker: r.maker, total: 0, kinds: {}, doing: new Set(), frames: new Set(), programs: [] };
    m.total++;
    m.kinds[r.kind] = (m.kinds[r.kind] ?? 0) + 1;
    if (r.doing) m.doing.add(r.doing);
    m.frames.add(r.frame);
    if (r.kind === 'program' && r.program !== undefined) m.programs.push(`${programWords(r)}${r.doing ? ` (${r.doing})` : ''}`);
    makers.set(r.maker, m);
  }
  const plural = (k, n) => (n === 1 ? k : k === 'geometry' ? 'geometries' : `${k}s`);
  const kinds = (m) => Object.entries(m.kinds).map(([k, n]) => `${n} ${plural(k, n)}`).join(', ');
  const doing = (m) => [...m.doing].slice(0, 3).join('; ') + (m.doing.size > 3 ? `; and ${m.doing.size - 3} more` : '') || 'between the steps';
  const failures = [...makers.values()]
    .filter((m) => !lineFor(m.maker, known))
    .map((m) => `built in play: ${m.maker} made ${kinds(m)} in ${m.frames.size} frames, while ${doing(m)}${m.programs.map((p) => `\n      program: ${p}`).join('')}`);
  const seenLines = new Set([...makers.keys()].map((m) => lineFor(m, known)).filter(Boolean));
  const seenIssues = new Set(Object.entries(known).filter(([k]) => seenLines.has(k)).map(([, v]) => v.issue));
  const stale = Object.entries(known)
    .filter(([, v]) => !seenIssues.has(v.issue))
    .map(([f, v]) => `built in play: ${f} is in KNOWN_MAKERS (tools/builtInPlay.mjs) under #${v.issue}, and nothing under #${v.issue} built anything: take its lines out`);
  const list = [...makers.values()].sort((a, b) => b.total - a.total).map((m) => ({ maker: m.maker, total: m.total, kinds: kinds(m), frames: m.frames.size, issue: known[lineFor(m.maker, known)]?.issue }));
  return { makers: list, failures, stale, total: records.length, frames, spawned: all.length - records.length };
}

/** The job summary's lines: how many things were built in play, in how many frames, and how many known makers are left. */
export function builtSummary({ makers, total, frames, spawned = 0 }, known = KNOWN_MAKERS) {
  const lines = [
    '### Built in a frame of play',
    '',
    `${total.toLocaleString('en-GB')} things built in ${frames.toLocaleString('en-GB')} frames of play; ${Object.keys(known).length} known makers left in \`KNOWN_MAKERS\` (tools/builtInPlay.mjs), under ${new Set(Object.values(known).map((v) => v.issue)).size} issues; the list only shrinks.${spawned ? ` ${spawned.toLocaleString('en-GB')} more built by \`spawn\` or the kit line-up on purpose, not counted (#2006, #1895).` : ''}`,
  ];
  if (makers.length) {
    lines.push('', '| Maker | Built | Frames | Issue |', '| --- | --- | --- | --- |');
    for (const m of makers) lines.push(`| \`${m.maker}\` | ${m.kinds} | ${m.frames} | ${m.issue ? `#${m.issue}` : '**new**'} |`);
  }
  return lines.join('\n');
}
