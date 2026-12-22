// How much of the game a smoke run reaches (#767). The smoke test only sees what it runs, so CI measures the share of `game.ts`, of each host file and of
// all of `src` that Chrome's coverage says ran, and fails if one falls below its floor here. Pure functions over Chrome's coverage entries, so a test can try them.
//
// Measured over the dev server (SMOKE_DEV=1), not the build: the built bundle is one file, so there is nothing to give a share per file, and Chrome's
// ranges on it would need its source map to be turned back into files. The dev server serves each module as its own file. Its inline source maps are
// stripped first: left in they count as code and every share reads about 96%.
//
// A share counts whole functions (#1212): Chrome is asked for function coverage, not block coverage, which doubled the time the world took to build on
// the dev server. A function that was called counts all of its bytes, branches it never took included, and one never called counts none, so a share
// reads higher than it did by blocks. It still falls when something stops running: a function no longer called takes its bytes out.

/** The share of each of these that a smoke run reaches, as a whole-number percentage, with the point each may not fall below. Each floor is 2 points
 * under the worst of five CI runs, so the ordinary differences between runs don't fail a PR. To raise one, run the Smoke play job a few times (it prints the
 * shares in its summary; #1182) and set it 2 under the lowest. To add a host file, add a line here: a test fails until it has one. All of them were set
 * again from five Smoke play runs when the shares began counting whole functions (#1212). */
export const FLOORS = {
  all: 85,
  'src/game.ts': 79,
  hosts: {
    'src/console/gameHost.ts': 88,
    'src/items/feedingHost.ts': 64, // these three (#1890) from one local run, 5 under it, until five CI runs set them
    'src/vehicle/radiosHost.ts': 75,
    'src/world/animalsHost.ts': 87,
    'src/world/dayHost.ts': 90, // these two (#1890) run whole as every farm loads, so read near 100; set by reckoning until five CI runs set them
    'src/effects/glassHost.ts': 90,
    'src/input/padHost.ts': 71, // these four out of game.ts (#1890): one local smoke run read 83.0 (the frame reads the pad), 82.7, 54.4 and 74.2 (the
    'src/npc/carsHost.ts': 70, // panel's goes, races and timed runs); set from one run, so 12 under rather than 2
    'src/npc/racesHost.ts': 42,
    'src/npc/timedRunsHost.ts': 62,
    'src/farm/arrivalHost.ts': 80, // these two (#1890) set up what the load made at every load, so read near whole; set by reckoning until five
    'src/npc/contestsHost.ts': 80, // CI runs set them
    'src/items/powerHost.ts': 64,
    'src/items/rackHost.ts': 90,
    'src/items/toolsHost.ts': 64,
    'src/items/bottlesHost.ts': 80,
    'src/items/towHost.ts': 62,
    'src/items/tractorWorkHost.ts': 44,
    'src/npc/girlControlsHost.ts': 90, // its two functions both run every frame (#647), so it reads 100; set by reckoning, not from runs
    'src/npc/moverWatchHost.ts': 88, // one local smoke run read 100 (the smoke has a girl come to watch the Hornet delivered, #1349); set from one run, so 12 under rather than 2
    'src/npc/girlsHost.ts': 91, // building the girls, out of Game.load (#1890): one local play run read 96.7, so 5 under it until five CI runs set it
    'src/npc/girlShedHost.ts': 54, // one local smoke run read 66.8 (the panel's actions send each girl, and are refused with nothing in the barn, #328); set from one run, so 12 under rather than 2
    'src/workshop/manualHost.ts': 80, // new (#221): one local run read 87.9 (the manual and manualAmy scenes open it and start a job); set from one run, so 8 under rather than 2
    'src/workshop/handJobHost.ts': 30, // new (#220): one local run read 38.0 (the handPlug scene starts the job); set from one run, so 8 under rather than 2
    'src/workshop/pitHost.ts': 69, // one local smoke run read 81.4 (the inspectionpit scene and the panel's actions send each girl down, #329); set from one run, so 12 under rather than 2
    'src/npc/tidyUpHost.ts': 38, // moved out of game.ts (#517); a local run read 70.7 and CI's 42.5 (how far Amy gets with a tidy-up varies); set from CI's one run, so 4 under rather than 2
    'src/npc/layersHost.ts': 71, // new (#186, the jumper and coat code out of game.ts): one local smoke run read 83.7 (the panel's tie, sleeves and leave, and the wardrobe scene); set from one run, so 12 under rather than 2
    'src/npc/mindsHost.ts': 78, // the lift and Call them (#690) only run with a far place or a whistle; tests/farWalkHost.test.js holds them
    'src/npc/fireHost.ts': 60, // out of game.ts (#1890): one local smoke run read 72.9 (the panel's bonfire buttons and the girls' sit); set from one run, so 12 under rather than 2
    'src/farm/endOfDayHost.ts': 50, // out of game.ts (#1890): one local smoke run read 62.4 (the calendar's prompt and the panel's lines; calling it a day reloads the page, so the smoke never does); set from one run, so 12 under rather than 2
    'src/farm/jobsHost.ts': 90, // these four set up what the load made (#1890, out of game.ts): one local smoke run read 95.5, 96.2, 86.5 and
    'src/items/fuelHost.ts': 91, // 91.6 (the prompts' functions run when you look at each); set from one run, so 5 under, until five CI runs set them
    'src/items/towKitHost.ts': 81,
    'src/workshop/benchHost.ts': 86,
    'src/photos/photoHost.ts': 44,
    'src/start/startCardHost.ts': 98, // one local smoke run read 100.0 (the start card before Ready, #1429)
    'src/vehicle/seatMoveHost.ts': 62, // one local smoke run read 73.9 (the scenes take you to the wheel of a car); set from one run, so 12 under rather than 2
    'src/vehicle/snowChainsHost.ts': 66, // one local smoke run read 78.5 (the smoke's fleet has the Tor); set from one run, so 12 under rather than 2
    'src/vehicle/snowBladeHost.ts': 70, // one local smoke run read 82.6 (the smoke's fleet has the RB300); set from one run, so 12 under rather than 2
    'src/visitors/collectionHost.ts': 83, // one local smoke run read 95.4 (the smoke collects the Hornet the deliveries brought, #1348); set from one run, so 12 under rather than 2
    'src/visitors/deliveryHost.ts': 87, // one local smoke run read 99.2 (the smoke delivers a Hornet and a tractor, #1347); set from one run, so 12 under rather than 2
    'src/world/farmBirdsHost.ts': 90,
    'src/world/farmJobsHost.ts': 56,
    'src/world/fieldWorkHost.ts': 53,
    'src/world/hutHost.ts': 83,
    'src/world/motHost.ts': 66,
    'src/world/mowHost.ts': 72, // #1891: as TypeScript its comments are stripped before Chrome counts it, so the same reach reads lower (74.7 locally); 2 under that
    'src/visitors/neighbourHost.ts': 82,
    'src/visitors/rollingRoadHost.ts': 57,
    'src/visitors/trafficHost.ts': 83,
    'src/visitors/turnRoundHost.ts': 65,
    'src/world/villageHost.ts': 78,
    'src/world/weatherHost.ts': 83,
  },
};

const MAP_COMMENT = /\n?\/\/# sourceMappingURL=data:[^\n]*\s*$/;

/** The source path a coverage entry is for ("src/game.ts"), or null for anything that is not the game's own code (libraries, the page). */
export function sourcePath(url) {
  let path;
  try {
    path = new URL(url).pathname.replace(/^\//, '');
  } catch {
    return null;
  }
  return /^src\/.*\.(js|ts)$/.test(path) ? path : null;
}

/** { 'src/game.ts': { covered, total } } from Chrome's coverage entries ({ url, text, ranges: [{ start, end }] }), source maps stripped. */
export function bytesByFile(entries) {
  const out = {};
  for (const e of entries) {
    const path = sourcePath(e.url);
    if (!path) continue;
    const text = e.text.replace(MAP_COMMENT, '');
    const total = text.length;
    let covered = 0;
    for (const r of e.ranges) covered += Math.max(0, Math.min(r.end, total) - Math.min(r.start, total));
    out[path] = { covered, total };
  }
  return out;
}

const pct = (v) => (v.total ? (100 * v.covered) / v.total : 0);

/** Every share as { name, share } in a fixed order: all of src, game.ts, then each host file the floors list (or that was loaded). */
export function sharesOf(bytes, floors = FLOORS) {
  const sum = Object.values(bytes).reduce((a, v) => ({ covered: a.covered + v.covered, total: a.total + v.total }), { covered: 0, total: 0 });
  const hostNames = [...new Set([...Object.keys(floors.hosts), ...Object.keys(bytes).filter((p) => /Host\.(js|ts)$/.test(p))])].sort();
  return [
    { name: 'all', label: 'all of src', share: pct(sum) },
    { name: 'src/game.ts', label: 'src/game.ts', share: pct(bytes['src/game.ts'] ?? { covered: 0, total: 0 }) },
    ...hostNames.map((p) => ({ name: p, label: p, share: pct(bytes[p] ?? { covered: 0, total: 0 }), host: true })),
  ];
}

/**
 * The functions a run never called in one file, biggest first, as [{ name, share }] (share in points of the file): each gap between the ranges that ran is one,
 * as Chrome is asked for whole functions, and its name is what the gap starts with. What to reach next when a share is close to its floor (#2011).
 */
export function neverCalled(entries, path, { count = 5, least = 250 } = {}) {
  const e = entries.find((x) => sourcePath(x.url) === path);
  if (!e) return [];
  const text = e.text.replace(MAP_COMMENT, '');
  const gaps = [];
  let at = 0;
  for (const r of [...e.ranges].sort((a, b) => a.start - b.start).concat({ start: text.length, end: text.length })) {
    if (Math.min(r.start, text.length) - at >= least) gaps.push({ from: at, size: Math.min(r.start, text.length) - at });
    at = Math.max(at, r.end);
  }
  const nameAt = (from) => /^\s*(?:(?:async|static|get|set|function)\s+)*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(text.slice(from, from + 200))?.[1] ?? `one at line ${text.slice(0, from).split('\n').length} as served`;
  return gaps.sort((a, b) => b.size - a.size).slice(0, count).map((g) => ({ name: nameAt(g.from), share: (100 * g.size) / text.length }));
}

/** How near its floor a share may come, in points, before a run on the Mac fails: GitHub's own runs of the same files read up to 0.8 apart (#2011). */
export const ROOM = 1;
const NEAR_WHOLE = 95; // a file reading this high has next to nothing left to reach, so its floor is always close

/** A line for each share over its floor with less than ROOM to spare, naming the biggest functions the run never called (`unreached(path)`, neverCalled's). */
export function closeToFloor(rows, unreached = () => []) {
  return rows
    .filter((r) => r.floor !== undefined && r.share >= r.floor && r.share < r.floor + ROOM && r.share < NEAR_WHOLE)
    .map((r) => {
      const left = unreached(r.name).map((f) => `${f.name} (${f.share.toFixed(1)})`);
      return `${r.label}: ${r.share.toFixed(1)}% is less than ${ROOM} point over its floor of ${r.floor}%, so another run of the same files could fall under it. Have the smoke reach more of it with a scene ` +
        `(src/debug/scenes), not a lower floor${left.length ? `; the biggest it never calls, in points: ${left.join(', ')}` : ''}`;
    });
}

const floorOf = (name, floors) => (name === 'all' ? floors.all : name === 'src/game.ts' ? floors['src/game.ts'] : floors.hosts[name]);

/** The shares with their floors, and a message for each that is below: what it is, what it was, and what to do. */
export function checkShares(shares, floors = FLOORS) {
  const rows = shares.map((s) => ({ ...s, floor: floorOf(s.name, floors) }));
  const failures = [];
  for (const r of rows) {
    if (r.floor === undefined) {
      failures.push(`${r.label} has no floor in tools/smokeCoverage.mjs: add a line for it (a new host file needs one)`);
    } else if (r.share < r.floor) {
      failures.push(
        `${r.label}: the smoke run reached ${r.share.toFixed(1)}% of it, under its floor of ${r.floor}%. Something that ran before no longer does: look for an action, prompt, ` +
          `verb or scene in tools/smokeActions.mjs that stopped before reaching it. If it is meant (code removed, or moved to a file with its own floor), lower the floor in tools/smokeCoverage.mjs and say why`,
      );
    }
  }
  return { rows, failures };
}

/** A markdown table for the job summary. */
export function summaryMarkdown(rows) {
  const lines = ['### What the smoke run reached', '', '| File | Reached | Floor |', '|---|---:|---:|'];
  for (const r of rows) lines.push(`| ${r.label} | ${r.share.toFixed(1)}% | ${r.floor ?? 'none'}% |`);
  return lines.join('\n');
}
