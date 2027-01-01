// Draws the electric fence (the line and the numbers are in electricFence.js): tread-in plastic posts every few metres, two strands of white
// polytape sagging between them through the posts' clips, a stout timber post either side of the gap with a warning sign on each face, and the
// battery energiser on the south hedge with a red light that blinks with each tick, its leads to the tape and its earth stake. All procedural, from
// the fencing kit (#1358).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createElectricFence } from './electricFence.ts';
import { electricFenceMaterials, treadInPostGeometry, treadInSpikeGeometry } from './kits/fencing.ts';
import { tiledUVs, workshopMaterial, WORKSHOP_TILE } from './kits/workshop.ts';
import { worldBox } from './outbuildingProps.ts';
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

/** Builds the fence on the pasture, if the layout has one. `c` is the props context (props.ts). */
export function buildElectricFence({ scene, layout, heights }: Pick<BuildContext, 'scene' | 'layout' | 'heights'>): void {
  const fence = createElectricFence(layout);
  if (!fence) return;
  const ground = (p: { x: number, z: number }) => heights.heightAt(p.x, p.z);
  const group = new THREE.Group();
  group.name = 'electric fence';
  const mats = electricFenceMaterials(); // the fencing kit's: faded plastic, the tape, insulators, timber, steel (#1358)
  const o = fence.pointAt(0);
  const one = fence.pointAt(1);
  const along = new THREE.Vector3(one.x - o.x, 0, one.z - o.z).normalize(); // the fence is straight
  const yaw = Math.atan2(along.x, along.z) - Math.PI / 2; // turns a post's x along the fence, its clips' +z across it

  // Posts: tread-in plastic stakes gone cream in the sun, each with its tread and a clip at each strand, stood so the tape runs through the clips
  // on the fence's line; and stouter timber ones either side of the gap and at the energiser, with a black insulator where each strand ends.
  const posts: THREE.BufferGeometry[] = [];
  const timbers: THREE.BufferGeometry[] = [];
  const insulators: THREE.BufferGeometry[] = [];
  const turn = new THREE.Matrix4();
  const treadIn = treadInPostGeometry(1.15, fence.heights); // the tape's lower edge rests on each clip's arm
  const spike = treadInSpikeGeometry();
  const spikes: THREE.BufferGeometry[] = [];
  const post = (s: number) => {
    const p = fence.pointAt(s);
    turn.makeRotationY(yaw).setPosition(p.x, ground(p), p.z);
    posts.push(treadIn.clone().translate(0, 0, -0.03).applyMatrix4(turn));
    spikes.push(spike.clone().translate(0, 0, -0.03).applyMatrix4(turn));
  };
  const stake = (s: number, h: number, w: number, from: number) => {
    const p = fence.pointAt(s);
    // Driven 30 cm in, its top where it was, so it stays in the ground where the drawn ground dips below the height under its middle.
    timbers.push(worldBox(w, h + 0.2, w, 0.5).translate(0, (h + 0.2) / 2 - 0.3, 0).applyMatrix4(turn.makeRotationY(yaw).setPosition(p.x, ground(p), p.z)));
    if (!from) return;
    for (const hh of fence.heights) insulators.push(new THREE.BoxGeometry(0.03, 0.045, 0.028).translate(from * (w / 2 + 0.012), hh, 0).applyMatrix4(turn));
  };
  for (const [a, b] of fence.spans()) {
    const n = Math.max(1, Math.round((b - a) / SPACING));
    for (let i = 0; i <= n; i++) {
      const s = a + ((b - a) * i) / n;
      const atStout = Math.abs(s - (fence.gap.at - fence.gap.half)) < 0.01 || Math.abs(s - (fence.gap.at + fence.gap.half)) < 0.01 || s > fence.length - 0.01;
      if (!atStout) post(s);
    }
  }
  stake(fence.gap.at - fence.gap.half, 1.35, 0.13, -1);
  stake(fence.gap.at + fence.gap.half, 1.35, 0.13, 1);
  const stakes = new THREE.Mesh(mergeGeometries(posts), mats.post);
  stakes.castShadow = true;
  group.add(stakes);

  // The tape: a narrow ribbon per strand along each run, following the ground with a little sag between posts.
  // White polytape, its weave and conductors laid along it half a metre a tile.
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const [a, b] of fence.spans()) {
    const n = Math.max(1, Math.round((b - a) / SPACING));
    for (const h of fence.heights) {
      const base = pos.length / 3;
      const steps = n * 4;
      for (let i = 0; i <= steps; i++) {
        const s = a + ((b - a) * i) / steps;
        const p = fence.pointAt(s);
        const phase = (i % 4) / 4;
        const y = ground(p) + h - SAG * 4 * phase * (1 - phase);
        pos.push(p.x, y - 0.012, p.z, p.x, y + 0.012, p.z);
        uv.push(s / 0.5, 0, s / 0.5, 1);
      }
      for (let i = 0; i < steps; i++) index.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const tape = new THREE.Mesh(geo, mats.tape);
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

  // The energiser: a dark green battery box on a timber post at the south end, its hinged lid scuffed and dusty, the warning label on its front, the
  // red light beside it, a red terminal with the lead up to the tape and a green one with the earth lead down to its galvanised stake.
  const [ex, ez] = fence.to;
  const eg = ground({ x: ex, z: ez });
  stake(fence.length, 1.25, 0.1, -1);
  const shell = workshopMaterial('plastic', { colour: '#3d4a3a', dust: 0.6 });
  const y = eg + 1.15; // clear above the top strand, which runs on into the post; the light stays on its face where the tick finds it
  const z = ez - 0.1;
  const boxParts = [
    tiledUVs(new THREE.BoxGeometry(0.34, 0.24, 0.16), 0.34 / WORKSHOP_TILE, 0.24 / WORKSHOP_TILE).translate(0, -0.01, 0), // the case
    tiledUVs(new THREE.BoxGeometry(0.355, 0.035, 0.175), 0.355 / WORKSHOP_TILE, 0.175 / WORKSHOP_TILE).translate(0, 0.122, -0.002), // the lid, lipped over it
    tiledUVs(new THREE.CylinderGeometry(0.009, 0.009, 0.3, 8).rotateZ(Math.PI / 2), 0.25, 1).translate(0, 0.12, 0.088), // its hinge along the back
    tiledUVs(new THREE.BoxGeometry(0.05, 0.03, 0.02), 0.2, 0.12).translate(0, 0.105, -0.091), // the catch under its front edge
    tiledUVs(new THREE.BoxGeometry(0.1, 0.04, 0.012), 0.4, 0.16).translate(0, 0.03, 0.084), // the bracket that hooks it on the post
  ];
  const box = new THREE.Mesh(mergeGeometries(boxParts, false), shell);
  box.position.set(ex, y, z);
  box.castShadow = true;
  group.add(box);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), signMat);
  label.position.set(ex - 0.06, y + 0.01, z - 0.081);
  label.rotation.y = Math.PI; // on the front, facing out over the field
  label.name = 'energiserLabel'; // a decal a millimetre off the case, as labels are
  group.add(label);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0x400000 }));
  led.position.set(ex + 0.1, eg + 1.1, ez - 0.19);
  led.name = 'fence led';
  group.add(led);
  const red = [ex + 0.04, y - 0.1, z - 0.088] as const; // under the light, clear of it
  const green = [ex + 0.13, y - 0.1, z - 0.088] as const;
  const knob = (at: readonly number[]) => new THREE.CylinderGeometry(0.011, 0.011, 0.022, 10).rotateX(Math.PI / 2).translate(at[0], at[1], at[2]);
  group.add(new THREE.Mesh(knob(red), workshopMaterial('plastic', { colour: '#a8261e', dust: 0.3 })));
  group.add(new THREE.Mesh(knob(green), workshopMaterial('plastic', { colour: '#2f6b34', dust: 0.3 })));
  const hTop = Math.max(...fence.heights);
  const lead = (pts: number[][]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz))), 16, 0.004, 5, false);
  const stakeAt = [ex + 0.3, eg, ez - 0.32];
  const sg = ground({ x: stakeAt[0], z: stakeAt[2] }); // the ground under the earth stake itself
  insulators.push(
    lead([[red[0], red[1], red[2] - 0.01], [ex + 0.07, y - 0.16, z - 0.1], [ex + 0.03, eg + hTop + 0.04, ez - 0.3], [ex + 0.004, eg + hTop, ez - 0.4]]), // down to the top strand, clipped on beside the post
    lead([[green[0], green[1], green[2] - 0.01], [ex + 0.2, eg + 0.5, z - 0.14], [stakeAt[0], sg + 0.2, stakeAt[2]]]), // down to the earth stake
    new THREE.BoxGeometry(0.014, 0.034, 0.03).translate(ex + 0.004, eg + hTop + 0.004, ez - 0.4).toNonIndexed(), // the lead's clip over the tape
  );
  // The earth stake: a galvanised rod driven in beside the post, its clamp near the top.
  const steel = mergeGeometries([
    new THREE.CylinderGeometry(0.008, 0.008, 0.6, 8).translate(stakeAt[0], sg, stakeAt[2]).toNonIndexed(),
    new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8).translate(stakeAt[0], sg + 0.2, stakeAt[2]).toNonIndexed(),
    ...spikes, // the tread-in posts' spikes, in the same steel
  ], false);
  group.add(new THREE.Mesh(steel, mats.steel));
  const posts2 = new THREE.Mesh(mergeGeometries(timbers, false), mats.timber);
  posts2.castShadow = true;
  group.add(posts2, new THREE.Mesh(mergeGeometries(insulators.map((g) => (g.index ? g.toNonIndexed() : g)), false), mats.insulator));

  scene.add(group);
}
