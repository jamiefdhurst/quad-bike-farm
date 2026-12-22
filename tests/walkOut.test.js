import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { dutchBarnShape } from '../src/world/outbuildings.ts';
import { farmSolids, inSolid, walkingWorld, standInWalker, walkFor } from './helpers/walkingGirl.js';

// The girls kept getting stuck round the back of the Dutch barn (#615). A grid of start points a metre apart round the Dutch barn and along both
// sides of Home Ground's rails: from every one a girl walking as the game walks her (tests/helpers/walkingGirl.js) gets out, to each of the points
// round it, and is never 20 s without getting anywhere. Before the fix she paced up and down the middle of the barn's back wall for good.

const fields = createFields(LAYOUT);
const world = walkingWorld(fields);
let solids;
beforeAll(async () => {
  solids = await farmSolids();
});

/** Walks a girl from each start to each target; returns the ones that didn't get there, as text, at most `show`. */
function stuckFrom(starts, targetsOf, seconds, show = 12) {
  const bad = [];
  let walks = 0;
  for (const [x, z] of starts) {
    for (const [name, t] of targetsOf(x, z)) {
      walks++;
      const r = walkFor(standInWalker(world, solids, x, z), new THREE.Vector3(t.x, 0, t.z), seconds);
      if (!r.arrived) bad.push(`from (${x}, ${z}) to ${name}: ${r.pinned ? 'stuck' : 'not there'} at (${r.at[0].toFixed(1)}, ${r.at[1].toFixed(1)})`);
    }
  }
  return { walks, bad: bad.length, first: bad.slice(0, show) };
}

describe('every start round the Dutch barn has a way out (#615)', () => {
  it('a girl anywhere round it walks to its front, its back, its seats and in under its roof', () => {
    const s = dutchBarnShape(LAYOUT);
    const o = s.outer;
    const mid = { x: (o.minX + o.maxX) / 2, z: (o.minZ + o.maxZ) / 2 };
    const seat = s.seats[0]; // its door is the point she walks to first (companionResting.ts goRest)
    const away = LAYOUT.spawn.away.find((a) => a.where === 'in the Dutch barn');
    const targets = [
      ['its front', { x: mid.x, z: o.maxZ + 6 }],
      ['its back', { x: mid.x, z: o.minZ - 6 }],
      ['its west end', { x: o.minX - 6, z: mid.z }],
      ['its east end', { x: o.maxX + 6, z: mid.z }],
      ['the way in to its seats', seat.door],
      ['in under its roof', away],
    ];
    expect(seat.door && away).toBeTruthy();
    // Every metre from 1 to 6 m out from its walls, all the way round, and inside it wherever there is room to stand.
    const starts = [];
    for (let z = o.minZ - 6; z <= o.maxZ + 6; z += 1) {
      for (let x = o.minX - 6; x <= o.maxX + 6; x += 1) {
        const outside = Math.max(o.minX - x, x - o.maxX, o.minZ - z, z - o.maxZ);
        if (outside > -1 && outside < 1) continue; // its walls and stanchions
        if (!inSolid(solids, x, z)) starts.push([x, z]);
      }
    }
    expect(starts.length).toBeGreaterThan(400);
    const r = stuckFrom(starts, () => targets, 60);
    expect(r.first, `${r.bad} of ${r.walks} walks didn't get there`).toEqual([]);
  });
});

describe('every start along Home Ground\'s rails has a way out (#615)', () => {
  it('a girl a metre or two either side of the rails walks to the other side of them, through a gateway', () => {
    const rails = LAYOUT.boundaries.filter((b) => b.kind === 'rail');
    expect(rails.length).toBeGreaterThan(0);
    const starts = [];
    const across = new Map();
    for (const b of rails) {
      for (let i = 0; i + 1 < b.points.length; i++) {
        const [x0, z0] = b.points[i];
        const [x1, z1] = b.points[i + 1];
        const len = Math.hypot(x1 - x0, z1 - z0);
        const nx = -(z1 - z0) / len;
        const nz = (x1 - x0) / len;
        for (let a = 1; a < len; a += 1) {
          for (const side of [-1.5, 1.5]) {
            const x = Math.round((x0 + ((x1 - x0) * a) / len + nx * side) * 10) / 10;
            const z = Math.round((z0 + ((z1 - z0) * a) / len + nz * side) * 10) / 10;
            if (inSolid(solids, x, z)) continue;
            starts.push([x, z]);
            across.set(`${x},${z}`, { x: x - nx * side * 5, z: z - nz * side * 5 }); // 6 m out on the other side
          }
        }
      }
    }
    expect(starts.length).toBeGreaterThan(300);
    const r = stuckFrom(starts, (x, z) => [['the other side', across.get(`${x},${z}`)]], 240);
    expect(r.first, `${r.bad} of ${r.walks} walks didn't get there`).toEqual([]);
  });
});
