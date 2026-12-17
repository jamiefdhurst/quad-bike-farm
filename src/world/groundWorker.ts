// A worker that works out a band of the ground's 1 m grid (#1107): given the farm's layout and a range of columns, the heights there, from
// the same terrainHeight.ts the game uses, so they are the very numbers the game would have worked out itself. groundSampler.js runs several.

import { Track } from './track.ts';
import { createTerrainHeight } from './terrainHeight.ts';
import { sampleColumns } from './groundTiles.ts';
import type { TerrainLayout } from './terrainHeight.ts';
import type { Bounds } from './groundTiles.ts';

/** A band to work out: the farm's layout, the grid's bounds and the columns from `ix0` up to `ix1` (groundSampler.ts). */
interface GroundJob { layout: TerrainLayout & { trackPoints: number[][] }; bounds: Bounds; ix0: number; ix1: number }

self.onmessage = ({ data: { layout, bounds, ix0, ix1 } }: MessageEvent<GroundJob>) => {
  try {
    const heights = createTerrainHeight(layout, new Track(layout.trackPoints));
    const out = sampleColumns(bounds, heights.heightAt, ix0, ix1);
    self.postMessage({ ix0, out }, { transfer: [out.buffer] });
  } catch (err) {
    self.postMessage({ ix0, error: String(err instanceof Error ? err.message : err) });
  }
};
