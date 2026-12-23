// What stands in the riverside meadow (world/river.ts): the white posts that mark the crossing, the water gates where the river crosses a
// boundary, the gateway from Hay Meadow, reeds along both banks, willows leaning over the water and the farm's oaks in the corners. All procedural but the oaks.
// On the new farm (#999) also the crossing's gravel up its landings, its ruts and loose stones, rushes and sedge at the wet edges, the meadow's tussocks,
// thistles, docks and cowpats, and the brook's reeds and stock fence to the lane's verge, placed by riverPlaces.js and drawn from the nature kit (kits/nature.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tiledInstances, MODEL_TILE } from './tiledInstances.ts';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { matrixAt } from './hillProps.ts';
import { createRiver } from './river.ts';
import { addPieces, gateLeafPieces, gatePostPieces } from './kits/gates.ts';
import { paletteMaterial } from './kits/palette.ts';
import { plank } from './kits/timber.ts';
import { addBolts } from './entranceKit.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { riversidePlaces } from './riverPlaces.ts';
import { plantMaterial, reedModel, rushModel, sedgeModel, tussockModel, thistleModel, dockModel, cowpatModel, stoneModel } from './kits/nature.ts';
import { wireFenceMaterials, wireFenceRun } from './kits/fencing.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { Parts } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { context2d } from '../core/pageElement.ts';
import type { Random } from '../core/saveData.ts';
import type { BuildContext } from './buildContext.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { RiversidePlaces, RiversidePlant } from './riverPlaces.ts';

/** A clump of reeds as the reed's geometry takes it. */
interface ReedShape { height: number; blades: number; seeds: number; dead: number }

const paint = <G extends THREE.BufferGeometry>(geo: G, hex: THREE.ColorRepresentation): G => {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
const part = (geo: THREE.BufferGeometry, x: number, y: number, z: number, hex: THREE.ColorRepresentation): THREE.BufferGeometry => paint(geo.translate(x, y, z), hex);

/** One marker post `h` m tall from its foot: white-painted timber, a red band near the top and a small cap. */
function postGeometry(h: number): THREE.BufferGeometry {
  return mergeGeometries([
    part(new THREE.BoxGeometry(0.13, h, 0.13), 0, h / 2, 0, '#e8e5da'),
    part(new THREE.BoxGeometry(0.145, 0.2, 0.145), 0, h - 0.3, 0, '#a8321f'),
    part(new THREE.BoxGeometry(0.138, 0.1, 0.138), 0, h - 0.52, 0, '#f2f0e0'), // the reflective band, so the posts show in the headlamps
    part(new THREE.BoxGeometry(0.17, 0.04, 0.17), 0, h + 0.02, 0, '#cfc9b8'),
  ].map((g) => g.toNonIndexed()));
}

/** A weeping willow: a leaning trunk, a ragged pale crown and a skirt of long thin curtains hanging from it almost to the ground. */
export function willowGeometry(random: Random, { trunk = true }: { trunk?: boolean } = {}): THREE.BufferGeometry {
  const parts = [];
  if (trunk) parts.push(part(new THREE.CylinderGeometry(0.16, 0.36, 3, 7).rotateZ(0.08), 0, 1.5, 0, '#5b4b3a'));
  for (const [x, y, z, r] of [[0, 3.6, 0, 1.2], [0.9, 3.3, 0.3, 0.9], [-0.8, 3.2, -0.4, 1], [0.1, 3.4, -1, 0.8]]) {
    const lump = new THREE.IcosahedronGeometry(r, 1);
    lump.scale(1.2, 0.65, 1.2);
    parts.push(part(lump, x, y, z, '#86a14e'));
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + random() * 0.1;
    const r = 1.1 + random() * 1.1;
    const len = 2 + random() * 1.4;
    const g = new THREE.BoxGeometry(0.14, len, 0.03);
    g.rotateX(0.08 + random() * 0.12);
    g.rotateY(-a);
    g.translate(Math.cos(a) * r, 3.35 - len / 2, Math.sin(a) * r);
    parts.push(paint(g, ['#9db65c', '#8aa84d', '#a9bf66'][Math.floor(random() * 3)]));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** A pollarded willow: a short thick trunk with a knobbled head and a brush of straight shoots, the way the banks' willows are cut every few years. */
export function pollardGeometry(random: Random): THREE.BufferGeometry {
  const parts = [part(new THREE.CylinderGeometry(0.3, 0.42, 1.9, 8).rotateZ(0.05), 0, 0.95, 0, '#5b4b3a'), part(new THREE.IcosahedronGeometry(0.5, 1).scale(1.1, 0.8, 1.1), 0, 1.95, 0, '#4b3f31')];
  for (let i = 0; i < 26; i++) {
    const a = random() * Math.PI * 2;
    const len = 1.1 + random() * 0.9;
    const g = new THREE.CylinderGeometry(0.015, 0.04, len, 4);
    g.rotateZ(0.15 + random() * 0.5);
    g.rotateY(-a);
    g.translate(Math.cos(a) * 0.3, 2 + len / 2 * 0.9, Math.sin(a) * 0.3);
    parts.push(paint(g, ['#8f9a52', '#7a8a45', '#a08a4a'][Math.floor(random() * 3)]));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/**
 * A reed or rush clump: a fan of thin blades `height` m tall that bow over, some with a brown seed head, a few dead bent stalks in straw colour
 * (`seeds`, 0..1, how many blades carry a head; `dead`, how many stalks are dead). Three heights are made, so a drift is not one clump over and over.
 */
export function reedGeometry(random: Random, { height = 1.6, blades = 14, seeds = 0.5, dead = 2 }: Partial<ReedShape> = {}): THREE.BufferGeometry {
  const parts = [];
  for (let i = 0; i < blades; i++) {
    const isDead = i < dead;
    const h = height * (isDead ? 0.6 + random() * 0.25 : 0.7 + random() * 0.4);
    const bow = (isDead ? 0.5 : 0.1) + random() * 0.25;
    const a = random() * Math.PI * 2;
    const r = random() * 0.18;
    const colour = isDead ? '#b5a06a' : ['#6f8a3c', '#5f7d34', '#7e9446', '#8c9a4e'][Math.floor(random() * 4)];
    const g = new THREE.BoxGeometry(0.035, h, 0.008);
    g.translate(0, h / 2, 0);
    g.rotateZ(bow);
    g.rotateY(-a);
    g.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    parts.push(paint(g, colour));
    if (!isDead && random() < seeds) {
      const head = new THREE.BoxGeometry(0.045, 0.2, 0.045);
      head.translate(0, h + 0.08, 0);
      head.rotateZ(bow * 1.1);
      head.rotateY(-a);
      head.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      parts.push(paint(head, '#5a3f26'));
    }
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** Pebbles and sand speckled over transparent: the pale gravel the shallows are laid with, showing through the water. */
function gravelTexture(random: Random): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = context2d(canvas, 'the shallows\' gravel');
  // Grey-brown and buff, smaller and closer than they were (#999: up the landings in the sun the old ones read as white blotches).
  for (let i = 0; i < 1300; i++) {
    const l = 105 + Math.floor(random() * 60);
    g.fillStyle = `rgba(${l + 16},${l + 8},${l - 8},${0.55 + random() * 0.4})`;
    g.beginPath();
    g.ellipse(random() * 128, random() * 128, 0.7 + random() * 1.7, 0.6 + random() * 1.2, random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A tyre rut's texture: dark wet mud with soft edges, the tread's chevrons pressed into it and a little water standing in the bottom. */
function rutTexture() {
  return canvasTexture(64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(48,36,24,0)');
    grad.addColorStop(0.22, 'rgba(48,36,24,0.85)');
    grad.addColorStop(0.5, 'rgba(34,26,18,0.95)');
    grad.addColorStop(0.78, 'rgba(48,36,24,0.85)');
    grad.addColorStop(1, 'rgba(48,36,24,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(20,15,10,0.55)';
    g.lineWidth = 3;
    for (let y = 0; y < h; y += 16) {
      g.beginPath();
      g.moveTo(w * 0.24, y);
      g.lineTo(w * 0.5, y + 7);
      g.lineTo(w * 0.76, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(120,130,135,0.25)'; // the sheen of water lying in the bottom
    g.fillRect(w * 0.44, 0, w * 0.12, h);
  });
}

/** The crossing's two ruts (riverPlaces.js `ruts`): strips laid on the ground and the bed from the top of the north landing to the top of the south one. */
function rutMesh(ruts: RiversidePlaces['ruts'], heights: Pick<TerrainHeight, 'heightAt'>): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const r of ruts) {
    const base = pos.length / 3;
    const n = Math.ceil((r.to - r.from) / 0.4);
    for (let i = 0; i <= n; i++) {
      const z = r.from + ((r.to - r.from) * i) / n;
      const wobble = Math.sin(z * 0.7) * 0.06; // a wheel's track is never quite straight
      for (const side of [-1, 1]) {
        const x = r.x + wobble + (side * r.width) / 2;
        pos.push(x, heights.heightAt(x, z) + 0.015, z);
        uv.push(side < 0 ? 0 : 1, z / 1.6);
      }
      if (i < n) {
        const a = base + i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: rutTexture(), roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
  mesh.name = 'ruts';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The new farm's wet edges, meadow and brook (#999), from `riverPlaces.js`: rushes and sedge, loose stones at the crossing, the meadow's tussocks,
 * thistles, docks and cowpats through the kit (`placeInNumbers`) with the draw distance, and the stock fence along the brook (kits/fencing.ts), a set piece of its own.
 */
function buildRiversideCover(
  { scene, heights, drawDistance, fixedBox }: Pick<BuildContext, 'scene' | 'heights' | 'drawDistance' | 'fixedBox'>, places: RiversidePlaces, material: THREE.Material,
): void {
  const random = streamFor('riversideModels');
  const tint = (h: number, s: number, l: number): THREE.Color => new THREE.Color().setHSL(h, s, l);
  const kinds: [string, THREE.BufferGeometry, RiversidePlant[], () => THREE.Color, number][] = [
    ['rushes', rushModel(random), places.rushes, () => tint(0.22, 0.1 + random() * 0.15, 0.75 + random() * 0.2), 0.02],
    ['sedge', sedgeModel(random), places.sedge, () => tint(0.17 + random() * 0.04, 0.15 + random() * 0.2, 0.78 + random() * 0.17), 0.02],
    ['meadowTussocks', tussockModel(random), places.tussocks, () => tint(0.18 + random() * 0.05, 0.1 + random() * 0.2, 0.72 + random() * 0.2), 0.02],
    ['thistles', thistleModel(random), places.thistles, () => tint(0.25, 0.05 + random() * 0.1, 0.8 + random() * 0.15), 0.01],
    ['docks', dockModel(random), places.docks, () => tint(0.22, 0.05 + random() * 0.1, 0.75 + random() * 0.2), 0.01],
    ['cowpats', cowpatModel(random), places.dung, () => tint(0.08, 0.1, 0.75 + random() * 0.25), 0.005],
  ];
  for (const [name, geo, spots, colour, sink] of kinds) {
    if (!spots.length) continue;
    const matrices = spots.map((p) => matrixAt(p.x, heights.heightAt(p.x, p.z) - sink, p.z, p.yaw, p.s, p.s * (0.85 + ((p.x * 7.3) % 0.3)), p.s));
    scene.add(drawDistance.add(placeInNumbers({ geometry: geo, material }, matrices, { colors: spots.map(colour), name, tileSize: MODEL_TILE }), 'roughDistance'));
  }
  // The crossing's loose stones: grey-brown cobbles half sunk in the bed and the landings.
  const stones = places.stones.map((p) => matrixAt(p.x, heights.heightAt(p.x, p.z) - p.s * 0.25, p.z, p.yaw, p.s, p.s, p.s));
  const stoneColours = places.stones.map(() => tint(0.08 + random() * 0.04, 0.08 + random() * 0.1, 0.16 + random() * 0.14)); // lit by the sun these read a good deal paler
  scene.add(drawDistance.add(placeInNumbers({ geometry: stoneModel(), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }) }, stones, { colors: stoneColours, name: 'crossingStones' }), 'roughDistance'));
  // The brook's stock fence, post and wire to the lane's verge.
  if (places.fence) {
    const parts = new Parts();
    const count = wireFenceRun({ parts, mats: wireFenceMaterials(random), points: places.fence.points, gaps: places.fence.gaps, groundY: (x, z) => heights.heightAt(x, z), fixedBox, random });
    const fence = parts.build({ castShadow: false });
    fence.name = 'brookFence';
    fence.userData.count = count;
    scene.add(fence);
  }
}

/** The gateway's two ends as `riverGateway` reads them: the gap's ends and how wide it is. */
interface Gateway { pa: { x: number, z: number }; pb: { x: number, z: number }; gap?: { half: number } | null }

/** A five-bar piece's u and v swapped on its two broad faces (a box's first eight corners), so the timber's grain runs along a rail, not across it. */
function grainAlong(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < Math.min(8, uv.count); i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return geo;
}

/**
 * The gateway from Hay Meadow (#998): a square hanging post with the leaf's two pins in its face and a shutting post with the latch's keeper, and the
 * kit's five-bar leaf hung open on the pins, lying back along the way through's line, so it stands clear of it; all in the palette's timber and cast
 * iron, the leaf's grain along its rails. The leaf has a collider along it, so you can't ride through it, and its group carries where it is hung
 * (`userData.hinge`: x, y, z and the yaw it is turned by, its length along +z from there).
 */
function riverGateway(
  gateway: Gateway, heights: Pick<TerrainHeight, 'heightAt'>, fixedBox: BuildContext['fixedBox'], { timber, iron }: { timber: THREE.Material, iron: THREE.Material },
): THREE.Group {
  const cx = (gateway.pa.x + gateway.pb.x) / 2;
  const cz = (gateway.pa.z + gateway.pb.z) / 2;
  const nx = gateway.pb.x - gateway.pa.x;
  const nz = gateway.pb.z - gateway.pa.z;
  const nl = Math.hypot(nx, nz) || 1;
  const tx = -nz / nl;
  const tz = nx / nl;
  const half = (gateway.gap?.half ?? 2.5) + 0.25;
  const posts = new Parts();
  for (const sgn of [-1, 1]) {
    const px = cx + tx * half * sgn;
    const pz = cz + tz * half * sgn;
    const foot = heights.heightAt(px, pz) - 0.4;
    addPieces(posts, { post: timber, cap: timber }, gatePostPieces('square', { w: 0.28, h: 2.1, mid: 1.05, tile: 1, cap: { w: 0.34, h: 0.06, y: 2.13 } }), px, foot, pz); // 40 cm of it in the ground
    fixedBox(px, foot + 1.05, pz, 0.14, 1.05, 0.14);
  }
  // The hinge line 6 cm off the hanging post's face, towards the gap, so the leaf's stile, turned open, stands clear of the post.
  const off = 0.06;
  const hx = cx + tx * (half - 0.14 - off);
  const hz = cz + tz * (half - 0.14 - off);
  const hy = heights.heightAt(cx + tx * half, cz + tz * half) + 0.07; // its latch end, downhill, still clear of the grass
  // The hooks the leaf's straps hang on: an arm out of the hanging post's face and a pin up from its end, and the keeper its latch drops into on the
  // shutting post's face.
  for (const y of [0.3, 1.0]) {
    posts.add(iron, new THREE.CylinderGeometry(0.018, 0.018, 0.14, 6), hx, hy + y, hz);
    posts.add(iron, new THREE.CylinderGeometry(0.02, 0.02, off + 0.04, 6), cx + tx * (half - 0.14 - off / 2), hy + y - 0.05, cz + tz * (half - 0.14 - off / 2),
      Math.PI / 2, Math.atan2(tx, tz));
  }
  const sy = heights.heightAt(cx - tx * half, cz - tz * half) + 0.02;
  posts.add(iron, worldBox(0.08, 0.12, 0.05, 0.4), cx - tx * (half - 0.16), sy + 0.95, cz - tz * (half - 0.16), 0, Math.atan2(tx, tz));
  const postGroup = posts.build();
  postGroup.name = 'riverGatewayPosts';

  const yaw = Math.atan2(nx, nz) - 0.12; // hung open, lying along the way through's line, on the side of the post
  const len = half * 1.8;
  const pieces = gateLeafPieces('five-bar', len).map((p) => {
    p.geo.computeBoundingBox();
    const box = p.geo.boundingBox;
    return box && p.role === 'wood' && box.max.z - box.min.z > box.max.y - box.min.y ? { ...p, geo: grainAlong(p.geo) } : p;
  });
  const leaf = addPieces(new Parts(), { wood: timber, iron }, pieces, hx, hy, hz, yaw).build();
  leaf.name = 'riverGatewayLeaf';
  leaf.userData.hinge = { x: hx, y: hy, z: hz, yaw, len };
  // Its collider: the leaf's 1.34 m stiles and its length, a hand's breadth thick, turned with it.
  fixedBox(hx + Math.sin(yaw) * len / 2, hy + 0.66, hz + Math.cos(yaw) * len / 2, 0.06, 0.68, len / 2, yaw);
  const all = new THREE.Group();
  all.name = 'riverGateway';
  all.add(postGroup, leaf);
  return all;
}

/** Builds the riverside meadow's props and their colliders. `c` is the props context (props.ts). */
export function buildRiverside(c: BuildContext): { river: NonNullable<ReturnType<typeof createRiver>> } | null {
  const { scene, models, layout, heights, physics, RAPIER, random, anchors, fixedBox, drawDistance, fields } = c;
  const river = createRiver(layout, heights.brook);
  const brook = heights.brook;
  if (!river || !brook) return null; // no river without its brook
  const group = new THREE.Group();
  group.name = 'riverside';
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const surface = (x: number, z: number): number => heights.heightAt(x, z) + brook.waterDepthAt(x);

  // The crossing's posts: tops a metre or so above the water (or the bank), feet in the bed.
  const posts = [];
  for (const p of river.posts()) {
    const foot = heights.heightAt(p.x, p.z) - 0.25;
    const top = Math.max(surface(p.x, p.z), heights.heightAt(p.x, p.z)) + 1.2;
    const m = new THREE.Mesh(postGeometry(top - foot), solid);
    m.position.set(p.x, foot, p.z);
    m.rotation.y = random() * 0.4;
    m.castShadow = true;
    posts.push(m);
    group.add(m);
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.08, (top - foot) / 2, 0.08).setTranslation(p.x, foot + (top - foot) / 2, p.z));
  }

  // The river gates, wherever the river crosses a boundary: a water gate as the farm would put one in (#998, Natural England's FG15): two stout
  // sawn posts in the banks with iron caps, a peeled pole slung between them on iron straps, and a row of sawn droppers hung from it on loops of
  // fencing wire, each cut to just clear the bank under it or dip into the water, so the water runs through, the droppers swing out downstream in
  // the current and nothing rides out. All the farm's timber and cast iron from the palette. Their fence either side is #696's.
  const timber = paletteMaterial('timber');
  const iron = paletteMaterial('castIron');
  for (const h of river.hurdles(fields.gateways)) {
    const base = surface(h.x, h.z);
    const span = h.half * 2;
    // The pole 1.25 m over the water, or a metre over the bank at a post where the bank stands higher, as the fence beside it does: straight between.
    const ends = [-1, 1].map((sgn) => Math.max(base + 1.25, heights.heightAt(h.x, h.z + sgn * h.half) + 1));
    const topAt = (z: number): number => (ends[0] ?? NaN) + ((ends[1] ?? NaN) - (ends[0] ?? NaN)) * ((z - (h.z - h.half)) / span);
    const parts = new Parts();
    for (const sgn of [-1, 1]) {
      const z = h.z + sgn * h.half;
      const top = topAt(z);
      const foot = Math.min(heights.heightAt(h.x, z), base) - 0.4;
      const tall = top + 0.2 - foot;
      addPieces(parts, { post: timber, cap: iron }, gatePostPieces('square', { w: 0.26, h: tall, mid: tall / 2, tile: 1, cap: { w: 0.3, h: 0.05, y: tall + 0.024 } }), h.x, foot, z);
      // The strap over the pole's end on the post's inner face, 5 mm into the post, bolted through above and below the pole, the heads proud of it.
      const face = z - sgn * 0.13;
      parts.add(iron, worldBox(0.2, 0.26, 0.04, 0.4), h.x, top, face - sgn * 0.015);
      addBolts(parts, iron, [[h.x, top - 0.1, face - sgn * 0.035], [h.x, top + 0.1, face - sgn * 0.035]], [0, 0, -sgn], 0.02, { washer: false });
    }
    // The pole: 14 cm across, its grain along it, its ends in the posts.
    const rise = (ends[1] ?? NaN) - (ends[0] ?? NaN);
    const length = Math.hypot(span, rise);
    const pole = new THREE.CylinderGeometry(0.07, 0.07, length, 8, 1);
    const puv = pole.getAttribute('uv');
    for (let i = 0; i < puv.count; i++) puv.setXY(i, puv.getX(i) * 0.44, puv.getY(i) * length);
    parts.add(timber, pole, h.x, topAt(h.z), h.z, Math.atan2(span, rise));
    const n = Math.max(2, Math.round(span / 0.42));
    for (let i = 0; i < n; i++) {
      const z = h.z - h.half + 0.4 + (i * (span - 0.8)) / (n - 1); // the end ones a hand's breadth clear of the posts
      // Three draws a dropper, in the order the plain boards drew them, so nothing after them on the riverside's stream moves.
      const cut = random();
      const swing = 0.1 + random() * 0.15; // swung out downstream, its foot to the east (+x), where the river runs
      const grain = Math.floor(random() * 3);
      const top = topAt(z);
      const hang = top - 0.17; // its top, under the pole, where the wire goes through it
      // The ground under the pole and under where the swung foot ends up, whichever is higher, so a foot swung over a rising bank still clears it.
      const below = heights.heightAt(h.x, z);
      const under = Math.max(below, heights.heightAt(h.x + Math.max(0, hang - below) * Math.sin(swing), z));
      const foot = under < base - 0.02 ? base - 0.04 - cut * 0.06 : under + 0.05 + cut * 0.1; // into the water a little, or clear of the bank
      const len = hang - foot;
      if (len < 0.2) continue; // the bank comes up too near the pole here: no room for one, nor its wire
      parts.add(iron, new THREE.TorusGeometry(0.08, 0.005, 3, 6).scale(1, 1.72, 1), h.x, top - 0.0625, z); // the wire, round the pole and through the dropper: 36 triangles, as 88 of them are most of the gates' price
      const dropper = plank(0.05, len, 0.12, 1).translate(0, -len / 2, 0);
      const uv = dropper.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) + grain * 0.31 + i * 0.07, uv.getY(k) + grain * 0.4); // each cut from another part of the plank
      parts.add(timber, dropper, h.x, hang, z, 0, 0, swing);
    }
    const gate = parts.build();
    gate.name = 'riverGate';
    group.add(gate);
    fixedBox(h.x, base + 0.3, h.z, 0.2, 1.8, h.half);
  }

  // The gateway from Hay Meadow (the plan's (420, 545)): two stout posts and a five-bar leaf hung open, standing clear of the way through.
  const gateway = (fields.gateways ?? []).find((w) => w.a === 'hay' && w.b === 'brook');
  if (gateway && layout.hill.riverside.gates) group.add(riverGateway(gateway, heights, fixedBox, { timber, iron }));

  // The gravel laid over the crossing, a hand's breadth under the surface: a strip across the river between the posts, its pebbles breaking it. With
  // shaped banks (#999) it runs on up both landings to the field, narrowing as it climbs, so it tapers into the banks rather than stopping on the grass.
  const cx = river.cross;
  const shaped = !!brook.banks;
  const landing = brook.banks ? brook.banks.landing : 0;
  const gx0 = cx.x - cx.half + 0.3;
  const gx1 = cx.x + cx.half - 0.3;
  const gpos = [];
  const guv = [];
  const gidx = [];
  const cols = 8;
  const half0 = brook.halfAt(cx.x);
  const rowsAt = shaped ? Array.from({ length: Math.ceil((half0 * 2 + landing * 1.7) / 0.5) + 1 }, (_, i) => -(half0 + landing * 0.85) + i * 0.5) : [-(half0 + 0.5), half0 + 0.5];
  for (const dz of rowsAt) {
    // Up the landing the strip narrows to 3 m wide by the top, where the field takes over.
    const up = Math.max(0, Math.abs(dz) - half0) / Math.max(1, landing * 0.85);
    const w = (gx1 - gx0) / 2 * (1 - up * 0.62);
    for (let i = 0; i <= cols; i++) {
      const x = cx.x + (i / cols - 0.5) * 2 * w;
      const zc = brook.zAt(x);
      const z = zc + dz;
      const y = surface(x, zc) - 0.03;
      gpos.push(x, Math.max(y, heights.heightAt(x, z) + 0.02), z);
      guv.push(x / 3, z / 3);
    }
  }
  for (let r = 0; r + 1 < rowsAt.length; r++) {
    for (let i = 0; i < cols; i++) {
      const a = r * (cols + 1) + i;
      const b = a + cols + 1;
      gidx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const ggeo = new THREE.BufferGeometry();
  ggeo.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
  ggeo.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2));
  ggeo.setIndex(gidx);
  ggeo.computeVertexNormals();
  const gravel = new THREE.Mesh(ggeo, new THREE.MeshStandardMaterial({ map: gravelTexture(random), roughness: 0.8, transparent: true, alphaTest: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  gravel.name = 'gravel';
  gravel.receiveShadow = true;
  group.add(gravel);
  const places = shaped ? riversidePlaces(layout, heights.brook, { roads: c.roads }) : null;
  if (places) group.add(rutMesh(places.ruts, heights));
  scene.add(group);

  // Reeds and rushes, built once for every wet edge: three heights of clump, tall in the shallows and shorter up the bank. The new farm's (#999) are
  // the textured reed (kits/nature.ts), placed from their own stream so the farm's list of placed things has the same ones.
  const plants = places ? plantMaterial() : null;
  const kinds: Record<string, ReedShape> = layout.hill.riverside.gates
    ? { tall: { height: 1.9, blades: 16, seeds: 0.6, dead: 3 }, mid: { height: 1.45, blades: 14, seeds: 0.45, dead: 2 }, rush: { height: 0.95, blades: 12, seeds: 0.25, dead: 1 } }
    : { mid: { height: 1.6, blades: 8, seeds: 0, dead: 0 } };
  const reedSets: Record<string, { matrices: THREE.Matrix4[], colors: THREE.Color[] }> = Object.fromEntries(Object.keys(kinds).map((k) => [k, { matrices: [], colors: [] }]));
  const reedRandom = places ? streamFor('riverReeds') : random;
  const tint = (h: number, s: number, l: number): THREE.Color => new THREE.Color().setHSL(h, s, l);
  const reedTint = () => (places ? tint(0.2 + reedRandom() * 0.05, 0.1 + reedRandom() * 0.15, 0.78 + reedRandom() * 0.17) : tint(0.2 + reedRandom() * 0.04, 0.2 + reedRandom() * 0.15, 0.5 + reedRandom() * 0.2));
  const reeds: { x: number, z: number, kind?: string, s?: number, yaw?: number }[] = [...river.reeds(reedRandom), ...(places?.brookReeds ?? [])];
  for (const r of reeds) {
    const set = reedSets[r.kind === 'bank' ? 'rush' : r.kind === 'shallow' ? (reedRandom() < 0.5 ? 'tall' : 'mid') : r.kind === 'tall' ? 'tall' : 'mid'] ?? reedSets.mid;
    const s = r.s ?? 0.8 + reedRandom() * 0.7;
    set.matrices.push(matrixAt(r.x, heights.heightAt(r.x, r.z) - 0.05, r.z, r.yaw ?? reedRandom() * 6.28, s, s * (0.8 + reedRandom() * 0.5), s));
    set.colors.push(reedTint());
  }
  const reedMaterial = plants ?? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const [k, set] of Object.entries(reedSets)) {
    if (!set.matrices.length) continue;
    const geo = places ? reedModel(reedRandom, kinds[k]) : reedGeometry(random, kinds[k]);
    scene.add(drawDistance.add(placeInNumbers({ geometry: geo, material: reedMaterial }, set.matrices, { colors: set.colors, name: `reeds-${k}`, tileSize: places ? MODEL_TILE : undefined }), 'roughDistance'));
  }
  if (places && plants) buildRiversideCover(c, places, plants);

  // Willows in groups along both banks, a pollard among every few, and a big old crack willow beside the farm bridge's place; they lean in the wind.
  const willow = willowGeometry(random);
  const pollard = pollardGeometry(random);
  const trees = river.willows().map((w, i) => ({ ...w, pollard: i % 5 === 4, s: 1.1 + random() * 0.5 }));
  const crack = layout.hill.riverside.crackWillow;
  if (crack) trees.push({ x: crack[0], z: crack[1], pollard: false, s: 1.9 });
  const sets: { willow: THREE.Matrix4[], pollard: THREE.Matrix4[] } = { willow: [], pollard: [] };
  for (const w of trees) {
    const y = heights.heightAt(w.x, w.z);
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2 * w.s, 0.3 * w.s).setTranslation(w.x, y + 2 * w.s, w.z));
    anchors.push({ x: w.x, y, z: w.z, r: 0.3 * w.s });
    sets[w.pollard ? 'pollard' : 'willow'].push(matrixAt(w.x, y - 0.2, w.z, random() * 6.28, w.pollard ? 1 : w.s));
  }
  const crown = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const [name, geo] of [['willows', willow], ['pollards', pollard]] as const) {
    const matrices = sets[name === 'willows' ? 'willow' : 'pollard'];
    if (!matrices.length) continue;
    scene.add(tiledInstances(geo, crown, matrices, { tileSize: MODEL_TILE, name }));
  }
  swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), crown), 'tree', 6); // the willows and pollards share one material, patched once
  const oaks: THREE.Matrix4[][] = [[], []];
  const meadowTrees: readonly (readonly number[])[] = layout.hill.riverside.trees ?? [];
  for (const [x = NaN, z = NaN] of meadowTrees) {
    const s = 1.2 + random() * 0.6;
    oaks[random() < 0.5 ? 0 : 1].push(matrixAt(x, heights.heightAt(x, z) - 0.15, z, random() * Math.PI * 2, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, 0.32 * s).setTranslation(x, heights.heightAt(x, z) + 2.5 * s, z));
    anchors.push({ x, y: heights.heightAt(x, z), z, r: 0.32 * s });
  }
  c.scatter.oaks(models, oaks);
  return { river };
}
