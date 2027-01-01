import { describe, it, expect } from 'vitest';
import { writeSync } from 'fs';
import { buildGameTree } from '../src/console/gameTree.ts';
import { buildCommands } from '../src/console/commands.ts';
import { Shell, resolve, parseValue } from '../src/console/shell.ts';
import { VEHICLE_VERBS } from '../src/console/gameHost.ts';
import { VEHICLE_NAMES } from '../src/vehicle/names.ts';
import { girlActions } from '../src/debug/girlActions.ts';
import { jobActions } from '../src/debug/jobActions.ts';
import { SCENES } from '../src/debug/scenes.ts';
import { FIELDS_PLAN } from '../src/world/layout.ts';
import { BUILT_KINDS } from '../src/world/fieldLandmarks.ts';
import { WEATHER_KINDS } from '../src/world/weather.ts';
import { readSource } from '../tools/sourceFiles.mjs';

// `tools/consolePath.sh 'lane.kids on' 'tp me 105 -17' 'mist vauclair'` runs each line through the real command table and tree, so nothing
// reaches Jamie unrun. The game is a stand-in: it has no vehicles of its own (the stand-in knows every vehicle by its model name:
// farm300, tor, crag, vauclair ...), `tp` places and the things you carry that `tp` moves (oil-bottle, petrol-can ...) are read from gameHost.ts, and
// a value is parsed but never set. A NO about a vehicle id may be the stand-in, not the line. Every item is on the stand-in farm (#2259): a real farm
// makes each at load today, but one it only gets once bought would be ok here before the farm has it, as a job line is.
const root = () => buildGameTree({ units: [], companions: [], weather: {}, weatherHost: { setSnowCover: () => undefined } }, {});
const asked = (process.env.CONSOLE_LINES ?? '').split('\n').filter((l) => l.trim());

const placeNames = () => {
  const src = readSource('src/console/gameHost.ts');
  const spots = src.slice(src.indexOf('const spots = {'), src.indexOf('return Object.fromEntries'));
  // and, on the new farm, one for each of its fields by its key (gameHost.ts `inFields`) and one for each landmark the game builds, by its kind in lower case (`landmarks`)
  return [...new Set([...spots.matchAll(/^ {6}(\w+):/gm)].map((m) => m[1]).concat(FIELDS_PLAN.map((f) => f.name), BUILT_KINDS.map((k) => k.toLowerCase())))];
};

// The things you carry that `tp` can move, by the names the game gives them: the keys of `items` in gameHost.ts, read as placeNames reads its
// spots, so a new item is known here the day it is added there (#2259). Every one is on the stand-in farm; a real farm makes each at load.
const itemNames = () => {
  const src = readSource('src/console/gameHost.ts');
  const start = src.indexOf('const items: Record<string, MaybeItem> = {');
  if (start < 0) throw new Error('consolePaths: the items list in src/console/gameHost.ts has moved; read it from where it is now');
  return [...src.slice(start, src.indexOf('};', start)).matchAll(/^ {4}'?([\w-]+)'?: g\.\w+,/gm)].map((m) => m[1]);
};

// Every job is on this stand-in farm, so a job line that is NO here may be a job a real farm does not have (`job` on its own lists them).
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : anything()), apply: () => 0 });
const standInJobs = () => jobActions(new Proxy({ serviceJob: { name: '', kinds: [], left: new Set() } }, { get: (t, k) => (k in t ? t[k] : anything()) })).jobs;

const standIn = () => {
  const vehicles = [...Object.keys(VEHICLE_NAMES), 'rusty'];
  const places = Object.fromEntries(placeNames().map((n) => [n, { x: 0, z: 0 }]));
  const items = itemNames();
  const base = {
    vehicleVerbs: VEHICLE_VERBS,
    vehicles: () => vehicles.map((id) => ({ id, name: id, summary: '' })),
    girls: () => ['amy', 'jess'],
    things: () => ['me', ...vehicles, 'amy', 'jess', ...items],
    places: () => places,
    locate: () => ({ x: 0, y: 0, z: 0, heading: 0 }),
    put: (thing, spot) => `${thing} to ${spot.x}, ${spot.z}`,
    girlVerbs: (id) => girlActions({ companions: [{ character: { id }, name: id }], hud: { toast: () => {} } }).forGirl(id),
    vehicleVerb: (id, verb) => `${id}: ${verb}`,
    jobs: () => standInJobs().map((j) => ({ id: j.id, name: j.name, stage: '', verbs: j.actions.map((a) => ({ verb: a.verb, label: a.label })) })),
    jobVerb: () => undefined,
    scenes: () => SCENES.map(({ id, label }) => ({ id, label })),
    runScene: () => [],
    startDairy: () => true, // the stand-in's neighbour has her dairy
    weatherKinds: () => Object.keys(WEATHER_KINDS),
    weatherNow: () => '',
    setWeather: (kind) => kind,
    playLog: () => [], // the play log (#1786): none kept on the stand-in
    playLogText: () => '',
    seeds: () => ({ line: '', link: '' }),
    perf: () => ({ fps: 60, ms: 16, worstMs: 20, maxFps: 0, calls: 0, triangles: 0, width: 0, height: 0, pixelRatio: 1 }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => undefined) });
};

// `tools/issueLint.mjs` sends every backticked phrase of an issue and wants only the console lines judged: with CONSOLE_KNOWN_ONLY a line whose first
// word is neither a command nor a folder of the tree is skipped, not called wrong.
const check = (shell, line) => {
  const [head, ...rest] = line.trim().split(/\s+/);
  if (process.env.CONSOLE_KNOWN_ONLY && !shell.command(head) && !Object.keys(shell.root.children()).includes(head.split('.')[0])) return `skip ${line}`;
  if (shell.command(head)) {
    const out = shell.run(line);
    const bad = out.find((o) => o.kind === 'error');
    return bad ? `NO   ${line}: ${bad.text}` : `ok   ${line}`;
  }
  const r = resolve(shell.root, head);
  if (r.error) return `NO   ${line}: ${r.error}`;
  if (r.node.group) return rest.length ? `NO   ${line}: ${head} is a folder, not a value` : `ok   ${line} (folder: ${Object.keys(r.node.children()).slice(0, 40).join(', ')})`;
  if (!rest.length) return `ok   ${line} (reads ${r.node.type})`;
  if (!r.node.set) return `NO   ${line}: ${head} is read only`;
  const p = parseValue(r.node, rest[0] === '=' ? rest.slice(1).join(' ') : rest.join(' '));
  return p.error ? `NO   ${line}: ${p.error}` : `ok   ${line} (sets ${r.node.type})`;
};

describe('console lines', () => {
  it('has the top-level folders other docs name', () => {
    const top = Object.keys(root().children());
    for (const name of ['vehicle', 'girl', 'weather', 'farm', 'lane', 'village', 'pit', 'mot', 'river']) expect(top).toContain(name);
  });

  it('runs tp the way its usage says', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    expect(check(shell, 'tp me 105 -17')).toMatch(/^ok/);
    expect(check(shell, 'tp me to barn')).toMatch(/^ok/);
    expect(check(shell, 'tp me to 105 -17')).toMatch(/^NO/);
  });

  it('runs perf, which reads the game\'s frame figures', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    expect(check(shell, 'perf')).toMatch(/^ok/);
  });

  it('changes the weather to a kind the game has, and names them when it has none such', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    for (const line of ['weather', 'weather snow', 'weather rain']) expect(check(shell, line)).toBe(`ok   ${line}`);
    expect(check(shell, 'weather blizard')).toMatch(/^NO .*no weather "blizard". There is .*snow/);
  });

  it('sets how far the ground is under snow, which the game does through its weather host (#1570)', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    for (const line of ['set weather.snowCover 0.5', 'weather.snowCover 0.5']) expect(check(shell, line)).toMatch(/^ok/);
    expect(check(shell, 'set weather.snowCover lots')).toMatch(/^NO/);
  });

  it('starts a scene whose id has a capital, typed as it is or in lower case', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    const capitals = SCENES.filter((s) => s.id !== s.id.toLowerCase()).map((s) => s.id);
    expect(capitals.length).toBeGreaterThan(0);
    for (const id of capitals) {
      expect(check(shell, `scene ${id}`)).toMatch(/^ok/);
      expect(check(shell, `scene ${id.toLowerCase()}`)).toMatch(/^ok/);
    }
  });

  it('moves an item the game lists, and names them all when one is misspelt (#2259)', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    expect(itemNames()).toContain('oil-bottle');
    expect(check(shell, 'tp oil-bottle to yard')).toMatch(/^ok/);
    const wrong = check(shell, 'tp oil-botle to yard');
    expect(wrong).toMatch(/^NO .*nothing called "oil-botle" to move/);
    for (const name of itemNames()) expect(wrong).toContain(name);
  });

  it.runIf(asked.length)('answers for the lines asked about', () => {
    const shell = new Shell({ root: root(), commands: buildCommands(standIn()) });
    writeSync(2, `\n${asked.map((l) => check(shell, l)).join('\n')}\n`);
  });
});
