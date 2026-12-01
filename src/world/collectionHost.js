// The vehicle mover collecting something you sold (#1348; farm/collection.js has the rules, farm/collectionJoin.js takes it off the farm). At the hour dealt when
// you sold it she comes up the drive with her empty tilt-bed trailer, turns on the yard's turning circle as she does to deliver (world/deliveryHost.js, which
// this extends for the trailer and its drawing) and gets out. While you sit on it she waits by the trailer and says so; once nobody is on it she walks over,
// drives it back (a tractor, UTV or car, her in the cab) or wheels it back walking beside it (a quad, bike or mower), the bed tips, it is winched up, the bed
// comes level, it is strapped down, and she drives away with it. TrafficHost builds it beside the delivery's host; she does one job at a time.

import * as THREE from 'three';
import { createRandom } from '../core/random.js';
import { Visit, VISITOR_KINDS } from './traffic.js';
import { planDelivery, RIG, deliveryStop } from './deliveryRoute.js';
import { DeliveryHost, BED, FAR } from './deliveryHost.js';
import { tiltToGround, dueText } from '../farm/delivery.js';
import { dealCollection, bringPath, alongPath, Loading, WAIT_LINES } from '../farm/collection.js';
import { holdOn, askOff, releaseCollected, dropCollected, stillHeld } from '../farm/collectionJoin.js';
import { kindOf } from '../vehicle/bigFleet.js';

const PUMP_REACH = 0.3; // m: she is at the tilt pump once this close

export class CollectionHost extends DeliveryHost {
  /** `hold`, `ask`, `release`, `drop` and `find` reach into the game (farm/collectionJoin.js); a test gives stand-ins. */
  constructor(game, traffic, { params, hold = (u) => holdOn(game, u), ask = (u) => askOff(game, u), release = (u) => releaseCollected(game, u), drop = (u) => dropCollected(game, u), find = (id) => game.units.find((u) => u.id === id) } = {}) {
    super(game, traffic, { params, build: () => null, join: () => {} });
    Object.assign(this, { hold, ask, release, drop, find });
    this.random = createRandom(game.seed ^ 0xc011);
    this.job = null; // { id, day, due }: the sale she has come for
    this.phase = null; // wait, fetch, bring, load, loaded
    this.why = null; // what she is waiting for, while she waits
    this.nag = 0;
    this.spilled = null; // the load she dropped out of its back, landing
  }

  /** What in the game still holds `unit`, or null (the smoke test's check that one taken away is gone from everything). */
  stillHeld(unit) {
    return stillHeld(this.g, unit);
  }

  /** The hour she comes for something sold now: later today, or null for the morning. */
  dealDue() {
    return dealCollection(this.random, this.g.daylight?.hour ?? 12, this.params);
  }

  /** What the toast says when you sell. */
  promise(due) {
    return Number.isFinite(due) ? `The mover collects it ${dueText(due)}` : 'It is collected in the morning';
  }

  get status() {
    if (this.job) return `${this.phase ?? this.state}${this.why ? ` (waiting: ${this.why})` : ''}: the ${this.unit?.label ?? this.job.id}`;
    const next = this.g.market.toCollect(this.g.farm?.day ?? 1)[0];
    return next ? `due at ${next.due.toFixed(2)}: the ${this.find(next.id)?.label ?? next.id}` : 'nothing to collect';
  }

  update(dt, ctx) {
    const g = this.g;
    const hour = g.daylight?.hour ?? 12;
    if (!this.visit && !ctx.holdVisits && !this.otherOut()) {
      const next = g.market.toCollect(g.farm?.day ?? 1)[0];
      if (next && hour >= next.due) this.call(next);
    }
    if (this.spilled) {
      this.spilled.update(dt);
      if (!this.spilled.flying?.length) this.spilled = null;
    }
    if (!this.visit) return;
    for (const e of this.visit.update(dt, { ...ctx, stayOver: this.phase === 'loaded' })) this.onEvent(e);
    if (this.phase && this.visit) this.work(dt);
    this.pose();
  }

  /**
   * The panel's and the console's "collect it now": the next thing sold today that she has not taken (one going in the morning too) is due now, and she sets off
   * up the lane for it. Returns what happened, for the console.
   */
  collectNow() {
    if (this.visit) return `the mover is already out (${this.phase ?? this.state})`;
    if (this.otherOut()) return 'the mover is out with a delivery: she comes when it is done';
    const day = this.g.farm?.day ?? 1;
    const next = this.g.market.collections.find((c) => c.day === day);
    if (!next) return 'nothing sold today is waiting to go: sell one first, on the ads board';
    next.due = this.g.daylight?.hour ?? 12;
    return this.call(next) ? `the mover is coming up the lane for the ${this.unit.label}` : 'she could not set off';
  }

  /** Sets her off up the lane now for `job`. False if she is out, or the vehicle is not here (it is dropped from the list). */
  call(job) {
    if (this.visit || !job) return false;
    const unit = this.find(job.id);
    if (!unit || unit.gone || unit.collecting) {
      this.g.market.collected(job.id);
      return false;
    }
    const from = this.random() < 0.5 ? 1 : -1;
    const steps = planDelivery({ places: this.t.places, circle: this.circle, from, farmSpeed: this.t.params.farmSpeed, stay: 'collect', after: 'loaded' });
    const spec = VISITOR_KINDS.mover;
    this.visit = new Visit({ kind: 'mover', places: this.t.places, from, to: from, leaveOpen: false, params: this.t.params, colour: spec.colour, reg: spec.regs[0], steps });
    this.visit.drive.radius = 5;
    const d = this.visit.drive;
    this.job = job;
    this.unit = unit;
    this.record = { specId: unit.model, colour: unit.spec?.bodyColor };
    this.state = 'coming';
    this.phase = null;
    this.why = null;
    this.buildTrailer();
    this.straps.visible = false; // on once it is up
    this.trailer = { x: d.x - Math.sin(d.yaw) * (RIG.ball + RIG.drawbar), z: d.z - Math.cos(d.yaw) * (RIG.ball + RIG.drawbar), yaw: d.yaw };
    this.pose();
    this.t.lastEvent = `the mover is coming for the ${unit.label}`;
    return true;
  }

  onEvent(e) {
    const g = this.g;
    if (e.type === 'arrived') {
      this.state = 'stopped';
      this.t.lastEvent = 'the mover has stopped on the turning circle';
      g.notice?.('traffic', { x: e.x, y: g.world.groundHeightAt(e.x, e.z) + 1, z: e.z }, { key: 'visitor', strength: 1 });
    } else if (e.type === 'collect') {
      this.state = 'collecting';
      this.phase = 'wait';
      this.nag = 0;
    } else if (e.type === 'loaded') {
      this.state = 'leaving';
      this.t.lastEvent = 'the mover is leaving with it';
    } else if (e.type === 'done') {
      this.takenAway();
      this.t.lastEvent = 'the mover has gone';
    }
  }

  /** Behind the tail, on the trailer's line: where its wheels' middle stands before it is winched up, in the trailer's frame (z) and the world. */
  behind() {
    const z = BED.rear - this.span.half - this.span.radius - this.params.clearBehind;
    const t = this.trailer;
    return { z, x: t.x + Math.sin(t.yaw) * z, wz: t.z + Math.cos(t.yaw) * z };
  }

  work(dt) {
    const v = this.visit;
    const d = v.driver;
    const unit = this.unit;
    const q = unit.quad;
    if (this.phase === 'wait') {
      this.why = this.hold(unit);
      if (this.why === 'girl') this.ask(unit);
      if (this.why === 'you') {
        this.nag -= dt;
        if (this.nag <= 0) {
          this.nag = this.params.nagSeconds;
          this.say();
        }
      }
      if (this.why) return;
      const { spilled } = this.release(unit) ?? {};
      this.spilled = spilled ?? null;
      const yaw = q.yaw ?? 0;
      const mid = this.span.mid;
      const here = { x: q.position.x + Math.sin(yaw) * mid, z: q.position.z + Math.cos(yaw) * mid };
      const b = this.behind();
      this.path = bringPath(here, { x: b.x, z: b.wz }, this.trailer.yaw, this.circle);
      this.along = 0;
      this.cab = !!kindOf(unit);
      q.pinned = { pos: q.position.clone(), quat: (q.model?.quaternion ?? new THREE.Quaternion()).clone() };
      this.phase = 'fetch';
      this.t.lastEvent = `the mover is fetching the ${unit.label}`;
    } else if (this.phase === 'fetch') {
      const yaw = alongPath(this.path, 0).yaw;
      const side = this.side(this.path[0], yaw);
      if (v.walkTo(dt, side.x, side.z)) {
        this.phase = 'bring';
        if (this.cab) d.mode = 'hidden'; // in the cab
      }
    } else if (this.phase === 'bring') {
      this.along += (this.cab ? this.params.driveSpeed : this.params.bringSpeed) * dt;
      const p = alongPath(this.path, this.along);
      this.at = p;
      if (!this.cab) {
        const side = this.side(p, p.yaw);
        Object.assign(d, { x: side.x, z: side.z, heading: p.yaw, walking: true });
      }
      if (p.done) {
        this.at = null;
        if (this.cab) Object.assign(d, { mode: 'foot', ...this.side(p, p.yaw), heading: p.yaw });
        this.unloading = new Loading({ from: this.behind().z, to: this.deckZ, tilt: tiltToGround(BED), params: this.params });
        this.phase = 'load';
        this.t.lastEvent = 'the mover is winching it up';
      }
    } else if (this.phase === 'load') {
      const pump = deliveryStop(this.circle).pump;
      if (Math.hypot(d.x - pump.x, d.z - pump.z) > PUMP_REACH) v.walkTo(dt, pump.x, pump.z);
      else d.walking = false;
      for (const e of this.unloading.update(dt)) {
        if (e === 'level') this.straps.visible = true;
        if (e === 'strapped') this.phase = 'loaded';
      }
    }
  }

  /** Beside the vehicle on the driver's side, at `p` facing `yaw`: where she walks to and walks along at. */
  side(p, yaw) {
    const out = this.span.radius + 0.75;
    return { x: p.x - Math.cos(yaw) * out, z: p.z + Math.sin(yaw) * out };
  }

  /** Her line while you sit on it: the words on screen, one she did not say last. */
  say() {
    const options = WAIT_LINES.filter((l) => l !== this.lastLine);
    this.lastLine = options[Math.floor(this.random() * options.length)];
    this.g.hud?.caption?.(this.lastLine, 4);
    this.t.lastEvent = 'the mover is waiting for you to get off';
  }

  /** While she brings it over it stands on the ground where she has got it to; before and after, on the bed (DeliveryHost). */
  placeVehicle(angle) {
    if (!this.at) return super.placeVehicle(angle);
    const q = this.unit.quad;
    const ground = (x, z) => this.g.world.groundHeightAt(x, z);
    const { x, z, yaw } = this.at;
    const h = this.span.half;
    const pitch = Math.atan2(ground(x + Math.sin(yaw) * h, z + Math.cos(yaw) * h) - ground(x - Math.sin(yaw) * h, z - Math.cos(yaw) * h), 2 * h);
    const lift = -q.groundOffset * (q.scale ?? 1) - (q.layout.spawnSag ?? 0) + 0.02;
    const mid = this.span.mid;
    q.pinned.pos.set(x - Math.sin(yaw) * mid, ground(x, z) + lift, z - Math.cos(yaw) * mid);
    q.pinned.quat.setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
  }

  /** She has driven off the farm with it: it goes from the game, and the sale is done. */
  takenAway() {
    const unit = this.unit;
    if (unit) {
      this.drop(unit);
      const you = this.g.player?.position;
      if (you && Math.hypot(you.x - this.circle.x, you.z - this.circle.z) > FAR) this.g.hud?.toast?.(`The mover has collected the ${unit.label}`, 3);
    }
    if (this.job) this.g.market.collected(this.job.id);
    this.g.refreshMarketViews?.();
    this.tearDown();
    this.unit = null;
    this.job = null;
    this.phase = null;
    this.why = null;
    this.at = null;
  }
}
