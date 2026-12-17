// A girl at the compressor or the parts washer in the running game (#328; npc/girlShed.ts has the rules). It finds a vehicle parked near
// each piece that wants a job there, walks a girl who chose it to her spot (beside the vehicle with the hose, or at the washer's tank), holds
// her there, finishes the job on the vehicle as the bench does and has Amy write it in her logbook. The minds host (npc/mindsHost.js) builds
// it, asks it for offers and calls update() each frame inside its own frame guard (game.js is at its ceiling).

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { finishJob } from '../workshop/benchJobs.ts';
import { DEFAULT_SHED_PARAMS } from '../farm/shed.ts';
import { GirlShed, GIRL_SHED_PARAM_RANGES, pickShedJob } from './girlShed.ts';

const HOLD = 'shedWork';
export const PIECE_NAME = { compressor: 'compressor', washer: 'parts washer' };

/**
 * Where she stands: off the vehicle's side nearest the compressor with the hose, `side` metres from its middle (clear of a Tor's or a tractor's
 * flank too), or in front of the washer's tank. `vehicle`: { x, z, yaw }, forward +Z turned by yaw. Heading as atan2(dx, dz).
 */
export function shedSpot(piece, at, vehicle, side = 1.4) {
  if (piece === 'washer') {
    const x = at.x + Math.sin(at.yaw ?? 0) * 0.8;
    const z = at.z + Math.cos(at.yaw ?? 0) * 0.8;
    return { x, z, yaw: Math.atan2(at.x - x, at.z - z) };
  }
  const sx = Math.cos(vehicle.yaw ?? 0); // the vehicle's right-hand side
  const sz = -Math.sin(vehicle.yaw ?? 0);
  const way = (at.x - vehicle.x) * sx + (at.z - vehicle.z) * sz >= 0 ? 1 : -1;
  const x = vehicle.x + sx * way * side;
  const z = vehicle.z + sz * way * side;
  return { x, z, yaw: Math.atan2(vehicle.x - x, vehicle.z - z) };
}

export class GirlShedHost {
  constructor(game, shed = new GirlShed(undefined, game.bench?.params ?? {})) {
    this.g = game;
    this.shed = shed;
    registerTuning(TUNE.items, 'Girl at the compressor and washer', shed.p, GIRL_SHED_PARAM_RANGES);
  }

  girl(id) {
    return this.g.companions.find((c) => c.character.id === id);
  }

  pieceAt(piece) {
    return this.g.world.layout.shed[piece];
  }

  /** Whether the piece is standing in the barn today. */
  have(piece) {
    return this.g.shed.has(piece, this.g.farm.day);
  }

  /** Whether this vehicle is parked near the piece, off and left alone: one she could work on. */
  parked(unit, piece) {
    const g = this.g;
    const q = unit.quad;
    if (!q || unit.barnFind || unit.engine.isRunning || unit.engine.state === 'cranking' || q.rider || q.driver || g.herOn?.(q)) return false;
    if (g.bench.isOpen && g.bench.unitInBay?.() === unit) return false;
    const gb = g.girlBench;
    if (gb?.session?.unit === unit.id || gb?.pending?.unit === unit.id) return false;
    const at = this.pieceAt(piece);
    return Math.hypot(q.position.x - at.x, q.position.z - at.z) <= (g.shedParams?.hoseReach ?? DEFAULT_SHED_PARAMS.hoseReach);
  }

  /** The first vehicle near the piece wanting a job there: { unit, kind }, or null. */
  jobFor(piece) {
    if (!this.have(piece)) return null;
    for (const unit of this.g.units) {
      if (!unit.quad?.faults || !this.parked(unit, piece)) continue;
      const kind = pickShedJob(piece, unit.quad.faults, (k) => this.g.bench.canBegin(k, unit), this.shed.p.minLevel);
      if (kind) return { unit: unit.id, kind };
    }
    return null;
  }

  context() {
    const jobs = { compressor: this.jobFor('compressor'), washer: this.jobFor('washer') };
    const girls = this.g.companions.map((c) => {
      const d = (piece) => Math.hypot(c.root.position.x - this.pieceAt(piece).x, c.root.position.z - this.pieceAt(piece).z);
      return { id: c.character.id, free: c.availability().free, distance: { compressor: d('compressor'), washer: d('washer') }, weight: c.params.shedWeight ?? 0, slip: c.params.shedSlip ?? 0, haste: c.params.shedHaste ?? 1 };
    });
    return { jobs, girls };
  }

  offers() {
    return this.shed.offers(this.context());
  }

  take(o) {
    return this.handle(this.shed.take(o));
  }

  /** The panel's and the console's way of sending her to a piece. Returns what happened, for a toast. */
  force(id, piece) {
    const c = this.girl(id);
    if (!c) return 'no such girl';
    const a = c.availability({ asked: true });
    if (!a.free) return `${c.name} is busy (${a.why})`;
    if (this.shed.active) return `${this.shed.girl} is at the ${PIECE_NAME[this.shed.session.piece]} already`;
    if (!this.have(piece)) return `there is no ${PIECE_NAME[piece]} in the barn`;
    const job = this.jobFor(piece);
    if (!job) return `nothing parked by the ${PIECE_NAME[piece]} needs it`;
    c.interrupt();
    this.handle(this.shed.begin(id, piece, job.unit, job.kind, 'asked', { slip: c.params.shedSlip ?? 0, haste: c.params.shedHaste ?? 1 }));
    return `${c.name} is off to the ${PIECE_NAME[piece]}`;
  }

  unitOf(id) {
    return this.g.units.find((u) => u.id === id);
  }

  spot() {
    const s = this.shed.session;
    const unit = s && this.unitOf(s.unit);
    const q = unit?.quad;
    return q ? shedSpot(s.piece, this.pieceAt(s.piece), { x: q.position.x, z: q.position.z, yaw: q.yaw ?? 0 }, this.shed.p.sideClear) : null;
  }

  update(dt) {
    const s = this.shed.session;
    const c = s && this.girl(s.girl);
    const unit = s && this.unitOf(s.unit);
    const spot = this.spot();
    const unitOk = !!unit && this.have(s.piece) && this.parked(unit, s.piece);
    const there = !!c && !!spot && c.fsm.is('idle') && Math.hypot(c.root.position.x - spot.x, c.root.position.z - spot.z) < 0.9;
    if (c && s.phase === 'working' && unitOk) {
      c.benchAt = spot; // stood at it: she faces it and doesn't turn round to look about (companion.freeToTurn)
      const at = s.piece === 'washer' ? this.pieceAt('washer') : unit.quad.position;
      c.attend({ x: at.x, y: (at.y ?? 0) + (s.piece === 'washer' ? 0.9 : 0.4), z: at.z }, { weight: 4 });
    }
    for (const e of this.shed.update(dt, { girl: c ? { there } : null, unitOk })) this.handle(e);
  }

  /** Acts on what the module says: she walks over, speaks, finishes the job on the vehicle and Amy writes it up. */
  handle(e) {
    if (!e) return false;
    const g = this.g;
    const c = this.girl(e.girl);
    if (!c) {
      this.shed.cancel();
      return false;
    }
    const unit = e.unit && this.unitOf(e.unit);
    if (e.type === 'go') {
      c.hold(HOLD, `at the ${PIECE_NAME[e.piece]}`);
      c.voice.say(e.piece === 'washer' ? 'shedWasherGo' : 'shedCompressorGo', { force: true });
      const s = this.spot();
      if (s) c.walkTo(new THREE.Vector3(s.x, g.world.heightAt(s.x, s.z), s.z), s.yaw);
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'finish' && unit) {
      const q = unit.quad;
      g.hud.toast(`${c.name}: ${finishJob(e.job, { engine: unit.engine, faults: q.faults, fuel: q.fuel, tyres: q.tyres, sump: q.sump }, g.bench.params)}`);
      g.notebook.note(unit, { kind: 'job', job: e.kind, botched: e.botched }, { saw: true });
      c.voice.say(e.botched ? 'shedGirlBotched' : 'shedGirlDone', { force: true });
      if (!e.botched) g.favour.add(e.girl, this.shed.p.favourDone);
    } else if (e.type === 'end') {
      c.release(HOLD);
      c.benchAt = null;
    }
    return true;
  }
}

