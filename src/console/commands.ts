// The console's commands. They work on the tree (shell.ts) and on a `host`, the game seen through a small set of calls (gameHost.ts),
// so they are tested here against a stand-in host. Keep every command in `GROUPS` order: `help` prints them like that.
import { resolve, walk, show, describe, parseValue, pathCandidates, type Command, type Found, type Shell } from './shell.ts';
import { DAIRY_SOUNDS, DAIRY_SOUND_NAMES } from '../world/dairySound.ts';
import { PART_READINGS } from '../workshop/heldPart.ts';
import { HAND_SOUNDS } from '../audio/workshopAudio.ts';
import { TOOL_IDS } from '../items/toolKit.ts';
import { noteLine, type PlayNote } from '../core/playLog.ts';
import { shaderSplitText, type ShaderSplit } from '../core/shaderPrep.ts';
import type { Spot, TreeHost } from './tree/context.ts';
import { FIGURE_NAMES, isFigure } from '../npc/figures.ts';

/** Where to put something: metres, and a heading in degrees if it should turn. */
export interface Place { x: number, z: number, heading?: number }

/** How hard the game is working, as `perf` prints it. */
export interface Perf {
  fps: number, ms: number, worstMs: number, maxFps: number, calls: number, triangles: number, width: number, height: number, pixelRatio: number,
  p99Ms?: number, longFrames?: number, longTotal?: number, longFrameCauses?: string[],
  ground?: { built: number, tiles: number, bySteps: Record<string, number>, waiting: number, worstBuildMs: number } | null,
  shaderPrep?: { programs: number, ms: number, split?: ShaderSplit } | null,
  firstViewGround?: { built: number, painted: number, ms: number } | null,
  groundPainting?: { painted: number, waiting: number, worstFrameMs: number, worstFinishMs: number } | null,
  standing?: { vehicles: number, still: number, parts: number, walked: number } | null,
  sceneryStanding?: { vehicles: number, still: number, parts: number, walked: number } | null,
  heapMb?: number, allocMbPerSecond: number,
  stages?: { name: string, ms: number }[],
}

/** The game seen through the calls the commands make (gameHost.ts makes it; the tests use a stand-in). */
export interface CommandHost extends TreeHost {
  vehicles(): { id: string, name: string, summary?: string }[];
  girls(): string[];
  things(): string[];
  places(): Record<string, Place>;
  vehicleVerbs: { name: string, help: string }[];
  vehicleVerb(id: string, verb: string): unknown;
  resetThing(thing: string): unknown;
  bonnet(id: string, open: boolean): unknown;
  seat(id: string, off: boolean): unknown;
  girlVerbs(id: string): { verb: string, label: string, vehicle?: boolean }[];
  girlVerb(id: string, verb: string, vehicleId?: string): void;
  figureNow(): string;
  setFigure(name: string): string;
  girlState?(id: string): string | null | undefined;
  jobs(): { id: string, name: string, stage: unknown, verbs: { verb: string, label: string }[] }[];
  jobVerb(id: string, verb: string): unknown;
  keysNow(): unknown;
  keysHang(): unknown;
  keyPut(id: string, at: string): unknown;
  toolsNow(): unknown;
  toolPut(id: string, where?: string): unknown;
  toolboxOpen(open: boolean): unknown;
  manual(id: string, kind: string, read: boolean): unknown;
  byHand(what: string, tool: string | undefined, job: string | undefined): unknown;
  partHold(part: string, kind: string | undefined): unknown;
  dip(id: string | null, what: string): unknown;
  spawnModels(): { models: string[], conditions: string[] };
  spawnVehicle(model: string, condition?: string, options?: { evenSeeded?: boolean }): string;
  removeVehicle(id: string, options?: { evenSeeded?: boolean }): string;
  moverNow(): unknown;
  moverBring(): unknown;
  moverCollect(): unknown;
  weatherKinds(): string[];
  weatherNow(): unknown;
  setWeather(kind: string): unknown;
  ploughNow(): unknown;
  ploughYard(): unknown;
  ploughFill(): unknown;
  ploughBehind(metres: number): unknown;
  birdsNow(): unknown;
  startBirds(kind: string): unknown;
  distantNow(): unknown;
  startDistant(kind: string): unknown;
  dairyNow(): unknown;
  startDairy(name: string): boolean;
  layoutNow(): unknown;
  scenes(): { id: string, label: string }[];
  runScene(id: string, shell: Shell): unknown[];
  dump(text: string): void;
  farmText(): unknown;
  farmSave(): unknown;
  farmJson(): string;
  farmWipe(): unknown;
  farmEndDay(): unknown;
  farmSendHome(): unknown;
  farmLoad(json: string): unknown;
  notebookLearnt(): { id: string, text: string, learnt: boolean }[];
  learnThing(id: string): unknown;
  learnAll(): unknown;
  forgetAll(): unknown;
  playLog(): PlayNote[];
  playLogText(): string;
  clearPlayLog(): unknown;
  seeds(): { line: string, link: string };
  errors(): { name: string, count: number, message: string }[];
  clearErrors(): unknown;
  perf(): Perf;
}

// The npc, workshop and world modules' lists, read by a name typed at the console.
const DAIRY: Record<string, { label: string }> = DAIRY_SOUNDS;
const READINGS: Record<string, string[] | undefined> = PART_READINGS;

/*
 * host:
 *   vehicles(): [{ id, name }]            girls(): string[]            things(): string[]  (me, vehicles, girls, items)
 *   places(): { [name]: { x, z, heading? } }
 *   locate(thing): { x, y, z, heading } | null      put(thing, { x, z, heading? }): string
 *   vehicleVerbs: string[]                vehicleVerb(id, verb): string | void      resetThing(thing): string
 *   bonnet(id, open): string   (a Tor's, Crag's or car's bonnet up or shut, #920, #921)
 *   seat(id, off): string   (a quad's seat off on the ground or clipped on, #922)
 *   girlVerbs(id): [{ verb, label, vehicle }]         girlVerb(id, verb, vehicleId): void
 *   figureNow(): string   setFigure(name): string   (the girls' figures, npc/figures.ts, #2302)
 *   jobs(): [{ id, name, stage, verbs: [{ verb, label }] }]   jobVerb(id, verb): string | void   (the farm's jobs, as the panel's Jobs folder)
 *   weatherKinds(): string[]              setWeather(kind): string
 *   layoutNow(): string   (which farm this is, and its field names)
 *   dump(text): void                      (copies to the clipboard)
 *   farmText(): string   farmSave(): boolean   farmJson(): string   farmLoad(json): string   farmWipe(): void   farmEndDay(): string   farmSendHome(): string   (the farm that remembers)
 *   notebookLearnt(): [{ id, text, learnt }]   learnThing(id): boolean   learnAll(): void   forgetAll(): void   (the notebook's "Things I've learnt")
 *   scenes(): [{ id, label }]   runScene(id, shell): string[]   (a feature set up at once: debug/scenes.ts)
 *   seeds(): { line, link }   (which game this is, and an address that starts it again, core/gameSeeds.ts)
 *   errors(): [{ name, count, message }]   clearErrors(): void   (features whose update threw, caught by core/featureGuard.ts)
 *   playLog(): notes (core/playLog.ts, oldest first)   playLogText(): string   clearPlayLog(): void   (a note a minute of how play ran, #1786)
 *   perf(): { fps, ms, worstMs, p99Ms, longFrames, longTotal, longFrameCauses, ground, heapMb, allocMbPerSecond, calls, triangles, width, height, pixelRatio, maxFps }   (how hard the game is working)
 */

const GROUPS = ['Looking', 'Changing', 'Moving', 'Vehicles', 'Girls', 'World', 'Console'];
const num = (t: string | undefined, what: string): number => {
  const n = Number(t);
  if (t === undefined || t === '' || !Number.isFinite(n)) throw new Error(`${what} should be a number${t === undefined ? ' (it is missing)' : `, not "${t}"`}`);
  return n;
};
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const round = (v: number, d = 1): number => Math.round(v * 10 ** d) / 10 ** d;
const fmtPos = (p: Spot): string => `x ${round(p.x)}, z ${round(p.z)}, up ${round(p.y)}, heading ${Math.round(p.heading)}°`;

// The birds `birds` can start, and what it says when it does (#124, #1246, #1248).
const BIRDS = ['chorus', 'rooks', 'swallows', 'bats', 'owls', 'fox'];
const BIRDS_STARTED: Record<string, string> = {
  chorus: 'the dawn chorus starts round you',
  rooks: 'a flock of rooks is coming over',
  swallows: 'swallows start working round the barn',
  bats: 'bats start flitting round the barn\'s ends',
  owls: 'a pair of tawny owls start calling from the trees round you',
  fox: 'a vixen screams from a hedge near you',
};
// What `distant` can start beyond the farm, and what it says when it does (#1247).
const DISTANT = ['tractor', 'plane'];
const DISTANT_STARTED: Record<string, string> = {
  tractor: 'someone\'s tractor starts working a field beyond the farm',
  plane: 'an aeroplane is coming over',
};
export function buildCommands(host: CommandHost): Command[] {
  const vehicleIds = (): string[] => host.vehicles().map((v) => v.id);
  const needVehicle = (id: unknown): string => {
    const key = vehicleIds().find((v) => v.toLowerCase() === String(id).toLowerCase());
    if (!key) throw new Error(`no vehicle "${id}". There is ${vehicleIds().join(', ')}`);
    return key;
  };
  const needThing = (id: unknown): string => {
    const key = host.things().find((t) => t.toLowerCase() === String(id).toLowerCase());
    if (!key) throw new Error(`nothing called "${id}" to move. Try ${host.things().join(', ')}`);
    return key;
  };
  const needGirl = (id: unknown): string => {
    const key = host.girls().find((t) => t.toLowerCase() === String(id).toLowerCase());
    if (!key) throw new Error(`no girl "${id}". There is ${host.girls().join(', ')}`);
    return key;
  };
  const list = (...xs: string[][]): string[] => xs.flat();
  const pathOf = (shell: Shell, p: string): Exclude<Found, { error: string }> => {
    const r = resolve(shell.root, p);
    if (r.error !== undefined) throw new Error(r.error);
    return r;
  };

  /** Where a thing would go for "to <place or thing>": a place's spot, or a few metres from another thing. */
  const target = (mover: string, word: string): Place => {
    const places = host.places();
    const placeKey = Object.keys(places).find((k) => k === word.toLowerCase());
    if (placeKey) return { ...places[placeKey] };
    const other = host.things().find((t) => t.toLowerCase() === word.toLowerCase());
    if (!other) {
      const vehicles = host.vehicles().map((v) => v.id); // a vehicle is typed by its model name (tor, not landrover), so say which there are
      throw new Error(`"${word}" is not a place or a thing. Places: ${Object.keys(places).join(', ')}. Vehicles: ${vehicles.join(', ')}`);
    }
    const at = host.locate(other);
    if (!at) throw new Error(`cannot tell where ${other} is`);
    // Beside them if it is you being put there, otherwise a few metres in front of them, facing the way they do.
    const h = (at.heading * Math.PI) / 180;
    if (mover === 'me') return { x: at.x + 2.5, z: at.z, heading: at.heading + 90 };
    return { x: at.x + Math.sin(h) * 3.5, z: at.z + Math.cos(h) * 3.5, heading: at.heading };
  };

  const placeOptions = (): string[] => Object.keys(host.places());
  const thingOptions = (): string[] => host.things();

  return [
    // Looking ---------------------------------------------------------------------------------------------------------------
    {
      name: 'help',
      aliases: ['?', 'commands'],
      group: 'Looking',
      usage: 'help [command]',
      help: 'every command, or one in detail',
      examples: ['help', 'help tp'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['topics', ...ctx.shell.commands.filter((c) => !c.hidden).map((c) => c.name)] : []),
      run: ([what], shell) => {
        if (what === 'topics') return topics();
        if (what) {
          const c = shell.command(what);
          if (!c) throw new Error(`no command "${what}"`);
          return [`${c.usage}${c.aliases?.length ? `   (also ${c.aliases.join(', ')})` : ''}`, `  ${c.help}`, ...(c.examples ?? []).map((e) => `  e.g. ${e}`)];
        }
        const out = [
          'Type a command and press [Enter]. [Tab] completes (and goes through the choices), the arrow keys bring back old lines, backslash shuts this.',
          'Values live in a tree: vehicle.farm300.temperature, girl.amy.favour, weather.rain, tune.engine... Type a value\'s path alone to read it,',
          'or the path and a number (vehicle.farm300.temperature 0.5) to set it. help topics explains the tree and positions.',
        ];
        for (const group of GROUPS) {
          const here = shell.commands.filter((c) => c.group === group && !c.hidden);
          if (!here.length) continue;
          out.push('', `${group}:`);
          for (const c of here) out.push(`  ${c.usage.padEnd(46)} ${c.help}`);
        }
        return out;
      },
    },
    {
      name: 'list',
      aliases: ['ls'],
      group: 'Looking',
      usage: 'list [path]',
      help: 'what is inside a folder of values (no path: the top)',
      examples: ['list', 'list vehicle', 'list vehicle.farm300', 'ls girl.amy'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial, { foldersOnly: true }) : []),
      run: ([path], shell) => {
        const { node, path: where } = path ? pathOf(shell, path) : { node: shell.root, path: '' };
        if (!node.group) return `${where} = ${show(node)}   (${describe(node) || 'a value'})`;
        const kids = Object.entries(node.children());
        if (!kids.length) return `${where || 'the console'} is empty`;
        return kids.map(([name, n]) => (n.group ? `${name}.` : `${name.padEnd(28)} ${show(n).padEnd(14)} ${describe(n)}`));
      },
    },
    {
      name: 'get',
      aliases: ['print'],
      group: 'Looking',
      usage: 'get <path>',
      help: 'read a value, or every value in a folder',
      examples: ['get vehicle.farm300.temperature', 'get weather'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial) : []),
      run: ([path], shell) => {
        if (!path) throw new Error('get what? e.g. get vehicle.farm300.fuel');
        return shell.read(pathOf(shell, path));
      },
    },
    {
      name: 'find',
      aliases: ['search'],
      group: 'Looking',
      usage: 'find <text>',
      help: 'every value whose path has that in it (all the words must match)',
      examples: ['find psi', 'find red temp', 'find favour'],
      run: (words, shell) => {
        if (!words.length) throw new Error('find what? e.g. find psi');
        const hits = walk(shell.root, '', 20000).filter(([p]) => words.every((w) => p.toLowerCase().includes(w.toLowerCase())));
        if (!hits.length) return 'nothing like that';
        return [...hits.slice(0, 80).map(([p, n]) => `${p.padEnd(44)} ${show(n)}`), ...(hits.length > 80 ? [`... and ${hits.length - 80} more, be more specific`] : [])];
      },
    },
    {
      name: 'where',
      aliases: ['pos'],
      group: 'Looking',
      usage: 'where [thing]',
      help: 'where you, a vehicle, a girl or an item is (no thing: you)',
      examples: ['where', 'where red', 'where amy'],
      complete: (ctx, tokens) => (tokens.length === 0 ? thingOptions() : []),
      run: ([thing = 'me']) => {
        const t = needThing(thing);
        const at = host.locate(t);
        return at ? `${t}: ${fmtPos(at)}` : `${t}: cannot tell`;
      },
    },
    {
      name: 'dump',
      group: 'Looking',
      usage: 'dump [path]',
      help: 'copy every value in a folder as JSON (no path: all the tuning)',
      examples: ['dump', 'dump vehicle.farm300'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial, { foldersOnly: true }) : []),
      run: ([path], shell) => {
        const { node, path: where } = pathOf(shell, path ?? 'tune');
        const out: Record<string, unknown> = {};
        for (const [p, n] of walk(node, where, 20000)) out[p] = n.get();
        host.dump(JSON.stringify(out, null, 2));
        return `copied ${Object.keys(out).length} values under ${where}`;
      },
    },

    // Changing --------------------------------------------------------------------------------------------------------------
    {
      name: 'set',
      group: 'Changing',
      usage: 'set <path> <value>',
      help: 'change a value (the path on its own with a value does the same). Numbers, on/off, or one of the listed choices',
      examples: ['set vehicle.farm300.temperature 0.4', 'set weather.kind rain', 'vehicle.farm300.parkbrake on'],
      complete: (ctx, tokens, partial) => {
        if (tokens.length === 0) return pathCandidates(ctx.root, partial);
        const r = resolve(ctx.root, tokens[0]);
        if (r.error !== undefined || r.node.group) return [];
        return r.node.type === 'bool' ? ['on', 'off'] : r.node.type === 'choice' ? (r.node.choices ?? []).map(String) : [];
      },
      run: ([path, ...rest], shell) => {
        if (!path || !rest.length) throw new Error('set <path> <value>, e.g. set vehicle.farm300.fuel 5');
        return shell.write(pathOf(shell, path), rest.join(' '));
      },
    },
    {
      name: 'toggle',
      group: 'Changing',
      usage: 'toggle <path>',
      help: 'flip an on/off value',
      examples: ['toggle vehicle.farm300.parkbrake', 'toggle player.flying'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial) : []),
      run: ([path], shell) => {
        const r = pathOf(shell, path ?? '');
        if (r.node.group || r.node.type !== 'bool') throw new Error(`${r.path} is not an on/off value`);
        return shell.write(r, r.node.get() ? 'off' : 'on');
      },
    },
    {
      name: 'add',
      aliases: ['inc'],
      group: 'Changing',
      usage: 'add <path> <amount>',
      help: 'raise (or, with a minus, lower) a number by an amount',
      examples: ['add vehicle.farm300.fuel -2', 'add girl.amy.favour 5'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial) : []),
      run: ([path, amount], shell) => {
        const r = pathOf(shell, path ?? '');
        if (r.node.group || r.node.type !== 'number') throw new Error(`${r.path} is not a number`);
        return shell.write(r, String(Number(r.node.get()) + num(amount, 'the amount')));
      },
    },
    {
      name: 'range',
      group: 'Changing',
      usage: 'range <path>',
      help: 'what a value will take (the panel\'s slider range, the choices)',
      examples: ['range vehicle.farm300.temperature'],
      complete: (ctx, tokens, partial) => (tokens.length === 0 ? pathCandidates(ctx.root, partial) : []),
      run: ([path], shell) => {
        const r = pathOf(shell, path ?? '');
        if (r.node.group) return `${r.path} is a folder`;
        return `${r.path}: ${r.node.type}${r.node.unit ? ` in ${r.node.unit}` : ''}. ${describe(r.node) || 'any value'}`;
      },
    },

    // Moving ----------------------------------------------------------------------------------------------------------------
    {
      name: 'tp',
      aliases: ['teleport', 'put'],
      group: 'Moving',
      usage: 'tp <thing> <x> <z> [heading]  |  tp <thing> to <place or thing>  |  tp <thing> here',
      help: 'put you, a vehicle, a girl or an item anywhere. Heading is degrees, 0 facing +z (south), 90 facing +x',
      examples: ['tp me 100 20', 'tp farm300 barn', 'tp amy to jess', 'tp hartley here', 'tp me to ramp', 'tp petrol-can 10 10 90'],
      complete: (ctx, tokens) => {
        if (tokens.length === 0) return thingOptions();
        if (tokens.length === 1) return ['to', 'here', ...placeOptions()];
        if (tokens.length === 2 && tokens[1] === 'to') return list(placeOptions(), thingOptions());
        return [];
      },
      run: ([thing, a, b, c]) => {
        if (!thing || a === undefined) throw new Error('tp <thing> <x> <z>, or tp <thing> to <place>. Places: ' + placeOptions().join(', '));
        const t = needThing(thing);
        let spot;
        if (a === 'here') {
          const me = host.locate('me');
          if (!me) throw new Error('cannot tell where you are');
          const h = (me.heading * Math.PI) / 180;
          spot = { x: me.x + Math.sin(h) * 4, z: me.z + Math.cos(h) * 4, heading: me.heading + (t === 'me' ? 0 : 180) };
        } else if (a === 'to' || Number.isNaN(Number(a))) spot = target(t, a === 'to' ? b : a);
        else spot = { x: num(a, 'x'), z: num(b, 'z'), heading: c === undefined ? undefined : num(c, 'heading') };
        return host.put(t, spot);
      },
    },
    {
      name: 'nudge',
      aliases: ['move'],
      group: 'Moving',
      usage: 'nudge <thing> <dx> <dz> [dheading]',
      help: 'move something a few metres from where it is (x is east, z is south)',
      examples: ['nudge farm300 0 -3', 'nudge me 5 0 90'],
      complete: (ctx, tokens) => (tokens.length === 0 ? thingOptions() : []),
      run: ([thing, dx, dz, dh]) => {
        const t = needThing(thing ?? '');
        const at = host.locate(t);
        if (!at) throw new Error(`cannot tell where ${t} is`);
        return host.put(t, { x: at.x + num(dx, 'dx'), z: at.z + num(dz, 'dz'), heading: dh === undefined ? at.heading : at.heading + num(dh, 'dheading') });
      },
    },
    {
      name: 'face',
      aliases: ['turn'],
      group: 'Moving',
      usage: 'face <thing> <heading>',
      help: 'turn something where it stands (degrees, 0 faces +z, 90 faces +x)',
      examples: ['face farm300 180', 'face me 0'],
      complete: (ctx, tokens) => (tokens.length === 0 ? thingOptions() : []),
      run: ([thing, h]) => {
        const t = needThing(thing ?? '');
        const at = host.locate(t);
        if (!at) throw new Error(`cannot tell where ${t} is`);
        return host.put(t, { x: at.x, z: at.z, heading: num(h, 'heading') });
      },
    },
    {
      name: 'places',
      group: 'Moving',
      usage: 'places',
      help: 'the named spots tp understands',
      run: () => Object.entries(host.places()).map(([name, p]) => `${name.padEnd(14)} x ${round(p.x)}, z ${round(p.z)}`),
    },
    {
      name: 'reset',
      group: 'Moving',
      usage: 'reset <thing | vehicles | girls | all>',
      help: 'back to where it started: a vehicle to its spot (on its wheels), a girl stops where she is (off whatever she is on, out of what she is doing) and stands about for a minute, you to the start',
      examples: ['reset farm300', 'reset vehicles', 'reset all'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['vehicles', 'girls', 'all', ...thingOptions()] : []),
      run: ([what]) => {
        if (!what) throw new Error('reset what? e.g. reset farm300, reset vehicles, reset all');
        const w = what.toLowerCase();
        if (w === 'vehicles') return vehicleIds().map((id) => host.resetThing(id));
        if (w === 'girls') return host.girls().map((id) => host.resetThing(id));
        if (w === 'all') return [...vehicleIds(), ...host.girls(), 'me'].map((id) => host.resetThing(id));
        return host.resetThing(needThing(what));
      },
    },

    // Vehicles --------------------------------------------------------------------------------------------------------------
    ...host.vehicleVerbs.map((verb): Command => ({
      name: verb.name,
      group: 'Vehicles',
      usage: `${verb.name} <vehicle | all>`,
      help: verb.help,
      examples: [`${verb.name} red`, `${verb.name} all`],
      complete: (ctx, tokens) => (tokens.length === 0 ? [...vehicleIds(), 'all'] : []),
      run: ([id]) => {
        if (!id) throw new Error(`${verb.name} which vehicle? ${vehicleIds().join(', ')} or all`);
        if (id.toLowerCase() === 'all') return vehicleIds().map((v) => host.vehicleVerb(v, verb.name)).filter(Boolean);
        return host.vehicleVerb(needVehicle(id), verb.name);
      },
    })),
    {
      name: 'vehicles',
      group: 'Vehicles',
      usage: 'vehicles',
      help: 'every vehicle in this game: where it is and how it is running',
      run: () =>
        host.vehicles().map((v) => {
          const at = host.locate(v.id);
          return `${v.id.padEnd(10)} ${v.name.padEnd(18)} ${v.summary ?? ''} ${at ? `(x ${round(at.x)}, z ${round(at.z)})` : ''}`;
        }),
    },

    {
      name: 'spawn',
      group: 'Vehicles',
      usage: 'spawn <model> [normal|new|project-running|project-broken]',
      help: 'put one of a model for sale on the yard now, on the free ground nearest you, in that condition (normal on its own), as bought for nothing so the save keeps it (#2006); not in a seeded game',
      examples: ['spawn bruin', 'spawn hartley new', 'spawn farm300 project-broken'],
      complete: (ctx, tokens) => (tokens.length === 0 ? host.spawnModels().models : tokens.length === 1 ? host.spawnModels().conditions : []),
      run: ([model, condition]) => {
        if (!model) throw new Error(`spawn which? ${host.spawnModels().models.join(', ')}`);
        return host.spawnVehicle(model.toLowerCase(), condition?.toLowerCase());
      },
    },
    {
      name: 'remove',
      group: 'Vehicles',
      usage: 'remove <vehicle>',
      help: 'take a vehicle off the farm now, as the mover takes a sold one but with no trailer and no money, and out of the save (#2006); not your car, a girl\'s car, a barn find, or one you or a girl are on or towing, and not in a seeded game',
      examples: ['remove bruin-2'],
      complete: (ctx, tokens) => (tokens.length === 0 ? vehicleIds() : []),
      run: ([id]) => {
        if (!id) throw new Error(`remove which? ${vehicleIds().join(', ')}`);
        return host.removeVehicle(needVehicle(id));
      },
    },
    {
      name: 'bonnet',
      group: 'Vehicles',
      usage: 'bonnet <open|close> <vehicle>',
      help: 'lift a Tor\'s, a Crag\'s, a car\'s or the Yak\'s bonnet straight up onto its stay, or drop it shut, as [E] at the front does (#920): with it shut the dipstick, the coolant, the battery and the toolbox can\'t get at the engine (on the Yak only the coolant: its engine is under the bed, #924)',
      examples: ['bonnet open tor', 'bonnet close crag', 'bonnet open finch', 'bonnet open yak'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['open', 'close'] : tokens.length === 1 ? vehicleIds() : []),
      run: ([how, id]) => {
        const h = String(how ?? '').toLowerCase();
        if (!['open', 'close'].includes(h)) throw new Error('bonnet open or close? e.g. bonnet open tor');
        if (!id) throw new Error(`bonnet ${h} on which vehicle? ${vehicleIds().join(', ')}`);
        return host.bonnet(needVehicle(id), h === 'open');
      },
    },

    {
      name: 'seat',
      group: 'Vehicles',
      usage: 'seat <off|on> <vehicle>',
      help: 'take a quad\'s seat straight off and set it on the ground beside it, or clip it back on, as [E] at the back does (#922): with it on the battery, its terminals and the air filter can\'t be got at, and with it off nobody can ride it',
      examples: ['seat off farm300', 'seat on farm300', 'seat off bruin'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['off', 'on'] : tokens.length === 1 ? vehicleIds() : []),
      run: ([how, id]) => {
        const h = String(how ?? '').toLowerCase();
        if (!['off', 'on'].includes(h)) throw new Error('seat off or on? e.g. seat off farm300');
        if (!id) throw new Error(`seat ${h} on which vehicle? ${vehicleIds().join(', ')}`);
        return host.seat(needVehicle(id), h === 'off');
      },
    },

    // Girls -----------------------------------------------------------------------------------------------------------------
    {
      name: 'girl',
      aliases: ['g'],
      group: 'Girls',
      usage: 'girl <amy | jess> <action> [vehicle]',
      help: 'make her do something now, as the debug panel buttons do. girl amy on its own lists her actions',
      examples: ['girl jess doughnuts', 'girl amy drive farm300', 'girl jess ride hartley', 'girl amy invite-barn'],
      complete: (ctx, tokens) => {
        if (tokens.length === 0) return host.girls();
        const id = host.girls().find((g) => g.toLowerCase() === tokens[0].toLowerCase());
        if (!id) return [];
        if (tokens.length === 1) return host.girlVerbs(id).map((a) => a.verb);
        const a = host.girlVerbs(id).find((x) => x.verb === tokens[1].toLowerCase());
        return tokens.length === 2 && a?.vehicle ? vehicleIds() : [];
      },
      run: ([who, verb, vehicle]) => {
        const id = needGirl(who ?? '');
        const verbs = host.girlVerbs(id);
        if (!verb) return verbs.map((a) => `${a.verb.padEnd(14)} ${a.label.replace('%', cap(id))}${a.vehicle ? '  [needs a vehicle]' : ''}`);
        const a = verbs.find((x) => x.verb === verb.toLowerCase());
        if (!a) throw new Error(`${id} cannot "${verb}". She can: ${verbs.map((x) => x.verb).join(', ')}`);
        if (a.vehicle && !vehicle) throw new Error(`${a.verb} needs a vehicle: girl ${id} ${a.verb} ${vehicleIds().join('|')}`);
        host.girlVerb(id, a.verb, a.vehicle ? needVehicle(vehicle) : undefined);
        return a.label.replace('%', cap(id));
      },
    },
    {
      name: 'girls',
      group: 'Girls',
      usage: 'girls',
      help: 'both girls: what they are doing and where',
      run: () =>
        host.girls().map((id) => {
          const at = host.locate(id);
          return `${id.padEnd(6)} ${(host.girlState?.(id) ?? '').padEnd(34)} ${at ? `(x ${round(at.x)}, z ${round(at.z)})` : ''}`;
        }),
    },

    {
      name: 'figure',
      group: 'Girls',
      hidden: true, // Jamie asked for it to be left out of the help list and the FAQ (#2302); docs/console-and-panel.md has it
      usage: `figure [${FIGURE_NAMES.join(' | ')}]`,
      help: 'the girls\' figures: natural is the usual, large is as they were before #2302. The farm\'s save keeps it. On its own it says which is on',
      examples: ['figure', 'figure medium'],
      complete: (ctx, tokens) => (tokens.length === 0 ? [...FIGURE_NAMES] : []),
      run: ([word]) => {
        if (!word) return `figure = ${host.figureNow()} (${FIGURE_NAMES.join(', ')})`;
        const name = word.toLowerCase();
        if (!isFigure(name)) throw new Error(`"${word}" is not one of ${FIGURE_NAMES.join(', ')}`);
        return host.setFigure(name);
      },
    },

    // World -----------------------------------------------------------------------------------------------------------------
    {
      name: 'job',
      aliases: ['jobs'],
      group: 'World',
      usage: 'job [name [action]]',
      help: 'the farm\'s jobs: list them with their stage, or do what the debug panel\'s Jobs buttons do. job hay lists the hay job\'s actions',
      examples: ['job', 'job hay', 'job hay cut', 'job muck done', 'job spray boom-out'],
      complete: (ctx, tokens) => {
        if (tokens.length === 0) return host.jobs().map((j) => j.id);
        const j = host.jobs().find((x) => x.id === tokens[0].toLowerCase());
        return j && tokens.length === 1 ? j.verbs.map((v) => v.verb) : [];
      },
      run: ([which, verb]) => {
        const jobs = host.jobs();
        if (!which) return jobs.map((j) => `${j.id.padEnd(8)} ${j.stage}   [${j.verbs.map((v) => v.verb).join(' ')}]`);
        const job = jobs.find((j) => j.id === which.toLowerCase());
        if (!job) throw new Error(`no job "${which}" on this farm. There is ${jobs.map((j) => j.id).join(', ')}`);
        if (!verb) return [`${job.name}: ${job.stage}`, ...job.verbs.map((v) => `  ${v.verb.padEnd(12)} ${v.label}`)];
        const v = job.verbs.find((x) => x.verb === verb.toLowerCase());
        if (!v) throw new Error(`${job.id} has no "${verb}". It has ${job.verbs.map((x) => x.verb).join(', ')}`);
        return host.jobVerb(job.id, v.verb) ?? `${job.id}: ${v.label}`;
      },
    },
    {
      name: 'key',
      aliases: ['keys'],
      group: 'Vehicles',
      usage: 'key [<vehicle> <board|in|you|jess|grass> | hang]',
      help: 'where every farm vehicle\'s key is (#210): key on its own lists them, key farm300 jess gives Jess that key, key farm300 grass leaves it in the grass ahead of you, key hang puts every key and spare back on the board',
      examples: ['key', 'key farm300 grass', 'key bruin jess', 'key hang'],
      complete: (ctx, tokens) => (tokens.length === 0 ? [...vehicleIds(), 'hang'] : tokens.length === 1 && tokens[0] !== 'hang' ? ['board', 'in', 'you', 'jess', 'grass'] : []),
      run: ([what, where]) => {
        if (!what) return host.keysNow();
        if (what.toLowerCase() === 'hang') return host.keysHang();
        const id = needVehicle(what);
        const at = String(where ?? '').toLowerCase();
        if (!['board', 'in', 'you', 'jess', 'grass'].includes(at)) throw new Error(`put the key where? key ${id} board|in|you|jess|grass`);
        return host.keyPut(id, at);
      },
    },
    {
      name: 'tool',
      aliases: ['tools'],
      group: 'World',
      usage: 'tool [<tool> <box|board|bench|here|hand> | home | open | shut]',
      help: 'where every tool in the kit is (#517): tool on its own lists them, tool spanner13 here leaves it lying 2 m ahead of you, tool pliers bench leaves it on the bench top, tool hammer hand puts it in your hands, tool home puts every tool back where it lives, tool open stands the toolbox open where it is (tool shut shuts it)',
      examples: ['tool', 'tool spanner13 here', 'tool hammer box', 'tool home', 'tool open'],
      complete: (ctx, tokens) => (tokens.length === 0 ? [...TOOL_IDS, 'home', 'open', 'shut'] : tokens.length === 1 && TOOL_IDS.includes(tokens[0]) ? ['box', 'board', 'bench', 'here', 'hand'] : []),
      run: ([what, where]) => {
        if (!what) return host.toolsNow();
        const w = what.toLowerCase();
        if (w === 'home') return host.toolPut('all');
        if (w === 'open' || w === 'shut') return host.toolboxOpen(w === 'open');
        const id = TOOL_IDS.find((t) => t.toLowerCase() === w);
        if (!id) throw new Error(`no tool called ${what}: ${TOOL_IDS.join(', ')}`);
        const at = String(where ?? '').toLowerCase();
        if (!['box', 'board', 'bench', 'here', 'hand'].includes(at)) throw new Error(`put the ${id} where? tool ${id} box|board|bench|here|hand`);
        return host.toolPut(id, at);
      },
    },
    {
      name: 'manual',
      group: 'World',
      usage: 'manual [<vehicle> [<job> | specs | contents]] [read]',
      help: 'turns the workshop manual on the bench (#221) to a job in a vehicle\'s chapter, by its model (manual farm300 plug, manual plover points for an old copy, manual tor contents), its specifications page, first in every chapter (manual farm300 specs, #2123), or the vehicle at the bench\'s with manual bench plug; read opens its close-up there',
      examples: ['manual farm300 plug', 'manual farm300 specs read', 'manual plover points read', 'manual bench carb', 'manual tor contents'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['bench', 'farm300', 'plover', 'tor'] : tokens.length === 1 ? ['specs', 'plug', 'carb', 'contents'] : ['read']),
      run: ([id, kind, read]) => host.manual(String(id ?? 'bench').toLowerCase(), kind ?? 'plug', read === 'read'),
    },
    {
      name: 'byhand',
      group: 'World',
      usage: 'byhand [<job> | yard [<vehicle> [plug|tyre|plugtyre|carb|chain|newbelt|cable|chargeon|chargeoff|bleed|filter|pumpout|water|yardservice|nipmounts|cleanterminals|tapstarter|stripdown|silenceroff|silenceron|podanalogue|poddigital|podoff|<a tuning job>]] | next | show [<tool>] | targets [<job>] | flash [off] | aim <part> | sound <name>]',
      help: 'a bench job by hand on the vehicle at the bench (#220): byhand plug starts one as its menu row does (every vehicle with a spark plug has one, byhand points the old bike\'s points while it is a barn find; a job with no spec for that vehicle says so), byhand yard the plug change as the toolbox does out in the yard, on the vehicle named or the nearest (#1458), and byhand yard farm300 plugtyre or tyre its puncture plugged from the kit or a spare tube put in (#1459), or carb its carb cleaned as the toolbox does (#1460); byhand tyre, newtyres, bead or valvecore a wheel job at the bench on the wheel it is for, byhand carb, degum or tap the carb cleaned, stripped and dipped at the parts washer, or the fuel tap flushed, and byhand fuel a barn find\'s varnished fuel drained (#1460), byhand oil, sump or coolant a two-stroke\'s oil, the engine oil or the coolant topped up (#1461), byhand filter, boot or snorkel the air filter washed and oiled, the intake boot renewed or a snorkel fitted on a Tor or a Crag (#1462), byhand packing, exhaust or exhaustjoint a two-stroke\'s silencer repacked, the holed silencer patched as from the pit, or the exhaust joint sealed (#1463), byhand topend, bore or valves a two-stroke\'s top end rebuilt, the Hornet\'s big-bore kit fitted or a four-stroke\'s valve clearances set (#1464), byhand mounts, gasket, pull or swap the engine mounts renewed, the sump gasket renewed from the pit, the engine taken out or a spare fitted (#1465), byhand chain, chainwash, belt, newbelt, cable or clutch the chain adjusted and oiled or washed at the parts washer, the drive belt checked or changed, the throttle cable freed and oiled or a new clutch plate fitted, and byhand yard hornet chain (or newbelt, cable) the toolbox\'s bodge of it by hand, left rough (#1466), byhand brake, brakewash, caliper or bearing a barn find\'s seized brake freed, the caked brakes washed at the parts washer, the dragging caliper freed or a worn wheel bearing replaced from the pit, on the wheel each is for (#1467), byhand electrics, chargeon, chargeoff or spotlamps new bulbs, blades and horn on a Tor or a Crag, the battery out or the one you carry in (the seat off or the bonnet up its first step) or a pair of spotlamps fitted, and byhand yard farm300 chargeon the toolbox\'s battery out by hand where it stands (#1468), byhand crash, plastictie, tarp, snowblade, snowbladeoff or kick the crash damage mended on the bent wheel, the cracked plastic cable-tied, a barn find\'s tarp taken off, the RB300\'s snow blade fitted or taken off, or the old bike\'s seized kickstart freed (#1469), byhand idleup, idledown, leaner, richer, jetbigger, jetsmaller, stopout, stopin, revsup, revsdown, clutchstiffer, clutchsofter, pulleystiffer, pulleysofter, tyresup, tyresdown or stock the toolbox\'s adjustments by hand, a turn step held to move the setting a click at a time, and byhand yard farm300 idleup the same from the toolbox where it stands (#1470), byhand bleed, pumpout or water a diesel bled at its lift pump, the wrong fuel pumped out at the tank cap and the bowl drained, or the water let out of the sediment bowl under the fuel tap, and byhand yard crag bleed (or farm300 filter, pumpout, water) the same from the toolbox where it stands, the air filter knocked out with no parts washer and left rough (#1613), byhand yard farm300 yardservice (or nipmounts, cleanterminals, tapstarter, adder stripdown) the toolbox\'s service, the engine mounts nipped up, the battery terminals cleaned, the starter tapped or a nipped-up two-stroke stripped down by hand where it stands (#1614), byhand silenceroff, silenceron, podanalogue, poddigital or podoff the silencer taken off or put back with the 10 mm on its bolts, or the analogue or digital pod fitted to its mount or taken off with the flat screwdriver on its clamp, and byhand yard farm300 silenceroff (or podanalogue, podoff) the same from the toolbox where it stands (#1615), byhand next does the step now, done right, and byhand show puts the step\'s tool on its part to look at (byhand show spanner13 a wrong one); byhand targets says for each part of the job on (byhand targets plug starts that one first) whether a look from a place you could stand reaches it and, where not, what the look lands on instead, byhand flash draws each part\'s unseen target in turn for a second, red where a look can\'t reach it (byhand flash off stops it), and byhand aim plugCap turns your view to a part by its name and says what the look focuses; with no job on, all three are on the parts the open toolbox offers (#2117); byhand sound screw (or any of the workshop\'s sounds of a job by hand by name, and the holds on E elsewhere: byhand sound pourWater, feed or muck, #2230) plays it at the step\'s part or at you, a hold\'s as a fixing done up through its window and a pour\'s to its line (#2191)',
      examples: ['byhand plug', 'byhand points', 'byhand tyre', 'byhand bead', 'byhand carb', 'byhand degum', 'byhand tap', 'byhand fuel', 'byhand oil', 'byhand sump', 'byhand coolant', 'byhand filter', 'byhand boot', 'byhand snorkel', 'byhand packing', 'byhand exhaust', 'byhand exhaustjoint', 'byhand topend', 'byhand bore', 'byhand valves', 'byhand mounts', 'byhand gasket', 'byhand pull', 'byhand swap', 'byhand chain', 'byhand chainwash', 'byhand belt', 'byhand newbelt', 'byhand cable', 'byhand clutch', 'byhand brake', 'byhand brakewash', 'byhand caliper', 'byhand bearing', 'byhand electrics', 'byhand chargeon', 'byhand chargeoff', 'byhand spotlamps', 'byhand crash', 'byhand plastictie', 'byhand tarp', 'byhand snowblade', 'byhand snowbladeoff', 'byhand kick', 'byhand idleup', 'byhand jetbigger', 'byhand stopout', 'byhand revsup', 'byhand clutchstiffer', 'byhand pulleystiffer', 'byhand tyresup', 'byhand stock', 'byhand bleed', 'byhand pumpout', 'byhand water', 'byhand yard crag bleed', 'byhand yard farm300 filter', 'byhand yard farm300 pumpout', 'byhand yard farm300 water', 'byhand yard farm300 yardservice', 'byhand yard hartley cleanterminals', 'byhand yard adder stripdown', 'byhand silenceroff', 'byhand podanalogue', 'byhand yard farm300 silenceroff', 'byhand yard hartley podanalogue', 'byhand yard farm300 podoff', 'byhand yard farm300 idleup', 'byhand yard farm300 chargeon', 'byhand yard hornet chain', 'byhand yard', 'byhand yard finch', 'byhand yard farm300 plugtyre', 'byhand next', 'byhand show', 'byhand show spanner13', 'byhand targets', 'byhand targets plug', 'byhand flash', 'byhand flash off', 'byhand aim plugCap', 'byhand sound screw', 'byhand sound pourOil', 'byhand sound pourWater'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['plug', 'points', 'tyre', 'newtyres', 'bead', 'valvecore', 'carb', 'degum', 'tap', 'fuel', 'oil', 'sump', 'coolant', 'filter', 'boot', 'snorkel', 'packing', 'exhaust', 'exhaustjoint', 'topend', 'bore', 'valves', 'mounts', 'gasket', 'pull', 'swap', 'chain', 'chainwash', 'belt', 'newbelt', 'cable', 'clutch', 'brake', 'brakewash', 'caliper', 'bearing', 'electrics', 'chargeon', 'chargeoff', 'spotlamps', 'crash', 'plastictie', 'tarp', 'snowblade', 'snowbladeoff', 'kick', 'idleup', 'idledown', 'leaner', 'richer', 'jetbigger', 'jetsmaller', 'stopout', 'stopin', 'revsup', 'revsdown', 'clutchstiffer', 'clutchsofter', 'pulleystiffer', 'pulleysofter', 'tyresup', 'tyresdown', 'stock', 'bleed', 'pumpout', 'water', 'silenceroff', 'silenceron', 'podanalogue', 'poddigital', 'podoff', 'yard', 'next', 'show', 'targets', 'flash', 'aim', 'sound'] : tokens[0] === 'sound' && tokens.length === 1 ? [...HAND_SOUNDS] : tokens[0] === 'flash' && tokens.length === 1 ? ['off'] : tokens[0] === 'yard' && tokens.length === 1 ? vehicleIds() : tokens[0] === 'yard' && tokens.length === 2 ? ['plug', 'tyre', 'plugtyre', 'carb', 'chain', 'newbelt', 'cable', 'chargeon', 'chargeoff', 'bleed', 'filter', 'pumpout', 'water', 'yardservice', 'nipmounts', 'cleanterminals', 'tapstarter', 'stripdown', 'silenceroff', 'silenceron', 'podanalogue', 'poddigital', 'podoff', 'idleup', 'idledown', 'leaner', 'richer', 'jetbigger', 'jetsmaller', 'stopout', 'stopin', 'revsup', 'revsdown', 'clutchstiffer', 'clutchsofter', 'pulleystiffer', 'pulleysofter', 'tyresup', 'tyresdown', 'stock'] : []),
      run: ([kind, tool, job]) => host.byHand(String(kind ?? 'plug').toLowerCase(), tool, job?.toLowerCase()),
    },
    {
      name: 'part',
      group: 'World',
      usage: 'part <plug|filter|piston|chain> [<reading>] | part down',
      help: 'hold up a part as the bench\'s look step hands it you (#223), to see how each reading looks and the girls lean in: part plug rich, part filter caked, part piston seized, part chain drooping (its worst if no reading is given); part down puts it away',
      examples: ['part plug rich', 'part filter caked', 'part piston light', 'part chain drooping', 'part down'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['plug', 'filter', 'piston', 'chain', 'down'] : tokens.length === 1 ? READINGS[tokens[0].toLowerCase()] ?? [] : []),
      run: ([what, kind]) => {
        if (!what) throw new Error('hold up which part? part plug|filter|piston|chain [reading], or part down');
        return host.partHold(what.toLowerCase(), kind?.toLowerCase());
      },
    },
    {
      name: 'dip',
      group: 'World',
      usage: 'dip <vehicle> <oil|look|tank> | dip down',
      help: 'check the oil and the fuel by eye as [Y] and [U] do (#224), held up until put back: dip farm300 oil pulls its dipstick and holds it up read, dip farm300 look takes the tank\'s cap off to look in, dip farm300 tank holds up the stick out of it, dip down puts it back',
      examples: ['dip farm300 oil', 'dip farm300 look', 'dip farm300 tank', 'dip down'],
      complete: (ctx, tokens) => (tokens.length === 0 ? [...vehicleIds(), 'down'] : tokens.length === 1 && tokens[0] !== 'down' ? ['oil', 'look', 'tank'] : []),
      run: ([id, what]) => {
        if (!id) throw new Error('dip which vehicle? dip <vehicle> oil|look|tank, or dip down');
        if (id.toLowerCase() === 'down') return host.dip(null, 'down');
        const v = needVehicle(id);
        const w = String(what ?? '').toLowerCase();
        if (!['oil', 'look', 'tank'].includes(w)) throw new Error(`dip it how? dip ${v} oil|look|tank`);
        return host.dip(v, w);
      },
    },
    {
      name: 'mover',
      aliases: ['delivery'],
      group: 'World',
      usage: 'mover [bring|collect]',
      help: 'the vehicle mover who brings what you buy (#1347) and takes away what you sell (#1348): what is on its way and when, mover bring to set her off up the lane with it now, or mover collect to have her come now for what you sold today',
      examples: ['mover', 'mover bring', 'mover collect'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['bring', 'collect'] : []),
      run: ([verb]) => {
        if (!verb) return host.moverNow();
        const v = verb.toLowerCase();
        if (v === 'collect') return host.moverCollect();
        if (v !== 'bring') throw new Error(`the mover has no "${verb}". There are bring and collect`);
        return host.moverBring();
      },
    },
    {
      name: 'weather',
      group: 'World',
      usage: 'weather [kind]',
      help: 'say what the weather is, or change it. weather.rain, weather.temperature and weather.wet set the details',
      examples: ['weather', 'weather rain', 'set weather.temperature -4'],
      complete: (ctx, tokens) => (tokens.length === 0 ? host.weatherKinds() : []),
      run: ([kind]) => {
        if (!kind) return host.weatherNow();
        const k = host.weatherKinds().find((w) => w.toLowerCase() === kind.toLowerCase());
        if (!k) throw new Error(`no weather "${kind}". There is ${host.weatherKinds().join(', ')}`);
        return host.setWeather(k);
      },
    },
    {
      name: 'plough',
      group: 'World',
      usage: 'plough [yard|fill|<metres>]',
      help: 'say how much of the yard the RB300\'s snow blade has cleared, or clear it: yard clears the whole yard, fill fills in everything it has cleared (and its ridges), a number clears a strip that long behind the RB300\'s blade as if it had pushed it there',
      examples: ['plough', 'plough yard', 'plough fill', 'plough 15'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['yard', 'fill'] : []),
      run: ([what]) => {
        if (!what) return host.ploughNow();
        if (what === 'yard') {
          host.ploughYard();
          return host.ploughNow();
        }
        if (what === 'fill') {
          host.ploughFill();
          return host.ploughNow();
        }
        const m = Number(what);
        if (!(m > 0 && m <= 200)) throw new Error(`plough takes yard, fill or a length in metres up to 200, not "${what}"`);
        return host.ploughBehind(m);
      },
    },
    {
      name: 'birds',
      group: 'World',
      usage: 'birds [chorus|rooks|swallows|bats|owls|fox]',
      help: 'say which of the farm\'s birds are due now and how many are singing, or start one whatever the hour: chorus sings round you for a minute and a half, rooks sends a flock over, swallows and bats fly round the barn for a minute and a half (heard within 40 m of it), owls call from the trees round you for as long, fox has a vixen scream from a hedge 30 to 70 m off (and the girls jump)',
      examples: ['birds', 'birds chorus', 'birds rooks', 'birds swallows', 'birds bats', 'birds owls', 'birds fox'],
      complete: (ctx, tokens) => (tokens.length === 0 ? BIRDS : []),
      run: ([kind]) => {
        if (!kind) return host.birdsNow();
        const k = kind.toLowerCase();
        if (!BIRDS.includes(k)) throw new Error(`no birds "${kind}". There is ${BIRDS.join(', ')}`);
        host.startBirds(k);
        return BIRDS_STARTED[k];
      },
    },
    {
      name: 'distant',
      group: 'World',
      usage: 'distant [tractor|plane]',
      help: 'say what is heard from beyond the farm, or start one whatever the hour or the weather: tractor sends someone\'s tractor out to work a field 300 to 800 m beyond the farm\'s edge for a few minutes, plane sends an aeroplane over (after the one going over, if there is one)',
      examples: ['distant', 'distant tractor', 'distant plane'],
      complete: (ctx, tokens) => (tokens.length === 0 ? DISTANT : []),
      run: ([kind]) => {
        if (!kind) return host.distantNow();
        const k = kind.toLowerCase();
        if (!DISTANT.includes(k)) throw new Error(`nothing distant called "${kind}". There is ${DISTANT.join(', ')}`);
        host.startDistant(k);
        return DISTANT_STARTED[k];
      },
    },
    {
      name: 'dairy',
      group: 'World',
      usage: 'dairy [sound|all]',
      help: `say where the neighbour's milking is and which of her yard's sounds are going, or start one (or all) for a minute whatever the hour: ${DAIRY_SOUND_NAMES.join(', ')}`,
      examples: ['dairy', 'dairy all', 'dairy pulse'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['all', ...DAIRY_SOUND_NAMES] : []),
      run: ([name]) => {
        if (!name) return host.dairyNow();
        const n = name === 'all' ? 'all' : DAIRY_SOUND_NAMES.find((k) => k.toLowerCase() === name.toLowerCase());
        if (!n) throw new Error(`no dairy sound "${name}". There is all, ${DAIRY_SOUND_NAMES.join(', ')}`);
        if (!host.startDairy(n)) throw new Error('this farm\'s neighbour has no dairy to hear that from');
        return n === 'all' ? 'every sound of her yard is going for a minute' : `${DAIRY[n].label} for a minute`;
      },
    },
    {
      name: 'layout',
      group: 'World',
      usage: 'layout',
      help: 'which farm this is (the one on docs/farm-plan.md), and the names its fields have been dealt',
      examples: ['layout'],
      run: () => host.layoutNow(),
    },
    {
      name: 'scene',
      group: 'World',
      usage: 'scene [name]',
      help: 'set a feature up at once to look at it: weather, time, where you and the girls are. scene on its own lists them',
      examples: ['scene', 'scene frost'],
      complete: (ctx, tokens) => (tokens.length === 0 ? host.scenes().map((x) => x.id) : []),
      run: ([name], shell) => {
        const scenes = host.scenes();
        if (!name) return scenes.map((x) => `${x.id.padEnd(10)} ${x.label}`);
        const scene = scenes.find((x) => x.id.toLowerCase() === name.toLowerCase()); // some ids have capitals (bearingHum), so neither side decides the case
        if (!scene) throw new Error(`no scene "${name}". There is ${scenes.map((x) => x.id).join(', ')}`);
        return [scene.label, ...host.runScene(scene.id, shell)];
      },
    },
    {
      name: 'save',
      group: 'World',
      usage: 'save [now | show | copy | day | home | wipe | load <json>]',
      help: 'the farm that remembers: which day and when it saved; save it now, show or copy the save, end the day (the fade to the next day, whatever the time), send the girls home as the calendar does (the card comes up when they have gone), wipe it, or load one (it plays from the next reload)',
      examples: ['save', 'save now', 'save copy', 'save load {"version":1,"day":3,...}'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['now', 'show', 'copy', 'day', 'home', 'wipe', 'load'] : []),
      run: ([what], shell) => {
        if (!what) return host.farmText();
        if (what === 'now') return host.farmSave() ? `saved: ${host.farmText()}` : `not saved: ${host.farmText()}`;
        if (what === 'show') return host.farmJson();
        if (what === 'copy') {
          host.dump(host.farmJson());
          return 'copied the save';
        }
        if (what === 'day') return host.farmEndDay();
        if (what === 'home') return host.farmSendHome();
        if (what === 'wipe') {
          host.farmWipe();
          return 'wiped: the next load deals a new farm';
        }
        if (what === 'load') {
          const json = shell.line.replace(/^\S+\s+\S+\s*/, '');
          if (!json) throw new Error('paste the save after "save load"');
          return host.farmLoad(json);
        }
        throw new Error(`no "save ${what}". Try save, save now, save show, save copy, save wipe or save load <json>`);
      },
    },
    {
      name: 'learn',
      group: 'World',
      usage: 'learn [id | all | none]',
      help: 'the notebook\'s "Things I\'ve learnt": list them with a tick for each you have, write one down by id, write them all down, or rub them all out',
      examples: ['learn', 'learn chokeFlood', 'learn all', 'learn none'],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['all', 'none', ...host.notebookLearnt().map((d) => d.id)] : []),
      run: ([what]) => {
        if (what === 'all') return host.learnAll(), 'wrote them all down';
        if (what === 'none') return host.forgetAll(), 'rubbed them all out';
        if (what) {
          if (!host.notebookLearnt().some((d) => d.id === what)) throw new Error(`no "${what}". Try learn to see the list`);
          return host.learnThing(what) ? `wrote down ${what}` : `${what} was already written down`;
        }
        return host.notebookLearnt().map((d) => `${d.learnt ? '[x]' : '[ ]'} ${d.id}: ${d.text}`);
      },
    },
    ...[
      ['fly', 'player.flying', 'free-fly: no gravity, no walls. [W][A][S][D], [Space] up, [C] down, Shift fast'],
      ['autonomy', 'girls.autonomy', 'the girls start nothing on their own (no pranks, rides, romance, banter...). They still follow and answer you'],
      ['speech', 'girls.speech', 'the girls say nothing out loud'],
      ['sound', 'audio.sound', 'all game sound'],
    ].map(([name, path, help]): Command => ({
      name,
      group: 'World',
      usage: `${name} [on | off]`,
      help,
      examples: [`${name}`, `${name} off`],
      complete: (ctx, tokens) => (tokens.length === 0 ? ['on', 'off'] : []),
      run: ([state], shell) => {
        const r = pathOf(shell, path);
        if (r.node.group) throw new Error(`${r.path} is a folder, not a value`);
        if (state === undefined) return shell.write(r, r.node.get() ? 'off' : 'on');
        const p = parseValue(r.node, state);
        if (p.error) throw new Error(p.error);
        return shell.write(r, state);
      },
    })),

    {
      name: 'perf',
      group: 'World',
      usage: 'perf',
      help: 'how hard the game is working: frames a second, the game\'s own time on each, the slowest 1% and what made the long ones long, and what the GPU is asked to draw. tune.graphics sets the cap, the render scale and the draw distances',
      examples: ['perf', 'tune.graphics.maxFps 0'],
      run: () => {
        const p = host.perf();
        const k = (n: number): string => (n >= 1e6 ? `${round(n / 1e6, 2)}M` : n >= 1e3 ? `${round(n / 1e3)}k` : String(Math.round(n)));
        return [
          `${Math.round(p.fps)} fps (cap ${p.maxFps > 0 ? p.maxFps : 'none'}), ${round(p.ms, 2)} ms a frame on average, ${round(p.worstMs, 1)} ms at worst`,
          `${k(p.calls)} draw calls and ${k(p.triangles)} triangles a frame, shadows included`,
          `${p.width} x ${p.height} pixels (render scale ${p.pixelRatio})`,
          ...(p.p99Ms === undefined ? [] : [`slowest 1% of frames ${round(p.p99Ms, 1)} ms; ${p.longFrames} over 33 ms in the last 10 s (${p.longTotal} since the game started)`]),
          ...(p.longFrameCauses?.length ? [`last long frames: ${p.longFrameCauses.join('; ')}`] : []),
          ...(p.ground ? [`ground: ${p.ground.built} of ${p.ground.tiles} tiles drawn (${Object.entries(p.ground.bySteps).map(([step, n]) => `${n} every ${step} m`).join(', ')}), ${p.ground.waiting} waiting; the slowest took ${round(p.ground.worstBuildMs, 1)} ms to build`] : []),
          ...(p.shaderPrep || p.firstViewGround ? [`behind the start card: ${p.shaderPrep ? `${p.shaderPrep.programs} shaders in ${round(p.shaderPrep.ms / 1000, 1)} s${p.shaderPrep.split ? ` (${shaderSplitText(p.shaderPrep.split)})` : ''}` : 'shaders not yet'}; ${p.firstViewGround ? `the first view's ground, ${p.firstViewGround.built} tiles built and ${p.firstViewGround.painted} painted in ${Math.round(p.firstViewGround.ms)} ms` : 'its ground not yet'}`] : []), // #372, #1817
          ...(p.groundPainting ? [`ground painting: ${p.groundPainting.painted} tiles painted at full size, ${p.groundPainting.waiting} waiting; the slowest frame took ${round(p.groundPainting.worstFrameMs, 1)} ms (${round(p.groundPainting.worstFinishMs, 1)} ms of it handing a tile over)`] : []),
          ...(p.standing ? [`vehicles standing still: ${p.standing.still} of ${p.standing.vehicles}, ${p.standing.walked} of their ${p.standing.parts} parts walked`] : []),
          ...(p.sceneryStanding ? [`scenery standing still: ${p.sceneryStanding.still} of ${p.sceneryStanding.vehicles} pieces, ${p.sceneryStanding.walked} of their ${p.sceneryStanding.parts} parts walked`] : []),
          ...(p.heapMb ? [`memory ${Math.round(p.heapMb)} MB, allocating ${round(p.allocMbPerSecond, 1)} MB a second`] : []),
          ...(p.stages?.length ? [`where the time goes: ${p.stages.map((x) => `${x.name} ${round(x.ms, 2)}`).join(', ')} (ms)`] : []),
        ];
      },
    },

    {
      name: 'playlog',
      group: 'World',
      usage: 'playlog [copy|clear]',
      help: 'the play log: a note for each minute played (the place, on foot or which vehicle, the median and slowest 1% of frames, the long ones and their causes), the last ten shown. "playlog copy" copies the whole record for node tools/playLog.mjs; "playlog clear" forgets it',
      examples: ['playlog', 'playlog copy', 'playlog clear'],
      run: ([what]) => {
        if (what === 'clear') {
          host.clearPlayLog();
          return 'the play log is forgotten';
        }
        const notes = host.playLog();
        if (what === 'copy') {
          host.dump(host.playLogText());
          return `copied ${notes.length} minute${notes.length === 1 ? '' : 's'} of play`;
        }
        if (what !== undefined) throw new Error(`"${what}" isn't copy or clear`);
        if (!notes.length) return 'no minutes of play kept yet: a note is made after each whole minute played with the panel, the console and the pause card away';
        return [`${notes.length} minute${notes.length === 1 ? '' : 's'} kept; the last ${Math.min(10, notes.length)}, newest last:`, ...notes.slice(-10).map(noteLine)];
      },
    },

    {
      name: 'seed',
      group: 'World',
      usage: 'seed [link]',
      help: 'the day\'s seed, the farm\'s seed and the day number, to say which game something happened in; "seed link" copies an address that starts the same game again',
      examples: ['seed', 'seed link'],
      run: (args) => {
        const { line, link } = host.seeds();
        if (args[0] === undefined) return line;
        if (args[0] !== 'link') throw new Error(`"${args[0]}" isn't link`);
        host.dump(link);
        return `copied ${link}`;
      },
    },

    {
      name: 'errors',
      group: 'World',
      usage: 'errors [clear]',
      help: 'features whose update threw and was caught, so the rest of the frame ran: each with how many times and the last message. "errors clear" forgets them',
      examples: ['errors', 'errors clear'],
      run: (args) => {
        if (args[0] === 'clear') {
          host.clearErrors();
          return 'forgotten';
        }
        const list = host.errors();
        if (!list.length) return 'no feature has thrown';
        return list.map((e) => `${e.count}x ${e.name}: ${e.message}`);
      },
    },

    // Console ---------------------------------------------------------------------------------------------------------------
    {
      name: 'clear',
      aliases: ['cls'],
      group: 'Console',
      usage: 'clear',
      help: 'empty the screen',
      run: (args, shell) => {
        shell.cleared = true;
      },
    },
    {
      name: 'history',
      group: 'Console',
      usage: 'history',
      help: 'what you have typed (the up arrow brings these back)',
      run: (args, shell) => shell.history.slice(-30).map((h, i) => `${i + 1}  ${h}`),
    },
    {
      name: 'echo',
      group: 'Console',
      usage: 'echo <text>',
      help: 'say something back (for checking quoting)',
      run: (words) => words.join(' '),
    },
  ];

  function topics(): string[] {
    return [
      'THE TREE',
      '  Everything is a value at a dotted path. list shows what is inside, find searches, get reads, set (or just the path and a value) writes.',
      '  vehicle.<id>.*          running state, faults, quirks, tyres, position, and .tune.* for its own engine and controls',
      '  girl.<amy|jess>.*       position, favour, romance, skills, what she is doing, her tuning',
      '  girls.*, player.*       autonomy and speech; where you are, flying',
      '  weather.*, audio.*      the day and the sound',
      '  tune.<group>.<key>      every number in the debug panel\'s Tune tab (names lower case, spaces as dashes)',
      'POSITIONS',
      '  x is east, z is south, up is y. Heading is degrees: 0 faces +z, 90 faces +x, 180 faces -z. The same for you, vehicles and girls.',
      '  Things you can move: me, each vehicle id, amy, jess and the items (petrol-can, premix-can, diesel-can, toolbox, oil-bottle, feed-bucket, leads).',
      '  Or set the values: vehicle.farm300.x, vehicle.farm300.z, girl.amy.heading, player.y...',
      'TAB',
      '  Completes commands, paths, vehicles, girls, places and values. Press again to go through the choices, Shift+[Tab] goes back.',
      'GIRLS',
      '  A girl has to be stood about to be moved or sent anywhere. girl amy lists what she can be made to do.',
    ];
  }
}
