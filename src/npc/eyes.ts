import * as THREE from 'three';
import { irisOffset, GAZE_PARAMS } from './eyeGaze.ts';
import type { Gaze } from './eyeGaze.ts';
import type { Eye } from './eyelidShape.ts';
import type { PaintedShape } from './eyelids.ts';
import { PALETTE, bodyMesh } from './outfit.ts';

/** What her eyes read of her rig (characterRig.ts): her model, and her Head bone to hang them on. */
export interface EyesRig { model: THREE.Object3D, bones: Partial<Record<string, THREE.Object3D>> }

/** A shape for an eye's mesh: its points, and its uvs or how light each point is. */
interface EyeShape { positions: number[][], uvs?: number[][], light?: number[], index: number[] }

/** Her eyes: each one's white, lash ring and the texture that slides, the point between them, and the way to aim them. */
export interface Eyes {
  parts: { eye: Eye, mesh: THREE.Mesh, ring: THREE.Mesh, map: THREE.CanvasTexture }[],
  centre: number[],
  setGaze(gaze: Gaze, p?: typeof GAZE_PARAMS): void,
}

// Her eyes (#179, docs/decisions/girls.md "Eyes that follow her attention"). The model's eyes are painted dark ovals with nothing in them
// to turn, and uneven, so the paint is hidden (as the brows' is, face.js) and each eye drawn in its place: a dark ring for the lash line,
// thicker on top, round a white with the iris and pupil in its texture. Looking somewhere slides the white's texture, so the iris moves
// inside it and is cut off at its edge while the ring stays put. Laid on the plane eyelidShape.js fits to the painted eye, under the lid
// (LID.out), and parented to the Head bone as the lids are.

export const EYE_LOOK = {
  whiteWide: 0.86, // the white's half-width as a share of the painted eye's: the ring round it is her lash line
  whiteTall: 0.8, // and its half-height
  whiteDrop: 0.1, // how far the white sits below the eye's middle, as a share of its half-height: the ring thicker on top, with the lashes
  out: 0.008, // how far it lies off the face, beyond the painted eye's highest point: clear of every facet round it (the lid lies at LID.out, above)
  dome: 0.0025, // how far the eye's middle rounds out, as an eye does: still under the lid
  lowerLash: 0.55, // how much lighter the ring is under the eye than over it (0 as dark, 1 her skin): lashes on top, a soft lower lid
  iris: 0.7, // the iris's radius as a share of the white's half-width
  pupil: 0.4, // the pupil's as a share of the iris's
  rings: 5, // few: the white is nearly flat, and a view with the girls in it is near its triangle budget
  segments: 24,
};

const SIZE = 128;

/** The white with an iris and pupil in its middle, for an iris of `colour` on a white `a` wide and `b` tall (so the iris is round on her). */
function eyeCanvas(colour: THREE.ColorRepresentation, a: number, b: number, look: typeof EYE_LOOK = EYE_LOOK): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new TypeError('eyeCanvas: no 2D canvas to paint her eye on');
  // The white, a little shaded toward its edge where the eye rounds away and the lid shadows it.
  const white = ctx.createRadialGradient(SIZE / 2, SIZE * 0.55, SIZE * 0.1, SIZE / 2, SIZE / 2, SIZE * 0.6);
  white.addColorStop(0, '#ece6da');
  white.addColorStop(1, '#bdb4a6');
  ctx.fillStyle = white;
  ctx.fillRect(0, 0, SIZE, SIZE);
  // The iris: round on her face, so squeezed in the texture by the white's shape. Darker at its rim, streaked from the middle.
  const rx = (SIZE / 2) * look.iris;
  const ry = rx * (a / b);
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(1, ry / rx);
  const c = new THREE.Color(colour);
  const dark = c.clone().multiplyScalar(0.45).getStyle();
  const iris = ctx.createRadialGradient(0, 0, rx * look.pupil, 0, 0, rx);
  iris.addColorStop(0, c.clone().lerp(new THREE.Color('#c8a25a'), 0.25).getStyle());
  iris.addColorStop(0.55, c.getStyle());
  iris.addColorStop(0.88, dark);
  iris.addColorStop(1, '#1c1814');
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.clone().multiplyScalar(0.7).getStyle();
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const t = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(t) * rx * look.pupil, Math.sin(t) * rx * look.pupil);
    ctx.lineTo(Math.cos(t) * rx * 0.85, Math.sin(t) * rx * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = '#0c0a09';
  ctx.beginPath();
  ctx.arc(0, 0, rx * look.pupil, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

/**
 * The white's vertices for a painted eye (eyelidShape.js `eyeOf`): an oval in rings from its middle, lying on the eye's plane and
 * rounded out a little. Returns { positions, uvs, index } in her Head bone's space; uv 0.5, 0.5 is the middle, 0 and 1 the oval's edge.
 */
/** A point on the eye at `x`, `y` in the Head bone's space: on the plane the lid lies off, a little under the lid, rounded out toward its middle. */
function surface(eye: Eye, x: number, y: number, look: typeof EYE_LOOK): number[] {
  const r = ((x - eye.x) / eye.hw) ** 2 + ((y - eye.y) / eye.hh) ** 2;
  return [x, y, eye.plane.a + eye.plane.b * x + eye.plane.c * y + eye.proud + look.out + look.dome * Math.max(0, 1 - r)];
}

export function whiteShape(eye: Eye, look: typeof EYE_LOOK = EYE_LOOK): { positions: number[][], uvs: number[][], index: number[] } {
  const a = eye.hw * look.whiteWide;
  const b = eye.hh * look.whiteTall;
  const cy = eye.y - eye.hh * look.whiteDrop;
  const positions: number[][] = [];
  const uvs: number[][] = [];
  const at = (u: number, v: number): void => {
    positions.push(surface(eye, eye.x + u * a, cy + v * b, look));
    uvs.push([0.5 + u / 2, 0.5 + v / 2]);
  };
  at(0, 0);
  for (let r = 1; r <= look.rings; r++) {
    for (let s = 0; s < look.segments; s++) {
      const t = (s / look.segments) * Math.PI * 2;
      at((Math.cos(t) * r) / look.rings, (Math.sin(t) * r) / look.rings);
    }
  }
  const index: number[] = [];
  const ring = (r: number, s: number): number => 1 + (r - 1) * look.segments + (s % look.segments);
  for (let s = 0; s < look.segments; s++) index.push(0, ring(1, s), ring(1, s + 1));
  for (let r = 1; r < look.rings; r++) {
    for (let s = 0; s < look.segments; s++) {
      index.push(ring(r, s), ring(r + 1, s), ring(r + 1, s + 1), ring(r, s), ring(r + 1, s + 1), ring(r, s + 1));
    }
  }
  return { positions, uvs, index };
}

/** The lash ring round the white: from the white's edge out to the painted eye's oval. Returns { positions, index }. */
export function ringShape(eye: Eye, look: typeof EYE_LOOK = EYE_LOOK): { positions: number[][], light: number[], index: number[] } {
  const cy = eye.y - eye.hh * look.whiteDrop;
  const positions: number[][] = [];
  const light: number[] = []; // 0 lash dark over the eye, up to lowerLash under it
  for (let s = 0; s < look.segments; s++) {
    const t = (s / look.segments) * Math.PI * 2;
    const [c, n] = [Math.cos(t), Math.sin(t)];
    positions.push(surface(eye, eye.x + c * eye.hw * look.whiteWide, cy + n * eye.hh * look.whiteTall, look));
    positions.push(surface(eye, eye.x + c * eye.hw, eye.y + n * eye.hh, look));
    const under = look.lowerLash * Math.max(0, -n) ** 0.7;
    light.push(under, under);
  }
  const index: number[] = [];
  for (let s = 0; s < look.segments; s++) {
    const [i, o, i2, o2] = [2 * s, 2 * s + 1, (2 * s + 2) % (2 * look.segments), (2 * s + 3) % (2 * look.segments)];
    index.push(i, o, o2, i, o2, i2);
  }
  return { positions, light, index };
}

/** A mesh on her Head bone from positions and an index, lit as the face round the eye is (the plane's normal on every vertex, as the lids). */
function eyeMesh(head: THREE.Object3D, eye: Eye, shape: EyeShape, material: THREE.Material, name: string): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions.flat(), 3));
  if (shape.uvs) geo.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uvs.flat(), 2));
  if (shape.light) geo.setAttribute('color', new THREE.Float32BufferAttribute(shape.light.flatMap((k) => lashColour.clone().lerp(skinColour, k).toArray()), 3));
  const n = new THREE.Vector3(-eye.plane.b, -eye.plane.c, 1).normalize();
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(shape.positions.flatMap(() => n.toArray()), 3));
  geo.setIndex(shape.index);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.receiveShadow = true; // in her hair's shade, as her face is
  head.add(mesh);
  return mesh;
}

const lashColour = new THREE.Color().setRGB(PALETTE.dark[0] / 255, PALETTE.dark[1] / 255, PALETTE.dark[2] / 255, THREE.SRGBColorSpace); // the paint's own dark
const skinColour = new THREE.Color().setRGB(PALETTE.skin[0] / 255, PALETTE.skin[1] / 255, PALETTE.skin[2] / 255, THREE.SRGBColorSpace).multiplyScalar(0.85); // a shade under her face

/**
 * Lays a white and an iris on each of her painted eyes (`eyes`, as the lids found them) on her Head bone, the iris `colour`.
 * Returns { setGaze(gaze), centre: [x, y, z] between her eyes in the Head bone's space, parts } or null.
 */
export function addEyes(
  rig: EyesRig, eyes: Eye[] | null | undefined,
  { colour = '#5d6f7e', painted = [], skinUV = null }: { colour?: THREE.ColorRepresentation, painted?: PaintedShape[], skinUV?: number[] | null } = {},
): Eyes | null {
  const head = rig.bones.Head;
  if (!eyes?.length || !head) return null;
  // The painted eyes go: their corners point at her skin in the texture, so these are her only eyes.
  const uv = bodyMesh(rig)?.geometry.attributes.uv;
  if (uv && skinUV) {
    for (const p of painted) for (const i of p.verts) uv.setXY(i, skinUV[0], skinUV[1]);
    uv.needsUpdate = true;
  }
  const lash = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const parts = eyes.map((eye) => {
    const map = new THREE.CanvasTexture(eyeCanvas(colour, eye.hw * EYE_LOOK.whiteWide, eye.hh * EYE_LOOK.whiteTall));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; // slid, the white's edge carries on as white
    const mesh = eyeMesh(head, eye, whiteShape(eye), new THREE.MeshStandardMaterial({ map, roughness: 0.35 }), 'eyeWhite');
    const ring = eyeMesh(head, eye, ringShape(eye), lash, 'eyeLashLine');
    return { eye, mesh, ring, map };
  });
  const mid = (k: 'x' | 'y'): number => parts.reduce((s, q) => s + q.eye[k], 0) / parts.length; // between her eyes, where they are aimed from
  const cx = mid('x');
  const cy = mid('y');
  const pl = parts[0].eye.plane;
  return {
    parts,
    centre: [cx, cy, pl.a + pl.b * cx + pl.c * cy],
    /** Slides both irises to a gaze ({ yaw, pitch }, eyeGaze.js). */
    setGaze(gaze, p = GAZE_PARAMS) {
      const { u, v } = irisOffset(gaze, p);
      // The iris moves by half the shift in uv (the white is 1 across); the texture moves the other way under it.
      for (const q of parts) q.map.offset.set(-u / 2, -v / 2);
    },
  };
}
