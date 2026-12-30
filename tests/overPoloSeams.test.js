import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { dress, pose, POSES } from './helpers/clothesThrough.js';
import { buildAllGirls } from './helpers/girlModels.js';

// The second polo's shell has no cracks (#1643). Pinholes were seen down its side and under her bust with her arms up; the shell had
// none there, and the flecks were her own polo through it at her armpit, gone since it is hidden under any top over it (#1644). This
// holds the shell closed down her sides and under her bust: no edge used by one triangle away from its neck, cuffs and hem (open edges are matched by where their ends
// are, as a band's line has a copy of each point either side), and no two copies of one point that come apart with her arms up.

const NEAR_NECK = 0.03; // metres from its neck line, where its collar's front is cut open by design
const NEAR_HEM = 0.002; // metres from a point of its hem: a sliver cut off along the hem's line leaves a nick 0.3 mm deep in it, no hole (#2302)
const SHOULDER = 0.03; // metres below her shoulder joints that the side seam is checked from
const APART = 0.0005; // metres between copies of one point that would show as a pinhole

const key = (p) => p.map((c) => Math.round(c * 1e5)).join(',');
const EDGES = new Set(['neck', 'sleeve', 'hem']);

/**
 * The open edges of a shell, matched by position, whose ends aren't both on one of its own edges, away from its neck line and below
 * `below` (rest-frame height): over her shoulders it stops where her hair lies on her, by design (a top is cut only from her cloth).
 */
function cracks(shell, below = Infinity) {
  const uses = new Map();
  for (const t of shell.tris) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k], t[(k + 1) % 3]];
      const [ka, kb] = [key(shell.verts[a].rest), key(shell.verts[b].rest)];
      const e = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      uses.set(e, [...(uses.get(e) ?? []), [a, b]]);
    }
  }
  const neck = shell.verts.filter((v) => v.edge === 'neck').map((v) => v.rest);
  const nearNeck = (p) => neck.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < NEAR_NECK);
  const hem = shell.verts.filter((v) => v.edge === 'hem').map((v) => v.rest);
  const onHem = (v) => v.edge === 'hem' || hem.some((q) => Math.hypot(v.rest[0] - q[0], v.rest[1] - q[1], v.rest[2] - q[2]) < NEAR_HEM);
  const out = [];
  for (const list of uses.values()) {
    if (list.length !== 1) continue;
    const [A, B] = list[0].map((i) => shell.verts[i]);
    if (onHem(A) && onHem(B)) continue;
    if (EDGES.has(A.edge) && EDGES.has(B.edge)) continue;
    if (nearNeck(A.rest) || nearNeck(B.rest) || Math.max(A.rest[1], B.rest[1]) > below) continue;
    out.push([A.rest, B.rest]);
  }
  return out;
}

/** The furthest apart any two copies of one point of the shell are as she is posed now (metres). */
function furthestApart(mesh, shell) {
  const spots = new Map();
  shell.verts.forEach((v, i) => spots.set(key(v.rest), [...(spots.get(key(v.rest)) ?? []), i]));
  const at = (i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  let most = 0;
  for (const group of spots.values()) {
    if (group.length < 2) continue;
    const ps = group.map(at);
    for (const p of ps) for (const q of ps) most = Math.max(most, p.distanceTo(q));
  }
  return most;
}

describe("the second polo's shell is closed (#1643)", () => {
  const girls = {};
  beforeAll(async () => {
    const { OUTFITS } = await import('../src/npc/outfit.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [girl] = await buildAllGirls({ paint: true, only: id });
      await dress(girl.rig, OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit], 'doublePolo');
      const made = girl.rig.wardrobe.get('overPolo').made;
      // Her side seam and under her bust: below her shoulder joints, less a few centimetres.
      const below = Math.min(made.data.bones.LeftArm[1], made.data.bones.RightArm[1]) - SHOULDER;
      girls[id] = { rig: girl.rig, mesh: girl.rig.outfitParts.find((m) => m.name === 'overPolo'), shell: made.built.shell, below };
    }
  }, 120000);

  for (const id of ['amy', 'jess']) {
    it(`has no crack in ${id}'s second polo away from its neck, cuffs and hem`, () => {
      expect(cracks(girls[id].shell, girls[id].below).length, 'open edges').toBe(0);
    });

    it(`keeps every copy of a point of ${id}'s second polo together with her arms up`, async () => {
      const { rig, mesh, shell } = girls[id];
      await pose(rig, POSES.armsUp);
      expect(furthestApart(mesh, shell)).toBeLessThan(APART);
    });
  }

  // The measure finds a crack: the shell with one triangle down her side taken out.
  it('finds a crack with a triangle taken out of her side', () => {
    const { shell } = girls.jess;
    const side = shell.tris.findIndex((t) => t.every((i) => !shell.verts[i].edge && Math.abs(shell.verts[i].rest[0]) > 0.12 && shell.verts[i].rest[1] < girls.jess.below - 0.05));
    expect(side).toBeGreaterThanOrEqual(0);
    expect(cracks({ verts: shell.verts, tris: shell.tris.filter((_, k) => k !== side) }, girls.jess.below).length).toBeGreaterThan(0);
  });
});
