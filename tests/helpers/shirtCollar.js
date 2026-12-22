import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { oneGirl } from './clothesThrough.js';

// A shirt's collar on both girls, 0 to 7 buttons undone: a shirt and tie's and a buttoned plaid's (#1601). Open, each wing starts at
// a top corner of the V. The V follows her chest's middle, and its corners were looked for either side of her neck's: on a shirt and
// tie her left corner fell just short and her neck edge turned in after it, so her left wing started a quarter of the way round her
// neck, its point out along her shoulder and its edge a thin line off the collar; from 5 undone she had no collar at all. Measured on
// the collar as built (in the pose it's fitted in, in metres).
//
// A file for each girl (tests/shirtCollar.test.js, Amy, and tests/shirtCollarJess.test.js), so each runs in a few seconds (#2022). Each
// file wraps buildCollar to keep what it was given and made (`built`), as only a test file's own vi.mock is sure to be hoisted.

const TAU = Math.PI * 2;
const v3 = (r) => new THREE.Vector3(...r);

// The shirt's collar in each: a shirt and tie's point collar (the one pressed down, `lie`), and a buttoned plaid's under her polo's.
// `lies`: measured for lying on the shirt as well (the plaid's points stand off it at the placket, by design under her polo's).
const SHIRTS = {
  'a shirt and tie': { style: (n) => ({ kind: 'shirtTie', tieLoose: n > 0, shirtButtons: n, shirtOverPolo: false }), mine: (p) => p.lie != null, lies: true },
  'a buttoned plaid': { style: (n) => ({ kind: 'plaid', plaidOpen: false, shirtButtons: n }), mine: (p, c) => p.stand === c.SHIRT_UNDER_COLLAR.stand, lies: false },
};

/** Her shirt with `n` buttons undone, and its collar as built: its columns of points, what it lay on and her neck. */
async function dressed(girl, shirtKind, n, built) {
  const { restyle } = await import('../../src/npc/outfit.ts');
  const { completeStyle } = await import('../../src/npc/outfits.ts');
  const collars = await import('../../src/npc/collar.ts');
  const { columns } = collars.COLLAR;
  built.length = 0;
  restyle(girl.rig, girl.base, completeStyle(SHIRTS[shirtKind].style(n)));
  const { args, out } = built.find((b) => SHIRTS[shirtKind].mine(b.args[3], collars));
  if (!out) return null;
  const [shirt, body, { over, vee }] = args;
  const neck = body.bones.Neck;
  // The slab's points (collar.js, slab): the stand's outside and inside, three rows each, then the fall's, `rows` each.
  const C = columns + 1;
  const rows = (out.verts.length - 2 * C * 3) / (2 * C);
  const stand = (c, r) => out.verts[c * 3 + r].rest;
  const fall = (c, r) => out.verts[2 * C * 3 + c * rows + r].rest;
  const angle = (r) => (((Math.atan2(r[0] - neck[0], r[2] - neck[2]) % TAU) + TAU) % TAU);
  // What it lies on near her neck: the shirt and what's laid on it (the tie), her body, and its own stand, which its fall folds over.
  const near = (r) => Math.hypot(r[0] - neck[0], r[1] - neck[1], r[2] - neck[2]) < 0.25;
  const ground = [];
  for (const m of over) for (const t of m.tris) if (t.some((i) => near(m.verts[i].rest))) ground.push(new THREE.Triangle(...t.map((i) => v3(m.verts[i].rest))));
  for (let k = 0; k < body.index.length; k += 3) {
    const t = [body.index[k], body.index[k + 1], body.index[k + 2]].map((i) => body.verts[i].rest);
    if (t.some(near)) ground.push(new THREE.Triangle(...t.map(v3)));
  }
  for (let c = 0; c < C - 1; c++) {
    for (let r = 0; r < 2; r++) ground.push(new THREE.Triangle(v3(stand(c, r)), v3(stand(c + 1, r)), v3(stand(c, r + 1))), new THREE.Triangle(v3(stand(c + 1, r)), v3(stand(c + 1, r + 1)), v3(stand(c, r + 1))));
  }
  const q = new THREE.Vector3();
  const off = (r) => {
    const p = v3(r);
    let d = Infinity;
    for (const t of ground) d = Math.min(d, t.closestPointToPoint(p, q).distanceTo(p));
    return d;
  };
  // Open, the V's top corners: the points of the shirt's neck edge nearest where each side of the V meets its top.
  const corners = vee
    ? [1, -1].map((side) => {
        const at = [vee.mid(vee.top) + side * vee.halfWidth(vee.top), vee.top];
        const edge = shirt.verts.filter((v) => v.edge === 'neck' && !v.apart && v.rest[2] > neck[2]);
        return edge.reduce((a, v) => (Math.hypot(v.rest[0] - at[0], v.rest[1] - at[1]) < Math.hypot(a.rest[0] - at[0], a.rest[1] - at[1]) ? v : a)).rest;
      })
    : null;
  return { C, rows, stand, fall, angle, off, corners };
}

/** The checks for one girl's shirt collars; `built` is the list the file's wrapped buildCollar fills. */
export function shirtCollarSuite(id, built) {
  describe("a shirt's collar (#1601)", () => {
    const girls = {};
    beforeAll(async () => {
      girls[id] = await oneGirl(id);
    }, 120000);

    for (const shirtKind of Object.keys(SHIRTS)) {
      it(`on ${shirtKind} on ${id}, is there at 0 to 7 undone, each wing starting at its corner of an open neck${SHIRTS[shirtKind].lies ? ' and lying on the shirt in front of her hair' : ''}`, async () => {
        for (let n = 0; n <= 7; n++) {
          const collar = await dressed(girls[id], shirtKind, n, built);
          expect(collar, `${n} undone`).not.toBe(null);
          const { C, rows, stand, fall, angle, off, corners } = collar;
          const left = angle(stand(0, 0));
          const right = TAU - angle(stand(C - 1, 0));
          // Open, each wing starts at its corner of the V (to a centimetre and a half: the point found here can be one a little down the
          // V's side, which the collar doesn't start from; the wing on main started 3 cm round from it, or there was none).
          if (corners) {
            for (const [k, c] of [[0, 0], [1, C - 1]]) {
              const gap = Math.hypot(...stand(c, 0).map((x, i) => x - corners[k][i]));
              expect(gap, `${n} undone: her ${k ? 'right' : 'left'} wing starts ${(gap * 100).toFixed(1)} cm from its corner of the V`).toBeLessThan(0.015);
            }
          }
          if (!SHIRTS[shirtKind].lies) continue;
          // In front of where her hair falls (60 degrees either side of her front: behind that the shirt stops at her hair), no point of
          // the fall stands more than a centimetre off the shirt, her body, the tie or its own stand.
          let worst = 0;
          let where = '';
          for (let c = 0; c < C; c++) {
            // The columns are evenly spaced round her neck from one end to the other, the long way round, by the back.
            const a = left + ((TAU - right - left) * c) / (C - 1);
            if (Math.min(a, TAU - a) > Math.PI / 3) continue;
            for (let r = 1; r < rows; r++) {
              const d = off(fall(c, r));
              if (d > worst) [worst, where] = [d, `column ${c}, row ${r}`];
            }
          }
          expect(worst, `${n} undone: ${where} ${(worst * 100).toFixed(1)} cm off`).toBeLessThan(0.01);
        }
      }, 120000);
    }
  });
}
