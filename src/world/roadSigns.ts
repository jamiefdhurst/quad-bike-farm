// The road signs and small furniture of a country lane (#686): a kit for any road, not for one lane. Each `build...` makes one thing standing at the origin
// facing +z (a flat sign shows its face to +z and a plainer back to -z), on its own post, ready to be placed and turned. Textures are canvases with the real
// signs' shapes and colours, from the Traffic Signs Regulations and General Directions 2016: the white "PASSING PLACE" plate, the blue "Single track road with
// passing places", the national speed limit, the red warning triangles (warningFaces.ts), white chevrons on black, a ford's depth gauge, a fingerpost and a stile.

import * as THREE from 'three';
import { giveWayLetters, GIVE_WAY_SIGN } from './giveWayFace.ts';
import { GIVE_WAY_AHEAD, paintGiveWayAhead } from './giveWayAheadFace.ts';
import type { ForecourtFace } from './garageCorner.ts';
import { letterWords, NO_FOOTWAY_HIGH, NO_FOOTWAY_SIGN, plateLetters, TRIANGLE_FOOT, walkerOutlines, whiteTriangle } from './footwaySignFace.ts';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { timberTexture } from './kits/timber.ts';
import { cattleGridSignTexture, limitSignTexture } from './villageTextures.ts';
import { paintLimitDisc, type LimitFace } from './limitDiscs.ts';
import { paintFace, paintWords, plateOutline, wordsWide, type FaceText, type SignFace } from './directionFaces.ts';
import { CHEVRON_BOARD, paintChevrons, paintWarningFace, WARNING_TRIANGLE, warningHigh, warningPlate, type WarningKind } from './warningFaces.ts';
import { paletteMaterial } from './kits/palette.ts';
import type { Random } from '../core/saveData.ts';

function text(ctx: CanvasRenderingContext2D, lines: readonly string[], x: number, y: number, size: number, colour: string, gap = 1.15): void {
  ctx.fillStyle = colour;
  ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * gap));
}

const BLUE = '#0b5fa5';
const WHITE = '#f6f6f1';
const BLACK = '#111111';

/** Lines of words down a plate `w` wide, each with its middle on the plate's: what it says, how far up it stands and its strokes' width, m. */
const lined = (w: number, colour: string, lines: ReadonlyArray<readonly [string, number, number]>): FaceText[] =>
  lines.map(([words, y, sw]) => ({ text: words, x: w / 2 - (wordsWide(words) / 2) * sw, y, sw, colour }));
const plateFace = (id: string, w: number, h: number, ground: string, border: string, line: number, texts: FaceText[]): SignFace =>
  ({ id, w, h, end: null, ground, border, line, round: 0.035, texts, panels: [], arms: [] });

/** "PASSING PLACE", the regulations' diagram 822: a white plate 600 mm square in a black edge. */
export const PASSING_PLACE_FACE = plateFace('passingPlace', 0.6, 0.6, WHITE, BLACK, 0.015, lined(0.6, BLACK, [['PASSING', 0.313, 0.0142], ['PLACE', 0.207, 0.0142]]));
/** "Single track road with passing places", diagram 821: blue, its heading in letters 75 mm tall and the rest in 62.5. */
export const SINGLE_TRACK_FACE = plateFace('singleTrack', 0.63, 1.03, BLUE, WHITE, 0.014, lined(0.63, WHITE, [
  ['Single', 0.845, 0.01875], ['track', 0.685, 0.01875], ['road', 0.525, 0.01875], ['with', 0.377, 0.0156], ['passing', 0.243, 0.0156], ['places', 0.107, 0.0156],
]));

/** A plate's face as a picture its own shape. */
export function plateTexture(face: SignFace): THREE.CanvasTexture {
  const scale = 1024 / Math.max(face.w, face.h);
  return canvasTexture(Math.round(face.w * scale), Math.round(face.h * scale), (ctx) => paintFace(ctx, face, 0, 0, scale, 0));
}

/** The national speed limit: a white disc with a black band across it from edge to edge (limitDiscs.ts). */
export function nationalLimitTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w) => paintLimitDisc(ctx, w, 'national'));
}

/** A warning triangle's face with any plate's under it (warningFaces.ts), the triangle's own shape. */
export function warningTexture(kind: WarningKind): THREE.Texture {
  if (kind === 'cattleGrid') return cattleGridSignTexture();
  return canvasTexture(1024, Math.round((1024 * warningHigh(kind)) / WARNING_TRIANGLE.side), (ctx, w, h) => paintWarningFace(ctx, w, h, kind));
}

/** The white chevrons on black, pointing right (warningFaces.ts). */
export const chevronTexture = (): THREE.CanvasTexture => canvasTexture(1024, Math.round((1024 * CHEVRON_BOARD.high) / CHEVRON_BOARD.wide), paintChevrons);

/** A ford's depth gauge's board, m, its foot at nought: as the Traffic Signs Manual pictures one (chapter 4, figure 10-4), cut down to the depths this ford could reach. */
export const GAUGE_BOARD = { wide: 0.3, high: 1.25 };

/** The gauge's face: feet down the left and metres down the right, a mark at each half foot and each tenth of a metre, its foot nought. */
export function gaugeTexture(): THREE.CanvasTexture {
  const { wide, high } = GAUGE_BOARD;
  return canvasTexture(256, Math.round((256 * high) / wide), (ctx, w, h) => {
    const m = w / wide;
    const mark = (x: number, y: number, long: number, thick: number): void => ctx.fillRect(x * m, h - (y + thick / 2) * m, long * m, thick * m);
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = BLACK;
    mark(wide / 2 - 0.003, high / 2, 0.006, high);
    for (let half = 1; half <= 7; half++) mark(0, half * 0.1524, half % 2 ? 0.02 : 0.042, half % 2 ? 0.014 : 0.022);
    for (let tenth = 1; tenth <= 10; tenth++) mark(wide - (tenth === 10 ? 0.06 : 0.02), tenth / 10, tenth === 10 ? 0.06 : 0.02, tenth === 10 ? 0.022 : 0.014);
    const sw = 0.0095;
    const word = (t: string, x: number, y: number, size = sw): FaceText => ({ text: t, x, y, sw: size, colour: BLACK });
    paintWords(ctx, [
      word('Ft', 0.04, 1.14), word('M', 0.19, 1.14), ...['1', '2', '3'].map((t, i) => word(t, 0.06, (i + 1) * 0.3048 - 2.8 * sw)), word('0.5', 0.168, 0.5 - 2.4 * 0.0085, 0.0085), word('1', 0.18, 1 - 2.8 * sw),
    ], (x) => x * m, (y) => h - y * m, m);
    // The stream's green on what is mostly under it, paler up to where a spate reaches.
    const slime = ctx.createLinearGradient(0, h - 0.5 * m, 0, h);
    slime.addColorStop(0, 'rgba(72,84,44,0)');
    slime.addColorStop(0.55, 'rgba(72,84,44,0.22)');
    slime.addColorStop(1, 'rgba(58,66,36,0.6)');
    ctx.fillStyle = slime;
    ctx.fillRect(0, h - 0.5 * m, w, 0.5 * m);
  });
}

/** "GIVE WAY": a white inverted triangle with a thick red border, on a transparent square (the sign's face is the triangle only), GIVE larger than WAY (giveWayFace.ts, #1531). */
export function giveWayTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const tri = (inset: number, colour: string): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(inset, inset * 0.9 + 12);
      ctx.lineTo(w - inset, inset * 0.9 + 12);
      ctx.lineTo(w / 2, h - inset * 1.35 - 8);
      ctx.closePath();
      ctx.fill('evenodd');
    };
    tri(12, '#c01818');
    tri(80, '#f6f6f0');
    ctx.fillStyle = '#111';
    for (const { outlines } of giveWayLetters()) {
      ctx.beginPath();
      for (const points of outlines) {
        points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](w / 2 + (x / GIVE_WAY_SIGN.wide) * w, (y / GIVE_WAY_SIGN.high) * h));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
  });
}

/** A fingerpost arm: white-painted, black capitals, a pointed end. */
export function fingerpostTexture(lines: readonly string[]): THREE.CanvasTexture {
  return canvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f1efe6';
    ctx.fillRect(4, 4, w - 8, h - 8);
    text(ctx, lines, w * 0.46, h / 2, lines.length > 1 ? 30 : 40, '#111', 1.05);
  });
}

const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f92, roughness: 0.55, metalness: 0.5 });
const back = new THREE.MeshStandardMaterial({ color: 0x8e9396, roughness: 0.6, metalness: 0.3 });
/** A sign's printed face: its texture on a lightly sheened plate, every sign's the same. */
export const signFace = (map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.1, ...extra });

/** A downward-pointing triangle `w` wide and `h` tall, centred, facing +z. */
function triangleGeometry(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, h / 2, 0, w / 2, h / 2, 0, 0, -h / 2, 0], 3));
  g.setIndex([0, 2, 1]);
  g.computeVertexNormals();
  return g;
}

/** The "Give way" triangle, 0.9 m a side, point down, on a plain steel post up past its face (#1531). Its face is the red-bordered white triangle only, and the plate behind has its outline. */
export function buildGiveWaySign(): THREE.Group {
  giveWayFace ??= signFace(giveWayTexture(), { transparent: true, alphaTest: 0.5 });
  const g = new THREE.Group();
  const { wide, high } = GIVE_WAY_SIGN;
  const bottom = 1.2;
  const top = bottom + high;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), steel);
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), steel);
  cap.position.set(0, top + 0.02, -0.03);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), giveWayFace);
  face.position.set(0, bottom + high / 2, 0.012);
  const plate = new THREE.Mesh(triangleGeometry(wide * 0.97, high * 0.95), back);
  plate.position.set(0, bottom + high / 2, -0.005);
  plate.rotation.y = Math.PI;
  g.add(post, cap, face, plate);
  return g;
}
let giveWayFace: THREE.MeshStandardMaterial | null = null; // one for every give-way sign on the farm

/** A plate on a capped post, held by a channel across its back near each end, its foot `foot` m up and the post's top hidden behind it. */
function plateSign(face: SignFace, foot: number): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape(plateOutline(face).map(([x, y]) => new THREE.Vector2(x - face.w / 2, y)));
  const board = printedBoard(shape, signFace(plateTexture(face)), (x, y) => [x / face.w + 0.5, y / face.h]);
  board.position.set(0, foot, BOARD_BACK);
  g.add(...signPostParts(foot + face.h - 0.08), board);
  for (const t of [0.18, 0.82]) g.add(...channelAndClip(foot + face.h * t, face.w * 0.78));
  return g;
}
/** The "PASSING PLACE" plate, 0.6 m square. */
export const buildPassingPlaceSign = (): THREE.Group => plateSign(PASSING_PLACE_FACE, 1.5);
/** The blue "Single track road with passing places" plate. */
export const buildSingleTrackSign = (): THREE.Group => plateSign(SINGLE_TRACK_FACE, 1.2);

/**
 * A chevron board at a bend, its foot 1 m up as the manual has it, on a square post, which can't be knocked round to point the wrong way: one face along +z and
 * one along -z, both pointing the way the road goes. `turn` is 1 where that is to the right of who reads the +z face and -1 to their left.
 */
export function buildChevronBoard(turn = 1): THREE.Group {
  const g = new THREE.Group();
  const { wide, high } = CHEVRON_BOARD;
  const foot = 1;
  const half = 0.03;
  const top = foot + high - 0.06;
  const steelwork = paletteMaterial('galvanised');
  const post = new THREE.Mesh(new THREE.BoxGeometry(2 * half, top + 0.35, 2 * half), steelwork);
  post.name = 'signPost';
  post.position.y = (top - 0.35) / 2;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(2 * half + 0.012, 0.02, 2 * half + 0.012), steelwork);
  cap.position.y = top + 0.007;
  g.add(post, cap);
  const face = (chevronFace ??= signFace(chevronTexture(), { roughness: 0.85 }));
  for (const way of [1, -1]) {
    const side = new THREE.Group();
    side.rotation.y = way > 0 ? 0 : Math.PI;
    const right = way * turn > 0;
    const board = printedBoard(plateShape(wide, high, 0.01), face, (x, y) => [right ? x / wide + 0.5 : 0.5 - x / wide, y / high]);
    board.position.set(0, foot, half + 0.0195);
    side.add(board);
    for (const t of [0.22, 0.78]) {
      const channel = signChannel(wide * 0.9);
      channel.position.set(0, foot + high * t, half + 0.02);
      side.add(channel);
    }
    g.add(side);
  }
  return g;
}
let chevronFace: THREE.MeshStandardMaterial | null = null; // one for every chevron board

/**
 * A ford's depth gauge, standing in the stream at the road's edge: nought on its board, which is at the origin, is the stream's bed beside the road, so it reads the depth over the road. A timber post with a board
 * each way along the road, a metal cap, and a concrete foot `bed` m under nought, in the stream's bed. `random` is for the timber.
 */
export function buildDepthGauge(random: Random, bed = 0.1): THREE.Group {
  const g = new THREE.Group();
  const { wide, high } = GAUGE_BOARD;
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 100, 78]), roughness: 0.95 });
  const top = high - 0.05;
  const foot = -bed - 0.3;
  const post = new THREE.Mesh(worldBox(0.12, top - foot, 0.12, 1), wood);
  post.name = 'gaugePost';
  post.position.y = (top + foot) / 2;
  g.add(post);
  const face = new THREE.MeshStandardMaterial({ map: gaugeTexture(), roughness: 0.6 }); // a board on each side, as you read it from whichever way you come down to the water
  for (const yaw of [0, Math.PI]) {
    const side = new THREE.Group();
    side.rotation.y = yaw;
    const board = printedBoard(plateShape(wide, high, 0.03), face, (x, y) => [x / wide + 0.5, y / high], 0.008);
    board.position.set(0, 0, 0.0595); // half a millimetre into the post
    side.add(board);
    g.add(side);
  }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.118), steel);
  cap.position.y = top + 0.014;
  g.add(cap);
  const block = new THREE.Mesh(worldBox(0.4, 0.3, 0.4, 1), new THREE.MeshStandardMaterial({ color: 0x8b8b80, roughness: 1 }));
  block.name = 'gaugeFoot';
  block.position.y = -bed - 0.11; // its top 4 cm out of the bed
  g.add(block);
  return g;
}

/**
 * A fingerpost with several arms (#687), black and white as the real ones are: a white-painted post with a black-banded foot and a ball finial, and for each
 * `arms` entry `{ lines, yaw }` an arm 0.85 m long with its tip pointed, a black rim and the place and miles on both faces, pointing along `yaw` (the way
 * +x is turned by, about y) and each a hand's breadth below the one above. The post stands at the origin.
 */
export function buildFingerpostArms(random: Random, arms: readonly { lines?: readonly string[], yaw: number }[] = [{ lines: ['Kelby 4'], yaw: 0 }]): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xece9de, roughness: 0.9 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.85 });
  const post = new THREE.Mesh(worldBox(0.13, 2.3, 0.13, 1), paint);
  post.position.y = 0.95;
  g.add(post);
  const band = new THREE.Mesh(worldBox(0.145, 0.3, 0.145, 1), black); // the black foot, as the signs of a county's roads have
  band.position.y = -0.05;
  g.add(band);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), paint);
  ball.position.y = 2.18;
  g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.05, 10), black);
  cap.position.y = 2.1;
  g.add(cap);
  arms.forEach((a, i) => {
    const arm = new THREE.Group();
    arm.position.y = 1.8 - i * 0.28;
    arm.rotation.y = a.yaw;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.035), paint);
    board.position.x = 0.42;
    arm.add(board);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.222, 0.03), black);
    rim.position.x = 0.42;
    arm.add(rim);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 4), paint);
    tip.rotation.z = -Math.PI / 2;
    tip.rotation.x = Math.PI / 4;
    tip.scale.set(1, 1, 0.25);
    tip.position.x = 0.88;
    arm.add(tip);
    if (!a.lines) throw new TypeError('a fingerpost arm with no place on it'); // drawing its lines threw
    const tex = fingerpostTexture(a.lines);
    for (const side of [1, -1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.18), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      face.position.set(0.42, 0, side * 0.0195);
      if (side < 0) face.rotation.y = Math.PI;
      arm.add(face);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), steel);
    strap.position.x = 0;
    arm.add(strap);
    g.add(arm);
  });
  return g;
}

const STILE_TIMBER = [122, 104, 80]; // the stile's bare timber, a weathered grey-brown

/**
 * Draws from `random` the numbers `buildStile` draws (its timber's texture) and builds nothing, for a place a stile was taken from, so what a builder deals
 * after it stays where it was (Back Lane's footpath on the common, #1241).
 */
export function stileDraws(random: Random): void {
  timberTexture(random, 'bare', STILE_TIMBER).dispose();
}

/**
 * A timber stile in a hedge or wall, 1.1 m wide across the way through and 1.05 m to its top rail: two posts, two steps and a top rail, with the gap's
 * hedge either side left to the caller. It spans x, with the climb along z.
 */
export function buildStile(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', STILE_TIMBER), roughness: 0.95 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, rotZ = 0): THREE.Mesh => {
    const m = new THREE.Mesh(worldBox(w, h, d, 1), wood);
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    g.add(m);
    return m;
  };
  for (const x of [-0.55, 0.55]) add(0.12, 1.25, 0.12, x, 0.5, 0); // the posts, sunk a little
  add(1.2, 0.09, 0.1, 0, 1.0, 0.0); // the top rail
  add(1.0, 0.08, 0.3, 0, 0.42, 0.28); // the step up on the near side
  add(1.0, 0.08, 0.3, 0, 0.42, -0.28); // and down the far
  add(1.0, 0.07, 0.07, 0, 0.62, 0.0); // a middle rail so the gap under the top rail is closed
  return g;
}

/**
 * A ladder stile over a drystone wall `wallHeight` m high and `wallThick` m thick (#713): on each side a ladder of three wide treads between two slanting
 * rails, up to a plank platform across the wall's top, with an upright post each side of the platform and a handrail between them. It climbs along x and the
 * wall runs along z, the wall's middle at the origin and the ground at y 0 on both sides (the caller lifts it to the ground). A wall's own stones are the caller's.
 */
export function buildLadderStile(random: Random, wallHeight = 1.35, wallThick = 0.6): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [112, 96, 74]), roughness: 0.95 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, rotZ = 0): THREE.Mesh => {
    const m = new THREE.Mesh(worldBox(w, h, d, 1), wood);
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    g.add(m);
    return m;
  };
  const top = wallHeight + 0.08; // the platform's upper face
  const reach = 1.1; // m the ladder runs out from the wall's face
  const half = wallThick / 2;
  const width = 0.9; // across the way, along the wall
  for (const side of [-1, 1]) {
    const foot = side * (half + reach);
    const head = side * (half - 0.05);
    const len = Math.hypot(head - foot, top);
    const lean = Math.atan2(top, head - foot);
    for (const z of [-width / 2, width / 2]) add(len, 0.1, 0.06, (foot + head) / 2, top / 2 - 0.03, z, lean); // the rails
    for (const t of [0.22, 0.52, 0.82]) add(0.28, 0.05, width + 0.16, foot + (head - foot) * t, top * t + 0.02, 0); // the treads, a hand past the rails each side
  }
  add(wallThick + 0.7, 0.05, width, 0, top - 0.025, 0); // the platform, over the wall
  add(wallThick + 0.7, 0.04, 0.2, 0, top - 0.08, -width / 2 + 0.12); // a bearer under each edge, so it is not one slab
  add(wallThick + 0.7, 0.04, 0.2, 0, top - 0.08, width / 2 - 0.12);
  for (const z of [-width / 2 - 0.04, width / 2 + 0.04]) add(0.09, 1.3, 0.09, 0, top + 0.4, z); // the posts, down past the platform's underside
  add(0.08, 0.07, width + 0.2, 0, top + 0.98, 0); // the handrail
  add(0.06, 0.05, width + 0.14, 0, top + 0.62, 0); // and a lower one
  return g;
}

const ROOT3 = Math.sqrt(3);

/**
 * A warning triangle's board (#1472): an aluminium plate `side` m a side, point up, its corners rounded as the real plate's are, 4 mm thick, its foot's
 * middle at the origin. The face's texture is mapped corner to corner onto its front; its back and edge are plain galvanised.
 */
function warningTriangleBoard(face: THREE.MeshStandardMaterial, side: number, round = 0.02, depth = 0.004): THREE.Mesh {
  const rise = (side * ROOT3) / 2;
  const sharp = [new THREE.Vector2(0, rise), new THREE.Vector2(-side / 2, 0), new THREE.Vector2(side / 2, 0)];
  const shape = new THREE.Shape();
  sharp.forEach((p, i) => {
    const towards = (q: THREE.Vector2 | undefined): THREE.Vector2 => (q ?? p).clone().sub(p).normalize().multiplyScalar(round * ROOT3).add(p);
    const from = towards(sharp[(i + 2) % 3]);
    if (i === 0) shape.moveTo(from.x, from.y);
    else shape.lineTo(from.x, from.y);
    const to = towards(sharp[(i + 1) % 3]);
    shape.quadraticCurveTo(p.x, p.y, to.x, to.y);
  });
  shape.closePath();
  return printedBoard(shape, face, (x, y) => [(x + side / 2) / side, y / rise], depth);
}

/** A plate `wide` by `high` m with its corners rounded, its foot's middle at the origin. */
function plateShape(wide: number, high: number, r: number): THREE.Shape {
  const hw = wide / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, 0);
  shape.lineTo(hw - r, 0);
  shape.quadraticCurveTo(hw, 0, hw, r);
  shape.lineTo(hw, high - r);
  shape.quadraticCurveTo(hw, high, hw - r, high);
  shape.lineTo(-hw + r, high);
  shape.quadraticCurveTo(-hw, high, -hw, high - r);
  shape.lineTo(-hw, r);
  shape.quadraticCurveTo(-hw, 0, -hw + r, 0);
  return shape;
}

/** A sign's aluminium plate cut to `shape`, `depth` m thick, its front printed with `face` (where on its picture from the shape's x and y by `uvAt`), its back and edge plain galvanised. */
function printedBoard(shape: THREE.Shape, face: THREE.MeshStandardMaterial, uvAt: (x: number, y: number) => [number, number], depth = 0.004): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
  // The lids come first, back then front, then the edge: the front takes the face, the back and the edge the galvanised.
  const [lids, edge] = geo.groups;
  if (!lids || !edge) throw new TypeError('An extruded board has its lids and its edge');
  const half = lids.count / 2;
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = lids.start + half; i < lids.start + lids.count; i++) uv.setXY(i, ...uvAt(pos.getX(i), pos.getY(i)));
  geo.clearGroups();
  geo.addGroup(lids.start, half, 1);
  geo.addGroup(lids.start + half, half, 0);
  geo.addGroup(edge.start, edge.count, 1);
  const board = new THREE.Mesh(geo, [face, paletteMaterial('galvanised')]);
  board.name = 'signBoard';
  return board;
}

/** A galvanised channel across a sign's back, `long` m, open to the post: the C its clips hook into. Built along x, its closed side at z = 0. */
export function signChannel(long: number, tall = 0.035, deep = 0.02, thick = 0.004): THREE.Mesh {
  const c = new THREE.Shape();
  const pts: Array<[number, number]> = [[0, -tall / 2], [deep, -tall / 2], [deep, tall / 2], [0, tall / 2], [0, tall / 2 - thick], [deep - thick, tall / 2 - thick],
    [deep - thick, -tall / 2 + thick], [0, -tall / 2 + thick]];
  pts.forEach(([u, v], i) => (i === 0 ? c.moveTo(-u, v) : c.lineTo(-u, v)));
  c.closePath();
  const geo = new THREE.ExtrudeGeometry(c, { depth: long, bevelEnabled: false });
  geo.rotateY(Math.PI / 2); // the C's depth now along z, its length along x
  geo.translate(-long / 2, 0, -deep);
  const channel = new THREE.Mesh(geo, paletteMaterial('galvanised'));
  channel.name = 'signChannel';
  return channel;
}

const BOARD_BACK = 0.027; // m: a board's back: just clear of its post's front with the channel between

/** A sign's galvanised post and its cap, its top `top` m up, 3 cm behind the sign's middle. */
function signPostParts(top: number): THREE.Mesh[] {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), paletteMaterial('galvanised'));
  post.name = 'signPost';
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), paletteMaterial('galvanised'));
  cap.position.set(0, top + 0.012, -0.03); // over the post's top by 3 mm, so no light shows under it from behind
  return [post, cap];
}

/** A channel `long` m across a board's back `up` m high, into the board by half a millimetre, and the band round the post it hooks into. */
function channelAndClip(up: number, long: number): THREE.Mesh[] {
  const channel = signChannel(long);
  channel.position.set(0, up, BOARD_BACK + 0.0005);
  const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.026, 10), paletteMaterial('galvanised'));
  clip.name = 'signClip';
  clip.position.set(0, up, -0.03);
  return [channel, clip];
}

/**
 * The one builder for a warning triangle on its post (#1472, #1520, #1651): a board cut to the triangle and nothing behind it, and where the regulations give it
 * one a plate of its own under it, both clipped to a capped post whose top is hidden behind the triangle's point. `face` is the picture of both, the plate at its
 * foot; `foot` is how high the lowest of them is.
 */
function triangleSign(face: THREE.MeshStandardMaterial, { side, round }: { side: number, round: number }, plate: { wide: number, high: number, round: number, gap: number } | null, foot: number): THREE.Group {
  const g = new THREE.Group();
  const up = plate ? plate.high + plate.gap : 0; // the triangle's foot over the sign's
  const rise = (side * ROOT3) / 2;
  g.add(...signPostParts(foot + up + 0.52));
  const triangle = warningTriangleBoard(face, side, round);
  triangle.position.set(0, foot + up, BOARD_BACK);
  g.add(triangle);
  // Each channel shorter than the board is wide at its height, so none shows past the edge.
  const held: Array<[number, number]> = [[up + 0.12, 0.44], [up + 0.4, side - (2 * 0.43) / ROOT3 - 0.06]];
  if (plate) {
    const uv = triangle.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, (up + uv.getY(i) * rise) / (up + rise)); // the picture's upper part
    const board = printedBoard(plateShape(plate.wide, plate.high, plate.round), face, (x, y) => [(x + side / 2) / side, y / (up + rise)]);
    board.name = 'signPlate';
    board.position.set(0, foot, BOARD_BACK);
    g.add(board);
    held.unshift(...(plate.high > 0.2 ? [0.07, plate.high - 0.07] : [plate.high / 2]).map((y): [number, number] => [y, 0.56]));
  }
  for (const [y, long] of held) g.add(...channelAndClip(foot + y, long));
  return g;
}

/** Each warning's printed face, one shared by every sign that shows it. */
const warningPrints = new Map<WarningKind, THREE.MeshStandardMaterial>();

/** A warning sign of any kind (warningFaces.ts), its triangle 1.4 m up, or its plate. */
export function buildWarningSign(kind: WarningKind): THREE.Group {
  const face = warningPrints.get(kind) ?? signFace(warningTexture(kind));
  warningPrints.set(kind, face);
  return triangleSign(face, WARNING_TRIANGLE, warningPlate(kind), 1.4);
}

/** The give-way sign ahead of a line (giveWayAheadFace.ts), printed once for every one. */
let giveWayAheadPrint: THREE.MeshStandardMaterial | null = null;
export const giveWayAheadTexture = (): THREE.CanvasTexture => canvasTexture(1024, Math.round((1024 * GIVE_WAY_AHEAD.high) / GIVE_WAY_AHEAD.side), paintGiveWayAhead);

/** "Give way, 100 yds" (#1756): the triangle point down over its plate, both cut from sheet and clipped to one post, whose top is behind the triangle's wide end. */
export function buildGiveWayAheadSign(): THREE.Group {
  giveWayAheadPrint ??= signFace(giveWayAheadTexture());
  const { side, round, plate, foot: up, high } = GIVE_WAY_AHEAD;
  const foot = 1.4;
  const g = new THREE.Group();
  const triangle = warningTriangleBoard(giveWayAheadPrint, side, round);
  // Turned over about its middle, with its picture the upper part of the sign's the right way up.
  triangle.geometry.rotateZ(Math.PI).translate(0, high - up, 0);
  const uv = triangle.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), (up + (1 - uv.getY(i)) * (high - up)) / high);
  triangle.position.set(0, foot + up, BOARD_BACK);
  const board = printedBoard(plateShape(plate.wide, plate.high, plate.round), giveWayAheadPrint, (x, y) => [(x + side / 2) / side, y / high]);
  board.name = 'signPlate';
  board.position.set(0, foot, BOARD_BACK);
  g.add(...signPostParts(foot + high - 0.06), triangle, board);
  for (const [y, long] of [[0.07, 0.56], [plate.high - 0.07, 0.56], [up + 0.25, 0.2], [high - 0.14, 0.44]]) g.add(...channelAndClip(foot + y, long));
  return g;
}

/** The cattle grid warning (#1472): the triangle alone. The Moor's grids' and the drive's. */
export const buildCattleGridSign = (): THREE.Group => buildWarningSign('cattleGrid');

/** The face of the sign where a footway stops for `yards` (#1520, footwaySignFace.ts), the triangle over its plate in one picture. */
export function noFootwayTexture(yards: number): THREE.CanvasTexture {
  const { side, plate } = NO_FOOTWAY_SIGN;
  return canvasTexture(1024, Math.round((1024 * NO_FOOTWAY_HIGH) / side), (ctx, w, h) => {
    const [px, py] = [(x: number): number => w / 2 + (x / side) * w, (y: number): number => h - (y / NO_FOOTWAY_HIGH) * h];
    const fill = (colour: string, outlines: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (const points of outlines) {
        points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x), py(y)));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    };
    ctx.fillStyle = '#c4171d'; // the red runs out past the board's rounded corners
    ctx.fillRect(0, 0, w, py(TRIANGLE_FOOT - 0.01));
    fill('#fbfbf6', [whiteTriangle()]);
    for (const o of walkerOutlines()) fill('#121212', [o]);
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, py(TRIANGLE_FOOT - 0.01), w, h);
    const e = plate.edge;
    ctx.fillStyle = '#fbfbf6';
    ctx.beginPath();
    ctx.roundRect(px(-plate.wide / 2 + e), py(plate.high - e), ((plate.wide - 2 * e) / side) * w, ((plate.high - 2 * e) / NO_FOOTWAY_HIGH) * h, ((plate.round - e) / side) * w);
    ctx.fill();
    for (const { outlines } of plateLetters(yards)) fill('#121212', outlines);
  });
}

/** Each distance's face, one shared by every sign that shows it. */
const noFootwayFaces = new Map<number, THREE.MeshStandardMaterial>();

/**
 * "Pedestrians in road ahead" over "No footway for `yards` yds" (#1520): the cattle grid's triangle, a plate under it, both clipped to one capped post by channels
 * across their backs. The plate's foot is at 1.5 m and the post's top hidden behind the triangle's point.
 */
export function buildNoFootwaySign(yards: number): THREE.Group {
  const { side, round, plate, gap } = NO_FOOTWAY_SIGN;
  const face = noFootwayFaces.get(yards) ?? signFace(noFootwayTexture(yards));
  noFootwayFaces.set(yards, face);
  return triangleSign(face, { side, round }, { ...plate, gap }, 1.5);
}

/** The signs by the garage's way in and way out (#1533), m: the No Entry's disc across, the square plate's side (so either hides the other on the back of its post), its edge and corners, a capital on it, the lines its two words stand on, and how high the middle of either is. */
export const FORECOURT_SIGN = { disc: 0.45, plate: 0.46, edge: 0.012, round: 0.03, tall: 0.135, lines: [0.262, 0.068], at: 1.62 };
/** The faces in the order they stand in their one picture, a square each, and a plate's words. */
const FORECOURT_FACES: readonly ForecourtFace[] = ['noEntry', 'wayIn', 'wayOut'];
export const FORECOURT_WORDS = { wayIn: ['Way', 'In'], wayOut: ['Way', 'Out'] } as const;

/**
 * The faces of the garage's signs in one picture: the Traffic Signs Regulations' diagram 616, a red disc in a thin white edge with a white bar across it 0.85 by 0.2 of its
 * width, and "Way In" and "Way Out" in the footway sign's letters, black on white in a black edge.
 */
export function forecourtSignTexture(): THREE.CanvasTexture {
  return canvasTexture(1536, 512, (ctx, _w, s) => {
    ctx.fillStyle = '#fbfbf6'; // the white runs out past the disc's edge
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#c4171d';
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbfbf6';
    ctx.beginPath();
    ctx.roundRect(s * (0.5 - 0.4265), s * 0.4, s * 0.853, s * 0.2, s * 0.027);
    ctx.fill();
    const { plate, edge, round, tall, lines } = FORECOURT_SIGN;
    const m = s / plate; // pixels a metre
    for (const face of ['wayIn', 'wayOut'] as const) {
      const left = FORECOURT_FACES.indexOf(face) * s;
      ctx.fillStyle = '#121212';
      ctx.fillRect(left, 0, s, s);
      ctx.fillStyle = '#fbfbf6';
      ctx.beginPath();
      ctx.roundRect(left + edge * m, edge * m, s - 2 * edge * m, s - 2 * edge * m, (round - edge) * m);
      ctx.fill();
      ctx.fillStyle = '#121212';
      for (const { outlines } of FORECOURT_WORDS[face].flatMap((word, i) => letterWords(word, tall, lines[i]))) {
        ctx.beginPath();
        for (const points of outlines) {
          points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](left + s / 2 + x * m, s - y * m));
          ctx.closePath();
        }
        ctx.fill('evenodd');
      }
    }
  });
}

let forecourtFace: THREE.MeshStandardMaterial | null = null;

/** The post by one of the garage's two ways (#1533), its foot at the origin, with a small plate or No Entry disc clipped to it for each of `plates`, facing along its `yaw`. */
export function buildForecourtSign(plates: readonly { face: ForecourtFace, yaw: number }[]): THREE.Group {
  const g = new THREE.Group();
  const { disc, plate, round, at } = FORECOURT_SIGN;
  const steelwork = paletteMaterial('galvanised');
  const thick = 0.03;
  const top = at + disc / 2 - 0.05; // hidden behind them
  const post = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, top + 0.4, 8), steelwork);
  post.name = 'signPost';
  post.position.y = (top - 0.4) / 2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(thick + 0.006, thick + 0.006, 0.025, 8), steelwork);
  cap.position.y = top + 0.01;
  g.add(post, cap);
  forecourtFace ??= signFace(forecourtSignTexture());
  const clips = [-0.07, 0.07];
  for (const { face, yaw } of plates) {
    const side = new THREE.Group();
    side.rotation.y = yaw;
    const across = face === 'noEntry' ? disc : plate;
    const shape = face === 'noEntry'
      ? new THREE.Shape(Array.from({ length: 40 }, (_, i) => new THREE.Vector2(Math.sin((i / 20) * Math.PI) * (disc / 2), disc / 2 - Math.cos((i / 20) * Math.PI) * (disc / 2))))
      : plateShape(plate, plate, round);
    const board = printedBoard(shape, forecourtFace, (x, y) => [(FORECOURT_FACES.indexOf(face) + x / across + 0.5) / FORECOURT_FACES.length, y / across]);
    board.position.set(0, at - across / 2, thick + 0.022);
    side.add(board);
    for (const y of clips) {
      const channel = signChannel(across * 0.78);
      channel.position.set(0, at + y, thick + 0.0225);
      side.add(channel);
    }
    g.add(side);
  }
  for (const y of clips) {
    const clip = new THREE.Mesh(new THREE.CylinderGeometry(thick + 0.005, thick + 0.005, 0.026, 10), steelwork);
    clip.name = 'signClip';
    clip.position.y = at + y;
    g.add(clip);
  }
  return g;
}

const limitFaces = new Map<LimitFace, THREE.MeshStandardMaterial>();
/** A speed limit's printed face, one shared by every sign that shows it. */
function limitFace(face: LimitFace): THREE.MeshStandardMaterial {
  const made = limitFaces.get(face) ?? signFace(face === 'national' ? nationalLimitTexture() : limitSignTexture(face));
  limitFaces.set(face, made);
  return made;
}

/** A speed limit's disc (#1529): a round aluminium plate `across` m wide and 6 mm thick, its back at z = 0 and its face to +z, the back and the edge plain galvanised. */
function limitDisc(face: LimitFace, across: number): THREE.Mesh {
  const thick = 0.006;
  const geo = new THREE.CylinderGeometry(across / 2, across / 2, thick, 48).rotateX(Math.PI / 2).translate(0, 0, thick / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const [, front, rear] = geo.groups; // the edge comes first, then the lid that faces +z now, then the other
  if (!front || !rear || !geo.index) throw new TypeError('A disc has its edge and its two lids');
  // The picture goes over the front once; the back's galvanising is a metre to a tile, its water stains running down and no tile's edge across it.
  for (const [lid, tile] of [[front, across], [rear, 1]] as const) {
    for (let i = lid.start; i < lid.start + lid.count; i++) {
      const v = geo.index.getX(i);
      uv.setXY(v, pos.getX(v) / tile + 0.5, pos.getY(v) / tile + 0.5);
    }
  }
  const disc = new THREE.Mesh(geo, [paletteMaterial('galvanised'), limitFace(face), paletteMaterial('galvanised')]);
  disc.name = 'limitDisc';
  return disc;
}

/**
 * A limit sign's discs round a post `radius` m thick that stands at the origin, their middles at y = 0: `front` looking along +z and, if there is one, `back` along
 * -z. Each has two channels across its back, held to the post by the same two straps, so nothing comes through a face.
 */
export function limitDiscsOn(radius: number, front: LimitFace, back: LimitFace | null, across: number): THREE.Group {
  const g = new THREE.Group();
  const heights = [-across * 0.23, across * 0.23];
  for (const [face, yaw] of [[front, 0], [back, Math.PI]] as const) {
    if (face === null) continue;
    const side = new THREE.Group();
    side.rotation.y = yaw;
    const disc = limitDisc(face, across);
    disc.position.z = radius + 0.02;
    side.add(disc);
    for (const y of heights) {
      const channel = signChannel(2 * Math.sqrt((across / 2) ** 2 - (Math.abs(y) + 0.02) ** 2) - 0.08); // short of the disc's edge
      channel.position.set(0, y, radius + 0.0205);
      side.add(channel);
    }
    g.add(side);
  }
  for (const y of heights) {
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.005, radius + 0.005, 0.026, 8), paletteMaterial('galvanised'));
    strap.name = 'signStrap';
    strap.position.y = y;
    g.add(strap);
  }
  return g;
}

/** The national speed limit disc on its own, 0.6 m across with its foot at 1.5 m, on a capped post 3 cm behind the group's middle. */
export function buildNationalLimitSign(): THREE.Group {
  const g = new THREE.Group();
  const top = 2.05; // the post's, its cap hidden behind the disc
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), paletteMaterial('galvanised'));
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  g.add(post);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), paletteMaterial('galvanised'));
  cap.position.set(0, top + 0.012, -0.03);
  g.add(cap);
  const discs = limitDiscsOn(0.037, 'national', null, 0.6);
  discs.position.set(0, 1.8, -0.03);
  g.add(discs);
  return g;
}
