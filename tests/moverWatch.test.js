import { describe, it, expect } from 'vitest';
import { MoverWatch, lineFor, watchSpot, DEFAULT_MOVER_WATCH_PARAMS } from '../src/npc/moverWatch.ts';
import { OFFER_KINDS } from '../src/npc/chooser.ts';
import { AMY_MOVER_WATCH_LINES, JESS_MOVER_WATCH_LINES } from '../src/npc/moverWatchLines.ts';
import { VOICE_LINES as AMY_LINES } from '../src/npc/voiceLines.ts';
import { JESS_LINES } from '../src/npc/jessLines.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

const delivery = { job: { specId: 'hornet' }, arriving: true };
const collection = { job: { id: 'q3' }, arriving: false };
const girl = (id, over = {}) => ({ id, free: true, near: 10, weight: 1, ...over });

describe('watching the vehicle mover (#1349)', () => {
  it('offers a free girl in the yard the chance to come and watch, and not one busy or elsewhere', () => {
    const w = new MoverWatch(undefined, luck);
    const offers = w.offers({ work: delivery, girls: [girl('amy'), girl('jess', { free: false })] });
    expect(offers.map((o) => o.girl)).toEqual(['amy']);
    expect(offers[0].key).toBe('moverWatch');
    expect(w.offers({ work: delivery, girls: [girl('jess', { near: DEFAULT_MOVER_WATCH_PARAMS.range + 5 })] })).toEqual([]);
    expect(w.offers({ work: null, girls: [girl('amy')] })).toEqual([]);
    expect(OFFER_KINDS.moverWatch.satisfies.purpose).toBeGreaterThan(0);
  });

  it('never starts on its own, and a girl comes once to each job', () => {
    const w = new MoverWatch(undefined, luck);
    expect(w.update(1, { work: delivery, girls: [{ id: 'amy', there: true, staying: true }] })).toEqual([]);
    expect(w.active).toBe(false);
    w.take({ girl: 'amy' }, delivery);
    expect(w.offers({ work: delivery, girls: [girl('amy'), girl('jess')] }).map((o) => o.girl)).toEqual(['jess']);
    expect(w.offers({ work: collection, girls: [girl('amy')] }).map((o) => o.girl)).toEqual(['amy']);
  });

  it('gives her a line for a vehicle arriving and another for one leaving', () => {
    const never = new MoverWatch(undefined, () => 0.99);
    expect(never.take({ girl: 'amy', doubt: 0.5 }, delivery).key).toBe('moverNew');
    const always = new MoverWatch(undefined, () => 0);
    expect(always.take({ girl: 'amy', doubt: 0.5 }, delivery).key).toBe('moverDoubt');
    const going = new MoverWatch(undefined, () => 0);
    expect(going.take({ girl: 'amy', doubt: 1, fond: true }, collection).key).toBe('moverFond');
    expect(going.take({ girl: 'jess', doubt: 1, fond: false }, collection).key).toBe('moverGlad');
    expect([lineFor({ arriving: true }), lineFor({ arriving: false })]).toEqual(['moverNew', 'moverGlad']);
  });

  it('says her line once she is there, and lets her go when the job is done or she is taken off it', () => {
    const w = new MoverWatch(undefined, () => 0.99);
    w.take({ girl: 'amy' }, delivery);
    w.take({ girl: 'jess' }, delivery);
    expect(w.update(1, { work: delivery, girls: [{ id: 'amy', there: false, staying: true }, { id: 'jess', there: false, staying: true }] })).toEqual([]);
    expect(w.update(1, { work: delivery, girls: [{ id: 'amy', there: true, staying: true }, { id: 'jess', there: false, staying: false }] })).toEqual([
      { type: 'say', girl: 'amy', key: 'moverNew' },
      { type: 'done', girl: 'jess' },
    ]);
    expect(w.update(1, { work: delivery, girls: [{ id: 'amy', there: true, staying: true }] })).toEqual([]);
    expect(w.update(1, { work: null, girls: [{ id: 'amy', there: true, staying: true }] })).toEqual([{ type: 'done', girl: 'amy' }]);
    expect(w.active).toBe(false);
  });

  it('stands her clear of the trailer, on the side away from the pump, looking at its tail', () => {
    const p = DEFAULT_MOVER_WATCH_PARAMS;
    const trailer = { x: 0, z: 0, yaw: Math.PI / 2 }; // pointing east, as it stops on the turning circle
    const pump = { x: 2.4, z: 1.4 }; // to its right (south)
    const a = watchSpot(trailer, pump, 0, p);
    const b = watchSpot(trailer, pump, 1, p);
    expect(a.z).toBeCloseTo(-p.aside); // north, its left
    expect(a.x).toBeCloseTo(p.along);
    expect(b.x - a.x).toBeCloseTo(p.apart);
    expect(Math.abs(a.z)).toBeGreaterThan(1 + 1.5); // past the 2 m deck's side and then some
    expect(Math.sin(a.facing)).toBeLessThan(0); // facing back toward the tail (west)
    expect(watchSpot(trailer, { x: 0, z: -3 }, 0, p).z).toBeCloseTo(p.aside); // pump on the left: she goes right
  });

  it('has every line in both girls\' sets', () => {
    for (const key of ['moverNew', 'moverDoubt', 'moverFond', 'moverGlad']) {
      expect(AMY_LINES[key]).toBe(AMY_MOVER_WATCH_LINES[key]);
      expect(JESS_LINES[key]).toBe(JESS_MOVER_WATCH_LINES[key]);
    }
  });
});
