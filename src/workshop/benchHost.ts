// The barn's workbench and the kit on and around it (#1890, from Game.load): the toolbox and the workshop, the bench with Amy's logbook, the
// parts rack, a girl working at the bench and the girls' phones, the jump leads, the tools and the power, the farm map, and E at each. Four
// calls, each where its block was in the load, as what comes between them (the feature list, the tow kit, the drawbars and the racks) must
// still run between them. What each builds goes on the game, where the frame, the chooser, the panel and the save read it. Tested on a
// stand-in game in tests/jobsLoadParts.test.js.

import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import type { Object3D } from 'three';
import { Toolbox } from '../items/toolbox.ts';
import { JumpLeads } from '../items/jumpLeads.ts';
import { ToolsHost, type ToolsGame } from '../items/toolsHost.ts';
import { PowerHost, type PowerGame } from '../items/powerHost.ts';
import type { ItemWorld } from '../items/itemShapes.ts';
import { GirlBench, GIRL_BENCH_PARAM_RANGES, ASK_PROMPT } from '../npc/girlBench.ts';
import { PhoneCalls, PHONE_PARAM_RANGES } from '../npc/phoneCalls.ts';
import { MapView } from '../hud/mapView.ts';
import { farmMapFeatures, DEFAULT_MAP_PARAMS, MAP_PARAM_RANGES } from '../hud/farmMap.ts';
import type { MapFields, MapLayout, MapTrack } from '../hud/farmMap.ts';
import { Workshop, type WorkshopGame } from './workshop.ts';
import { Bench, type BenchGame as BenchAtGame } from './bench.ts';
import { Notebook, type NotebookGame } from './notebook.ts';
import { SparesShelf, type SparesGame } from './sparesShelf.ts';
import { ScrapBin, type ScrapBinGame } from './scrapBin.ts';
import { SHUT_WORDS } from './toolBoard.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';

interface Spot { x: number; z: number; yaw: number; lift?: number }

/** Something on the bench or about the yard you look at and press E on. */
interface Proxied { proxy: object }
interface Held extends Proxied { held: boolean; pickUp(camera: object): void }
/** The toolbox: `carried` is set while a girl carries it off (a prank, or tidying up). */
interface ToolboxLike extends Held { carried?: boolean; model: { position: { y: number } } }

/** A quad's tyres and physics, which the workshop's psi tuning is handed to. */
type TunedUnit = QuadUnit; // the real one the game hands in (#1891)

interface GirlAtBench {
  p: { helpRange: number };
  asking: { type: 'spanner' | 'torch', girl: string } | null;
  spares?: unknown;
  help(): void;
}

/** The game, as the bench and its kit read it. The fields they make are optional, as they are not there until they have made them. */
interface BenchGame {
  scene: Object3D;
  world: ItemWorld & { layout: MapLayout & { toolbox: Spot, benchLeads: Spot, bench: { height: number } }, fields: MapFields, track: MapTrack };
  seed: number;
  units: TunedUnit[];
  interaction: { add(o: object): void };
  camera: object;
  handsFull: boolean;
  companions: { character: { id: string }, name: string }[];
  achievements: { note(id: string): void };
  logStack?: { count: number } | null;
  hose?: Held;
  rackLoads?: { onRack(item: object): boolean };
  nearBench(range: number): boolean;
  toolbox?: ToolboxLike;
  toolBoard?: { shutForJob(): boolean } | null; // the box shut on the bench through a job, its tools on the board (#2188)
  workshop?: { params: object };
  bench?: Proxied & { params: object, prompt(): unknown, open(): void };
  notebook?: Proxied & { prompt(): unknown, open(): void };
  sparesShelf?: { spares: unknown };
  spares?: unknown;
  girlBench?: GirlAtBench;
  phoneCalls?: object;
  leads?: Held & { model: { position: { y: number } } };
  tools?: { benchItem(): { name: string } | null, putOnBench(item: object): void };
  power?: { setUpBatteries(): void, setUpGenerator(): void, heldBattery(): unknown };
  mapParams?: object;
  farmMap?: object;
}
const ASKS = ['scene', 'world', 'seed', 'units', 'interaction', 'camera', 'handsFull', 'companions', 'achievements', 'nearBench'];
const isBenchGame = (g: object): g is BenchGame => ASKS.every((n) => n in g);
function assertBenchGame(game: object): asserts game is BenchGame {
  if (!isBenchGame(game)) throw new Error('the bench needs the scene, the world, the quads and the interaction');
}
/**
 * The game as everything set up here reads it: the bench's own reads above, and each host's interface (the toolbox's workshop, the bench, the
 * logbook, the parts rack, the tools and the power). game.ts hands over the whole game; the stand-in in tests/jobsLoadParts.test.js stubs the
 * hosts, so it has only what the bench itself reads, which is all `assertBenchGame` checks.
 */
export type BenchKitGame = BenchGame & WorkshopGame & BenchAtGame & NotebookGame & SparesGame & ToolsGame & PowerGame & ScrapBinGame;
/** What a later call reads that an earlier one made: there, or the load is out of order. */
const made = <T>(x: T | undefined, what: string): T => {
  if (x === undefined) throw new Error(`the bench's kit needs ${what} made first`);
  return x;
};

/** A toolbox up on the barn workbench, for tinkering with the quads (workshop.js), with the workshop's psi tuning handed to every quad's tyres. */
export function setUpToolbox(game: BenchKitGame): void {
  assertBenchGame(game);
  const g = game;
  const L = g.world.layout;
  const toolbox = new Toolbox({ scene: g.scene, world: g.world, position: L.toolbox, yaw: L.toolbox.yaw });
  g.toolbox = toolbox;
  toolbox.model.position.y += L.toolbox.lift ?? 0; // up on the barn workbench
  const workshop = new Workshop(g);
  g.workshop = workshop;
  for (const unit of g.units) {
    unit.quad.tyres.tune = workshop.params; // the psi effects stay tunable under Toolbox in the Tune tab
    unit.quad.physics.tyres = unit.quad.tyres;
    unit.quad.physics.applyParams();
  }
}

/** The bench and Amy's logbook on it, the parts rack, a girl working on a quad at the bench and the girls' phones ringing (npc/girlBench.ts, npc/phoneCalls.ts). */
export function setUpBench(game: BenchKitGame): void {
  assertBenchGame(game);
  const g = game;
  const bench = new Bench(g);
  g.bench = bench;
  g.notebook = new Notebook(g); // Amy's logbook, on the bench
  const shelf = new SparesShelf(g); // the parts rack on the barn wall: plugs, tubes, belts, jets and pistons, which run out (workshop/spares.ts)
  g.sparesShelf = shelf;
  g.spares = shelf.spares;
  if (g.world.props?.barn) { // the scrap bin at the bench's end where the world built the barn, and the old parts on the bench and in it (#2190)
    const unseen = shelf.proxy.material;
    if (Array.isArray(unseen)) throw new TypeError('the parts rack\'s target has one unseen look');
    bench.scrap = new ScrapBin(g, bench, unseen);
  }
  const girlBench = new GirlBench(undefined, bench.params, stream(g.seed, 'girlBench')); // a girl working on a quad at the bench
  g.girlBench = girlBench;
  registerTuning(TUNE.items, 'Girl at the bench', girlBench.p, GIRL_BENCH_PARAM_RANGES);
  girlBench.spares = shelf.spares; // the shelf's own, as on the game
  const phones: { p: object } = new PhoneCalls(undefined, stream(g.seed, 'phoneCalls')); // a girl's phone ringing
  g.phoneCalls = phones;
  registerTuning(TUNE.items, 'Phone calls', phones.p, PHONE_PARAM_RANGES);
}

/** The jump leads on the bench, the tools and the power, the farm map on M, and E to pick up the hose, the leads and the toolbox. */
export function setUpBenchKit(game: BenchKitGame): void {
  assertBenchGame(game);
  const g = game;
  const L = g.world.layout;
  const hose = made(g.hose, 'the hose');
  const toolbox = made(g.toolbox, 'the toolbox');
  g.interaction.add({
    target: hose.proxy,
    isAvailable: () => !g.handsFull,
    prompt: () => 'Pick up the hose',
    feedback: 'pickUp',
    interact: () => hose.pickUp(g.camera),
  });
  // Jump leads, for a flat battery: a running quad charges it.
  const leads = new JumpLeads({ scene: g.scene, world: g.world, position: L.benchLeads, yaw: L.benchLeads.yaw });
  g.leads = leads;
  leads.model.position.y += L.bench.height; // they start on the workbench
  g.tools = new ToolsHost(g); // putting the bottles and tools down, the dipstick, the bench's places (items/toolsHost.ts)
  const power = new PowerHost(g); // the batteries, the charger, the booster pack and the generator
  g.power = power;
  power.setUpBatteries();
  power.setUpGenerator();
  // The farm map on M (hud/farmMap.ts, mapView.ts).
  const mapParams = { ...DEFAULT_MAP_PARAMS };
  g.mapParams = mapParams;
  registerTuning(TUNE.world, 'Map', mapParams, MAP_PARAM_RANGES);
  g.farmMap = new MapView(document.getElementById('hud'), farmMapFeatures(L, g.world.fields, g.world.track), mapParams, { woodpile: () => g.logStack?.count });
  g.interaction.add({
    target: leads.proxy,
    priority: 1, // they lie on the bench, whose box would otherwise be hit first
    isAvailable: () => !g.handsFull && !leads.held,
    prompt: () => 'Pick up the jump leads',
    feedback: 'pickUp',
    interact: () => leads.pickUp(g.camera),
  });
  g.interaction.add({
    target: toolbox.proxy,
    priority: 1, // it sits on the bench, whose box would otherwise be hit first
    isAvailable: () => !g.handsFull && !toolbox.carried && !made(g.rackLoads, 'the racks').onRack(toolbox),
    // Shut on the bench through a job begun there, its tools hung on the board over it (#2188): it stays put till the job is done.
    prompt: () => (g.toolBoard?.shutForJob() ? { info: SHUT_WORDS } : 'Pick up the toolbox'),
    feedback: () => (g.toolBoard?.shutForJob() ? 'own' : 'pickUp'), // nothing happens, so nothing to hear
    interact: () => {
      if (!g.toolBoard?.shutForJob()) toolbox.pickUp(g.camera);
    },
  });
}

/** E at the workbench (jobs on a quad parked in the painted bay, workshop/bench.ts), at her asking for a hand there, and at the logbook. */
export function addBenchPrompts(game: BenchKitGame): void {
  assertBenchGame(game);
  const g = game;
  const bench = made(g.bench, 'the bench');
  const tools = made(g.tools, 'the tools');
  const power = made(g.power, 'the power');
  const girlBench = made(g.girlBench, 'the girl at the bench');
  const notebook = made(g.notebook, 'the logbook');
  g.interaction.add({
    target: bench.proxy,
    isAvailable: () => !g.handsFull || !!tools.benchItem() || !!power.heldBattery(), // a battery in your hands is fitted from the bench's job list
    prompt: () => {
      const item = tools.benchItem();
      return item ? `Put the ${item.name} back on the bench` : bench.prompt();
    },
    feedback: () => (tools.benchItem() ? 'putDown' : 'paper'),
    interact: () => {
      const item = tools.benchItem();
      if (item) return tools.putOnBench(item);
      g.achievements.note('bench');
      bench.open();
    },
  });
  // Her asking for a hand at the bench (npc/girlBench.ts): the spanner, or the torch.
  g.interaction.add({
    target: bench.proxy,
    priority: 2,
    isAvailable: () => !!girlBench.asking && g.nearBench(girlBench.p.helpRange),
    prompt: () => {
      const ask = girlBench.asking;
      return ask ? ASK_PROMPT[ask.type].replace('{name}', g.companions.find((c) => c.character.id === ask.girl)?.name ?? 'her') : '';
    },
    feedback: 'own',
    interact: () => girlBench.help(),
  });
  g.interaction.add({
    target: notebook.proxy,
    priority: 1, // it lies on the bench, whose box would otherwise be hit first
    isAvailable: () => !g.handsFull,
    prompt: () => notebook.prompt(),
    feedback: 'paper',
    interact: () => notebook.open(),
  });
}
