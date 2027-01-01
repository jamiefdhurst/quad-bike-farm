// The numbers the Old Pit's plants once drew from its stream, still drawn so that what is dealt after them stands where it did (#1004). Pure: no Three.js, as the
// pit's builder (quarryProps.ts) and the placement list (pitPlaces.ts) both take them before they deal the site. And what the relics' materials draw as they
// are made, which the list takes without making them: a texture of rust takes more or fewer by what it draws, so no count of one holds on every farm (#1593).

import { inPlantsWay } from './plantSite.ts';
import { skipDraws } from './propStreams.ts';
import type { Quarry } from './quarry.ts';

const TAU = Math.PI * 2;

/**
 * The draws the pit's plants took from its stream before #1004 (when `quarryPlants` dealt 90 bushes, 6 trees, 64 boulders and 9 big ones from it,
 * and the scrub and boulders drew their turns and shapes from it after), taken again in the same order and number, so everything dealt after them
 * from the pit's stream (the fence, the container, the cabin, the drums and tyres, the dead trees, the signs, the pond and the boundary) stands
 * exactly where it did. The plants now come from a stream of their own, so changing them never moves the relics again.
 * How many it takes depends on the pit, so the placement list runs it too rather than skipping a count (#1593).
 */
export function takeOldPlantDraws(quarry: Quarry, random: () => number): void {
  const { rect, was: { pit } } = quarry; // the pit as it was first dealt, or moving a heap off the climb would move every relic
  const patch = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.07 + z * 0.05 + 0.7) + 0.25 * Math.sin(z * 0.1 - x * 0.045 + 2.1);
  let bushes = 0;
  for (let tries = 0; bushes < 90 && tries < 20000; tries++) {
    const a = random() * TAU;
    let x;
    let z;
    if (random() < 0.65) {
      const p = quarry.frameAt(a, quarry.rimAt(a) + 2 + random() * 9);
      x = p.x;
      z = p.z;
    } else {
      x = rect.minX + 3 + random() * (rect.maxX - rect.minX - 6);
      z = rect.minZ + 3 + random() * (rect.maxZ - rect.minZ - 6);
    }
    if (random() > 0.25 + 0.75 * patch(x, z)) continue;
    if (!quarry.plantOk(x, z)) continue;
    random();
    bushes++;
  }
  const trees: number[][] = [];
  for (let tries = 0; trees.length < 6 && tries < 4000; tries++) {
    const x = rect.minX + 6 + random() * (rect.maxX - rect.minX - 12);
    const z = rect.minZ + 6 + random() * (rect.maxZ - rect.minZ - 12);
    if (!quarry.plantOk(x, z, 7)) continue;
    if (trees.some(([tx = NaN, tz = NaN]) => Math.hypot(tx - x, tz - z) < 12)) continue;
    random();
    trees.push([x, z]);
  }
  const [startX = NaN, startZ = NaN] = quarry.climb.points[0] ?? [];
  let boulders = 0;
  for (let tries = 0; boulders < 64 && tries < 5000; tries++) {
    const a = random() * TAU;
    const run = quarry.runAt(a);
    const p = quarry.frameAt(a, quarry.floorEdge(a) + (random() - 0.35) * run * 0.7);
    if (quarry.waterAt(p.x, p.z) > 0 || pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r)) continue;
    if (quarry.roadNear(p.x, p.z).d < quarry.roadHalf + 1.2) continue;
    if (inPlantsWay(pit, p.x, p.z, 0.6)) continue;
    if (Math.hypot(p.x - startX, p.z - startZ) < 4) continue;
    random();
    random();
    boulders++;
  }
  const big: number[][] = [];
  for (let tries = 0; big.length < 9 && tries < 3000; tries++) {
    const a = random() * TAU;
    const p = quarry.frameAt(a, quarry.floorEdge(a) - 2 - random() * 12);
    if (quarry.waterAt(p.x, p.z) > 0 || quarry.roadNear(p.x, p.z).d < 8) continue;
    if (pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r + 1.5) || inPlantsWay(pit, p.x, p.z, 1.5)) continue;
    if (Math.hypot(p.x - startX, p.z - startZ) < 9) continue;
    if (big.some(([bx = NaN, bz = NaN]) => Math.hypot(bx - p.x, bz - p.z) < 6)) continue;
    random();
    big.push([p.x, p.z]);
  }
  // The scrub: each bush hawthorn (a turn) or gorse (a turn and two stretches), the gorse clump's seven lumps of 80 faces, and each tree's model and turn.
  for (let i = 0; i < bushes; i++) {
    if (random() < 0.5) random();
    else for (let k = 0; k < 3; k++) random();
  }
  for (let k = 0; k < 7; k++) {
    random();
    if (k) random();
    random();
    for (let f = 0; f < 80 * 5; f++) random();
  }
  for (let i = 0; i < trees.length * 2; i++) random();
  // The boulders: four draws each, a rock's shape for each of four lots, a turn for each big one and a shape for each of three lots.
  const rockDraws = (): void => {
    random();
    for (let i = 0; i < 3 + Math.floor(random() * 3); i++) for (let k = 0; k < 3; k++) random();
    random();
    random();
  };
  for (let i = 0; i < boulders * 4; i++) random();
  for (let i = 0; i < Math.min(4, boulders); i++) rockDraws();
  for (let i = 0; i < big.length; i++) random();
  for (let i = 0; i < Math.min(3, big.length); i++) rockDraws();
}

/** `n` blotches' draws: `before` numbers, a colour (one, or two where it isn't the first of its three) and `after` more. */
function blots(random: () => number, n: number, before: number, after: number): void {
  for (let i = 0; i < n; i++) {
    skipDraws(random, before);
    if (random() >= 0.5) random();
    skipDraws(random, after);
  }
}

/** What quarryTextures.ts `rustTexture` draws: 90 blotches, 40 streaks and 6 patches of old paint. */
export function rustDraws(random: () => number): void {
  blots(random, 90, 3, 0);
  skipDraws(random, 40 * 4 + 6 * 4);
}

/**
 * The numbers the excavator's old textures took (#556, #1003), taken and dropped, as many as they were for the same streams: `random` is the pit's own,
 * which deals the drums and the dead trees after it, and `wear` the relics' weathering, which the drums' rust is drawn from next.
 */
export function oldPaintDraws(random: () => number, wear: () => number): void {
  for (const rust of [0.6, 0.8]) {
    blots(random, 26, 3, 1);
    skipDraws(random, 40 * 4);
    skipDraws(wear, 40 * 4 + 700 * 3 + Math.ceil(28 * rust) * 7 + Math.ceil(34 * rust) * 4);
  }
  rustDraws(random);
  skipDraws(wear, (9 + Math.floor(wear() * 5)) * 15 + 3 * 17);
}
