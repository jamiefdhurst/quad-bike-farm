// Draws the lane's traffic and the visitors (world/traffic.ts): the farm's own vehicle models, built once per paint and reused, set on the
// ground at the speed and heading the simulation says, with their wheels turning and their lights on after dark. A passing driver is a
// dark shape behind the glass; a visitor's driver is a real girl-model (the same rig as Amy and Jess) in the seat, then out and walking.
// Nothing here is solid: the vehicles are scenery that brake for you.

import * as THREE from 'three';
import { buildCabModel, TOR_LAYOUT, CRAG_LAYOUT, CAB_GROUND_OFFSET, CAB_SEATS } from '../vehicle/cabModel.ts';
import { buildTractorModel, TRACTOR_LAYOUT, TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.ts';
import { buildLoaderTractorModel, LOADER_TRACTOR_LAYOUT, LOADER_TRACTOR_GROUND_OFFSET } from '../vehicle/loaderTractorModel.ts';
import { buildUtvModel, UTV_LAYOUT, UTV_GROUND_OFFSET, UTV_SEATS } from '../vehicle/utvModel.ts';
import { buildMiniMotoModel, MOTO_LAYOUT, MOTO_GROUND_OFFSET } from '../vehicle/miniMotoModel.ts';
import { TZ_WHEELS } from '../vehicle/tz65Body.ts';
import { buildCarModel, carLayout, CAR_GROUND_OFFSET, CARS } from '../vehicle/carModel.ts';
import { buildLorryModel, LORRY_LAYOUT, LORRY_GROUND_OFFSET, LORRY_SEAT } from './lorryModel.ts';
import { buildPickupModel, PICKUP_LAYOUT } from '../vehicle/pickupModel.ts';
import { LANE_KINDS, A_ROAD_KINDS, VISITOR_KINDS, DEFAULT_TRAFFIC_PARAMS } from './traffic.ts';
import { KIDS_BIKES, KIDS_PARAM_RANGES } from './kids.ts';
import { CharacterRig } from '../npc/characterRig.ts';
import { applyOutfit, isOutfit } from '../npc/outfit.ts';
import { RolesToday, ROLES, type RoleWeather } from '../npc/roles.ts';
import { neighbourOutfit, NEIGHBOUR_HEIGHT } from './neighbourLook.ts';
import { PostieFigure, parcelModel, PARCEL } from './postieView.ts';
import { TunerFigure } from './tunerView.ts';
import { SliceClone } from './sliceClone.ts';
import { addPostLivery } from './postLivery.ts';
import { buildFarmQuad, buildFarmTrailer, FARM_QUAD_LAYOUT, FARM_QUAD_GROUND_OFFSET, TIP_TRAILER_LAYOUT, type QuadLook, type TrailerLook } from './neighbourVehicles.ts';
import type { Driver, VanBody } from './postieView.ts';
import type { TrafficVehicle, TrafficParams } from './traffic.ts';
import type { KidRider } from './kids.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** A paint, as the models take it. */
type Paint = THREE.ColorRepresentation | undefined;

/** What the farm's seed dealt a parked quad or trailer (neighbourVehicles.ts). */
type Look = QuadLook | TrailerLook;

const isQuadLook = (look: Look | null | undefined): look is QuadLook => !!look && 'blanket' in look;
const isTrailerLook = (look: Look | null | undefined): look is TrailerLook => !!look && 'tarp' in look;

/** A wheel of a model's layout: its node's name, where it is and how big. */
interface WheelSpot { name: string; x: number; z: number; radius: number; front?: boolean }

/** How to build one of the models, and where its wheels, its ground and its driver's seat are. */
export interface ModelSpec {
  build: (c: Paint, reg?: string | null, look?: Look | null) => THREE.Object3D;
  layout: { wheels: readonly WheelSpot[], spawnSag?: number };
  offset: number;
  seat: { x: number, y: number, z: number };
}

/** A wheel of a built body: its node, the node that spins, and its size. */
interface BodyWheel { object: THREE.Object3D | null; spin: THREE.Object3D | null | undefined; radius: number; front: boolean }

/** A vehicle body the traffic sends out: its key in the pool, its model, its wheels and its driver's seat. */
export interface TrafficBody {
  key: string; model: string; object: THREE.Object3D; spec: ModelSpec; wheels: BodyWheel[]; seat: THREE.Object3D; spun: number; lit: number; last: null;
}

/** Where a body is put: the simulation's vehicle's place, heading and speed. */
interface Placing { x: number; z: number; yaw: number; speed: number }

/** A visit as the view shows it: the traffic's own (traffic.ts `Visit`) or one of its own (the rolling road's tuner). */
export interface ShownVisit {
  kind: string; model: string; colour: Paint; reg?: string | null; drive: Placing; driver: Driver; steps?: unknown;
  doors: Record<string, number>; waving: number; postParams: { waveSeconds: number };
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

/** The visitors' rigs by kind; the post's and the tuner's have figures of their own. */
interface VisitorRigs {
  [kind: string]: VisitorRig | undefined;
  post?: VisitorRig & { figure: PostieFigure };
  tuner?: VisitorRig & { figure: TunerFigure };
}

/** A kid's rig, dressed once for her place in the line. */
interface KidRig { rig: CharacterRig; sitHips: THREE.Vector3; wears: string[] }

export const MODELS: Record<string, ModelSpec> = {
  crag: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg }), layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver },
  tor: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'tor', variant: 'tor', reg }), layout: TOR_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver },
  // The post's Crag (#122): the same Crag with the post's made-up logo on both front doors (postLivery.ts, #1505).
  postCrag: { build: (c, reg) => { const m = buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg }); addPostLivery(m); return m; }, layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver },
  tractor: { build: (c) => buildTractorModel({ bodyColor: c, dashStyle: 'tractor' }), layout: TRACTOR_LAYOUT, offset: TRACTOR_GROUND_OFFSET, seat: { x: 0, y: 1.35, z: -0.55 } },
  // The neighbour's newer tractor with a front loader (#926): parked scenery, nobody sits in it.
  loaderTractor: { build: (c) => buildLoaderTractorModel({ bodyColor: c }), layout: LOADER_TRACTOR_LAYOUT, offset: LOADER_TRACTOR_GROUND_OFFSET, seat: { x: 0, y: 1.4, z: -0.72 } },
  // The neighbours' kids' mini moto (kids.js): the TZ 65 stood upright on its two wheels, the rider sat on its anchor.
  moto: { build: (c) => buildMiniMotoModel({ bodyColor: c }), layout: { wheels: MOTO_LAYOUT.wheels.map((w) => ({ ...w, radius: TZ_WHEELS.radius })) }, offset: MOTO_GROUND_OFFSET, seat: { x: 0, y: 0.78, z: -0.2 } },
  utv: { build: (c) => buildUtvModel({ bodyColor: c, dashStyle: 'utv' }), layout: UTV_LAYOUT, offset: UTV_GROUND_OFFSET, seat: UTV_SEATS.driver ?? { x: -0.4, y: 0.9, z: -0.1 } },
  // The A-road's traffic (#687): the girls' cars, and a box lorry (lorryModel.ts). Drawn only.
  finch: { build: (c, reg) => buildCarModel({ kind: 'finch', bodyColor: c, reg }), layout: carLayout('finch'), offset: CAR_GROUND_OFFSET, seat: { x: -0.38, y: 0.85 + CARS.finch.lift, z: 0.05 } }, // the driver's shape rises with the body (#612)
  griffin: { build: (c, reg) => buildCarModel({ kind: 'griffin', bodyColor: c, reg, own: false }), layout: carLayout('griffin'), offset: CAR_GROUND_OFFSET, seat: { x: -0.38, y: 0.85 + CARS.griffin.lift, z: 0.05 } }, // the driver's shape rises with the body (#612)
  lorry: { build: (c) => buildLorryModel({ bodyColor: c }), layout: LORRY_LAYOUT, offset: LORRY_GROUND_OFFSET, seat: LORRY_SEAT },
  // The vehicle mover's pickup (#1345, #1347): her tilt-bed trailer is drawn behind it by world/deliveryHost.ts. Its glass is dark, so she is barely seen in the seat, and it always has her reg.
  pickup: { build: (c, reg) => buildPickupModel({ bodyColor: c, reg: reg ?? undefined }), layout: PICKUP_LAYOUT, offset: 0, seat: { x: -0.4, y: 0.98, z: 0.1 } },
  // The neighbour's farm quad and tipping trailer (#925): parked scenery, worn by what the farm's seed dealt (`look`, neighbourVehicles.ts). Nobody sits in either.
  quad: { build: (c, reg, look) => buildFarmQuad(c, isQuadLook(look) ? look : undefined), layout: FARM_QUAD_LAYOUT, offset: FARM_QUAD_GROUND_OFFSET, seat: { x: 0, y: 0.9, z: -0.1 } },
  tipTrailer: { build: (c, reg, look) => buildFarmTrailer(isTrailerLook(look) ? look : undefined), layout: TIP_TRAILER_LAYOUT, offset: 0, seat: { x: 0, y: 0.58, z: 0 } },
};

const KID_HEIGHT = ROLES.kid.height; // m: a ten-year-old

const SKIN = new THREE.MeshStandardMaterial({ color: 0x2b2926, roughness: 1 });

/** A seated figure's shape for a driver too far off or too quick to see: a torso and a head. */
function silhouette(): THREE.Group {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.3), SKIN);
  torso.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), SKIN);
  head.position.y = 0.72;
  g.add(torso, head);
  return g;
}

/**
 * One of the farm's own vehicle models (`model`: crag, tor, tractor, loaderTractor, utv, quad or tipTrailer) in a paint, with its tyres set on the ground and the body
 * sunk by its springs, as quad.js does. Also used for the vehicles parked in the neighbour's yard (neighbourFarmProps.ts).
 */
export function buildVehicleBody(
  model: string, colour: Paint, reg: string | null = null, look: Look | null = null,
): { object: THREE.Object3D, spec: ModelSpec, wheels: BodyWheel[], bodyRoot: THREE.Object3D | undefined } {
  const spec = MODELS[model];
  const object = spec.build(colour, reg, look);
  const wheels = spec.layout.wheels.map((w) => {
    const o = object.getObjectByName(w.name);
    if (!o) throw new TypeError(`a ${model} with no ${w.name}`); // setting its place threw
    o.position.set(w.x, w.radius + spec.offset + (spec.layout.spawnSag ?? 0), w.z); // the tyre on the ground, the body sunk by its springs
    return { object: o, spin: o.getObjectByName('spin'), radius: w.radius, front: !!w.front };
  });
  const bodyRoot = object.getObjectByName('bodyRoot');
  if (bodyRoot) bodyRoot.position.y = spec.offset; // the body hangs from the chassis origin, as in quad.js
  return { object, spec, wheels, bodyRoot };
}

const bodyKey = (model: string, colour: Paint, reg?: string | null): string => `${model}:${colour}:${reg ?? ''}`;

/**
 * Every body the lane, the visitors and the kids can ask for, likeliest first: { model, colour, reg, driver }. Building one takes about 70 ms,
 * so `TrafficView.stockUp` makes them behind the start screen instead of in the frame a vehicle turns in. A test checks nothing traffic deals is missing.
 */
export function wantedBodies(): { model: string, colour: Paint, reg: string | null, driver: boolean }[] {
  const out: { model: string, colour: Paint, reg: string | null, driver: boolean }[] = [];
  const lane = Object.values(LANE_KINDS).sort((a, b) => b.weight - a.weight);
  for (const k of lane) for (const colour of k.colours) out.push({ model: k.model, colour, reg: null, driver: true });
  const have = new Set(out.map((b) => bodyKey(b.model, b.colour, b.reg)));
  for (const k of Object.values(A_ROAD_KINDS).sort((a, b) => b.weight - a.weight)) {
    for (const colour of k.colours) if (!have.has(bodyKey(k.model, colour, null))) out.push({ model: k.model, colour, reg: null, driver: true });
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
const WANTED_KEYS = WANTED.map((b) => b.key);

export class TrafficView {
  declare scene: THREE.Object3D;
  declare params: Pick<TrafficParams, 'spares'>;
  declare roles: RolesToday;
  declare groundAt: (x: number, z: number) => number;
  declare liftAt: (x: number, z: number) => number;
  declare gltf: GLTF | null;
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
  declare t: number;

  /**
   * `groundAt(x, z)`: the drawn ground. `gltf`: the girls' model, for the visitors. `roles`: the day's clothes for everyone else (npc/roles.ts).
   * `params`: the traffic's tuning, for `spares`.
   */
  constructor(
    scene: THREE.Object3D, groundAt: (x: number, z: number) => number, gltf: GLTF | null, prepare: ((object: THREE.Object3D) => unknown) | null = null,
    liftAt: (x: number, z: number) => number = () => 0, roles: RolesToday = new RolesToday(0, 0), params: Pick<TrafficParams, 'spares'> = DEFAULT_TRAFFIC_PARAMS,
  ) {
    this.scene = scene;
    this.params = params;
    this.roles = roles;
    this.groundAt = groundAt;
    this.liftAt = liftAt; // how far a surface laid on the ground (the lane's tarmac) is above it at x, z
    this.gltf = gltf;
    this.prepare = prepare; // (object) => the object's shaders asked for, so the first sight of it does not build them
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
    const seat = new THREE.Group();
    seat.position.set(spec.seat.x, spec.seat.y - 0.02, spec.seat.z);
    (bodyRoot ?? object).add(seat);
    if (driver) seat.add(silhouette());
    this.scene.add(object);
    return { key, model, object, spec, wheels, seat, spun: 0, lit: -1, last: null };
  }

  /** The copy of a body being made, as a body of its own: its wheels and seat are the copy's. */
  copyOf(master: TrafficBody, clone: SliceClone): TrafficBody {
    const wheels = master.wheels.map((w) => ({ ...w, object: w.object && clone.of(w.object), spin: w.spin ? clone.of(w.spin) : w.spin }));
    const object = clone.copy;
    const seat = clone.of(master.seat);
    if (!object || !seat) throw new TypeError(`a copy of ${master.key} not finished`); // a finished copy has every node of its master; sending one out threw
    return { key: master.key, model: master.model, object, spec: master.spec, wheels, seat, spun: 0, lit: -1, last: null };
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
    if (visitor && this.gltf && !this.rigs[visitor]) return false;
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
    return this.masters.size === WANTED.length && !this.short && !this.copying && (!this.gltf || (!this.nextVisitorRig() && this.nextKidRig() === undefined));
  }

  nextVisitorRig(): string | undefined {
    return Object.keys(VISITOR_KINDS).find((k) => !this.rigs[k]);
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
    const kind = this.nextVisitorRig();
    if (kind) return !!this.rigFor(kind);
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

  /** A visitor's rig, made the first time she comes. */
  rigFor(kind: string): VisitorRig | null {
    if (this.rigs[kind] || !this.gltf) return this.rigs[kind] ?? null;
    if (kind === 'post') {
      // The post's driver is Bev, dressed for the weather, with her satchel, and posed from what she is doing (postieView.ts, #122).
      const figure = new PostieFigure(this.gltf, this.scene, this.roles);
      this.rigs.post = { rig: figure.rig, figure, sitHips: figure.sitHips, mode: null };
      return this.rigs.post;
    }
    if (kind === 'tuner') {
      // The rolling road's tuner in the Hargreave uniform, dressed for the weather, stepping in and out of her Crag (tunerView.ts, #1507).
      const figure = new TunerFigure(this.gltf, this.scene, this.roles);
      this.rigs.tuner = { rig: figure.rig, figure, sitHips: figure.sitHips, mode: null };
      return this.rigs.tuner;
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
    rig.root.visible = d.mode !== 'hidden'; // in the cab of a vehicle she is collecting (world/collectionHost.ts, #1348)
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
        this.release(body);
        this.shown.delete(v);
      }
    }
    for (const v of traffic.vehicles) {
      let body = this.shown.get(v);
      if (!body) {
        body = this.take(v.model, v.colour, true);
        this.shown.set(v, body);
      }
      this.place(body, v.drive, darkness, dt);
    }
    for (const visit of visits) {
      let body = this.shown.get(visit);
      if (!body) {
        body = this.take(visit.model, visit.colour, false, visit.reg);
        this.shown.set(visit, body);
      }
      this.place(body, visit.drive, darkness, dt);
      this.placeDriver(visit, body);
    }
    for (const r of Object.values(this.rigs)) if (r?.rig.root.visible) r.rig.update(dt);
    const post = visits.find((v) => v.kind === 'post');
    if (post) this.rigs.post?.figure.afterRig(post);
  }

  /** Dresses the post's driver for the weather ({ temperature, rain }): once a day, before she comes (trafficHost.ts). */
  dressPostie(weather: RoleWeather): boolean {
    this.rigFor('post'); // makes `rigs.post`, which it gives
    return this.rigs.post?.figure.dress(weather) ?? false;
  }

  /** Dresses the rolling road's tuner for the weather ({ temperature, rain }), as she sets off for the farm (rollingRoadHost.ts). */
  dressTuner(weather: RoleWeather): boolean {
    this.rigFor('tuner'); // makes `rigs.tuner`, which it gives
    return this.rigs.tuner?.figure.dress(weather) ?? false;
  }
}
