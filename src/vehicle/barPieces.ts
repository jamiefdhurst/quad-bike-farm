import * as THREE from 'three';
import { bentTube, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import { box, merged, put, strip } from './quadPieces.ts';
import { cabMats } from './detail/parts.ts';
import { type Kit } from '../world/kits/catalogue.ts';
import type { SheetPlace } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';

// What a quad's bars are put together with when they are built from photos (#2366): a frame square to the bar wherever along it a control sits, a cast
// housing off its outline, a lever's blade, a perch's clamp, a boot, a cross-head screw, lettering off a sheet. Which quad it is for is never
// known here, so the shapes that make one quad's controls its own are in its own file (bruinBars.ts, rb300Bars.ts, farm300Bars.ts).

/** The left half of a bar: from the outer end of the grip, through its inner end (the two points a rider's hand is fixed to), in to the clamp. */
export type HalfBar = readonly Vec3[];

export const v3 = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

/** The middle of the bar at `x`, on either side. */
export function barAt(bar: HalfBar, x: number): THREE.Vector3 {
  const ax = Math.abs(x);
  const i = bar.findIndex((p, k) => k > 0 && ax >= p[0]);
  const [a, b] = [bar[Math.max(1, i < 0 ? bar.length - 1 : i) - 1], bar[i < 0 ? bar.length - 1 : i]];
  const t = a[0] === b[0] ? 0 : (a[0] - ax) / (a[0] - b[0]);
  return new THREE.Vector3(x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

/** The bar itself, right across. */
export const wholeBar = (bar: HalfBar, r: number, bend: number, radial = 9): THREE.BufferGeometry =>
  bentTube([...bar, ...bar.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], r, { bend, steps: 4, radial });

/** A frame at `x` on the bar for what is clamped to it: +x along the bar to your right as you sit, +z out of the control's face, `lean` radians up from facing straight back at you. */
export function onBar(bar: HalfBar, x: number, lean: number): THREE.Matrix4 {
  const right = barAt(bar, x - 0.008).sub(barAt(bar, x + 0.008)).normalize();
  const out = new THREE.Vector3(0, Math.sin(lean), -Math.cos(lean)).projectOnPlane(right).normalize();
  return new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(out, right), out).setPosition(barAt(bar, x));
}

/** A group standing in a frame, for something that moves in it: never merged. */
export function movingIn(parent: THREE.Object3D, name: string, frame: THREE.Matrix4, at: Vec3 = [0, 0, 0]): THREE.Group {
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.applyMatrix4(frame);
  parent.add(mount);
  const g = new THREE.Group();
  g.name = name;
  g.userData.keep = true;
  g.position.set(...at);
  mount.add(g);
  return g;
}

/** The two grips, each standing on its inner end's fixed point and running out along the bar's end. */
export function standGrips(bars: THREE.Object3D, bar: HalfBar, geo: THREE.BufferGeometry, mat: THREE.Material): void {
  for (const s of [1, -1]) {
    const grip = put(geo, mat, bars, s > 0 ? 'gripLeft' : 'gripRight');
    const [out, inner] = [bar[0], bar[1]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z));
    grip.position.copy(inner);
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.sub(inner).normalize());
  }
}

/** A cast or moulded piece off its outline: `deep` metres thick from `from` up its own z, its edges bevelled by `edge`. */
export function plate(outline: readonly (readonly [number, number])[], from: number, deep: number, edge = 0.002): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v)));
  return strip(new THREE.ExtrudeGeometry(shape, { depth: deep - edge * 2, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 1 }).translate(0, 0, from + edge));
}

/** The outline of a box with its corners rounded, `n` pieces to each, for `plate`. */
export function roundedOutline(w: number, h: number, r: number, n = 3, at: readonly [number, number] = [0, 0]): [number, number][] {
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const a = ((q + i / n) * Math.PI) / 2;
    return [at[0] + sx * (w / 2 - r) + r * Math.cos(a), at[1] + sy * (h / 2 - r) + r * Math.sin(a)];
  }));
}

/** A raised piece of a grip, `round` radians of the way round it at `turn`, from `from` to `to` along its y: closed all round, so no edge is paper. */
export function stave(r: number, high: number, from: number, to: number, turn: number, round: number): THREE.BufferGeometry {
  const at = (a: number, q: number): [number, number] => [Math.sin(a) * q, -Math.cos(a) * q];
  const [a0, a1] = [turn - round / 2, turn + round / 2];
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([at(a0, r - 0.001), at(a1, r - 0.001), at(a1 - 0.05, r + high), at(turn, r + high * 1.06), at(a0 + 0.05, r + high)].map(([x, y]) => new THREE.Vector2(x, y))), { depth: to - from, bevelEnabled: false });
  return strip(g.rotateX(-Math.PI / 2).translate(0, from, 0));
}

/** A casting that is the same all along the bar: its outline seen from the end as [out of the face, up it], from `x0` to `x1` along the frame's x. */
export const along = (outline: readonly (readonly [number, number])[], x0: number, x1: number, edge = 0.002): THREE.BufferGeometry =>
  plate(outline, -x1, x1 - x0, edge).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));

/** A thumb throttle's paddle off its outline, lying in x and y and dished to the thumb by `curl` along it about `mid`. */
export function thumbPaddle(outline: readonly (readonly [number, number])[], mid: number, curl = 9, deep = 0.0048): THREE.BufferGeometry {
  const g = plate(outline, -0.0022, deep, 0.0014);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + curl * (p.getX(i) - mid) ** 2 + 12 * p.getY(i) ** 2);
  g.computeVertexNormals();
  return g;
}

/** Something turned, standing from `a` to `b`: its profile is [radius, metres along]. */
export function turned(a: THREE.Vector3 | Vec3, b: THREE.Vector3 | Vec3, profile: readonly (readonly [number, number])[], segments = 10): THREE.BufferGeometry {
  const [from, to] = [a, b].map((p) => (p instanceof THREE.Vector3 ? p : v3(p)));
  return strip(lathe(profile, segments).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(from.x, from.y, from.z));
}

/** A rubber boot from `a` to `b`, narrowing from `r0` to `r1` with `ribs` ribs round it, over the end of a cable. */
export function boot(a: THREE.Vector3 | Vec3, b: THREE.Vector3 | Vec3, r0: number, r1: number, ribs: number, segments = 9): THREE.BufferGeometry {
  const long = v3(a instanceof THREE.Vector3 ? a.toArray() : a).distanceTo(b instanceof THREE.Vector3 ? b : v3(b));
  const profile: [number, number][] = [[0.001, 0], [r0, 0]];
  for (let i = 0; i < ribs; i++) {
    const t = (k: number) => 0.15 + ((i + k) / ribs) * 0.5;
    const r = (k: number) => r0 + (r1 - r0) * t(k);
    profile.push([r(0), t(0) * long], [r(0.3) * 1.18, t(0.3) * long], [r(0.7) * 1.18, t(0.7) * long]);
  }
  profile.push([r0 + (r1 - r0) * 0.7, long * 0.7], [r1, long], [0.001, long]);
  return turned(a, b, profile, segments);
}

/** A lever's blade through `path`, `r` its half-width along it, `flat` how high it is for its width, with a ball on its end. */
export function blade(path: readonly Vec3[], r: (t: number) => number, flat: number, ball: number, steps = 9): THREE.BufferGeometry {
  const line = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y / flat, z)), false, 'centripetal').getPoints(steps);
  const end = path[path.length - 1];
  // Swept round in a space squashed by `flat`, then let out again, so it is an oval all along: the normals are squashed the other way.
  const g = sweepGeometry(line, r, { radial: 8 }).scale(1, flat, 1);
  return merged([g, new THREE.SphereGeometry(ball, 9, 6).translate(...end)]);
}

/** A clamp's ring round the bar in a frame of `onBar`, `wide` metres along it from `x`. */
export const clampRing = (x: number, wide: number, r: number, segments = 12): THREE.BufferGeometry =>
  strip(lathe([[r - 0.006, -wide / 2], [r - 0.0012, -wide / 2], [r, -wide / 2 + 0.0012], [r, wide / 2 - 0.0012], [r - 0.0012, wide / 2], [r - 0.006, wide / 2]], segments).rotateZ(-Math.PI / 2).translate(x, 0, 0));

/** A cross-head screw let into a face looking up +z at (x, y, z): its bright head, and the cross in it, which is another material. */
export const screwHead = (x: number, y: number, z: number, r = 0.0042): THREE.BufferGeometry =>
  merged([new THREE.CylinderGeometry(r * 0.78, r, 0.0021, 8, 1, true).rotateX(Math.PI / 2), new THREE.CircleGeometry(r * 0.78, 8).translate(0, 0, 0.00105)]).translate(x, y, z);
export const screwCross = (x: number, y: number, z: number, r = 0.0042): THREE.BufferGeometry[] => [0.78, 0.78 + Math.PI / 2].map((a) => strip(new THREE.PlaneGeometry(r * 1.45, r * 0.4).rotateZ(a)).translate(x, y, z + 0.0013));

/** A hexagon bolt's head on a stub, from `a` out to `b`. */
// Not `boltGeometry` (kits/fixings.ts): that is a head with a washer and a dished top, 72 triangles, and a quad's bars have a dozen of these 12 to 20 mm across.
export const hexBolt = (a: Vec3, b: Vec3, r: number): THREE.BufferGeometry => rod(a, b, r, 6);

/** A bolt's head from `a`, on the casting, out to `b`: six sides and its top in 16 triangles, open where it sits, for a machine with rows of them. */
export function boltHead(a: Vec3, b: Vec3, r: number): THREE.BufferGeometry {
  const [from, axis] = [v3(a), v3(b).sub(v3(a))];
  const long = axis.length();
  const at: number[] = [];
  const p = (i: number, y: number): [number, number, number] => [Math.cos((i * Math.PI) / 3) * r, y, Math.sin((i * Math.PI) / 3) * r];
  for (let i = 0; i < 6; i++) at.push(...p(i, 0), ...p(i, long), ...p(i + 1, long), ...p(i, 0), ...p(i + 1, long), ...p(i + 1, 0));
  for (let i = 1; i < 5; i++) at.push(...p(0, long), ...p(i + 1, long), ...p(i, long));
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())).translate(from.x, from.y, from.z);
}

/** A plain little block, for a rib or a tooth too small for its edges to show. */
export const rib = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => strip(new THREE.BoxGeometry(w, h, d)).translate(x, y, z);

/** Fine ribs across a switch's cap, `n` of them up its own y, standing on its face at z. */
export const capRibs = (w: number, h: number, n: number, x: number, y: number, z: number): THREE.BufferGeometry[] =>
  Array.from({ length: n }, (_, i) => rib(w, (h / n) * 0.45, 0.0012, x, y + ((i + 0.5) / n - 0.5) * h, z));

/** One piece of a printed sheet, `wide` metres across, flat at (x, y, z) of a frame and looking up its +z. `turn` lays it round; `part` keeps only the middle of its width, for a short word in a long place. */
export function printed(p: SheetPlace, wide: number, x: number, y: number, z: number, turn = 0, part = 1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wide * part, wide / p.shape).rotateZ(turn).translate(x, y, z);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.u[0] + (0.5 + (uv.getX(i) - 0.5) * part) * (p.u[1] - p.u[0]), p.v[0] + uv.getY(i) * (p.v[1] - p.v[0]));
  return g;
}

/** An ignition key in its switch, about the switch's face at the origin of its frame and looking up +z: the steel of it, with its ring, and the moulded head. */
export const switchKey = (): { steel: THREE.BufferGeometry; head: THREE.BufferGeometry } => ({
  steel: merged([rod([0, 0, 0], [0, 0, 0.0035], 0.0118, 14), box(0.0024, 0.0090, 0.0080, 0, 0, 0.0070, 0.0005), new THREE.TorusGeometry(0.0095, 0.0009, 4, 10).rotateY(1.2).translate(0.0010, -0.0120, 0.0290)]),
  head: plate([[-0.0085, 0.0080], [0.0085, 0.0080], [0.0135, 0.0170], [0.0135, 0.0290], [0.0085, 0.0350], [-0.0085, 0.0350], [-0.0135, 0.0290], [-0.0135, 0.0170]], -0.0035, 0.0070, 0.0016).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))),
});

/** An empty for your hands on the bars, which are never drawn (#201): the quad still shows and hides it. */
export function handsOn(bars: THREE.Object3D): void {
  const hands = new THREE.Group();
  hands.name = 'riderHands';
  hands.userData.keep = true;
  hands.visible = false;
  bars.add(hands);
}

const SAMPLE_BAR: HalfBar = [[0.36, 0.03, -0.06], [0.24, 0.03, -0.02], [0.05, 0, 0]];
const show = (g: THREE.BufferGeometry, mat = cabMats().plastic): THREE.Mesh => new THREE.Mesh(g, mat);

/** What the bars' kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Handlebar pieces',
  about: 'What a quad\'s bars and the controls on them are put together with when they are built from photos',
  helpers: {
    boltHead: 'a bolt\'s head for a machine with rows of them, as a geometry',
    barAt: 'the middle of the bar at a distance out',
    onBar: 'a frame square to the bar, for what is clamped to it',
    movingIn: 'a group in a frame, for what moves in it',
    standGrips: 'stands a grip on each end of the bar',
    handsOn: 'where your hands are, never drawn',
    roundedOutline: 'a rounded oblong\'s outline, for `plate`',
    screwCross: 'the cross in a `screwHead`, which is another material',
    printed: 'one piece of a printed sheet laid flat in a frame',
    capRibs: 'fine ribs across a switch\'s cap',
    v3: 'a point as a vector',
    box: 'quadPieces.ts\'s, handed on',
    merged: 'quadPieces.ts\'s, handed on',
    put: 'quadPieces.ts\'s, handed on',
    rod: 'quadGeometry.ts\'s, handed on',
  },
  pieces: [
    { name: 'wholeBar', about: 'The bar itself, right across, from its left half', takes: 'bar, r, bend, radial', sample: () => show(wholeBar(SAMPLE_BAR, 0.011, 0.04)) },
    { name: 'plate', about: 'A flat casting off its outline, its edges bevelled', takes: 'outline, from, deep, edge', sample: () => show(plate(roundedOutline(0.05, 0.06, 0.008), 0, 0.03)) },
    { name: 'along', about: 'A housing off its outline seen from the bar\'s end, run along the bar', takes: 'outline, x0, x1, edge', sample: () => show(along(roundedOutline(0.05, 0.05, 0.01), -0.025, 0.025)) },
    { name: 'turned', about: 'A turned piece between two points off its profile', takes: 'a, b, profile, segments', sample: () => show(turned([0, 0, 0], [0, 0.02, 0], [[0.012, 0], [0.012, 0.016], [0.001, 0.02]])) },
    { name: 'stave', about: 'One raised block of a grip\'s tread', takes: 'r, high, from, to, turn, round', sample: () => show(stave(0.016, 0.002, 0, 0.05, 0, 0.8)) },
    { name: 'rib', about: 'A plain small block, for a rib or a slot', takes: 'w, h, d, x, y, z', sample: () => show(rib(0.02, 0.003, 0.004, 0, 0, 0)) },
    { name: 'thumbPaddle', about: 'A thumb throttle\'s curled paddle', takes: 'outline, mid, curl, deep', sample: () => show(thumbPaddle(roundedOutline(0.04, 0.02, 0.008), 0.01)) },
    { name: 'blade', about: 'A brake lever\'s blade through points, with a ball on its end', takes: 'path, r(t), flat, ball, steps', sample: () => show(blade([[0, 0, 0], [0.08, 0, 0.012], [0.17, 0, -0.01]], () => 0.007, 0.65, 0.009)) },
    { name: 'clampRing', about: 'A clamp\'s ring round the bar', takes: 'x, wide, r, segments', sample: () => show(clampRing(0, 0.02, 0.017)) },
    { name: 'boot', about: 'A cable\'s rubber boot between two points, ribbed', takes: 'a, b, r0, r1, ribs, segments', sample: () => show(boot([0, 0, 0], [0.05, 0, 0], 0.009, 0.005, 3)) },
    { name: 'screwHead', about: 'A cross-head screw let into a face', takes: 'x, y, z, r', sample: () => show(screwHead(0, 0, 0)) },
    { name: 'hexBolt', about: 'A plain hexagon between two points', takes: 'a, b, r', sample: () => show(hexBolt([0, 0, 0], [0, 0.008, 0], 0.006)) },
    { name: 'switchKey', about: 'An ignition key in its switch: `steel` and `head`', takes: 'nothing', sample: () => show(merged(Object.values(switchKey()))) },
  ],
};

export { box, merged, put, rod };
