import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './girlModels.js';
import { pose, POSES } from './clothesThrough.js';
import { quickRays } from './rays.js';
import { CHEST } from '../../src/npc/facing.ts';

// Her polo under an open layer (#1602): a shirt and tie over it with its buttons undone, or a second polo with its own undone (and
// since #1644, a plaid over it, buttoned or open). The
// polo showed a ragged, saw-toothed edge inside the layer's opening. Down its V the layer's fronts hugged her as a polo's neck does
// (polo.js, `veeEase`), so they turned in towards her cleavage while the polo under them, done up, bridges it: the polo came out in
// front of them along both edges, folding where it was tucked back inside, and where it is left undrawn under a second polo (outfit.js,
// hideUnder), points of it out in the opening were taken for covered and cut away.
//
// Each look is fitted as the game fits it and stood as she stands, and on both girls:
// - no cut edge in the opening: of a grid of rays fired at her bust from in front, none that would meet her polo first, were all of it
//   drawn, meets her body instead;
// - none of the polo's triangles over her bust faces into her, as the bust review counts them (src/npc/facing.ts), over her bust as
//   tests/poloFit.test.js has it (the turned-in strips along its edges face her by design).
//
// Split between files by girl and by PARTS of LOOKS, so each runs in a few seconds (#2022): tests/underPoloOpening.test.js is Amy's
// first part, the rest are underPoloOpening<Girl><part>. A look fitted on a fresh girl comes out the same as fitted after the looks
// before it (#2022 hashed all 44 both ways), so no part loses anything the whole run had.

const BUST = { below: 0.42, above: 0.92, across: 0.28, front: 0.05 }; // tests/poloFit.test.js: her breasts, her cleavage and under them
const STEP = 0.006; // between rays, in her frame's units (hips to neck), about 2.5 mm

export const LOOKS = [
  ...Array.from({ length: 8 }, (_, n) => ({ name: `shirt over polo, ${n} undone`, style: { kind: 'shirtTie', shirtOverPolo: true, tieLoose: n > 0, shirtButtons: n } })),
  ...Array.from({ length: 6 }, (_, n) => ({ name: `two polos, ${n} undone`, style: { kind: 'doublePolo' }, poloOpen: n })),
  // A plaid over it, buttoned or open: her polo is hidden under it too now (#1644), and still shows down its V and between its fronts.
  { name: 'a plaid buttoned over it', style: { kind: 'plaid', plaidOpen: false } },
  { name: 'a plaid worn open over it', style: { kind: 'plaid', plaidOpen: true } },
  // Her polo on its own as well, cut with her paint as the game cuts it: fitted closer (#1636), Jess's with 4 undone turned 16 of its
  // triangles into her in the game, where tests/poloFit.test.js, built without her paint, found none.
  ...Array.from({ length: 6 }, (_, n) => ({ name: `her polo, ${n} undone`, style: { kind: 'polo' }, poloOpen: n, alone: true })),
];

/** LOOKS split between the files, numbered from 1 as they are: [first, last] of each, by its place in LOOKS. */
export const PARTS = [
  [0, 3], // the shirt over her polo, 0 to 3 undone
  [4, 7], // and 4 to 7
  [8, 13], // two polos
  [14, 21], // a plaid over it, and her polo on its own
];

let bodyMesh; // outfit.js's, loaded with it

/** A plain world-space mesh of `mesh` as posed now, of triangles `index` (by default those it draws), hit from both sides. */
function posed(mesh, index = [...mesh.geometry.index.array]) {
  const pos = mesh.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  mesh.skeleton.update();
  for (let i = 0; i < pos.count; i++) {
    mesh.getVertexPosition(i, v);
    v.applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  geo.setIndex(index);
  const copy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  copy.updateMatrixWorld(true);
  return quickRays(copy);
}

/** Her frame as she stands: hips, up, left, front and the unit (hips to neck), from her bones in the world. */
function standingFrame(rig) {
  const at = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const hips = at('Hips');
  const unit = at('Neck').distanceTo(hips);
  const up = at('Neck').sub(hips).normalize();
  const left = at('LeftArm').sub(at('RightArm'));
  left.addScaledVector(up, -left.dot(up)).normalize();
  return { hips, unit, up, left, front: new THREE.Vector3().crossVectors(left, up) };
}

/** Of rays fired at her bust from in front, how many meet her body where her whole polo, were all of it drawn, would be met first. */
function cutsSeen(rig) {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const polo = parts.find((m) => m.name === 'polo');
  const whole = posed(polo, polo.userData.shellIndex ?? [...polo.geometry.index.array]);
  const drawn = posed(polo);
  const body = posed(bodyMesh(rig));
  // Everything else she has on (the layer, plackets, buttons, the tie, collars): met before her polo, it hides any cut in it.
  const rest = parts.filter((m) => m !== polo && !/shorts|Welly/.test(m.name)).map((m) => posed(m));
  const F = standingFrame(rig);
  const ray = new THREE.Raycaster();
  const first = (m) => ray.intersectObject(m)[0]?.distance ?? Infinity;
  const back = F.front.clone().negate();
  let cuts = 0;
  for (let u = BUST.below; u <= BUST.above; u += STEP) {
    for (let l = -BUST.across; l <= BUST.across; l += STEP) {
      ray.set(F.hips.clone().addScaledVector(F.up, u * F.unit).addScaledVector(F.left, l * F.unit).addScaledVector(F.front, F.unit), back);
      ray.far = 2 * F.unit;
      // A cut is where her body is met instead; her polo come through the layer and hidden there shows the layer (#1644). Each ray is
      // fired only while its answer can still count: a ray that misses her whole polo, or meets what is drawn of it, is no cut (#2022).
      const w = first(whole);
      if (w === Infinity || first(drawn) !== Infinity) continue;
      const behind = Math.min(...rest.map(first));
      const b = first(body);
      if (w < Math.min(b, behind) && b < behind) cuts++;
    }
  }
  return cuts;
}

/** The polo's drawn triangles over her bust that face into her (src/npc/facing.ts), in figure.js's body frame, as tests/poloFit.test.js counts them. */
async function facingIn(rig, region = BUST) {
  const { clothFacingIn } = await import('../../src/npc/facing.ts');
  const { bodyFrame } = await import('../../src/npc/figure.ts');
  const body = bodyMesh(rig);
  const frame = bodyFrame(body);
  const polo = rig.outfitParts.find((m) => m.name === 'polo');
  const shell = rig.wardrobe.get('polo').made.built.shell;
  const pos = polo.geometry.attributes.position.array;
  const index = polo.geometry.index.array;
  const tris = [];
  // A sliver under 8 square mm turned over in her cleavage is a grain of cloth lit the other way, drawn on both sides (#2302).
  const area = (t) => {
    const [a, b, c] = t.map((i) => new THREE.Vector3(...shell.verts[i].rest));
    return b.sub(a).cross(c.sub(a)).length() / 2;
  };
  for (let k = 0; k < index.length; k += 3) {
    const t = [index[k], index[k + 1], index[k + 2]];
    if (t.every((i) => shell.verts[i].apart)) continue; // the turned-in strips along its edges face her by design
    if (area(t) < 8e-6) continue;
    for (const i of t) tris.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  }
  return clothFacingIn(frame.toBody(Float32Array.from(tris)), frame.toBody(body.geometry.attributes.position.array), region).length;
}

/** The checks for one girl in one of PARTS (numbered from 1, as the files are). */
export function underPoloOpeningSuite(id, part) {
  const [from, to] = PARTS[part - 1];
  const looks = LOOKS.slice(from, to + 1);
  describe('her polo under an open layer (#1602)', () => {
    const found = {};
    beforeAll(async () => {
      const outfit = await import('../../src/npc/outfit.ts');
      const { completeStyle } = await import('../../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      bodyMesh = outfit.bodyMesh;
      const [{ rig }] = await buildAllGirls({ paint: true, only: id }); // with her paint, so what is cloth is cut as in the game
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      for (const look of looks) {
        outfit.restyle(rig, { ...base, poloOpen: look.poloOpen ?? base.poloOpen, jumper: null, coat: null }, completeStyle(look.style));
        const facing = await facingIn(rig);
        const chest = look.alone ? await facingIn(rig, CHEST) : 0;
        await pose(rig, POSES.stood);
        found[`${id}, ${look.name}`] = { cuts: cutsSeen(rig), facing, chest };
      }
    }, 600000);

    for (const look of looks) {
      it(`${id}, ${look.name}: no cut edge in the opening, and none of it over her bust faces into her`, () => {
        const { cuts, facing } = found[`${id}, ${look.name}`];
        expect(cuts, 'rays meeting her body through a cut in her polo').toBe(0);
        expect(facing, 'triangles of her polo over her bust facing into her').toBe(0);
        // On its own, over her whole chest out to her arms too, no more than today: 2, folds where her breast meets her arm.
        expect(found[`${id}, ${look.name}`].chest, 'triangles of her polo over her chest facing into her').toBeLessThanOrEqual(2);
      });
    }
  });
}
