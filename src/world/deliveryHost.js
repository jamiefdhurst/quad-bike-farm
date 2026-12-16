// The vehicle mover in the running game (#1347; farm/delivery.ts has the rules, world/deliveryRoute.js the way she comes). At the hour dealt when you bought
// something, she sets off up the lane in her pickup (drawn by the traffic view, as every visitor's vehicle is) towing the tilt-bed trailer drawn here, with the
// vehicle itself strapped on it: built from the bought record then (farm/deliveryJoin.ts) and held on the deck (`quad.pinned`, as the bale trailer holds a quad).
// She turns on the yard's turning circle, gets out to the tilt pump, the straps come off, the bed tips back and the vehicle rolls down onto the yard, where it
// is let go and joins the farm (farm/deliveryJoin.ts). The bed comes level and she drives away the way she came. TrafficHost builds it and calls update(); the
// debug panel and the console call bring().

import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { Visit, VISITOR_KINDS } from './traffic.js';
import { planDelivery, RIG } from './deliveryRoute.js';
import { LORRY_PLAN, fromPlan } from './layout.js';
import { PLANT_TRAILER } from '../vehicle/plantTrailerModel.js';
import { MoverRig } from './moverRig.js';
import { SHARED_WHEELS } from '../vehicle/quadPhysics.js';
import { colourName, boughtLabel } from '../farm/classifieds.ts';
import { buildDelivery, joinDelivered } from '../farm/deliveryJoin.ts';
import { boughtLookKey } from '../vehicle/looksAhead.js';
import { DEFAULT_DELIVERY_PARAMS, DELIVERY_PARAM_RANGES, dealDelivery, dueText, towTrailer, bedSurface, tiltToGround, standOn, Unloading, deckPlace } from '../farm/delivery.ts';

export const LOOP_RADIUS = 8; // m: the circle she drives round inside the 25 m one kept clear, the pickup's front corner sweeping about 9.4 m from its middle
export const FAR = 40; // m: you further than this from the yard are told by a toast that it has come
export const BED = { deckY: PLANT_TRAILER.deckY, rear: PLANT_TRAILER.deckRear, front: PLANT_TRAILER.deckFront, pivot: PLANT_TRAILER.pivot };

/** A wheel's tyre radius: the shared quads' layout leaves it to SHARED_WHEELS (vehicle/quadPhysics.js), so a regular quad's is that. */
const tyre = (w) => w.radius ?? SHARED_WHEELS.radius;

/** A vehicle's wheels in its own frame, scaled: how far its axles are either side of their middle, where that middle is, and its biggest tyre. */
export function wheelSpan(quad) {
  const s = quad.scale ?? 1;
  const zs = quad.layout.wheels.map((w) => w.z * s);
  const lo = Math.min(...zs);
  const hi = Math.max(...zs);
  return { half: Math.max(0.3, (hi - lo) / 2), mid: (hi + lo) / 2, radius: Math.max(...quad.layout.wheels.map((w) => tyre(w) * s)) };
}

export class DeliveryHost {
  /** `build` and `join` make the vehicle and hand it to the farm (farm/deliveryJoin.ts); a test gives stand-ins. */
  constructor(game, traffic, { build = (record, spawn) => buildDelivery(game, record, spawn), join = (unit, record) => joinDelivered(game, unit, record), params = null } = {}) {
    this.g = game;
    this.t = traffic;
    this.build = build;
    this.join = join;
    this.params = params ?? { ...DEFAULT_DELIVERY_PARAMS }; // a collection (collectionHost.js) shares the delivery's, tuned once
    if (!params) registerTuning(TUNE.world, 'Vehicle mover', this.params, DELIVERY_PARAM_RANGES);
    this.random = createRandom(game.seed ^ 0xde11);
    this.visit = null;
    this.record = null; // the bought record she is bringing
    this.unit = null; // and the vehicle itself, on her trailer
    this.state = 'away'; // away, coming, stopped, unloading, leaving
    this.model = null; // the trailer, in a group named 'transporter'
    this.trailer = null; // its pose: { x, z, yaw }, the middle of its axles
    this.straps = null;
    this.unloading = null;
    this.deckZ = 0; // where the vehicle's wheels' middle stands along the deck
    const [x, z] = fromPlan(LORRY_PLAN.circle.at);
    this.circle = { x, z, r: LOOP_RADIUS };
  }

  /** The hour the mover brings something bought now: later today, or null for tomorrow morning (farm/delivery.ts). */
  dealDue() {
    return dealDelivery(this.random, this.g.daylight?.hour ?? 12, this.params);
  }

  /** What the toast says when you buy (`record` the bought one): when she will bring it, or that it comes in the morning. */
  promise(record) {
    return Number.isFinite(record?.due) ? `The mover will bring it ${dueText(record.due)}` : 'It will be here in the morning';
  }

  /** What the panel and the console show: on her way, due at an hour, or nothing coming. */
  get status() {
    if (this.record) return `${this.state}: the ${colourName(this.record.colour)} ${this.label(this.record)}`;
    const next = this.g.market.onTheWay(this.g.farm?.day ?? 1)[0];
    return next ? `due at ${next.due.toFixed(2)}: the ${colourName(next.colour)} ${this.label(next)}` : 'nothing on its way';
  }

  label(record) {
    const spec = this.g.specsById?.[record.specId];
    return spec ? boughtLabel(spec) : record.specId;
  }

  update(dt, ctx) {
    const g = this.g;
    const hour = g.daylight?.hour ?? 12;
    if (!this.visit && !ctx.holdVisits && !this.otherOut()) {
      const next = g.market.onTheWay(g.farm?.day ?? 1)[0];
      if (next && hour >= next.due) this.call(next);
    }
    if (!this.visit) return;
    for (const e of this.visit.update(dt, { ...ctx, stayOver: !!this.unloading?.done })) this.onEvent(e);
    if (this.unloading && !this.unloading.done) for (const e of this.unloading.update(dt)) this.onUnload(e);
    this.pose();
  }

  /** The mover is out on the other job (a collection, world/collectionHost.js, or a delivery): she does one at a time. */
  otherOut() {
    return [this.t.mover, this.t.collector].some((h) => h && h !== this && h.visit);
  }

  /**
   * The panel's and the console's "bring it now": the next thing bought today that has not come (one dealt for the morning too) is due now, and she sets off up
   * the lane with it. Returns what happened, for the console.
   */
  bring() {
    if (this.visit) return `the mover is already out (${this.state})`;
    const day = this.g.farm?.day ?? 1;
    const next = this.g.market.onTheWay(day)[0] ?? this.g.market.bought.find((b) => b.boughtDay === day && !Number.isFinite(b.deliveredDay));
    if (!next) return 'nothing bought today is on its way: buy one first (farm.buy <model>)';
    next.due = this.g.daylight?.hour ?? 12;
    if (!this.loaded(next)) return `the ${colourName(next.colour)} ${this.label(next)} is being got ready behind a card: she sets off with it once the game has been paused (#1801)`;
    return this.call(next) ? `the mover is coming up the lane with the ${colourName(next.colour)} ${this.label(next)}` : 'she could not set off';
  }

  /**
   * Whether what she brings is built: its look is made behind a card (vehicle/looksAhead.js, #1801), never in a frame of play, so one bought where no
   * card has been up since (the console's buy) waits for one. A game without the store (a test's stand-in) is always ready.
   */
  loaded(record) {
    return !this.g.looksAhead || this.g.looksAhead.ready(boughtLookKey(record));
  }

  /**
   * Sets her off up the lane now with `record` (the debug panel's and the console's "bring it now" take the next on its way and say it is due now). Returns false
   * if she is already out or there is nothing to bring.
   */
  call(record = this.g.market.onTheWay(this.g.farm?.day ?? 1)[0]) {
    if (this.visit || !record || !this.loaded(record)) return false;
    const g = this.g;
    const places = this.t.places;
    const from = this.random() < 0.5 ? 1 : -1;
    const steps = planDelivery({ places, circle: this.circle, from, farmSpeed: this.t.params.farmSpeed });
    const spec = VISITOR_KINDS.mover;
    this.visit = new Visit({ kind: 'mover', places, from, to: from, leaveOpen: false, params: this.t.params, colour: spec.colour, reg: spec.regs[0], steps });
    this.visit.drive.radius = 5; // the pickup and trailer turn wider than a van
    const d = this.visit.drive;
    this.unit = this.build(record, { x: d.x, z: d.z, yaw: d.yaw, where: 'on the mover\'s trailer' });
    if (!this.unit) {
      this.visit = null;
      delete record.due; // nothing to bring (its model has gone): it is not tried again every frame, and the next load leaves it out as before
      return false;
    }
    this.record = record;
    this.state = 'coming';
    this.buildTrailer();
    this.trailer = { x: d.x - Math.sin(d.yaw) * (RIG.ball + RIG.drawbar), z: d.z - Math.cos(d.yaw) * (RIG.ball + RIG.drawbar), yaw: d.yaw };
    this.unit.quad.pinned = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    this.pose();
    this.t.lastEvent = `the mover is coming with the ${this.label(record)}`;
    return true;
  }

  /**
   * The trailer, with the vehicle's straps over its wheels and the winch's rope on its front: the one trailer, built behind the start card (start/buildAhead.js)
   * and refitted to this load, so nothing is built as she sets off (#1801). A test's stand-in game, which builds nothing ahead, has it built here.
   */
  buildTrailer() {
    const span = wheelSpan(this.unit.quad);
    this.span = span;
    this.deckZ = deckPlace({ rear: BED.rear, front: BED.front, winch: PLANT_TRAILER.winchZ }, span.half, span.radius);
    const rig = (this.g.moverRig ??= new MoverRig());
    rig.group.userData.borrowed?.(); // the transporter scene's, taken back
    const s = this.unit.quad.scale ?? 1;
    const wheels = this.unit.quad.layout.wheels.map((w) => ({ name: w.name, x: w.x * s, z: this.deckZ + w.z * s - span.mid, radius: tyre(w) * s }));
    rig.fit(wheels, this.deckZ + span.half + span.radius + 0.25, Math.min(0.4, span.radius * 1.1));
    this.model = rig.group;
    this.bed = rig.bed;
    this.straps = rig.straps;
    this.g.scene.add(rig.group);
  }

  /** The trailer behind the pickup, and the vehicle where it stands on the bed or behind it. */
  pose() {
    const d = this.visit?.drive;
    if (!d || !this.model) return;
    const world = this.g.world;
    const hitch = { x: d.x - Math.sin(d.yaw) * RIG.ball, z: d.z - Math.cos(d.yaw) * RIG.ball };
    this.trailer = towTrailer(this.trailer, hitch, RIG.drawbar);
    const t = this.trailer;
    const y = world.groundHeightAt(t.x, t.z);
    const ahead = world.groundHeightAt(hitch.x, hitch.z);
    this.model.position.set(t.x, y, t.z);
    this.model.rotation.set(-Math.atan2(ahead - y, RIG.drawbar), t.yaw, 0, 'YXZ');
    const angle = this.unloading?.angle ?? 0;
    this.bed.rotation.x = -angle;
    this.model.updateMatrixWorld(true);
    if (this.unit?.quad.pinned) this.placeVehicle(angle);
  }

  /** The vehicle where it stands on the bed (tipped back by `angle`) or behind it. */
  placeVehicle(angle) {
    const q = this.unit.quad;
    const at = standOn(bedSurface(BED, angle), this.unloading?.z ?? this.deckZ, this.span.half, this.span.mid);
    const lift = -q.groundOffset * (q.scale ?? 1) - (q.layout.spawnSag ?? 0) + 0.02; // its chassis' origin over the ground its tyres stand on
    const local = new THREE.Vector3(0, at.y + Math.cos(at.pitch) * lift, at.z - Math.sin(at.pitch) * lift);
    q.pinned.pos.copy(this.model.localToWorld(local));
    q.pinned.quat.copy(this.model.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -at.pitch));
  }

  onEvent(e) {
    const g = this.g;
    if (e.type === 'arrived') {
      this.state = 'stopped';
      this.t.lastEvent = 'the mover has stopped on the turning circle';
      g.notice?.('traffic', { x: e.x, y: g.world.groundHeightAt(e.x, e.z) + 1, z: e.z }, { key: 'visitor', strength: 1 });
    } else if (e.type === 'unload') {
      this.state = 'unloading';
      const tailZ = BED.rear;
      this.unloading = new Unloading({ from: this.deckZ, to: tailZ - this.span.half - this.span.radius - this.params.clearBehind, tilt: tiltToGround(BED), params: this.params });
      this.t.lastEvent = 'the mover is unstrapping it';
    } else if (e.type === 'unloaded') {
      this.state = 'leaving';
      this.t.lastEvent = 'the mover is leaving';
    } else if (e.type === 'done') {
      this.tearDown();
      this.t.lastEvent = 'the mover has gone';
    }
  }

  onUnload(e) {
    const g = this.g;
    if (e === 'unstrapped') {
      if (this.straps) this.straps.visible = false; // the trailer's own, off until the next load (world/moverRig.js)
      this.straps = null;
    } else if (e === 'down') this.handOver();
  }

  /** The vehicle is on the yard: let go, and it joins the farm. */
  handOver() {
    const unit = this.unit;
    const record = this.record;
    if (!unit) return;
    this.pose();
    unit.quad.physics.pin(unit.quad.pinned.pos, unit.quad.pinned.quat); // put its body where it is drawn now, in case no physics step has run since
    unit.quad.pinned = null;
    this.join(unit, record);
    this.unit = null;
    const you = this.g.player.position;
    if (Math.hypot(you.x - this.circle.x, you.z - this.circle.z) > FAR) this.g.hud.toast(`The mover has left the ${colourName(record.colour)} ${this.label(record)} on the yard`, 3);
    this.t.lastEvent = `the ${this.label(record)} is on the farm`;
  }

  /** She has gone: the trailer goes too, and anything still on it is left for the morning's load (it never is, unless the day ended first). */
  tearDown() {
    this.model?.removeFromParent(); // the one trailer, kept for the next visit (world/moverRig.js)
    this.model = null;
    this.straps = null;
    this.visit = null;
    this.record = null;
    this.unloading = null;
    this.state = 'away';
  }
}
