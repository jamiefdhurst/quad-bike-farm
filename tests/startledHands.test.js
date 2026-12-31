import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { SEATS, HANDS, v, passengers, ride } from './helpers/passenger.js';
import { reactingMethods } from '../src/npc/companionReacting.ts';
import { Companion } from '../src/npc/companion.ts';

// Startled with her hands on the bars, a girl let go of both and threw them up (after #2416); and a passenger still did while she slid along the
// seat with you on it, or while her friend was getting on or off in front of her. Run through the game's own posers.

const START = { force: true, strength: 1.5 };
let vehicles;
beforeAll(async () => { vehicles = await passengers(); }, 120000);

/** Where her hands were, in the seat's space, and how far her head came, at each step of `seconds` of `act`. `whose`: her, or her friend driving. */
function watched(who, id, opts, act, whose = 'her') {
  const out = { hands: [], heads: [] };
  ride(who, vehicles[id], {
    ...opts,
    act: {
      seconds: 0.5, // her hands are at their highest from 0.08 s to 0.4
      ...act,
      each: (all) => {
        const g = whose === 'her' ? all.her : all.front;
        g.root.updateMatrixWorld(true);
        const at = (b) => all.model.worldToLocal(g.rig.bones[b].getWorldPosition(v()));
        out.hands.push(...HANDS.map((h) => at(`${h}Hand`)));
        out.heads.push(at('Head'));
      },
    },
  });
  return out;
}
const moved = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));

describe('a driver startled', () => {
  for (const id of SEATS) {
    for (const who of ['amy', 'jess']) {
      it(`${who} at the bars of the ${id} keeps hold of them, and hunches`, () => {
        const behind = who === 'amy' ? 'jess' : 'amy';
        const sat = watched(behind, id, {}, {}, 'front');
        const f = watched(behind, id, {}, { start: (_, front) => front.react('flinch', START) }, 'front');
        expect(moved(f.hands, sat.hands), 'm her hands moved off the grips').toBeLessThan(0.01);
        expect(moved(f.heads, sat.heads), 'm her head went down').toBeGreaterThan(0.02);
      });
    }
  }
});

describe('a passenger startled as somebody gets on or off in front of her', () => {
  /** Her in `state`, her friend (if any) in `theirs`, sliding from the front seat to the back or sat there. */
  const setUp = (state, theirs) => (c) => {
    c.fsm = { is: (...s) => s.includes(state), data: { to: 'pillion' }, time: 0 };
    if (theirs) {
      c.quad.frontGirl = null; // set only while she drives
      c.others = () => [{ claimedQuad: c.quad, claimedSeat: 'rider', fsm: { is: (...s) => s.includes(theirs) } }];
    }
  };
  for (const id of SEATS) {
    for (const who of ['amy', 'jess']) {
      for (const [how, opts, state, theirs] of [
        ['sliding back with you on', { you: true }, 'shuffling', null],
        ['her friend getting on', {}, 'seated', 'mounting'],
        ['her friend getting on, her side-saddle', { side: 1 }, 'seated', 'mounting'],
      ]) {
        it(`${who} on the ${id}, ${how}: she keeps her hands down`, () => {
          const begin = setUp(state, theirs);
          const sat = watched(who, id, opts, { start: begin });
          const f = watched(who, id, opts, { start: (c) => { begin(c); c.react('flinch', START); } });
          expect(moved(f.hands, sat.hands), 'm her hands moved from where they would have been').toBeLessThan(0.03);
          expect(moved(f.heads, sat.heads), 'm her head came forward').toBeLessThan(0.06);
        });
      }
    }
  }

  it('started with nobody there, she has her hands down again soon after you get on', () => {
    let t = 0;
    const got = (flinch) => watched('amy', 'farm300', { alone: true }, {
      start: (c) => { t = 0; if (flinch) c.react('flinch', START); },
      before: (c, now) => { if (now >= 2 && (t += 1 / 60) > 0.2) c.fsm = { is: (...s) => s.includes('shuffling'), data: {}, time: 0 }, c.quad.rider ??= { lookBack: 0 }; },
    });
    const sat = got(false), f = got(true);
    const off = f.hands.map((p, i) => p.distanceTo(sat.hands[i]));
    const at = (s) => Math.max(...off.slice(Math.round(s * 60) * 2, Math.round(s * 60) * 2 + 2));
    expect(at(0.15), 'm her hands went up').toBeGreaterThan(0.2);
    expect(at(0.45), 'm they were off still').toBeLessThan(0.03);
    const down = off.slice(Math.round(0.15 * 60) * 2); // once they are up: eased down, not there in one frame
    expect(Math.max(...down.slice(2).map((d, i) => Math.abs(d - down[i]))), 'm they went in one frame').toBeLessThan(0.09);
  });
});

describe('who is in front of her, and whether she is at the controls', () => {
  const get = (name, her) => Object.getOwnPropertyDescriptor(Companion.prototype, name).get.call(her);
  const her = (state, o = {}) => {
    const g = { quad: { rider: null, frontGirl: null }, seatKind: 'pillion', fsm: { is: (...s) => s.includes(state), data: {} }, others: () => [], gripReach: 0, ...o };
    for (const k of ['claimedQuad', 'claimedSeat']) Object.defineProperty(g, k, Object.getOwnPropertyDescriptor(Companion.prototype, k));
    return g;
  };
  it('counts you, her friend driving, getting on or getting off, but not one walking to it, on another quad, or nobody', () => {
    expect(get('behindSomeone', her('seated'))).toBe(false);
    expect(get('behindSomeone', her('shuffling'))).toBe(false);
    const g = her('shuffling');
    g.quad.rider = {};
    expect(get('behindSomeone', g)).toBe(true);
    for (const [state, front] of [['mounting', true], ['dismounting', true], ['walking', false]]) {
      const a = her('seated');
      a.others = () => [{ claimedQuad: a.quad, claimedSeat: 'rider', fsm: { is: (...s) => s.includes(state) } }];
      expect(get('behindSomeone', a), state).toBe(front);
      a.others = () => [{ claimedQuad: {}, claimedSeat: 'rider', fsm: { is: (...s) => s.includes(state) } }];
      expect(get('behindSomeone', a), `${state}, another quad`).toBe(false);
    }
  });
  it('is at the controls once her hands are on them, not as she reaches, nor stood up waving for help', () => {
    expect(get('atControls', her('driving', { gripReach: 1 }))).toBe(true);
    expect(get('atControls', her('driving', { gripReach: 0.2 }))).toBe(false);
    expect(get('atControls', her('driving', { gripReach: 1, stranded: {} }))).toBe(false);
    expect(get('atControls', her('dismounting', { gripReach: 1 }))).toBe(false);
  });
  it('still throws her hands up on her feet', () => {
    const c = Object.assign(Object.create(reactingMethods), { root: new THREE.Object3D(), scene: null, fsm: { is: () => false }, reaction: null });
    c.react('flinch', START);
    expect(c.reaction).toMatchObject({ hold: 0, close: 0 });
  });
});
