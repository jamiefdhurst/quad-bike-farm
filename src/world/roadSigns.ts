// The road signs and small furniture of a country lane (#686): a kit for any road, not for one lane. Each `build...` makes one thing standing at the origin
// facing +z (a flat sign shows its face to +z and a plainer back to -z), on its own post, ready to be placed and turned. Textures are canvases with the real
// signs' shapes and colours (British, 2026): white diamond "Passing place", blue "Single track road with passing places", the national speed limit, the red
// warning triangles, black-and-white chevrons, a ford's depth gauge, a fingerpost and a stile.

import * as THREE from 'three';
import { giveWayLetters, GIVE_WAY_SIGN } from './giveWayFace.ts';
import type { ForecourtFace } from './garageCorner.ts';
import { letterWords, NO_FOOTWAY_HIGH, NO_FOOTWAY_SIGN, plateLetters, TRIANGLE_FOOT, TRIANGLE_HIGH, walkerOutlines, whiteTriangle } from './footwaySignFace.ts';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { timberTexture } from './kits/timber.ts';
import { cattleGridSignTexture, limitSignTexture } from './villageTextures.ts';
import { paintLimitDisc, type LimitFace } from './limitDiscs.ts';
import { paletteMaterial } from './kits/palette.ts';
import type { Random } from '../core/saveData.ts';

/** A picture drawn on a sign's canvas, `w` by `h`. */
type SignDraw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function text(ctx: CanvasRenderingContext2D, lines: readonly string[], x: number, y: number, size: number, colour: string, gap = 1.15): void {
  ctx.fillStyle = colour;
  ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * gap));
}

/** A white diamond with a black rim and "PASSING PLACE" across it, on a transparent square. */
export function passingPlaceTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const diamond = (inset: number, colour: string): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(w / 2, inset);
      ctx.lineTo(w - inset, h / 2);
      ctx.lineTo(w / 2, h - inset);
      ctx.lineTo(inset, h / 2);
      ctx.closePath();
      ctx.fill();
    };
    diamond(4, '#111');
    diamond(14, '#f4f4ef');
    text(ctx, ['PASSING', 'PLACE'], w / 2, h / 2, 34, '#111');
  });
}

/** A blue rectangle with a white rim: "Single track road with passing places". */
export function singleTrackTexture(): THREE.CanvasTexture {
  return canvasTexture(384, 288, (ctx, w, h) => {
    ctx.fillStyle = '#9a9ea0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#12449b';
    ctx.fillRect(16, 16, w - 32, h - 32);
    text(ctx, ['SINGLE TRACK ROAD', 'WITH', 'PASSING PLACES'], w / 2, h / 2, 27, '#fff');
  });
}

/** The national speed limit: a white disc with a black band across it from edge to edge (limitDiscs.ts). */
export function nationalLimitTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w) => paintLimitDisc(ctx, w, 'national'));
}

/** A red-bordered warning triangle with `draw(ctx, w, h)` for its picture, and an optional plate of `plate` beneath. */
function warningTexture(draw: SignDraw, plate: string | null = null): THREE.CanvasTexture {
  return canvasTexture(256, plate ? 320 : 256, (ctx, w, h) => {
    ctx.fillStyle = '#9a9ea0';
    ctx.fillRect(0, 0, w, h);
    const tri = (inset: number, colour: string): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(w / 2, 6 + inset * 1.7);
      ctx.lineTo(w - 8 - inset * 1.5, 226 - inset * 0.55);
      ctx.lineTo(8 + inset * 1.5, 226 - inset * 0.55);
      ctx.closePath();
      ctx.fill();
    };
    tri(0, '#c4171d');
    tri(22, '#f4f4ef');
    ctx.save();
    draw(ctx, w, 230);
    ctx.restore();
    if (plate) {
      ctx.fillStyle = '#f4f4ef';
      ctx.fillRect(18, 240, w - 36, 64);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 240, w - 36, 64);
      text(ctx, [plate], w / 2, 273, 38, '#111');
    }
  });
}

/** "Series of bends": a triangle with a zig-zag line. */
export function bendsTexture(): THREE.CanvasTexture {
  return warningTexture((ctx, w) => {
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w / 2 + 4, 196);
    ctx.bezierCurveTo(w / 2 - 50, 170, w / 2 + 50, 130, w / 2 - 10, 100);
    ctx.bezierCurveTo(w / 2 - 36, 88, w / 2 - 20, 70, w / 2 - 6, 66);
    ctx.stroke();
  }, 'BENDS');
}

/** The ford warning: a triangle with a vehicle and a wavy line under it, "FORD" on a plate beneath. */
export function fordTexture(): THREE.CanvasTexture {
  return warningTexture((ctx, w) => {
    ctx.fillStyle = '#111';
    ctx.fillRect(w / 2 - 38, 128, 76, 26);
    ctx.fillRect(w / 2 - 22, 108, 40, 22);
    ctx.fillRect(w / 2 - 30, 150, 14, 12);
    ctx.fillRect(w / 2 + 18, 150, 14, 12);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 8;
    for (const y of [176, 194]) {
      ctx.beginPath();
      for (let x = w / 2 - 62; x <= w / 2 + 62; x += 4) ctx[x === w / 2 - 62 ? 'moveTo' : 'lineTo'](x, y + Math.sin((x - w / 2) / 8) * 5);
      ctx.stroke();
    }
  }, 'FORD');
}

/** A chevron board: a white rectangle with a heavy black chevron on it, pointing right. */
export function chevronTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4f4ef';
    ctx.fillRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.moveTo(60, 20);
    ctx.lineTo(120, 20);
    ctx.lineTo(196, h / 2);
    ctx.lineTo(120, h - 20);
    ctx.lineTo(60, h - 20);
    ctx.lineTo(136, h / 2);
    ctx.closePath();
    ctx.fill();
  });
}

/** A ford's depth gauge: a post painted in bands, a tick and a number at each tenth of a metre. */
export function gaugeTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4ef';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#f4f4ef' : '#111';
      ctx.fillRect(0, h - (i + 1) * 25.6, w * 0.45, 25.6);
    }
    ctx.fillStyle = '#111';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 1; i < 10; i += 2) ctx.fillText(String(i), w * 0.52, h - i * 25.6);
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

/**
 * A sign on a post: a face of `w` by `h` m, its bottom at `bottom` m, a steel post with a cap and a back plate that shows grey from behind, a rim round the
 * face, and `shape` 'rect' or 'diamond' (a square face turned 45 degrees, transparent corners). The face looks along +z; the post stands at the origin.
 * A face that more than one sign shows is handed in as its material.
 */
export function buildSignPost(texture: THREE.Texture | THREE.MeshStandardMaterial, w: number, h: number, { bottom = 1.5, shape = 'rect' }: { bottom?: number, shape?: string } = {}): THREE.Group {
  const g = new THREE.Group();
  const top = bottom + h;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), steel);
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  g.add(post);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), steel);
  cap.position.set(0, top + 0.02, -0.03);
  g.add(cap);
  const triangle = shape === 'triangle';
  const geo = new THREE.PlaneGeometry(w, h);
  const diamond = shape === 'diamond' || triangle;
  const face = new THREE.Mesh(geo, texture instanceof THREE.Material ? texture : signFace(texture, { transparent: diamond, alphaTest: diamond ? 0.5 : 0 }));
  face.position.set(0, bottom + h / 2, 0.012);
  g.add(face);
  // The back plate has the face's own outline: a diamond's is turned, so its corners do not show grey round the white.
  const plate = new THREE.Mesh(shape === 'diamond' ? new THREE.CircleGeometry(w * 0.5, 4) : triangle ? triangleGeometry(w * 0.97, h * 0.95) : geo, back);
  plate.position.set(0, bottom + h / 2, -0.005);
  plate.rotation.y = Math.PI;
  g.add(plate);
  if (shape === 'rect') {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.018), steel);
    rim.position.set(0, bottom + h / 2, 0);
    g.add(rim);
  }
  return g;
}

/** A downward-pointing triangle `w` wide and `h` tall, centred, facing +z. */
function triangleGeometry(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, h / 2, 0, w / 2, h / 2, 0, 0, -h / 2, 0], 3));
  g.setIndex([0, 2, 1]);
  g.computeVertexNormals();
  return g;
}

/** The "Give way" triangle, 0.9 m a side, point down, on a post. Its face is the red-bordered white triangle only (the plate behind has its outline). */
export function buildGiveWaySign(): THREE.Group {
  giveWayFace ??= signFace(giveWayTexture(), { transparent: true, alphaTest: 0.5 });
  return buildSignPost(giveWayFace, GIVE_WAY_SIGN.wide, GIVE_WAY_SIGN.high, { bottom: 1.2, shape: 'triangle' });
}
let giveWayFace: THREE.MeshStandardMaterial | null = null; // one for every give-way sign on the farm
/** The "Passing place" diamond, 0.6 m square on a post at 1.7 m. */
export const buildPassingPlaceSign = (): THREE.Group => buildSignPost(passingPlaceTexture(), 0.62, 0.62, { bottom: 1.5, shape: 'diamond' });
/** The blue "Single track road with passing places" board, 0.9 by 0.68 m. */
export const buildSingleTrackSign = (): THREE.Group => buildSignPost(singleTrackTexture(), 0.9, 0.68, { bottom: 1.35 });
/** The bends triangle with its plate, 0.75 m wide. */
export const buildBendsSign = (): THREE.Group => buildSignPost(bendsTexture(), 0.75, 0.94, { bottom: 1.3 });
/** The ford triangle with its plate. */
export const buildFordSign = (): THREE.Group => buildSignPost(fordTexture(), 0.75, 0.94, { bottom: 1.3 });
/** A chevron board, 0.9 by 0.56 m, on a post at 1.0 m. */
export const buildChevronBoard = (): THREE.Group => buildSignPost(chevronTexture(), 0.9, 0.56, { bottom: 1.0 });

/**
 * A ford's depth gauge: a timber post with a painted board down it, to 1 m, a metal cap, and a concrete foot. It stands at the ford's edge, the numbers facing along
 * the road. `random` is for the timber.
 */
export function buildDepthGauge(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 100, 78]), roughness: 0.95 });
  const post = new THREE.Mesh(worldBox(0.14, 1.5, 0.14, 1), wood);
  post.position.y = 0.55;
  g.add(post);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.012), new THREE.MeshStandardMaterial({ map: gaugeTexture(), roughness: 0.6 }));
  board.position.set(0, 0.5, 0.078);
  g.add(board);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.18), steel);
  cap.position.y = 1.32;
  g.add(cap);
  const foot = new THREE.Mesh(worldBox(0.4, 0.14, 0.4, 1), new THREE.MeshStandardMaterial({ color: 0x9b9a94, roughness: 1 }));
  foot.position.y = -0.04;
  g.add(foot);
  return g;
}

/**
 * A fingerpost: a white-painted timber post with a ball finial and one arm pointing along +x, "Public footpath" and the place on it. The arm is cut to a point
 * at its end and has a rim, and it is fixed to the post with a strap.
 */
export function buildFingerpost(random: Random, lines: readonly string[] = ['Public footpath', 'Upper Thornby 1']): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xece9de, roughness: 0.9 });
  const post = new THREE.Mesh(worldBox(0.13, 2.2, 0.13, 1), paint);
  post.position.y = 0.9;
  g.add(post);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), paint);
  ball.position.y = 2.08;
  g.add(ball);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.035), new THREE.MeshStandardMaterial({ map: fingerpostTexture(lines), roughness: 0.8 }));
  arm.position.set(0.42, 1.75, 0.09);
  g.add(arm);
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 4), paint);
  point.rotation.z = -Math.PI / 2;
  point.rotation.x = Math.PI / 4;
  point.scale.set(1, 1, 0.25);
  point.position.set(0.88, 1.75, 0.09);
  g.add(point);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.03), steel);
  strap.position.set(0.0, 1.75, 0.085);
  g.add(strap);
  const foot = new THREE.Mesh(worldBox(0.3, 0.1, 0.3, 1), new THREE.MeshStandardMaterial({ color: 0x9b9a94, roughness: 1 }));
  foot.position.y = -0.1;
  g.add(foot);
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

/** "SHEEP ON ROAD": a red-bordered triangle with a ewe in black, over a white plate in a black border, the cattle grid sign's size. */
export function sheepSignTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#9a9ea0';
    ctx.fillRect(0, 0, w, h);
    const tri = (inset: number, colour: string): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(w / 2, 6 + inset * 1.7);
      ctx.lineTo(w - 8 - inset * 1.5, 226 - inset * 0.55);
      ctx.lineTo(8 + inset * 1.5, 226 - inset * 0.55);
      ctx.closePath();
      ctx.fill();
    };
    tri(0, '#c4171d');
    tri(20, '#fff');
    // The ewe: a fleecy body, a head with an ear, four thin legs and a tail.
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(122, 148, 44, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(160, 124, 26, 24);
    ctx.beginPath();
    ctx.ellipse(184, 134, 15, 11, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(166, 114, 6, 12);
    for (const lx of [96, 110, 138, 150]) ctx.fillRect(lx, 164, 5, 28);
    ctx.fillRect(74, 138, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(18, 240, w - 36, 64);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 240, w - 36, 64);
    text(ctx, ['SHEEP', 'ON ROAD'], w / 2, 272, 26, '#111', 1.05);
  });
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

/**
 * The cattle grid warning (#1472): the standard triangle alone, point up, 750 mm a side, with no plate, on a galvanised board clipped to its post by two
 * channels across its back. The post stands as buildSignPost stood it (3 cm behind the group's middle, its top at 1.92 m), and the board's foot is
 * high enough that the post's cap is hidden behind the board's point.
 */
export function buildCattleGridSign(): THREE.Group {
  const g = new THREE.Group();
  const side = 0.75;
  const top = 1.92;
  const foot = 1.4;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), paletteMaterial('galvanised'));
  post.name = 'signPost';
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  g.add(post);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), paletteMaterial('galvanised'));
  cap.position.set(0, top + 0.012, -0.03); // over the post's top by 3 mm, so no light shows under it from behind
  g.add(cap);
  const back = 0.027; // the board's back: just clear of the post's front with the channel between
  const board = warningTriangleBoard(signFace(cattleGridSignTexture()), side);
  board.position.set(0, foot, back);
  g.add(board);
  for (const up of [0.12, 0.4]) {
    // Each channel shorter than the board is wide at its height, so none shows past the edge; a band round the post hooks into it.
    const channel = signChannel(Math.min(0.44, side - (2 * (up + 0.03)) / ROOT3 - 0.06));
    channel.position.set(0, foot + up, back + 0.0005); // into the board by half a millimetre, its inside face clear of the board's back
    g.add(channel);
    const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.026, 10), paletteMaterial('galvanised'));
    clip.name = 'signClip';
    clip.position.set(0, foot + up, -0.03);
    g.add(clip);
  }
  return g;
}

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
  const g = new THREE.Group();
  const { side, round, plate } = NO_FOOTWAY_SIGN;
  const foot = 1.5;
  const top = foot + TRIANGLE_FOOT + 0.52;
  const steelwork = paletteMaterial('galvanised');
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, top + 0.3, 8), steelwork);
  post.name = 'signPost';
  post.position.set(0, (top + 0.3) / 2 - 0.3, -0.03);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), steelwork);
  cap.position.set(0, top + 0.012, -0.03);
  g.add(post, cap);
  const face = noFootwayFaces.get(yards) ?? signFace(noFootwayTexture(yards));
  noFootwayFaces.set(yards, face);
  const back = 0.027; // the boards' backs: just clear of the post's front with the channels between
  const triangle = warningTriangleBoard(face, side, round);
  const uv = triangle.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, (TRIANGLE_FOOT + uv.getY(i) * TRIANGLE_HIGH) / NO_FOOTWAY_HIGH); // the picture's upper part
  triangle.position.set(0, foot + TRIANGLE_FOOT, back);
  const h = plate.high;
  const board = printedBoard(plateShape(plate.wide, h, plate.round), face, (x, y) => [(x + side / 2) / side, y / NO_FOOTWAY_HIGH]);
  board.position.set(0, foot, back);
  g.add(triangle, board);
  for (const [up, long] of [[0.07, 0.56], [h - 0.07, 0.56], [TRIANGLE_FOOT + 0.12, 0.44], [TRIANGLE_FOOT + 0.4, side - (2 * 0.43) / ROOT3 - 0.06]]) {
    const channel = signChannel(long);
    channel.position.set(0, foot + up, back + 0.0005);
    const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.026, 10), steelwork);
    clip.name = 'signClip';
    clip.position.set(0, foot + up, -0.03);
    g.add(channel, clip);
  }
  return g;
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

/** The "Sheep on road" warning on a post, the same size. */
export const buildSheepSign = (): THREE.Group => buildSignPost(sheepSignTexture(), 0.78, 0.97, { bottom: 0.95 });
