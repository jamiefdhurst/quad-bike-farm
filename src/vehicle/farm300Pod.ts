import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { bothSides, netSkin, otherSide } from './detail/plastics.ts';
import { bentTube, lathe } from './quadGeometry.ts';

// What the Farm 300's rider looks down at (#2331): a grey moulded cover open at the top, which the bars and cables come up out of, with three
// lamps and the key in its face, and ahead of it a round speedo in a black cup on a stalk up the front of the cowl. Measured off the photos the
// plastics were (farm300Deck.ts), and the cover's own shape off the ones taken close to it (#2366), as wide for its height as the real one from
// the same place. It is 2 cm up and 2 cm forward of the real one's, to stand round the game's bars, and the speedo 6 cm back and 4 cm up, clear
// of the back of a girl sat on the front rack. Pure geometry; the faces are drawn in dash.ts.

/** Where the flat of its face is, for the lamps and the key in it: the middle in the quad's frame, how far it leans back, and what is drawn on it, in metres. */
export const POD_FACE = { y: 0.9965, z: 0.348, lean: 0.845, h: 0.106, w: 0.144 } as const;
/** How far along the flat runs from there, down and up, and each side: past it the moulding rounds over. */
const FLAT = { low: -0.0400, high: 0.0210, half: 0.070 } as const;
const onFace = (v: number): [number, number] => [POD_FACE.y + v * Math.cos(POD_FACE.lean), POD_FACE.z + v * Math.sin(POD_FACE.lean)];
/** The crown behind the shoulder, which the maker's name is on: its rear and front edges, as [y, z]. */
const CROWN: readonly (readonly [number, number])[] = [[1.0185, 0.3770], [1.0265, 0.4230]];

/** The lip under the key hangs below the rest of the foot: across from the middle (+x to your right as you sit) and how far below. */
const KEY_LIP: readonly (readonly [number, number])[] = [[0.0170, 0], [0.0320, 0.0060], [0.0560, 0.0060]];

type Rib = { at: readonly [number, number]; half: number; low: number; out: readonly [number, number] };
const [FACING, UP] = [[Math.sin(POD_FACE.lean), -Math.cos(POD_FACE.lean)], [0.985, -0.171]] as const;
/** Its foot, turned under, then its body up over the shoulder and along the crown to the edge of the opening and down inside: [y, z], how wide it is to each side there, how low its side comes and which way it faces. */
const FOOT: readonly Rib[] = [
  { at: [0.9590, 0.3260], half: 0.0800, low: 0.9590, out: FACING }, { at: [0.9620, 0.3175], half: 0.0845, low: 0.9585, out: FACING }, { at: onFace(FLAT.low), half: 0.0880, low: 0.9580, out: FACING },
];
const BODY: readonly Rib[] = [
  FOOT[2], { at: onFace(FLAT.high), half: 0.0920, low: 0.9545, out: FACING },
  { at: [1.0148, 0.3685], half: 0.0915, low: 0.9535, out: [0.900, -0.436] }, { at: CROWN[0], half: 0.0905, low: 0.9525, out: UP }, { at: CROWN[1], half: 0.0880, low: 0.9490, out: UP },
  { at: [1.0255, 0.4290], half: 0.0878, low: 0.9485, out: UP }, { at: [1.0190, 0.4320], half: 0.0870, low: 0.9480, out: UP }, { at: [0.9800, 0.4320], half: 0.0870, low: 0.9480, out: UP },
];
/** How its sides roll over from the flat of it: in from its widest, and down from its top. */
const ROLL: readonly (readonly [number, number])[] = [[0.0125, 0.0014], [0.0052, 0.0054], [0.0012, 0.0118], [0, 0.0210]];

/** The loop round the front of the opening, which the bars go out over at each side: its outer edge from the body forward to the middle, how high it stands, how wide it is and how far its outside falls away. */
const LOOP: readonly { at: readonly [number, number]; high: number; wide: number; fall: number; low: number }[] = [
  { at: [0.0870, 0.4260], high: 0.9600, wide: 0.010, fall: 0.004, low: 0.9480 }, { at: [0.0870, 0.4500], high: 0.9560, wide: 0.010, fall: 0.004, low: 0.9470 },
  { at: [0.0800, 0.4760], high: 0.9660, wide: 0.016, fall: 0.010, low: 0.9470 }, { at: [0.0660, 0.4960], high: 0.9780, wide: 0.028, fall: 0.020, low: 0.9490 },
  { at: [0.0400, 0.5080], high: 0.9850, wide: 0.035, fall: 0.025, low: 0.9510 }, { at: [0, 0.5110], high: 0.9860, wide: 0.036, fall: 0.026, low: 0.9515 },
];

/** The speedo's face in the quad's frame: its middle, how far it leans back, its radius, and how deep its cup is. */
export const SPEEDO = { y: 1.055, z: 0.515, lean: 1.13, r: 0.040, deep: 0.050 };

/** A frame on that face, its middle at the origin: +x to your right as you sit, +y up it, +z out of it. */
export const farm300Face = (): THREE.Matrix4 => {
  const [c, s] = [Math.cos(POD_FACE.lean), Math.sin(POD_FACE.lean)];
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, c, s), new THREE.Vector3(0, s, -c)).setPosition(0, POD_FACE.y, POD_FACE.z);
};
/** Where its lamps and its key are, in that frame (#2366), each down in a hollow that is deep at the top and runs out at its foot. */
export const LAMP_WELL = { x: [-0.047, -0.024, -0.001], y: -0.015, deep: 0.0045 } as const;
export const KEY_WELL = { x: 0.0445, y: -0.0140 } as const;

/** The flat of the face with its hollows let into it, their edges rolled over so that they read as one moulding: what the body's net leaves a gap for. */
function hollowedFace(): THREE.BufferGeometry {
  const ring = (cx: number, cy: number, w: number, h: number, r: number): THREE.Vector2[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => [0, 1, 2].map((i) => {
    const a = ((q + i / 2) * Math.PI) / 2;
    return new THREE.Vector2(cx + sx * (w / 2 - r) + r * Math.cos(a), cy + sy * (h / 2 - r) + r * Math.sin(a));
  }));
  const wells = [
    { x: LAMP_WELL.x[1], y: -0.0125, w: 0.0800, h: 0.0350, r: 0.0100, deep: 0.0048, fall: 0.24 },
    { x: KEY_WELL.x, y: KEY_WELL.y, w: 0.0480, h: 0.0560, r: 0.0210, deep: 0.0095, fall: 0.30 },
  ];
  const { half: u, low, high } = FLAT;
  const face = new THREE.Shape([[-u, low], ...KEY_LIP.map(([x, d]) => [x, low - d]), [u, low], [u, high], [-u, high]].map(([x, y]) => new THREE.Vector2(x, y)));
  face.holes = wells.map(({ x, y, w, h, r }) => new THREE.Path(ring(x, y, w, h, r)));
  const skins = [new THREE.ShapeGeometry(face).toNonIndexed()];
  for (const { x, y, w, h, r, deep, fall } of wells) {
    const depth = (at: number) => deep + (at - y) * fall;
    const inner = ring(x, y, w - 0.0130, h - 0.0130, r - 0.0030);
    const rings = [ring(x, y, w, h, r), ring(x, y, w - 0.0040, h - 0.0040, r - 0.0010), inner];
    const across = [0, 0.8, 0].map((k) => (i: number) => rings[0][i].clone().sub(new THREE.Vector2(x, y)).normalize().multiplyScalar(-k));
    const at = (n: number, i: number): [Vec3, THREE.Vector3] => {
      const p = rings[n][i];
      const a = across[n](i);
      return [[p.x, p.y, -depth(p.y) * [0, 0.28, 1][n]], new THREE.Vector3(a.x, a.y + (n === 2 ? fall : 0), 1).normalize()];
    };
    const [spots, faces]: [number[], number[]] = [[], []];
    for (let n = 0; n < 2; n++) {
      inner.forEach((_, i) => {
        const j = (i + 1) % inner.length;
        for (const [p, q] of [at(n, i), at(n + 1, i), at(n + 1, j), at(n, i), at(n + 1, j), at(n, j)]) { spots.push(...p); faces.push(q.x, q.y, q.z); }
      });
    }
    const floor = new THREE.ShapeGeometry(new THREE.Shape(inner)).toNonIndexed();
    const f = floor.attributes.position;
    for (let i = 0; i < f.count; i++) f.setZ(i, -depth(f.getY(i)));
    floor.computeVertexNormals();
    skins.push(floor, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(faces, 3)));
  }
  for (const g of skins) g.deleteAttribute('uv');
  return mergeGeometries(skins).applyMatrix4(farm300Face());
}

/** A flat on the crown for the maker's name, as `farm300Face` is on the face: its middle at the origin. */
export function farm300Crown(): THREE.Matrix4 {
  const [[y0, z0], [y1, z1]] = CROWN;
  const [c, s] = [y1 - y0, z1 - z0].map((d) => d / Math.hypot(y1 - y0, z1 - z0));
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, c, s), new THREE.Vector3(0, s, -c)).setPosition(0, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** The grey cover, in the quad's frame: one rounded moulding, its lamps and key in hollows, a raised frame round the name, and an opening ahead of the crown that the bars and cables come up out of. */
export function farm300PodGeometry(): THREE.BufferGeometry {
  const side = ({ at: [y, z], half, low, out }: Rib): Vec3[] => [
    [FLAT.half, y, z], ...ROLL.map(([d, h]): Vec3 => [Math.max(FLAT.half, half - d), Math.max(low, y - out[0] * h), z - out[1] * h]), [half, low, z - out[1] * ROLL[3][1]],
  ];
  const body = BODY.map((rib): Vec3[] => [[0, rib.at[0], rib.at[1]], ...side(rib)]);
  const foot = FOOT.map((rib): Vec3[] => {
    const [left, [y, z]] = [side(rib), rib.at];
    return [...left.slice().reverse(), ...KEY_LIP.map(([x, d]): Vec3 => [-x, y - d * Math.cos(POD_FACE.lean), z - d * Math.sin(POD_FACE.lean)]), ...left.map(([x, a, b]): Vec3 => [-x, a, b])];
  });
  const loop = LOOP.map(({ at: [x, z], high, wide, fall, low }, i): Vec3[] => {
    const [a, b] = [LOOP[Math.max(0, i - 1)].at, LOOP[Math.min(LOOP.length - 1, i + 1)].at];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, nz] = i === LOOP.length - 1 ? [0, 1] : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; // out of it, in plan
    const p = (d: number, y: number): Vec3 => [Math.max(0, x - nx * d), y, z - nz * d];
    return [p(0, low), p(0, high - fall), p(wide * 0.35, high - fall * 0.35), p(wide * 0.72, high), p(wide * 0.92, high - 0.0010), p(wide, high - 0.0060), p(wide, low)];
  });
  const frame = [[0, 0.0078, 0.0760, 0.0012], [0, -0.0078, 0.0760, 0.0012], [0.0380, 0, 0.0012, 0.0168], [-0.0380, 0, 0.0012, 0.0168]].map(([x, y, w, h]) => {
    const g = new THREE.BoxGeometry(w, h, 0.0024).toNonIndexed();
    g.deleteAttribute('uv');
    return g.translate(x, y, 0.0006).applyMatrix4(farm300Crown());
  });
  return mergeGeometries([bothSides(mergeGeometries([netSkin(body, { crease: 0.9, gap: { rows: [0, 1], cols: [0, 1] } }), netSkin(loop, { crease: 0.9 })])), netSkin(foot, { crease: 0.9 }), hollowedFace(), ...frame]);
}

/** The speedo's black cup and its rim, about its own face: the dial's middle at the origin, looking along -Z as every dash does. */
export function speedoCup(): THREE.BufferGeometry {
  const { r, deep } = SPEEDO;
  return lathe([[0.001, -deep], [r - 0.006, -deep], [r - 0.003, -deep + 0.004], [r - 0.001, -0.006], [r + 0.002, -0.004], [r + 0.002, 0.003], [r - 0.002, 0.004], [r - 0.0025, -0.001], [0.001, -0.001]], 28).rotateX(-Math.PI / 2);
}

/**
 * What holds it up: a plate under the cup on a stalk close down the front of the cowl, welded to the rack's back rail; the black tube each side from the plate, out round
 * the front of the grey cover, down and back along the cowl's side to a foot bolted on it, which you can hang a helmet from; and its cable.
 */
export function speedoStand(): THREE.BufferGeometry[] {
  const { y, z } = SPEEDO;
  const tube: Vec3[] = [[0.010, y - 0.053, z + 0.020], [0.078, y - 0.064, z + 0.022], [0.108, 0.934, 0.494], [0.112, 0.900, 0.440], [0.101, 0.876, 0.426]];
  const foot = () => new THREE.CylinderGeometry(0.0110, 0.0120, 0.0050, 8).toNonIndexed().rotateZ(-0.62).translate(0.1010, 0.8740, 0.4260);
  return [
    bentTube([[0, y - 0.040, z + 0.014], [0, 0.940, 0.528], [0, 0.872, 0.572], [0, 0.829, 0.601]], 0.0055, { bend: 0.03, steps: 3 }),
    ...[1, -1].map((s) => bentTube(tube.map(([x, a, b]): Vec3 => [s * x, a, b]), 0.0048, { bend: 0.022, steps: 3, radial: 6 })),
    new THREE.BoxGeometry(0.0480, 0.0035, 0.0420).toNonIndexed().rotateX(-0.44).translate(0, y - 0.050, z + 0.019),
    bentTube([[-0.012, y - 0.044, z + 0.018], [-0.020, 0.950, 0.535], [-0.016, 0.868, 0.586], [-0.030, 0.796, 0.652], [-0.034, 0.774, 0.662]], 0.0042, { bend: 0.03, steps: 3 }),
    foot(), otherSide(foot()),
    new THREE.SphereGeometry(0.0085, 8, 4).translate(-0.0307, 0.7925, 0.6545), // a grommet where the cable goes in
  ].map((g) => { g.deleteAttribute('uv'); return g; });
}
