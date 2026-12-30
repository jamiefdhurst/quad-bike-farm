import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe, rod, sweepGeometry } from '../quadGeometry.ts';
import { merged, strip } from '../quadPieces.ts';
import { bevelBox, type Vec3 } from './moulded.ts';
import { cabMats } from './parts.ts';
import { sampleMesh, type Kit } from '../../world/kits/catalogue.ts';

// What the sports quads built from photos have that the farm ones don't (#2334): thin plastics over an open frame, so what shows is as much
// chassis as plastic. Geometry only, in one piece each, for whichever quad wants it: nothing here knows the Hornet.

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * A moulded diamond mesh across a four-cornered opening, given clockwise from its top left as seen from in front: thin bars both ways at a
 * slant, `pitch` metres apart, each ending on the opening's edge.
 */
export function diamondMesh([tl, tr, br, bl]: readonly [Vec3, Vec3, Vec3, Vec3], pitch: number, r: number): THREE.BufferGeometry {
  const at = (u: number, v: number): Vec3 => lerp(lerp(tl, tr, u), lerp(bl, br, u), v);
  const wide = Math.hypot(...tr.map((x, i) => x - tl[i]));
  const deep = Math.hypot(...bl.map((x, i) => x - tl[i]));
  const k = deep / wide; // how far a 45 degree bar runs along the opening while it crosses it
  const step = (pitch * Math.SQRT2) / wide;
  const bars: THREE.BufferGeometry[] = [];
  for (let u = -k + step / 2; u < 1; u += step) {
    const [v0, v1] = [Math.max(0, -u / k), Math.min(1, (1 - u) / k)]; // the part of the bar inside the opening
    if (v1 - v0 < 0.05) continue;
    bars.push(rod(at(u + k * v0, v0), at(u + k * v1, v1), r, 4), rod(at(1 - u - k * v0, v0), at(1 - u - k * v1, v1), r, 4));
  }
  return merged(bars);
}

/** A two-stroke's exhaust: a pipe through `points` that swells and narrows, `radii` its radius at as many places evenly along it. */
export function expansionChamber(points: readonly Vec3[], radii: readonly number[], { steps = 48, radial = 14 }: { steps?: number; radial?: number } = {}): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const last = radii.length - 1;
  const at = (t: number): number => {
    const i = Math.min(last - 1, Math.floor(t * last));
    const k = t * last - i;
    return radii[i] + (radii[i + 1] - radii[i]) * k * k * (3 - 2 * k);
  };
  return sweepGeometry(curve.getPoints(steps), at, { radial });
}

/** A foot peg as a motocross bike has it, about its own middle: two rails of teeth `w` long across the machine, joined at their ends. */
export function toothedPeg(w: number, d: number, teeth: number): THREE.BufferGeometry {
  const parts = [bevelBox(0.008, 0.016, d, 0.002).translate(-w / 2 + 0.004, 0, 0), bevelBox(0.008, 0.016, d, 0.002).translate(w / 2 - 0.004, 0, 0), bevelBox(0.020, 0.012, d, 0.002).translate(0, -0.003, 0)];
  for (const s of [-1, 1]) {
    parts.push(bevelBox(w, 0.018, 0.005, 0.001).translate(0, 0, s * (d / 2)));
    for (let i = 0; i < teeth; i++) parts.push(new THREE.ConeGeometry(0.0062, 0.009, 4).rotateY(Math.PI / 4).scale(1, 1, 0.55).translate(-w / 2 + (w / teeth) * (i + 0.5), 0.0132, s * (d / 2)));
  }
  return merged(parts);
}

/** Cooling fins round an air-cooled barrel or head, about its middle at the lowest: each `[y, w, d]`, with rounded corners. */
export function finStack(fins: readonly (readonly [number, number, number])[], thick = 0.0045, corner = 0.03): THREE.BufferGeometry {
  return merged(fins.map(([y, w, d]) => {
    const [x, z] = [w / 2 - corner, d / 2 - corner];
    const round: THREE.Vector2[] = [];
    for (const [sx, sz, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 2; i++) {
      const a = ((q + i / 2) * Math.PI) / 2;
      round.push(new THREE.Vector2(sx * x + corner * Math.cos(a), sz * z + corner * Math.sin(a)));
    }
    return new THREE.ExtrudeGeometry(new THREE.Shape(round), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + thick, 0);
  }));
}

/** A flat pressed sheet `thick` metres thick with holes through it, its outline and each hole in the plane it is cut in (x across, y along). */
export function piercedSheet(outline: readonly (readonly [number, number])[], holes: readonly (readonly (readonly [number, number])[])[], thick: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return strip(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }));
}
/** A round hole for one, and an oblong one. */
export const roundHole = (x: number, y: number, r: number, n = 12): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);
export const slotHole = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** How far out from the wheel's middle a spun wheel's face is, where its nuts are. */
export const spunFace = (width: number, front: boolean): number => width / 2 - (front ? 0.058 : 0.098);
/**
 * A sports quad's spun aluminium wheel, as `rimGeometry` gives one: a rolled lip, a stepped barrel and a plain face well in from it, the back's a
 * deep bowl. `side` is which way is out; the openings round the hub and its middle are `dark`.
 */
export function spunRim(rimR: number, width: number, side: number, front: boolean, segments = 30): { rim: THREE.BufferGeometry; dark: THREE.BufferGeometry; nuts: THREE.BufferGeometry } {
  const h = width / 2;
  const face = spunFace(width, front);
  const rim = strip(toCreasedNormals(lathe([
    [rimR + 0.012, -h * 0.84], [rimR - 0.004, -h * 0.80], [rimR - 0.014, -h * 0.5], [rimR - 0.024, Math.min(0, face - 0.03)], [rimR - 0.026, face - 0.012],
    [0.030, face - 0.012], [0.030, face], [rimR - 0.036, face], [rimR - 0.026, face + 0.010], [rimR - 0.024, h * 0.52], [rimR - 0.012, h * 0.60], [rimR - 0.010, h * 0.76],
    [rimR + 0.001, h * 0.84], [rimR + 0.010, h * 0.92], [rimR + 0.013, h * 0.88], [rimR + 0.012, h * 0.80],
  ], segments), 0.5));
  const dark: THREE.BufferGeometry[] = [lathe([[0.031, face - 0.010], [0.001, face - 0.010]], 16)];
  const nuts: THREE.BufferGeometry[] = [lathe([[0.026, face - 0.010], [0.026, face + 0.004], [0.014, face + 0.006], [0.014, face + 0.022], [0.001, face + 0.023]], 10)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    nuts.push(new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 6).translate(x * 0.055, face + 0.007, z * 0.055));
    if (front) dark.push(new THREE.CircleGeometry(0.017, 12).scale(1.5, 1, 1).rotateX(-Math.PI / 2).rotateY(a + Math.PI / 4).translate(Math.sin(a + Math.PI / 4) * 0.070, face + 0.0012, Math.cos(a + Math.PI / 4) * 0.070));
  }
  const out = { rim, dark: merged(dark), nuts: merged(nuts) };
  for (const g of Object.values(out)) g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out;
}

/** What the sports quads' kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Sports quad pieces',
  about: 'What shows on a sports quad with an open frame: its exhaust, fins, pegs, wheels and pierced sheet',
  helpers: {
    roundHole: 'a round hole for a pierced sheet', slotHole: 'an oblong hole for a pierced sheet',
    spunFace: "how far out a spun wheel's nuts are",
  },
  pieces: [
    { name: 'diamondMesh', about: 'A moulded diamond mesh across a four-cornered opening', takes: '[four corners], pitch, r', sample: () => sampleMesh(diamondMesh([[-0.08, 0.1, 0], [0.08, 0.1, 0], [0.055, 0, 0], [-0.055, 0, 0]], 0.0125, 0.0016), cabMats().plastic) },
    { name: 'expansionChamber', about: "A two-stroke's exhaust, swelling and narrowing along its way", takes: 'points, radii, { steps, radial }', sample: () => sampleMesh(expansionChamber([[0, 0.1, 0.2], [0, 0.05, 0.1], [0, 0.1, -0.05], [0, 0.12, -0.2]], [0.02, 0.03, 0.06, 0.03, 0.012]), cabMats().steel) },
    { name: 'toothedPeg', about: 'A foot peg of two toothed rails', takes: 'w, d, teeth', sample: () => sampleMesh(toothedPeg(0.11, 0.04, 8).translate(0, 0.02, 0), cabMats().steel) },
    { name: 'finStack', about: 'Cooling fins round a barrel or a head', takes: '[[y, w, d]...], thick, corner', sample: () => sampleMesh(finStack([0, 0.02, 0.04, 0.06].map((y) => [y, 0.2, 0.24])), cabMats().steel) },
    { name: 'piercedSheet', about: 'A flat pressed sheet with holes through it', takes: 'outline, holes, thick', sample: () => sampleMesh(piercedSheet([[0, 0], [0.2, 0], [0.2, 0.12], [0, 0.12]], [roundHole(0.05, 0.06, 0.03), slotHole(0.11, 0.03, 0.17, 0.09)], 0.003), cabMats().steel) },
    { name: 'spunRim', about: "A sports quad's spun aluminium wheel, shallow at the front and a deep bowl at the back", takes: 'rimR, width, side, front', sample: () => sampleMesh(spunRim(0.115, 0.29, 1, false).rim.translate(0, 0.13, 0), cabMats().alloy) },
  ],
};
