// What stands in the riverside meadow (world/river.ts): the depth posts that mark the crossing (riverCrossing.ts), the water gates where the river crosses a
// boundary, reeds along both banks, crack willows and pollards (kits/willow.ts) and the farm's oaks in the corners. All procedural but the oaks.
// On the new farm (#999) also the crossing's gravel up its landings, its ruts and loose stones, rushes and sedge at the wet edges, the meadow's tussocks,
// thistles, docks and cowpats, and the brook's reeds and stock fence to the lane's verge, placed by riverPlaces.js and drawn from the nature kit (kits/nature.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL_TILE, matrixAt } from './tiledInstances.ts';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { createRiver } from './river.ts';
import { addPieces, gatePostPieces } from './kits/gates.ts';
import { paletteMaterial } from './kits/palette.ts';
import { plank } from './kits/timber.ts';
import { WATER_ORDER } from './kits/water.ts';
import { addBolts } from './entranceKit.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { riversidePlaces, gravelOpacity, gravelWide, rutOpacity, CRACK_WILLOW_SCALE, GRAVEL_FADE, WILLOW_TRUNK } from './riverPlaces.ts';
import { plantMaterial, reedModel, rushModel, sedgeModel, tussockModel, cowpatModel, patMaterial, OLD_PAT_DRAWS, PAT_AGES, weedModel, weedMaterial, PLANT_ROOT, cobbleGeometry, cobbleTint, litFromAbove, rockMaterial, COBBLE_SHAPES } from './kits/nature.ts';
import { stockFenceMaterials, wireFenceRun } from './kits/fencing.ts';
import { buildBrookEdge } from './brookEdge.ts';
import { buildRiverBanks } from './riverBanks.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { snowPlant } from './snowCoat.ts';
import { AUTUMN_TINTS, WINTER_TINTS } from './autumn.ts';
import { crackWillowModel, farWillowModel, pollardModel, willowMaterial, willowStream, WILLOW_SHAPES } from './kits/willow.ts';
import { seatOnSlope } from './plantSeat.ts';
import { drawnGround } from './riverWater.ts';
import { buildCrossingPosts, footSilt, CROSSING_POST, type CrossingPost } from './riverCrossing.ts';
import { buildRiverBars, pebblesUnder } from './riverBars.ts';
import { Parts } from './parts.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { context2d } from '../core/pageElement.ts';
import type { Random } from '../core/saveData.ts';
import type { Brook } from './brook.ts';
import type { BuildContext } from './buildContext.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { CrossRut, RiversidePlaces, RiversidePlant } from './riverPlaces.ts';

/** What the meadow's thistle and dock took from `riversideModels` before they came from the weed kit (#1680): still taken, so every tint after them is as it was. */
export const OLD_WEED_DRAWS = { thistle: 28, dock: 102 } as const;
/** How far a plant's foot reaches from its middle at its own size, m, for the ground it is seated on (`seatOnSlope`). */
export const PLANT_FOOT = { reeds: 0.16, rushes: 0.12, sedge: 0.1, tussocks: 0.2, weeds: 0.15, dung: 0.2 } as const;

/** Where the brook's stock fence is cut into stretches culled on their own, as the x each runs up to. */
const BROOK_FENCE_CUTS = [200, 300, Infinity];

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

/** What the old willow and pollard drew from the riverside's stream before the willow kit grew them (#564): still taken, so everything dealt after them stands where it did. */
export const OLD_WILLOW_DRAWS = { willow: 64 * 5, pollard: 26 * 4 } as const;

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

/**
 * Pebbles and sand over transparent: the gravel the shallows and the landings are laid with. Each is rounded, lit from one side on its own shadow (#1677: the flat
 * daubs they were read as blotches beside the bars' gravel), and more or less solid, so a strip that fades loses them one by one. Seven numbers a pebble, as it always drew.
 */
function gravelTexture(random: Random): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = context2d(canvas, 'the shallows\' gravel');
  const k = canvas.width / 128; // laid out on the 128 px it was first drawn at
  for (let i = 0; i < 1300; i++) {
    const l = 78 + Math.floor(random() * 60);
    const solid = 0.35 + random() * 0.65;
    const [x, y] = [random() * 128 * k, random() * 128 * k];
    const [rx, ry] = [(0.65 + random() * 1.35) * k, (0.55 + random() * 0.95) * k];
    const turn = random() * 3;
    const warm = (l * 7) % 31 > 24 ? 26 : (l * 7) % 31 > 12 ? 12 : 2; // rust, buff or grey, from the same number
    // Itself, and two smaller ones of its kind elsewhere on the tile, worked out from it, so the gravel lies close without drawing more numbers.
    for (const [at, size] of [[0, 1], [0.382, 0.72], [0.764, 0.5]] as const) {
      const [cx, cy] = [(x + at * 512 * (1 + (l % 5) / 7)) % 512, (y + at * 512 * (1.3 + (l % 7) / 9)) % 512];
      const oval = (dx: number, dy: number, scale: number, colour: string): void => {
        g.fillStyle = colour;
        g.beginPath();
        g.ellipse(cx + dx, cy + dy, rx * size * scale, ry * size * scale, turn + at * 5, 0, Math.PI * 2);
        g.fill();
      };
      oval(0.8, 1.2, 1.12, `rgba(30,24,17,${solid * 0.6})`);
      oval(0, 0, 1, `rgba(${(l + warm) * 0.82},${(l + warm * 0.4) * 0.82},${(l - warm * 0.5) * 0.82},${solid})`);
      oval(-rx * size * 0.1, -ry * size * 0.14, 0.78, `rgba(${l + warm},${l + warm * 0.4},${l - warm * 0.5},${solid})`);
      oval(-rx * size * 0.2, -ry * size * 0.3, 0.42, `rgba(255,246,226,${solid * 0.16})`);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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
    for (let i = 0; i < 4; i++) { // a little water lying in the bottom here and there: one line of it all the way down read as a rail
      const [y, long, wide] = [(i * 97) % h, 6 + ((i * 41) % 11), 5 + ((i * 5) % 5)];
      g.fillStyle = 'rgba(112,118,118,0.14)';
      for (const dy of [-h, 0, h]) {
        g.beginPath();
        g.ellipse(w * (0.44 + ((i * 7) % 12) / 100), y + dy, wide, long, ((i % 5) - 2) * 0.06, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** Lets lying snow cover what is laid on a landing, as it does the bars' pebbles, and leaves it out from over 150 m off, where the mud under it is all you see. */
function underSnow(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>): void {
  mesh.geometry.computeBoundingSphere();
  const [middle, eye] = [mesh.geometry.boundingSphere?.center ?? new THREE.Vector3(), new THREE.Vector3()];
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.material.opacity = 1 - pebblesUnder();
    mesh.geometry.setDrawRange(0, eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(middle) < 150 ? Infinity : 0);
  };
}

/**
 * Gravel laid over a way through the water, a hand's breadth under the surface, or `onBed`, where its cobbles lie so the strip doesn't cross their faces (#1723): a strip across it `wide` m to each side of x, its pebbles breaking the surface. With
 * shaped banks (#999) it runs on up both landings (`landing` m) to the field, narrowing as it climbs, so it tapers into the banks rather than stopping on the grass. Each
 * pebble is drawn more or less solid, so as the strip fades they drop out one by one (the material's `alphaTest`) rather than all on a line.
 */
function gravelSheet(
  brook: Brook, { x: middle, wide, landing, onBed = false }: { x: number, wide: number, landing: number, onBed?: boolean }, heights: Pick<TerrainHeight, 'heightAt'>, material: THREE.MeshStandardMaterial,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const shaped = !!brook.banks;
  const gpos = [];
  const guv = [];
  const gcol = [];
  const gidx = [];
  const cols = 18;
  const half0 = brook.halfAt(middle);
  const ends = half0 + landing * 0.85 + GRAVEL_FADE; // a metre further up each landing than it lies, as it thins away
  const rowsAt = shaped ? Array.from({ length: Math.ceil((ends * 2) / 0.5) + 1 }, (_, i, n = Math.ceil((ends * 2) / 0.5)) => -ends + (ends * 2 * i) / n) : [-(half0 + 0.5), half0 + 0.5];
  for (const dz of rowsAt) {
    const up = Math.max(0, Math.abs(dz) - half0) / Math.max(1, landing * 0.85);
    const w = gravelWide(wide, up);
    for (let i = 0; i <= cols; i++) {
      const x = middle + (i / cols - 0.5) * 2 * w;
      const zc = brook.zAt(x);
      const z = zc + dz;
      const y = heights.heightAt(x, zc) + brook.waterDepthAt(x) - 0.03;
      gpos.push(x, onBed ? heights.heightAt(x, z) + 0.01 : Math.max(y, heights.heightAt(x, z) + 0.02), z);
      guv.push(x / 3, z / 3);
      gcol.push(1, 1, 1, shaped ? gravelOpacity(x, z, Math.min(i, cols - i) * ((2 * w) / cols), ends - Math.abs(dz), Math.min(1, up)) : 1);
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
  ggeo.setAttribute('color', new THREE.Float32BufferAttribute(gcol, 4));
  ggeo.setIndex(gidx);
  ggeo.computeVertexNormals();
  const gravel = new THREE.Mesh(ggeo, material);
  gravel.name = 'gravel';
  underSnow(gravel);
  gravel.renderOrder = WATER_ORDER.gravel;
  gravel.receiveShadow = true;
  return gravel;
}

/** The points across a rut, -1 to 1, where how much of it shows is set (`rutOpacity`). */
const RUT_ACROSS = [-1, -0.5, 0.5, 1];

/** Where a rut's own `path` is at z, between the two of its points either side. */
function pathX(path: NonNullable<CrossRut['path']>, z: number): number {
  const i = Math.max(1, path.findIndex((p) => p[1] >= z));
  const [a, b] = [path[i - 1], path[i]];
  if (!a || !b) return path.at(-1)?.[0] ?? NaN;
  return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (z - a[1]) / (b[1] - a[1])));
}

/** The material of every crossing's ruts. */
const rutMaterial = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ map: rutTexture(), vertexColors: true, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });

/**
 * A crossing's two ruts (riverPlaces.js `ruts`, `fordRuts`): strips laid on the ground and the bed from the top of the north landing to the top of the south one, biting in
 * and fading out at both (#1677). One that carries a track's own wheel line on (`path`, #1723) follows it, and bites in sooner, as the track's line under it is already worn.
 */
function rutMesh(ruts: RiversidePlaces['ruts'], heights: Pick<TerrainHeight, 'heightAt'>, material: THREE.MeshStandardMaterial): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  for (const r of ruts) {
    const base = pos.length / 3;
    const n = Math.ceil((r.to - r.from) / 0.4);
    for (let i = 0; i <= n; i++) {
      const z = r.from + ((r.to - r.from) * i) / n;
      const middle = r.path ? pathX(r.path, z) : r.x + (Math.sin(z * 0.7) * 0.06 + Math.sin(z * 1.9 + r.x) * 0.035); // a wheel's track is never quite straight, nor one width
      const wide = r.width * (1.35 + 0.18 * Math.sin(z * 1.3 + r.x * 3));
      for (const across of RUT_ACROSS) {
        const x = middle + (across * wide) / 2;
        pos.push(x, heights.heightAt(x, z) + 0.015, z);
        uv.push((across + 1) / 2, z / 1.6);
        colour.push(1, 1, 1, rutOpacity(x, z, across, Math.min(z - r.from, r.to - z) * (r.path ? 2.2 : 1)) * (r.path ? 0.84 : 1)); // the ford's gravel shows through its ruts a little, trodden in
      }
      for (let k = 0; i < n && k + 1 < RUT_ACROSS.length; k++) {
        const a = base + i * RUT_ACROSS.length + k;
        index.push(a, a + RUT_ACROSS.length, a + 1, a + 1, a + RUT_ACROSS.length, a + RUT_ACROSS.length + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'ruts';
  underSnow(mesh);
  mesh.renderOrder = WATER_ORDER.onBed; // over the gravel and the bars' pebbles, and all of them under the water
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The new farm's wet edges, meadow and brook (#999), from `riverPlaces.js`: rushes and sedge, loose stones at the crossing, the meadow's tussocks,
 * thistles, docks and cowpats through the kit (`placeInNumbers`) with the draw distance, and the stock fence along the brook (kits/fencing.ts), a set piece of its own.
 */
function buildRiversideCover(
  { scene, layout, heights, drawDistance, fixedBox }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'drawDistance' | 'fixedBox'>, places: RiversidePlaces, material: THREE.Material,
  posts: readonly CrossingPost[], ground: (x: number, z: number) => number,
): void {
  const random = streamFor('riversideModels');
  const tint = (h: number, s: number, l: number): THREE.Color => new THREE.Color().setHSL(h, s, l);
  const [rush, blades, own] = [rushModel(random), sedgeModel(random), streamFor('brookBankModels')]; // the drifts past the village are tinted from their own stream (#1535)
  const bars = streamFor('riverBarTufts');
  const weeds = streamFor('riversideWeeds');
  const foot = PLANT_FOOT;
  const old = (kind: keyof typeof OLD_WEED_DRAWS): THREE.BufferGeometry => {
    skipDraws(random, OLD_WEED_DRAWS[kind]);
    return weedModel(kind, weeds);
  };
  const oldPat = (): THREE.BufferGeometry => { // an age's model is made for each of the three below (#1686)
    skipDraws(random, OLD_PAT_DRAWS.lumpy);
    return new THREE.BufferGeometry();
  };
  const kinds: [string, THREE.BufferGeometry, RiversidePlant[], () => THREE.Color, number][] = [
    ['rushes', rush, places.rushes, () => tint(0.22, 0.1 + random() * 0.15, 0.75 + random() * 0.2), foot.rushes],
    ['sedge', blades, places.sedge, () => tint(0.17 + random() * 0.04, 0.15 + random() * 0.2, 0.78 + random() * 0.17), foot.sedge],
    ['meadowTussocks', tussockModel(random, { root: PLANT_ROOT.tussock }), places.tussocks, () => tint(0.18 + random() * 0.05, 0.1 + random() * 0.2, 0.72 + random() * 0.2), foot.tussocks],
    ['thistles', old('thistle'), places.thistles, () => tint(0.25, 0.05 + random() * 0.1, 0.84 + random() * 0.15), foot.weeds], // the weed kit's (#1422), on its own page
    ['docks', old('dock'), places.docks, () => tint(0.22, 0.05 + random() * 0.1, 0.79 + random() * 0.2), foot.weeds],
    ['cowpats', oldPat(), places.dung, () => tint(0.08, 0.1, 0.75 + random() * 0.25), foot.dung],
    ['brookRushes', rush, places.bankRushes, () => tint(0.22, 0.1 + own() * 0.15, 0.72 + own() * 0.2), foot.rushes],
    ['brookSedge', blades, places.bankSedge, () => tint(0.17 + own() * 0.04, 0.15 + own() * 0.2, 0.75 + own() * 0.17), foot.sedge],
    ['barTufts', tussockModel(bars, { root: PLANT_ROOT.tussock }), places.barTufts, () => tint(0.18 + bars() * 0.05, 0.12 + bars() * 0.2, 0.7 + bars() * 0.2), foot.tussocks], // on the gravel bars (#1678)
  ];
  const made: Record<string, THREE.Material> = { thistles: weedMaterial('thistle'), docks: weedMaterial('dock') };
  for (const [name, geo, spots, colour, reach] of kinds) {
    if (!spots.length) continue;
    const matrices = spots.map((p) => seatOnSlope(ground, { x: p.x, z: p.z, yaw: p.yaw, s: p.s, tall: p.s * (0.85 + ((p.x * 7.3) % 0.3)), reach, sink: name === 'cowpats' ? 0.005 : 0 }));
    const colors = spots.map(colour);
    if (name === 'cowpats') {
      const dung = streamFor('cowpats');
      for (const age of PAT_AGES) { // in the cowpats' own material: a lump and not a plant, so the snow covers it as it does a stone
        const mine = places.dung.flatMap((p, i) => (p.age === age ? [i] : []));
        scene.add(drawDistance.add(placeInNumbers({ geometry: cowpatModel(dung, age), material: patMaterial() }, mine.flatMap((i) => matrices[i] ?? []), { colors: mine.flatMap((i) => colors[i] ?? []), name, tileSize: MODEL_TILE }), 'roughDistance'));
      }
      continue;
    }
    scene.add(drawDistance.add(placeInNumbers({ geometry: geo, material: made[name] ?? material }, matrices, { colors, name, tileSize: MODEL_TILE }), 'roughDistance'));
  }
  // The river's cobbles (#1679): the crossing's loose stones half sunk in the bed and the landings, the gravel bars' (#1678) and the silt at the posts' feet, in
  // three shapes, a draw call each whatever there is of them. The crossing's draw two numbers each, as they did when they were plain lumps.
  const lie = (p: RiversidePlant): THREE.Matrix4 => matrixAt(p.x, heights.heightAt(p.x, p.z) - p.s * 0.25, p.z, p.yaw, p.s, p.s, p.s);
  const cobbles = [
    ...places.stones.map((p) => ({ matrix: lie(p), colour: cobbleTint(random(), random(), p.water) })),
    ...footSilt(posts),
    ...places.barStones.map((p) => ({ matrix: lie(p), colour: cobbleTint((p.yaw * 5.3) % 1, (p.yaw * 11.7) % 1, p.water) })),
  ];
  const stone = rockMaterial(streamFor('riverStoneTexture'), 'pit', true);
  const shapes = streamFor('riverCobbles');
  const ford = places.fordStones.map((p) => ({ matrix: matrixAt(p.x, ground(p.x, p.z) - p.s * 0.16, p.z, p.yaw, p.s, p.s, p.s), colour: cobbleTint((p.yaw * 5.3) % 1, (p.yaw * 11.7) % 1, p.water) })); // the brook's ford's (#1723), laid as the bars' are
  COBBLE_SHAPES.forEach((shape, i) => {
    const geometry = cobbleGeometry(shapes, shape);
    for (const [name, all] of [['crossingStones', cobbles], ['fordStones', ford]] as const) {
      const mine = all.filter((_, k) => k % COBBLE_SHAPES.length === i);
      if (!mine.length) continue;
      scene.add(drawDistance.add(placeInNumbers({ geometry, material: stone }, mine.map((c) => c.matrix), { colors: mine.map((c) => c.colour), name, tileSize: MODEL_TILE }), 'roughDistance'));
    }
  });
  if (heights.brook) for (const bar of buildRiverBars(heights.brook, (x, z) => heights.heightAt(x, z))) scene.add(drawDistance.add(bar, 'roughDistance'));
  if (heights.brook?.bridge) scene.add(drawDistance.add(buildBrookEdge(heights.brook, (x, z) => heights.heightAt(x, z), layout.publicLane.x), 'roughDistance')); // the water's edge by the lane's bridge (#1535)
  const river = heights.brook;
  if (river?.banks) scene.add(drawDistance.add(buildRiverBanks(river, ground, (x) => heights.heightAt(x, river.zAt(x)) + river.waterDepthAt(x)), 'roughDistance')); // its cut banks (#563)
  // The brook's stock fence, to the pier of the lane's bridge, from a stream of its own: in three stretches, each culled on its own.
  if (places.fence) {
    const { points, gaps } = places.fence;
    const stretches = BROOK_FENCE_CUTS.map(() => new Parts());
    const parts = (x: number): Parts => stretches[BROOK_FENCE_CUTS.findIndex((to) => x < to)] ?? stretches[0] ?? new Parts();
    const count = wireFenceRun({ kind: 'stock', parts, mats: stockFenceMaterials(), points, gaps, groundY: (x, z) => heights.heightAt(x, z), fixedBox, random: streamFor('brookFence') });
    const fence = new THREE.Group();
    for (const s of stretches) for (const mesh of [...s.build({ castShadow: false }).children]) fence.add(mesh);
    fence.name = 'brookFence';
    fence.userData.count = count;
    scene.add(fence);
  }
}

/** Builds the riverside meadow's props and their colliders. `c` is the props context (props.ts). */
export function buildRiverside(c: BuildContext): { river: NonNullable<ReturnType<typeof createRiver>> } | null {
  const { scene, layout, heights, physics, RAPIER, random, anchors, fixedBox, drawDistance, fields } = c;
  const river = createRiver(layout, heights.brook);
  const brook = heights.brook;
  if (!river || !brook) return null; // no river without its brook
  const group = new THREE.Group();
  group.name = 'riverside';
  const surface = (x: number, z: number): number => heights.heightAt(x, z) + brook.waterDepthAt(x);

  // The crossing's depth posts (#1676): tops a metre or so above the water (or the bank), feet in the bed. One number each, as they always drew.
  const posts: CrossingPost[] = [];
  for (const p of river.posts()) {
    const bed = heights.heightAt(p.x, p.z);
    const water = surface(p.x, brook.zAt(p.x));
    const foot = bed - CROSSING_POST.sunk;
    const top = Math.max(surface(p.x, p.z), bed) + 1.2;
    posts.push({ x: p.x, z: p.z, bed, tall: top - bed, water: water - bed, facing: -p.line, draw: random() });
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.08, (top - foot) / 2, 0.08).setTranslation(p.x, foot + (top - foot) / 2, p.z));
  }
  group.add(buildCrossingPosts(posts, streamFor('crossingWeed'), snowPlant(plantMaterial())));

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

  // The gravel laid over the crossing, its strip half a metre past the posts each side, as it thins away over its last metre (#1677).
  const shaped = !!brook.banks;
  const pebbles = new THREE.MeshStandardMaterial({ map: gravelTexture(random), vertexColors: true, roughness: 0.8, transparent: true, alphaTest: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const gravel = gravelSheet(brook, { x: river.cross.x, wide: river.cross.half + (shaped ? GRAVEL_FADE / 2 : -0.3), landing: brook.banks ? brook.banks.landing : 0 }, heights, pebbles);
  group.add(gravel);
  const tyres = rutMaterial();
  const places = shaped ? riversidePlaces(layout, heights.brook, { roads: c.roads }) : null;
  if (places) group.add(rutMesh(places.ruts, heights, tyres));
  // The brook's ford (#1723), 400 m east: its gravel and ruts as the crossing's, in meshes of their own so each is left out when it is far off.
  const ford = brook.ford?.();
  if (places && ford) {
    const bed = { heightAt: drawnGround((x, z) => heights.heightAt(x, z)) }; // the ground's own triangles, so it can lie close on them
    const own = [gravelSheet(brook, { x: ford.x, wide: ford.reach + GRAVEL_FADE / 2, landing: ford.back ?? 0, onBed: true }, bed, gravel.material), rutMesh(places.fordRuts, bed, tyres)];
    for (const mesh of own) group.add(mesh);
    own.forEach((mesh, i) => { mesh.name = ['fordGravel', 'fordRuts'][i] ?? ''; });
  }
  scene.add(group);

  // Reeds and rushes, built once for every wet edge: three heights of clump, tall in the shallows and shorter up the bank. The new farm's (#999) are
  // the textured reed (kits/nature.ts), placed from their own stream so the farm's list of placed things has the same ones.
  const plants = places ? snowPlant(litFromAbove(plantMaterial())) : null; // a blade that arches over is not a roof: read as one it went all white under thin snow
  const kinds: Record<string, ReedShape> = layout.hill.riverside.gates
    ? { tall: { height: 1.9, blades: 16, seeds: 0.6, dead: 3 }, mid: { height: 1.45, blades: 14, seeds: 0.45, dead: 2 }, rush: { height: 0.95, blades: 12, seeds: 0.25, dead: 1 } }
    : { mid: { height: 1.6, blades: 8, seeds: 0, dead: 0 } };
  const reedSets: Record<string, { matrices: THREE.Matrix4[], colors: THREE.Color[] }> = Object.fromEntries(Object.keys(kinds).map((k) => [k, { matrices: [], colors: [] }]));
  const reedRandom = places ? streamFor('riverReeds') : random;
  const tint = (h: number, s: number, l: number): THREE.Color => new THREE.Color().setHSL(h, s, l);
  const reedTint = () => (places ? tint(0.2 + reedRandom() * 0.05, 0.1 + reedRandom() * 0.15, 0.78 + reedRandom() * 0.17) : tint(0.2 + reedRandom() * 0.04, 0.2 + reedRandom() * 0.15, 0.5 + reedRandom() * 0.2));
  const ground = drawnGround((x, z) => heights.heightAt(x, z));
  const reeds: { x: number, z: number, kind?: string, s?: number, yaw?: number }[] = [...river.reeds(reedRandom), ...(places?.brookReeds ?? [])];
  for (const r of reeds) {
    const set = reedSets[r.kind === 'bank' ? 'rush' : r.kind === 'shallow' ? (reedRandom() < 0.5 ? 'tall' : 'mid') : r.kind === 'tall' ? 'tall' : 'mid'] ?? reedSets.mid;
    const s = r.s ?? 0.8 + reedRandom() * 0.7;
    const [yaw, tall] = [r.yaw ?? reedRandom() * 6.28, s * (0.8 + reedRandom() * 0.5)];
    set.matrices.push(places ? seatOnSlope(ground, { x: r.x, z: r.z, yaw, s, tall, reach: PLANT_FOOT.reeds }) : matrixAt(r.x, heights.heightAt(r.x, r.z) - 0.05, r.z, yaw, s, tall, s));
    set.colors.push(reedTint());
  }
  const reedMaterial = plants ?? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const [k, set] of Object.entries(reedSets)) {
    if (!set.matrices.length) continue;
    const geo = places ? reedModel(reedRandom, kinds[k]) : reedGeometry(random, kinds[k]);
    scene.add(drawDistance.add(placeInNumbers({ geometry: geo, material: reedMaterial }, set.matrices, { colors: set.colors, name: `reeds-${k}`, tileSize: places ? MODEL_TILE : undefined }), 'roughDistance'));
  }
  if (places && plants) buildRiversideCover(c, places, plants, posts, ground);

  // Crack willows in groups along both banks, a pollard among every few, and a big old one beside the farm bridge's place; they lean in the wind.
  skipDraws(random, OLD_WILLOW_DRAWS.willow + OLD_WILLOW_DRAWS.pollard);
  const trees = river.willows().map((w, i) => ({ ...w, pollard: i % 5 === 4, s: 1.1 + random() * 0.5 }));
  const crack = layout.hill.riverside.crackWillow;
  if (crack) trees.push({ x: crack[0], z: crack[1], pollard: false, s: CRACK_WILLOW_SCALE }); // as the placement list has it (riverPlaces.ts)
  const shapes: THREE.Matrix4[][] = Array.from({ length: WILLOW_SHAPES }, () => []);
  const pollards: THREE.Matrix4[] = [];
  let dealt = 0;
  for (const w of trees) {
    const y = heights.heightAt(w.x, w.z);
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2 * w.s, WILLOW_TRUNK * w.s).setTranslation(w.x, y + 2 * w.s, w.z));
    anchors.push({ x: w.x, y, z: w.z, r: 0.3 * w.s });
    (w.pollard ? pollards : shapes[dealt++ % WILLOW_SHAPES]).push(matrixAt(w.x, y - 0.2, w.z, random() * 6.28, w.pollard ? 1 : w.s));
  }
  const [r = 1, g = 1, b = 1] = c.autumn ? AUTUMN_TINTS.willowLeaves : c.winter ? WINTER_TINTS.willowLeaves : [];
  const leaf = [r, g, b] as const;
  const material = willowMaterial();
  const stand = (geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[], name: string, keep?: number): void => {
    if (matrices.length) scene.add(placeInNumbers({ geometry, material }, matrices, { name, tileSize: MODEL_TILE, castShadow: true, far: { geometry: farWillowModel(geometry, keep), material } }));
  };
  shapes.forEach((matrices, i) => stand(crackWillowModel(willowStream(i), { leaf }), matrices, 'willows'));
  stand(pollardModel(willowStream('pollard'), { leaf }), pollards, 'pollards', 4);
  swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), material), 'tree', 8); // over the height the landmark trees lean by; one material, patched once
  const oaks: THREE.Matrix4[][] = [[], []];
  const meadowTrees: readonly (readonly number[])[] = layout.hill.riverside.trees ?? [];
  for (const [x = NaN, z = NaN] of meadowTrees) {
    const s = 1.2 + random() * 0.6;
    oaks[random() < 0.5 ? 0 : 1].push(matrixAt(x, heights.heightAt(x, z) - 0.15, z, random() * Math.PI * 2, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, 0.32 * s).setTranslation(x, heights.heightAt(x, z) + 2.5 * s, z));
    anchors.push({ x, y: heights.heightAt(x, z), z, r: 0.32 * s });
  }
  c.scatter.oaks(oaks);
  return { river };
}
