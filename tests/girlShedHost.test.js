// The girl at the compressor or the parts washer in a stand-in game (#328): she finds the vehicle, walks over, does the job on it and Amy
// writes it in her logbook. No Three.js scene and no sound: the stand-in records what the host asks of the game.
import { describe, it, expect } from 'vitest';
import { GirlShedHost, shedSpot } from '../src/npc/girlShedHost.ts';
import { GirlShed, DEFAULT_GIRL_SHED_PARAMS, GIRL_SHED_JOBS } from '../src/npc/girlShed.ts';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.ts';
import { SHED_JOB_FAULT, SHED_JOBS } from '../src/workshop/shedJobs.ts';
import { Faults, DEFAULT_FAULT_PARAMS } from '../src/vehicle/faults.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { Logbook } from '../src/workshop/logbook.ts';
import { Shed } from '../src/farm/shed.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

const FAULT_OF = { pressures: 'tyreCold', ...SHED_JOB_FAULT };

function standIn({ fault, level = 0.6, at = { x: 0, z: 2 }, slip = 0 } = {}) {
  const faults = new Faults({ ...DEFAULT_FAULT_PARAMS }, () => 0.3);
  faults.hasChain = true;
  if (fault) faults.leave(fault, level);
  const unit = { id: 'farm300', name: 'Kestrel Farm 300', engine: { isRunning: false, state: 'off', wear: 0, fouling: 0, params: { strokes: 4 } }, quad: { faults, fuel: { oil: 0 }, tyres: new TyreSet(newTyres(4)), position: { x: at.x, y: 0, z: at.z } } };
  const said = [];
  const held = new Set();
  const amy = {
    character: { id: 'amy' },
    name: 'Amy',
    params: { shedWeight: 1, shedSlip: slip, shedHaste: 1 },
    root: { position: { x: 0, y: 0, z: 0 } },
    fsm: { is: (s) => s === 'idle' },
    availability: () => ({ free: !held.size, why: 'busy' }),
    hold: (k) => held.add(k),
    release: (k) => held.delete(k),
    interrupt: () => {},
    attend: () => {},
    walkTo(p) {
      this.root.position.x = p.x;
      this.root.position.z = p.z;
    },
    voice: { say: (k) => said.push(k) },
  };
  const book = new Logbook();
  const shed = new Shed();
  shed.give('compressor');
  shed.give('washer');
  const toasts = [];
  const favour = [];
  const game = {
    companions: [amy],
    units: [unit],
    shed,
    shedParams: { hoseReach: 13 },
    farm: { day: 3 },
    world: { layout: { shed: { compressor: { x: -8, z: 0, yaw: Math.PI / 2 }, washer: { x: 4, z: -6, yaw: 0 } } }, heightAt: () => 0 },
    bench: { params: DEFAULT_BENCH_PARAMS, isOpen: false, unitInBay: () => null, canBegin: () => true },
    girlBench: { session: null, pending: null },
    notebook: { note: (u, what) => book.write({ quad: 'Farm 300', what }) },
    hud: { toast: (t) => toasts.push(t) },
    favour: { add: (g, n) => favour.push([g, n]) },
    herOn: () => false,
  };
  const host = new GirlShedHost(game, new GirlShed({ ...DEFAULT_GIRL_SHED_PARAMS, startAfter: 0 }, DEFAULT_BENCH_PARAMS, luck));
  return { game, host, unit, amy, book, said, toasts, favour, held };
}

function run(host, seconds = 300) {
  for (let t = 0; t < seconds && (t === 0 || host.shed.active); t += 0.5) host.update(0.5);
}

describe('the girls at the compressor and the parts washer, in the game (#328)', () => {
  it('each job is done on the vehicle and recorded in Amy\'s logbook', () => {
    for (const [piece, kinds] of Object.entries(GIRL_SHED_JOBS)) {
      for (const kind of kinds) {
        const s = standIn({ fault: FAULT_OF[kind] });
        const offer = s.host.offers().find((o) => o.piece === piece);
        expect(offer, kind).toEqual(expect.objectContaining({ girl: 'amy', unit: 'farm300', kind }));
        s.host.take(offer);
        expect(s.held.has('shedWork')).toBe(true);
        expect(s.said[0]).toBe(piece === 'washer' ? 'shedWasherGo' : 'shedCompressorGo');
        run(s.host);
        expect(s.host.shed.active).toBe(false);
        expect(s.unit.quad.faults.started[FAULT_OF[kind]], `${kind} put right`).toBeFalsy();
        expect(s.book.lines().join('\n'), kind).toMatch(/Farm 300/);
        expect(s.book.entries.at(-1).what).toEqual({ kind: 'job', job: kind, botched: false });
        expect(s.book.entries.at(-1).text).toBeTruthy();
        expect(s.toasts.at(-1)).toMatch(/^Amy: /);
        expect(s.said.at(-1)).toBe('shedGirlDone');
        expect(s.held.size, 'let go').toBe(0);
      }
    }
  });

  it('a botched one is written up as not well, and the fault comes back part way', () => {
    const s = standIn({ fault: 'carbGum', slip: 1 });
    s.host.take(s.host.offers()[0]);
    run(s.host);
    expect(s.book.entries.at(-1).text).toMatch(/not well$/);
    expect(s.unit.quad.faults.started.carbGum).toBe(true);
    expect(s.said.at(-1)).toBe('shedGirlBotched');
    expect(s.favour).toEqual([]);
  });

  it('offers nothing for a vehicle out of reach, running, or a piece not in the barn', () => {
    expect(standIn({ fault: 'tyreCold', at: { x: 40, z: 40 } }).host.offers()).toEqual([]);
    const running = standIn({ fault: 'tyreCold' });
    running.unit.engine.isRunning = true;
    expect(running.host.offers()).toEqual([]);
    const none = standIn({ fault: 'carbGum' });
    none.game.shed.take('washer');
    expect(none.host.offers()).toEqual([]);
    expect(none.host.force('amy', 'washer')).toMatch(/no parts washer/);
  });

  it('the panel can send her, and says why not', () => {
    const s = standIn({ fault: 'brakeMud' });
    expect(s.host.force('amy', 'compressor')).toMatch(/nothing parked/);
    expect(s.host.force('amy', 'washer')).toBe('Amy is off to the parts washer');
    expect(s.host.shed.session.kind).toBe('brakeWash');
  });

  it('stands her beside the vehicle with the hose, or in front of the washer', () => {
    const c = shedSpot('compressor', { x: -8, z: 0 }, { x: 0, z: 0, yaw: 0 });
    expect(c.x).toBeCloseTo(-1.4);
    expect(c.z).toBeCloseTo(0);
    // The compressor dead ahead of a long vehicle: she still stands off its flank, not in its bonnet.
    const ahead = shedSpot('compressor', { x: 0, z: 10 }, { x: 0, z: 0, yaw: 0 });
    expect(Math.abs(ahead.x)).toBeCloseTo(1.4);
    expect(ahead.z).toBeCloseTo(0);
    const turned = shedSpot('compressor', { x: -8, z: 0 }, { x: 0, z: 0, yaw: Math.PI / 2 });
    expect(Math.hypot(turned.x, turned.z)).toBeCloseTo(1.4);
    expect(turned.x).toBeCloseTo(0);
    const w = shedSpot('washer', { x: 4, z: -6, yaw: 0 }, { x: 0, z: 0 });
    expect(w).toEqual(expect.objectContaining({ x: 4 }));
    expect(w.z).toBeCloseTo(-5.2);
    expect(Object.keys(SHED_JOBS)).toContain('pressures');
  });
});
