import * as THREE from 'three';
import { quickRays } from './rays.js';

// Which faces of a model carry lettering, and which way they look (#2253). A sign is painted on its face only: a box with the sign's picture on all
// six sides, a face drawn from both sides or a second copy of it on the back reads from behind, where a real one is bare timber or steel. To know
// lettering from paint, the canvas the textures are drawn on keeps where each word was put, and a triangle is lettered if it shows the middle of one.

/** The files that paint signs in strokes and outlines and not in words: on a picture any of them makes, all that is stroked or filled counts as lettering. */
const SIGN_PAINTERS = /\/(roadSigns|directionSigns|directionFaces|warningFaces|footwaySignFace|giveWayFace|limitDiscs|numberPlateFace|footpathPost)\.ts|officeSignTexture/;

/** A canvas as `fakeCanvas` (helpers/vehicleModels.js) that keeps in `marks` the middle of everything lettered on it: [x, y] in its pixels. */
export function letteredCanvas() {
  const marks = [];
  const isSign = SIGN_PAINTERS.test(new Error().stack ?? ''); // who asked for it
  const own = {};
  const stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  let path = [];
  const mul = ([a, b, c, d, e, f]) => {
    const [A, B, C, D, E, F] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(own.font ?? '')?.[1] ?? 10);
  const word = (t, x, y) => {
    if (!String(t).trim()) return;
    const wide = String(t).length * size() * 0.55;
    const align = own.textAlign ?? 'start';
    const dx = /left|start/.test(align) ? wide / 2 : /right|end/.test(align) ? -wide / 2 : 0;
    const dy = own.textBaseline === 'middle' ? 0 : own.textBaseline === 'top' ? size() * 0.4 : -size() * 0.35;
    marks.push([...at(x + dx, y + dy), String(t)]);
  };
  const shape = () => {
    if (!path.length) return;
    const mid = (k) => (Math.min(...path.map((p) => p[k])) + Math.max(...path.map((p) => p[k]))) / 2;
    marks.push([mid(0), mid(1), null]);
  };
  const acts = {
    save: () => void stack.push(m),
    restore: () => void (m = stack.pop() ?? m),
    translate: (x, y) => mul([1, 0, 0, 1, x, y]),
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: (a) => mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    transform: (...t) => mul(t),
    setTransform: (...t) => void (m = t.length === 6 ? t : [1, 0, 0, 1, 0, 0]),
    beginPath: () => void (path = []),
    moveTo: (x, y) => void path.push(at(x, y)),
    lineTo: (x, y) => void path.push(at(x, y)),
    arc: (x, y) => void path.push(at(x, y)),
    quadraticCurveTo: (_a, _b, x, y) => void path.push(at(x, y)),
    bezierCurveTo: (_a, _b, _c, _d, x, y) => void path.push(at(x, y)),
    fillText: word,
    strokeText: word,
    // Letters drawn as outlines with holes in them (limitDiscs.ts), which nothing else is filled as; on a sign's own picture, any shape.
    fill: (rule) => void ((isSign || rule === 'evenodd') && shape()),
    stroke: () => void (isSign && shape()),
    measureText: (t) => ({ width: String(t).length * 10 }),
  };
  const ctx = new Proxy(own, {
    get: (t, k) => acts[k] ?? (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })),
    set: (t, k, v) => ((t[k] = v), true),
  });
  const canvas = { width: 0, height: 0, style: {}, marks, getContext: () => ctx };
  own.canvas = canvas;
  return canvas;
}

const inside = ([px, py], [a, b, c]) => {
  if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-9) return false; // one spot of the picture's paint, stretched over it
  const side = (p, q) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]);
  const s = [side(a, b), side(b, c), side(c, a)];
  return s.every((v) => v >= -1e-9) || s.every((v) => v <= 1e-9);
};

/**
 * Every lettered triangle of `model`: [{ mark, word, normal, centre, reach, both, name }], in the world: the word it shows (`mark`, one painting of it), which way it looks, its middle, its longest side, and whether its material draws it from behind too.
 */
export function letteredFaces(model) {
  model.updateMatrixWorld(true);
  const out = [];
  model.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.uv) return;
    const { position: p, uv } = o.geometry.attributes;
    const index = o.geometry.index;
    const count = index ? index.count : p.count;
    const groups = Array.isArray(o.material) ? o.geometry.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const g of groups) {
      const material = [o.material].flat()[g.materialIndex];
      const image = material?.map?.image;
      if (!image?.marks?.length || !image.width) continue;
      material.map.updateMatrix();
      const marks = image.marks.map((q) => [q[0] / image.width, material.map.flipY ? 1 - q[1] / image.height : q[1] / image.height, q]);
      for (let i = g.start; i + 2 < Math.min(count, g.start + g.count); i += 3) {
        const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
        const uvs = ids.map((k) => new THREE.Vector2().fromBufferAttribute(uv, k).applyMatrix3(material.map.matrix).toArray());
        const lo = [0, 1].map((k) => Math.floor(Math.min(...uvs.map((q) => q[k])) + 1e-6)); // (a picture laid again and again starts over at each whole number)
        const on = marks.flatMap((q, k) => (inside([q[0] + lo[0], q[1] + lo[1]], uvs) ? [k] : []));
        if (!on.length) continue;
        const [a, b, c] = ids.map((k) => new THREE.Vector3().fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld));
        const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
        if (normal.length() < 1e-9) continue;
        const centre = a.clone().add(b).add(c).divideScalar(3);
        const reach = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        for (const mark of on) out.push({ mark: marks[mark][2], word: marks[mark][2][2] ?? 'a letter',  normal: normal.clone().normalize(), centre, reach, both: material.side !== THREE.FrontSide, name: o.name || o.parent?.name || o.geometry.type });
      }
    }
  });
  return out;
}

/**
 * What of `model` can be read from another side than its front, as `mesh: "word" how`: the same word of the same picture twice on one thing, looking different ways, or a face
 * drawn from both sides with nothing within 6 cm behind it to hide its back (a paper pinned to its board is).
 */
export function letteredTwice(model) {
  const found = new Set();
  const by = new Map();
  const solid = [];
  let ray = null;
  for (const f of letteredFaces(model)) {
    if (f.both) {
      if (!ray) {
        ray = new THREE.Raycaster();
        model.traverse((o) => o.isMesh && Number.isFinite(o.geometry?.attributes?.position?.array[0]) && solid.push(quickRays(o))); // (what stands on the stand-in world's ground is nowhere)
      }
      ray.far = 0.06;
      ray.set(f.centre.clone().addScaledVector(f.normal, -5e-4), f.normal.clone().negate());
      if (!ray.intersectObjects(solid, false).length) found.add(`${f.name}: "${f.word}" drawn from behind too`);
    }
    if (!by.has(f.mark)) by.set(f.mark, []);
    by.get(f.mark).push(f);
  }
  for (const list of by.values()) for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) {
    const facing = a.normal.dot(b.normal);
    if (facing < 0.5 && a.centre.distanceTo(b.centre) < Math.max(a.reach, b.reach)) found.add(`${a.name}: "${a.word}" on its ${facing < -0.5 ? 'back' : 'edge'} too`);
  }
  return [...found];
}
