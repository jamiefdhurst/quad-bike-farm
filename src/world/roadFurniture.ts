// The small furniture of a road's edge (#687), a kit for any road like roadSigns.ts: a council grit bin and a heap of grit, a postbox on its post, a bin stand
// with the Street furniture kit's wheelie bins, and a bus stop flag with its timetable case. Each `build...` makes one thing standing at the origin facing +z, ready to be placed and turned.

import * as THREE from 'three';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { timberTexture, plank } from './kits/timber.ts';
import { binPart, binBrick, recyclingBox, wheelieBin, wheelieBinMaterial } from './kits/streetFurniture.ts';
import { paletteMaterial } from './kits/palette.ts';
import { paintedSteelTexture } from './kits/metal.ts';
import { tussockModel, plantMaterial, ATLAS } from './kits/nature.ts';
import { Parts } from './parts.ts';
import { addBolts } from './entranceKit.ts';
import { addRustStreaks, streakMaterial } from './relicKit.ts';
import { streamFor } from './propStreams.ts';
import { postboxTexture, POSTBOX_LAMP } from './villageTextures.ts';
import type { Random } from '../core/saveData.ts';

const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f92, roughness: 0.55, metalness: 0.5 });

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
 * hood, bolted by a steel bracket to the face of a square timber post 1.9 m tall, with long grass at the back of its post. Its face is the Village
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
  const red = new THREE.MeshStandardMaterial({ map: paintedSteelTexture(own, '#b3151b', 0.2, { chalk: 0, grime: 0.25 }), roughness: 0.62, metalness: 0.1 });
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

  // Long grass round the post's foot, where the mower doesn't reach: at its sides and back, none on the lane's side. Each tussock is
  // drawn in to about half its spread and a shade darker, so it stands up round the post like the verge's own and doesn't splay over the road.
  const tufts = [[-0.14, -0.02], [0.13, -0.05], [-0.06, -0.15], [0.07, -0.2], [-0.12, -0.32], [0.1, -0.38]].map(([x, z]) => tussockModel(own, { height: 0.35 + own() * 0.2, blades: 18, width: 0.028, straw: 10 }).scale(0.55, 1, 0.55).translate(x, 0, z));
  const grassGeo = mergeGeometries(tufts.map((t) => (t.index ? t.toNonIndexed() : t)), false);
  const tint = grassGeo.getAttribute('color');
  if (tint) for (let i = 0; i < tint.array.length; i++) tint.array[i] *= 0.72;
  const grass = new THREE.Mesh(grassGeo, plantMaterial());
  grass.name = 'grass';
  g.add(grass);
  return g;
}

/**
 * A farm's bin stand at its drive end (#1474), where the bin lorry picks up: a low deck of weathered boards nailed across three railway sleepers bedded
 * in the ground, a slatted back on two posts with moss along its foot, and on the deck the Street furniture kit's green wheelie bin with a brick on its
 * lid, a black one with a blue lid and a blue recycling box with a net, and long verge grass round its back and its south end, where the lane's tarmac
 * isn't. Its timber, its bins and its grass are a draw call each. It takes from `random` only the deck's grain, as it always has, and everything else
 * from its own stream, so what the lane deals after it is unchanged. Facing +z.
 */
export function buildBinStand(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 100, 78]), roughness: 0.95, vertexColors: true });
  const own = streamFor('bin stand');

  // The timber, weathered grey and each board a shade of its own, green with moss towards the back and low down, where it stays damp.
  const timber: THREE.BufferGeometry[] = [];
  const moss = [0.18, 0.36, 0.05];
  const across = (geo: THREE.BufferGeometry): THREE.BufferGeometry => { // a board's grain along its length, not across it
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    return geo;
  };
  const lay = (geo: THREE.BufferGeometry, x: number, y: number, z: number, shade: readonly number[], ends?: readonly number[]): void => {
    geo.translate(x, y, z);
    timber.push(binPart(geo, (px, py, pz, n) => {
      if (ends && Math.abs(n.z) > 0.5) return [ends[0], ends[1], ends[2]]; // a sleeper's sawn end, dark
      const patchy = 0.75 + 0.25 * Math.sin(px * 19 + pz * 7);
      const m = Math.min(1, Math.max(0, (-pz - 0.25) / 0.08)) * Math.min(1, Math.max(0, (0.5 - py) / 0.12)) * patchy;
      const at = (k: number): number => shade[k] + (moss[k] - shade[k]) * m;
      return [at(0), at(1), at(2)];
    }, [0, 1, 0, 1]));
  };
  for (const x of [-0.66, 0, 0.66]) lay(plank(0.22, 0.2, 0.86), x, 0, 0, [0.5, 0.46, 0.42], [0.22, 0.18, 0.15]); // the sleepers, dark with creosote, bedded in the ground
  for (let i = 0; i < 5; i++) {
    const z = -0.32 + i * 0.16;
    const t = 0.82 + own() * 0.16;
    lay(across(plank(1.74, 0.025, 0.15)), 0, 0.1105, z, [t * 0.96, t * 0.95, t * 0.97]); // a deck board, 1 cm from the next
    for (const x of [-0.66, 0, 0.66]) for (const dz of [-0.045, 0.045]) lay(plank(0.012, 0.006, 0.012), x + (own() - 0.5) * 0.03, 0.1235, z + dz, [0.16, 0.14, 0.13]); // its nails' heads
  }
  for (const x of [-0.84, 0.84]) lay(plank(0.06, 1.233, 0.06), x, 0.3665, -0.466, [0.78, 0.76, 0.74]); // the back's posts, set in the ground
  for (const y of [0.335, 0.535, 0.735]) lay(across(plank(1.76, 0.15, 0.025)), 0, y, -0.4275, [0.86, 0.85, 0.86]); // its boards, a gap between each
  lay(across(plank(1.82, 0.025, 0.08)), 0, 0.9925, -0.46, [0.8, 0.79, 0.8]); // and its capping
  const deck = new THREE.Mesh(mergeGeometries(timber, false), wood);
  deck.name = 'timber';
  g.add(deck);

  // The bins and the box on the deck, in the kit's one material: a green bin with a brick on its lid, a black one with a blue lid, the box with its net.
  const top = 0.121; // the deck's top, less 2 mm so they stand in it
  const bins = new THREE.Mesh(mergeGeometries([
    wheelieBin({ body: '#3d7f45', lid: '#25552c' }).translate(-0.57, top, -0.04),
    wheelieBin({ body: '#3a3d40', lid: '#2f62b8' }).translate(0.03, top, -0.04),
    binBrick().rotateY(0.3).translate(-0.59, top + 1.018, -0.1),
    recyclingBox({ box: '#2a64c0', net: '#2c4a2a' }, own).rotateY(-0.06).translate(0.61, top, 0.03),
  ], false), wheelieBinMaterial());
  bins.name = 'bins';
  g.add(bins);

  // Long verge grass round its back and its south end (-x), where the mower doesn't reach; none in front or at the north end, which stand on the
  // lane's and the drive's tarmac.
  const spots = [[-1.0, -0.15], [-1.02, -0.4], [-0.95, -0.64], [-0.68, -0.62], [-0.4, -0.66], [-0.15, -0.7], [0.05, -0.76], [-0.8, -0.86], [-0.45, -0.9], [0.22, -0.86], [-0.25, -1.0], [-0.62, -1.06], [-1.08, -0.82]];
  const tufts = spots.map(([x, z]) => tussockModel(own, { height: 0.42 + own() * 0.25, blades: 20, width: 0.03, straw: 12 }).scale(0.65, 1, 0.65).translate(x, -0.03, z));
  const grassGeo = mergeGeometries(tufts.map((t) => (t.index ? t.toNonIndexed() : t)), false);
  const tint = grassGeo.getAttribute('color');
  if (tint) for (let i = 0; i < tint.array.length; i++) tint.array[i] *= 0.78;

  // Moss in long, low, lumpy strips about a centimetre thick, dull olive, thickest where wood meets wood and fading out at their ends (the back
  // faces north, so a stain in the timber read as grey wood, and separate cushions read as peas): along the top of the back's bottom board, over
  // the deck's back lip, on the sleepers' back ends and up the back and sides of each post's foot. In the grass's material, on its atlas's white
  // patch, so the stand stays at three draw calls.
  const mossDark = new THREE.Color('#556b2a');
  const mossLight = new THREE.Color('#64782f');
  const strip = (axis: 'x' | 'y', from: number, to: number, c1: number, c2: number, r1: number, r2: number, along = 16, shade = 1): THREE.BufferGeometry => {
    const geo = new THREE.SphereGeometry(1, 6, along); // its poles along y, the strip's length
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    const pos = geo.getAttribute('position');
    const p1 = own() * Math.PI * 2;
    const p2 = own() * Math.PI * 2;
    const mid = (from + to) / 2;
    const half = (to - from) / 2;
    for (let i = 0; i < pos.count; i++) {
      const t = axis === 'x' ? -pos.getX(i) : pos.getY(i);
      const [ra, rb] = axis === 'x' ? [pos.getY(i), pos.getZ(i)] : [pos.getX(i), pos.getZ(i)];
      const w = mid + t * half;
      const lump = 0.65 + 0.22 * Math.sin(w * 23 + p1) + 0.16 * Math.sin(w * 61 + p2);
      const thick = axis === 'x' ? 1 + 0.7 * Math.max(0, 1 - (0.84 - Math.abs(w)) / 0.14) : 1.15 - 0.4 * (t + 1) / 2; // at the posts; at the foot
      const r = Math.hypot(ra, rb);
      const k = r > 1e-6 ? (Math.sqrt(Math.max(0, 1 - t ** 6)) * lump * thick) / r : 0; // flat along its length, then a quick taper
      if (axis === 'x') pos.setXYZ(i, w, c1 + ra * k * r1, c2 + rb * k * r2);
      else pos.setXYZ(i, c1 + ra * k * r1, w, c2 + rb * k * r2);
    }
    geo.computeVertexNormals();
    const flat = geo.toNonIndexed();
    const c = mossDark.clone().lerp(mossLight, own()).multiplyScalar(shade); // on an upright face it meets the light square on, so darker
    const at = flat.getAttribute('position');
    const normal = flat.getAttribute('normal');
    const colours = new Float32Array(at.count * 3);
    const uvs = new Float32Array(at.count * 2);
    for (let i = 0; i < at.count; i++) {
      const tip = 1 + 0.14 * Math.max(0, Math.sin(at.getX(i) * 90 + at.getY(i) * 70 + p1)); // a few lighter tips
      const lit = (0.76 + 0.18 * Math.max(0, normal.getY(i))) * tip; // darker round its sides, where it meets the wood, than on its crown
      colours.set([c.r * lit, c.g * lit, c.b * lit], i * 3);
      uvs.set([(ATLAS.white[0] + ATLAS.white[1]) / 2, 0.5], i * 2);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    flat.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    for (const [name, attr] of Object.entries(grassGeo.attributes)) { // anything else the grass carries, as nothing
      if (!flat.getAttribute(name)) flat.setAttribute(name, new THREE.BufferAttribute(new Float32Array(at.count * attr.itemSize), attr.itemSize));
    }
    return flat;
  };
  const mossy: THREE.BufferGeometry[] = [];
  const run = (y: number, z: number, h: number, d: number, reach: number): void => { // most of a board's length, with two or three uneven gaps
    for (let x = -reach; x < reach - 0.08;) {
      const end = Math.min(reach, x + 0.35 + own() * 0.4);
      mossy.push(strip('x', x, end, y, z, h, d));
      x = end + 0.04 + own() * 0.12;
    }
  };
  run(0.41, -0.4275, 0.011, 0.02, 0.81); // along the top of the back's bottom board, stopping at the posts' inner faces
  run(0.122, -0.402, 0.01, 0.026, 0.84); // over the deck's back lip, down into the gap before the back
  for (const x of [-0.66, 0, 0.66]) mossy.push(strip('x', x - 0.12, x + 0.12, 0.1, -0.415, 0.009, 0.018, 10)); // on each sleeper's back end
  for (const px of [-0.84, 0.84]) { // up each post's foot from below the ground, in two or three thin patches a face with ragged tops, hugging it
    for (const dx of [-0.014, 0.012]) mossy.push(strip('y', -0.05, 0.05 + own() * 0.05, px + dx, -0.496, 0.012 + own() * 0.006, 0.005, 8, 0.8));
    for (const side of [-1, 1]) {
      for (const dz of [-0.016, 0.004, 0.02].slice(0, 2 + Math.floor(own() * 2))) {
        mossy.push(strip('y', -0.05, 0.04 + own() * 0.06, px + side * 0.03, -0.466 + dz, 0.005, 0.009 + own() * 0.005, 8, 0.8));
      }
    }
  }
  const grass = new THREE.Mesh(mergeGeometries([grassGeo, ...mossy], false), plantMaterial());
  grass.name = 'grass';
  g.add(grass);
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
