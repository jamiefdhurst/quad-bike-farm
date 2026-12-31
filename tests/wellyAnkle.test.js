import { describe, it, expect, beforeAll } from 'vitest';
import { SEATS, v, passengers, girlsAt, ride } from './helpers/passenger.js';
import { corners } from './helpers/shapeOf.js';
import { insideOf } from '../src/npc/facing.ts';

// A welly is two stiff pieces, a shaft on her shin and a foot on her foot. Both had an open end at her ankle, one hidden in the other as she stood, and with her
// ankle bent as she rides they stood open behind it, as if the boot were torn (after #2428). The foot is closed now, and the shaft ends inside it however she bends.

const OFF = v().set(1.3e-4, 0.7e-4, -0.9e-4); // so a ray doesn't run exactly along an edge
const key = (p) => p.toArray().map((x) => Math.round(x * 1e4)).join();
/** Each edge only one triangle of a mesh has, as its two ends in the world: where its skin is open. */
function openEdges(mesh) {
  const c = corners(mesh);
  const edges = new Map();
  for (let i = 0; i < c.length; i += 3) {
    const at = [0, 1, 2].map((k) => key(c[i + k]));
    if (new Set(at).size < 3) continue;
    for (let k = 0; k < 3; k++) {
      const name = [at[k], at[(k + 1) % 3]].sort().join(' ');
      if (edges.has(name)) edges.set(name, null);
      else edges.set(name, [c[i + k], c[i + ((k + 1) % 3)]]);
    }
  }
  return [...edges.values()].filter(Boolean);
}

/** How far the lower end of her shaft is outside the ball of the boot's foot, in metres, and how many open edges the foot has. */
function gaps(rig, side) {
  rig.root.updateMatrixWorld(true);
  const ankle = rig.bones[`${side}Foot`].getWorldPosition(v());
  const knee = rig.bones[`${side}Leg`].getWorldPosition(v());
  const foot = rig.root.getObjectByName(`${side.toLowerCase()}WellyFoot`);
  const low = openEdges(rig.root.getObjectByName(`${side.toLowerCase()}Welly`)).flat().filter((p) => p.distanceTo(ankle) < p.distanceTo(knee));
  const all = corners(foot);
  // The ball is the foot's first points, all as far from her ankle; the rest is the boot's own foot. What of the ball is buried in that isn't made, so its
  // edge is open, but only in there.
  const radius = all[0].distanceTo(ankle);
  let n = 0;
  while (Math.abs(all[n].distanceTo(ankle) - radius) < 1e-4) n++;
  const shell = Float64Array.from(all.slice(n).flatMap((p) => p.toArray()));
  const buried = (p) => insideOf(p.toArray(), p.clone().sub(ankle).normalize().add(OFF).toArray(), shell, -1, 0.5);
  const shows = (p) => !buried(p);
  return {
    rim: low.length, ball: n, radius, out: Math.max(...low.map((p) => p.distanceTo(ankle))) - radius, open: openEdges(foot).filter((edge) => edge.some(shows)).length,
  };
}

describe('a welly at her ankle', () => {
  let vehicles;
  beforeAll(async () => { vehicles = await passengers(); }, 120000);
  it.each(['natural', 'huge'])('is one closed skin, stood, walking and in every seat behind somebody, at the figure %s', async (figure) => {
    const girls = await girlsAt(figure);
    const wrong = [];
    let looked = 0;
    const look = (rig, where) => {
      for (const side of ['Left', 'Right']) {
        const { rim, ball, radius, out, open } = gaps(rig, side);
        looked++;
        expect(rim, where).toBeGreaterThan(20);
        expect(ball, where).toBeGreaterThan(200);
        expect(radius, where).toBeCloseTo(0.053, 3);
        if (out > 0 || open) wrong.push(`${where}, ${side}: its shaft's end ${(out * 1000).toFixed(0)} mm out of its foot, ${open} open edges showing in that`);
      }
    };
    for (const { id, rig } of girls) {
      for (const seat of SEATS) for (const side of [0, 1, -1]) ride(id, vehicles[seat], { side }, ({ rig: hers, friend }) => { look(hers, `${id} on the ${seat}, ${side}`); look(friend, `driving the ${seat}`); });
      for (const clip of ['Idle', 'Walking']) for (const t of [0, 0.3, 0.6]) {
        rig.mixer.stopAllAction();
        rig.currentAction = null;
        rig.play(clip, { fade: 0 });
        rig.mixer.setTime(t);
        look(rig, `${id}, ${clip} ${t}`);
      }
    }
    expect(looked).toBe(168);
    expect(wrong).toEqual([]);
  }, 120000);
});
