import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { SEATS, HANDS, v, passengers, ride } from './helpers/passenger.js';
import { HelmetView } from '../src/npc/helmetView.ts';
import { DEFAULT_HEADGEAR_PARAMS } from '../src/npc/headgear.ts';
import { donLength } from '../src/npc/helmetDon.ts';

// What a girl does with her arms on the back of a quad, with her friend or you close in front of her (after #2342). Startled, she threw her hands up
// through whoever it was; and putting her helmet on she held it out in front of her chest first, inside their head. Each is run through the game's
// own posers on every seat that carries a passenger, astride and side-saddle, both girls in their helmets.

const SHELL = { x: 0.118, y: 0.125, z: 0.135, below: 0.15 }; // m: a helmet from its middle, and how far below that her face and neck go
const v2 = v();
let vehicles;
let view;
const dressed = new Set();

/** How near a point is to the middle of a girl's helmet and face, 1 being its surface. */
function inHead(p, helmet) {
  const q = helmet.worldToLocal(v2.copy(p));
  return q.y < -SHELL.below ? Infinity : Math.hypot(q.x / SHELL.x, Math.max(0, q.y) / SHELL.y, q.z / SHELL.z);
}

/**
 * Runs what `start` begins her on for `seconds`: where her hands were at each step, how near they and her forearms came to the head in front, and her
 * helmet (`away`: how far from your eyes, at each step).
 */
function during(who, id, opts, seconds, start, before) {
  const other = who === 'amy' ? 'jess' : 'amy';
  const out = { hands: [], arms: Infinity, helmets: Infinity, eyes: Infinity, away: [] };
  const dress = (girl, rig) => {
    if (!dressed.has(girl)) view.dress({ character: { id: girl }, rig });
    dressed.add(girl);
  };
  const handAt = (c, h) => c.root.parent.worldToLocal(c.rig.bones[`${h}Hand`].getWorldPosition(v()));
  ride(who, vehicles[id], {
    ...opts,
    act: {
      seconds,
      before,
      start: (c) => {
        dress(who, c.rig);
        if (c.quad.frontGirl) dress(other, c.quad.frontGirl.rig);
        c.helmetAnchor = view.worn[who].inner;
        start?.(c);
      },
      each: ({ rig, friend, her, model }) => {
        view.setWorn(who, true, false, 1, 0, her.donPose());
        if (friend) view.setWorn(other, true);
        rig.root.updateMatrixWorld(true);
        friend?.root.updateMatrixWorld(true);
        const eyes = model.getObjectByName('cameraAnchor').getWorldPosition(v());
        const mine = view.worn[who].helmet.getWorldPosition(v());
        for (const h of HANDS) {
          out.hands.push(handAt(her, h));
          const [elbow, wrist, tip] = ['ForeArm', 'Hand', 'HandIndex3'].map((b) => rig.bones[h + b].getWorldPosition(v()));
          for (const [a, b] of [[elbow, wrist], [wrist, tip]]) {
            for (let k = 0; k <= 1; k += 0.25) {
              const p = a.clone().lerp(b, k);
              if (friend) out.arms = Math.min(out.arms, inHead(p, view.worn[other].helmet));
              else out.eyes = Math.min(out.eyes, p.distanceTo(eyes));
            }
          }
        }
        if (friend) out.helmets = Math.min(out.helmets, mine.distanceTo(view.worn[other].helmet.getWorldPosition(v())));
        else out.away.push(mine.distanceTo(eyes));
      },
    },
  });
  return out;
}

const flinch = (c) => c.react('flinch', { force: true, strength: 1.5 });
const don = (goggles) => (c) => c.startDonning(DEFAULT_HEADGEAR_PARAMS, goggles);

/** Her own fidget, run as the game does, from its start to its end (2 seconds). */
const FIDGET = 2.2;
const begin = (type, side) => (c) => { c.fidget = { type, side, t: 0, duration: 2 }; };
const fidgeting = (c) => c.updateFidget(1 / 60);

beforeAll(async () => {
  vehicles = await passengers();
  view = new HelmetView(new THREE.Scene(), () => 0);
}, 120000);

describe('her arms, with somebody close in front of her', () => {
  for (const id of SEATS) {
    for (const who of ['amy', 'jess']) {
      for (const [how, opts] of Object.entries({ astride: {}, 'side-saddle': { side: 1 }, 'side-saddle to her right': { side: -1 }, 'behind you': { you: true } })) {
        it(`${who} on the ${id}, ${how}: startled, she keeps hold`, () => {
          const f = during(who, id, opts, 0.9, flinch);
          const sat = during(who, id, opts, 0.9, null);
          expect(Math.max(...f.hands.map((p, i) => p.distanceTo(sat.hands[i]))), 'm her hands moved from where they would have been').toBeLessThan(0.03);
          expect(f.arms, 'her arms from the head in front, 1 being its surface').toBeGreaterThan(1);
          expect(f.helmets, 'm between the middles of their helmets').toBeGreaterThan(0.27);
          expect(f.eyes, 'm from your eyes').toBeGreaterThan(0.25);
          expect(Math.max(0, ...f.away.map((d, i) => sat.away[i] - d)), 'm her helmet came nearer them').toBeLessThan(0.06);
        });
        it(`${who} on the ${id}, ${how}: neither an arm out nor a stretch goes through them`, () => {
          const sat = during(who, id, opts, FIDGET, null, fidgeting);
          for (const [type, side] of [['arm', 1], ['arm', -1], ['stretch', 1]]) {
            const f = during(who, id, opts, FIDGET, begin(type, side), fidgeting);
            expect(f.arms, `${type}, her arms from the head in front, 1 being its surface`).toBeGreaterThan(1);
            expect(f.eyes, `${type}, m from your eyes`).toBeGreaterThan(0.25);
            // Side-saddle her arm is against them: she keeps still.
            if (opts.side) expect(Math.max(...f.hands.map((p, i) => p.distanceTo(sat.hands[i]))), `${type}, m her hands moved`).toBeLessThan(0.03);
          }
        });
        it(`${who} on the ${id}, ${how}: she puts her helmet on clear of them`, () => {
          const f = during(who, id, opts, donLength(DEFAULT_HEADGEAR_PARAMS) + 0.4, don(who === 'amy' ? 'down' : 'up'));
          expect(f.arms, 'her arms from the head in front, 1 being its surface').toBeGreaterThan(1);
          expect(f.helmets, 'm between the middles of their helmets').toBeGreaterThan(0.3);
          expect(f.eyes, 'm from your eyes').toBeGreaterThan(0.12);
          // Never nearer than it is on her head as she sits there again at the end.
          expect(Math.max(0, ...f.away.map((d) => f.away[f.away.length - 1] - d)), 'm her helmet came nearer them').toBeLessThan(0.03);
        });
      }
    }
  }
});
