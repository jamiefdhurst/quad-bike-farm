import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './girlModels.js';
import { buildTop, buildInset, logoThread, LOGO_THREADS, POLO } from '../../src/npc/polo.ts';
import { applySkinDir, rayHit, vec } from '../../src/npc/garmentMesh.ts';
import { buildTie, TIE } from '../../src/npc/tie.ts';

// The polo on each girl (#572): its placket ending a little past her bust, and the logo stitched in a colour that stands out. Split between
// files that run side by side (#2008): `want` names the tests a file runs, and the girls a test that looks at each in turn looks at.

const hex = (h) => [0, 2, 4].map((k) => parseInt(h.slice(1 + k, 3 + k), 16) / 255);

/** The polo's tests named in `want`, on the girls at `want.figure` (npc/figures.ts; the default figure without one). */
export function poloSuite(want) {
  const at = want.figure ? `, ${want.figure}` : '';
  if (want.logo) describe("the polo's logo", () => {
    it('is embroidered in a coloured thread that stands out from the shirt', () => {
      expect(logoThread(hex('#d9661f'))).toBe('#22335e'); // navy on orange
      expect(logoThread(hex('#a3161f'))).toBe('#d1a93a'); // gold on red
      expect(logoThread(hex('#26365e'))).toBe('#d1a93a'); // gold on navy
      for (const shirt of ['#c9a227', '#3a5690', '#2e4a3a', '#ffffff', '#202020']) {
        const thread = logoThread(hex(shirt));
        expect(LOGO_THREADS).toContain(thread);
        expect(thread).not.toBe(shirt);
      }
    });
  });

  if (want.polo || want.skin) describe(`the polo on each girl${at}`, () => {
    // Built straight on her body as the game builds it, every triangle counted as cloth (the stand-in texture here has no paint).
    let girls;
    beforeAll(async () => {
      const { bodyData, bodyMesh } = await import('../../src/npc/outfit.ts');
      girls = (await buildAllGirls({ figure: want.figure })).map(({ id, rig }) => {
        const data = { ...bodyData(rig, bodyMesh(rig)), paint: () => 'skin' };
        return { id, rig, data, ...buildTop(data, POLO) };
      });
    }, 60000);

    // Her front, as she stands: the furthest forward each set of points reaches in 1 cm bands below her neck bone, across the
    // middle of either breast (measured from her front's middle, which her pose carries off her neck's line).
    const front = (data, verts) => {
      const neck = data.bones.Neck;
      const bands = new Map();
      for (const { rest: [x, y, z] } of verts) {
        const dx = Math.abs(x - data.middle(y));
        if (dx < 0.03 || dx > 0.09 || z < neck[2]) continue;
        const k = Math.round((neck[1] - y) * 100);
        bands.set(k, Math.max(bands.get(k) ?? -Infinity, z));
      }
      return bands;
    };
    const fullest = (bands) => [...bands.entries()].filter(([k]) => k >= 8 && k <= 20).reduce((a, b) => (b[1] > a[1] ? b : a));

    if (want.polo) it('ends its placket a little past her bust', () => {
      for (const { id, data, placket } of girls) {
        const skin = front(data, data.verts);
        // The bottom of her bust: the lowest band under its fullest point where her body still stands well forward of her chest.
        const chest = Math.min(...[...skin.entries()].filter(([k]) => k >= 24 && k <= 30).map(([, z]) => z));
        const [tipBand, tip] = fullest(skin);
        const bust = Math.max(...[...skin.entries()].filter(([k, z]) => k >= tipBand && k <= 28 && z > (tip + chest) / 2).map(([k]) => k));
        const below = (data.bones.Neck[1] - Math.min(...placket.verts.map((v) => v.rest[1]))) * 100;
        expect(below, id).toBeGreaterThan(bust);
        expect(below, id).toBeLessThan(bust + 5);
      }
    });

    if (want.polo) it('lays the skin in an open V with nothing turned inside out, however far it is undone', () => {
      // Each piece faces the way her skin under it does (#1134): lifted along the normal at each corner, thin pieces across her creases
      // turned over, 12 to 78 of them on Jess.
      for (const { id, data } of girls) {
        for (let open = 1; open <= POLO.buttons.length; open++) {
          const p = { ...POLO, open };
          const { vee } = buildTop(data, p);
          if (!vee) continue;
          const inset = buildInset(data, vee, p);
          for (const t of inset.tris) {
            const [a, b, c] = t.map((i) => inset.verts[i].rest);
            const n = vec.cross(vec.sub(b, a), vec.sub(c, a));
            const skin = t.map((i) => applySkinDir(inset.verts[i].skin, inset.verts[i].normal)).reduce((s, x) => vec.add(s, x), [0, 0, 0]);
            // A hairline has no facing to see: under 0.3 mm across (twice its area over its longest side), as a sliver laid flat on its
            // line under her collarbone is once cut and lifted (#1143). Any other piece faces out with her skin.
            const longest = Math.max(...[[a, b], [b, c], [c, a]].map(([u, w]) => Math.hypot(...vec.sub(u, w))));
            if (Math.hypot(...n) / longest < 0.0003) continue;
            // Under the cloth past the V (#1726), deep in the crease under her bust, a few pieces turn over: it's drawn on both sides.
            if ([a, b, c].every((r) => vee.field({ rest: r }) < -0.003)) continue;
            // Side-on isn't over: past square by more than garmentMesh.ts's own margin is (one of Amy's is at 93 degrees, #2302).
            expect(vec.dot(vec.norm(n), vec.norm(skin)), `${id}, ${open} undone`).toBeGreaterThan(-0.1);
          }
          expect(inset.tris.length, `${id}, ${open} undone`).toBeGreaterThan(100);
        }
      }
    });

    for (const who of want.skin ?? []) it(`carries her skin on under the cloth past the V and down her middle, behind the cloth everywhere it goes (${who})`, async () => {
      // Looking down an open neck from above, you see past the V's edges into the gap between the cloth and her, and down between
      // her breasts behind the cloth bridged across them, where her body is painted the polo's colour (#1726).
      const { bodyData, bodyMesh } = await import('../../src/npc/outfit.ts');
      expect(girls.filter((g) => g.id === who), who).toHaveLength(1);
      for (const { id, rig, data } of girls.filter((g) => g.id === who)) {
        const covered = { ...bodyData(rig, bodyMesh(rig), { cover: true }), paint: () => 'skin' };
        for (let open = 1; open <= 5; open++) {
          const p = { ...POLO, open };
          const { shell, placket, vee } = buildTop(covered, p);
          const inset = buildInset(data, vee, p);
          const used = [...new Set(inset.tris.flat())].map((i) => inset.verts[i]);
          const X = data.middle;
          const tag = `${id}, ${open} undone`;
          // Past the V's edges, either side of it, by nearly its reach.
          for (const side of [-1, 1]) {
            const past = used.filter((v) => Math.sign(v.rest[0] - X(v.rest[1])) === side && v.rest[1] > vee.bottom && vee.field(v) < -(POLO.insetReach - 0.006));
            expect(past.length, `${tag}, side ${side}`).toBeGreaterThan(0);
          }
          // And down her middle below its point, past the bottom of the placket.
          expect(Math.min(...used.filter((v) => Math.abs(v.rest[0] - X(v.rest[1])) < 0.01).map((v) => v.rest[1])), tag).toBeLessThan(vee.end - POLO.insetPast + 0.015);
          // Everywhere it goes past the V the cloth is in front of it: a ray straight forward from each point more than 6 mm past the
          // edge meets the shirt or its placket (nearer the edge, at her bust's inner swell, the cloth's edge stands a few millimetres nearer her middle
          // than the skin's, so a sliver of it is seen face on through the V, as it should be). And none of it is ever in front of the
          // cloth: a ray straight back from it meets no shirt within 3 cm.
          const bare = [];
          const outside = [];
          for (const v of used) {
            if (v.rest[1] > vee.top - 0.005 || vee.field(v) > -0.002) continue;
            const from = vec.add(v.rest, [0, 0, -0.0005]);
            if (vee.field(v) < -0.006 && !rayHit(shell, from, [0, 0, 1]) && !rayHit(placket, from, [0, 0, 1])) bare.push([vee.top - v.rest[1], v.rest[0] - X(v.rest[1])].map((n) => n.toFixed(3)));
            const back = rayHit(shell, v.rest, [0, 0, -1]);
            if (back && back.t < 0.03) outside.push([vee.top - v.rest[1], v.rest[0] - X(v.rest[1]), back.t].map((n) => n.toFixed(3)));
          }
          expect(outside, tag).toEqual([]);
          expect(bare, tag).toEqual([]);
        }
      }
    }, 120000);

    if (want.polo) it('runs its placket down the middle of her front, not straight down from her neck', () => {
      // She stands turned a little, so at her bust her middle is about 3 cm to her left of her neck (#1134).
      for (const { id, data, placket } of girls) {
        const neck = data.bones.Neck;
        const y = neck[1] - 0.14; // across her bust
        const row = placket.verts.filter((v) => Math.abs(v.rest[1] - y) < 0.004 && v.rest[2] > neck[2]);
        const xs = row.map((v) => v.rest[0]);
        const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
        expect(Math.abs(data.middle(y) - neck[0]), id).toBeGreaterThan(0.015);
        expect(Math.abs(centre - data.middle(y)), id).toBeLessThan(0.006);
      }
    });
  });

  if (want.bust) describe(`every top over her bust (#1143)${at}`, () => {
    // Every top the girls wear, cut from the covered body as the game cuts it (bustPatch.js, coverBust), on both girls: none of its
    // cloth over her bust faces into her (folded over, or inside her). Her bust here is her breasts, her cleavage and under them, as
    // seen from the front (BUST below, in figure.js's body frame); the turned-in strips along a top's edges face her by design.
    const BUST = { below: 0.42, above: 0.92, across: 0.28, front: 0.05 };
    let girls;
    beforeAll(async () => {
      const THREE = await import('three');
      const { bodyData, bodyMesh } = await import('../../src/npc/outfit.ts');
      const { bodyFrame } = await import('../../src/npc/figure.ts');
      const { buildCropTop } = await import('../../src/npc/crop.ts');
      const { JUMPER, COAT, PLAID, SHIRT } = await import('../../src/npc/polo.ts');
      const tops = [
        ['polo done up', { ...POLO, open: 0 }],
        ['polo half undone', { ...POLO, open: 3 }],
        ['polo all undone', { ...POLO, open: 5 }],
        ['plaid', PLAID],
        ['shirt', SHIRT],
        ['jumper', JUMPER],
        ['wax jacket', COAT],
      ];
      girls = (await buildAllGirls({ figure: want.figure })).map(({ id, rig }) => {
        const body = bodyMesh(rig);
        const frame = bodyFrame(body);
        const real = bodyData(rig, body);
        const data = { ...bodyData(rig, body, { cover: true }), paint: () => 'skin' };
        const v = new THREE.Vector3();
        const flat = (verts, tris) => frame.toBody(Float32Array.from(tris.flatMap((t) => t.flatMap((i) => v.fromArray(verts[i].bind).applyMatrix4(real.fromRoot).toArray()))));
        const her = frame.toBody(body.geometry.attributes.position.array);
        const made = tops.map(([name, spec]) => {
          const { shell } = buildTop(data, spec);
          return [name, flat(shell.verts, shell.tris.filter((t) => !t.every((i) => shell.verts[i].apart)))];
        });
        const crop = buildCropTop(data);
        if (crop) made.push(['crop-top', flat(crop.shell.verts, crop.shell.tris)]);
        return { id, her, made, covered: !!body.userData.cover };
      });
    }, 120000);

    it('is cut from a covered body on both girls', () => {
      for (const { id, covered } of girls) expect(covered, id).toBe(true);
    });

    it('has no cloth over her bust facing into her, on either girl, in any top', async () => {
      const { clothFacingIn, foldedOver } = await import('../../src/npc/facing.ts');
      for (const { id, her, made } of girls) {
        expect(made.length, id).toBe(8);
        for (const [name, cloth] of made) {
          const bad = clothFacingIn(cloth, her, BUST);
          if (process.env.SHOW) for (const t of bad) console.log('BAD', id, name, foldedOver(cloth, BUST).has(t) ? 'folded' : 'inside', [0, 1, 2].map((j) => ((cloth[t * 9 + j] + cloth[t * 9 + 3 + j] + cloth[t * 9 + 6 + j]) / 3).toFixed(3)).join(','));
          if (!process.env.SHOW) expect(bad.length, `${id} in her ${name}`).toBe(0);
        }
      }
    });
  });

  if (want.under) describe('a top under a jumper or a wax jacket (#1143)', () => {
    // Under a layer the top is drawn only where it can be seen: from below, the polo came a few millimetres through Jess's jumper where
    // the cloth under her bust comes back on to her belly.
    it('is hidden where the layer covers it, and shows at its neck', async () => {
      const { bodyData, bodyMesh } = await import('../../src/npc/outfit.ts');
      const { hiddenUnder, JUMPER, COAT } = await import('../../src/npc/polo.ts');
      for (const { id, rig } of await buildAllGirls({ figure: want.figure })) {
        const data = { ...bodyData(rig, bodyMesh(rig), { cover: true }), paint: () => 'skin' };
        const polo = buildTop(data, { ...POLO, open: 0 }).shell;
        const neck = data.bones.Neck;
        // Less under the wax jacket, whose two fronts meet down her middle under its flap: along that seam the top is still drawn.
        for (const [name, spec, most] of [['jumper', JUMPER, 0.9], ['wax jacket', COAT, 0.8]]) {
          const hidden = hiddenUnder(polo, buildTop(data, spec).shell);
          // Her front from her waist to well below her neck: all but the points along the layer's own seams hidden.
          const front = polo.verts.map((v, i) => [v, i]).filter(([v]) => v.rest[2] > neck[2] + 0.03 && v.rest[1] > data.waist + 0.08 && v.rest[1] < neck[1] - 0.15);
          expect(front.filter(([, i]) => hidden[i]).length / front.length, `${id}, ${name}`).toBeGreaterThan(most);
          // Its neck's edge (the collar is sewn on to it) never hidden.
          const edge = polo.verts.map((v, i) => [v, i]).filter(([v]) => v.edge === 'neck');
          expect(edge.length, `${id}, ${name}`).toBeGreaterThan(10);
          expect(edge.filter(([, i]) => hidden[i]).length, `${id}, ${name}`).toBe(0);
        }
      }
    }, 120000);
  });

  if (want.reshape) describe('her clothes as the game puts them on (#1143)', () => {
    let girls;
    beforeAll(async () => {
      girls = await buildAllGirls({ figure: want.figure });
    }, 120000);
    it('reshapes her live with her hair tied back, keeping her paint on her (a new bust size gives her body a different number of corners)', async () => {
      const { reshapeFigure, refitOutfit, OUTFITS, bodyMesh } = await import('../../src/npc/outfit.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      for (const { id, rig } of girls) {
        const { params } = CHARACTERS.find((c) => c.id === id);
        const base = OUTFITS[params.outfit];
        const outfit = { ...base, style: { ...base.style, ponytail: true } };
        refitOutfit(rig, outfit);
        for (const bust of [params.bust + 0.3, params.bust]) {
          expect(() => reshapeFigure(rig, { bust, waist: params.waist, hips: params.hips }, outfit), id).not.toThrow();
          const uv = bodyMesh(rig).geometry.attributes.uv;
          expect(uv.count, id).toBe(bodyMesh(rig).geometry.attributes.position.count);
          // Her neckline cut into them: every UV in the texture's left half, or on the neckline strip in its right.
          const off = Array.from({ length: uv.count }, (_, i) => uv.getX(i)).filter((x) => x > 0.5001 && Math.abs(x - 0.75) > 1e-4);
          expect(off.length, `${id} at bust ${bust}`).toBe(0);
        }
        refitOutfit(rig, base);
      }
    }, 240000);
  });

  if (want.opening || want.shirt) describe('an open neck, however far undone (#1497)', () => {
    // The polo (1 to 5 undone) and the shirt and tie (1 to 7, loosened) on both girls, cut from the covered body as the game builds
    // them: the V's edge and the half-plackets along it never pass inside her (at the V's edge a placket's ray went through the opening
    // on to the back of the shirt, a strip through her), and the tie lies in front of her.
    let girls;
    beforeAll(async () => {
      const { bodyData, bodyMesh } = await import('../../src/npc/outfit.ts');
      girls = (await buildAllGirls({ figure: want.figure })).map(({ id, rig }) => {
        const body = bodyMesh(rig);
        const own = bodyData(rig, body);
        const data = { ...bodyData(rig, body, { cover: true }), paint: () => 'skin' };
        return { id, own, data };
      });
    }, 120000);

    // Her front as she stands, from in front: how far forward the first of her a ray meets is at (x, y).
    const surface = (own) => {
      const neck = own.bones.Neck;
      const front = { verts: own.verts, tris: [] };
      for (let t = 0; t < own.index.length; t += 3) {
        const tri = [own.index[t], own.index[t + 1], own.index[t + 2]];
        // Wholly below her neck: a triangle reaching up to her chin or jaw stands far out in front of her chest.
        if (tri.every((i) => own.verts[i].rest[1] < neck[1] + 0.02) && tri.some((i) => own.verts[i].rest[2] > neck[2] - 0.02 && own.verts[i].rest[1] > neck[1] - 0.45)) front.tris.push(tri);
      }
      return (x, y) => {
        const h = rayHit(front, [x, y, neck[2] + 0.6], [0, 0, -1]);
        return h ? neck[2] + 0.6 - h.t : -Infinity;
      };
    };
    // How many of these points are inside her (behind her front by more than half a millimetre). From 1.5 cm under the neckline down
    // (her collarbone, and the V): any higher, a ray from in front meets her chin first.
    const inside = (zAt, verts) => verts.filter(({ rest: [x, y, z] }) => z < zAt(x, y) - 0.0005).length;

    if (want.opening) it("keeps the polo's opening and its half-plackets outside her at every number undone", () => {
      for (const { id, own, data } of girls) {
        const zAt = surface(own);
        for (let open = 1; open <= POLO.buttons.length; open++) {
          const { shell, placket, vee } = buildTop(data, { ...POLO, open });
          const edge = shell.verts.filter((v) => v.edge === 'neck' && v.rest[1] < vee.top - 0.015 && v.rest[2] > data.bones.Neck[2]);
          expect(edge.length, `${id}, ${open} undone`).toBeGreaterThan(0);
          expect(inside(zAt, edge), `${id}'s polo edge, ${open} undone`).toBe(0);
          // And lies back on her, not out on the cloth bridged across her cleavage: the fronts stood up to a centimetre or more off
          // her bust round the V (hugOpening). Between its point and the neckline, where it is laid back in full.
          expect(inside(zAt, placket.verts.filter((v) => v.rest[1] < vee.top - 0.015)), `${id}'s polo placket, ${open} undone`).toBe(0);
        }
      }
    });

    for (const who of want.shirt ?? []) it(`opens the shirt all the way down, wider with each, its edge outside her and the tie in front of her (${who})`, async () => {
      const { SHIRT_ROLLED } = await import('../../src/npc/polo.ts');
      expect(girls.filter((g) => g.id === who), who).toHaveLength(1);
      for (const { id, own, data } of girls.filter((g) => g.id === who)) {
        const zAt = surface(own);
        let wide = 0;
        for (let open = 1; open <= SHIRT_ROLLED.studs; open++) {
          const spec = { ...SHIRT_ROLLED, open };
          const { shell, placket, vee } = buildTop(data, spec);
          expect(vee.halfWidth(vee.top), `${id}'s shirt, ${open} undone`).toBeGreaterThanOrEqual(wide);
          wide = vee.halfWidth(vee.top);
          const edge = shell.verts.filter((v) => v.edge === 'neck' && v.rest[1] < vee.top - 0.015 && v.rest[2] > data.bones.Neck[2]);
          expect(inside(zAt, edge), `${id}'s shirt edge, ${open} undone`).toBe(0);
          expect(inside(zAt, placket.verts.filter((v) => v.rest[1] < vee.top - 0.015)), `${id}'s shirt placket, ${open} undone`).toBe(0);
          const inset = buildInset(own, vee, spec);
          const tie = buildTie(data, { top: placket.top, ground: [shell, placket, inset], loose: true, drop: 0.025, vee, placketWidth: spec.placketWidth, buttons: placket.buttons });
          expect(tie, `${id}'s tie, ${open} undone`).not.toBe(null);
          expect(inside(zAt, tie.verts.filter((v) => v.rest[1] < vee.top - 0.015)), `${id}'s tie, ${open} undone`).toBe(0);
          // Loosened at the collar, not knotted at her waist however far it is undone.
          expect(placket.top - tie.knotTop, `${id}'s knot, ${open} undone`).toBeLessThanOrEqual(TIE.looseMost + 1e-9);
        }
        // All the way down, the widest of them at the neck.
        expect(wide, id).toBeGreaterThan(0.05);
      }
    }, 90000); // about 13 s alone, but over 40 s in a full parallel run, locally and on CI
  });
}
