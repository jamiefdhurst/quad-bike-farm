import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { JOBS } from './benchJobs.ts';
import { isSpot, jobSpec, yardFilter, type HandPart } from './handJob.ts';
import { isTuneKind, settingJob } from './tuneSteps.ts';
import { YARD_JOBS, firstNode, groupByPart, type YardJob } from './yardJobs.ts';
import { needs } from '../core/needs.ts';
import { nodeMiddle } from './partReach.ts';
import { BODY, YardGlow, glowMeshes, meshUnder } from './yardGlow.ts';
import type { MaterialPool } from '../core/materialPool.ts';
import type { HandJobHost } from './handJobHost.ts';
import type { Workshop, WorkshopUnit } from './workshop.ts';
import type { ItemInteraction, ItemPrompt } from '../items/itemShapes.ts';
import type { ToolKit } from '../items/toolKit.ts';

/** A vehicle, as the box's jobs find its parts: the toolbox's, and whether anyone is on it. */
type YardUnit = WorkshopUnit & { quad: { driver?: unknown, rider?: unknown } };

/** Where a yard job starts on a vehicle: its part's key, name and node, and the job by hand's part there (null for the quick way's). */
interface PartPlace {
  part: string;
  name: string;
  node: THREE.Object3D;
  at: HandPart | null;
  wheel?: string | null;
  quick?: boolean;
}

/** A part with the jobs it offers. */
interface PartGroup extends PartPlace {
  jobs: YardJob[];
}

/** The game, as the box's jobs on a vehicle's parts read it. */
interface YardGame {
  bench?: { hand: HandJobHost | null, isOpen: boolean } | null;
  toolbox?: { held: boolean, carried?: boolean, model: THREE.Object3D } | null;
  toolBoard?: { standingOpen?: boolean, kit?: Pick<ToolKit, 'held'> } | null;
  player: { isRiding: boolean, lookEnabled: boolean, moveEnabled: boolean };
  workshop: Pick<Workshop, 'putBy' | 'yardShown' | 'yardReading' | 'yardLabel' | 'yardHint' | 'yardRun' | 'yardWhyNot' | 'runningWhyNot'>;
  units?: YardUnit[];
  interaction: ItemInteraction;
  handsFull: boolean;
  openWheel(title: string, options: { label: string, hint: string, run: () => void }[]): void;
}

const NEEDS = ['bench', 'handsFull', 'interaction', 'openWheel', 'player', 'toolBoard', 'toolbox', 'units', 'workshop'];
/** What is on the game when the features are set up: the bench is built after them (game.ts), so it is read as it may be missing. */
const AT_SETUP = NEEDS.filter((n) => n !== 'bench');
const isYardGame = (g: object): g is YardGame => AT_SETUP.every((n) => n in g);

/**
 * The toolbox's jobs on the vehicle's own parts (#1616), in place of its panel. With the box standing open by a vehicle that is still (running
 * or not, #2122: running, a part with no job that can be done so says to switch it off first), and no job by hand on, each part a job
 * starts on (its first step's, as the job by hand has it) is something to look at: one job there, E starts it; several (the idle screw's in and out, the pod mount's), E opens a wheel of them, the part's reading as its title and each
 * row's trade-off as its hint. A job with no job by hand on that vehicle goes on the first of its `quickAt` nodes the model names, and runs the
 * old quick way (yardJobs.js). The toolbox (workshop.js) runs every one, as its panel did.
 */
export const DEFAULT_YARD_PICK_PARAMS = {
  reach: 2.5, // m from the open box to the vehicle for its parts to offer the box's jobs
  byReach: 5, // m from the middle of the vehicle the box was put down by, for that one to keep its parts' jobs (a long car or the tractor)
  every: 0.3, // seconds between looks at which vehicle is by the box and what its parts offer
  coneDegrees: 6, // degrees off a part's middle a look can be and still take it over the vehicle it is on (#2118)
  glow: 0.6, // how strongly each part the open box has a job on glows, as a share of a job by hand's step part's glow (#1870); 0 for none
};
export const YARD_PICK_PARAM_RANGES: Record<keyof typeof DEFAULT_YARD_PICK_PARAMS, [number, number, number]> = {
  reach: [1, 5, 0.1], byReach: [2, 8, 0.1], every: [0.05, 1, 0.05], coneDegrees: [0, 20, 0.5], glow: [0, 2, 0.05],
};

const PART_REACH = 2.2; // m from the part: you have to be stood at it
const PROXY_RADIUS = 0.06; // m: every part's target is a ball this big
const PROXY_AT = new THREE.Vector3(); // where a target is and how big, for the mesh a part with none of its own glows by (partMeshes)
const PROXY_SCALE = new THREE.Vector3();

/** The quick way's part names, for a node no job by hand names. */
const QUICK_NAMES: Record<string, string | undefined> = {
  cylinder: 'cylinder', engineMounts: 'engine', sump: 'engine', plugCap: 'plug cap', carb: 'carb', airBoxClips: 'air box', airBox: 'air box',
  airCleaner: 'air cleaner', throttleCable: 'throttle', thumbThrottle: 'throttle', handlebars: 'handlebars', clutchCover: 'clutch cover',
  beltCover: 'belt cover', silencer: 'silencer', exhaust: 'exhaust', battery: 'battery', seat: 'seat', bonnet: 'bonnet', podMount: 'pod mount',
  tankCap: 'tank cap', tankFiller: 'tank cap', fuelTap: 'fuel tap', sedimentBowl: 'sediment bowl', chainGuard: 'chainguard', headNuts: 'cylinder head',
  starterMotor: 'starter motor', wheel_fl: 'front left wheel',
};

export class YardPick {
  declare game: YardGame;
  declare params: typeof DEFAULT_YARD_PICK_PARAMS;
  declare unit: YardUnit | null;
  declare groups: PartGroup[];
  declare proxies: THREE.Mesh[];
  declare proxyGeometry: THREE.SphereGeometry;
  declare proxyMaterial: THREE.MeshBasicMaterial;
  declare sig: string;
  declare look: number;
  declare glow: YardGlow;
  declare glowOn: boolean;
  declare glowKey: string;
  declare glowSig: string;
  declare glowHeld: string;

  constructor(game: YardGame) {
    this.game = game;
    this.params = { ...DEFAULT_YARD_PICK_PARAMS };
    this.unit = null; // the vehicle by the open box
    this.groups = []; // [{ part, jobs, name, node, spot, wheel }] on its parts
    this.proxies = []; // one per group, in the same order
    // Every target is the same invisible ball, so they share one geometry and material, made here before play: a vehicle with many parts
    // in sight then adds only meshes, never a geometry or material mid-play (#1787's check found 21 of each made in three frames).
    this.proxyGeometry = new THREE.SphereGeometry(PROXY_RADIUS, 8, 6);
    this.proxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
    this.sig = '';
    this.look = 0;
    this.glow = new YardGlow(); // the parts on offer glowing (#1870), with copies from the job by hand's pool made at load
    this.glowOn = true; // the debug panel's tick and the console's farm.yardGlow
    this.glowKey = ''; // what glows now: the offers, and what is in your hands; '' for nothing
    this.glowSig = ''; // the offers and what was in your hands when it was last chosen, so nothing is built a frame it hasn't changed
    this.glowHeld = '';
  }

  get host(): HandJobHost | null {
    return this.game.bench?.hand ?? null;
  }

  /** Whether the box stands open, out of your hands, with you on foot, the bench shut and no job by hand on: the parts can offer its jobs. */
  boxStandsOpen(): boolean {
    const g = this.game;
    const box = g.toolbox;
    return !!box && !box.held && !box.carried && !!g.toolBoard?.standingOpen && !g.player.isRiding && !this.host?.active && !g.bench?.isOpen;
  }

  /**
   * The vehicle whose parts offer the box's jobs: still, within `reach` of the box standing open, with nobody on it, you on foot and no job
   * by hand on. Running or not (#2122): on a running one the jobs with the mark go on, and the other parts say to switch it off first.
   */
  vehicleByBox(): YardUnit | null {
    const g = this.game;
    const box = g.toolbox;
    if (!box || !this.boxStandsOpen()) return null;
    const at = box.model.position;
    // The vehicle it was put down by, while it is still there: a car's nose or a tractor's back is further from its middle than the reach.
    const putBy = g.workshop?.putBy;
    const by = putBy && g.units?.find((u) => u === putBy); // (the units are the game's: the one it was put by, read as one of them)
    if (by && by.quad.speed <= 0.5 && !by.quad.driver && !by.quad.rider && Math.hypot(by.quad.position.x - at.x, by.quad.position.z - at.z) < this.params.byReach) return by;
    let best: YardUnit | null = null;
    let bestD = this.params.reach;
    for (const unit of g.units ?? []) {
      const q = unit.quad;
      if (!q?.model || q.speed > 0.5 || q.driver || q.rider) continue;
      const d = Math.hypot(q.position.x - at.x, q.position.z - at.z) - 1; // from its middle, less about half a quad's length
      if (d < bestD) {
        best = unit;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Where yard job `job` starts on `unit`: [{ part, name, node, at }], the first of its job by hand's parts in step order that is on the
   * model and in sight (every valve, for the tyres). Where none is in sight yet (a quad's air box clips, made the first time the seat comes
   * off) or the vehicle has no job by hand for it, the first of its `quickAt` nodes in sight, `quick` set only when there is no job by hand
   * (it runs the old quick way). Empty when nothing is in sight: a car's engine with its bonnet shut, the Yak's with its bed down.
   */
  partFor(unit: YardUnit, job: YardJob): PartPlace[] {
    const host = this.host;
    let byHand = false;
    for (const kind of job.kinds) {
      const filter = kind === 'filter' ? jobSpec(unit.model, 'filter') : null;
      const spec = kind === 'filter' ? (filter && yardFilter(filter)) : isTuneKind(kind) ? host?.tuneSpec(unit, kind) : host?.specFor(unit, kind);
      if (!spec) continue;
      byHand = true;
      const keys = [...new Set((JOBS[kind]?.steps ?? []).map((s) => spec.steps[s.id]?.on).filter((on): on is string => !!on))];
      const found = keys.map((key): PartPlace | null => {
        const p = spec.parts[key];
        const node = p && !p.fixture && needs(host, 'the job by hand').partNode(unit, p);
        return node && this.inSight(unit, node) ? { part: key, name: p.name, node, at: p, wheel: job.row === 'tyres' ? key.replace(/^valve_/, '') : null } : null;
      }).filter((f): f is PartPlace => !!f);
      // Every valve takes the tyres' jobs, each with its own wheel's gauge; anything else starts at its first part in sight.
      if (found.length) return job.row === 'tyres' ? found : found.slice(0, 1);
    }
    // A job by hand whose parts are under a car's bonnet or the Yak's bed waits for it to go up, as at the bench; only a quad's seat, whose
    // parts are made the first time it comes off, puts its jobs on a part nearby meanwhile (its air box), which say to take the seat off.
    if (byHand && !unit.quad.liftSeat) return [];
    const model = unit.quad.model;
    const name = firstNode(job.quickAt, (n) => {
      const o = model.getObjectByName(n);
      return !!o && this.inSight(unit, o);
    });
    if (!name) return [];
    return [{ part: `quick:${name}`, name: QUICK_NAMES[name] ?? name, node: needs(model.getObjectByName(name), `the ${name}`), at: null, quick: !byHand }];
  }

  /**
   * Whether `node` is shown on the model, as a part under a seat that is on isn't. A part taken off (the silencer, kitYardSteps.ts
   * showSilencer) still has its place, where its job puts it back: on a bike or a car, with no seat to put the job by meanwhile, "Put the
   * silencer back on" had nowhere to start (#2125).
   */
  inSight(unit: YardUnit, node: THREE.Object3D): boolean {
    for (let o: THREE.Object3D | null = node; o && o !== unit.quad.model; o = o.parent) if (!o.visible && !o.userData.takenOff) return false;
    return true;
  }

  /** The offers on `unit`'s parts, grouped by part: [{ part, jobs, name, node, at, wheel }]. */
  offers(unit: YardUnit): PartGroup[] {
    const ws = this.game.workshop;
    const list: { part: string, job: YardJob }[] = [];
    const where: Record<string, PartPlace | undefined> = {};
    for (const job of YARD_JOBS) {
      if (!ws.yardShown(unit, job)) continue;
      // One job for each setting done by hand (#2186): its row's other way is in the job, so only the row that starts the way the bench
      // and the manual do is offered (the mixture's is leaner, its down row). A vehicle with no job by hand for the row (a car's clutch
      // bite) keeps both ways of the quick way.
      if (job.row && job.kinds.every((k) => settingJob(k) !== k) && job.kinds.some((k) => this.host?.tuneSpec(unit, k))) continue;
      for (const p of this.partFor(unit, job)) {
        list.push({ part: p.part, job });
        where[p.part] ??= p;
      }
    }
    // A job the quick way on a node a job by hand's part is on (the engine, at its mounts; a quad's air box clips) goes on that part: one
    // target there with a wheel of both, not two in one place, where the look took whichever came first (#1878).
    const byNode = new Map<THREE.Object3D, string>();
    for (const p of Object.values(where)) if (p && !p.part.startsWith('quick:') && !byNode.has(p.node)) byNode.set(p.node, p.part);
    const onPart = (part: string): string => (part.startsWith('quick:') ? byNode.get(needs(where[part], `the ${part}`).node) ?? part : part);
    return groupByPart(list.map((l) => ({ ...l, part: onPart(l.part) }))).map((g) => ({ ...g, ...needs(where[g.part], `the ${g.part}`) }));
  }

  /**
   * `groups` with any whose target would lie inside an earlier one's (a quad's head nuts by its plug cap) folded into it, one target with a
   * wheel of both, as above: a look at the second always went through the first's ball, which took it (#2125). Not a tyre's valves, each
   * with its gauge. Only when what is offered changes (update), as it reads where each target goes.
   */
  shareTargets(groups: PartGroup[], model: THREE.Object3D): PartGroup[] {
    const spots = groups.map((group) => group.node.localToWorld(this.spotOf(group, model)));
    return groups.filter((group, i) => {
      const k = group.wheel ? -1 : groups.findIndex((other, j) => j < i && !other.wheel && spots[j].distanceTo(spots[i]) < PROXY_RADIUS);
      if (k >= 0) groups[k].jobs.push(...group.jobs);
      return k < 0;
    });
  }

  /** Where `place`'s target goes on its node, in the node's own frame, on `model`. */
  spotOf(place: PartPlace, model: THREE.Object3D): THREE.Vector3 {
    return place.at ? needs(this.host, 'the job by hand').proxySpot(place.node, place.at, model) : this.quickSpot(place.node);
  }

  update(dt: number): void {
    this.look -= dt;
    if (this.look > 0) return;
    this.look = this.params.every;
    const unit = this.vehicleByBox();
    const groups = unit ? this.offers(unit) : [];
    const sig = unit ? `${unit.id}|${groups.map((g) => `${g.part}:${g.jobs.map((j) => j.id).join(',')}`).join(';')}` : '';
    this.unit = unit;
    if (sig === this.sig) return;
    this.sig = sig;
    this.place(unit ? this.shareTargets(groups, unit.quad.model) : groups);
  }

  /** Puts something to look at on each group's part, carried on its node so it goes where the vehicle goes. */
  place(groups: PartGroup[]): void {
    this.groups = groups;
    groups.forEach((g, i) => {
      const proxy = this.proxies[i] ?? this.makeProxy(i);
      g.node.add(proxy);
      proxy.position.copy(this.spotOf(g, needs(this.unit, 'the vehicle by the box').quad.model));
    });
    for (const p of this.proxies.slice(groups.length)) p.removeFromParent();
  }

  /**
   * The middle of a node no job by hand names, in its own frame: where a job by hand's target would be on it (#1878: the box round all it
   * carried put the rusty quad's plug cap's 18 cm from the cap, by the sediment bowl's, which a look at the cap then took).
   */
  quickSpot(node: THREE.Object3D): THREE.Vector3 {
    return nodeMiddle(node);
  }

  makeProxy(i: number): THREE.Mesh {
    const proxy = new THREE.Mesh(this.proxyGeometry, this.proxyMaterial);
    this.proxies[i] = proxy;
    this.game.interaction.add({
      target: proxy,
      priority: 2, // over the vehicle itself, which would otherwise be hit first
      isAvailable: () => this.offered(i),
      range: () => PART_REACH,
      cone: () => this.params.coneDegrees, // a look near the part is enough (#2118)
      prompt: () => this.prompt(this.groups[i]),
      feedback: 'own', // a job by hand's first step has its own sound and the part moving; a quick job says what it did; a wheel is its own
      interact: () => this.use(this.groups[i]),
    });
    return proxy;
  }

  /** Whether group `i`'s part offers its jobs now: with your hands free (or the foot pump in them at a punctured tyre) and no job by hand on. */
  offered(i: number): boolean {
    return !!this.unit && i < this.groups.length && (!this.game.handsFull || this.pumpLeadsIn(this.groups[i])) && !this.host?.active;
  }

  /**
   * Each frame (yardGlowFeature, yardGlow.ts): every part that offers a job glows, the meshes drawn as its own, and the glow goes the frame
   * the box is shut or picked up, you get on or the bench opens; a job by hand starting takes it off first (HandJobHost.start). It follows
   * what is offered: holding something, only a part you can still use glows (the punctured tyre, with the foot pump), and a part whose job
   * wants a tool not to hand glows too, as its prompt says where the tool is. With nothing offered and nothing glowing it does nothing.
   */
  glowFrame(dt: number): void {
    if (!this.groups.length && !this.glow.lit) return;
    const host = this.host;
    const on = this.glowOn && this.params.glow > 0 && !!host && !!this.unit && this.groups.length > 0 && this.boxStandsOpen();
    const held = this.game.handsFull ? (this.game.toolBoard?.kit?.held() ?? 'something') : '';
    const same = on ? this.glowKey !== '' && this.sig === this.glowSig && held === this.glowHeld : this.glowKey === '';
    if (!same) {
      this.glowSig = this.sig;
      this.glowHeld = held;
      this.glowKey = on ? `${this.sig}|${held}` : '';
      if (on && host) {
        const meshes = new Set<THREE.Mesh>();
        this.groups.forEach((_, i) => this.offered(i) && this.partMeshes(i, host.materials).forEach((m) => meshes.add(m)));
        this.glow.show(meshes, host.materials);
      } else this.glow.clear();
    }
    if (on) this.glow.tick(dt, this.params.glow);
  }

  /**
   * What group `i`'s part glows with: the meshes drawn under its node; for a spot on a node (a tyre's valve on its wheel, the idle screw on
   * the carb, handJob.ts isSpot) the one mesh of that node its target sits on, so a valve lights its rim and not the whole wheel; failing
   * that, and for a part that draws nothing of its own (the starter motor's mark on the crankcase), the one mesh of the vehicle its target
   * sits on if no bigger than a part and not the bodywork (yardGlow.ts meshUnder), so none for a part marked on a panel.
   */
  partMeshes(i: number, pool: MaterialPool): Set<THREE.Mesh> {
    const g = this.groups[i];
    const spot = !!g.at && isSpot(g.at);
    const found = spot ? new Set<THREE.Mesh>() : glowMeshes(g.node, pool, new Set());
    const proxy = this.proxies[i];
    const model = this.unit?.quad.model;
    if (found.size || !proxy?.parent || !model) return found;
    proxy.updateWorldMatrix(true, false);
    const at = proxy.getWorldPosition(PROXY_AT);
    const radius = this.proxyGeometry.parameters.radius * proxy.getWorldScale(PROXY_SCALE).x;
    const onItsNode = spot && g.node !== model && !BODY.has(g.node.name) ? meshUnder(g.node, at, radius, pool, true) : null;
    const under = onItsNode ?? meshUnder(model, at, radius, pool);
    if (under) found.add(under);
    return found;
  }

  /** The glow off at once, every copy back in the pool: a job by hand is starting, whose own glow takes the parts from their own materials. */
  unglow(): void {
    this.glow.clear();
    this.glowKey = '';
  }

  /** Whether the foot pump in your hands still finds `group`: a punctured tyre's, whose job it ends on, so the pump leads you in (#1862). */
  pumpLeadsIn(group: PartGroup | undefined): boolean {
    return this.game.toolBoard?.kit?.held() === 'footPump' && !!group?.jobs.some((j) => j.kind === 'puncture');
  }

  /** What looking at a part says: its one job, with its reading, or that E opens a wheel of its jobs. */
  prompt(group: PartGroup | undefined): ItemPrompt {
    const ws = this.game.workshop;
    const g = needs(group, 'the part looked at'); // (only one of the groups is ever available to look at)
    const unit = needs(this.unit, 'the vehicle by the box');
    // Running, a part none of whose jobs has the mark says so (#2122); one with any opens its wheel, the others' slices saying why not.
    const off = this.allOff(unit, g);
    if (off) return { info: `The ${g.name}: ${off[0].toLowerCase()}${off.slice(1)}`, keys: [] };
    if (g.jobs.length > 1) return { action: `Work on the ${g.name}`, keys: [] };
    const job = g.jobs[0];
    const why = ws.yardWhyNot(unit, job); // the tool it wants and where it is, rather than a job that won't start (#2121, #1862)
    if (why) return { info: why, keys: [] };
    const reading = ws.yardReading(unit, job, g.wheel);
    return { action: `${ws.yardLabel(unit, job)}${reading ? ` (${reading})` : ''}`, keys: [] };
  }

  /** E on a part: its one job starts, or a wheel of its jobs opens. */
  use(group: PartGroup | undefined): void {
    const unit = this.unit;
    const ws = this.game.workshop;
    if (!unit || !group) return;
    // One job, or none that can go on with it running (#2122): the toolbox starts the first, or says to switch it off first.
    if (group.jobs.length === 1 || this.allOff(unit, group)) return this.start(unit, group.jobs[0]);
    const reading = [...new Set(group.jobs.map((j) => ws.yardReading(unit, j, group.wheel)).filter(Boolean))].join('; ');
    const title = `The ${group.name}${reading ? `: ${reading}` : ''}`;
    // A slice whose job won't start says why as its hint: the foot pump on the tool board (#2121).
    this.game.openWheel(title, group.jobs.map((job) => ({ label: ws.yardLabel(unit, job), hint: ws.yardWhyNot(unit, job) ?? ws.yardHint(job), run: () => this.start(unit, job) })));
    this.game.player.lookEnabled = false;
    this.game.player.moveEnabled = false;
  }

  /** Why none of `group`'s jobs can go on with `unit`'s engine running (#2122, Workshop.runningWhyNot), or null when any can or it is off. */
  allOff(unit: YardUnit, group: PartGroup): string | null {
    const ws = this.game.workshop;
    const whys = group.jobs.map((j) => ws.runningWhyNot(unit, j));
    return whys.every(Boolean) ? whys[0] : null;
  }

  start(unit: YardUnit, job: YardJob): void {
    this.game.workshop.yardRun(unit, job);
    this.look = 0; // look again at once: the job by hand may have started, or the vehicle changed
  }

  /** The console and the debug panel: the vehicle by the open box and what its parts offer. */
  describe(): string {
    const unit = this.unit;
    if (!unit) return 'no vehicle by the open toolbox (stand it open within reach of one that is still, with nobody on it)';
    const ws = this.game.workshop;
    return `${unit.label}: ${this.groups.map((g) => `the ${g.name}: ${g.jobs.map((j) => ws.yardLabel(unit, j)).join(', ')}`).join('; ')}`;
  }
}

// On the feature list (src/features.ts, #1885): the toolbox's jobs on a vehicle's own parts, with the box open by it.
export const yardPickFeature = defineFeature({
  name: 'updateYardPick',
  stage: 'world, weather and effects: boards',
  tier: 'tenth',
  why: 'notices',
  needs: NEEDS,
  field: 'yardPick',
  setup: (game) => {
    if (!isYardGame(game)) throw new TypeError(`The toolbox's jobs in the yard need ${NEEDS.join(', ')}`);
    return new YardPick(game);
  },
  tuning: (host) => [tuningGroup(TUNE.items, 'Toolbox in the yard', host.params, YARD_PICK_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
