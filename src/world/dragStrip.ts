import * as THREE from 'three';
import { stripPoint } from './layout.ts';
import { cone, LAP_SCALE, type ConeKind } from './startLine.ts';
import { context2d } from '../core/pageElement.ts';

/** The drag strip as the layout has it (`layout.dragStrip`): where it starts and which way it runs, how long and wide, and whether it is on the drive. */
export interface DragStrip { x: number; z: number; yaw: number; length: number; runOff: number; width: number; coneOut?: number; onDrive?: boolean }

type HeightAt = (x: number, z: number) => number;

// The drag strip (layout.dragStrip): a rough patch of gravel laid over the levelled ground, with ragged edges and ends that thin out into the grass,
// and only cones to mark the start and the finish. Only something to look at: nothing here has a collider, so the quad rides on the ground under it.
// On the new farm (#616) the races run along the drive (`strip.onDrive`): no gravel, only the cones, standing on the verges either side of the tarmac.

function gravelTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = context2d(canvas, 'the drag strip\'s gravel');
  ctx.fillStyle = '#9b958a';
  ctx.fillRect(0, 0, size, size);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const v = 110 + Math.floor(random() * 90);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 12},0.55)`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The cones: a pair at the start (green) and a pair at the finish (blue), just outside the edges (on the drive, on its verges). */
export function conePlaces(strip: DragStrip): Array<{ kind: ConeKind, x: number, z: number }> {
  const out: Array<{ kind: ConeKind, x: number, z: number }> = [];
  const ends: Array<[number, ConeKind]> = [[0, 'start'], [strip.length, 'finish']];
  for (const [at, kind] of ends) {
    for (const side of [-1, 1]) out.push({ kind, ...stripPoint(strip, at, side * (strip.coneOut ?? strip.width / 2 + 0.4)) });
  }
  return out;
}

function addCones(group: THREE.Group, heightAt: HeightAt, strip: DragStrip): void {
  for (const { kind, x, z } of conePlaces(strip)) {
    const c = cone(kind);
    c.scale.setScalar(LAP_SCALE);
    c.position.set(x, heightAt(x, z), z);
    c.rotation.y = strip.yaw + Math.PI / 2; // the words face along the strip
    group.add(c);
  }
}

/** Builds the strip into the scene and returns its group. `heightAt(x, z)` is the ground. */
export function buildDragStrip(scene: THREE.Object3D, heightAt: HeightAt, strip: DragStrip): THREE.Group {
  const group = new THREE.Group();
  group.name = 'dragStrip';
  if (strip.onDrive) {
    addCones(group, heightAt, strip);
    scene.add(group);
    return group;
  }
  const behind = 6;
  const total = behind + strip.length + strip.runOff;
  const cols = Math.round(strip.width / 1);
  const rows = Math.round(total / 1.5);
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Ragged edges: each side wanders in and out along its length, and the ends thin out into the grass rather than stopping square.
  const wander = (n: number) => {
    const out: number[] = [];
    let v = 0;
    for (let i = 0; i <= n; i++) {
      v = v * 0.8 + (random() - 0.5) * 0.9;
      out.push(v);
    }
    return out;
  };
  const leftEdge = wander(rows);
  const rightEdge = wander(rows);
  const earth = new THREE.Color(0x6b5c3e);
  const gravel = new THREE.Color(0xffffff);

  // The surface: a grid of points laid on the ground, a hair above it.
  const positions: number[] = [];
  const uvs: number[] = [];
  const colours: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const along = -behind + (total * r) / rows;
    // Within a few metres of either end it is patchy and narrow.
    const endFade = Math.min(1, Math.min(r, rows - r) / 4);
    const half = (strip.width / 2) * (0.55 + 0.45 * endFade);
    for (let c = 0; c <= cols; c++) {
      const t = c / cols * 2 - 1; // -1..1 across
      const edge = t < 0 ? leftEdge[r] : rightEdge[r];
      const across = t * (half + edge * 0.9) + (random() - 0.5) * 0.35;
      const p = stripPoint(strip, along + (random() - 0.5) * 0.5, across);
      // Edge and end vertices go earthy, so it blends in.
      const edgeness = Math.min(1, Math.max(0, (Math.abs(t) - 0.55) / 0.45));
      const blend = Math.min(1, edgeness * 0.85 + (1 - endFade) * 0.7 + random() * 0.15);
      positions.push(p.x, heightAt(p.x, p.z) + 0.07 - blend * 0.025, p.z); // always above the ground (the visual terrain is coarser than heightAt), or its edges shimmer as you move
      uvs.push((c / cols) * (strip.width / 3), (r / rows) * (total / 3));
      const col = gravel.clone().lerp(earth, blend);
      colours.push(col.r, col.g, col.b);
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gravelTexture(), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  surface.receiveShadow = true;
  group.add(surface);

  addCones(group, heightAt, strip);
  scene.add(group);
  return group;
}
