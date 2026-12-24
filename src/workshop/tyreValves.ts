import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { BenchJob, type BenchParams, type JobShelf } from './benchJobs.ts';
import { wheelWords, type HandPart } from './handJob.ts';
import { needs } from '../core/needs.ts';
import { pressureSaid } from './specSheet.ts';
import type { HandJobHost, HandUnit } from './handJobHost.ts';
import type { ToolKit } from '../items/toolKit.ts';
import type { ItemInteraction, ItemPrompt } from '../items/itemShapes.ts';

/**
 * A tyre valve worked with no toolbox and no job on (#2121): with the foot pump in your hands, any tyre of a vehicle standing still pumps up
 * at its valve, slowly; with empty hands it lets down under your thumb. The valves of the vehicle you stand by are things to look at,
 * the same spots the open toolbox's valves are (handJobHost.ts proxySpot), and a held E there, past a short wind-up so a tap does nothing,
 * starts a job by hand on that one valve: the compressor's own turn step and turner (workshop.ts turnerFor), so the gauge is read under the
 * crosshair, the setting kept and counted as the compressor's is, and too much air forced in its words. A punctured tyre pumps up too, and
 * says it won't hold until it is mended and how (#1862).
 */
export const DEFAULT_TYRE_VALVE_PARAMS = {
  near: 2, // m from the middle of a vehicle, less about half a quad's length, for its valves to be offered: you have to be stood by it
  reach: 2.2, // m from your eye to a valve, as a job's part (yardPick.ts PART_REACH), so a valve is offered only at the wheel
  coneDegrees: 6, // degrees off a valve's middle a look can be and still take it over the vehicle, as the toolbox's (#2118)
  windUp: 0.25, // seconds E is held on a valve before anything happens, so a tap or a press in passing lets nothing out
  every: 0.1, // seconds between looks at which vehicle you are by
};
export const TYRE_VALVE_PARAM_RANGES: Record<keyof typeof DEFAULT_TYRE_VALVE_PARAMS, [number, number, number]> = {
  near: [0.5, 5, 0.1], reach: [1, 4, 0.1], coneDegrees: [0, 20, 0.5], windUp: [0, 2, 0.05], every: [0.02, 1, 0.02],
};

/** What your hands have for a valve: the foot pump, nothing (a thumb), or something else, which offers nothing. */
export type ValveHands = 'pump' | 'thumb' | null;

/** One valve on the vehicle by you: its wheel ('fl'), its index in the vehicle's wheels, its part and its node. */
interface Valve {
  wheel: string;
  i: number;
  part: HandPart;
  node: THREE.Object3D;
}

/** The game, as the tyre valves read it. */
interface ValveGame {
  bench?: { hand: HandJobHost | null, isOpen: boolean, params: BenchParams } | null;
  toolBoard?: { kit?: ToolKit } | null;
  player: { isRiding: boolean, position: THREE.Vector3 };
  units?: HandUnit[];
  interaction: ItemInteraction;
  handsFull: boolean;
  spares?: JobShelf | null;
  yardPick: { unit: unknown, proxyGeometry: THREE.BufferGeometry, proxyMaterial: THREE.Material };
}

const NEEDS = ['bench', 'handsFull', 'interaction', 'player', 'spares', 'toolBoard', 'units', 'yardPick'];
/** What is on the game when the features are set up: the bench and its spares shelf are built after them (game.ts, benchHost.ts), so are read as they may be missing. */
const AT_SETUP = NEEDS.filter((n) => n !== 'bench' && n !== 'spares');
const isValveGame = (g: object): g is ValveGame => AT_SETUP.every((n) => n in g);

/** The four a vehicle can have, front left first. */
const MOST = 4;

export class TyreValves {
  declare game: ValveGame;
  declare params: typeof DEFAULT_TYRE_VALVE_PARAMS;
  declare unit: HandUnit | null;
  declare valves: Valve[];
  declare proxies: THREE.Mesh[];
  declare sig: string;
  declare look: number;
  declare wound: number;
  declare on: number;

  constructor(game: ValveGame) {
    this.game = game;
    this.params = { ...DEFAULT_TYRE_VALVE_PARAMS };
    this.unit = null; // the vehicle you stand by whose valves are offered
    this.valves = [];
    // Four targets made here, before play, in the open toolbox's own shape and unseen look: moving them to a vehicle builds nothing (#1787).
    const box = game.yardPick;
    this.proxies = Array.from({ length: MOST }, (_, i) => this.makeProxy(new THREE.Mesh(box.proxyGeometry, box.proxyMaterial), i));
    this.sig = '';
    this.look = 0;
    this.wound = 0; // seconds E has been held on valve `on` before its job starts
    this.on = -1;
  }

  get host(): HandJobHost | null {
    return this.game.bench?.hand ?? null;
  }

  /** What your hands have for a valve now. */
  hands(): ValveHands {
    const held = this.game.toolBoard?.kit?.held() ?? null;
    if (held === 'footPump') return 'pump';
    return this.game.handsFull || held ? null : 'thumb';
  }

  /**
   * The vehicle whose valves are offered: the nearest standing still with nobody on it, by you on foot, with the foot pump or empty hands,
   * no job by hand on and the bench's menu shut. With empty hands, not one the toolbox stands open by: its own valves have the tyres there.
   */
  vehicleBy(): HandUnit | null {
    const g = this.game;
    const hands = this.hands();
    if (!hands || g.player.isRiding || this.host?.active || g.bench?.isOpen) return null;
    const at = g.player.position;
    let best: HandUnit | null = null;
    let bestD = this.params.near;
    for (const unit of g.units ?? []) {
      const q = unit.quad;
      if (!q?.model || q.speed > 0.5 || q.driver || q.rider || !q.tyres?.realWheels?.length) continue;
      if (unit.barnFind && !unit.barnFind.tarpOff) continue; // a barn find's wheels are under its tarp until it comes off
      const d = Math.hypot(q.position.x - at.x, q.position.z - at.z) - 1; // from its middle, less about half a quad's length
      if (d < bestD) {
        best = unit;
        bestD = d;
      }
    }
    return best && hands === 'thumb' && g.yardPick.unit === best ? null : best;
  }

  /** The valves of `unit`'s real wheels, where the open toolbox puts its own (yardPick.ts partFor). */
  valvesOf(unit: HandUnit): Valve[] {
    const host = this.host;
    const spec = host?.tuneSpec(unit, 'tyresDown', { byHand: true });
    if (!host || !spec) return [];
    const wheels = unit.quad.layout?.wheels ?? [];
    const out: Valve[] = [];
    for (const [key, part] of Object.entries(spec.parts)) {
      const wheel = key.replace(/^valve_/, '');
      const i = wheels.findIndex((w) => w.name === `wheel_${wheel}`);
      const node = i >= 0 ? host.partNode(unit, part) : null;
      if (node && out.length < MOST) out.push({ wheel, i, part, node });
    }
    return out;
  }

  update(dt: number): void {
    this.look -= dt;
    if (this.look > 0) return;
    this.look = this.params.every;
    const unit = this.vehicleBy();
    const sig = unit ? String(unit.id) : '';
    if (sig === this.sig) return;
    this.sig = sig;
    this.unit = unit;
    this.valves = unit ? this.valvesOf(unit) : [];
    this.place();
  }

  /** Puts a target on each valve, carried on its wheel so it goes where the vehicle goes; the rest come off. */
  place(): void {
    const host = this.host;
    const model = this.unit?.quad.model ?? null;
    this.valves.forEach((v, i) => {
      const proxy = this.proxies[i];
      v.node.add(proxy);
      proxy.position.copy(needs(host, 'the job by hand').proxySpot(v.node, v.part, model));
    });
    for (const p of this.proxies.slice(this.valves.length)) p.removeFromParent();
  }

  makeProxy(proxy: THREE.Mesh, i: number): THREE.Mesh {
    this.game.interaction.add({
      target: proxy,
      priority: 2, // over the vehicle itself, which would otherwise be hit first
      isAvailable: () => !!this.unit && i < this.valves.length && !!this.hands() && !this.host?.active,
      range: () => this.params.reach,
      cone: () => this.params.coneDegrees, // a look near the valve is enough (#2118)
      prompt: () => this.prompt(this.valves[i]),
      feedback: 'hold', // only a held E works it, and each click has its sound (a stroke of the pump, a hiss)
      interact: () => this.press(i),
      hold: (dt) => this.hold(i, dt),
      holdSound: 'own', // a job by hand: the foot pump's strokes or a thumb's hiss
    });
    return proxy;
  }

  /** The tyre's gauge at valve `v`, as the toolbox's valves read it: its pressure, less what a puncture has let out. */
  psi(unit: HandUnit, v: Valve): number {
    const f = unit.quad.faults;
    return unit.quad.tyres.reading(f.tyre, f.started.puncture ? f.levels.puncture : 0)[v.i];
  }

  /** Whether the puncture is in valve `v`'s tyre. */
  punctured(unit: HandUnit, v: Valve): boolean {
    const f = unit.quad.faults;
    return !!f.started.puncture && f.tyre === v.i;
  }

  /**
   * What looking at a valve says: pump it up with the foot pump, or let it down with empty hands, with the gauge. A punctured tyre pumps
   * up but says it won't hold, and how to mend it: the toolbox's job at the tyre, or put the box down by it first (#1862).
   */
  prompt(v: Valve | undefined): ItemPrompt {
    const unit = needs(this.unit, 'the vehicle by you');
    const valve = needs(v, 'the valve looked at'); // (only one of the valves is ever available to look at)
    const words = wheelWords(unit.quad.layout?.wheels ?? [], valve.i);
    const psi = pressureSaid(this.psi(unit, valve), unit.quad.tyres.band(valve.i)); // against that wheel's own on the manual's page (#2123, #2183)
    if (this.hands() !== 'pump') return { action: `Let the ${words} tyre down (${psi})`, hold: true, keys: [] };
    const pump = `Pump the ${words} tyre up (${psi})`;
    if (!this.punctured(unit, valve)) return { action: pump, hold: true, keys: [['G', 'Put the foot pump down']] };
    const mend = this.game.yardPick.unit === unit ? 'Start "Pump and patch the tyres" on the tyre' : 'Put the toolbox down by it first';
    return { action: `${pump}: it won't hold until the puncture is mended. ${mend}`, hold: true, keys: [['G', 'Put the foot pump down']] };
  }

  /** E pressed on valve `i`: the wind-up starts again. */
  press(i: number): void {
    this.on = i;
    this.wound = 0;
  }

  /** E held on valve `i`: past the wind-up, its job by hand starts and the hold goes on to it. True while air is going in or out. */
  hold(i: number, dt: number): boolean {
    if (this.on !== i) this.press(i); // looked onto it with E already down
    this.wound += dt;
    if (this.wound < this.params.windUp) return false;
    return this.start(this.valves[i]) ? needs(this.host, 'the job by hand').holdOn(dt) : false;
  }

  /** Starts the one valve's job by hand: up on the foot pump, down by a thumb, with the toolbox's own turner. False if it can't. */
  start(v: Valve | undefined): boolean {
    const g = this.game;
    const host = this.host;
    const unit = this.unit;
    const hands = this.hands();
    if (!v || !host || !unit || !hands || !g.bench) return false;
    const kind = hands === 'pump' ? 'tyresUp' : 'tyresDown';
    const spec = host.tuneSpec(unit, kind, { wheel: v.wheel, byHand: true });
    if (!spec) return false;
    const job = new BenchJob(kind, g.bench.params, g.spares ?? null);
    job.letGoEnds = true; // the pump or a thumb at a valve outside any job stops as you let go, as it always has (#2186 leaves it)
    host.start(unit, job, spec, { yard: true });
    host.use(`valve_${v.wheel}`); // E on the valve: the turn step's hold begins
    this.on = -1;
    this.look = 0; // look again at once when the job is done
    this.sig = '';
    return true;
  }
}

// On the feature list (src/features.ts, #1885): the tyre valves of the vehicle you stand by, with the foot pump or empty hands.
export const tyreValvesFeature = defineFeature({
  name: 'updateTyreValves',
  stage: 'world, weather and effects: boards',
  tier: 'tenth',
  why: 'notices',
  needs: NEEDS,
  field: 'tyreValves',
  setup: (game) => {
    if (!isValveGame(game)) throw new TypeError(`The tyre valves need ${NEEDS.join(', ')}`);
    return new TyreValves(game);
  },
  tuning: (host) => [tuningGroup(TUNE.items, 'Tyre valves', host.params, TYRE_VALVE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
