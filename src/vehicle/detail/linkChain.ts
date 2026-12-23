import * as THREE from 'three';
import { sampleMaterial, sampleMesh, type Kit } from '../../world/kits/catalogue.ts';

// A chain of oval steel links laid along a path, each turned a quarter from the one before as a real chain hangs (#142's snow chains first;
// a tow chain or a gate chain can take it too). One geometry for the lot, so a chain costs one mesh. Each link is a low ring (4 by 3
// segments, 24 triangles): at the sizes chains come in, more is only seen in a close-up nobody takes.

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

/** Points every `pitch` metres along a polyline (`points`, Vector3s), with the way it runs at each. */
export function alongPath(points: THREE.Vector3[], pitch: number): { at: THREE.Vector3; dir: THREE.Vector3 }[] {
  const out: { at: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  let carry = pitch / 2; // the first link's middle is half a link in
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = a.distanceTo(b);
    if (len < 1e-6) continue;
    const dir = b.clone().sub(a).divideScalar(len);
    let d = carry;
    for (; d <= len; d += pitch) out.push({ at: a.clone().addScaledVector(dir, d), dir });
    carry = d - len;
  }
  return out;
}

/**
 * The links along `points` as one geometry. `normal(at)` gives the way a link's flat faces for the first of each pair (the next is turned
 * a quarter about the chain); `link` is the inside length of a link, `wire` the thickness of its steel.
 */
export function linkChainGeometry(points: THREE.Vector3[], { link = 0.026, wire = 0.0045, normal = () => UP }: { link?: number; wire?: number; normal?: (at: THREE.Vector3) => THREE.Vector3 } = {}): THREE.BufferGeometry {
  const pitch = link * 0.82; // links overlap where they hook through each other
  const ring = new THREE.TorusGeometry(link * 0.32, wire / 2, 3, 4).rotateZ(Math.PI / 4).scale(1.65, 1, 1);
  const pos = ring.attributes.position;
  const nor = ring.attributes.normal;
  if (!ring.index) throw new TypeError('linkChainGeometry: the ring has no index'); // a torus always has one
  const idx = ring.index.array;
  const spots = alongPath(points, pitch);
  const positions = new Float32Array(spots.length * idx.length * 3);
  const normals = new Float32Array(spots.length * idx.length * 3);
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  let k = 0;
  spots.forEach((s, j) => {
    n.copy(normal(s.at));
    n.addScaledVector(s.dir, -n.dot(s.dir));
    if (n.lengthSq() < 1e-8) n.copy(Math.abs(s.dir.y) < 0.9 ? UP : ACROSS).addScaledVector(s.dir, -n.dot(s.dir)); // along the normal: any square way
    n.normalize();
    b.crossVectors(s.dir, n);
    // The ring lies in its local x-y plane: x along the chain, y across it. Every other link stands on edge.
    if (j % 2) m.makeBasis(s.dir, b, n.clone().negate());
    else m.makeBasis(s.dir, n, b);
    m.setPosition(s.at);
    nm.getNormalMatrix(m);
    for (const i of idx) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      positions.set([v.x, v.y, v.z], k * 3);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      normals.set([v.x, v.y, v.z], k * 3);
      k++;
    }
  });
  ring.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * A bar swept along `path` (in the x-y plane), its section an oval `half(t)` = [in the plane, across it] half-widths at `t` 0..1 of the way along,
 * `sides` round, closed at both ends. Its uvs run along it in metres over `tile` and round it once. Each face of it for which `worn(t, k)` (`k`
 * the side round it, 0 the +in-plane side) says so is in the second material group, the rest and the ends in the first: a hook's saddle worn bare
 * on its inside only.
 */
function sweptBar(
  path: THREE.Vector3[], half: (t: number) => readonly [number, number], { sides = 8, tile = 0.25, worn = (_t: number, _k: number): boolean => false } = {},
): THREE.BufferGeometry {
  const n = path.length;
  const along = [0];
  for (let i = 1; i < n; i++) along.push(along[i - 1] + path[i].distanceTo(path[i - 1]));
  const total = along[n - 1];
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const across = new THREE.Vector3(0, 0, 1);
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    tan.subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    side.crossVectors(across, tan).normalize();
    const [a, b] = half(along[i] / total);
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      const p = path[i].clone().addScaledVector(side, Math.cos(t) * a).addScaledVector(across, Math.sin(t) * b);
      pos.push(p.x, p.y, p.z);
      uv.push(along[i] / tile, k / sides);
    }
  }
  const ring = sides + 1;
  const bare: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const t = (along[i] + along[i + 1]) / 2 / total;
    for (let k = 0; k < sides; k++) {
      const p = i * ring + k;
      (worn(t, k) ? bare : index).push(p, p + ring, p + 1, p + 1, p + ring, p + ring + 1);
    }
  }
  // The two ends, each closed by a fan round its middle.
  for (const [i, dir] of [[0, -1], [n - 1, 1]] as const) {
    const mid = pos.length / 3;
    pos.push(path[i].x, path[i].y, path[i].z);
    uv.push(along[i] / tile, 0.5);
    for (let k = 0; k < sides; k++) {
      const p = i * ring + k;
      if (dir > 0) index.push(p, p + 1, mid);
      else index.push(p + 1, p, mid);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.addGroup(0, index.length, 0);
  geo.addGroup(index.length, bare.length, 1);
  index.push(...bare);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A forged hook's materials: its finish (black, or a colour's paint), and the bare steel it is worn to and its latch is made of. */
export interface HookMats { paint: THREE.Material; steel: THREE.Material }

/**
 * A forged eye hook with a sprung safety latch (#1358), as a chain's or a tow rope's hook is held in your hand, after a grade 80 hook: an eye at
 * the origin, where the chain or rope is fixed, a shank of round section up +y, the bowl's saddle over the top, thick and oval, and the tip turned
 * down and in, tapering to a point. A thin latch plate is pinned through the shank and rests on the tip's inside. Its finish is worn through to
 * bare steel on the saddle's inside and the tip, where the load and the hand rub it. About 8 cm tall at `size` 1, in the x-y plane, the bowl
 * towards +x.
 */
export function forgedHook(mats: HookMats, { size = 1 }: { size?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = 'forgedHook';
  const s = size;
  const R = 0.021; // the bowl's radius to the middle of the bar
  const C = 0.045; // the bowl's middle above the eye, at the top of the straight shank
  const path: THREE.Vector3[] = [];
  for (let i = 0; i <= 3; i++) path.push(new THREE.Vector3(0, (0.007 + ((C - 0.007) * i) / 3) * s, 0)); // the shank
  const steps = 20;
  const from = Math.PI;
  const to = -0.6;
  for (let i = 1; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps; // over the top and round past the far side, so the bowl is wider than its throat
    path.push(new THREE.Vector3((R + R * Math.cos(a)) * s, (C + R * Math.sin(a)) * s, 0));
  }
  path.push(new THREE.Vector3(0.034 * s, 0.027 * s, 0), new THREE.Vector3(0.0285 * s, 0.0235 * s, 0)); // the point, turned back in towards the shank
  const shank = 3 / path.length;
  // Round in the shank, deepest in the plane at the saddle (a third of the way round the bowl), tapering to the point.
  const half = (t: number): readonly [number, number] => {
    if (t <= shank) return [0.006 * s, 0.006 * s];
    const u = (t - shank) / (1 - shank);
    const deep = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5);
    const taper = u < 0.5 ? 1 : 1 - ((u - 0.5) / 0.5) * 0.62; // thick at the back of the bowl, drawn down to the point
    return [(0.006 + 0.0025 * deep) * s * taper, (0.006 - 0.0008 * deep) * s * taper];
  };
  // Worn bare on the saddle's inside, where the load bears, widest at its middle, and all round the last of the point.
  const sides = 12;
  const worn = (t: number, k: number): boolean => {
    if (t > 0.95) return true;
    const u = (t - shank) / (1 - shank);
    if (u < 0.2 || u > 0.7) return false;
    return Math.abs(k - sides / 2) <= 1 + Math.round(1.4 * Math.sin(((u - 0.2) / 0.5) * Math.PI));
  };
  const body = new THREE.Mesh(sweptBar(path, half, { sides, tile: 0.25, worn }), [mats.paint, mats.steel]);
  body.name = 'hookBody';
  g.add(body);
  // The eye, its top sunk into the shank's foot so they read as one forging.
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0105 * s, 0.0034 * s, 8, 20), mats.paint);
  eye.name = 'hookEye';
  g.add(eye);
  // The latch: a pressed strip from a rivet through the shank to the tip's inside, and the rivet's two heads.
  const tip = path[path.length - 1];
  const pin = new THREE.Vector3(0.005 * s, 0.03 * s, 0);
  const rest = new THREE.Vector3(tip.x - 0.003 * s, tip.y + 0.002 * s, 0);
  const len = pin.distanceTo(rest) + 0.003 * s;
  const latch = new THREE.Mesh(new THREE.BoxGeometry(len, 0.0016 * s, 0.0095 * s), mats.steel);
  latch.name = 'hookLatch';
  latch.position.copy(pin).add(rest).multiplyScalar(0.5);
  latch.rotation.z = Math.atan2(rest.y - pin.y, rest.x - pin.x);
  g.add(latch);
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.002 * s, 0.002 * s, 0.0138 * s, 8).rotateX(Math.PI / 2), mats.steel);
  rivet.name = 'hookRivet';
  rivet.position.set(0.0015 * s, 0.03 * s, 0);
  g.add(rivet);
  return g;
}

/** What the link chain kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Link chain',
  about: 'A chain of oval steel links laid along a path as one geometry: snow chains, a tow chain, a gate chain',
  helpers: {
    alongPath: 'a point along a path',
  },
  pieces: [
    {
      name: 'linkChainGeometry', about: 'The links along a polyline as one geometry, each turned a quarter from the one before',
      takes: 'points, { link, wire, normal }', sample: () => sampleMesh(linkChainGeometry([new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.5, 0.2, 0)])),
    },
    {
      name: 'forgedHook', about: 'A forged eye hook with a sprung safety latch, its finish worn to steel at the saddle and tip, the eye at its origin', takes: '{ paint, steel }, { size }',
      sample: () => forgedHook({ paint: sampleMaterial(), steel: sampleMaterial() }, { size: 3 }).translateY(0.2),
    },
  ],
};
