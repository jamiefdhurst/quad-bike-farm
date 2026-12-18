import * as THREE from 'three';
import type { SnowClear } from './snowClear.ts';

// What the snow blade's strip looks like (#1344): the grid (snowClear.ts) handed to the ground's shader as one texture over the whole farm, a
// texel a cell, which the terrain reads through the uniforms in its `snowClear` (terrain.ts; the GLSL is in snowCoat.ts). The texture is made
// with the view, at load (#1806), and given the grid's bytes and sent the first time anything is cleared; after that only the rows that changed
// are sent to the GPU, a run of texels each.

/** The terrain's `snowClear` uniforms the view fills in. */
export interface SnowClearUniforms {
  map: { value: THREE.Texture | null };
  origin: { value: THREE.Vector2 };
  size: { value: THREE.Vector2 };
  cell: { value: number };
}

export class SnowClearView {
  declare grid: SnowClear;
  declare u: SnowClearUniforms;
  declare tex: THREE.DataTexture;
  declare sent: boolean;

  /** `grid`: a SnowClear. `uniforms`: the terrain's `snowClear` ({ map, origin, size, cell }). */
  constructor({ grid, uniforms }: { grid: SnowClear, uniforms: SnowClearUniforms }) {
    this.grid = grid;
    this.u = uniforms;
    const tex = new THREE.DataTexture(null, grid.cols, grid.rows, THREE.RGBAFormat); // its bytes come with the first clearing
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.tex = tex;
    this.sent = false;
  }

  update(): void {
    const g = this.grid;
    if (!g.data) return;
    if (!this.sent) {
      const tex = this.tex;
      tex.image.data = g.data;
      tex.needsUpdate = true;
      this.sent = true;
      this.u.map.value = tex;
      this.u.origin.value.set(g.minX, g.minZ);
      this.u.size.value.set(g.cols * g.cell, g.rows * g.cell);
      this.u.cell.value = g.cell;
      g.takeDirty(); // the first upload sends it all
      return;
    }
    const d = g.takeDirty();
    if (!d) return;
    const run = (d.c1 - d.c0 + 1) * 4;
    for (let r = d.r0; r <= d.r1; r++) this.tex.addUpdateRange((r * g.cols + d.c0) * 4, run);
    this.tex.needsUpdate = true;
  }
}
