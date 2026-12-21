import { describe, it, expect } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';

// The skin in an open polo's V (#1858), in a file of its own so it runs beside the other outfit tests (#2008).

describe("the skin in an open polo's V", () => {
  // Only the points it draws are sent to the GPU (#1858): the cuts left two in three to four in five behind, made again at every button.
  it('keeps no point its triangles do not use, and draws the same triangles in the same places', async () => {
    const lib = await import('../src/npc/outfit.ts');
    const { insetPatch } = await import('../src/npc/polo.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const { id, rig } of await buildAllGirls({ paint: true })) {
      const params = CHARACTERS.find((c) => c.id === id).params;
      for (const poloOpen of [1, 3]) {
        lib.refitOutfit(rig, { ...lib.OUTFITS[params.outfit], style: completeStyle({ kind: 'polo' }), poloOpen });
        const vees = rig.outfitParts.filter((m) => m.name === 'poloVee');
        expect(vees, `${id}, ${poloOpen} undone`).toHaveLength(1);
        const geo = vees[0].geometry;
        const used = new Set(geo.index.array);
        expect(used.size, `${id}, ${poloOpen} undone`).toBe(geo.attributes.position.count);
        // The same triangles as the patch before it was compacted, corner by corner, in the same order.
        const made = [...rig.wardrobe.values()].find((w) => w.made?.inset)?.made;
        const patch = insetPatch(lib.bodyData(rig, lib.bodyMesh(rig)), made.built.vee, made.spec);
        // The mesh is made from the inset as built, its index the inset's own.
        expect(Array.from(geo.index.array), `${id}, ${poloOpen} undone`).toEqual(made.inset.tris.flat());
        expect(geo.attributes.position.count, `${id}, ${poloOpen} undone`).toBe(made.inset.verts.length);
        expect(vees[0].userData.shakeFrom, `${id}, ${poloOpen} undone`).toEqual(made.inset.verts.map((q) => q.from));
        // Corner by corner, the same place, shading, weights and point of her it shakes with as before it was compacted.
        const corners = (m) => m.tris.flat().map((i) => [m.verts[i].bind, m.shade[i], m.verts[i].weights, m.verts[i].from]);
        expect(corners(made.inset), `${id}, ${poloOpen} undone`).toEqual(corners(patch));
        expect(patch.verts.length, `${id}, ${poloOpen} undone: the patch had points to spare`).toBeGreaterThan(geo.attributes.position.count);
      }
    }
  }, 90000);
});
