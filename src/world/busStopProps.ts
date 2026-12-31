// The village's bus stops drawn (#1548): on each side of the street an oak shelter with a slate roof, boarded below and glazed above, a bench, a timetable case and a lamp, standing on a
// level slab, and the flag on its post by the kerb. Where they stand and how big they are is busStops.ts; the flag and the bench are the street furniture kit's.

import * as THREE from 'three';
import { Parts } from './parts.ts';
import { stream } from '../core/random.ts';
import { sawnTimber } from './kits/timber.ts';
import { worldBox } from './outbuildingProps.ts';
import { busStopFlag, onBusSheet } from './kits/streetFurniture.ts';
import { BUS_PATCHES, busStopSheet } from './busStopTextures.ts';
import { streetBench } from './villageFurniture.ts';
import { PAVEMENT_LIFT } from './village.ts';
import { busStops, inShelter, shelterSides, slabTop, FLAG, SHELTER, type BusStop } from './busStops.ts';
import { VILLAGE_SOLID } from './villagePlaces.ts';
import type { Patch } from './shopFrontTextures.ts';
import type { VillageContext } from './villageBuildings.ts';

type StopContext = Pick<VillageContext, 'S' | 'M' | 'root' | 'groups' | 'furniture' | 'fixedBox'> & { heights: Pick<VillageContext['heights'], 'heightAt'> };

const { w: W, d: D, post: POST, slab: SLAB } = SHELTER;
const PLATE = 2.3; // m over the slab to the top of the beam the roof sits on
const WALL_HIGH = 2.3;
const RAIL = 0.9; // the middle of the rail between the boards and the glass
const PITCH = Math.atan(0.62);
const RIDGE = PLATE - 0.02 + (D / 2) * 0.62; // where the undersides of the rafters meet
const ROOF = { half: 1.84, down: 1.0 }; // half its length, and how far down its slope it comes from the ridge

const LAMP = { x: 1.185, y: PLATE - 0.17, z: -D / 2 + 0.065 }; // over the timetable, clear of the name board, so its light shows from the street

/** The oak frame: the posts on their stone pads, the rails, the beams the roof sits on with their braces, and the boards below the glass. */
function frame(p: Parts, M: StopContext['M']): void {
  let cut = 0;
  /** A piece of timber, each cut from its own place along it, so no two show the same knots. */
  const sawn = (w: number, h: number, d: number, tile: number): THREE.BufferGeometry => {
    const geo = sawnTimber(w, h, d, tile);
    const uv = geo.getAttribute('uv');
    cut += 1;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + cut * 0.37, uv.getY(i) + cut * 0.23);
    return geo;
  };
  const oak = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): void => void p.add(M.timber, sawn(w, h, d, 0.9), x, y, z, rx, 0, rz);
  const [ex, ez] = [W / 2, D / 2];
  const posts = [[-ex, -ez], [0, -ez], [ex, -ez], [-ex, ez], [ex, ez]];
  for (const [x, z] of posts) {
    p.add(M.dressed, worldBox(0.19, 0.1, 0.19, 0.5), x, 0.04, z);
    oak(POST, PLATE - 0.12 - 0.08, POST, x, (PLATE - 0.12 + 0.08) / 2, z);
  }
  const bay = ex - POST;
  for (const s of [-1, 1]) {
    for (const [y, h] of [[0.14, 0.09], [RAIL, 0.07]]) {
      oak(bay, h, 0.08, s * ex / 2, y, -ez);
      oak(0.08, h, D - POST, s * ex, y, 0);
    }
    oak(W + 0.46, 0.12, 0.13, 0, PLATE - 0.06, s * ez); // the beams along, their ends out under the verges
    oak(0.11, 0.1, D - 0.13, s * ex, PLATE - 0.07, 0);
    oak(0.045, PLATE - 0.12 - RAIL - 0.035, 0.045, s * ex, (PLATE - 0.12 + RAIL + 0.035) / 2, 0); // a bar in the middle of each end's glass
    oak(0.055, 0.5, 0.055, s * (ex - 0.2), PLATE - 0.3, ez, 0, (s * Math.PI) / 4); // the braces to the front beam
  }
  oak(0.1, 0.1, D - 0.13, 0, PLATE - 0.07, 0); // and a tie across the middle
  oak(0.045, PLATE - 0.12 - RAIL - 0.035, 0.045, -ex / 2, (PLATE - 0.12 + RAIL + 0.035) / 2, -ez);
  oak(0.06, PLATE - 0.12 - RAIL - 0.035, 0.07, 0.8, (PLATE - 0.12 + RAIL + 0.035) / 2, -ez);
  /** Boards side by side, every other one a little thicker, so each joint has an edge to catch the light. */
  const boards = (from: number, to: number, y0: number, y1: number, end: number | null): void => {
    const n = Math.round((to - from) / 0.146);
    const each = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const at = from + (i + 0.5) * each;
      const thick = i % 2 ? 0.022 : 0.03;
      if (end === null) p.add(M.weathered, sawn(each, y1 - y0, thick, 0.7), at, (y0 + y1) / 2, -ez);
      else p.add(M.weathered, sawn(thick, y1 - y0, each, 0.7), end, (y0 + y1) / 2, at);
    }
  };
  const [low, high] = [0.18, RAIL - 0.03];
  for (const s of [-1, 1]) {
    boards(s < 0 ? -ex + POST / 2 : POST / 2, s < 0 ? -POST / 2 : ex - POST / 2, low, high, null);
    boards(-ez + POST / 2, ez - POST / 2, low, high, s * ex);
  }
  boards(0.83, ex - POST / 2, RAIL + 0.03, PLATE - 0.12, null); // what the timetable hangs on
}

/** The glass over the boards, a thin pane to each light. */
function glazing(p: Parts, M: StopContext['M']): void {
  const [ex, ez] = [W / 2, D / 2];
  const [y0, y1] = [RAIL + 0.035, PLATE - 0.12];
  const pane = (from: number, to: number, end: number | null): void => {
    const [mid, wide] = [(from + to) / 2, to - from];
    p.box(M.clear, end === null ? wide : 0.008, y1 - y0, end === null ? 0.008 : wide, end ?? mid, (y0 + y1) / 2, end === null ? -ez : mid);
  };
  pane(-ex + POST / 2, -ex / 2 - 0.0225, null);
  pane(-ex / 2 + 0.0225, -POST / 2, null);
  pane(POST / 2, 0.77, null);
  for (const s of [-1, 1]) {
    pane(-ez + POST / 2, -0.0225, s * ex);
    pane(0.0225, ez - POST / 2, s * ex);
  }
}

/** The roof: rafters, boards and slates down each side, a lead ridge, and boarded gables behind bargeboards. */
function roof(p: Parts, M: StopContext['M']): void {
  const [sin, cos] = [Math.sin(PITCH), Math.cos(PITCH)];
  for (const s of [-1, 1]) {
    /** Something laid on the slope: its middle `m` m down from the ridge and `n` m out from the rafters' undersides. */
    const on = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, m: number, n: number): void =>
      void p.add(mat, geo, x, RIDGE - m * sin + n * cos, s * (m * cos + n * sin), s * PITCH);
    const { half, down } = ROOF;
    for (let i = 0; i < 6; i++) on(M.timber, sawnTimber(0.05, 0.07, down - 0.06), (i - 2.5) * 0.64, (down - 0.06) / 2, 0.035);
    on(M.weathered, sawnTimber(half * 2 - 0.06, 0.02, down + 0.023, 0.6), 0, (down - 0.063) / 2, 0.08); // each from where it meets the other slope's
    on(M.slate, worldBox(half * 2, 0.024, down + 0.085, 1.2), 0, (down - 0.025) / 2, 0.102);
    on(M.slate, worldBox(half * 2 - 0.008, 0.014, 0.17, 1.2), 0, down - 0.052, 0.121); // the eaves' second course
    on(M.lead, new THREE.BoxGeometry(half * 2 + 0.02, 0.008, 0.21), 0, 0.045, 0.12);
    for (const e of [-1, 1]) on(M.timber, sawnTimber(0.028, 0.15, down + 0.01), e * (half - 0.05), (down + 0.01) / 2, 0.01); // bargeboards
  }
  p.rod(M.lead, [-ROOF.half - 0.014, RIDGE + 0.14, 0], [ROOF.half + 0.014, RIDGE + 0.14, 0], 0.034, 0.034, 10);
  for (const e of [-1, 1]) p.add(M.timber, sawnTimber(0.048, 0.24, 0.13), e * (ROOF.half - 0.05), RIDGE - 0.025, 0); // the block the bargeboards meet on
  for (const e of [-1, 1]) p.extrude(M.weathered, [[-D / 2 + 0.02, PLATE - 0.06], [D / 2 - 0.02, PLATE - 0.06], [D / 2 - 0.02, PLATE - 0.004], [0, RIDGE + 0.05], [-D / 2 + 0.02, PLATE - 0.004]], 0.03, e * (W / 2), 0, 0, Math.PI / 2);
}

/** A flat patch `w` by `d` with a ragged edge, its uvs 0 to 1 over it. */
function ragged(w: number, d: number, random: () => number): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(0.5, 17);
  const at = geo.getAttribute('position');
  for (let i = 1; i < at.count - 1; i++) {
    const r = 0.6 + random() * 0.4;
    at.setXY(i, at.getX(i) * r, at.getY(i) * r);
  }
  at.setXY(at.count - 1, at.getX(1), at.getY(1)); // round to where it began
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) + 0.5, at.getY(i) + 0.5);
  return geo.scale(w, d, 1);
}

/** What is lettered or steel in the shelter, all of it off the bus stops' own sheet. */
function fittings(): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, patch?: Patch, turn: readonly [number, number, number] = [0, 0, 0], shadow = false): void => {
    const mesh = new THREE.Mesh(onBusSheet(geo, patch), busStopSheet());
    mesh.position.set(x, y, z);
    mesh.rotation.set(...turn);
    mesh.userData.noShadow = !shadow;
    out.push(mesh);
  };
  const face = -D / 2 + 0.015; // the boards' own
  const [cx, cy, cw, ch] = [1.185, 1.66, 0.5, 0.7]; // the timetable's case
  add(new THREE.BoxGeometry(cw, ch, 0.016), cx, cy, face + 0.008);
  add(new THREE.PlaneGeometry(cw - 0.05, ch - 0.055), cx, cy, face + 0.019, BUS_PATCHES.times);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.028, ch, 0.04), cx + s * (cw / 2 - 0.014), cy, face + 0.022);
    add(new THREE.BoxGeometry(cw - 0.056, 0.028, 0.038), cx, cy + s * (ch / 2 - 0.014), face + 0.021);
  }
  add(new THREE.PlaneGeometry(0.17, 0.24), 1.03, 1.1, face + 0.004, BUS_PATCHES.notice, [0, 0, 0.03]);
  add(new THREE.PlaneGeometry(1.62, 0.18), 0, PLATE - 0.225, D / 2 + 0.0935, BUS_PATCHES.board);
  add(new THREE.BoxGeometry(0.4, 0.05, 0.1), LAMP.x, LAMP.y + 0.03, LAMP.z);
  add(new THREE.PlaneGeometry(0.045, 0.08), 0.62, 0.004, 0.2, BUS_PATCHES.ticket, [-Math.PI / 2, 0, 0.7]);
  const n = 0.117; // on the slates
  const random = stream(1548, 'busStopMoss');
  for (const [x, m, s, w, d] of [[-1.3, 0.8, -1, 0.42, 0.2], [-0.9, 0.62, -1, 0.26, 0.16], [-0.72, 0.84, -1, 0.2, 0.1], [0.5, 0.84, -1, 0.5, 0.17], [0.95, 0.5, -1, 0.3, 0.2], [1.2, 0.8, 1, 0.34, 0.16], [0.9, 0.86, 1, 0.16, 0.08]]) {
    add(ragged(w, d, random).rotateX(-Math.PI / 2), x, RIDGE - m * Math.sin(PITCH) + n * Math.cos(PITCH), s * (m * Math.cos(PITCH) + n * Math.sin(PITCH)), BUS_PATCHES.moss, [s * PITCH, 0, 0]);
  }
  return out;
}

/** One stop: its slab, laid level with a step up where the street falls away, the shelter and its bench on it, and the flag by the kerb. Each solid thing is a collider of its own, so you can walk in. */
function buildStop(ctx: StopContext, stop: BusStop): void {
  const { M, heights, fixedBox } = ctx;
  const top = slabTop(stop, heights.heightAt);
  const g = new THREE.Group();
  g.name = `bus-stop-${stop.side}`;
  g.position.set(stop.x, top, stop.z);
  g.rotation.y = stop.yaw;
  const p = new Parts();
  const { half, back, front } = SLAB;
  const low = Math.min(...[-half, 0, half].flatMap((x) => [back, front].map((z) => { const q = inShelter(stop, x, z); return heights.heightAt(q.x, q.z); }))) - 0.12;
  const mid = (front + back) / 2;
  p.box(M.concrete, half * 2, 0.09, front - back, 0, -0.045, mid, 0, 1.5);
  p.box(M.stone, half * 2 - 0.07, top - low - 0.08, front - back - 0.07, 0, (low - top - 0.08) / 2, mid, 0, 1.2); // on a course of the village's stone, which shows where the ground falls away
  frame(p, M);
  roof(p, M);
  p.add(M.timber, sawnTimber(1.7, 0.22, 0.026), 0, PLATE - 0.225, D / 2 + 0.078); // the name board, on the front beam
  p.box(M.lampGlow, 0.36, 0.045, 0.08, LAMP.x, LAMP.y - 0.015, LAMP.z);
  const built = p.build();
  const glass = new Parts();
  glazing(glass, M);
  const panes = glass.build();
  for (const o of panes.children) o.userData.noShadow = true;
  g.add(built, panes, ...fittings());
  ctx.root.add(g);
  ctx.groups.push(g);
  const slabAt = inShelter(stop, 0, (front + back) / 2);
  fixedBox(slabAt.x, (top + low) / 2, slabAt.z, half, (top - low) / 2, (front - back) / 2, stop.yaw);
  for (const w of shelterSides()) {
    const at = inShelter(stop, w.x, w.z);
    fixedBox(at.x, (top + WALL_HIGH + low) / 2, at.z, w.hx, (top + WALL_HIGH - low) / 2, w.hz, stop.yaw);
  }
  // The bench's collider is taken down through the slab to the ground, as everything along the street is, and it is drawn with the street's other castings, so it costs no call of its own.
  const down: StopContext['fixedBox'] = (x, y, z, hx, hy, hz, yaw) => fixedBox(x, (y + hy + low) / 2, z, hx, (y + hy - low) / 2, hz, yaw);
  streetBench({ root: ctx.furniture, groups: [], fixedBox: down, heights: { heightAt: () => top } }, inShelter(stop, SHELTER.bench.x, SHELTER.bench.z), stop.yaw);
  const { flag } = stop;
  const y = heights.heightAt(flag.x, flag.z) + PAVEMENT_LIFT;
  const post = busStopFlag('village');
  post.position.set(flag.x, y, flag.z);
  post.rotation.y = flag.yaw;
  ctx.furniture.add(post);
  fixedBox(flag.x, y + FLAG.high / 2 - 0.15, flag.z, VILLAGE_SOLID.busFlag, FLAG.high / 2 + 0.15, VILLAGE_SOLID.busFlag);
}

/** Both of the village's bus stops. */
export function buildBusStops(ctx: StopContext): void {
  for (const stop of busStops(ctx.S)) buildStop(ctx, stop);
}
