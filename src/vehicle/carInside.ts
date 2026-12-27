import * as THREE from 'three';
import { rbox } from './carShell.ts';
import { add, tube } from './cabModel.ts';
import type { Skin } from './carSkin.ts';
import { buildSeatBelt } from './detail/belts.ts';
import { boxUv, mirrorX } from './detail/doorCards.ts';
import { capRing, mergeTrim, paddedSlab, roundedLoop, skinRings, type Vec3 } from './detail/moulded.ts';
import { mesh } from './detail/parts.ts';
import { trimScale } from './detail/trim.ts';
import { CAR_FLOOR_TOP } from './footMarks.ts';
import { sweepGeometry } from './quadGeometry.ts';
import { LIT_FACING, litFromWindows } from './skinFit.ts';

// What the insides of the cars cut from a skin have in common (#2319): the carpet over the tunnel, the arches over the back wheels, the cloth inside a side,
// the lining's edge down to the windows, the pillars' trim, the visors, the handles, the mirror, the vents and the belts, each placed by the car's own numbers
// and following its skin. The Griffin's and the Vauclair's are built with it.

/** [forward, up] points, or [up, forward] ones. */
export type FlatLine = readonly (readonly [number, number])[];
/** A wheel arch's inner face: how far out, its radius and its middle, and where its back stands upright. */
export interface ArchShape { x: number; r: number; z: number; y: number; back: number }

export interface InsideMats {
  card: THREE.Material; floor: THREE.Material; dash: THREE.Material; lining: THREE.Material;
  inner: THREE.Material; dark: THREE.Material; glass: THREE.Material; chrome: THREE.Material; webbing: THREE.Material;
}

/** The height of a line of [forward, up] points at z, running on straight past its ends. */
export function lineAt(line: FlatLine, z: number): number {
  const found = line.findIndex(([at]) => at <= z);
  const k = found < 0 ? line.length - 1 : Math.max(1, found);
  const [[z0, y0], [z1, y1]] = [line[k - 1], line[k]];
  return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
}

/** How far down a window's edge comes at z: the lowest its outline is there. */
export function footOf(loop: FlatLine, z: number): number {
  let low = Infinity;
  loop.forEach(([z0, y0], i) => {
    const [z1, y1] = loop[(i + 1) % loop.length];
    if ((z - z0) * (z - z1) <= 0 && z0 !== z1) low = Math.min(low, y0 + ((y1 - y0) * (z - z0)) / (z1 - z0));
  });
  return Number.isFinite(low) ? low : 0;
}

/** A line of points as [up, forward], from its top down, for lineAt to read a z at a height. */
export const upright = (line: FlatLine): [number, number][] => line.map(([z, y]): [number, number] => [y, z]).sort((p, q) => q[0] - p[0]);

/** A flat plan's half, [out, forward] points from the front back, with its other half: a floor `thick` deep, its underside at y. */
export const floorPlan = (plan: FlatLine, thick: number, y: number): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(new THREE.Shape([...plan, ...[...plan].reverse().map(([x, z]) => [-x, z])].map(([x, z]) => new THREE.Vector2(x, -z))), { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);

/** Stands a thing drawn to face +z on a dash's sloping front, `face` its [forward, up] top and foot: at x and y, `out` from it. */
export function onDashFace(face: FlatLine, parent: THREE.Object3D): <O extends THREE.Object3D>(o: O, x: number, y: number, out: number) => O {
  const [[z0, y0], [z1, y1]] = face;
  const tilt = -Math.atan2(z1 - z0, y0 - y1);
  return <O extends THREE.Object3D>(o: O, x: number, y: number, out: number): O => {
    o.position.set(x, y, z0 + ((z1 - z0) * (y - y0)) / (y1 - y0) - out);
    o.rotation.set(tilt, Math.PI, 0, 'YXZ');
    parent.add(o);
    return o;
  };
}

/** What `insideKit` builds, each documented where it is built. */
export interface InsideKit {
  grained(g: THREE.BufferGeometry, parent?: THREE.Object3D): THREE.Mesh;
  block(w: number, h: number, d: number, r: number, x: number, y: number, z: number, parent?: THREE.Object3D): THREE.BufferGeometry;
  carpet(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh;
  tunnel(humps: FlatLine): void;
  console(top: FlatLine, side: number): void;
  floorMat(x: number, z: number): void;
  wheelArches(arch: ArchShape, boot: { floor: number; front: number }): void;
  innerBoard(z0: number, z1: number, foot: (z: number) => number, x: number, top: number, glass: FlatLine): [THREE.BufferGeometry, THREE.BufferGeometry];
  belt(name: string, seat: { x: number; y: number; z: number }, inn: number, topZ: number, reel: Vec3): void;
  roofEdge(edge: { x: number; tops: FlatLine; from: number; to: number }): void;
  screenPillars(screen: readonly (readonly number[])[], doorTop: FlatLine): void;
  doorPosts(doorRear: FlatLine, ys: readonly number[], to: number | ((y: number) => number)): void;
  backPosts(window: FlatLine, hatch: FlatLine, ys: readonly number[]): void;
  visors(x: number, z: number): void;
  roofFittings(lampZ: number, x: number, handles: FlatLine): void;
  mirror(y: number, z: number): void;
  vent(x: number, w: number, h: number, z: number, y: number, name?: string): void;
  heaterKnob(turn: number): THREE.Group;
  gaiter(top: number, z: number): void;
}

/** The pieces, each fitted to `on`, the car's skin, and added to `root`. The small ones go in `inside`, which on a car nobody gets in is not on it. */
export function insideKit({ on: ON, root, inside, mats: M, passing }: { on: Skin; root: THREE.Object3D; inside: THREE.Object3D; mats: InsideMats; passing: boolean }): InsideKit {
  /** A part in the dash's grained plastic. */
  const grained = (g: THREE.BufferGeometry, parent: THREE.Object3D = root) => mesh(boxUv(g, 'plastic'), M.dash, parent);
  const block = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, parent: THREE.Object3D = root) => boxUv(rbox(w, h, d, r, M.dash, x, y, z, parent).geometry, 'plastic');
  const carpet = (w: number, h: number, d: number, x: number, y: number, z: number) => mesh(boxUv(new THREE.BoxGeometry(w, h, d).translate(x, y, z), 'carpet'), M.floor, root);
  /** The same on both sides, lit as from the windows. */
  const line = (g: THREE.BufferGeometry, by?: THREE.Vector3) => { for (const o of [g, mirrorX(g.clone())]) litFromWindows(mesh(boxUv(o, 'vinyl'), M.lining, root), by, by ? 0.4 : 0); };
  /** The point of the skin level with a height, `by` in from it. */
  const within = (y: number, z: number, by: number): Vec3 => {
    const on = ON.onto([1, y, z], [1, 0, 0]);
    const n = ON.normal(on);
    return [on[0] - n[0] * by, on[1] - n[1] * by, on[2] - n[2] * by];
  };
  const under = (x: number, z: number) => ON.top(Math.abs(x), z) - 0.024;

  return {
    grained, block, carpet,

    /** The carpet up over the tunnel, [forward, height] from the bulkhead back. */
    tunnel(humps: FlatLine): void {
      const hump = (z: number, h: number) => [[-0.14, 0], [-0.112, 0.14], [-0.096, 0.6], [-0.074, 0.93], [0, 1], [0.074, 0.93], [0.096, 0.6], [0.112, 0.14], [0.14, 0]].map(([x, t]): Vec3 => [x, CAR_FLOOR_TOP - 0.002 + h * t, z]);
      mesh(trimScale(skinRings(humps.map(([z, h]) => hump(z, h)), { crease: 1 }), 'carpet'), M.floor, root);
    },

    /** The moulding along the tunnel, `top` its [forward, up] points and `side` half its width. */
    console(top: FlatLine, side: number): void {
      const rings = top.map(([z, y]): Vec3[] => [[-side, CAR_FLOOR_TOP, z], [-side * 0.97, y - 0.014, z], [-side * 0.9, y - 0.003, z], [-side * 0.8, y, z], [side * 0.8, y, z], [side * 0.9, y - 0.003, z], [side * 0.97, y - 0.014, z], [side, CAR_FLOOR_TOP, z]]);
      grained(mergeTrim([skinRings(rings, { crease: 0.9 }), capRing(rings[rings.length - 1], [0, 0, -1])]));
    },

    /** A mat on the floor in front of a seat, bound round its edge. */
    floorMat(x: number, z: number): void {
      mesh(boxUv(paddedSlab(0.4, 0.42, 0.05, 0.008).rotateX(-Math.PI / 2).translate(x, CAR_FLOOR_TOP + 0.003, z), 'carpet'), M.floor, root);
      const edge = roundedLoop(0.4, 0.42, 0.05, 5).map(([a, b]) => new THREE.Vector3(x + a, CAR_FLOOR_TOP + 0.005, z + b));
      mesh(sweepGeometry([...edge, edge[0]], 0.0035, { radial: 5, caps: false }), M.inner, root);
    },

    /** The arches over the back wheels, beside the seat and in the boot. */
    wheelArches({ x: ax, r: ar, z: az, y: ay, back }: ArchShape, boot: { floor: number; front: number }): void {
      const ring = (x: number, r: number) => Array.from({ length: 25 }, (_, i): Vec3 => { // its back upright, inside the bumper's corner, and down only to the boot's floor there, or it hangs in view under the bumper
        const z = Math.max(back, az + r * Math.cos((i * Math.PI) / 24));
        return [x, Math.max(z < boot.front ? boot.floor - 0.02 : CAR_FLOOR_TOP, ay + r * Math.sin((i * Math.PI) / 24)), z];
      });
      const lip = ring(ax, ar - 0.016);
      for (const s of [-1, 1]) {
        const arch = boxUv(mergeTrim([skinRings([ring(0.676, ar), ring(ax + 0.014, ar), ring(ax + 0.004, ar - 0.005), lip], { crease: 0.9 }), capRing(lip, [-1, 0, 0])]), 'carpet');
        mesh(s > 0 ? arch : mirrorX(arch), M.floor, root);
      }
    },

    /** The inside of a side below its window, from z to z: up from `foot` just behind the card at `x`, and the cloth's edge turned over from its top to the glass at `top`. The left's. */
    innerBoard(z0: number, z1: number, foot: (z: number) => number, x: number, top: number, glass: FlatLine): [THREE.BufferGeometry, THREE.BufferGeometry] {
      const zs = Array.from({ length: 41 }, (_, i) => z0 + ((z1 - z0) * i) / 40); // close enough to follow the wheel arch
      const at = (z: number) => Math.max(x + 0.004, Math.min(x + 0.0135, ON.side(top, z) - 0.02, ON.side(Math.max(foot(z), 0.5), z) - 0.02)); // never level with the card on it
      return [
        skinRings(zs.map((z): Vec3[] => [[at(z), foot(z), z], [at(z), top - 0.012, z]]), { flip: true }),
        boxUv(skinRings(zs.map((z): Vec3[] => [[x - 0.001, top - 0.022, z], [x, top - 0.008, z], [x + 0.005, top - 0.001, z], [Math.max(x + 0.007, ON.side(top, z) - 0.01), top + 0.002, z], [ON.side(top + 0.02, z) - 0.0115, Math.min(top + 0.03, Math.max(top + 0.003, footOf(glass, z) - 0.004)), z]]), { crease: 0.9, flip: true }), 'cloth'),
      ];
    },

    /** A seat's belt, hanging from its pillar at z `topZ` down to a reel at [out, up, forward], and tucked to a buckle `inn` from the middle. */
    belt(name: string, seat: { x: number; y: number; z: number }, inn: number, topZ: number, [low, lowY, lowZ]: Vec3): void {
      const s = Math.sign(seat.x);
      const topY = seat.y + 0.58; // a few centimetres over a sitter's shoulder, so a worn belt lies on it from the loop (#305)
      const hip = [seat.x, seat.y - 0.05, seat.z - 0.12];
      inside.add(buildSeatBelt(name, { top: [s * (ON.onto([1, topY, topZ], [1, 0, 0])[0] - 0.05), topY, topZ], low: [s * low, lowY, lowZ], buckle: [s * inn, seat.y + 0.03, seat.z - 0.08], hip, lapOnly: false, mats: { webbing: M.webbing, plastic: M.inner } }));
    },

    /** The lining's edges: from `x` out, down over the corner of the roof to `tops`, the tops of the doors and the windows, between z `from` and `to`, with a rubber along it behind the door. */
    roofEdge({ x: IN, tops, from: FROM, to: TO }: { x: number; tops: FlatLine; from: number; to: number }): void {
      const edge: Vec3[] = [];
      line(skinRings(Array.from({ length: 27 }, (_, i) => (FROM + TO) / 2 + ((FROM - TO) / 2) * Math.cos((i * Math.PI) / 26)).map((z): Vec3[] => {
        const eave = ON.top(IN + 0.02, z) - 0.02;
        const t = Math.min(1, Math.min(FROM - z, z - TO) / 0.2);
        const low = eave - 0.01 + (Math.min(eave - 0.01, lineAt(tops, z)) - (eave - 0.01)) * t * t * (3 - 2 * t);
        const k = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 4)) ** 2)); // curves in at each end to the lining's own corner
        const out = (p: Vec3): Vec3 => [IN + (p[0] - IN) * k, ON.top(IN, z) - 0.022 + (p[1] - ON.top(IN, z) + 0.022) * k, z];
        edge.push(out(within(low, z, 0.026)));
        return [[IN - 0.03, ON.top(IN - 0.03, z) - 0.032, z], out(within(eave - 0.012, z, 0.024)), edge[edge.length - 1]];
      }), { crease: 1.2 }));
      for (const s of [-1, 1]) mesh(sweepGeometry(edge.filter((q) => q[2] < -0.4).map(([x, y, z]) => new THREE.Vector3(s * x, y, z)), 0.0055, { radial: 6 }), M.inner, root);
    },

    /** The trim down the pillar each side of the screen: `screen` its edge from the roof down, in full, and the door's top edge behind it. */
    screenPillars(screen: readonly (readonly number[])[], doorTop: FlatLine): void {
      const along = (pts: readonly (readonly number[])[], t: number): number[] => {
        const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
        const f = t * (pts.length - 1) - k;
        return pts[k].map((v, i) => v + (pts[k + 1][i] - v) * f);
      };
      line(skinRings(Array.from({ length: 13 }, (_, i): Vec3[] => {
        const [ax, ay, az] = along(screen, i / 12);
        const n = ON.normal([ax, ay, az]);
        const a: Vec3 = [ax - n[0] * 0.03 - 0.012, ay - n[1] * 0.03, az - n[2] * 0.03 - 0.012];
        const y = ay - 0.004;
        const b = within(y, Math.min(az, lineAt(upright(doorTop), y)) + 0.004, 0.022);
        return [a, [(a[0] + b[0]) / 2 - 0.012, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - 0.006], b];
      }), { crease: 1.2 }), LIT_FACING);
    },

    /** The trim up the post behind the door, over the inner edge of its jamb and back to z `to` (or to where that is at each height), at each of the heights `ys`. */
    doorPosts(doorRear: FlatLine, ys: readonly number[], to: number | ((y: number) => number)): void {
      const shut = upright(doorRear);
      line(skinRings(ys.map((y): Vec3[] => {
        const z = lineAt(shut, y);
        const end = typeof to === 'number' ? to : to(y);
        return [[z + 0.003, 0.022], [z + 0.002, 0.034], [z - 0.012, 0.038], [end + 0.012, 0.034], [end, 0.02]].map(([at, by]) => within(y, at, by));
      }), { crease: 1.2, flip: true }), LIT_FACING);
    },

    /** The trim of the back pillar, from the side window's back edge to the hatch's, both [up, forward], at each of the heights `ys`. */
    backPosts(window: FlatLine, hatch: FlatLine, ys: readonly number[]): void {
      line(skinRings(ys.map((y): Vec3[] => {
        const [a, b] = [lineAt(window, y) - 0.014, lineAt(hatch, y) + 0.03];
        return [within(y, a, 0.018), within(y, a - 0.012, 0.03), within(y, (a + b) / 2, 0.034), within(y, b, 0.03)];
      }), { crease: 1.2, flip: true }), LIT_FACING);
    },

    /** The visors, folded up under the roof's front edge, their middles `x` out and at z, each on a clip at its outer front corner. */
    visors(x0: number, z: number): void {
      for (const x of [-x0, x0]) {
        const visor = add(boxUv(paddedSlab(0.36, 0.145, 0.032, 0.016).rotateX(Math.PI / 2 + 0.2), 'vinyl'), M.lining, root);
        visor.position.set(x, under(x, z) - 0.013, z);
        litFromWindows(visor, LIT_FACING, 0.4); // with some of its own shape in it, or it would not show against the lining
        rbox(0.03, 0.02, 0.018, 0.006, M.inner, x + Math.sign(x) * 0.17, under(x0 + 0.17, z + 0.06) - 0.008, z + 0.06, root);
      }
    },

    /** The lamp in the middle of the roof at z, and the grab handles over the windows, each [side, z], `x` out. */
    roofFittings(lampZ: number, x: number, handles: FlatLine): void {
      if (passing) return;
      const lamp = add(paddedSlab(0.09, 0.05, 0.01, 0.012).rotateX(Math.PI / 2), M.inner, root);
      lamp.position.set(0, under(0, lampZ) - 0.003, lampZ);
      add(paddedSlab(0.074, 0.036, 0.007, 0.012).rotateX(Math.PI / 2), M.glass, root).position.set(0, under(0, lampZ) - 0.0065, lampZ);
      for (const [s, z] of handles) {
        const y = under(x, z);
        const bar = [[0.01, 0, -0.095], [-0.006, -0.017, -0.088], [-0.016, -0.024, -0.066], [-0.016, -0.024, 0.066], [-0.006, -0.017, 0.088], [0.01, 0, 0.095]];
        mesh(sweepGeometry(bar.map(([dx, dy, dz]) => new THREE.Vector3(s * (x + dx), y + dy, z + dz)), 0.0075, { radial: 8 }), M.inner, root);
        for (const dz of [-0.092, 0.092]) rbox(0.022, 0.01, 0.026, 0.004, M.inner, s * (x + 0.006), y - 0.002, z + dz, root);
      }
    },

    /** The rear-view mirror at y and z: silvered glass (mirrorView.ts draws what it sees on its back face) let in to a rounded black shell, on a stalk up to its foot over the screen. */
    mirror(y: number, z: number): void {
      add(paddedSlab(0.2, 0.05, 0.018, 0.004), M.chrome, root, 'mirrorGlass').position.set(0, y, z);
      add(paddedSlab(0.226, 0.072, 0.028, 0.026), M.inner, root).position.set(0, y, z + 0.0143);
      tube([0, y + 0.005, z + 0.0228], [0, y + 0.065, z + 0.0448], 0.008, M.inner, root, 8);
      add(paddedSlab(0.05, 0.04, 0.012, 0.012).rotateX(1.0), M.inner, root).position.set(0, y + 0.072, z + 0.0488);
    },

    /** A vent let in to the dash: a black surround, its slats and the tab that turns them. */
    vent(x: number, w: number, h: number, z: number, y: number, name?: string): void {
      const v = new THREE.Group();
      v.position.set(x, y, z);
      v.rotation.x = 0.12;
      const frame = rbox(w, h, 0.02, 0.006, M.inner, 0, 0, 0.006, v);
      if (name) frame.name = name;
      rbox(w - 0.012, h - 0.014, 0.004, 0.001, M.dark, 0, 0, -0.0035, v);
      const n = Math.round(h / 0.0118);
      for (let i = 0; i < n; i++) rbox(w - 0.012, 0.003, 0.012, 0.001, M.inner, 0, (i - (n - 1) / 2) * 0.0105, -0.0065, v).rotation.x = 0.4;
      rbox(0.03, 0.008, 0.01, 0.002, M.inner, 0, 0, -0.012, v);
      inside.add(v);
    },

    /** One of the heater's knobs, facing +z: a black grip across a round base with a bright mark at its top. */
    heaterKnob(turn: number): THREE.Group {
      const knob = new THREE.Group();
      add(new THREE.CylinderGeometry(0.0215, 0.0235, 0.012, 24).rotateX(Math.PI / 2).translate(0, 0, 0.006), M.inner, knob);
      rbox(0.012, 0.04, 0.012, 0.004, M.inner, 0, 0, 0.016, knob);
      rbox(0.0022, 0.013, 0.001, 0.0002, M.chrome, 0, 0.0125, 0.0223, knob);
      knob.rotation.z = turn;
      return knob;
    },

    /** The gear lever's gaiter at z: soft black stuff gathered up from a square frame on the console at y `top` to the lever. */
    gaiter(top: number, z0: number): void {
      const rings = [[0.15, 0], [0.15, 0.006], [0.138, 0.01], [0.126, 0.013], [0.1, 0.02], [0.106, 0.03], [0.072, 0.038], [0.078, 0.048], [0.044, 0.058], [0.03, 0.074], [0.02, 0.08]].map(([w, y]): Vec3[] => roundedLoop(w, w, w * 0.3, 4).map(([x, z]): Vec3 => [x, top + y, z0 - z]));
      mesh(skinRings(rings, { closed: true, crease: 1.1 }), M.inner, inside);
    },
  };
}
