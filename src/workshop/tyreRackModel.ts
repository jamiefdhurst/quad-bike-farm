import * as THREE from 'three';
import { treadTyre, wornTyre } from '../vehicle/detail/tread.ts';
import { TYRE_SIZES, tyrePart } from '../vehicle/tyres.ts';
import { boardFont } from '../world/boardFont.ts';
import { Parts } from '../world/parts.ts';
import { worldBox } from '../world/outbuildingProps.ts';
import { addBolts } from '../world/entranceKit.ts';
import { plank } from '../world/kits/timber.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { WORKSHOP_TILE, labelMaterial, tyreWallMaterial, workshopMaterial } from '../world/kits/workshop.ts';

// The tyre rack along a wall of the barn (sparesShelf.js places it): a welded steel frame of box section in chipped blue paint, on foot plates
// bolted to the floor, with two decks of boards, a bay for each size of tyre (tyres.js TYRE_SIZES) with the tyres lying in a stack, as many as
// the spares shelf has (up to what the bay holds), and a card tag on the front rail that says the size. The tyres carry their size moulded on
// their walls, some bays' tread is worn, and two have a hand-written tag tied on (#738).
// Origin on the floor under the middle of the rack, the wall behind it (0.16 m back from the origin), facing +z. `setCounts` shows the stacks.

export const TYRE_RACK_WIDTH = 3.5;
const BAY = 0.85;
const DECKS = [0.22, 1.5]; // the height of each deck's top
const DEPTH = [-0.14, 0.72]; // back and front of a deck
const TOP = 2.7;

// Bottom row: the biggest tyres. Top row: the smaller ones. `radius` and `width` are for the stack in the bay (a little under the real thing for the big ones, so it fits).
// `wall` is the size moulded on its walls, `wear` how worn its tread is (tread.ts WEAR_LOOKS, 0 new), and `tied` the hand-written tag tied to it, if any.
export const BAYS = [
  { size: 'tractor', label: 'TRACTOR', kind: 'tractor', radius: 0.38, width: 0.24, rimR: 0.22, lugs: 12, wall: '7.50-16', wear: 1, tied: null },
  { size: 'moorland', label: 'MOORLAND', kind: 'allTerrain', radius: 0.34, width: 0.21, rimR: 0.19, lugs: 14, wall: '26x9-12', wear: 0, tied: null },
  { size: 'utv', label: 'UTILITY', kind: 'allTerrain', radius: 0.31, width: 0.19, rimR: 0.17, lugs: 14, wall: '25x10-12', wear: 2, tied: 'PART WORN' },
  { size: 'quad', label: 'QUAD', kind: 'atv', radius: 0.28, width: 0.19, rimR: 0.15, lugs: 11, wall: '25x8-12', wear: 1, tied: null },
  { size: 'kid', label: 'SMALL QUAD', kind: 'farm', radius: 0.2, width: 0.13, rimR: 0.1, lugs: 10, wall: '19x7-8', wear: 0, tied: null },
  { size: 'sport', label: 'SPORT', kind: 'atv', radius: 0.26, width: 0.17, rimR: 0.13, lugs: 11, wall: '21x7-10', wear: 0, tied: null },
  { size: 'trike', label: 'BALLOON', kind: 'trike', radius: 0.27, width: 0.21, rimR: 0.13, lugs: 10, wall: '22x11-8', wear: 2, tied: 'PUNCTURED' },
  { size: 'car', label: 'CAR', kind: 'road', radius: 0.26, width: 0.16, rimR: 0.16, lugs: 20, wall: '185/65 R15', wear: 1, tied: null },
];
const STACK_HEIGHT = 1.12; // clear height above a deck
const POST = 0.07; // the box-section uprights, square
const RAIL = { h: 0.08, d: 0.05 }; // the long rails and the beams under the decks
const BEAD = 0.01; // a weld bead's thickness

/**
 * A tyre for the stack, lying axle up, with its walls' texture laid flat across it from above (the ring tyreWallTexture draws, so its size reads
 * round the top of the stack) and its tread as worn as `wear`. Each bay's own, shared by its stack.
 */
function stackTyre(b: typeof BAYS[number]): THREE.BufferGeometry {
  const made = treadTyre(b.kind, { radius: b.radius, width: b.width, rimR: b.rimR, count: b.lugs, segments: 14 });
  const geo = wornTyre(made, b.wear).clone().rotateZ(Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / (2 * b.radius) + 0.5;
    uv[i * 2 + 1] = -pos.getZ(i) / (2 * b.radius) + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** What a tag says: the size, and nothing else. It is a label: the tyres are there to be counted, and an empty bay shows it is empty (#1199). */
export function tagText(label: string): { label: string } {
  return { label };
}

const TAG_W = 256;
const TAG_PAD = 14; // the card's margin inside its border, each side
const LABEL_PX = 26;
const LABEL_MIN_PX = 14;

/**
 * Where the size goes on the tag: centred, at the largest font (down to a floor) that fits inside the card's margins (#939). `measure(text, px)` is
 * the width in pixels, so a test can pass its own.
 */
export function tagLayout(measure: (text: string, px: number) => number, label: string): { labelPx: number, labelW: number, labelX: number, left: number } {
  const room = TAG_W - 2 * TAG_PAD;
  let px = LABEL_PX;
  while (px > LABEL_MIN_PX && measure(label, px) > room) px -= 1;
  const labelW = measure(label, px);
  return { labelPx: px, labelW, labelX: TAG_W / 2, left: (TAG_W - labelW) / 2 };
}

/** The tag's card: the size in capitals, centred. */
function drawTag(ctx: CanvasRenderingContext2D, label: string) {
  ctx.fillStyle = '#e9e1c6';
  ctx.fillRect(0, 0, TAG_W, 64);
  ctx.strokeStyle = '#6b5a35';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#2a241a';
  ctx.textBaseline = 'middle';
  const measure = (t: string, px: number) => {
    ctx.font = boardFont('label', px, 'bold');
    return ctx.measureText(t).width;
  };
  const lay = tagLayout(measure, label);
  ctx.font = boardFont('label', lay.labelPx, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText(tagText(label).label, lay.labelX, 34);
}

/**
 * A brown luggage tag with `b.tied` written on it, tied with twine to the front of the bay's bottom tyre: the twine goes over the tyre's top and
 * down its hole, and the tag hangs off the tread at the front, turned a little.
 */
function tiedTag(b: typeof BAYS[number], x: number, deck: number, twine: THREE.Material): THREE.Group {
  const parts = new Parts();
  const front = 0.29 + 0.015 + b.radius; // the bottom tyre's tread at the front (the stack's first, k = 0)
  const top = deck + b.width;
  const hang = top - 0.05;
  parts.add(labelMaterial(b.tied ?? '', { ground: 'tag', aspect: 1.6 }), new THREE.PlaneGeometry(0.08, 0.05), x + 0.03, hang - 0.03, front + 0.004, 0, 0, 0.12);
  parts.rod(twine, [x + 0.03, hang - 0.006, front + 0.003], [x + 0.025, top + 0.002, front - 0.01], 0.0015, 0.0015, 4);
  parts.rod(twine, [x + 0.025, top + 0.002, front - 0.01], [x + 0.02, top + 0.002, 0.305 + b.rimR - 0.005], 0.0015, 0.0015, 4);
  const group = parts.build({ castShadow: false });
  group.name = 'tyreTag';
  return group;
}

export function buildTyreRackModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'tyreRack';
  const M = {
    paint: workshopMaterial('paint', { colour: '#335a86', chips: 0.6, oil: 0.2, dust: 0.2 }),
    weld: workshopMaterial('paint', { colour: '#24456c', chips: 0.8, oil: 0.3 }), // the beads, painted over with the rest, darker in their ripples
    steel: workshopMaterial('steel', { oil: 0.1, dust: 0.3 }), // the foot plates' bolts
    plank: paletteMaterial('timber'),
    twine: workshopMaterial('plastic', { colour: '#c9b78c' }),
  };
  const parts = new Parts();
  const W = BAY * 4;
  const mid = (DEPTH[0] + DEPTH[1]) / 2;
  const depth = DEPTH[1] - DEPTH[0];
  const fronts = [DEPTH[0] - 0.03, DEPTH[1] + 0.03];
  const BOARD = 0.035; // a deck board's thickness
  // The boards lie on the beams and rails under each deck; the top ones sit 5 mm under the uprights' tops, so the two never share a face.
  const beamYs = [...DECKS.map((d) => d - BOARD - RAIL.h / 2), TOP - RAIL.h / 2 - 0.005];
  // The frame's paint, half a metre a tile so its chips are the size a rack's are, and each length of steel starting somewhere else in it, so
  // no two uprights wear the same.
  let shift = 0;
  const steelBox = (w: number, h: number, d: number) => {
    const geo = worldBox(w, h, d, WORKSHOP_TILE * 2);
    const uv = geo.getAttribute('uv');
    shift += 0.37;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift, uv.getY(i) + shift * 1.7);
    return geo;
  };
  // A weld bead round a member where it meets a face: four thin strips round its `a` by `b` section, in the plane across `axis`.
  const bead = (axis: 'x' | 'z', a: number, b: number, x: number, y: number, z: number) => {
    const t = BEAD;
    for (const s of [-1, 1]) {
      parts.add(M.weld, axis === 'z' ? new THREE.BoxGeometry(a + 2 * t, t, t) : new THREE.BoxGeometry(t, t, a + 2 * t), x, y + s * (b / 2 + t / 2), z);
      parts.add(M.weld, axis === 'z' ? new THREE.BoxGeometry(t, b, t) : new THREE.BoxGeometry(t, b, t), axis === 'z' ? x + s * (a / 2 + t / 2) : x, y, axis === 'z' ? z : z + s * (a / 2 + t / 2));
    }
  };

  // Five pairs of box-section uprights, each standing on a foot plate bolted to the floor, tied front to back by a beam under each deck and one
  // across the top, and welded where they meet: a bead down each side of every joint.
  for (let i = 0; i <= 4; i++) {
    const x = (i - 2) * BAY;
    for (const z of fronts) {
      // The plate stands proud of the barn's floor (its top 1.5 cm above the rack's origin), the upright welded onto it.
      parts.add(M.paint, steelBox(POST, TOP - 0.026, POST), x, (TOP + 0.026) / 2, z);
      parts.add(M.paint, steelBox(0.15, 0.02, 0.15), x, 0.016, z);
      for (const s of [-1, 1]) { // a bead round the foot of the upright, on the plate
        parts.add(M.weld, new THREE.BoxGeometry(POST + 2 * BEAD, BEAD, BEAD), x, 0.026 + BEAD / 2, z + s * (POST / 2 + BEAD / 2));
        parts.add(M.weld, new THREE.BoxGeometry(BEAD, BEAD, POST), x + s * (POST / 2 + BEAD / 2), 0.026 + BEAD / 2, z);
      }
      addBolts(parts, M.steel, [[x - 0.05, 0.026, z - 0.05], [x + 0.05, 0.026, z + 0.05]], [0, 1, 0], 0.012);
    }
    for (const y of beamYs) {
      parts.add(M.paint, steelBox(RAIL.d, RAIL.h, depth), x, y, mid);
      // Welded round where it meets each upright's inner face.
      for (const [z, s] of [[fronts[0] ?? 0, 1], [fronts[1] ?? 0, -1]]) bead('z', RAIL.d, RAIL.h, x, y, z + s * (POST / 2 + BEAD / 2));
    }
  }
  // Long rails front and back at each deck and the top, welded to each upright they cross, and a pair of flat diagonal braces on the back so
  // the whole rack stands square, welded at their ends.
  for (const y of beamYs) {
    for (const z of fronts) {
      parts.add(M.paint, steelBox(W + POST - 0.006, RAIL.h, RAIL.d), 0, y, z); // its ends 3 mm inside the end uprights' outer faces
      for (let i = 0; i <= 4; i++) {
        for (const s of [-1, 1]) {
          if ((i === 0 && s < 0) || (i === 4 && s > 0)) continue; // the rail stops flush with the end uprights
          bead('x', RAIL.d, RAIL.h, (i - 2) * BAY + s * (POST / 2 + BEAD / 2), y, z);
        }
      }
    }
  }
  for (const [x0, x1] of [[-2, -1], [1, 2]]) {
    const rise = DECKS[1] - DECKS[0] + 0.5;
    const len = Math.hypot(BAY, rise);
    const tilt = Math.atan2(rise, BAY) * (x0 < 0 ? 1 : -1);
    parts.add(M.paint, steelBox(len, 0.035, 0.012), ((x0 + x1) / 2) * BAY, (DECKS[0] + DECKS[1]) / 2 + 0.2, DEPTH[0] - 0.065, 0, 0, tilt);
  }
  // Decks of boards, running front to back, with a gap between.
  for (const y of DECKS) {
    for (let i = 0; i < 20; i++) parts.add(M.plank, plank(W / 20 - 0.012, BOARD, depth), -W / 2 + (i + 0.5) * (W / 20), y - BOARD / 2, mid);
  }
  g.add(parts.build());

  // The bays' tags, drawn one under another on one card so they are one material and one mesh.
  const card = document.createElement('canvas');
  card.width = TAG_W;
  card.height = 64 * BAYS.length;
  const ctx = card.getContext('2d');
  if (!ctx) throw new TypeError('the tyre rack\'s tags have no 2D canvas');
  BAYS.forEach((b, i) => {
    ctx.save();
    ctx.translate(0, i * 64);
    drawTag(ctx, b.label);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(card);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tagMaterial = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tags = new Parts();

  const stacks: { b: typeof BAYS[number], mesh: THREE.InstancedMesh, tied: THREE.Object3D | null }[] = [];
  BAYS.forEach((b, i) => {
    const top = i >= 4;
    const x = ((i % 4) - 1.5) * BAY;
    const deck = DECKS[top ? 1 : 0];
    // The tyre lies with its axle up, stacked and a little out of line, as they are put on.
    const geo = stackTyre(b);
    const max = Math.min(5, Math.floor(STACK_HEIGHT / (b.width + 0.004)));
    const mesh = new THREE.InstancedMesh(geo, tyreWallMaterial(b.wall, { inner: b.rimR / b.radius, dust: 0.35 }), max);
    mesh.castShadow = mesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let k = 0; k < max; k++) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), k * 1.9);
      m.compose(new THREE.Vector3(x + Math.sin(k * 2.3) * 0.02, deck + b.width / 2 + k * (b.width + 0.004), 0.29 + Math.cos(k * 1.7) * 0.015), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(k, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // Bounded by the whole stack now, while it holds them all: three works the bounds out once, over the tyres shown then, so a bay first drawn
    // empty would be culled for good and a tyre bought for it never seen.
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    g.add(mesh);
    // The tag, tacked to the front rail of the deck: its row of the card the tags are drawn on.
    const plane = new THREE.PlaneGeometry(0.3, 0.075);
    const uv = plane.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / BAYS.length);
    tags.add(tagMaterial, plane, x, deck - 0.035 - RAIL.h / 2, DEPTH[1] + 0.03 + RAIL.d / 2 + 0.001); // on the front rail under the deck
    stacks.push({ b, mesh, tied: b.tied ? tiedTag(b, x, deck, M.twine) : null });
  });
  const tagged = tags.build({ castShadow: false });
  tagged.name = 'tyreRackTags';
  g.add(tagged);
  for (const s of stacks) if (s.tied) g.add(s.tied);

  // Shows that many of each size; the tags only ever say the size, so they are drawn once. A tied tag is on the bottom tyre, so it goes with it.
  g.userData.setCounts = (counts: Record<string, number | undefined>) => {
    for (const s of stacks) {
      s.mesh.count = Math.min(counts[tyrePart(s.b.size)] ?? 0, s.mesh.instanceMatrix.count);
      if (s.tied) s.tied.visible = s.mesh.count > 0;
    }
  };
  g.userData.sizes = Object.keys(TYRE_SIZES);
  g.userData.stacks = Object.fromEntries(stacks.map((s) => [tyrePart(s.b.size), s.mesh])); // each size's stack, for its glow and a tyre held (#2189)
  return g;
}
