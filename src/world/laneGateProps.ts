// Back Lane's field gates (#1747): a five-bar timber gate hung open on two squared posts, with what a gate in use has about it, and the mud wheels carry out through
// it on to the tarmac. One design for all five, built from shared materials, with small differences dealt to each from a stream of its own. The ground they
// stand on, graded and worn, is laneGateways.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addPieces, chamferedPostGeometry, gateCatchPieces, gateHookPieces, gateLeafPieces, twineTie, type GatePiece } from './kits/gates.ts';
import { HINGE_OFF, LATCH_GAP } from './gates.ts';
import { linkChainGeometry } from './kits/linkChain.ts';
import { chippingGeometry, fieldStoneMaterial, rockGeometry, weedMaterial, weedModel } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { shadedTimberMaterial } from './kits/timber.ts';
import { Parts, tinted } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { LANE_POSTS } from './lanePlaces.ts';
import { GATE_HALF, type Road } from './roads.ts';
import { roadStrip, type RoadRun } from './roadMesh.ts';
import { signFace } from './roadSigns.ts';
import { canvasTexture } from './outbuildingProps.ts';
import type { Random } from '../core/saveData.ts';

const TAU = Math.PI * 2;
/** Radians a leaf stands open from shut, back into the field. */
export const LEAF_OPEN = 1.35;
/** m the leaf's lowest point is hung clear of the highest ground under it, as it stands. */
export const LEAF_CLEAR = 0.08;
/** m along the gate, from its middle, that each post stands: the one it hangs on and the one it shuts to. */
const POST_AT = GATE_HALF - 0.1;
/** The gates with baler twine round the latch post, the rest having lost theirs. */
const TWINED = ['wood', 'hill', 'moor'];

/** What every one of the gates is made of, one material each however many there are. */
export interface LaneGateMaterials { timber: THREE.Material; iron: THREE.Material; twine: THREE.Material; stone: THREE.Material; weeds: THREE.Material }
export const laneGateMaterials = (): LaneGateMaterials => ({
  timber: shadedTimberMaterial(streamFor('laneGateTimber'), [150, 138, 120]),
  iron: paletteMaterial('rust', { colour: 0x75665e }), // wrought iron gone brown in the weather
  twine: paletteMaterial('plastic', { colour: 0xd0752e, wear: 0.4 }),
  stone: fieldStoneMaterial(),
  weeds: weedMaterial('nettle'),
});

/** A gate to build: which one, the side of the road it is on (the way its leaf opens) and the ground as drawn at a point of its own frame, in metres over its origin. */
export interface LaneGateSpec { id: string; side: number; ground(x: number, z: number): number }

/** How far up a post each length of it stands, m from the ground (short at the foot, where it goes from wet to dry), and its height out of it. */
const POST_LENGTHS = [-0.5, 0, 0.12, 0.35, 0.8];
const POST_TALL = 1.6;

/** A squared post: its width, its height out of the ground, its cap's, how far up each length of it starts, and its shade at a height, in linear colour over the timber's. */
export interface WeatheredPost { wide: number; tall: number; cap: number; lengths: readonly number[]; shade(y: number): readonly number[] }

/** A squared post, its edges chamfered and its top cut to four slopes to shed the wet. Its vertices carry its wear, by how high up it they are. */
export function weatheredPost({ wide: w, tall, cap, lengths: starts, shade }: WeatheredPost): THREE.BufferGeometry {
  const lengths = starts.map((y, i) => {
    const geo = chamferedPostGeometry(w, (starts[i + 1] ?? tall) - y, 0.022 * Math.min(1, w / 0.2), 1);
    const uv = geo.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + y);
    return geo.translate(0, y, 0);
  });
  const top = new THREE.ConeGeometry(w * 0.7, cap, 4, 1).toNonIndexed().rotateY(Math.PI / 4).translate(0, tall + cap / 2 - 0.002, 0); // its foot a little inside the post's edges
  const geo = mergeGeometries([...lengths.map((g) => (g.index ? g.toNonIndexed() : g)), top]);
  const at = geo.getAttribute('position');
  const colour = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) colour.set(shade(at.getY(i)), i * 3);
  return geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

/** A gatepost's shade: black with damp at the ground, green above that, and grey up to a bleached top. */
const postShade = (y: number): readonly number[] => (y < 0.06 ? [0.26, 0.25, 0.19] : y < 0.2 ? [0.36, 0.42, 0.27] : y < 0.5 ? [0.5, 0.58, 0.39] : y < 1 ? [0.7, 0.72, 0.62] : [0.86, 0.85, 0.82]);
const postGeometry = (): THREE.BufferGeometry => weatheredPost({
  wide: 2 * LANE_POSTS.gate, tall: POST_TALL, cap: 0.07, lengths: POST_LENGTHS,
  shade: postShade,
});

/** The big post a pair of steel leaves hangs on (props.ts): 0.3 m square, standing 1.8 m out of the ground and 0.3 m into it. */
export const fieldGatepost = (): THREE.BufferGeometry => weatheredPost({ wide: 0.3, tall: 1.75, cap: 0.052, lengths: [-0.3, ...POST_LENGTHS.slice(1)], shade: postShade });

/** The leaf's boards, each cut from its own part of the timber and weathered its own shade. */
function weathered(pieces: GatePiece[], random: Random): GatePiece[] {
  for (const p of pieces) {
    if (p.role !== 'wood') continue;
    const uv = p.geo.getAttribute('uv');
    const [du, dv] = [random(), random()];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    const v = 0.78 + random() * 0.24;
    const green = random() < 0.35 ? 0.07 : 0;
    tinted(p.geo, v * (1 - green), v, v * (0.95 - green));
  }
  return pieces;
}

/** A cut stick from `a` along `dir`, its bark dark and its cut end pale. */
function stick(a: THREE.Vector3, dir: THREE.Vector3, long: number, r: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(r * 0.9, r, long, 6);
  tinted(geo, 0.4, 0.34, 0.27);
  const colour = geo.getAttribute('color');
  const normal = geo.getAttribute('normal');
  for (let i = 0; i < colour.count; i++) if (normal.getY(i) > 0.9) colour.setXYZ(i, 1.5, 1.3, 0.95);
  const way = dir.clone().normalize();
  return geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way)).translate(...a.clone().addScaledVector(way, long / 2).toArray());
}

/**
 * The field stone a gate is wedged with, `up` m of it out of the ground at its origin: a rough slab out of a wall, each gate's its own, sunk a third in the mud and
 * plastered with it at the foot.
 */
function wedgeStone(id: string, up: number): THREE.BufferGeometry {
  const random = streamFor(`laneGateWedge:${id}`);
  const geo = rockGeometry(random, 1, 'slab').rotateY(random() < 0.5 ? 0 : Math.PI).center().toNonIndexed(); // broken faces, not worn round
  geo.computeBoundingBox();
  const size = (geo.boundingBox ?? new THREE.Box3()).getSize(new THREE.Vector3());
  const sunk = up * (0.45 + random() * 0.2);
  const long = 0.48 + random() * 0.14;
  const deep = 0.32 + random() * 0.06;
  geo.scale(long / size.x, (up + sunk) / size.y, deep / size.z).rotateY((random() - 0.5) * 0.3).rotateX((random() - 0.5) * 0.16).translate(0, (up - sunk) / 2, 0).computeVertexNormals();
  const at = geo.getAttribute('position');
  const colour = geo.getAttribute('color');
  for (let i = 0; i < at.count; i++) {
    const mud = Math.min(1, Math.max(0, 1.1 - at.getY(i) / (up * 0.55))); // all mud where it goes in, none by half way up
    colour.setXYZ(i, colour.getX(i) * (0.8 - 0.38 * mud), colour.getY(i) * (0.78 - 0.44 * mud), colour.getZ(i) * (0.73 - 0.47 * mud));
  }
  return geo;
}

/**
 * One gate, its origin on the ground in the middle of its opening on the hedge's line, its length along z and the field at +x on side 1. The leaf hangs at z -2 on two
 * straps, latch end a few centimetres down with its years, standing open clear of the ground all along (`LEAF_CLEAR`).
 */
export function buildLaneGate({ id, side, ground }: LaneGateSpec, mats: LaneGateMaterials): THREE.Group {
  const random = streamFor(`laneGate:${id}`);
  const { timber, iron } = mats;
  const gate = new THREE.Group();
  gate.name = 'laneGate';
  const put = (o: THREE.Object3D, name: string): void => {
    o.name = name;
    gate.add(o);
  };

  // The posts, each leaning a little its own way across the gate, never along it, so the leaf still meets the one it shuts to.
  const posts = new Parts();
  for (const end of [-1, 1]) {
    const lean = (random() - 0.5) * 0.03;
    posts.add(timber, postGeometry(), 0, ground(0, end * POST_AT), end * POST_AT, 0, 0, lean);
  }
  // The hedge cut back round the hinge post, so the leaf swings: stubs standing out of its end, and what was cut let lie.
  for (let i = 0; i < 16; i++) {
    const x = (i % 2 ? 1 : -1) * (LANE_POSTS.gate + 0.05 + random() * 0.45);
    const from = new THREE.Vector3(x, ground(x, -POST_AT - 0.5) + 0.35 + random() * 1.15, -POST_AT - 0.42);
    posts.add(timber, stick(from, new THREE.Vector3((random() - 0.5) * 0.5, 0.1 + random() * 0.4, 1), 0.36 + random() * 0.2, 0.008 + random() * 0.01));
  }
  for (let i = 0; i < 5; i++) {
    const [x, z, a] = [side * (0.5 + random() * 0.7), -POST_AT - 0.3 + random() * 0.5, random() * TAU];
    const r = 0.007 + random() * 0.007;
    posts.add(timber, stick(new THREE.Vector3(x, ground(x, z) + r, z), new THREE.Vector3(Math.cos(a), 0.03, Math.sin(a)), 0.25 + random() * 0.35, r));
  }
  put(posts.build(), 'gatepost');

  // The leaf, the length that shuts to the far post, sheared down to its latch end so its stiles are still plumb.
  const hinge = -POST_AT + LANE_POSTS.gate + HINGE_OFF;
  const reach = POST_AT - LANE_POSTS.gate - LATCH_GAP - hinge;
  const sag = 0.008 + random() * 0.008;
  const open = side * (LEAF_OPEN + (random() - 0.5) * 0.12);
  const drop = (pieces: GatePiece[]): GatePiece[] => {
    for (const { geo } of pieces) geo.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, -sag)).computeVertexNormals();
    return pieces;
  };
  const leaf = addPieces(new Parts(), { wood: timber, iron }, drop(weathered(gateLeafPieces('five-bar', reach, { latch: -side }), random))).build();
  const at = (along: number): [number, number] => [Math.sin(open) * along, hinge + Math.cos(open) * along];
  let hung = -Infinity;
  for (let d = 0; d <= reach + 0.01; d += 0.1) hung = Math.max(hung, ground(...at(d)) + sag * d + LEAF_CLEAR);
  const pivot = new THREE.Group();
  pivot.position.set(0, hung, hinge);
  const swing = new THREE.Group();
  swing.rotation.y = open;
  leaf.name = 'gateLeaf';
  swing.add(leaf);
  pivot.add(swing);
  gate.add(pivot);

  // The posts' irons, about the shutting post: its catch, down where the latch has sagged to, a hank of chain on a nail from before it, and the hooks on the other.
  const irons = addPieces(new Parts(), { iron }, gateCatchPieces('five-bar', { post: LANE_POSTS.gate, side: -side }), 0, -sag * reach);
  addPieces(irons, { iron }, gateHookPieces('five-bar', HINGE_OFF), 0, 0, hinge - POST_AT);
  const y = 1.3 + random() * 0.06;
  const nail = -side * (LANE_POSTS.gate + 0.012); // on the post's face towards the lane, the chain that went round the two of them before the latch hung up on it
  const loop = [[0, 0], [-0.03, -0.2], [-0.02, -0.4], [0.02, -0.46], [0.05, -0.38], [0.045, -0.18], [0.008, 0.004], [0.075, -0.16], [0.085, -0.3]];
  const chain = linkChainGeometry(loop.map(([z = 0, up = 0], i) => new THREE.Vector3(nail - side * 0.004 * Math.min(i, 3), y + up, z + 0.01)), { link: 0.034, wire: 0.007 });
  chain.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(chain.getAttribute('position').count * 2), 2));
  irons.add(iron, chain);
  irons.add(iron, new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8).rotateZ(Math.PI / 2), nail - side * 0.01, y + 0.006, 0.01);
  const caught = irons.build();
  caught.position.set(0, hung, POST_AT);
  put(caught, 'gateCatch');

  if (TWINED.includes(id)) {
    const twine = new Parts();
    twineTie(twine, mats.twine, 0, ground(0, POST_AT) + 0.72, POST_AT, 2 * LANE_POSTS.gate + 0.012, 2 * LANE_POSTS.gate + 0.012);
    put(twine.build(), 'gateTwine');
  }

  // The stone that holds it open, against the latch end's foot on the side it would swing to, and the loose ones trodden about the gateway.
  const stones: THREE.BufferGeometry[] = [];
  const [tx, tz] = at(reach - 0.12);
  const [wx, wz] = [tx, tz + 0.08];
  const big = (hung - sag * reach - ground(wx, wz) + 0.13) / 1.6; // half its height: a third of it in the ground, and its top well over the foot of the leaf
  random(); // the turn of the smooth one that was here, still dealt so the rest stay where they were
  stones.push(wedgeStone(id, 1.5 * big).rotateY(Math.PI / 2 - open).translate(wx, ground(wx, wz), wz));
  for (let i = 0; i < 170; i++) {
    const out = -2.4 + random() * 7;
    const z = (random() + random() - 1) * (POST_AT - 0.35 + (out < 0 ? 0.5 : 0));
    const size = 0.014 + random() ** 2.5 * 0.05;
    const shade = 0.42 + random() * 0.36; // trodden in, so mud-stained
    const chip = chippingGeometry().scale(size, size * 0.6, size * (0.6 + random() * 0.4)).rotateY(random() * TAU).translate(side * out, ground(side * out, z) + size * 0.18, z);
    stones.push(tinted(chip, shade, shade * 0.92, shade * 0.8));
  }
  put(new THREE.Mesh(mergeGeometries(stones.map((g) => (g.index ? g.toNonIndexed() : g))), mats.stone), 'gateStones');

  // Nettles at the foot of each post, tall on the hedge's side where nothing treads, with a little grass.
  const weeds: THREE.BufferGeometry[] = [];
  for (const end of [-1, 1]) {
    // By the post's corners on the lane's side and the field's, out of the leaf's way, and back along the hedge.
    for (const [x, z, kind, s] of [
      [-side * 0.28, -0.02, 'nettle', 1.35], [-side * 0.42, 0.2, 'nettle', 1.5], [-side * 0.62, 0.02, 'nettle', 1], [side * 0.3, 0.16, 'nettle', 1.35], [side * 0.5, 0.3, 'nettle', 1.1],
      [-side * 0.16, -0.16, 'grass', 0.7], [side * 0.18, 0.02, 'grass', 0.6], [-side * 0.5, -0.2, 'grass', 0.8],
    ] as const) {
      const [wx2, wz2] = [x + (random() - 0.5) * 0.1, end * (POST_AT + z + (random() - 0.5) * 0.08)];
      const size = s * (0.85 + random() * 0.3);
      weeds.push(weedModel(kind, random, { light: true }).scale(size, size, size).rotateY(random() * TAU).translate(wx2, ground(wx2, wz2) - 0.03, wz2));
    }
  }
  // And grass hanging on along the edge of the worn ground, out into the field on both sides of it and back towards the tarmac.
  for (let i = 0; i < 26; i++) {
    const out = i % 3 ? 0.9 + random() * 6.5 : -0.6 - random() * 1.5;
    const z = (i % 2 ? 1 : -1) * (out > 0 ? GATE_HALF - 0.1 - out * 0.06 + random() * 0.6 : GATE_HALF + 0.3 - out * 0.35 + random() * 0.4);
    const size = 0.35 + random() * 0.4;
    weeds.push(weedModel('grass', random, { light: true }).scale(size, size, size).rotateY(random() * TAU).translate(side * out, ground(side * out, z) - 0.02, z));
  }
  put(new THREE.Mesh(mergeGeometries(weeds.map((g) => (g.index ? g.toNonIndexed() : g))), mats.weeds), 'gateNettles');
  return gate;
}

/** The mud carried out on to the tarmac, in metres: how long the patch is along the lane, its middle at the gate, and how far out over the verge's edge it starts. */
export const GATE_MUD = { long: 20, over: 0.5 };
const MUD_WHEELS = [-0.82, 0.82]; // m either side of a tractor's or a quad's middle

/**
 * Draws the mud on the tarmac outside a gate (#1747), a canvas `w` by `h` of `wide` metres across the lane (the gate's side at the left) by `GATE_MUD.long` along it: a smear
 * where the wheels come off the verge, then the tread of each tyre swinging round on to the lane both ways, its bars printed close and then few, with clods and grit flung
 * about them. All of it is there or not there, so it thins by there being less of it.
 */
export function paintGatewayMud(ctx: CanvasRenderingContext2D, w: number, h: number, wide: number, random: Random): void {
  const s = h / GATE_MUD.long;
  const mid = GATE_MUD.long / 2;
  const tones = ['#4f4031', '#45372a', '#5a4935', '#4a3b2b'];
  const tone = (): string => tones[Math.floor(random() * tones.length)] ?? '#5b4731';
  ctx.clearRect(0, 0, w, h);
  const clod = (x: number, y: number, r: number): void => {
    ctx.fillStyle = tone();
    ctx.beginPath();
    const n = 7;
    const turn = random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU;
      const q = r * (0.6 + random() * 0.6);
      ctx.lineTo((x + Math.cos(a) * q) * s, (y + Math.sin(a) * q) * s);
    }
    ctx.closePath();
    ctx.fill();
  };
  // Where they come off the verge: thick at the edge and broken into clods within a metre.
  for (let i = 0; i < 5200; i++) {
    const x = GATE_MUD.over + (random() < 0.8 ? random() ** 2.4 * 1.6 : -(random() ** 1.3) * GATE_MUD.over * 0.85); // thickest along the tarmac's edge, thinning back over the verge as well
    const spread = 1.9 + x * 1.1;
    clod(x, mid + (random() + random() - 1) * spread, (0.012 + random() ** 3 * 0.09) * Math.max(0.3, 1 - x * 0.4));
  }
  // Each tyre's print, out from the gate and round on to the lane, each way, and each way twice as no two go quite the same.
  const middle = GATE_MUD.over + (wide - GATE_MUD.over) / 2;
  for (const dir of [-1, 1]) {
    for (let pass = 0; pass < 2; pass++) {
      const lie = middle + (random() - 0.5) * 0.3;
      const turn = 2.6 + random() * 0.9;
      for (const wheel of MUD_WHEELS) {
        // In across the lane at the wheel's own place, a quarter circle, then along the lane.
        const line = (d: number): { x: number, y: number, a: number } => {
          const r = Math.max(0.5, turn - wheel * dir * -1);
          const cx = lie - dir * wheel * dir - r;
          const arc = (r * Math.PI) / 2;
          if (d < arc) {
            const t = d / r;
            return { x: cx + Math.sin(t) * r, y: mid + dir * (wheel * dir + (1 - Math.cos(t)) * r - turn * 0.25), a: Math.atan2(dir * Math.sin(t), Math.cos(t)) };
          }
          return { x: cx + r, y: mid + dir * (wheel * dir + r - turn * 0.25 + d - arc), a: (dir * Math.PI) / 2 };
        };
        // It prints in lengths, whole where the tyre was still full and then in patches: never a bar here and a bar there.
        let lifted = 0;
        let printing = true;
        for (let d = 0; d < 12; d += 0.085) {
          const keep = 1 - (d / 12) ** 0.75;
          if (d >= lifted) {
            printing = random() < keep * 1.25;
            lifted = d + 0.35 + random() * 0.7;
          }
          if (!printing) continue;
          const p = line(d);
          if (p.x < 0) continue;
          ctx.save();
          ctx.translate(p.x * s, p.y * s);
          ctx.rotate(p.a);
          ctx.strokeStyle = tone();
          ctx.lineWidth = (0.018 + random() * 0.014) * s;
          for (const bar of [-1, 1]) { // the two rows of bars, set at a slant and half a pitch apart
            if (random() > 0.8 + keep * 0.2) continue;
            const along = bar > 0 ? 0.042 : 0;
            ctx.beginPath();
            ctx.moveTo(along * s, bar * 0.012 * s);
            ctx.lineTo((along - 0.055) * s, bar * (0.075 + random() * 0.035) * s);
            ctx.stroke();
          }
          ctx.restore();
          for (let k = 0; k < 14; k++) clod(p.x + (random() + random() - 1) * 0.17, p.y + (random() + random() - 1) * 0.17, 0.004 + random() * 0.007); // the film of mud under the print
          for (let k = 0; k < 4; k++) if (random() < keep * 0.7) clod(p.x + (random() + random() - 1) * 0.3, p.y + (random() - 0.5) * 0.2, 0.008 + random() ** 2 * 0.026);
        }
      }
    }
  }
  // Grit among it, pale.
  for (let i = 0; i < 300; i++) {
    const [x, y] = [random() ** 1.4 * wide, mid + (random() + random() + random() - 1.5) * 5];
    const g = 98 + Math.floor(random() * 46);
    ctx.fillStyle = `rgb(${g},${g - 6},${g - 18})`;
    ctx.fillRect(x * s, y * s, (0.01 + random() * 0.014) * s, (0.01 + random() * 0.014) * s);
  }
}

/** The mud's one material, for every gate: cut out of its picture, so snow lies on it as on the road, and under a tyre's own mud (mudRuts.ts `LIFT`). */
export function gatewayMudMaterial(road: Pick<Road, 'halfWidth'>): THREE.Material {
  const wide = 2 * road.halfWidth + GATE_MUD.over;
  const map = canvasTexture(384, 2048, (ctx, w, h) => paintGatewayMud(ctx, w, h, wide, streamFor('laneGateMud')));
  map.anisotropy = 8;
  return signFace(map, { roughness: 0.95, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
}

/** The mud on the tarmac outside the gate at `s` on `side`, laid on the road's own points, so it lies on the same flats, and out over the edge of its verge. */
export function buildGatewayMud(road: Pick<Road, 'halfWidth' | 'camber' | 'lift'>, g: { s: number, side: number }, { samples, heights }: RoadRun, material: THREE.Material): THREE.Mesh {
  const half = road.halfWidth;
  const wide = 2 * half + GATE_MUD.over;
  const lift = (road.lift ?? 0.07) + 0.007;
  const first = Math.max(0, Math.round(g.s - GATE_MUD.long / 2));
  const last = Math.min(samples.length - 1, first + GATE_MUD.long);
  // roadStrip's offsets run the other way from a side's: the gate's side is at -half on side 1, and the picture's left is there.
  const u = (o: number): number => (g.side > 0 ? o + half + GATE_MUD.over : half + GATE_MUD.over - o) / wide;
  const spans: Array<[number, number, number, number]> = [[-half, half, 5, lift], g.side > 0 ? [-half - GATE_MUD.over, -half, 3, 0.035] : [half, half + GATE_MUD.over, 3, 0.035]];
  const strips = spans.map(([a, b, cols, up]) => {
    const [m] = roadStrip({ samples, heights }, a, b, up, material, { from: first, to: last, cols, crown: { height: road.camber, half }, uvFrom: u(a), uv: u(b) - u(a) });
    if (!m) throw new TypeError('no road outside a gate to lay its mud on');
    const uv = m.geometry.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, Math.floor(k / cols) / (last - first));
    return m;
  });
  const [mud] = strips;
  if (!mud) throw new TypeError('no mud was laid');
  mud.geometry = mergeGeometries(strips.map((m) => m.geometry), false);
  mud.name = 'gateMud';
  mud.renderOrder = 1;
  return mud;
}
