import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { pose, POSES, posedPoints, shakeWith } from './helpers/clothesThrough.js';
import { buildAllGirls } from './helpers/girlModels.js';

// Jess's polo open at the neck while her body gives with the shake (#1687). Her skin in the open V is a copy of her own faces lifted
// 0.8 mm off her, and her body under it is painted the polo's colour: weighed for the shake on its own, it moved up to 18 mm from the
// spot it was cut from at the shake's furthest, and the polo's colour came through. The shake must leave every point of it in front of its spot on her: half that lift, or as near as it is held still at a crease.

const OPENS = [3, 5]; // buttons undone: two done up, and all of them open
const WAYS = { up: [0, 1, 0], down: [0, -1, 0], forward: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
const HELD_LEAST = 0.0004; // metres off her: a point of it held still nearer than this is close enough to flicker with her body
const HALF_LIFT = 0.0004; // half the V's skin's lift off her (0.8 mm, polo.js buildInset)
const NEARER = 0.00025; // metres short of that, or of its gap held still where that is less (a crease), a point of it may come

// At her ordinary figure and at the one she had until #2302, where the shake throws her furthest.
describe.each([['natural', 1.5], ['large', 3]])("Jess's open polo while her body shakes, %s", (figure, leastCm) => {
  let rig;
  let base;
  beforeAll(async () => {
    const { OUTFITS } = await import('../src/npc/outfit.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    [{ rig }] = await buildAllGirls({ paint: true, only: 'jess', figure });
    base = OUTFITS[CHARACTERS.find((c) => c.id === 'jess').params.outfit];
  }, 60000);
  afterEach(() => shakeWith(null));

  for (const open of OPENS) {
    it(`keeps the skin in the V on her body, in front of it, at ${open} buttons undone and the shake at its furthest`, async () => {
      const { restyle, bodyMesh } = await import('../src/npc/outfit.ts');
      const { completeStyle } = await import('../src/npc/outfits.ts');
      const { BodyShake } = await import('../src/npc/bodyShakeView.ts');
      const { figureOf } = await import('../src/npc/figures.ts');
      const { bust, waist, hips } = figureOf('jess', figure);
      restyle(rig, { ...base, poloOpen: open }, completeStyle({ kind: 'polo' }));
      const body = bodyMesh(rig);
      let vee = null;
      rig.root.traverse((o) => o.name === 'poloVee' && (vee = o));
      expect(vee?.userData.shakeFrom?.length).toBe(vee.geometry.attributes.position.count);
      // Drawn on both sides: a few of its pieces deep in the crease under her bust are turned over, and culled they left a hole (#1726).
      expect(vee.material.side).toBe(THREE.DoubleSide);
      const drawn = [...new Set(vee.geometry.index.array)]; // the points it draws: a cut keeps the ones outside it, unused
      expect(drawn.every((i) => vee.userData.shakeFrom[i].length > 0)).toBe(true); // every one knows where on her it is
      const shaker = new BodyShake(rig, { figure: () => ({ bust, waist, hips }) });
      const at = (pts, i) => new THREE.Vector3().fromArray(pts, i * 3);
      let worst = { nearer: 0 };
      let leastHeld = { gap: Infinity };
      for (const [poseName, p] of Object.entries({ stood: POSES.stood, driving: POSES.driving })) {
        await pose(rig, p);
        // How far each point is from its spot held still in this pose (her skinning bends the lift a little), and then shaken.
        const gaps = () => {
          const mine = posedPoints(vee);
          const hers = posedPoints(body);
          return drawn.map((i) => {
            const spot = new THREE.Vector3();
            for (const [j, w] of vee.userData.shakeFrom[i]) spot.addScaledVector(at(hers, j), w);
            return { out: at(mine, i).sub(spot), spot };
          });
        };
        const still = gaps();
        // Held still: at a crease the lift leans off her faces and leaves some points a tenth of a millimetre off her.
        for (const { out, spot } of still) if (out.length() < leastHeld.gap) leastHeld = { gap: out.length(), where: `${poseName}, at ${spot.toArray().map((n) => n.toFixed(3))}` };
        for (const [way, dir] of Object.entries(WAYS)) {
          for (const spring of Object.values(shaker.state)) spring.x = dir.map((d) => d * 100); // far past where the offset tops out
          shaker.update(0);
          shakeWith(shaker.uniform.value);
          gaps().forEach(({ out, spot }, i) => {
            // How much nearer her it is, the way it stood off her held still.
            const held = still[i].out.length();
            const left = out.dot(still[i].out.clone().normalize()); // in front of her now
            const nearer = Math.min(held, HALF_LIFT) - left; // short of what it had, or of half its lift if it had more
            if (nearer > worst.nearer) worst = { nearer, held, left, where: `${poseName}, shaken ${way}, at ${spot.toArray().map((n) => n.toFixed(3))}` };
          });
          shakeWith(null);
        }
      }
      expect(shaker.bustCm).toBeGreaterThan(leastCm);
      // Where it is all but on her at a crease, it is drawn a hair nearer than its depth, so her body doesn't flicker through there.
      if (leastHeld.gap < HELD_LEAST) expect(vee.material.polygonOffset && vee.material.polygonOffsetFactor < 0, `the skin in the V ${(leastHeld.gap * 1000).toFixed(2)} mm off her held still, ${leastHeld.where}`).toBe(true);
      expect(worst.nearer, `the skin in the V ${(worst.left * 1000).toFixed(2)} mm in front of its spot on her (${(worst.held * 1000).toFixed(2)} mm held still), ${worst.where}`).toBeLessThan(NEARER);
    }, 60000);
  }
});
