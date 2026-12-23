import * as THREE from 'three';
import { LANE_WIDTH, LaneShades, laneAt } from './mowLanes.ts';
import type { MowGrid } from './mowing.ts';

// What the mown lawns look like (world/mowing.ts, #1401): drawn in the ground itself, so nothing standing on a lawn is ever covered by them. One
// texture over the lawns, made at load, holds each lane's shade (mowLanes.ts): pale in red where it was cut going up the lawn, dark in green
// coming back, fading as the grass grows over the days; the ground's shader (terrain.ts, `lawnPatch`) lays the two shades over the grass. It is
// written again a few times a second while the mowing changes it, and sent to the GPU whole (the garden's is about 200 by 140 texels).

const REDRAW_EVERY = 0.25; // seconds between redraws of the lawns once they have changed
const TEXEL = LANE_WIDTH / 6; // metres a texel: six to a lane, so the lanes' edges (counted from the lawn's edge) fall on texels' edges
const PAD = 1; // texels of nothing round the lawns, so the ground beyond them reads no stripe

/** The terrain's uniforms for the stripes (terrain.ts's `lawnPatch`), which the ground's shader reads. */
export interface LawnPatch { map: { value: THREE.Texture }; origin: { value: THREE.Vector2 }; size: { value: THREE.Vector2 } }

export class MowView {
  declare grid: Pick<MowGrid, 'lawns' | 'dirty' | 'stripe' | 'p'>;
  declare since: number;
  declare lastDay: number | null;
  declare shades: LaneShades[];
  declare texelOf: Int32Array;
  declare pale: Float32Array;
  declare dark: Float32Array;
  declare data: Uint8Array;
  declare tex: THREE.DataTexture;

  /** `patch` is the terrain's `lawnPatch`: pointed at the stripes' texture here, at load. */
  constructor({ grid, patch }: { grid: Pick<MowGrid, 'lawns' | 'dirty' | 'stripe' | 'p'>, patch: LawnPatch }) {
    this.grid = grid;
    this.since = REDRAW_EVERY;
    this.lastDay = null;
    const cell = grid.p.cell;
    this.shades = grid.lawns.map((l) => new LaneShades(l, cell));
    const offsets: number[] = [];
    let n = 0;
    for (const s of this.shades) {
      offsets.push(n);
      n += s.pale.length;
    }
    this.pale = new Float32Array(n);
    this.dark = new Float32Array(n);
    const rects = grid.lawns.map((l) => l.rect);
    const minX = Math.min(...rects.map((r) => r.minX)) - PAD * TEXEL;
    const minZ = Math.min(...rects.map((r) => r.minZ)) - PAD * TEXEL;
    const nx = Math.ceil((Math.max(...rects.map((r) => r.maxX)) - minX) / TEXEL - 1e-6) + PAD;
    const nz = Math.ceil((Math.max(...rects.map((r) => r.maxZ)) - minZ) / TEXEL - 1e-6) + PAD;
    // Which lane's stretch each texel shows, found once: by the texel's middle, so a lane's edge is where the lanes say, not where a cell's is.
    this.texelOf = new Int32Array(nx * nz).fill(-1);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const x = minX + (ix + 0.5) * TEXEL;
        const z = minZ + (iz + 0.5) * TEXEL;
        const j = rects.findIndex((r) => x >= r.minX && x < r.maxX && z >= r.minZ && z < r.maxZ);
        if (j < 0) continue;
        const r = rects[j];
        const lanes = this.shades[j].lanes;
        const along = lanes.alongX ? x - r.minX : z - r.minZ;
        const seg = Math.min(lanes.segs - 1, Math.floor(along / cell));
        this.texelOf[iz * nx + ix] = offsets[j] + laneAt(lanes, lanes.alongX ? z - r.minZ : x - r.minX) * lanes.segs + seg;
      }
    }
    this.data = new Uint8Array(nx * nz * 4);
    const tex = new THREE.DataTexture(this.data, nx, nz, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; // a lane's edge is a soft texel wide
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.tex = tex;
    patch.map.value = tex;
    patch.origin.value.set(minX, minZ);
    patch.size.value.set(nx * TEXEL, nz * TEXEL);
  }

  /** Redraws what has changed, a few times a second (and at once when the day turns, so the stripes fade). */
  update(dt: number, day: number): void {
    this.since += dt;
    if (!this.grid.dirty && day === this.lastDay) return;
    if (this.since < REDRAW_EVERY) return;
    this.since = 0;
    this.lastDay = day;
    this.grid.dirty = false;
    this.draw(day);
  }

  draw(day: number): void {
    let at = 0;
    this.grid.lawns.forEach((lawn, j) => {
      const s = this.shades[j];
      s.update(lawn, (i) => this.grid.stripe(lawn, i, day));
      this.pale.set(s.pale, at);
      this.dark.set(s.dark, at);
      at += s.pale.length;
    });
    const { data, texelOf, pale, dark } = this;
    for (let t = 0; t < texelOf.length; t++) {
      const k = texelOf[t];
      if (k < 0) continue;
      data[t * 4] = Math.round(pale[k] * 255);
      data[t * 4 + 1] = Math.round(dark[k] * 255);
    }
    this.tex.needsUpdate = true;
  }

  /** Forces a redraw (a load, the panel). */
  refresh(day: number): void {
    this.grid.dirty = true;
    this.since = REDRAW_EVERY;
    this.update(0, day);
  }
}
