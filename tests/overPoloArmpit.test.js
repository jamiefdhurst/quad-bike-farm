import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { dress, pose, POSES } from './helpers/clothesThrough.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { hiddenUnder } from '../src/npc/polo.ts';
import { sleeved } from '../src/npc/outfit.ts';

// The second polo at her armpits (#306). On a two-polos day her own polo came out through the one over it under her arms, with her
// arms moving: driving, holding on, reaching up. Her polo is now left undrawn where the second one covers it (outfit.js, hideUnder),
// as under a jumper. Each point of her polo round her armpits is pinned, in the rest pose, to the spot of the second polo straight out
// from it; posed, how far it has come out in front of that spot is how far it shows through.

const PIT = 0.1; // metres from her shoulder joint, below it, that count as her armpit
const SHOWS = 0.002; // metres out in front of the second polo that would show

const posed = (mesh) => {
  const out = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, v);
    out.push(v.clone().applyMatrix4(mesh.matrixWorld));
  }
  return out;
};

const bonesOf = (mesh, i) => {
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  const out = [];
  for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) >= 0.25) out.push(mesh.skeleton.bones[si.getComponent(i, k)].name);
  return out;
};

/** Her polo's points round her armpits (those it draws, or all of them), each pinned to the second polo straight out from it. */
function pinToOver(rig, polo, over, { all = false } = {}) {
  const pins = [];
  rig.withRestPose(() => {
    rig.root.updateMatrixWorld(true);
    const P = posed(polo);
    const O = posed(over);
    const og = new THREE.BufferGeometry().setFromPoints(O);
    og.setIndex([...over.geometry.index.array]);
    og.computeVertexNormals();
    const target = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    target.updateMatrixWorld(true);
    // Every point's normal from all its triangles, drawn or not, so a hidden one is measured as it was when it was drawn.
    const pg = new THREE.BufferGeometry().setFromPoints(P);
    pg.setIndex(polo.userData.shellIndex ?? [...polo.geometry.index.array]);
    pg.computeVertexNormals();
    const joints = ['LeftArm', 'RightArm'].map((b) => rig.bones[b].getWorldPosition(new THREE.Vector3()));
    const ray = new THREE.Raycaster();
    ray.far = 0.04;
    const points = all ? P.map((_, i) => i) : [...new Set(polo.geometry.index.array)];
    for (const i of points) {
      const nearest = joints.reduce((a, j) => (P[i].distanceTo(j) < P[i].distanceTo(a) ? j : a));
      if (P[i].distanceTo(nearest) > PIT || P[i].y > nearest.y) continue;
      const n = new THREE.Vector3().fromBufferAttribute(pg.attributes.normal, i);
      if (n.lengthSq() < 1e-9) continue;
      ray.set(P[i], n.normalize());
      const hit = ray.intersectObject(target)[0];
      if (!hit || hit.face.normal.dot(n) <= 0) continue;
      const tri = [hit.face.a, hit.face.b, hit.face.c];
      const theirs = tri.flatMap((k) => bonesOf(over, k));
      if (!bonesOf(polo, i).some((b) => theirs.includes(b))) continue; // the same part of her, not her arm across her side
      const corners = tri.map((k) => O[k]);
      const facing = Math.sign(new THREE.Triangle(...corners).getNormal(new THREE.Vector3()).dot(n));
      pins.push({ i, tri, bary: new THREE.Triangle(...corners).getBarycoord(hit.point, new THREE.Vector3()), facing });
    }
  });
  return pins;
}

/** As she is posed now, the furthest any pinned point of her polo is out in front of the second polo (metres; below 0 is behind). */
function furthestOut(polo, over, pins) {
  const P = posed(polo);
  const O = posed(over);
  const n = new THREE.Vector3();
  const q = new THREE.Vector3();
  let most = -Infinity;
  for (const { i, tri, bary, facing } of pins) {
    const [a, b, c] = tri.map((k) => O[k]);
    new THREE.Triangle(a, b, c).getNormal(n).multiplyScalar(facing);
    q.set(0, 0, 0).addScaledVector(a, bary.x).addScaledVector(b, bary.y).addScaledVector(c, bary.z);
    most = Math.max(most, P[i].clone().sub(q).dot(n));
  }
  return most;
}

describe('the second polo at her armpits (#306)', () => {
  const girls = {};
  beforeAll(async () => {
    const { OUTFITS } = await import('../src/npc/outfit.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [girl] = await buildAllGirls({ paint: true, only: id });
      await dress(girl.rig, OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit], 'doublePolo');
      const polo = girl.rig.outfitParts.find((m) => m.name === 'polo');
      const over = girl.rig.outfitParts.find((m) => m.name === 'overPolo');
      girls[id] = { rig: girl.rig, polo, over, drawn: pinToOver(girl.rig, polo, over), all: pinToOver(girl.rig, polo, over, { all: true }) };
    }
  }, 120000);

  for (const id of ['amy', 'jess']) {
    for (const name of ['driving', 'gripping', 'armsUp']) {
      it(`keeps ${id}'s own polo inside the second one at her armpits, ${name}`, async () => {
        const { rig, polo, over, drawn } = girls[id];
        await pose(rig, POSES[name]);
        // Since the second polo's cuff line stopped counting as an edge of it (#1644), none of hers is drawn there at all; any that is
        // must stay inside it.
        expect(furthestOut(polo, over, drawn)).toBeLessThan(SHOWS);
      });
    }
  }

  // Her polo is left undrawn only where all of a triangle is covered: hiding one with a corner out below the second polo's shorter sleeve
  // put a notch of her arm in the cuff that shows there (#1644). Only the strip turned in at her sleeve's edge may go with two corners
  // covered, as it folds in under the edge.
  for (const id of ['amy', 'jess']) {
    it(`leaves ${id}'s polo drawn wherever a corner of it shows below the second polo`, () => {
      const { rig, polo } = girls[id];
      const { built: { shell }, data } = rig.wardrobe.get('polo').made;
      const over = rig.wardrobe.get('overPolo').made;
      const covered = hiddenUnder(shell, over.built.shell, { sleeve: sleeved(shell, data) });
      const key = (t) => [...t].sort((x, y) => x - y).join();
      const drawn = new Set();
      const index = polo.geometry.index.array;
      for (let k = 0; k < index.length; k += 3) drawn.add(key(index.slice(k, k + 3)));
      const lip = (i) => shell.verts[i].apart && shell.verts[i].edge === 'sleeve';
      const wrong = shell.tris.filter((t) => !drawn.has(key(t)) && !t.every((i) => covered[i]) && !t.every(lip));
      expect(wrong.length, 'triangles undrawn with a corner not covered').toBe(0);
      // And under a shorter one, the second polo's sleeves cut off 6 cm higher: what hangs 2 cm or more out below them is not taken for covered.
      const arms = sleeved(over.built.shell, over.data);
      const rest = over.built.shell.verts.map((v) => v.rest[1]);
      const cut = Math.min(...rest.filter((_, i) => arms[i])) + 0.06;
      const tris = over.built.shell.tris.filter((t) => !t.some((i) => arms[i] && rest[i] < cut));
      const gone = new Set(over.built.shell.tris.filter((t) => !tris.includes(t)).flat());
      const verts = over.built.shell.verts.map((v, i) => (gone.has(i) && arms[i] ? { ...v, edge: 'sleeve' } : v));
      const mine = sleeved(shell, data);
      const plain = hiddenUnder(shell, { verts, tris }); // (her side, which she hangs her arms by, has some of it already)
      const short = hiddenUnder(shell, { verts, tris }, { sleeve: mine });
      const out = shell.verts.flatMap((v, i) => (mine[i] && v.rest[1] < cut - 0.02 ? [i] : []));
      expect(out.length, 'points of her sleeve out below it').toBeGreaterThan(20);
      expect(out.filter((i) => short[i] && !plain[i]).length, 'of them, taken for covered').toBe(0);
    });
  }

  // The measure finds the split: over every point of her polo, as all of them were drawn before, Jess's comes out through, further
  // than shows (over 5 mm before her polo was brought in closer to her, #1636; 4 mm since).
  it("finds Jess's polo through the second one driving, measured where it is hidden now", async () => {
    const { rig, polo, over, all } = girls.jess;
    await pose(rig, POSES.driving);
    expect(furthestOut(polo, over, all)).toBeGreaterThan(1.5 * SHOWS);
  });
});
