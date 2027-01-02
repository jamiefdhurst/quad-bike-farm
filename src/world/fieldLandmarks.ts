// The field landmarks' shapes (#815), pure: the pond's dish in Far Field and which landmarks the game builds itself. `layout.fieldLandmarks` has every
// field's landmark (layout.js, `FIELD_LANDMARKS_PLAN`); the pieces that draw them are in landmarkProps.ts.

import type { KitThing } from './yardPlaces.ts';

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The landmarks this issue builds, by kind. The others only have their place here: #711 (the line), #624 (the barn), #684 (the hut and the rock) and #713 (the pillar) build theirs. */
export const BUILT_KINDS = ['loneOak', 'oldGateposts', 'deadElm', 'farPond', 'castRoller', 'loneAsh', 'brookAlders', 'bigOaks', 'pollardOak'];

/** The pond's ground: the dish goes `DISH` m deep at its middle and the water stands `WATER` m deep there; the dish reaches `REACH` of the pond's radii out. */
export const POND = { depth: 0.9, water: 0.5, reach: 1.25 };

/** m: a field oak's trunk at the foot for each unit of its scale (landmarkProps.ts `fieldOak`); its collider is a twentieth wider. */
export const OAK_TRUNK_R = 0.55;
/** Each field oak's scale (#955): the lone oak, the wood's veteran, the pollard and the four big oaks in turn. */
export const OAK_SCALE = { loneOak: 1, veteranOak: 1, pollardOak: 1.28, bigOaks: [1.15, 1.0, 1.25, 1.1] };
/** m: the trunk collider of each other landmark tree (landmarkProps.ts): the lone ash, the dead elm, each brook alder and each alder by the far pond. */
export const LANDMARK_TRUNK = { loneAsh: 0.38, deadElm: 0.5, brookAlders: 0.35, farPond: 0.4 };
/** m: half a gritstone post's side (kits/gates.ts `GRITSTONE_POST.half`), and the cast roller's collider's half sizes along and across. */
export const GATEPOST_HALF = 0.17;
export const ROLLER_BOX = { hx: 0.65, hz: 0.5 };

/** A landmark's place as `layout.fieldLandmarks` gives it, as far as its fittings read it. */
export interface LandmarkFittingSpot {
  kind: string; at?: readonly number[] | null; trees?: ReadonlyArray<readonly number[]> | null; willows?: ReadonlyArray<readonly number[]> | null;
  yaw?: number; gap?: number; field?: string;
}
/** A collider a landmark stands, on the ground: a box `hx` by `hz` either side of (x, z), turned `turn`, or a trunk of radius `r`. */
export type LandmarkFitting = KitThing;

/** The field oak's trunk collider's radius at scale `s`. */
export const oakTrunk = (s: number): number => OAK_TRUNK_R * s * 1.05;

/** The two posts of the old gateposts (#815): either side of its place, `gap` m apart (3 by default), across its turn. */
export function oldGatewaySides(spot: Pick<LandmarkFittingSpot, 'at' | 'yaw' | 'gap'>): Array<{ side: number, x: number, z: number }> {
  const [x = NaN, z = NaN] = spot.at ?? [];
  const half = (spot.gap ?? 3) / 2;
  const yaw = spot.yaw ?? 0;
  return [1, -1].map((side) => ({ side, x: x - side * half * Math.cos(yaw), z: z + side * half * Math.sin(yaw) }));
}

/**
 * Every collider the field landmarks stand (landmarkProps.ts `buildFieldLandmarks`), from their places: the old gateposts' two posts, the cast roller and
 * each tree's trunk (the lone oak, the big oaks, the pollard, the lone ash, the dead elm, the brook alders and the far pond's alders).
 */
export function landmarkFittings(spots: readonly LandmarkFittingSpot[]): LandmarkFitting[] {
  const out: LandmarkFitting[] = [];
  for (const s of spots) {
    const at = s.at ?? [];
    const owner = s.field && s.field !== 'moor' ? { owner: s.field } : {};
    const tree = (name: string, [x = NaN, z = NaN]: readonly number[], r: number): number =>
      out.push({ kind: 'tree', name, x, z, hx: r, hz: r, turn: 0, solid: true, round: true, ...owner });
    const turn = s.yaw ?? 0;
    if (s.kind === 'oldGateposts') for (const p of oldGatewaySides(s)) out.push({ kind: 'post', name: 'a post of the old gateposts', x: p.x, z: p.z, hx: GATEPOST_HALF, hz: GATEPOST_HALF, turn, solid: true, ...owner });
    else if (s.kind === 'castRoller') out.push({ kind: 'prop', name: 'the cast roller', x: at[0] ?? NaN, z: at[1] ?? NaN, ...ROLLER_BOX, turn, solid: true, ...owner });
    else if (s.kind === 'loneOak' || s.kind === 'pollardOak') tree(`the ${s.kind}'s trunk`, at, oakTrunk(OAK_SCALE[s.kind]));
    else if (s.kind === 'bigOaks') (s.trees ?? []).forEach((p, i) => tree("a big oak's trunk", p, oakTrunk(OAK_SCALE.bigOaks[i % 4] ?? NaN)));
    else if (s.kind === 'loneAsh' || s.kind === 'deadElm') tree(`the ${s.kind}'s trunk`, at, LANDMARK_TRUNK[s.kind]);
    else if (s.kind === 'brookAlders') for (const p of s.trees ?? []) tree("a brook alder's trunk", p, LANDMARK_TRUNK.brookAlders);
    else if (s.kind === 'farPond') for (const p of s.willows ?? []) tree("an alder's trunk by the far pond", p, LANDMARK_TRUNK.farPond);
  }
  return out;
}

/** The landmarks of `kind` in a layout. */
export const landmarksOf = <L extends { kind: string }>(layout: { fieldLandmarks: L[] }, kind: string): L[] => layout.fieldLandmarks.filter((l) => l.kind === kind);

/** A pond's place: its middle `at` and its radii. */
export interface PondSpot { at: readonly [number, number] | number[]; rx: number; rz: number }

/** A landmark as the layout has it: its kind, and a pond's middle and size where it is one. */
export type LandmarkPlace = { kind: string } & Partial<PondSpot>;

/** The layout's ponds of `kind` (Far Field's, 'farPond') as pond spots. One with no place is a TypeError, as reading its middle always was. */
export function pondsOf(layout: { fieldLandmarks: LandmarkPlace[] }, kind = 'farPond'): PondSpot[] {
  return landmarksOf(layout, kind).map(({ at, rx = NaN, rz = NaN }) => {
    if (!at) throw new TypeError(`a ${kind} with no place`);
    return { at, rx, rz };
  });
}

/** How many stretches the pond's drawn water has round its edge. */
export const SHEET_STEPS = 40;

/** A pond's water as it is drawn: see `pondSheet`. */
export interface PondSheet {
  /** m: the height its flat sheet stands at. */
  level: number;
  /** How far out the ground comes up to the water, a part of the pond's radii, every `SHEET_STEPS`th of the way round. */
  edge: number[];
  /** How far out the sheet is drawn at each: a little inside `edge`. */
  drawn: number[];
  /** Whether (x, z) is under the sheet. */
  covers(x: number, z: number): boolean;
}

/**
 * The water at `spot` as landmarkProps.ts `buildFarPond` draws it, on the ground `heightAt` gives: out to where the dished ground comes up to its
 * level, so it follows the bank on a slope and stops well short of the dish's own edge. On the low side the ground never quite does, and it stops at the
 * top of the bank there: run on past it, the sheet hung 7 to 10 cm over the field (#1686).
 */
export function pondSheet(spot: PondSpot, heightAt: (x: number, z: number) => number, p: typeof POND = POND): PondSheet {
  const [cx = NaN, cz = NaN] = spot.at;
  const TAU = Math.PI * 2;
  const level = heightAt(cx, cz) + p.water;
  const edge: number[] = [];
  for (let i = 0; i < SHEET_STEPS; i++) {
    const a = (i / SHEET_STEPS) * TAU;
    let r = 0;
    let [top, high] = [0, -Infinity];
    for (; r < 1.3; r += 0.02) {
      const ground = heightAt(cx + Math.cos(a) * r * spot.rx, cz + Math.sin(a) * r * spot.rz);
      if (ground > high) [top, high] = [r, ground];
      if (ground >= level - 0.02) break;
    }
    edge.push(Math.min(r, top));
  }
  const drawn = edge.map((r) => r * 0.97);
  const covers = (x: number, z: number): boolean => {
    const [u, v] = [(x - cx) / spot.rx, (z - cz) / spot.rz];
    const at = ((Math.atan2(v, u) / TAU + 1) % 1) * SHEET_STEPS;
    const i = Math.floor(at) % SHEET_STEPS;
    const [near = NaN, far = NaN] = [drawn[i], drawn[(i + 1) % SHEET_STEPS]];
    // The sheet's edge is a straight line from one to the next.
    const turn = TAU / SHEET_STEPS;
    const on = (at - Math.floor(at)) * turn;
    return Math.hypot(u, v) * (near * Math.sin(on) + far * Math.sin(turn - on)) < near * far * Math.sin(turn);
  };
  return { level, edge, drawn, covers };
}

/**
 * How deep the water drawn at `spot` stands, 0..1, 1 from half its depth down: one rule for its ice, a wheel's water and a foot's (#1686). The dish alone has
 * water where a slope leaves none, and none where it runs past. The sheet is worked out the first time it is asked for, as the farm's heights ask for this.
 */
export function pondSheetWater(spot: PondSpot, heightAt: (x: number, z: number) => number, p: typeof POND = POND): (x: number, z: number) => number {
  let sheet: PondSheet | null = null;
  return (x, z) => {
    if (Math.abs(x - (spot.at[0] ?? NaN)) > spot.rx * 1.3 || Math.abs(z - (spot.at[1] ?? NaN)) > spot.rz * 1.3) return 0;
    sheet ??= pondSheet(spot, heightAt, p);
    return sheet.covers(x, z) ? Math.min(1, Math.max(0, (sheet.level - heightAt(x, z)) / (p.water * 0.5))) : 0;
  };
}

/** Ground in a field that is never drilled or driven over: how much of it is at (x, z), 0 to 1, and its ragged outline, metres. */
export interface CropMargin { at(x: number, z: number): number; outline: Array<[number, number]>; middle: readonly [number, number] }

/** m round the field landmarks that stand in a crop, where the drill and the sprayer go by. The trees in the hedges and the meadows have no crop to keep off, and the power line's three poles in Lane Field only have their places until #711 builds them. They want a metre or so each, from `layout.reserved.powerLine.poles`, as the landmark is only one of them. */
export const CROP_KEPT_OFF: Partial<Record<string, number>> = { loneOak: 5.4, oldGateposts: 3.4, castRoller: 2.8 };
/** How far out the pond's margin goes, a part of its dish (`pondShape`): 3 to 5 m past the water. */
const POND_MARGIN = 1.31;
const MARGIN_STEPS = 96;

/** The uncropped margins round the field landmarks of `spots` (#1686): the pond's by its own dish's shape, the others' by `CROP_KEPT_OFF`. */
export function cropMargins(spots: ReadonlyArray<LandmarkPlace & { at?: readonly number[] | null }>): CropMargin[] {
  return spots.flatMap((s) => {
    const [cx, cz] = s.at ?? [];
    const far = CROP_KEPT_OFF[s.kind];
    if (cx === undefined || cz === undefined || (s.kind !== 'farPond' && far === undefined)) return [];
    const ragged = (a: number): number => 1 + 0.045 * Math.sin(a * 5 + cx) + 0.035 * Math.sin(a * 9 + cz) + 0.02 * Math.sin(a * 17 + cx * 2);
    const dish = far === undefined ? pondShape({ at: [cx, cz], rx: s.rx ?? NaN, rz: s.rz ?? NaN }) : null;
    // How far out its edge is along `a`: the dish is as far through at twice the distance as twice it is.
    const edge = (a: number): number => ragged(a) * (dish ? POND_MARGIN / dish.through(cx + Math.cos(a), cz + Math.sin(a)) : far ?? 0);
    return [{
      middle: [cx, cz] as const,
      at: (x: number, z: number): number => 1 - smoothstep(-0.25, 0.25, Math.hypot(x - cx, z - cz) - edge(Math.atan2(z - cz, x - cx))),
      outline: Array.from({ length: MARGIN_STEPS }, (_, i): [number, number] => {
        const a = (i / MARGIN_STEPS) * Math.PI * 2;
        return [cx + Math.cos(a) * edge(a), cz + Math.sin(a) * edge(a)];
      }),
    }];
  });
}

/** A pond's dish: see `pondShape`. */
export interface PondShape {
  through(x: number, z: number): number;
  cut(x: number, z: number): number;
  waterAt(x: number, z: number): number;
}

/**
 * The pond at `spot` (`at`, `rx`, `rz` in metres): how far it is cut into the ground at (x, z), and how far (x, z) is through it, 0 at the middle and 1 at the
 * edge of the dish. The cut is the same shape as the Wet Meadow's (hill.js `pondCut`): flat-bottomed to 30% of the way out, then easing up to the bank.
 */
export function pondShape(spot: PondSpot, p: typeof POND = POND): PondShape {
  const [cx, cz] = spot.at;
  // An irregular outline, not an ellipse: the reach swells and shrinks a tenth or so round the bank.
  const reach = (angle: number): number => 1 + 0.1 * Math.sin(2 * angle + 1.3) + 0.06 * Math.sin(3 * angle + 0.4);
  const through = (x: number, z: number): number => Math.hypot((x - cx) / (spot.rx * p.reach), (z - cz) / (spot.rz * p.reach)) / reach(Math.atan2(z - cz, x - cx));
  return {
    through,
    cut(x: number, z: number): number {
      const r = through(x, z);
      return r >= 1 ? 0 : p.depth * (1 - smoothstep(0.3, 1, r));
    },
    /** 0..1 how deep the water stands at (x, z), by the same rule as the Wet Meadow's pond (hill.js `waterAt`): 1 from half its depth down (#248). */
    waterAt(x: number, z: number): number {
      const r = through(x, z);
      if (r >= 1) return 0;
      const cut = p.depth * (1 - smoothstep(0.3, 1, r));
      return Math.min(1, Math.max(0, (cut - (p.depth - p.water)) / (p.water * 0.5)));
    },
  };
}
