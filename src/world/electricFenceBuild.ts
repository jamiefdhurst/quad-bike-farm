// Draws the electric fence (the line and the numbers are in electricFence.js): plastic posts every few metres, two strands of yellow and
// white tape sagging between them, a stout post either side of the gap with a warning sign on each face, and the energiser on the east hedge with a
// red light that blinks with each tick. All procedural.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createElectricFence } from './electricFence.ts';
import { context2d } from '../core/pageElement.ts';
import type { BuildContext } from './buildContext.ts';

const SPACING = 4; // m between posts
const SAG = 0.05; // m a strand drops between posts
const SIGN_W = 0.26; // m across the warning sign; it is half as tall

/**
 * The warning sign's face as British ones are made: a yellow plate, black-bordered, a black-edged warning triangle with a lightning bolt in it, and
 * WARNING ELECTRIC FENCE in black capitals beside it. 2:1, as the plate is.
 */
function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = context2d(c, 'the electric fence\'s sign');
  ctx.fillStyle = '#f2c500';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 118);
  // The triangle, its corners a little rounded, and the bolt in it.
  ctx.lineJoin = 'round';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(56, 22);
  ctx.lineTo(100, 104);
  ctx.lineTo(12, 104);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.moveTo(62, 42);
  ctx.lineTo(44, 74);
  ctx.lineTo(56, 74);
  ctx.lineTo(48, 98);
  ctx.lineTo(72, 64);
  ctx.lineTo(60, 64);
  ctx.lineTo(70, 42);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
  ctx.fillText('WARNING', 177, 34);
  ctx.font = 'bold 26px Arial, Helvetica, sans-serif';
  ctx.fillText('ELECTRIC', 177, 66);
  ctx.fillText('FENCE', 177, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Builds the fence on the pasture, if the layout has one. `c` is the props context (props.js). */
export function buildElectricFence({ scene, layout, heights }: Pick<BuildContext, 'scene' | 'layout' | 'heights'>): void {
  const fence = createElectricFence(layout);
  if (!fence) return;
  const ground = (p: { x: number, z: number }) => heights.heightAt(p.x, p.z);
  const group = new THREE.Group();
  group.name = 'electric fence';

  // Posts: thin white plastic stakes, and stouter timber ones either side of the gap.
  const posts: THREE.BoxGeometry[] = [];
  const post = (s: number, h: number, w: number) => {
    const p = fence.pointAt(s);
    const g = new THREE.BoxGeometry(w, h, w);
    g.translate(p.x, ground(p) + h / 2 - 0.1, p.z);
    posts.push(g);
  };
  for (const [a, b] of fence.spans()) {
    const n = Math.max(1, Math.round((b - a) / SPACING));
    for (let i = 0; i <= n; i++) post(a + ((b - a) * i) / n, 1.15, 0.05);
  }
  const stout = [fence.gap.at - fence.gap.half, fence.gap.at + fence.gap.half];
  for (const x of stout) post(x, 1.35, 0.13);
  const stakes = new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: 0xcfcdc2, roughness: 0.8 }));
  stakes.castShadow = true;
  group.add(stakes);

  // The tape: a narrow ribbon per strand along each run, following the ground with a little sag between posts.
  const pos: number[] = [];
  const index: number[] = [];
  for (const [a, b] of fence.spans()) {
    const n = Math.max(1, Math.round((b - a) / SPACING));
    for (const h of fence.heights) {
      const base = pos.length / 3;
      const steps = n * 4;
      for (let i = 0; i <= steps; i++) {
        const p = fence.pointAt(a + ((b - a) * i) / steps);
        const phase = (i % 4) / 4;
        const y = ground(p) + h - SAG * 4 * phase * (1 - phase);
        pos.push(p.x, y - 0.012, p.z, p.x, y + 0.012, p.z);
      }
      for (let i = 0; i < steps; i++) index.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const tape = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe9d24a, roughness: 0.6, side: THREE.DoubleSide }));
  group.add(tape);

  // The warning signs on the faces of both stout posts, read from either side as you come to the gap (#1207). A British one is a yellow plate at
  // least 200 by 100 mm; this is a little over, so it reads from the saddle.
  const signGeo = new THREE.PlaneGeometry(SIGN_W, SIGN_W / 2);
  const signMat = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.7 });
  for (const s of fence.signs(0.13 / 2 + 0.006)) {
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(s.x, ground(s) + 1.05, s.z);
    sign.rotation.y = s.yaw;
    group.add(sign);
  }

  // The energiser: a grey box on a post at the east end, a red light on it.
  const [ex, ez] = fence.to;
  const eg = ground({ x: ex, z: ez });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.16), new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 0.6 }));
  box.position.set(ex, eg + 1.05, ez - 0.1);
  group.add(box);
  post(fence.length, 1.25, 0.1);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0x400000 }));
  led.position.set(ex + 0.1, eg + 1.1, ez - 0.19);
  led.name = 'fence led';
  group.add(led);
  const stake = new THREE.Mesh(mergeGeometries([posts[posts.length - 1]]), stakes.material);
  group.add(stake);

  scene.add(group);
}
