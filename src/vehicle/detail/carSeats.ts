import * as THREE from 'three';
import { cabMats, keepGroup, merge, mesh } from './parts.ts';
import { mergeTrim, type Vec3 } from './moulded.ts';
import { TRIM_KINDS, trimMaterial, trimScale } from './trim.ts';
import { sweepGeometry } from '../quadGeometry.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// A car's upholstered seats (#2313): cushions with real curves, cut the way a trimmer cuts them, a patterned cloth down the middle, plain borders that swell
// up either side of it, piping round the edge and vinyl down the sides. A front seat and a back bench are the same pad with different numbers.
// (`seats.ts` has the simpler pleated ones the working vehicles use.)

/**
 * One pad, lying face up: `w` across and `len` long from its back edge (z 0) to its front. `corner` is the radius of its corners in plan, back and front,
 * `tuck` how far in it starts along the back edge, if that is less (where a cushion runs in under its backrest); `narrow` how much it loses from each side by the front, `roll` how far its edge drops to the piping and `soft` how far in that starts, `swell` how
 * high the borders stand over the cloth, `bow` how far the middle of its length stands up, `thick` how deep its sides are, back, middle and front.
 * `cloth` is the patterned bands, from x to x.
 */
export interface Pad {
  w: number; len: number; corner: readonly [number, number]; narrow?: number; roll: number; soft: number; tuck?: number; swell: number; bow: number;
  thick: readonly [number, number, number]; cloth: readonly (readonly [number, number])[];
  cord?: number; // how many sides its piping has, five if not said; 0 for none
  footless?: boolean; // no piping along its back edge: a seat's back, whose foot is down behind the cushion over somebody's toes
}

export interface SeatMats { cloth: THREE.Material; plain: THREE.Material; side: THREE.Material; piping: THREE.Material }

/** Half the pad's width at `z`, its corners rounded. */
export function halfWidth(p: Pad, z: number): number {
  const straight = p.w / 2 - (p.narrow ?? 0) * (z / p.len) ** 2;
  const [back, front] = p.corner;
  const into = z < back ? 1 - z / back : z > p.len - front ? 1 - (p.len - z) / front : 0;
  return straight - (z < back ? back : front) * (1 - Math.sqrt(Math.max(0, 1 - into * into)));
}

/** How deep the pad's side is at `t` of its length: through its three given depths in one curve. */
const depthAt = (p: Pad, t: number) => p.thick[0] * (1 - t) * (1 - 2 * t) + p.thick[1] * 4 * t * (1 - t) + p.thick[2] * t * (2 * t - 1);

/** Where the piping runs at `z`: the line the face rolls down to. */
const edgeY = (p: Pad, z: number) => p.bow * Math.sin((Math.PI * z) / p.len) - p.roll;

/** The height of the pad's face. */
export function padHeight(p: Pad, x: number, z: number): number {
  const off = Math.min((halfWidth(p, z) - Math.abs(x)) / p.soft, z / (p.tuck ?? p.soft), (p.len - z) / p.soft);
  const down = off < 1 ? 1 - Math.sqrt(Math.max(0, 1 - (1 - off) ** 2)) : 0;
  let border = 0;
  if (!p.cloth.some(([a, b]) => x > a && x < b)) {
    const [left, right] = [Math.max(-p.w / 2, ...p.cloth.map(([, b]) => b).filter((b) => b <= x + 1e-6)), Math.min(p.w / 2, ...p.cloth.map(([a]) => a).filter((a) => a >= x - 1e-6))];
    border = Math.sin(Math.PI * Math.max(0, Math.min(1, (x - left) / (right - left)))) ** 0.6;
  }
  return edgeY(p, z) + p.roll * (1 - down) + p.swell * border * (1 - down);
}

/** Its pieces, by material. `fine` false is the plainer one a passing car has. */
export function padPieces(p: Pad, fine = true): { cloth: THREE.BufferGeometry; plain: THREE.BufferGeometry; side: THREE.BufferGeometry; piping: THREE.BufferGeometry | null } {
  const [back, front] = p.corner;
  const bend = fine ? [0, 0.045, 0.16, 0.36, 0.66, 1] : [0, 0.4, 1];
  const zs = [...new Set([
    ...bend.map((t) => t * back), ...bend.map((t) => p.len - t * front), (p.tuck ?? p.soft) * 0.35, p.len - p.soft * 0.35, ...(fine ? [0.3, 0.5, 0.7] : [0.5]).map((t) => t * p.len),
  ].map((z) => Math.round(z * 1e4) / 1e4))].sort((a, b) => a - b);
  // The columns: the cloth's edges stay where they are, and the outer borders follow the pad's own edge in round its corners.
  const cuts = p.cloth.flat();
  const outer = p.w / 2;
  const widest = Math.max(...cuts.map(Math.abs));
  const draw = (z: number) => Math.min(1, (halfWidth(p, z) - 0.014) / widest); // the cloth's seams draw in where the pad's corners would cut across them
  const cols: { at: (z: number) => number; cloth: boolean }[] = [];
  const steps = (a: number, b: number, n: number, cloth: boolean) => {
    for (let i = 0; i < n; i++) cols.push({ at: (z) => (a + ((b - a) * i) / n) * draw(z), cloth });
  };
  const edge = fine ? [1, 0.93, 0.72, 0.4] : [1, 0.8];
  for (const t of edge) cols.push({ at: (z) => cuts[0] * draw(z) - (halfWidth(p, z) + cuts[0] * draw(z)) * t, cloth: false });
  for (let i = 0; i + 1 < cuts.length; i++) steps(cuts[i], cuts[i + 1], i % 2 ? (fine ? 4 : 2) : 2, i % 2 === 0);
  cols.push({ at: (z) => cuts[cuts.length - 1] * draw(z), cloth: false });
  for (const t of [...edge].reverse()) cols.push({ at: (z) => cuts[cuts.length - 1] * draw(z) + (halfWidth(p, z) - cuts[cuts.length - 1] * draw(z)) * t, cloth: false });
  const n = cols.length;
  const pos: number[] = [];
  const uv: number[] = [];
  let run = 0;
  const middle = (z: number) => padHeight(p, (p.cloth[0][0] + p.cloth[0][1]) / 2, z);
  zs.forEach((z, r) => {
    if (r) run += Math.hypot(z - zs[r - 1], middle(z) - middle(zs[r - 1]));
    for (const c of cols) {
      const x = Math.max(-outer, Math.min(outer, c.at(z)));
      pos.push(x, padHeight(p, x, z), z);
      uv.push(x, run);
    }
  });
  const faces: Record<'cloth' | 'plain', number[]> = { cloth: [], plain: [] };
  for (let r = 0; r + 1 < zs.length; r++) {
    for (let k = 0; k + 1 < n; k++) {
      const a = r * n + k;
      faces[cols[k].cloth ? 'cloth' : 'plain'].push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  whole.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  whole.setIndex([...faces.cloth, ...faces.plain]);
  whole.computeVertexNormals();
  const only = (index: readonly number[]) => { // the corners these faces use, and no others, lit as the whole face is
    const seen = new Map<number, number>();
    const g = new THREE.BufferGeometry();
    g.setIndex(index.map((i) => { const at = seen.get(i) ?? seen.size; seen.set(i, at); return at; }));
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      const from = whole.attributes[name];
      g.setAttribute(name, new THREE.Float32BufferAttribute([...seen.keys()].flatMap((i) => Array.from({ length: size }, (_, j) => from.getComponent(i, j))), size));
    }
    return g;
  };

  // The edge, once round: up the right side, across the front, down the left and along the back.
  const loop: Vec3[] = [];
  const at = (x: number, z: number): Vec3 => [x, edgeY(p, z), z];
  for (const z of zs) loop.push(at(halfWidth(p, z), z));
  for (const z of [...zs].reverse()) loop.push(at(-halfWidth(p, z), z));
  const m = loop.length;
  const spos: number[] = [];
  const suv: number[] = [];
  const sidx: number[] = [];
  const down: readonly (readonly [number, number])[] = fine ? [[0, 0], [0.45, 0.007], [0.9, 0], [1, 0]] : [[0, 0], [1, 0]];
  const tuck = fine ? 0.014 : 0; // how far in the far face's edge is, drawn in towards the middle so it can't fold over itself at the corners
  let round = 0;
  for (let i = 0; i <= m; i++) {
    const [q, a, b] = [loop[i % m], loop[(i + m - 1) % m], loop[(i + 1) % m]];
    if (i) round += Math.hypot(q[0] - a[0], q[2] - a[2]);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = Math.hypot(dx, dz) || 1;
    const deep = depthAt(p, q[2] / p.len);
    for (const [t, out] of down) {
      if (t === 1) spos.push(q[0] * (1 - tuck / outer), q[1] - deep, q[2] + (p.len / 2 - q[2]) * ((2 * tuck) / p.len));
      else spos.push(q[0] + (dz / l) * out, q[1] - deep * t, q[2] - (dx / l) * out);
      suv.push(round, deep * t);
    }
  }
  const d = down.length;
  for (let i = 0; i < m; i++) for (let k = 0; k + 1 < d; k++) sidx.push(i * d + k, (i + 1) * d + k, i * d + k + 1, i * d + k + 1, (i + 1) * d + k, (i + 1) * d + k + 1);
  // And the far face (a seat's back seen from behind it, a cushion's underneath), row by row between the two sides' feet.
  const footOf = (i: number) => i * d + d - 1;
  for (let r = 0; r + 1 < zs.length; r++) {
    const [a, b, a2, b2] = [footOf(r), footOf(r + 1), footOf(m - 1 - r), footOf(m - 2 - r)];
    sidx.push(a, b, a2, a2, b, b2);
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
  side.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
  side.setIndex(sidx);
  side.computeVertexNormals();
  // The far face again on corners of its own, lit the same, its grain laid flat across it: on the edge's it was drawn out in streaks.
  const n0 = side.attributes.normal;
  const wall = m * (d - 1) * 6; // where the far face's triangles start
  const base = spos.length / 3;
  const nrm = [...n0.array];
  for (let i = 0; i < m; i++) {
    const f = footOf(i);
    spos.push(spos[f * 3], spos[f * 3 + 1], spos[f * 3 + 2]);
    suv.push(spos[f * 3], spos[f * 3 + 2]);
    nrm.push(n0.getX(f), n0.getY(f), n0.getZ(f));
  }
  side.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
  side.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
  side.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  side.setIndex(sidx.map((v, i) => (i < wall ? v : base + (v - (d - 1)) / d)));
  return {
    cloth: trimScale(only(faces.cloth), 'houndstooth'), plain: trimScale(only(faces.plain), 'cloth'), side: trimScale(side, 'vinyl'),
    piping: fine && p.cord !== 0 ? sweepGeometry((p.footless ? loop.filter(([, , z]) => z > back) : [...loop, loop[0]]).map((q) => new THREE.Vector3(...q)), 0.0024, { radial: p.cord ?? 5, caps: false }) : null,
  };
}

/** What a pad's pieces are moved by: `up` true stands it on end (a seat's back: its face forward, its front edge at the top). */
const stand = (up: boolean) => (up ? new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)) : new THREE.Matrix4());

/** Adds a pad's pieces to `parent`, moved by `by`, one mesh to a material. */
export function addPad(parent: THREE.Object3D, p: Pad, mats: SeatMats, by: THREE.Matrix4, { up = false, fine = true }: { up?: boolean; fine?: boolean } = {}): void {
  const move = by.clone().multiply(stand(up));
  const { cloth, plain, side, piping } = padPieces(p, fine);
  for (const [g, mat] of [[cloth, mats.cloth], [plain, mats.plain], [side, mats.side], [piping, mats.piping]] as const) if (g) mesh(g.applyMatrix4(move), mat, parent);
}

/** A front seat's numbers. `hinge` is where its back turns, from the middle of the cushion's back edge ([up, forward]); `lean` how far back it sits (radians), `below` how far its foot goes down past the hinge, behind the cushion. */
export interface FrontSeat { cushion: Pad; back: Pad; hinge: readonly [number, number]; lean: number; below: number; foot: number }

export interface FrontSeatOpts { mats: SeatMats & { metal: THREE.Material; black: THREE.Material }; door?: 1 | -1; fine?: boolean }

/**
 * A front seat: its `cushion` group (the pad with its frame and runners down to `foot`, the floor's height below the cushion's top), its origin the middle of
 * the cushion's back edge at the top; and its `back` group, its origin the hinge, which the car puts there and tips. `door` is the side its catch and its big
 * knob are on.
 */
export function buildFrontSeat(n: FrontSeat, { mats, door = 1, fine = true }: FrontSeatOpts): { cushion: THREE.Group; back: THREE.Group } {
  const cushion = new THREE.Group();
  const back = keepGroup();
  addPad(cushion, n.cushion, mats, new THREE.Matrix4(), { fine });
  const lean = new THREE.Matrix4().makeRotationX(-n.lean).multiply(new THREE.Matrix4().makeTranslation(0, -n.below, 0));
  addPad(back, n.back, mats, lean, { up: true, fine });
  const { w, len, thick, roll } = n.cushion;
  const under = -roll - thick[1];
  const black: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.05);
    // A runner along the floor each side, and the bent tube standing on it that carries the cushion.
    black.push(new THREE.BoxGeometry(0.03, 0.02, len + 0.02).translate(x, n.foot + 0.01, len / 2));
    if (fine) black.push(sweepGeometry([[x, under + 0.02, len - 0.05], [x, n.foot + 0.06, len - 0.045], [x, n.foot + 0.028, len - 0.075], [x, n.foot + 0.026, 0.06], [x, under + 0.01, 0.03]].map(([a, b, c]) => new THREE.Vector3(a, b, c)), 0.011, { radial: 6 }));
  }
  if (!fine) black.push(new THREE.BoxGeometry(w - 0.12, under - n.foot, len - 0.1).translate(0, (under + n.foot) / 2, len / 2));
  mesh(merge(black), mats.black, cushion);
  if (!fine) return { cushion, back };
  // The hinge on each side: a steel plate up the cushion's side, and on the door's side the big round knob that sets how far the back leans.
  const metal: THREE.BufferGeometry[] = [];
  const [hy, hz] = n.hinge;
  for (const s of [-1, 1]) {
    const plate = new THREE.Shape(([[-0.055, 0.035], [0.02, 0.045], [0.07, -0.005], [0.085, -0.075], [0, -0.085], [-0.06, -0.03]] as const).map(([a, b]) => new THREE.Vector2(a, b)));
    metal.push(new THREE.ExtrudeGeometry(plate, { depth: 0.006, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(s * (w / 2 + 0.012) + (s > 0 ? 0.006 : 0), hy - 0.005, hz));
    metal.push(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10).rotateZ(Math.PI / 2).translate(s * (w / 2 + 0.016), hy + 0.01, hz));
  }
  const lobes = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const r = 0.041 + 0.006 * Math.max(-0.4, Math.cos(a * 8)) ** 1;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const kx = door * (w / 2 + 0.018);
  metal.push(new THREE.ExtrudeGeometry(new THREE.Shape(lobes), { depth: 0.016, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 1 }).rotateY((door * Math.PI) / 2).translate(kx + door * 0.004, hy - 0.045, hz + 0.035));
  metal.push(new THREE.CylinderGeometry(0.031, 0.034, 0.006, 24).rotateZ(-door * Math.PI / 2).translate(kx + door * 0.027, hy - 0.045, hz + 0.035));
  mesh(merge(metal), mats.metal, cushion);
  // The catch that lets the back tip, high on the door's side of it: a black plate with a slot, and its tab.
  const up = n.back.len * 0.6;
  const behind = edgeY(n.back, up) - depthAt(n.back, 0.6) * 0.45;
  const catchAt = lean.clone().multiply(new THREE.Matrix4().makeTranslation(door * (halfWidth(n.back, up) + 0.008), up, behind));
  mesh(merge([new THREE.BoxGeometry(0.008, 0.095, 0.03), new THREE.BoxGeometry(0.022, 0.016, 0.018).translate(door * 0.012, -0.022, 0)]).applyMatrix4(catchAt), mats.black, back);
  mesh(new THREE.BoxGeometry(0.002, 0.05, 0.007).translate(door * 0.0048, 0.008, 0).applyMatrix4(catchAt), mats.metal, back);
  return { cushion, back };
}

/** A seat that stands on a box in the floor, as a truck's does: `out` is how far ahead of its hinge the back's pad is, and `headrest` stands `gap` over the back on two posts. */
export interface BoxSeat { cushion: Pad; back: Pad; hinge: readonly [number, number]; lean: number; below: number; out: number; headrest?: Pad; gap?: number }

/** Its `cushion` group, its origin the middle of the cushion's back edge at the top, and its `back` group, its origin the hinge, which the truck puts there and tips. `mats.metal` is the posts'. */
export function buildBoxSeat(n: BoxSeat, { mats, fine = true }: { mats: SeatMats & { metal: THREE.Material }; fine?: boolean }): { cushion: THREE.Group; back: THREE.Group } {
  const cushion = new THREE.Group();
  const back = keepGroup();
  addPad(cushion, n.cushion, mats, new THREE.Matrix4(), { fine });
  const lean = new THREE.Matrix4().makeRotationX(-n.lean).multiply(new THREE.Matrix4().makeTranslation(0, -n.below, n.out));
  addPad(back, n.back, mats, lean, { up: true, fine });
  const { headrest: h, gap = 0 } = n;
  if (h) {
    const behind = -n.back.roll - 0.01; // in the middle of the back's thickness
    addPad(back, h, { ...mats, cloth: mats.plain }, lean.clone().multiply(new THREE.Matrix4().makeTranslation(0, n.back.len + gap, 0)), { up: true, fine });
    mesh(merge([-1, 1].map((s) => new THREE.CylinderGeometry(0.0055, 0.0055, gap + 0.08, 8).translate(s * h.w * 0.27, n.back.len + gap / 2, behind))).applyMatrix4(lean), mats.metal, back);
  }
  return { cushion, back };
}

const PLEAT_FROM = 0.064; // a houndstooth's picture is this wide (trim.ts TILE_M)

/** Lays the pattern of every mesh of `root` in `mat`, the stitched one (trim.ts `pleats`), so its rolls run across a pad `apart` metres one from the next: the pads lay theirs for a houndstooth. */
export function pleat(root: THREE.Object3D, mat: THREE.MeshStandardMaterial, apart: number): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.material !== mat) return;
    const uv = o.geometry.attributes.uv;
    const by = PLEAT_FROM / (apart * (TRIM_KINDS.pleats.pleats ?? 1));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * by, uv.getY(i) * by);
  });
}

/** A back bench: its cushion and its back, each a pad shaped for as many people as it has bands of cloth, the back leaning by `lean` from the cushion's back edge. */
export function buildRearBench({ cushion, back, lean }: { cushion: Pad; back: Pad; lean: number }, { mats, fine = true }: { mats: SeatMats; fine?: boolean }): THREE.Group {
  const g = new THREE.Group();
  addPad(g, cushion, mats, new THREE.Matrix4().makeTranslation(0, 0, -0.03), { fine }); // run in under the backrest, so no slot shows between them
  addPad(g, back, mats, new THREE.Matrix4().makeRotationX(-lean), { up: true, fine });
  return g;
}

/** Every unnamed mesh of `root`'s own (not in a group kept apart, as a moving part is) in one of `mats`, as one mesh to a material, UVs and all. */
export function mergeUpholstery(root: THREE.Object3D, mats: readonly THREE.Material[]): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const found = new Map<THREE.Material, THREE.Mesh[]>();
  const visit = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (c.userData.keep) continue;
      if (c instanceof THREE.Mesh && !c.name && c.material instanceof THREE.Material && mats.includes(c.material)) found.set(c.material, [...(found.get(c.material) ?? []), c]);
      visit(c);
    }
  };
  visit(root);
  for (const [mat, list] of found) {
    if (list.length < 2) continue;
    const g = mergeTrim(list.map((o) => o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))));
    for (const o of list) o.removeFromParent();
    root.add(new THREE.Mesh(g, mat));
  }
}

const SAMPLE: FrontSeat = {
  cushion: { w: 0.5, len: 0.48, corner: [0.03, 0.09], roll: 0.03, soft: 0.06, swell: 0.018, bow: 0.02, thick: [0.07, 0.1, 0.1], cloth: [[-0.14, 0.14]] },
  back: { w: 0.48, len: 0.55, corner: [0.03, 0.1], narrow: 0.02, roll: 0.03, soft: 0.06, swell: 0.018, bow: 0.03, thick: [0.07, 0.11, 0.03], cloth: [[-0.13, 0.13]] },
  hinge: [-0.03, -0.01], lean: 0.3, below: 0.04, foot: -0.22,
};
const sampleMats = () => {
  const m = cabMats();
  return { cloth: trimMaterial('houndstooth', 0xa86834), plain: trimMaterial('cloth', 0xa86834), side: trimMaterial('vinyl', 0x5e2a22), piping: m.plastic, metal: m.steel, black: m.plastic };
};

/** What the car seats hold (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Car seats',
  about: 'A car\'s upholstered front seat and back bench, curved, bordered and piped, from its own numbers',
  helpers: {
    halfWidth: 'a pad\'s half width along it, as a number', padHeight: 'the height of a pad\'s face, as a number', padPieces: 'a pad\'s geometries, by material',
    pleat: 'lays a ribbed trim across the pads of a group handed in', addPad: 'adds a pad to a group handed in', mergeUpholstery: 'merges the textured meshes of a group handed in',
  },
  pieces: [
    {
      name: 'buildFrontSeat', about: 'A front seat: its cushion with its frame, runners and knob, and its back, which tips about its own origin', takes: 'numbers, { mats, door, fine }',
      sample: (): THREE.Group => {
        const { cushion, back } = buildFrontSeat(SAMPLE, { mats: sampleMats() });
        back.position.set(0, ...SAMPLE.hinge);
        return new THREE.Group().add(cushion, back);
      },
    },
    {
      name: 'buildBoxSeat', about: 'A truck\'s front seat, on a box: its cushion, and its back with a headrest on two posts, which tips about its own origin', takes: 'numbers, { mats, fine }',
      sample: (): THREE.Group => {
        const n: BoxSeat = { cushion: { ...SAMPLE.cushion, thick: [0.05, 0.07, 0.07] }, back: SAMPLE.back, hinge: [0, -0.02], lean: 0.12, below: 0.04, out: 0.03, headrest: { ...SAMPLE.back, w: 0.28, len: 0.19, corner: [0.05, 0.12], cloth: [[-0.03, 0.03]] }, gap: 0.035 };
        const { cushion, back } = buildBoxSeat(n, { mats: sampleMats() });
        back.position.set(0, ...n.hinge);
        return new THREE.Group().add(cushion, back);
      },
    },
    { name: 'buildRearBench', about: 'A back bench, shaped for as many as it has bands of cloth', takes: '{ cushion, back, lean }, { mats, fine }', sample: () => buildRearBench({
      cushion: { ...SAMPLE.cushion, w: 1.04, cloth: [[-0.42, -0.12], [0.12, 0.42]] }, back: { ...SAMPLE.back, w: 1.04, len: 0.4, cloth: [[-0.42, -0.12], [0.12, 0.42]] }, lean: 0.3,
    }, { mats: sampleMats() }) },
  ],
};
