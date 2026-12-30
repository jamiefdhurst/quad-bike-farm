import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { bothSides, netSkin } from './detail/plastics.ts';
import { bentTube, lathe } from './quadGeometry.ts';

// What the Farm 300's rider looks down at (#2331): a grey moulded cover open at the top, which the bars and cables come up out of, with three
// lamps and the key in its face, and ahead of it a round speedo in a black cup on a stalk up the front of the cowl. Measured off the photos the
// plastics were (farm300Deck.ts). The cover is 2 cm up and 2 cm forward of the real one's place, to stand round the game's bars, and the speedo
// 6 cm back and 4 cm up, clear of the back of a girl sat on the front rack. Pure geometry; the faces are drawn in dash.ts.

/** The cover's place in the quad's own frame, over the photo's: the game's bars stand further forward than the real ones. */
const SHIFT = [0.02, 0.02] as const;
/** Its outline seen from the side, as [z, y]: from under the front of it, up its apron and over the lip, down in where the bars come out, over the top and down its face. */
const APRON: readonly (readonly [number, number])[] = [[0.440, 0.932], [0.481, 0.932], [0.495, 0.944], [0.454, 0.987], [0.446, 0.985]];
const FACE: readonly (readonly [number, number])[] = [[0.386, 0.996], [0.380, 1.009], [0.368, 1.012], [0.288, 0.941], [0.296, 0.932], [0.340, 0.932]];
const SCOOP: readonly (readonly [number, number])[] = [[0.428, 0.973], [0.410, 0.971], [0.396, 0.978]];
export const POD_HALF = 0.078;

/** Where its face is, for the lamps and the key drawn on it: the middle in the quad's frame, how far it leans back, and its size in metres. */
export const POD_FACE = (() => {
  const [top, foot] = [FACE[2], FACE[3]];
  const [dz, dy] = [top[0] - foot[0], top[1] - foot[1]];
  return { y: (top[1] + foot[1]) / 2 + SHIFT[0], z: (top[0] + foot[0]) / 2 + SHIFT[1], lean: Math.atan2(dz, dy), h: Math.hypot(dy, dz), w: POD_HALF * 2 };
})();

/** The speedo's face in the quad's frame: its middle, how far it leans back, its radius, and how deep its cup is. */
export const SPEEDO = { y: 1.055, z: 0.515, lean: 1.13, r: 0.040, deep: 0.050 };

/** A frame on that face, its middle at the origin: +x to your right as you sit, +y up it, +z out of it. */
export const farm300Face = (): THREE.Matrix4 => {
  const [c, s] = [Math.cos(POD_FACE.lean), Math.sin(POD_FACE.lean)];
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, c, s), new THREE.Vector3(0, s, -c)).setPosition(0, POD_FACE.y, POD_FACE.z);
};
/** The two hollows in it, in that frame (#2366): the lamps' shallow one, and the key's, deep at the top and running out at its foot. */
export const LAMP_WELL = { x: [-0.047, -0.024, -0.001], y: -0.015, deep: 0.004 } as const;
export const KEY_WELL = { x: 0.0445, y: -0.0140 } as const;

/** The flat of the face with its hollows let into it: what `band` leaves a gap for. */
function hollowedFace(): THREE.BufferGeometry {
  const ring = (cx: number, cy: number, w: number, h: number, r: number): THREE.Vector2[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => [0, 1, 2].map((i) => {
    const a = ((q + i / 2) * Math.PI) / 2;
    return new THREE.Vector2(cx + sx * (w / 2 - r) + r * Math.cos(a), cy + sy * (h / 2 - r) + r * Math.sin(a));
  }));
  const wells: [THREE.Vector2[], (y: number) => number][] = [
    [ring(LAMP_WELL.x[1], LAMP_WELL.y, 0.0740, 0.0250, 0.0080), () => LAMP_WELL.deep],
    [ring(KEY_WELL.x, KEY_WELL.y, 0.0370, 0.0500, 0.0160), (y) => 0.0085 + (y - KEY_WELL.y) * 0.22],
  ];
  const [u, v] = [POD_HALF - 0.013, POD_FACE.h / 2];
  const face = new THREE.Shape([[-u, -v], [u, -v], [u, v], [-u, v]].map(([x, y]) => new THREE.Vector2(x, y)));
  face.holes = wells.map(([edge]) => new THREE.Path(edge));
  const skins = [new THREE.ShapeGeometry(face).toNonIndexed()];
  for (const [edge, deep] of wells) {
    const floor = new THREE.ShapeGeometry(new THREE.Shape(edge)).toNonIndexed();
    const p = floor.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -deep(p.getY(i)));
    const wall = edge.flatMap((a, i) => {
      const b = edge[(i + 1) % edge.length];
      return [a.x, a.y, 0, a.x, a.y, -deep(a.y), b.x, b.y, -deep(b.y), a.x, a.y, 0, b.x, b.y, -deep(b.y), b.x, b.y, 0];
    });
    skins.push(floor, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)));
  }
  for (const g of skins) {
    g.deleteAttribute('uv');
    g.computeVertexNormals();
  }
  return mergeGeometries(skins).applyMatrix4(farm300Face());
}

type Flat = readonly (readonly [number, number])[];

/** A run of the outline skinned right across, its long edges rounded over into the sides, and the middle of its run `flat` left out. */
const band = (line: Flat, flat = -1): THREE.BufferGeometry => netSkin(bandRows(line), { crease: 0.9, gap: flat < 0 ? null : { rows: [flat, flat + 1], cols: [0, 1] } });

function bandRows(line: Flat): Vec3[][] {
  return line.map(([z, y], i): Vec3[] => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nz, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; // out of the outline, which runs over the top from front to back
    const inset = (x: number, d: number): Vec3 => [x, y + SHIFT[0] + ny * -d, z + SHIFT[1] + nz * -d];
    return [inset(0, 0), inset(POD_HALF - 0.013, 0), inset(POD_HALF - 0.004, 0.003), inset(POD_HALF, 0.011)];
  });
}

/** The grey cover, in the quad's frame. */
export function farm300PodGeometry(): THREE.BufferGeometry {
  const mid: [number, number] = [0.39, 0.955];
  // Its sides, from the rounded edges' own last points, so neither stands proud of the other.
  const lip = SCOOP.map(([z, y]) => {
    const l = Math.hypot(z - mid[0], y - mid[1]);
    return new THREE.Vector2(z + SHIFT[1] - ((z - mid[0]) / l) * 0.009, y + SHIFT[0] - ((y - mid[1]) / l) * 0.009);
  });
  const edge = (run: Flat) => bandRows(run).map((row) => new THREE.Vector2(row[3][2], row[3][1]));
  const wall = new THREE.ShapeGeometry(new THREE.Shape([...edge(APRON), ...lip, ...edge(FACE)])).rotateY(-Math.PI / 2).translate(POD_HALF, 0, 0).toNonIndexed();
  wall.deleteAttribute('uv');
  wall.computeVertexNormals();
  return mergeGeometries([bothSides(mergeGeometries([band(APRON), band(FACE, 2), wall])), hollowedFace()]);
}

/** The speedo's black cup and its rim, about its own face: the dial's middle at the origin, looking along -Z as every dash does. */
export function speedoCup(): THREE.BufferGeometry {
  const { r, deep } = SPEEDO;
  return lathe([[0.001, -deep], [r - 0.006, -deep], [r - 0.003, -deep + 0.004], [r - 0.001, -0.006], [r + 0.002, -0.004], [r + 0.002, 0.003], [r - 0.002, 0.004], [r - 0.0025, -0.001], [0.001, -0.001]], 28).rotateX(-Math.PI / 2);
}

/** What holds it up: a stalk close down the front of the cowl, welded to the rack's back rail, a stay from each side of the cowl, up in front of the grey cover, and its cable. */
export function speedoStand(): THREE.BufferGeometry[] {
  const { y, z } = SPEEDO;
  const stay: Vec3[] = [[0.0955, 0.867, 0.488], [0.090, 0.893, 0.512], [0.062, 0.934, 0.540], [0.024, y - 0.070, z + 0.020], [0, y - 0.060, z + 0.018]];
  return [
    bentTube([[0, y - 0.040, z + 0.014], [0, 0.940, 0.528], [0, 0.872, 0.572], [0, 0.829, 0.601]], 0.0055, { bend: 0.03, steps: 3 }),
    bentTube(stay, 0.0045, { bend: 0.03, steps: 3 }), bentTube(stay.map(([x, a, b]): Vec3 => [-x, a, b]), 0.0045, { bend: 0.03, steps: 3 }),
    bentTube([[-0.012, y - 0.044, z + 0.018], [-0.020, 0.950, 0.535], [-0.016, 0.868, 0.586], [-0.030, 0.796, 0.652], [-0.034, 0.774, 0.662]], 0.0042, { bend: 0.03, steps: 3 }),
    ...[[0.0945, 0.871, 0.492], [-0.0945, 0.871, 0.492], [-0.0307, 0.7925, 0.6545]].map(([x, h, d]) => new THREE.SphereGeometry(0.0085, 8, 4).deleteAttribute('uv').translate(x, h, d)), // a grommet where each goes in
  ];
}
