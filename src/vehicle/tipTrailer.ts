import * as THREE from 'three';
import type * as R from '@dimforge/rapier3d';
import { TrailerMotion } from './trailer.ts';
import { TrailerCoat } from '../effects/trailerCoat.ts';
import type { TrailerGround } from '../effects/trailerCoat.ts';
import { UtvBed, DEFAULT_UTV_BED_PARAMS } from './utvBed.ts';
import { TRACTOR_GROUND_OFFSET } from './tractorModel.ts';
import { GROUND_OFFSET } from './quad.ts';
import { TrailerObstacle, TIP_TRAILER_FOOTPRINT } from './trailerObstacle.ts';
import { WoodLoad, WOOD_FLOORS } from '../items/woodLoad.ts';
import type { WoodKind, WoodSpot } from '../items/woodLoad.ts';
import { buildTipTrailerModel, poseTipTrailer, TIP_TRAILER_SPEC, TIP_STAND, CARGO_SPOTS, CARGO_YAWS, CARGO_YAW } from './tipTrailerModel.ts';

/** The ground and the mud a small trailer reads from the world. */
export interface SmallTrailerWorld extends TrailerGround { groundHeightAt(x: number, z: number): number }

/** A quad (vehicle/quad.ts) or the tractor, as a small trailer reads the one pulling it. */
export interface TrailerPuller {
  towHitch?: THREE.Object3D | null;
  tractor?: unknown;
  mugAnchor?: unknown;
  yaw: number;
  speed: number;
  towJam: boolean;
  localToWorld(x: number, y: number, z: number): THREE.Vector3;
}

/** A jerry can, the toolbox or the jump leads (src/items), as the tub carries it. */
export interface TubItem {
  model: THREE.Object3D;
  putDown(at: { x: number; z: number }, yaw: number): void;
  tipping?: () => void;
}

/** A round or a log (items/woodPieces.ts), as the tub carries it and tips it out. */
export interface TubWood extends TubItem {
  kind: WoodKind;
  putOnTrailer(anchor: THREE.Object3D, spot: WoodSpot): void;
}

/** Something tipped out of the tub, on its way to the ground. */
interface Flying { item: TubItem; from: THREE.Vector3; to: THREE.Vector3; yaw: number; t: number }

/** A seat in the tub: who is in it and where she sits. */
export interface TubSlot { name: string; side: number; anchor: THREE.Object3D | undefined; girl: unknown; lift: number }

/** The model's named part, which it always has: a missing one is a broken model. */
function need(parent: THREE.Object3D, name: string): THREE.Object3D {
  const o = parent.getObjectByName(name);
  if (!o) throw new TypeError(`the tipping trailer has no ${name}`);
  return o;
}

export const DEFAULT_TIP_TRAILER_PARAMS = {
  drawLength: TIP_TRAILER_SPEC.drawLength, // metres from the hitch ring to the axle
  hitchRange: 1, // how close the puller's hitch has to be to the ring to hook on
  wheelTrack: 1.34, // metres between the wheels, for the roll
  springRate: 170, // the tub on its springs, per second squared: stiffer than the bale trailer's, it's lighter and bounces more
  springDamping: 6,
  yawSmoothing: 6,
  quadBack: 1.25, // a quad's hitch, metres behind its origin
  quadHitchHeight: 0.48, // and above the ground
  tractorBack: 1.5, // the tractor's drawbar pin
  tipOutSeconds: 0.55, // things tipped out of the tub fly this long
};

export const TIP_TRAILER_PARAM_RANGES = {
  drawLength: [1, 3, 0.05],
  hitchRange: [0.3, 3, 0.05],
  wheelTrack: [0.8, 2.5, 0.05],
  springRate: [20, 400, 5],
  springDamping: [1, 30, 0.5],
  yawSmoothing: [1, 30, 0.5],
  quadBack: [0.8, 2, 0.05],
  quadHitchHeight: [0.2, 0.8, 0.02],
  tractorBack: [1, 2.5, 0.05],
  tipOutSeconds: [0.2, 2, 0.05],
};

// The tub is hand-tipped, so the ram is quicker than the UTV's.
export const DEFAULT_TIP_BED_PARAMS = { ...DEFAULT_UTV_BED_PARAMS, riseSeconds: 4, lowerSeconds: 3, slideAt: 0.5 };

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Whether a quad can pull it: the tractor, or a quad with a rear rack (its mug anchor is where the rack is). */
export function canTow(quad: { tractor?: unknown; mugAnchor?: unknown; towHitch?: unknown }): boolean {
  return !!(quad.tractor || quad.mugAnchor || quad.towHitch);
}

type TipTrailerParams = typeof DEFAULT_TIP_TRAILER_PARAMS;
type TipBedParams = typeof DEFAULT_TIP_BED_PARAMS;

/**
 * The little tipping trailer in the yard: its model, its motion (vehicle/trailer.ts), its tub (the UTV's tipping logic in utvBed.js) and
 * what's in it. Not a physics body: it follows the hitch, so it can't flip a quad or be driven into. The same face as the bale trailer
 * and the UTV's seats (`model`, `motion`, `slots`, `standPoint`, `freeSlot`) so a girl can climb in and sit (npc/companionHayRide.ts).
 */
/** Typed by what pulls it, so the game reads its puller as its own quad. */
export class TipTrailer<Q extends TrailerPuller = TrailerPuller> {
  declare scene: THREE.Object3D;
  declare world: SmallTrailerWorld;
  declare p: TipTrailerParams;
  declare model: THREE.Group;
  declare body: THREE.Object3D;
  declare tub: THREE.Object3D;
  declare motion: TrailerMotion;
  declare bed: UtvBed;
  declare hitched: boolean;
  declare puller: Q | null;
  declare signedSpeed: number;
  declare slots: { tub: TubSlot };
  declare anchors: THREE.Object3D[];
  declare wheels: THREE.Object3D[];
  declare coat: TrailerCoat;
  declare coatAt: THREE.Vector3;
  declare proxy: THREE.Mesh;
  declare flying: Flying[];
  declare random: () => number;
  declare wood: WoodLoad<TubWood>;
  declare obstacle?: TrailerObstacle;

  constructor({ scene, world, params = { ...DEFAULT_TIP_TRAILER_PARAMS }, bedParams = { ...DEFAULT_TIP_BED_PARAMS }, random }: {
    scene: THREE.Object3D;
    world: SmallTrailerWorld;
    params?: TipTrailerParams;
    bedParams?: TipBedParams;
    random: () => number; // where what it tips out lands
  }) {
    this.scene = scene;
    this.random = random;
    this.world = world;
    this.p = params;
    this.model = buildTipTrailerModel();
    scene.add(this.model);
    this.body = need(this.model, 'body');
    this.tub = need(this.model, 'tub');
    this.motion = new TrailerMotion(params);
    this.bed = new UtvBed(bedParams);
    this.hitched = false;
    this.puller = null; // the Quad pulling it
    this.signedSpeed = 0;
    this.slots = { tub: { name: 'tub', side: 1, anchor: this.tub.getObjectByName('seat'), girl: null, lift: 0.7 } };
    this.anchors = CARGO_SPOTS.map((_, i) => need(this.tub, `cargo${i}`));
    this.wheels = ['wheelLeft', 'wheelRight'].map((n) => need(need(this.model, n), 'spin'));
    this.coat = new TrailerCoat(this.model, ['wheelLeft', 'wheelRight'].map((n) => need(this.model, n)), 0.35); // mud and wear
    this.coatAt = new THREE.Vector3();
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 1.8), new THREE.MeshBasicMaterial({ visible: false })); // to look at the tub
    this.proxy.position.set(0, TIP_TRAILER_SPEC.floorY + 0.25, -0.15);
    this.model.add(this.proxy);
    this.flying = []; // things tipped out: { item, from, to, yaw, t }
    this.wood = new WoodLoad(WOOD_FLOORS.tub); // rounds and logs lying in the tub (items/woodLoad.ts), children of the tub so they tip with it
  }

  ground = (x: number, z: number): number => this.world.groundHeightAt(x, z); // the drawn ground its wheels roll on, off the 1 m grid (#1782)

  /** Gives it a box the girls' probes can hit (vehicle/trailerObstacle.ts). */
  addObstacle(physics: R.World, RAPIER: typeof R): void {
    this.obstacle = new TrailerObstacle({ physics, RAPIER, footprint: TIP_TRAILER_FOOTPRINT });
    this.obstacle.sync(this.motion);
  }

  place(x: number, z: number, yaw: number): void {
    this.motion.place(x, z, yaw, this.ground);
    this.apply();
  }

  /** The hitch of a quad (or the tractor's drawbar pin), on the ground plan, and its height above the ground reference. */
  pinOf(quad: TrailerPuller): { x: number; z: number; y: number } {
    const p = this.p;
    if (quad.towHitch) {
      // A towing jaw of its own (the Tor's or Crag's): where it is, in the world.
      const w = quad.towHitch.getWorldPosition(new THREE.Vector3());
      return { x: w.x, z: w.z, y: w.y - TIP_TRAILER_SPEC.ringHeight };
    }
    const w = quad.tractor
      ? quad.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -p.tractorBack)
      : quad.localToWorld(0, GROUND_OFFSET + p.quadHitchHeight, -p.quadBack);
    return { x: w.x, z: w.z, y: w.y - TIP_TRAILER_SPEC.ringHeight };
  }

  gap(quad: TrailerPuller): number {
    const pin = this.pinOf(quad);
    const ring = this.motion.ring();
    return Math.hypot(pin.x - ring.x, pin.z - ring.z);
  }

  canHitch(quad: TrailerPuller): boolean {
    return !this.hitched && canTow(quad) && this.gap(quad) <= this.p.hitchRange;
  }

  hitch(quad: Q): void {
    this.hitched = true;
    this.puller = quad;
  }

  unhitch(): void {
    if (this.puller) this.puller.towJam = false;
    this.hitched = false;
    this.puller = null;
    this.motion.speed = 0;
    this.motion.omega = 0;
  }

  /** Where she stands to climb in or out, as a world position and the way she faces (toward the tub). */
  standPoint(): { position: THREE.Vector3; facing: number } {
    const p = this.model.localToWorld(new THREE.Vector3(TIP_STAND.x, 0, TIP_STAND.z));
    p.y = this.ground(p.x, p.z);
    const c = this.model.position;
    return { position: p, facing: Math.atan2(c.x - p.x, c.z - p.z) };
  }

  freeSlot(): TubSlot | null {
    return this.slots.tub.girl || this.bed.tip > 0.02 || this.wood.count ? null : this.slots.tub; // she won't sit on the logs
  }

  /** How many girls are in it or on their way. */
  get girlCount(): number {
    return this.slots.tub.girl ? 1 : 0;
  }

  /** The things standing in the tub (anything whose model is still parented to it). */
  get cargo(): TubItem[] {
    return this.anchors.flatMap((a) => a.children).filter((c) => c.userData.cargo).map((c) => c.userData.cargo);
  }

  /** The next free spot in the tub, or null. */
  freeCargoSpot(): number | null {
    const used = new Set(this.cargo.map((i) => i.model.userData.spot));
    const free = CARGO_SPOTS.findIndex((_, i) => !used.has(i));
    return free >= 0 ? free : null;
  }

  /** Stands a held jerry can, the toolbox or the jump leads in the tub, turned along it. Returns whether there was room (and the tub was down). */
  load(item: TubItem): boolean {
    const spot = this.freeCargoSpot();
    if (spot === null || this.bed.tip > 0.02) return false;
    item.putDown(this.model.position, 0); // drops the held state and its camera parent
    this.anchors[spot].add(item.model);
    item.model.position.set(0, 0, 0);
    item.model.rotation.set(0, CARGO_YAWS[item.model.name] ?? CARGO_YAW, 0);
    item.model.userData.spot = spot;
    item.model.userData.cargo = item;
    return true;
  }

  /** Whether this item is standing in the tub. */
  holds(item: TubItem): boolean {
    const parent = item.model.parent;
    return item.model.userData.cargo === item && parent !== null && this.anchors.includes(parent);
  }

  /** Takes it out of the tub's books before it's picked up (the item's own pickUp re-parents the model). */
  release(item: TubItem): void {
    delete item.model.userData.cargo;
    delete item.model.userData.spot;
  }

  /** The tip lever: a note for whoever pulled it when nothing happened. */
  toggleTip(cap = 1): string | null {
    const note = this.bed.toggle(this.hitched ? this.hooked().speed : 0);
    if (!note && this.bed.want) this.bed.cap = cap; // a part-way tilt holds there; the lever again lowers it
    return note;
  }

  /** The puller while it is hitched, which it always has then. */
  hooked(): Q {
    if (!this.puller) throw new TypeError('the tipping trailer is hitched to nothing');
    return this.puller;
  }

  /** Lays a round or a log in the tub (items/woodPieces.ts), on the pile at the back of it. Returns false if the tub is up. */
  loadWood(piece: TubWood): boolean {
    if (this.bed.tip > 0.02) return false;
    this.wood.add(piece);
    for (const [w, spot] of this.wood.spots()) w.putOnTrailer(this.tub, spot);
    return true;
  }

  /** Takes a round or a log out of the tub's books before it's picked up; what lay on it settles. */
  releaseWood(piece: TubWood): boolean {
    if (!this.wood.remove(piece)) return false;
    for (const [w, spot] of this.wood.spots()) w.putOnTrailer(this.tub, spot);
    return true;
  }

  /** The tub is high enough that what's in it slides out: the cans and the toolbox, and the wood in a heap behind. */
  tipOut(): void {
    const yaw = this.model.rotation.y;
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wood = this.wood.pieces;
    this.wood.clear();
    for (const item of [...this.cargo, ...wood]) {
      const from = item.model.getWorldPosition(new THREE.Vector3());
      if (item.tipping) item.tipping();
      else this.release(item);
      this.scene.attach(item.model);
      const to = from.clone().addScaledVector(back, 1.5 + this.random() * 0.5).addScaledVector(side, (this.random() - 0.5) * 0.8);
      to.y = this.ground(to.x, to.z);
      this.flying.push({ item, from, to, yaw: this.random() * Math.PI * 2, t: 0 });
    }
  }

  update(dt: number): void {
    const m = this.motion;
    const before = { x: m.x, z: m.z };
    let pin;
    if (this.hitched) pin = this.pinOf(this.hooked());
    else {
      const ring = m.ring();
      pin = { x: ring.x, z: ring.z, y: this.ground(ring.x, ring.z) };
    }
    m.update(dt, pin, this.ground, this.hitched ? this.hooked().yaw : undefined);
    if (this.puller) this.puller.towJam = this.hitched && m.jammed; // the puller can't reverse any harder into the fold
    this.signedSpeed = dt > 0 ? ((m.x - before.x) * Math.sin(m.yaw) + (m.z - before.z) * Math.cos(m.yaw)) / dt : 0;
    for (const w of this.wheels) w.rotation.x += (this.signedSpeed * dt) / TIP_TRAILER_SPEC.wheelRadius;
    this.coat.update(dt, this.signedSpeed, this.world, this.coatAt);
    this.bed.update(dt, { speed: m.speed, gateDown: false });
    poseTipTrailer(this.model, this.bed);
    if (this.bed.sliding && (this.cargo.length || this.wood.count)) this.tipOut();
    for (const f of this.flying) {
      f.t += dt / this.p.tipOutSeconds;
      const k = Math.min(1, smooth(f.t));
      const mp = f.item.model.position;
      mp.lerpVectors(f.from, f.to, k);
      mp.y += Math.sin(Math.PI * k) * 0.25;
      if (f.t >= 1) f.item.putDown(f.to, f.yaw);
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    this.apply();
  }

  apply(): void {
    const m = this.motion;
    this.model.position.set(m.x, m.y, m.z);
    this.model.rotation.set(-m.pitch, m.yaw, m.roll, 'YXZ');
    this.body.position.y = m.heave;
    this.model.updateMatrixWorld(true);
    this.obstacle?.sync(m);
  }
}
