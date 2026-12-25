// The small furniture of a road's edge (#687), a kit for any road like roadSigns.ts: a council grit bin and a heap of grit, a postbox on its post, a bin stand
// with wheelie bins, and a bus stop flag with its timetable case. Each `build...` makes one thing standing at the origin facing +z, ready to be placed and turned.

import * as THREE from 'three';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { timberTexture } from './kits/timber.ts';
import { paletteMaterial } from './kits/palette.ts';
import { paintedSteelTexture } from './kits/metal.ts';
import { tussockModel, plantMaterial } from './kits/nature.ts';
import { earthMaterial } from './kits/ground.ts';
import { Parts } from './parts.ts';
import { addBolts } from './entranceKit.ts';
import { addRustStreaks, streakMaterial } from './relicKit.ts';
import { streamFor } from './propStreams.ts';
import { postboxTexture, POSTBOX_LAMP } from './villageTextures.ts';
import type { Random } from '../core/saveData.ts';

const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f92, roughness: 0.55, metalness: 0.5 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.9 });

function text(ctx: CanvasRenderingContext2D, lines: readonly string[], x: number, y: number, size: number, colour: string, gap = 1.15): void {
  ctx.fillStyle = colour;
  ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * gap));
}

/** Weathered coloured plastic, `size` square: the base colour with fine speckle, a few scuffs and a dirty foot. */
export function plasticTexture(base = '#e2b820', dirt = true): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)';
      ctx.fillRect((i * 37) % w, (i * 53) % h, 1 + (i % 3), 1);
    }
    if (dirt) {
      const g = ctx.createLinearGradient(0, h * 0.7, 0, h);
      g.addColorStop(0, 'rgba(60,50,30,0)');
      g.addColorStop(1, 'rgba(60,50,30,0.5)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.7, w, h * 0.3);
    }
  });
}

/**
 * A council grit bin: a yellow lidded plastic bin 0.95 m wide, 0.65 m tall and 0.6 m deep, with a moulded foot, a rim, two ribs down each end, a hinged lid with
 * a grip, a "GRIT" plate on its front (+z) and a hasp. It stands on the ground at the origin.
 */
export function buildGritBin(): THREE.Group {
  const g = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({ map: plasticTexture('#dfb421'), roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ map: plasticTexture('#c49a16'), roughness: 0.75 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  add(worldBox(1.0, 0.08, 0.64, 0.4), dark, 0, 0.04, 0); // the moulded foot
  add(worldBox(0.95, 0.5, 0.6, 0.4), plastic, 0, 0.32, 0); // the body
  add(worldBox(0.99, 0.05, 0.64, 0.4), dark, 0, 0.585, 0); // the rim under the lid
  const lid = add(worldBox(0.99, 0.07, 0.66, 0.4), plastic, 0, 0.64, 0.01); // the hinged lid, a touch proud at the front
  lid.rotation.x = -0.02;
  add(worldBox(0.3, 0.03, 0.1, 0.2), dark, 0, 0.69, 0.25); // its grip
  for (const sx of [-1, 1]) for (const z of [-0.15, 0.15]) add(worldBox(0.025, 0.42, 0.06, 0.2), dark, sx * 0.485, 0.32, z); // ribs down each end
  const plate = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#17491f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f2efe2';
    ctx.fillRect(4, 4, w - 8, h - 8);
    text(ctx, ['GRIT'], w / 2, h / 2, 34, '#17491f');
  });
  add(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.6 }), 0, 0.34, 0.3025);
  add(new THREE.BoxGeometry(0.06, 0.1, 0.02), steel, 0, 0.6, 0.325); // the hasp
  return g;
}

/** A heap of road grit the council tipped by a junction: three overlapping lumps of grey and brown stone chips, 1.6 m across and 0.6 m high, and a spill of chips. */
export function buildGritHeap(): THREE.Group {
  const g = new THREE.Group();
  const grit = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#8b867a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = ['#a9a499', '#6f6a60', '#b0a58b', '#5b574f'][i % 4];
      ctx.fillRect((i * 29) % w, (i * 47) % h, 2, 2);
    }
  });
  const mat = new THREE.MeshStandardMaterial({ map: grit, roughness: 1 });
  for (const [x, z, r, y] of [[0, 0, 0.7, 0.28], [0.5, 0.2, 0.5, 0.18], [-0.45, 0.25, 0.45, 0.16]]) {
    const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
    lump.scale.set(1.15, 0.6, 1);
    lump.position.set(x, y, z);
    lump.rotation.y = x * 3;
    g.add(lump);
  }
  const spill = new THREE.Mesh(new THREE.CircleGeometry(1.0, 14), mat);
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0.1, 0.01, 0.45);
  spill.scale.set(1.2, 1, 0.75);
  g.add(spill);
  return g;
}

/**
 * A postbox on a post at a farm's drive end (#1473): a lamp box, squarish cast iron 0.3 m wide, 0.42 m tall and 0.25 m deep under a slightly curved
 * hood, bolted by a steel bracket to the face of a square timber post 1.9 m tall, with long grass round the post's foot. Its face is the Village
 * textures kit's lamp box (`postboxTexture(random, 'lamp')`): "POST OFFICE" and a crown over the slot, which has its own small cast hood, and the door
 * below, its seam round the collection plate. It takes from `random` only the post's grain, as it always has, and everything else from its own
 * stream, so what the lane deals after it is unchanged. The slot faces +z.
 */
export function buildPostbox(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [112, 96, 74]), roughness: 0.95 });
  const own = streamFor('postbox lamp box');
  const post = new THREE.Mesh(worldBox(0.14, 1.9, 0.14, 1), wood);
  post.position.y = 0.75;
  g.add(post);
  const foot = new THREE.Mesh(worldBox(0.34, 0.08, 0.34, 1), paletteMaterial('concrete'));
  foot.position.y = -0.2;
  g.add(foot);

  // The bracket: a galvanised plate on the post's face that the box is bolted to, and two straps round the post, bolted through its sides.
  const galv = paletteMaterial('galvanised', { wear: 0.1 });
  const bracket = new Parts();
  bracket.box(galv, 0.34, 0.4, 0.012, 0, 1.29, 0.075, 0, 1); // a little wider than the box, so its bolts show either side
  addBolts(bracket, galv, [-0.16, 0.16].flatMap((x) => [[x, 1.13, 0.0805], [x, 1.45, 0.0805]]), [0, 0, 1], 0.016, { washer: false });
  for (const y of [1.17, 1.41]) {
    for (const side of [-1, 1]) bracket.box(galv, 0.008, 0.04, 0.149, side * 0.074, y, 0.0005, 0, 1);
    bracket.box(galv, 0.148, 0.04, 0.008, 0, y, -0.074, 0, 1);
    addBolts(bracket, galv, [[0.0775, y, 0.02]], [1, 0, 0], 0.012, { washer: false });
    addBolts(bracket, galv, [[-0.0775, y, 0.02]], [-1, 0, 0], 0.012, { washer: false });
  }
  g.add(bracket.build());

  // The box: its body, a cast lip round its foot, the hood arched a little from back to front and over the sides, and the slot's small hood.
  const red = new THREE.MeshStandardMaterial({ map: paintedSteelTexture(own, '#b3151b', 0.2, { chalk: 0, grime: 0.25 }), roughness: 0.5, metalness: 0.2 });
  red.name = 'lampRed';
  const body = new Parts();
  body.box(red, 0.3, 0.42, 0.25, 0, 1.29, 0.206, 0, 1);
  body.box(red, 0.312, 0.024, 0.252, 0, 1.086, 0.211, 0, 1);
  const arch: number[][] = [[-0.068, 1.497]];
  for (let i = 0; i <= 10; i++) arch.push([-(0.068 + (i / 10) * 0.284), 1.509 + 0.026 * Math.sin((i / 10) * Math.PI)]);
  arch.push([-0.352, 1.497]);
  body.extrude(red, arch.reverse(), 0.33, 0, 0, 0, Math.PI / 2);
  const face = { w: 0.28, h: 0.39, top: 1.49, z: 0.334 };
  const slotTop = face.top - POSTBOX_LAMP.slot.y0 * face.h;
  const lip = face.z + 0.003; // the slot's hood: a cast wedge 25 cm wide, standing 22 mm off the face over the slot and sloping down to its front edge
  body.extrude(red, [[-lip, slotTop], [-(lip + 0.022), slotTop], [-(lip + 0.022), slotTop + 0.007], [-lip, slotTop + 0.024]], 0.25, 0, 0, 0, Math.PI / 2);
  addRustStreaks(body, streakMaterial(own), [-0.125, 0.125].map((x, i) => ({ x, y: face.top - 0.002, z: face.z + 0.005, normal: '+z' as const, len: 0.08 + i * 0.03, w: 0.03 })));
  const lamp = body.build();
  lamp.name = 'lampBody';
  g.add(lamp);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(face.w, face.h, 0.01), new THREE.MeshStandardMaterial({ map: postboxTexture(own, 'lamp'), roughness: 0.5, metalness: 0.15 }));
  plate.name = 'lampFace';
  plate.position.set(0, face.top - face.h / 2, face.z);
  g.add(plate);

  // The post was dug in through the tarmac's edge, and the verge has crept back over the broken edge round it: a ragged patch of earth 2.5 cm
  // proud of the road from the post's front back to the verge behind it, grown over with long grass, so the post stands in the verge, not the road.
  const rim: THREE.Vector2[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2; // the shape's y is the post's -z once laid flat: from 0.1 m in front of the post to 0.7 m behind it
    rim.push(new THREE.Vector2(Math.sin(a) * (0.22 + own() * 0.05), 0.3 - Math.cos(a) * (0.38 + own() * 0.04)));
  }
  const turfShape = new THREE.ExtrudeGeometry(new THREE.Shape(rim), { depth: 0.16, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.025, 0); // its top 2.5 cm over the road, which lies 7 cm over the ground the post is sunk 4 cm into
  const turf = new THREE.Mesh(turfShape, earthMaterial('bank'));
  turf.name = 'turf';
  g.add(turf);

  // Long grass round the post's foot, where the mower doesn't reach: at its sides and back, on the turf, none on the lane's side. Each tussock is
  // drawn in to a third of its spread and a shade darker, so it stands up round the post like the verge's own and doesn't splay over the road.
  const tufts = [[-0.14, -0.02], [0.13, -0.05], [-0.06, -0.15], [0.07, -0.2], [-0.12, -0.32], [0.1, -0.38], [-0.03, -0.5], [0.13, -0.56], [-0.15, -0.58]].map(([x, z]) => tussockModel(own, { height: 0.35 + own() * 0.2, blades: 18, width: 0.028, straw: 10 }).scale(0.55, 1, 0.55).translate(x, 0.12, z));
  const grassGeo = mergeGeometries(tufts.map((t) => (t.index ? t.toNonIndexed() : t)), false);
  const tint = grassGeo.getAttribute('color');
  if (tint) for (let i = 0; i < tint.array.length; i++) tint.array[i] *= 0.72;
  const grass = new THREE.Mesh(grassGeo, plantMaterial());
  grass.name = 'grass';
  g.add(grass);
  return g;
}

/**
 * A bin stand at a farm's drive end: a low timber deck 1.6 by 0.8 m on two bearers with a back board, and on it a green wheelie bin, a black one and a blue
 * recycling box, each with a lid, a handle and wheels. Facing +z.
 */
export function buildBinStand(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 100, 78]), roughness: 0.95 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  for (const x of [-0.65, 0.65]) add(worldBox(0.1, 0.12, 0.84, 1), wood, x, 0.06, 0);
  for (let i = 0; i < 5; i++) add(worldBox(1.6, 0.03, 0.15, 1), wood, 0, 0.135, -0.32 + i * 0.16);
  add(worldBox(1.7, 0.7, 0.04, 1), wood, 0, 0.5, -0.46); // the back board
  add(worldBox(1.74, 0.05, 0.08, 1), wood, 0, 0.88, -0.46); // its capping
  const wheelie = (x: number, body: string, lid: string): void => {
    const bin = new THREE.Group();
    bin.position.set(x, 0.15, 0.02);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.78, 0.55), new THREE.MeshStandardMaterial({ map: plasticTexture(body, false), roughness: 0.75 }));
    b.position.y = 0.42;
    bin.add(b);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.6), new THREE.MeshStandardMaterial({ map: plasticTexture(lid, false), roughness: 0.75 }));
    l.position.set(0, 0.84, 0.01);
    bin.add(l);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.04), rubber);
    bar.position.set(0, 0.75, -0.3);
    bin.add(bar);
    for (const sx of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), rubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * 0.26, 0.1, -0.2);
      bin.add(wheel);
    }
    g.add(bin);
  };
  wheelie(-0.5, '#2e6b34', '#1d1e20');
  wheelie(0.1, '#26282b', '#26282b');
  const box = add(new THREE.BoxGeometry(0.44, 0.34, 0.36), new THREE.MeshStandardMaterial({ map: plasticTexture('#2058a8', false), roughness: 0.75 }), 0.62, 0.32, 0.08);
  void box;
  return g;
}

/**
 * A bus stop flag with its timetable case: a grey steel pole 3 m tall with a blue flag plate (a white bus and "BUS STOP") at the top, held by two clamps, and
 * a small case with a glass front below it holding a timetable. The flag faces +z.
 */
export function buildBusStopFlag(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 3.1, 8), steel);
  pole.position.y = 1.4;
  g.add(pole);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), steel);
  cap.position.y = 2.96;
  g.add(cap);
  const foot = new THREE.Mesh(worldBox(0.4, 0.12, 0.4, 1), new THREE.MeshStandardMaterial({ color: 0x9b9a94, roughness: 1 }));
  foot.position.y = -0.12;
  g.add(foot);
  const flagTex = canvasTexture(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e9e9e2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#12449b';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f6f6f0'; // a bus, side on
    ctx.fillRect(34, 50, 124, 62);
    ctx.fillStyle = '#12449b';
    for (let i = 0; i < 4; i++) ctx.fillRect(42 + i * 28, 58, 20, 24);
    ctx.fillStyle = '#f6f6f0';
    for (const x of [58, 134]) {
      ctx.beginPath();
      ctx.arc(x, 116, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, ['BUS', 'STOP'], w / 2, 188, 38, '#f6f6f0', 1.0);
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.5, metalness: 0.1 }));
  flag.position.set(0.0, 2.55, 0.06);
  g.add(flag);
  const flagBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.02), steel);
  flagBack.position.set(0, 2.55, 0.045);
  g.add(flagBack);
  for (const y of [2.35, 2.75]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.1), steel);
    clamp.position.set(0, y, 0.02);
    g.add(clamp);
  }
  const caseTex = canvasTexture(96, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d9dcdc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7f5ea';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#12449b';
    ctx.fillRect(8, 8, w - 16, 20);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = '#444';
      ctx.fillRect(14, 38 + i * 9, w - 28 - (i % 3) * 14, 3);
    }
  });
  const timetable = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.05), new THREE.MeshStandardMaterial({ color: 0x8a8f92, roughness: 0.5, metalness: 0.4 }));
  timetable.position.set(0, 1.55, 0.07);
  g.add(timetable);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.4), new THREE.MeshStandardMaterial({ map: caseTex, roughness: 0.4 }));
  sheet.position.set(0, 1.55, 0.0955);
  g.add(sheet);
  return g;
}
