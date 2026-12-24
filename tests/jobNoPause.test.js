import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { cardOnLock, overlayPauses } from '../src/core/pause.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { drawsSomething } from '../src/workshop/partReach.ts';
import { vehiclesFor } from './helpers/partReach.js';
import { playStandIn, readyFor, frame } from './helpers/playByHand.js';

// Starting or leaving a job by hand never pauses the game (#2185). The bench's menu let the pointer go, and as a job began from it the menu
// put the card back before the browser had given the pointer back, a frame or two later: for those frames the card was up, the farm stood
// still and the sound was stopped and started again. Played in #2125's stand-in game with the real bench, the game's own rule for when the
// card pauses (overlayPauses) and for what the pointer's coming and going does to it (cardOnLock), and a browser that gives the pointer back
// only when told to.

let farm300;
beforeAll(async () => {
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
  [farm300] = await vehiclesFor(['farm300']);
});

/** The page's class list, as much of it as the bench and the pause rule use. */
function classList(...names) {
  const set = new Set(names);
  return {
    add: (n) => set.add(n),
    remove: (n) => set.delete(n),
    toggle: (n, on) => (on ? set.add(n) : set.delete(n), on),
    contains: (n) => set.has(n),
    [Symbol.iterator]: () => set.values(),
  };
}

/**
 * The stand-in game of `s` given the page round it: the card (playing, so put away), the browser's pointer (held, and given back only when
 * `give` is called), and a frame that pauses as Game.frame does (`setPaused(isPaused())`, which tells the audio hub every frame).
 */
function withPage(s) {
  const overlay = { classList: classList('hidden'), style: { display: '' } };
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: (id) => (id === 'overlay' ? overlay : null), body: { classList: classList() } });
  const lockChange = (locked) => {
    input.pointerLocked = locked;
    cardOnLock(overlay.classList, locked); // game.ts start's lockchange
  };
  const input = {
    ...s.game.input,
    pointerLocked: true,
    asked: [],
    exitPointerLock() { if (this.pointerLocked) lockChange(false); },
    requestPointerLock() { return this.pointerLocked ? Promise.resolve(true) : new Promise((done) => this.asked.push(done)); },
  };
  s.game.input = input;
  s.bench.el = { style: {} };
  delete s.bench.close; // the stand-in's own, which only forgets the vehicle: the bench's real one here
  const told = [];
  s.game.audioHub.setPaused = vi.fn((on) => told.push(on));
  const tick = () => {
    frame(s);
    const paused = overlayPauses(overlay.classList, overlay.style.display);
    s.game.audioHub.setPaused(paused);
    return paused;
  };
  /** The browser answers the request: the pointer given (or refused), then what was waiting on it runs. */
  const answer = async (given) => {
    if (given) lockChange(true);
    for (const done of input.asked.splice(0)) done(given);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { overlay, input, told, tick, answer };
}

/** The frames from now on, as many as `n`: whether any of them was paused. */
const anyPaused = (tick, n) => Array.from({ length: n }, tick).some(Boolean);

describe('starting and leaving a job by hand (#2185)', () => {
  it('at the bench: from the menu shutting to the job, and from its end on, the game is never paused nor the sound stopped', async () => {
    const s = playStandIn(farm300);
    const p = withPage(s);
    readyFor(s, 'plug');
    s.bench.unit = s.unit;
    s.bench.reveal(); // the menu open on it, as E on the bench does: the pointer let go, the card kept away
    expect(p.input.pointerLocked).toBe(false);
    expect(anyPaused(p.tick, 5), 'paused with the menu open').toBe(false);
    s.bench.begin('plug'); // E on its row: the menu shuts and the job by hand starts
    expect(s.host.active, 'the plug job by hand is on').toBe(true);
    expect(p.input.asked.length, 'the pointer asked for back').toBe(1);
    expect(anyPaused(p.tick, 4), 'paused while the browser gives the pointer back').toBe(false);
    await p.answer(true);
    expect(anyPaused(p.tick, 10), 'paused once it has').toBe(false);
    expect([...p.overlay.classList], 'the card put away as in play').toEqual(['hidden']);
    s.host.stop(); // the job's end: done, or B looking at the vehicle
    expect(anyPaused(p.tick, 10), 'paused after the job').toBe(false);
    expect(p.told.length).toBeGreaterThan(20);
    expect(p.told.filter(Boolean), 'the audio hub told to stop').toEqual([]);
  });

  it('at the bench with the engine running (#2122): the idle set by hand starts and stops with the sound going on and the engine untouched', async () => {
    const s = playStandIn(farm300);
    const p = withPage(s);
    readyFor(s, 'idleUp');
    s.unit.engine.isRunning = true;
    const touched = [];
    s.unit.audio = new Proxy(s.unit.audio, { set: (o, k, v) => (touched.push(String(k)), Reflect.set(o, k, v)), get: (o, k) => (touched.push(String(k)), Reflect.get(o, k)) });
    s.bench.unit = s.unit;
    s.bench.reveal();
    s.bench.begin('idleUp');
    expect(s.host.active, 'the idle job by hand is on').toBe(true);
    expect(anyPaused(p.tick, 4)).toBe(false);
    await p.answer(true);
    expect(anyPaused(p.tick, 10)).toBe(false);
    expect(s.host.active, 'still on, the engine running').toBe(true);
    s.host.stop();
    expect(anyPaused(p.tick, 10)).toBe(false);
    expect(p.told.filter(Boolean), 'the audio hub told to stop').toEqual([]);
    expect(touched, "the engine's own sound read or changed by the job").toEqual([]);
  });

  it('the menu shut with B, and nothing started: the same', async () => {
    const s = playStandIn(farm300);
    const p = withPage(s);
    s.bench.unit = s.unit;
    s.bench.reveal();
    s.bench.close();
    expect(anyPaused(p.tick, 4)).toBe(false);
    await p.answer(true);
    expect(anyPaused(p.tick, 5)).toBe(false);
    expect(p.told.filter(Boolean)).toEqual([]);
  });

  it('the pointer refused: the card comes up to click, as it always has', async () => {
    const s = playStandIn(farm300);
    const p = withPage(s);
    s.bench.unit = s.unit;
    s.bench.reveal();
    s.bench.close();
    await p.answer(false);
    expect(p.tick(), 'paused behind the card').toBe(true);
    expect(p.told.at(-1)).toBe(true);
  });

  it('the menu opened again before the pointer is back keeps the card away', async () => {
    const s = playStandIn(farm300);
    const p = withPage(s);
    s.bench.unit = s.unit;
    s.bench.reveal();
    s.bench.close();
    s.bench.unit = s.unit;
    s.bench.reveal();
    await p.answer(false);
    expect(p.tick()).toBe(false);
    expect(p.overlay.classList.contains('bench')).toBe(true);
  });

  it('in the yard: a job from the open toolbox starts and ends with the game never paused nor the sound stopped', () => {
    const s = playStandIn(farm300, { yard: true });
    const p = withPage(s);
    readyFor(s, null);
    expect(anyPaused(p.tick, 5)).toBe(false);
    const said = s.host.debugYard('farm300', 'plug'); // as E on the plug cap with the box open by it starts it
    expect(s.host.active, said).toBe(true);
    expect(anyPaused(p.tick, 10)).toBe(false);
    s.host.stop();
    expect(anyPaused(p.tick, 10)).toBe(false);
    expect(p.told.filter(Boolean)).toEqual([]);
    expect(p.input.asked, 'the pointer never let go in the yard').toEqual([]);
  });
});

describe("the cutaway's programs asked for behind the card (#2185)", () => {
  it("stands each mesh's see-through copy in, as the cutaway makes it, and puts everything back", () => {
    const s = playStandIn(farm300);
    const model = s.unit.quad.model;
    const pool = s.host.materials;
    const spares = pool.left(new THREE.MeshStandardMaterial());
    const own = new Map();
    model.traverse((o) => o.isMesh && !Array.isArray(o.material) && own.set(o, o.material));
    const kept = new Set([...own.values()].filter((m) => pool.keeps(m) && drawsSomething(m))); // what the cutaway can fade (cutMeshes)
    const done = new Set();
    const rounds = [];
    for (let more = true; more;) {
      const r = s.host.seeThroughStandIns(model, done);
      const seen = [];
      for (const [mesh, was] of own) if (mesh.material !== was) seen.push([mesh.material, was]);
      for (const [copy, was] of seen) {
        expect(copy, 'a copy, not its own').not.toBe(was);
        expect(copy.constructor).toBe(was.constructor);
        expect(copy.transparent && !copy.depthWrite, 'see-through, as xray makes it').toBe(true);
      }
      rounds.push(seen.length);
      r.back?.();
      more = r.more;
      expect(rounds.length).toBeLessThan(10);
    }
    for (const [mesh, was] of own) expect(mesh.material).toBe(was);
    expect(pool.left(new THREE.MeshStandardMaterial()), 'every spare back in the pool').toBe(spares);
    expect(rounds[0]).toBeGreaterThan(20);
    for (const m of kept) expect(done.has(m), `${m.name || m.type} had a stand-in`).toBe(true);
  });
});
