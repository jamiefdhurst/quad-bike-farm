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

describe('who is in front of her, and whether she is at the controls', () => {
  const get = (name, her) => Object.getOwnPropertyDescriptor(Companion.prototype, name).get.call(her);
  const her = (state, o = {}) => {
    const g = { quad: { rider: null, frontGirl: null }, seatKind: 'pillion', fsm: { is: (...s) => s.includes(state), data: {} }, others: () => [], gripReach: 0, ...o };
    for (const k of ['claimedQuad', 'claimedSeat']) Object.defineProperty(g, k, Object.getOwnPropertyDescriptor(Companion.prototype, k));
    return g;
  };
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
