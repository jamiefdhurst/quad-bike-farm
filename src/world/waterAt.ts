// The farm's standing and running water as one answer (#1216): the stream, the river and the brook, the wood's and the pit's ponds and the far pond.
// The placement rules (farmPlacement.js) and the hedges (props.ts `buildHedges`, which stop at the water's edge) ask the same thing.
import { pondsOf, pondSheet, type LandmarkPlace } from './fieldLandmarks.ts';

type WaterAt = (x: number, z: number) => number;

/** What the water reads of `createTerrainHeight`'s answer: each part that knows its own water, where the farm has it. */
export interface WaterParts {
  heightAt: WaterAt;
  hill?: { waterAt: WaterAt } | null;
  woods?: { waterAt: WaterAt } | null;
  quarry?: { waterAt: WaterAt } | null;
  brook?: { waterAt: WaterAt } | null;
}

/**
 * `layout` is the farm's (its far pond is one of its field landmarks), `heights` `createTerrainHeight`'s answer, whose `hill`, `woods`, `quarry` and
 * `brook` each know their own water. The answer is how deep the water is at (x, z), game metres (0 on dry ground, 1 anywhere under the far pond's
 * water as it is drawn, not out to its dish's dry edge, where its alders stand: #2139).
 */
export function farmWaterAt(layout: { fieldLandmarks: LandmarkPlace[] }, heights: WaterParts): WaterAt {
  const h = heights;
  const ponds = pondsOf(layout).map((spot) => pondSheet(spot, h.heightAt));
  return (x: number, z: number): number => Math.max(h.hill?.waterAt(x, z) ?? 0, h.woods?.waterAt(x, z) ?? 0, h.quarry?.waterAt(x, z) ?? 0, h.brook?.waterAt(x, z) ?? 0, ponds.some((p) => p.covers(x, z)) ? 1 : 0);
}
