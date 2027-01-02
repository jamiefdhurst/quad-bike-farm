// Draws the lane's traffic and the visitors (world/traffic.ts): the farm's own vehicle models, built once per paint and reused, set on the
// ground at the speed and heading the simulation says, with their wheels turning and their lights on after dark. A passing driver sits in the
// seat with her hands on the wheel (laneDrivers.ts); a visitor's driver is the same rig as Amy and Jess in the seat, then out and walking.
// Nothing here is solid: the vehicles are scenery that brake for you.

import * as THREE from 'three';
import { buildVehicleBody, maxSteerOf, wheelbaseOf, type BodyWheel, type ModelSpec, type Paint } from '../vehicle/vehicleBodies.ts';
import { LANE_KINDS, A_ROAD_KINDS, VISITOR_KINDS, DEFAULT_TRAFFIC_PARAMS } from '../world/traffic.ts';
import { steerAngle } from '../world/backLaneTraffic.ts';
import { KIDS_BIKES, KIDS_PARAM_RANGES } from '../world/kids.ts';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, isOutfit } from '../npc/outfit.ts';
import { RolesToday, ROLES, type RoleWeather } from '../npc/roles.ts';
import { neighbourOutfit, NEIGHBOUR_HEIGHT } from '../world/neighbourLook.ts';
import { postieOutfit, uniformWeathers } from '../world/postRound.ts';
import { tunerOutfit, tunerWeathers } from '../world/tunerLook.ts';
import { PostieFigure, parcelModel, PARCEL } from './postieView.ts';
import { TunerFigure } from './tunerView.ts';
import { LaneDrivers, type DriverEye } from './laneDrivers.ts';
import { addFootPair } from '../vehicle/footMarks.ts';
import { SliceClone } from '../world/sliceClone.ts';
import { castVan, poseVan, readyPostVan, type BodyShake } from './postVan.ts';
import type { Driver, VanBody } from './postieView.ts';
import type { TrafficVehicle, TrafficParams } from '../world/traffic.ts';
import type { KidRider } from '../world/kids.ts';

/** What steers a body: its two front wheels, how far apart its axles are (m) and how far the wheels turn (radians). Null for one whose wheel can't turn without its fork. */
interface Steers { wheels: THREE.Object3D[]; wheelbase: number; most: number }

/** A vehicle body the traffic sends out: its key in the pool, its model, its wheels and its driver's seat. */
export interface TrafficBody {
  key: string; model: string; object: THREE.Object3D; spec: ModelSpec; wheels: BodyWheel[]; seat: THREE.Object3D; spun: number; lit: number; last: null;
  steers?: Steers | null;
}

/** Where a body is put: the simulation's vehicle's place, heading, speed and how sharply it is turning (`bend`, backLaneTraffic.ts). */
interface Placing { x: number; z: number; yaw: number; speed: number; bend?: number }

/** A visit as the view shows it: the traffic's own (traffic.ts `Visit`) or one of its own (the rolling road's tuner). */
export interface ShownVisit {
  kind: string; model: string; colour: Paint; reg?: string | null; drive: Placing; driver: Driver; steps?: unknown;
  doors: Record<string, number>; waving: number; tookParcel?: boolean; postParams: { waveSeconds: number };
}

/** A visitor's figure of her own (Bev, the tuner): placed, hidden and dressed by it. */
interface VisitorFigure {
  rig: CharacterRig;
  place(visit: ShownVisit, body: VanBody, groundAt: (x: number, z: number) => number): void;
  hide(): void;
  dress(weather: RoleWeather): boolean;
}

/** A visitor's rig: sat in the seat or on foot, with what she is wearing. */
interface VisitorRig { rig: CharacterRig; sitHips: THREE.Vector3; mode: string | null; anim?: string | null; wears?: string[]; figure?: VisitorFigure }

/** Someone in one of her uniforms: Bev, or the tuner. */
type InUniform<F extends VisitorFigure> = VisitorRig & { figure: F };

/** The visitors' rigs by kind; the post's and the tuner's have figures of their own. */
interface VisitorRigs {
  [kind: string]: VisitorRig | undefined;
  post?: InUniform<PostieFigure>;
  tuner?: InUniform<TunerFigure>;
}

/** A kid's rig, dressed once for her place in the line. */
interface KidRig { rig: CharacterRig; sitHips: THREE.Vector3; wears: string[] }

const KID_HEIGHT = ROLES.kid.height; // m: a ten-year-old

/** What steers a body of `model` with these wheels (#1743). */
function steersOf(model: string, spec: ModelSpec, wheels: readonly BodyWheel[]): Steers | null {
  const front = wheels.flatMap((w) => (w.front && w.object ? [w.object] : []));
  if (front.length < 2) return null;
  return { wheels: front, wheelbase: wheelbaseOf(spec), most: maxSteerOf(model) };
}

const bodyKey = (model: string, colour: Paint, reg?: string | null): string => `${model}:${colour}:${reg ?? ''}`;

/**
 * Every body the lane, the visitors and the kids can ask for, likeliest first: { model, colour, reg, driver }. Building one takes about 70 ms,
 * so `TrafficView.stockUp` makes them behind the start screen instead of in the frame a vehicle turns in. A test checks nothing traffic deals is missing.
 */
export function wantedBodies(): { model: string, colour: Paint, reg: string | null, driver: boolean }[] {
  const out: { model: string, colour: Paint, reg: string | null, driver: boolean }[] = [];
  const lane = Object.values(LANE_KINDS).sort((a, b) => b.weight - a.weight);
  for (const k of lane) k.colours.forEach((colour, i) => out.push({ model: k.model, colour, reg: k.regs[i], driver: true }));
  const have = new Set(out.map((b) => bodyKey(b.model, b.colour, b.reg)));
  for (const k of Object.values(A_ROAD_KINDS).sort((a, b) => b.weight - a.weight)) {
    k.colours.forEach((colour, i) => {
      if (!have.has(bodyKey(k.model, colour, k.regs[i]))) out.push({ model: k.model, colour, reg: k.regs[i], driver: true });
    });
  }
  for (const k of Object.values(VISITOR_KINDS)) {
    const paints = k.colours ?? [k.colour];
    paints.forEach((colour, i) => out.push({ model: k.model, colour, reg: k.regs[i % k.regs.length], driver: false }));
  }
  for (const colour of KIDS_BIKES) out.push({ model: 'moto', colour, reg: null, driver: false });
  return out;
}

const clock = (): number => performance.now();
const WANTED = wantedBodies().map((b) => ({ ...b, key: bodyKey(b.model, b.colour, b.reg) }));
/** Who comes in a uniform with its own layers for the weather. */
type Uniformed = 'post' | 'tuner';
/** Which of hers a weather puts her in, by what she wears. */
const uniformKey: Record<Uniformed, (weather: RoleWeather) => string> = { post: (w) => postieOutfit(w).wears.join(), tuner: (w) => tunerOutfit(w).wears.join() };
/** Weather for each uniform she has, and its key. */
const UNIFORMS = {
  post: uniformWeathers().map((weather) => ({ weather, key: uniformKey.post(weather) })),
  tuner: tunerWeathers().map((weather) => ({ weather, key: uniformKey.tuner(weather) })),
};
const isUniformed = (kind: string): kind is Uniformed => kind in UNIFORMS;
const WANTED_KEYS = WANTED.map((b) => b.key);
/** The models with a passing driver, and the key of one body of each, which her pose in it is taken from. */
const DRIVEN = new Map(WANTED.filter((b) => b.driver).map((b) => [b.model, b.key]));
const FEET_APART = 0.1; // m either side of the seat's middle, as the cars' marks are

/** What of the traffic's tuning the view goes by: its spares, and how near a passing driver is before she is her whole self. */
type ViewParams = Pick<TrafficParams, 'spares'> & Partial<Pick<TrafficParams, 'driverNear'>>;

export class TrafficView {
  declare scene: THREE.Object3D;
  declare params: ViewParams;
  declare drivers: LaneDrivers | null;
  declare eye: DriverEye | null;
  declare roles: RolesToday;
  declare groundAt: (x: number, z: number) => number;
  declare liftAt: (x: number, z: number) => number;
  declare gltf: CharacterModel | null;
  declare prepare: ((object: THREE.Object3D) => unknown) | null;
  declare masters: Map<string, TrafficBody>;
  declare copying: { key: string, clone: SliceClone } | null;
  declare short: boolean;
  declare done: boolean;
  declare pool: Map<string, TrafficBody[]>;
  declare copies: Map<string, number>;
  declare stockedTo: number;
  declare out: Map<string, number>;
  declare most: Map<string, number>;
  declare copiedInPlay: number;
  declare shown: Map<TrafficVehicle | ShownVisit, TrafficBody>;
  declare parcels: THREE.Object3D[];
  declare parcel: THREE.Group;
  declare kidRigs: KidRig[];
  declare kidBikes: Map<KidRider, TrafficBody>;
  declare rigs: VisitorRigs;
  declare bevs: Map<string, InUniform<PostieFigure>>;
  declare tuners: Map<string, InUniform<TunerFigure>>;
  declare setOutIn: Record<Uniformed, RoleWeather>;
  declare postShake: BodyShake | null;
  declare t: number;

  /**
   * `groundAt(x, z)`: the drawn ground. `gltf`: the girls' model, for the visitors. `roles`: the day's clothes for everyone else (npc/roles.ts).
   * `params`: the traffic's tuning, for `spares`.
   */
  constructor(
    scene: THREE.Object3D, groundAt: (x: number, z: number) => number, gltf: CharacterModel | null, prepare: ((object: THREE.Object3D) => unknown) | null = null,
    liftAt: (x: number, z: number) => number = () => 0, roles: RolesToday = new RolesToday(0, 0), params: ViewParams = DEFAULT_TRAFFIC_PARAMS,
  ) {
    this.scene = scene;
    this.params = params;
    this.roles = roles;
    this.groundAt = groundAt;
    this.liftAt = liftAt; // how far a surface laid on the ground (the lane's tarmac) is above it at x, z
    this.gltf = gltf;
    this.prepare = prepare; // (object) => the object's shaders asked for, so the first sight of it does not build them
    this.drivers = gltf ? new LaneDrivers(gltf, scene, roles, prepare) : null; // whoever drives what goes by (#1740)
    this.eye = null; // where you look from (the game's camera), for which of them are near
    this.masters = new Map(); // key -> the body each copy is made from, built ahead and never put in the scene (#1783)
    this.copying = null; // { key, clone }: the copy the stock is part way through
    this.short = false; // the pool may be missing an idle copy of a master
    this.done = false; // everything was built at the last look, and nothing has been taken since
    this.pool = new Map(); // key -> idle bodies
    this.copies = new Map(); // key -> copies made of its master, idle or out
    this.stockedTo = params.spares; // the spares the stock last made up to: a change in the tuning sets it going again
    this.out = new Map(); // key -> bodies out on the lane now
    this.most = new Map(); // key -> the most of them out at once (#1827), which `spares` is set from
    this.copiedInPlay = 0; // copies made because a pool ran short in play: the lane busier than it has been seen
    this.shown = new Map(); // simulation vehicle -> body
    this.parcels = []; // the parcel at the barn door while there is one
    // The one parcel left at the barn door, made here at load and moved to it each time, as one made at the door was built in a frame of play (#2038).
    this.parcel = new THREE.Group();
    const box = parcelModel(); // the one she carried from the van (postieView.ts)
    box.position.y = PARCEL.h / 2;
    this.parcel.add(box);
    this.kidRigs = []; // rider index -> { rig, sitHips, wears }: the kids, on the girls' rig scaled down, each dressed once from her place in the line
    this.kidBikes = new Map(); // rider -> body
    this.rigs = {}; // visitor kind -> { rig, sitHips }
    this.bevs = new Map(); // Bev in each of her uniforms, by what she wears; the one she has on is `rigs.post`, the rest wait hidden in the scene (#1555)
    this.tuners = new Map(); // and the rolling road's tuner in each of hers, the same way (#1557)
    this.setOutIn = { post: {}, tuner: {} }; // the weather each was last dressed for
    this.postShake = null; // how the post's Crag is shaking on its springs, from its own engine (trafficHost.ts)
    this.t = 0;
  }

  /**
   * A vehicle body for this model and paint: one idle in the pool, or else a copy of its master made whole now (about 1 to 2 ms, #1783), or, only
   * where its master has not been built (a vehicle sent out from the console before the stock is done), built from nothing. With `spares` idle
   * copies of each made behind the card, a take leaves its pool empty only when the lane is busier than it has been seen (#1827).
   */
  take(model: string, colour: Paint, driver: boolean, reg: string | null = null): TrafficBody {
    const key = bodyKey(model, colour, reg);
    const out = (this.out.get(key) ?? 0) + 1;
    this.out.set(key, out);
    if (out > (this.most.get(key) ?? 0)) this.most.set(key, out);
    let idle: TrafficBody | null | undefined = this.pool.get(key)?.pop();
    if (!idle) {
      idle = this.copyNow(key);
      this.copiedInPlay++; // one copy or build in this frame
    }
    if (this.wants(key)) this.short = true; // the stock makes the next spare, a few nodes a frame
    if (idle) {
      idle.object.visible = true;
      this.scene.add(idle.object);
      return idle;
    }
    return this.make(model, colour, driver, reg);
  }

  /** A new body, in the scene and in use. */
  make(model: string, colour: Paint, driver: boolean, reg: string | null = null): TrafficBody {
    const key = bodyKey(model, colour, reg);
    const { object, spec, wheels, bodyRoot } = buildVehicleBody(model, colour, reg);
    if (model === 'postCrag') readyPostVan(object);
    const seat = new THREE.Group();
    seat.position.set(spec.seat.x, spec.seat.y - 0.02, spec.seat.z);
    (bodyRoot ?? object).add(seat);
    if (driver && spec.feet && !object.getObjectByName('footL_riderAnchor')) { // built without its pedals, which would say where her feet go
      const { x } = spec.seat;
      addFootPair(bodyRoot ?? object, 'riderAnchor', [x + FEET_APART, spec.feet.y, spec.feet.z], [x - FEET_APART, spec.feet.y, spec.feet.z]);
    }
    this.scene.add(object);
    return { key, model, object, spec, wheels, seat, spun: 0, lit: -1, last: null, steers: steersOf(model, spec, wheels) };
  }

  /** The copy of a body being made, as a body of its own: its wheels and seat are the copy's. */
  copyOf(master: TrafficBody, clone: SliceClone): TrafficBody {
    const wheels = master.wheels.map((w) => ({ ...w, object: w.object && clone.of(w.object), spin: w.spin ? clone.of(w.spin) : w.spin }));
    const object = clone.copy;
    const seat = clone.of(master.seat);
    if (!object || !seat) throw new TypeError(`a copy of ${master.key} not finished`); // a finished copy has every node of its master; sending one out threw
    return { key: master.key, model: master.model, object, spec: master.spec, wheels, seat, spun: 0, lit: -1, last: null, steers: steersOf(master.model, master.spec, wheels) };
  }

  /** A copy of `key`'s master made whole this frame, or null if it has none. One the stock is part way through is finished. */
  copyNow(key: string): TrafficBody | null {
    const master = this.masters.get(key);
    if (!master) return null;
    const clone = this.copying?.key === key ? this.copying.clone : new SliceClone(master.object);
    if (this.copying?.key === key) this.copying = null;
    clone.finish();
    this.copies.set(key, (this.copies.get(key) ?? 0) + 1);
    return this.copyOf(master, clone);
  }

  /** Whether `key`'s pool wants another copy: fewer than `spares` made, or none idle. */
  wants(key: string): boolean {
    return this.masters.has(key) && ((this.copies.get(key) ?? 0) < this.params.spares || !this.pool.get(key)?.length);
  }

  /** Whether the traffic can send out this body (and its driver or rider) without building one in the frame: what it sets off itself waits until then. */
  ready(
    { model, colour, reg = null, visitor = null, kid = null }: { model: string, colour: Paint, reg?: string | null, visitor?: string | null, kid?: number | null },
  ): boolean {
    const key = bodyKey(model, colour, reg);
    if (!this.masters.has(key) && !this.pool.get(key)?.length) return false;
    if (!visitor && kid === null && this.drivers && !this.drivers.finished(DRIVEN)) return false; // nothing goes by with nobody at its wheel
    if (visitor && this.gltf && (isUniformed(visitor) ? this.nextUniform(visitor) : !this.rigs[visitor])) return false;
    if (kid !== null && this.gltf && !this.kidRigs[kid]) return false;
    return true;
  }

  /**
   * Builds ahead what the lane, the visitors and the kids will want, and says whether there is more to do (#532, #1783). Built whole, and only where
   * `whole` (behind a card, where nothing moves), one a call: a master of each body in `WANTED` (kept out of the scene and never sent out), then
   * the visitors' rigs and the kids'. Then, `whole` or not, `spares` idle copies of each master in the pool (#1827), made a few nodes at a time
   * until `budgetMs` is spent, so in play it costs a few milliseconds a frame and never a whole body, and only when a pool has run short.
   */
  stockUp({ whole = true, budgetMs = 4, now = clock }: { whole?: boolean, budgetMs?: number, now?: () => number } = {}): boolean {
    if (this.stockedTo !== this.params.spares) {
      this.stockedTo = this.params.spares;
      this.short = true; // the tuning asked for more (or fewer: none is thrown away)
    }
    if (this.done && !this.short) return false; // nothing to do: asked every frame, so it does no work and makes nothing
    const deadline = now() + budgetMs;
    if (whole && this.buildNext()) return true;
    while (this.copying || this.short) {
      if (!this.copying) {
        const key = WANTED_KEYS.find((k) => this.wants(k));
        if (!key) {
          this.short = false;
          break;
        }
        this.copying = { key, clone: new SliceClone(this.mastered(key).object) };
      }
      if (!this.copying.clone.step(deadline, now)) return true;
      const body = this.copyOf(this.mastered(this.copying.key), this.copying.clone);
      this.copies.set(body.key, (this.copies.get(body.key) ?? 0) + 1);
      if (!whole) this.copiedInPlay++;
      this.copying = null;
      this.shelve(body);
      if (now() >= deadline) return true;
    }
    this.done = this.finished;
    return !this.done;
  }

  /** `key`'s master, which `wants` has said there is. */
  mastered(key: string): TrafficBody {
    const master = this.masters.get(key);
    if (!master) throw new TypeError(`no master for ${key}`); // copying it threw
    return master;
  }

  /** Whether everything is built: every master, every rig and `spares` copies of each. */
  get finished(): boolean {
    return this.masters.size === WANTED.length && !this.short && !this.copying && (!this.gltf || (this.drivers?.finished(DRIVEN) !== false && !this.nextVisitorRig() && !this.nextUniform('post') && !this.nextUniform('tuner') && this.nextKidRig() === undefined));
  }

  nextVisitorRig(): string | undefined {
    return Object.keys(VISITOR_KINDS).find((k) => !this.rigs[k]);
  }

  /** The weather of a uniform Bev, or the tuner, has not been dressed in yet. */
  nextUniform(kind: Uniformed): RoleWeather | undefined {
    const made = kind === 'post' ? this.bevs : this.tuners;
    return UNIFORMS[kind].find((u) => !made.has(u.key))?.weather;
  }

  nextKidRig(): number | undefined {
    return Array.from({ length: KIDS_PARAM_RANGES.kidsMax[1] }, (_, i) => i).find((i) => !this.kidRigs[i]);
  }

  /** Builds the next master or rig not yet built, whole (10 to 50 ms for a body, more for a rig), and says whether there was one. */
  buildNext(): boolean {
    const w = WANTED.find((b) => !this.masters.has(b.key));
    if (w) {
      const body = this.make(w.model, w.colour, w.driver, w.reg);
      this.prepare?.(body.object); // its copies share its materials, so their shaders are these
      body.object.visible = false;
      this.scene.remove(body.object);
      this.masters.set(w.key, body);
      this.short = true;
      return true;
    }
    if (!this.gltf) return false;
    if (this.drivers?.buildNext(DRIVEN, (key) => this.masters.get(key))) return true;
    const kind = this.nextVisitorRig();
    if (kind) return !!this.rigFor(kind);
    for (const who of ['post', 'tuner'] as const) {
      const weather = this.nextUniform(who);
      if (!weather) continue;
      if (who === 'post') this.bevIn(weather, this.gltf);
      else this.tunerIn(weather, this.gltf);
      this.roles.dress(who, { weather: this.setOutIn[who] }); // what the console says she has on is still what she has on
      return true;
    }
    const slot = this.nextKidRig();
    if (slot === undefined) return false;
    return !!this.kidRig(slot);
  }

  /** A body back from the lane, to its pool. */
  release(body: TrafficBody): void {
    const out = this.out.get(body.key) ?? 0;
    if (out > 0) this.out.set(body.key, out - 1);
    this.shelve(body);
  }

  /** Puts a body in its pool, idle. */
  shelve(body: TrafficBody): void {
    body.object.visible = false;
    this.scene.remove(body.object); // an idle body is kept out of the scene, so the dozens waiting cost no matrix updates a frame
    const idle = this.pool.get(body.key) ?? [];
    if (!this.pool.has(body.key)) this.pool.set(body.key, idle);
    idle.push(body);
  }

  /**
   * The spares line (#1827): the spares stocked of each body, the most of any one body out at once and which, and the copies made in play
   * (a pool that ran short, or more asked for in the tuning). `mostOut()` gives every body's mark, most first.
   */
  describeSpares(): string {
    const most = this.mostOut();
    const top = most.length ? `${most[0][1]} (${most[0][0]})` : 'none yet';
    const marks = most.slice(0, 4).map(([k, n]) => `${k} ${n}`).join(', ');
    return `${this.params.spares} each of ${this.masters.size} bodies; most out at once ${top}${marks ? `; ${marks}` : ''}; copied in play ${this.copiedInPlay}`;
  }

  /** [key, most out at once], most first. */
  mostOut(): [string, number][] {
    return [...this.most].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  /** Puts the body where the simulation's vehicle is. */
  place(body: TrafficBody, d: Placing, darkness: number, dt: number): void {
    const g = this.groundAt;
    const fx = Math.sin(d.yaw);
    const fz = Math.cos(d.yaw);
    const front = g(d.x + fx * 1.4, d.z + fz * 1.4);
    const back = g(d.x - fx * 1.4, d.z - fz * 1.4);
    const y = (front + back) / 2 + this.liftAt(d.x, d.z);
    body.object.position.set(d.x, y - body.spec.offset - (body.spec.layout.spawnSag ?? 0), d.z);
    body.object.rotation.set(-Math.atan2(front - back, 2.8), d.yaw, 0, 'YXZ');
    body.spun += d.speed * dt;
    for (const w of body.wheels) if (w.spin) w.spin.rotation.x = body.spun / (w.radius || 0.4);
    if (body.steers && d.bend !== undefined) { // about the wheel's own upright, outside the node that spins, as the vehicles you drive do (quad.ts)
      const angle = steerAngle(d.bend, body.steers.wheelbase, body.steers.most);
      for (const w of body.steers.wheels) w.rotation.y = angle;
    }
    const lit = darkness > 0.35 ? 1 : 0;
    if (lit !== body.lit) {
      body.lit = lit;
      const u = body.object.userData;
      if (u.beamMaterial) u.beamMaterial.opacity = lit * 0.2;
      if (u.haloMaterial) u.haloMaterial.opacity = lit * 0.7;
      if (u.lensMaterial) {
        u.lensMaterial.emissive?.setHex(lit ? 0xfff2cc : 0x000000);
        u.lensMaterial.emissiveIntensity = lit ? 1.4 : 0;
      }
      if (u.tailMaterial) u.tailMaterial.emissive?.setHex(lit ? 0x8a0a06 : 0x000000);
    }
  }

  /**
   * Someone in the uniform this weather puts her in: a figure for each one she has (#1555), made behind the start card and kept hidden in the scene, where the
   * first snow finds them all. Fitted on the one figure as she set out, a change of uniform held one frame for half a second as the laptop, and Bev's
   * strap laid was a quarter of that.
   */
  inUniform<F extends VisitorFigure & { rig: CharacterRig, sitHips: THREE.Vector3 }>(made: Map<string, InUniform<F>>, key: string, make: () => F): InUniform<F> {
    let one = made.get(key);
    if (!one) {
      const figure = make();
      one = { rig: figure.rig, figure, sitHips: figure.sitHips, mode: null };
      made.set(key, one);
    }
    return one;
  }

  bevIn(weather: RoleWeather, gltf: CharacterModel): InUniform<PostieFigure> {
    return this.inUniform(this.bevs, uniformKey.post(weather), () => new PostieFigure(gltf, this.scene, this.roles, weather));
  }

  tunerIn(weather: RoleWeather, gltf: CharacterModel): InUniform<TunerFigure> {
    return this.inUniform(this.tuners, uniformKey.tuner(weather), () => new TunerFigure(gltf, this.scene, this.roles, weather));
  }

  /** A visitor's rig, made the first time she comes. */
  rigFor(kind: string): VisitorRig | null {
    if (this.rigs[kind] || !this.gltf) return this.rigs[kind] ?? null;
    if (kind === 'post') {
      // The post's driver is Bev, dressed for the weather, with her satchel, and posed from what she is doing (postieView.ts, #122).
      return (this.rigs.post = this.bevIn(this.setOutIn.post, this.gltf));
    }
    if (kind === 'tuner') {
      // The rolling road's tuner in the Hargreave uniform, dressed for the weather, stepping in and out of her Crag (tunerView.ts, #1507).
      return (this.rigs.tuner = this.tunerIn(this.setOutIn.tuner, this.gltf));
    }
    const rig = new CharacterRig(this.gltf, kind === 'mover' ? ROLES.mover.height : NEIGHBOUR_HEIGHT);
    // The neighbour who calls is the woman from the yard in her Tor, so she is dressed as she is there, from the same day's deal (neighbourLook.js,
    // npc/roles.ts). The mover is dressed from hers, in hi-vis orange. Each once, so she keeps the same clothes all day.
    const { outfit, wears } = kind === 'mover' ? this.roles.dress('mover') : this.roles.dress('neighbour', { base: neighbourOutfit() });
    if (!isOutfit(outfit)) throw new TypeError(`The ${kind}'s outfit has a colour that is not one`);
    applyOutfit(rig, outfit);
    const sitHips = rig.measureHips('SitIdle', 0);
    rig.play('Idle', { fade: 0 });
    rig.root.visible = false;
    this.scene.add(rig.root);
    this.rigs[kind] = { rig, sitHips, mode: null, wears };
    return this.rigs[kind];
  }

  /** The visit's driver: sat in the seat, or walking about on the ground. */
  placeDriver(visit: ShownVisit, body: TrafficBody | undefined): void {
    const r = this.rigFor(visit.kind);
    if (!r || !body) return;
    if (r.figure) return r.figure.place(visit, body, this.groundAt);
    const d = visit.driver;
    const { rig } = r;
    rig.root.visible = d.mode !== 'hidden'; // in the cab of a vehicle she is collecting (visitors/collectionHost.ts, #1348)
    if (d.mode === 'hidden') return;
    if (d.mode === 'seat') {
      if (r.mode !== 'seat') {
        body.seat.add(rig.root);
        rig.root.position.set(-r.sitHips.x, -r.sitHips.y + 0.04, -r.sitHips.z);
        rig.root.rotation.set(0, 0, 0);
        rig.play('SitIdle', { fade: 0.1 });
        r.mode = 'seat';
      }
    } else {
      if (r.mode !== 'foot') {
        this.scene.add(rig.root);
        r.mode = 'foot';
        r.anim = null;
      }
      rig.root.position.set(d.x, this.groundAt(d.x, d.z), d.z);
      rig.root.rotation.set(0, d.heading, 0);
      const anim = d.walking ? 'Walking' : 'Idle';
      if (r.anim !== anim) {
        rig.play(anim, { fade: 0.25 });
        r.anim = anim;
      }
    }
  }

  hideDriver(kind: string): void {
    const r = this.rigs[kind];
    if (!r) return;
    if (r.figure) return r.figure.hide();
    r.rig.root.visible = false;
    this.scene.add(r.rig.root);
    r.mode = null;
  }

  /**
   * A kid's rig (the girls' model at about 1.3 m), made and dressed the first time that place in the line is needed (behind the start screen, by
   * stockUp), from the lane kid's role for that place (npc/roles.ts), so each of the three is dressed once and keeps it all day.
   */
  kidRig(i: number): KidRig | null {
    if (!this.gltf) return null;
    let k = this.kidRigs[i];
    if (!k) {
      const rig = new CharacterRig(this.gltf, KID_HEIGHT);
      const { outfit, wears } = this.roles.dress('kid', { slot: i });
      if (!isOutfit(outfit)) throw new TypeError('A kid\'s outfit has a colour that is not one');
      applyOutfit(rig, outfit);
      rig.play('Idle', { fade: 0 });
      rig.root.visible = false;
      this.scene.add(rig.root);
      k = this.kidRigs[i] = { rig, sitHips: rig.measureHips('SitIdle', 0), wears };
    }
    return k;
  }

  /** The kids' bikes and riders for this frame: sat on the mini motos, set on the ground, wheels turning. */
  placeKids(group: { riders: KidRider[] } | null | undefined, darkness: number, dt: number): void {
    const live = new Set(group?.riders ?? []);
    for (const [r, body] of this.kidBikes) {
      if (live.has(r)) continue;
      this.release(body);
      this.kidBikes.delete(r);
      const k = this.kidRigs[r.id];
      if (k) {
        k.rig.root.visible = false;
        this.scene.add(k.rig.root); // off the pooled bike, so the next rider on it is not sat on by this one
      }
    }
    for (const r of live) {
      let body = this.kidBikes.get(r);
      const k = this.kidRig(r.id);
      if (!body) {
        body = this.take('moto', r.bike, false);
        this.kidBikes.set(r, body);
        if (k) {
          body.seat.add(k.rig.root);
          k.rig.root.position.set(-k.sitHips.x, -k.sitHips.y + 0.04, -k.sitHips.z);
          k.rig.root.rotation.set(0, 0, 0);
          k.rig.root.visible = true;
          k.rig.play('SitIdle', { fade: 0 });
        }
      }
      this.place(body, r.drive, darkness, dt);
      if (k?.rig.root.visible) k.rig.update(dt);
    }
  }

  /** Takes the parcel at the barn door away (opened). */
  clearParcel(): void {
    for (const p of this.parcels) this.scene.remove(p);
    this.parcels = [];
  }

  /** A parcel left at the barn door. Only the latest stays: the one parcel, moved there, never one built in play (#2038). */
  addParcel(x: number, z: number, yaw: number): void {
    this.clearParcel();
    const g = this.parcel;
    g.position.set(x, this.groundAt(x, z), z);
    g.rotation.y = yaw;
    this.scene.add(g);
    this.parcels.push(g);
  }

  /** Each frame: `traffic` is the simulation; `extras` are visits of their own that the traffic does not deal (the rolling road's tuner). */
  update(
    dt: number, traffic: { vehicles: TrafficVehicle[], visit: ShownVisit | null }, darkness: number,
    kids: { group?: { riders: KidRider[] } | null } | null = null, extras: readonly (ShownVisit | null | undefined)[] = [],
  ): void {
    this.t += dt;
    this.placeKids(kids?.group, darkness, dt);
    const live = new Set<TrafficVehicle | ShownVisit>(traffic.vehicles);
    const visits = [traffic.visit, ...extras].filter((v): v is ShownVisit => !!v);
    for (const [v, body] of this.shown) {
      const visit = 'steps' in v && v.steps ? v : null;
      if (visit ? !visits.includes(visit) : !live.has(v)) {
        if (visit) this.hideDriver(visit.kind);
        if (visit?.kind === 'post') castVan(body.object, false);
        if (!visit) this.drivers?.leave(body);
        this.release(body);
        this.shown.delete(v);
      }
    }
    for (const v of traffic.vehicles) {
      let body = this.shown.get(v);
      if (!body) {
        body = this.take(v.model, v.colour, true, v.reg);
        this.shown.set(v, body);
        this.drivers?.sit(body);
      }
      this.place(body, v.drive, darkness, dt);
    }
    this.drivers?.update(dt, this.eye, this.params.driverNear ?? DEFAULT_TRAFFIC_PARAMS.driverNear);
    for (const visit of visits) {
      let body = this.shown.get(visit);
      if (!body) {
        body = this.take(visit.model, visit.colour, false, visit.reg);
        this.shown.set(visit, body);
        if (visit.kind === 'post') castVan(body.object, true);
      }
      this.place(body, visit.drive, darkness, dt);
      if (visit.kind === 'post') poseVan(body.object, this.postShake, visit.driver.mode === 'foot' || visit.drive.speed < 0.05);
      this.placeDriver(visit, body);
    }
    for (const r of Object.values(this.rigs)) if (r?.rig.root.visible) r.rig.update(dt);
    const post = visits.find((v) => v.kind === 'post');
    if (post) this.rigs.post?.figure.afterRig(post);
  }

  /** Dresses the post's driver for the weather ({ temperature, rain }): once a day, before she comes (trafficHost.ts), by bringing out the figure that wears it. */
  dressPostie(weather: RoleWeather): boolean {
    if (!this.gltf) return false;
    const was = this.rigs.post;
    this.rigs.post = this.bevIn(weather, this.gltf);
    return this.changed('post', weather, was, this.rigs.post);
  }

  /** Dresses the rolling road's tuner for the weather ({ temperature, rain }), as she sets off for the farm (rollingRoadHost.ts), the same way. */
  dressTuner(weather: RoleWeather): boolean {
    if (!this.gltf) return false;
    const was = this.rigs.tuner;
    this.rigs.tuner = this.tunerIn(weather, this.gltf);
    return this.changed('tuner', weather, was, this.rigs.tuner);
  }

  /** Someone in uniform sets out in this weather: what she has on today, for the console, and the figure she was before, if it is another, put away. */
  changed(kind: Uniformed, weather: RoleWeather, was: VisitorRig | undefined, now: VisitorRig): boolean {
    this.setOutIn[kind] = weather;
    this.roles.dress(kind, { weather });
    if (now === was) return false;
    was?.figure?.hide();
    return true;
  }
}
