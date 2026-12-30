import * as THREE from 'three';

// How the barn find looks: its materials weathered towards rust and dust, and the old tarp that covers it. Procedural, no assets.

const RUST = new THREE.Color(0x7a4423);
const DUST = new THREE.Color(0x9a8f7c);

/** A material with a colour to weather, and the shine it may have. */
export type Colourable = THREE.Material & { color: THREE.Color; roughness?: number; metalness?: number };
export const colourable = (m: THREE.Material): m is Colourable => 'color' in m && m.color instanceof THREE.Color;

/**
 * Gives every part of the model its own copy of its material (the quad bodies share some) and pulls the colour towards rust on the
 * metal and dust on everything, so it looks as if it has stood for years. Rubber and glass stay mostly dark.
 */
export function weatherModel(model: THREE.Object3D, { rust = 0.3, dust = 0.22 }: { rust?: number; dust?: number } = {}): void {
  const copies = new Map<THREE.Material, THREE.Material>();
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const own: THREE.Material | THREE.Material[] | null = o.material;
    if (!own || Array.isArray(own) || own.transparent) return;
    let m = copies.get(own);
    if (!m) {
      const copy = own.clone();
      // Every material on a vehicle has a colour; the JavaScript threw on one without, at its colour, and this throws the same, naming it.
      if (!colourable(copy)) throw new TypeError(`weatherModel: ${o.name}'s material has no colour`);
      // A clone loses the mud coat's shader patch (and with it the wear layer): keep it.
      copy.onBeforeCompile = own.onBeforeCompile;
      copy.customProgramCacheKey = own.customProgramCacheKey;
      const metal = (copy.metalness ?? 0) > 0.3 ? 1 : 0.35;
      copy.color.lerp(RUST, rust * metal);
      copy.color.lerp(DUST, dust);
      copy.roughness = Math.min(1, (copy.roughness ?? 0.6) + 0.35);
      copy.metalness = (copy.metalness ?? 0) * 0.5;
      copies.set(own, copy);
      m = copy;
    }
    o.material = m;
  });
  // The model's own handles on materials (the headlamp's lens the game lights, the seat the frost settles on) must follow the clones, or the
  // lamp is lit in a material no mesh uses any more.
  for (const [k, v] of Object.entries(model.userData)) {
    const copy = v instanceof THREE.Material ? copies.get(v) : undefined;
    if (copy) model.userData[k] = copy;
  }
}

/**
 * The highest surface at each point of a grid over the quad, in bodyRoot space: `nx` by `nz` cells over x -0.95..0.95 and z -1.45..1.4,
 * found by dropping a ray on every one (the wheels and seat included; the tarp, the damage planes and the lamps' sprites are not). 0 where
 * nothing is there.
 */
function sampleHeights(model: THREE.Object3D, nx: number, nz: number) {
  const root = model.getObjectByName('bodyRoot');
  // Every vehicle model has its body's root; the JavaScript threw at the next line without one, and this throws the same, naming it.
  if (!root) throw new TypeError('buildTarp: the model has no bodyRoot');
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat: THREE.Material | THREE.Material[] | null = o.material;
    const one = Array.isArray(mat) ? undefined : mat; // a list of materials has no visible or opacity of its own, so is kept, as it was
    // (not the tarp, the damage, the invisible box you look at to get on, or a lamp's faked beam)
    if (o.visible && o.name !== 'tarp' && !/proxy|beam|halo/i.test(o.name) && !o.userData.rustyDamage && one?.visible !== false && !(one?.transparent && one.opacity < 0.05)) meshes.push(o);
  });
  const heights = new Float32Array((nx + 1) * (nz + 1));
  // Rasterised, not ray-cast: every triangle is laid flat on the grid (in bodyRoot space) and each sample point it covers keeps the highest
  // surface seen. The same thirteen sample points round every grid point as the rays had (so a thin bar or grip between points is not missed),
  // but one pass over the triangles instead of ten thousand rays through all of them: 600 ms of the load for a bike of 30,000 triangles.
  const dx = 1.9 / nx;
  const dz = 2.85 / nz;
  const OFFS = [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04], [0.04, 0.04], [-0.04, 0.04], [0.04, -0.04], [-0.04, -0.04], [0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]];
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    if (!pos) continue;
    const index = mesh.geometry.index;
    m.multiplyMatrices(inv, mesh.matrixWorld);
    const tris = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < tris; t++) {
      const [ia, ib, ic] = index ? [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2];
      a.fromBufferAttribute(pos, ia).applyMatrix4(m);
      b.fromBufferAttribute(pos, ib).applyMatrix4(m);
      c.fromBufferAttribute(pos, ic).applyMatrix4(m);
      const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(det) < 1e-12) continue; // edge-on from above: it covers no sample
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - 0.04 + 0.95) / dx));
      const i1 = Math.min(nx, Math.floor((Math.max(a.x, b.x, c.x) + 0.04 + 0.95) / dx));
      const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - 0.04 + 1.45) / dz));
      const j1 = Math.min(nz, Math.floor((Math.max(a.z, b.z, c.z) + 0.04 + 1.45) / dz));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = -0.95 + i * dx;
          const z = -1.45 + j * dz;
          let top = heights[j * (nx + 1) + i];
          for (const [ox, oz] of OFFS) {
            const px = x + ox;
            const pz = z + oz;
            const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / det;
            const l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / det;
            const l3 = 1 - l1 - l2;
            if (l1 < 0 || l2 < 0 || l3 < 0) continue;
            const y = l1 * a.y + l2 * b.y + l3 * c.y;
            if (y > top) top = y;
          }
          heights[j * (nx + 1) + i] = top;
        }
      }
    }
  }
  return heights;
}

/** The same heights without a model to look at: a hump for the body, the bars standing up, the racks and the wheels. For tests. */
function guessHeights(nx: number, nz: number) {
  const bump = (x: number, z: number, cx: number, cz: number, sx: number, sz: number, h: number, p = 4) => h * Math.exp(-(Math.abs((x - cx) / sx) ** p + Math.abs((z - cz) / sz) ** p));
  const heights = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = -0.95 + (1.9 * i) / nx;
      const z = -1.45 + (2.85 * j) / nz;
      heights[j * (nx + 1) + i] = Math.max(bump(x, z, 0, 0, 0.85, 1.25, 0.98), bump(x, z, 0, 0.46, 0.75, 0.22, 1.24, 3), bump(x, z, 0, -0.95, 0.5, 0.2, 1.05), bump(x, z, 0, 0.85, 0.5, 0.25, 0.95));
    }
  }
  return heights;
}

const TARP_REST = 0.015; // m: the hem's height over flat ground as built, before it is laid on the real floor
/** m over the floor under it that the hem lies, once laid (`layTarpOnFloor`): clear of the slab, and still lying on it to the eye. */
export const TARP_HEM_LIFT = 0.012;
const TARP_CLEAR = 0.04; // m: the floor the folds keep over what is under the cloth (#1618): at least 1 cm between two of the grid's points, after TARP_FALL
const TARP_FALL = 0.03; // m a cell that floor falls away from what stands up, so the cloth rounds over the bars
const TARP_FADE = 0.2; // m: a fold that would dip the cloth has gone where it stands this close over what it covers (#1618)
const TARP_POOL = 0.3; // m: the cloth lower than this over the ground is the part that pools, and is carried with the hem when it is laid

/**
 * A faded blue tarp thrown over it: a cloth laid over the quad's own shape (found by dropping rays on a grid over it, so the bars stand up
 * under it and the wheels and racks make their bumps), draped down to the ground all round, with folds and a few creases. Without a
 * `model` it drapes over a guess at the shape. Sits in bodyRoot space; the ground is its y 0.
 */
export function buildTarp(model: THREE.Object3D | null = null): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const NX = 22;
  const NZ = 32;
  const raw = model ? sampleHeights(model, NX, NZ) : guessHeights(NX, NZ);
  const at = (a: Float32Array, i: number, j: number) => a[Math.min(NZ, Math.max(0, j)) * (NX + 1) + Math.min(NX, Math.max(0, i))];
  // Spread what stands up two cells out each way, falling off 3.5 cm a cell (cloth cannot dip between a rack and a bar), then soften it so it falls away smoothly.
  let h = new Float32Array(raw.length);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    let m = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) m = Math.max(m, at(raw, i + di, j + dj) - 0.035 * Math.hypot(di, dj));
    h[j * (NX + 1) + i] = m;
  }
  for (let pass = 0; pass < 1; pass++) {
    const next = new Float32Array(h.length);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      let sum = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) sum += at(h, i + di, j + dj) * (di || dj ? 1 : 2);
      next[j * (NX + 1) + i] = sum / 10;
    }
    h = next;
  }
  for (let k = 0; k < h.length; k++) h[k] = Math.max(h[k], raw[k] + 0.11); // never under what it covers
  // What it covers, each point taking the highest of its cell's neighbours less `TARP_FALL` a cell, so the folds below cannot dip the cloth into a
  // grip or a rack between two points (#1618): a fold can take up to 12 cm off, more than the 11 cm the cloth stands over what it covers. Taken
  // whole, a neighbour's height left the cloth flat-topped over the bars.
  const cover = new Float32Array(raw.length);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    let m = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) m = Math.max(m, at(raw, i + di, j + dj) - TARP_FALL * Math.hypot(di, dj));
    cover[j * (NX + 1) + i] = m;
  }
  // The mesh: a finer grid over the same area, heights interpolated, folds added, the border brought down to the ground.
  const MX = 44;
  const MZ = 64;
  const pos: number[] = [];
  const idx: number[] = [];
  const sample = (u: number, v: number, a0 = h) => {
    const fx = u * NX;
    const fz = v * NZ;
    const i = Math.min(NX - 1, Math.floor(fx));
    const j = Math.min(NZ - 1, Math.floor(fz));
    const tx = fx - i;
    const tz = fz - j;
    const a = at(a0, i, j) * (1 - tx) + at(a0, i + 1, j) * tx;
    const b = at(a0, i, j + 1) * (1 - tx) + at(a0, i + 1, j + 1) * tx;
    return a * (1 - tz) + b * tz;
  };
  const hem: number[] = [];
  for (let j = 0; j <= MZ; j++) {
    for (let i = 0; i <= MX; i++) {
      const u = i / MX;
      const v = j / MZ;
      const x = -0.95 + 1.9 * u;
      const z = -1.45 + 2.85 * v;
      let y = sample(u, v);
      const border = Math.min(u, 1 - u, v, 1 - v);
      const fold = 0.045 * Math.sin(x * 11 + z * 3.5) + 0.035 * Math.sin(z * 8 - x * 3) + 0.018 * Math.sin((x + z) * 19) + 0.02 * Math.sin(x * 5 - z * 9);
      if (y > 0.05) {
        // Folds only where it is lifted. One that would dip it fades out as the cloth nears what it covers, so it lies smooth over the bars rather
        // than creased into them, and the floor under it is only a backstop (a hard one leaves the cloth flat-topped where it holds).
        const under = sample(u, v, cover);
        const floor = under + TARP_CLEAR;
        let f = fold * Math.min(1, y * 1.6);
        if (f < 0 && under > 0.05) f *= Math.min(1, Math.max(0, (y - floor) / TARP_FADE)); // (on the floor round it, every fold stays)
        y = Math.max(y + f, floor);
      }
      y = border < 0.02 ? TARP_REST : Math.max(TARP_REST, y);
      hem.push(border < 0.02 ? 1 : 0);
      // Where it comes down to the ground it spreads a little, the way a dropped cloth pools.
      const spread = y < 0.3 ? 1 + (0.3 - y) * 0.12 : 1;
      pos.push(x * spread, y, z * (1 + (spread - 1) * 0.6));
    }
  }
  for (let j = 0; j < MZ; j++) {
    for (let i = 0; i < MX; i++) {
      const a = j * (MX + 1) + i;
      const b = a + 1;
      const c = a + MX + 1;
      idx.push(a, c, b, b, c, c + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.rest = Float32Array.from(pos.filter((_, k) => k % 3 === 1)); // each point's height over flat ground, for layTarpOnFloor
  g.userData.hem = Uint8Array.from(hem);
  // Pulled towards the camera harder than the barn's slab is (its polygonOffset is -2), so the hem lying a centimetre over it is not lost under it
  // from across the barn, where a centimetre is less than the depth buffer can tell apart at that angle (#1525).
  const material = new THREE.MeshStandardMaterial({ color: 0x4a6470, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const tarp = new THREE.Mesh(g, material);
  tarp.name = 'tarp';
  tarp.userData.closed = true; // down over the lot, until it is pulled off (rustyDamage.ts): what is under it is left out from far off (world/farDetail.ts)
  tarp.castShadow = tarp.receiveShadow = true; // a shape under the barn's lit lamp throws its shadow like any vehicle (#465)
  return tarp;
}

/**
 * Lays the tarp's hem on the floor its vehicle stands on, as it stands now (#1525): `floorAt(x, z)` is the floor's height in the world there (the barn's
 * slab, not the ground under it). The hem goes `TARP_HEM_LIFT` over it, the low cloth that pools round it is lifted with it where the floor is higher
 * (less the higher it is, none past `TARP_POOL`), and nothing is left under the floor. Built, the tarp sits on its vehicle's own y 0, which a quad on its springs, or on a slab, is not.
 */
export function layTarpOnFloor(tarp: THREE.Mesh, floorAt: ((x: number, z: number) => number) | null | undefined): void {
  const g = tarp.geometry;
  const rest: Float32Array | undefined = g.userData.rest;
  const hem: Uint8Array = g.userData.hem;
  if (!rest || !floorAt) return;
  const pos = g.attributes.position;
  tarp.updateWorldMatrix(true, false);
  const e = tarp.matrixWorld.elements;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k);
    const z = pos.getZ(k);
    // The world's x, z of this point at the floor, and the tarp's own y that puts it there (the matrix's second row, solved for y).
    const wx = e[0] * x + e[4] * rest[k] + e[8] * z + e[12];
    const wz = e[2] * x + e[6] * rest[k] + e[10] * z + e[14];
    const floor = (floorAt(wx, wz) + TARP_HEM_LIFT - e[1] * x - e[9] * z - e[13]) / e[5];
    const y0 = rest[k];
    // Raised only: lowered, the cloth would come down off the wheels' sides it was draped clear of. On a floor lower than it, only the hem drops to it.
    const carried = y0 + Math.max(0, floor - TARP_REST) * Math.max(0, 1 - (y0 - TARP_REST) / TARP_POOL);
    pos.setY(k, hem[k] ? floor : Math.max(floor, carried));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
}
