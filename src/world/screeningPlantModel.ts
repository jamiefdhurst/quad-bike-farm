// The pit's screening plant, as a small aggregate plant really stands: a hardcore pad, a feed hopper on legs over a jaw crusher, a conveyor climbing
// to a screen box on springs, a second conveyor from the screen that climbs on trestles to end over the top of a heap, and beside them a diesel
// generator on its skid. Rusted and left, but standing: every part meets the next. Built in a local frame (+x from the hopper to the heap, +z to the
// right, y = 0 the pad's top) and merged per material. The site cabin and the excavator are placed beside it by quarryProps.ts. Since #1003 the long
// conveyor's belt is torn through, its ends hanging and its return run slack, the pad is cracked and mossed, and the cable across the pad is gone;
// the weeds at its footings are placed round `parts.footings` by quarryProps.ts. Since #1594 nothing of it passes through anything it isn't joined to: its
// conveyors are screeningPlantConveyor.ts's, its paint screeningPlantPaint.ts's, and what stops you is a list beside them in plantSite.ts.

import * as THREE from 'three';
import { Parts } from './parts.ts';
import { FIRST_CONVEYOR, PLANT, conveyorBoxes, plantFootings, secondLegs } from './plantSite.ts';
import { hardcoreTexture, beltTexture } from './quarryTextures.ts';
import { concreteTexture } from './kits/concrete.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { chippingGeometry } from './kits/nature.ts';
import { greyedBlack, scaledRust, sheet } from './kits/wornSteel.ts';
import { cableGeometry } from './kits/cables.ts';
import { addRustStreaks, streakMaterial, type RustStreak } from './relicKit.ts';
import { seeded, skipDraws } from './propStreams.ts';
import { rustDraws } from './pitOldDraws.ts';
import { conveyor } from './screeningPlantConveyor.ts';
import { CANOPY, FRAME, MACHINE, bands, bitsTexture, bolts, plantPages, plates, pole, slab, steel, swatch, warningPlate, type Bit, type P3 } from './screeningPlantPaint.ts';
import type { Random } from '../core/saveData.ts';

/** The plant's materials (`plantMaterials`). */
export type PlantMaterials = Record<'hardcore' | 'rust' | 'rustDark' | 'frame' | 'crusher' | 'canopy' | 'belt' | 'dark' | 'concrete' | 'red' | 'box' | 'streak', THREE.MeshStandardMaterial>;

/** A point [x, y] in the plant's frame. */
type P2 = readonly number[];

/** The plant as `buildScreeningPlant` makes it. */
export interface ScreeningPlant {
  group: THREE.Group;
  boxes: number[][];
  parts: {
    head1: number[], tail2: number[], head2: number[], screen: { x: number, y: number, hx: number, hy: number }, legs2: number[], generator: { x: number, z: number },
    torn: number[], footings: ReturnType<typeof plantFootings>,
  };
}

/** What the plant's three old painted steels drew from the pit's stream before #1594, in numbers. */
const OLD_STEEL_DRAWS = 3 * 320;

/** The plant's materials, made once; `wear` draws the years of standing (#1003), `random` what it drew before. The steel's own are from seeds (#1594). */
export function plantMaterials(random: Random, wear: Random = random): PlantMaterials {
  const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const hardcore = hardcoreTexture(random, { wear });
  rustDraws(random); // the numbers its two old rusts and three old paints took, as the relics after it are dealt from the same stream
  rustDraws(random);
  skipDraws(random, OLD_STEEL_DRAWS);
  const pages = plantPages(seeded(15941));
  const rust = scaledRust(seeded(15942));
  const m: PlantMaterials = {
    hardcore: lit({ map: hardcore, roughness: 1 }),
    rust: lit({ map: rust, color: 0xe6dcd2, roughness: 0.95 }),
    rustDark: lit({ map: rust, color: 0xcfc4bb, roughness: 0.95 }),
    frame: lit({ map: pages.frame }),
    crusher: lit({ map: pages.machine }),
    canopy: lit({ map: pages.canopy }),
    belt: lit({ map: beltTexture(wear), roughness: 0.95 }),
    dark: lit({ map: greyedBlack(seeded(15943)) }),
    concrete: lit({ map: concreteTexture(seeded(15944), 'poured'), roughness: 1 }),
    red: lit({ map: bitsTexture(seeded(15945)), roughness: 0.75 }), // the stop button and the cable's cores
    box: lit({ map: galvanisedTexture(seeded(15946), 'weathered'), color: 0xcfcabf, roughness: 0.7, metalness: 0.15 }),
    streak: streakMaterial(seeded(15947)),
  };
  m.streak.color.set(0xa08c78); // old runs gone brown
  m.streak.opacity = 0.7;
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

/** The feed hopper's funnel: half its throat and half its mouth, [half x, y, half z], outside; its plates' thickness measured level. */
const HOPPER = { lo: [0.6, 2.2, 0.5], hi: [1.75, 3.9, 1.45], t: 0.02 };
/** Half the hopper's width (`k` 0) or depth (2), outside, at a height. */
const hopperAt = (k: 0 | 2, y: number): number => HOPPER.lo[k] + ((HOPPER.hi[k] - HOPPER.lo[k]) * (y - HOPPER.lo[1])) / (HOPPER.hi[1] - HOPPER.lo[1]);
const LEG = { x: 1.12, z: 1.75, top: 2.95 };

const four = (x: number, z: number, dx: number, dz: number, y: number): P3[] => [-1, 1].flatMap((i) => [-1, 1].map((k) => [x + i * dx, y, z + k * dz]));

/** The pad and the spoil that fell on it: fines under the crusher and under the screen, run out into low mounds. */
function pad(m: PlantMaterials): Parts {
  const p = new Parts();
  const SIDES = 26;
  const { padX0: x0, padX1: x1, padHz: hz } = PLANT;
  // Hardcore with a skirt of it spreading out round, sunk into the ground and standing a hand's width proud.
  p.box(m.hardcore, x1 - x0, 0.6, hz * 2, (x0 + x1) / 2, -0.3, 0, 0, 3);
  p.box(m.hardcore, x1 - x0 + 1.4, 0.6, hz * 2 + 1.4, (x0 + x1) / 2, -0.63, 0, 0, 3);
  for (const [x, z, r, h, seed] of [[-0.25, 0.1, 0.5, 0.2, 3], [6.2, -0.1, 1.1, 0.26, 5]]) {
    const roll = seeded(seed);
    const geo = new THREE.ConeGeometry(1, 1, SIDES, 6, true).translate(0, 0.5, 0);
    const pos = geo.getAttribute('position');
    const lump = Array.from({ length: SIDES }, () => 0.84 + roll() * 0.3); // run out further here and less there
    const rough = Array.from({ length: SIDES * 7 }, () => 0.82 + roll() * 0.4);
    for (let i = 0; i < pos.count; i++) {
      const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const d = Math.hypot(px, pz);
      const round = ((Math.round((Math.atan2(pz, px) / Math.PI) * (SIDES / 2)) % SIDES) + SIDES) % SIDES;
      const k = lump[round];
      const up = d > 0.99 ? -0.02 : h * (1 - d) ** 1.25 * (d < 0.01 ? 1 : rough[Math.round((1 - py) * 6) * SIDES + round]);
      pos.setXYZ(i, px * r * k, up, pz * r * k * 0.9);
      geo.getAttribute('uv').setXY(i, (px * r + x) / 3, (pz * r + z) / 3);
    }
    geo.computeVertexNormals();
    p.add(m.hardcore, geo, x, 0, z);
    for (let i = 0; i < 9 + r * 16; i++) { // and the stones that rolled off it, and lie on it
      const [a, out, size] = [roll() * Math.PI * 2, (0.35 + roll() * 0.85) * r, 0.018 + roll() ** 2 * 0.05];
      const chip = stone(size).scale(1, 0.55 + roll() * 0.3, 0.7 + roll() * 0.5).rotateY(roll() * 3);
      p.add(m.hardcore, chip, x + Math.cos(a) * out, h * Math.max(0, 1 - out / r) ** 1.25 + size * 0.3, z + Math.sin(a) * out * 0.9);
    }
  }
  return p;
}

/** A stone of the kit's, `size` its radius, for the spill and what was left lying on the plant. */
const stone = (size: number): THREE.BufferGeometry => chippingGeometry().scale(size, size, size);

/** A three-cornered plate for the corner of a leg and a beam, its square corner at the origin, reaching along +x (`right`) or -x and up (`up` 1) or down. */
function gusset(right: boolean, up: number): THREE.BufferGeometry {
  const corners = [[0, 0], [right ? 0.24 : -0.24, 0], [0, up * 0.24]];
  return sheet(new THREE.ExtrudeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006), FRAME, FRAME.parts.small);
}

/** The feed hopper on its legs: a funnel of four welded plates meeting at their corners, each corner held by an angle, a rim round the top, a grid of bars across the mouth and a ladder. */
function hopper(m: PlantMaterials, side: number): Parts {
  const p = new Parts();
  const frame = (part: string, size: P3, at: P3): void => steel(p, m.frame, FRAME, part, size, at);
  const L = LEG;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    steel(p, m.frame, FRAME, sx * sz > 0 ? 'legA' : 'legB', [0.2, L.top, 0.2], [sx * L.x, L.top / 2, sz * L.z], [0, 0, 0], { ends: 'legB', other: 'legA' });
    p.box(m.concrete, 0.46, 0.12, 0.46, sx * L.x, 0.03, sz * L.z, 0, 1);
    frame('plate', [0.34, 0.025, 0.34], [sx * L.x, 0.1, sz * L.z]);
    bolts(p, m.rustDark, four(sx * L.x, sz * L.z, 0.135, 0.135, 0.1115), [0, 1, 0], 0.032);
  }
  for (const sx of [-1, 1]) frame('beam', [0.13, 0.2, 3.5], [sx * 1.15, 2.8, 0]); // the bearers the hopper sits on, along z
  for (const sz of [-1, 1]) {
    for (const y of [0.72, 2.5]) {
      frame('beam', [2.06, 0.13, 0.13], [0, y, sz * L.z]);
      for (const sx of [-1, 1]) bolts(p, m.rustDark, [[0.13, 0.035], [0.13, -0.035], [0.19, 0.035], [0.19, -0.035]].map(([dx, dy]) => [sx * (L.x - dx), y + dy, sz * (L.z + 0.064)]), [0, 0, sz]);
    }
    // Braces between the two beams, one passing in front of the other, each bolted to a gusset welded into the corner at either end of it.
    const e = L.x - 0.17;
    pole(p, m.rustDark, FRAME, [-e, 0.85, sz * (L.z + 0.034)], [e, 2.37, sz * (L.z + 0.034)], 0.028, { sides: 6, open: false });
    pole(p, m.rustDark, FRAME, [e, 0.85, sz * (L.z - 0.034)], [-e, 2.37, sz * (L.z - 0.034)], 0.028, { sides: 6, open: false });
    bolts(p, m.rustDark, [[-e, 0.85], [e, 2.37]].map(([x, y]) => [x + Math.sign(x) * -0.01, y, sz * (L.z + 0.061)]), [0, 0, sz], 0.026);
    for (const sx of [-1, 1]) for (const up of [-1, 1]) p.add(m.frame, gusset(sx < 0, up), sx * (L.x - 0.095), up < 0 ? 2.44 : 0.78, sz * L.z);
  }
  frame('beam', [0.13, 0.13, 3.34], [-L.x, 0.72, 0]); // across the back, which the belt does not pass
  for (const sx of [-1, 1]) frame('beam', [0.13, 0.13, 3.34], [sx * L.x, 2.5, 0]);
  pole(p, m.rustDark, FRAME, [-L.x - 0.034, 0.85, -L.z + 0.17], [-L.x - 0.034, 2.37, L.z - 0.17], 0.028, { sides: 6, open: false }); // and one across it
  p.add(m.frame, gusset(true, 1).rotateY(-Math.PI / 2), -L.x, 0.78, -L.z + 0.095);
  p.add(m.frame, gusset(false, -1).rotateY(-Math.PI / 2), -L.x, 2.44, L.z - 0.095);

  // The funnel: painted outside, bare and rusted in, one plate's edge on the next's the whole way up.
  const { lo, hi, t } = HOPPER;
  const inner = ([x, y, z]: P3): number[] => [x - t, y, z - t];
  ['hopC', 'hopA', 'hopD', 'hopB'].forEach((part, i) => p.add(m.crusher, sheet(plates(bands([lo, hi], [i], false)), MACHINE, MACHINE.parts[part])));
  p.add(m.rust, plates(bands([hi, inner(hi), inner(lo), lo], [0, 1, 2, 3], false)));
  // An angle welded down each corner, a bead of weld along both its edges.
  const [y0, y1] = [2.24, 3.86];
  const [outX, outZ] = [0.007 / Math.cos(Math.atan2(hi[0] - lo[0], hi[1] - lo[1])), 0.007 / Math.cos(Math.atan2(hi[2] - lo[2], hi[1] - lo[1]))];
  const wide = 0.075;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = (y: number, ix: number, iz: number, ox: number, oz: number): number[] => [sx * (hopperAt(0, y) + ox - ix), y, sz * (hopperAt(2, y) + oz - iz)];
    const nx = [sx * (hi[1] - lo[1]), -(hi[0] - lo[0]), 0];
    const nz = [0, -(hi[2] - lo[2]), sz * (hi[1] - lo[1])];
    p.add(m.rustDark, plates([
      { at: [c(y0, 0, 0, outX, outZ), c(y0, 0, wide, outX, 0), c(y1, 0, wide, outX, 0), c(y1, 0, 0, outX, outZ)], out: nx },
      { at: [c(y0, 0, wide, outX, 0), c(y1, 0, wide, outX, 0), c(y1, 0, wide, -0.004, 0), c(y0, 0, wide, -0.004, 0)], out: [0, 0, -sz] },
      { at: [c(y0, 0, 0, outX, outZ), c(y0, wide, 0, 0, outZ), c(y1, wide, 0, 0, outZ), c(y1, 0, 0, outX, outZ)], out: nz },
      { at: [c(y0, wide, 0, 0, outZ), c(y1, wide, 0, 0, outZ), c(y1, wide, 0, 0, -0.004), c(y0, wide, 0, 0, -0.004)], out: [-sx, 0, 0] },
    ]));
    pole(p, m.rustDark, FRAME, c(y0, 0, wide, 0.003, 0), c(y1, 0, wide, 0.003, 0), 0.007, { sides: 5 });
    pole(p, m.rustDark, FRAME, c(y0, wide, 0, 0, 0.003), c(y1, wide, 0, 0, 0.003), 0.007, { sides: 5 });
  }
  // Stiffeners standing off the plates, leaning as they lean.
  const rib = (axis: 0 | 2, sign: number, along: number, from: number, to: number): void => {
    const lean = Math.atan2(hi[axis] - lo[axis], hi[1] - lo[1]);
    const mid = (from + to) / 2;
    const long = (to - from) / Math.cos(lean);
    const out = hopperAt(axis, mid) + 0.032 * Math.cos(lean);
    const y = mid - 0.032 * Math.sin(lean);
    if (axis === 2) steel(p, m.crusher, MACHINE, 'small', [0.014, long, 0.075], [along, y, sign * out], [sign * lean, 0, 0]);
    else steel(p, m.crusher, MACHINE, 'small', [0.075, long, 0.014], [sign * out, y, along], [0, 0, -sign * lean]);
  };
  for (const sz of [-1, 1]) for (const x of [-0.5, 0, 0.5]) rib(2, sz, x, 2.4, 3.815);
  for (const sx of [-1, 1]) for (const z of [-0.5, 0, 0.5]) rib(0, sx, z, 3.08, 3.815); // these from the brackets up
  // The brackets it stands on the bearers by, a plate each, welded to both.
  for (const sx of [-1, 1]) for (const z of [-0.5, 0, 0.5]) {
    p.add(m.frame, sheet(new THREE.ExtrudeGeometry(new THREE.Shape([[1.056, 2.892], [1.2, 2.892], [1.2, 3.085]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.02, bevelEnabled: false }).translate(0, 0, -0.01).rotateY(sx > 0 ? 0 : Math.PI), FRAME, FRAME.parts.small), 0, 0, z);
  }
  // The rim: an angle round the top, mitred, bolted down to the plates; and the grid, bars across the mouth that a lump lands on.
  const rim = (o: number, y: number): number[] => [hi[0] + o, y, hi[2] + o];
  const ring = bands([rim(0.085, 3.82), rim(0.085, 3.945), rim(-0.035, 3.945), rim(-0.035, 3.915), rim(0.06, 3.915), rim(0.06, 3.82)]);
  for (const q of ring) p.add(m.frame, sheet(plates([q]), FRAME, FRAME.parts.beam));
  for (const sz of [-1, 1]) bolts(p, m.rustDark, [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((x) => [x, 3.87, sz * (hi[2] + 0.084)]), [0, 0, sz], 0.026);
  for (const sx of [-1, 1]) bolts(p, m.rustDark, [-1.2, -0.6, 0, 0.6, 1.2].map((z) => [sx * (hi[0] + 0.084), 3.87, z]), [sx, 0, 0], 0.026);
  for (const i of [-5, -4, -3, -2, 0, 1, 2, 3, 4, 5]) steel(p, m.rustDark, FRAME, 'beam', [0.045, 0.06, 2 * hopperAt(2, 3.86) - 0.03], [i * 0.29, 3.868, 0]);
  steel(p, m.rustDark, FRAME, 'beam', [2 * hopperAt(0, 3.815) - 2 * t + 0.016, 0.05, 0.05], [0, 3.815, 0]); // the bar under them that holds them up
  const roll = seeded(15950);
  for (const gap of [-4.5, -3.5, -2.5, 0.5, 1.5, 2.5, 3.5, 4.5]) { // lumps stuck between its bars, each as wide as it takes to sit on the two; where one bar has gone they went through
    const lump = stone(0.14).scale(1, 0.8, 0.9 + roll() * 0.4).rotateX(roll() * 3).rotateY(roll() * 3);
    lump.computeBoundingBox();
    const box = lump.boundingBox ?? new THREE.Box3();
    lump.translate(-(box.min.x + box.max.x) / 2, 0, 0).scale((0.262 + roll() * 0.012) / (box.max.x - box.min.x), 1, 1);
    p.add(m.hardcore, lump, gap * 0.29, 3.9, (roll() - 0.5) * 2.2);
  }
  // A ladder up the generator's side from the pad to the rim, stayed to the frame at two heights and to the rim.
  const z = side * (L.z + 0.34);
  for (const dx of [-0.2, 0.2]) {
    steel(p, m.frame, FRAME, 'legA', [0.05, 4.1, 0.05], [-0.6 + dx, 2.05, z]);
    for (const y of [0.72, 2.5]) steel(p, m.frame, FRAME, 'small', [0.03, 0.03, 0.28], [-0.6 + dx, y, side * (L.z + 0.19)]);
    steel(p, m.frame, FRAME, 'small', [0.03, 0.03, 0.57], [-0.6 + dx, 3.88, side * 1.81]);
  }
  for (let y = 0.35; y < 3.9; y += 0.3) pole(p, m.frame, FRAME, [-0.8, y, z], [-0.4, y, z], 0.014, { sides: 6 });
  return p;
}

/** A cast flywheel on a shaft along z, its rim heavy, its web thin and its hub long. */
function flywheel(p: Parts, m: PlantMaterials, x: number, y: number, z: number): void {
  const profile = [[0.001, -0.08], [0.1, -0.08], [0.11, -0.025], [0.44, -0.018], [0.45, -0.055], [0.54, -0.055], [0.55, -0.045], [0.55, 0.045], [0.54, 0.055], [0.45, 0.055], [0.44, 0.018], [0.11, 0.025], [0.1, 0.08], [0.001, 0.08]];
  const geo = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 28).toNonIndexed(); // each facet lit by itself along the profile, so its edges are edges
  const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.2, pos.getZ(i) / 1.2 + pos.getY(i));
  geo.computeVertexNormals();
  p.add(m.rustDark, geo, x, y, z, Math.PI / 2);
}

/** An electric motor lying along z about `at`, `r` its body's radius and `long` its length: fins along it, a cowl over its fan, a bell and a shaft at the other (`way`) end, and a terminal box. */
function motor(p: Parts, m: PlantMaterials, [x, y, z]: P3, r: number, long: number, way: number): void {
  p.wheel(m.dark, r, long, x, y, z, 16);
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * Math.PI * 2;
    if (Math.sin(a) < -0.85) continue; // none where its feet are
    p.add(m.dark, new THREE.BoxGeometry(0.034, 0.008, long * 0.72), x + Math.cos(a) * (r + 0.012), y + Math.sin(a) * (r + 0.012), z, 0, 0, a);
  }
  p.wheel(m.rustDark, r + 0.03, long * 0.16, x, y, z - way * long * 0.44, 18); // the fan's cowl
  p.wheel(m.dark, r * 0.7, 0.008, x, y, z - way * (long * 0.52 + 0.004), 14); // and its grille
  p.wheel(m.rustDark, r + 0.018, long * 0.1, x, y, z + way * long * 0.47, 18); // the bell it turns in, bolted round
  bolts(p, m.rustDark, [0, 1, 2, 3, 4, 5].map((i) => [x + Math.cos((i * Math.PI) / 3) * r * 0.82, y + Math.sin((i * Math.PI) / 3) * r * 0.82, z + way * long * 0.52]), [0, 0, way], r * 0.14);
  p.wheel(m.rustDark, r * 0.17, 0.24, x, y, z + way * (long * 0.5 + 0.1), 10);
  p.box(m.box, r * 0.95, r * 0.5, r * 0.95, x, y + r * 1.27, z + 0.01, 0, 0.5); // the terminal box, its lid and what is left of its cable
  p.box(m.box, r * 1.05, 0.012, r * 1.05, x, y + r * 1.27 + r * 0.25 + 0.004, z + 0.01, 0, 0.4);
  const side = x + r * 0.47;
  p.add(m.rustDark, new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8).rotateZ(Math.PI / 2), side + 0.01, y + r * 1.27, z + 0.01);
  p.add(m.red, swatch(cableGeometry([[side + 0.02, y + r * 1.27, z + 0.01], [side + 0.07, y + r * 1.25, z + 0.015], [side + 0.1, y + r * 0.9, z + 0.02]], 0.01, { sag: 0, steps: 5, radial: 6 }), 'black'));
}

/** The jaw crusher under the hopper's throat: a ribbed cast body on a stand, a flywheel each side, a guard over one of them, and its motor on a bracket. */
function crusher(m: PlantMaterials): Parts {
  const p = new Parts();
  const body = (part: string, size: P3, at: P3, ends = part): void => steel(p, m.crusher, MACHINE, part, size, at, [0, 0, 0], { ends });
  steel(p, m.crusher, MACHINE, 'bodyA', [1.6, 1.2, 1.24], [0, 1.6, 0], [0, 0, 0], { ends: 'bodyEnd', other: 'bodyB' });
  p.box(m.rustDark, 1.7, 0.16, 1.3, 0, 2.2, 0, 0, 1.2); // the feed plate on top, which the hopper's throat is welded into
  steel(p, m.crusher, MACHINE, 'beamB', [1.76, 0.045, 1.36], [0, 2.245, 0], [0, 0, 0], { ends: 'lid' }); // in two flanges bolted face to face
  steel(p, m.crusher, MACHINE, 'beam', [1.755, 0.045, 1.355], [0, 2.19, 0], [0, 0, 0], { ends: 'lid' });
  for (const sz of [-1, 1]) bolts(p, m.rustDark, [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((x) => [x, 2.27, sz * 0.645]), [0, 1, 0], 0.03);
  for (const sx of [-1, 1]) bolts(p, m.rustDark, [-0.4, 0, 0.4].map((z) => [sx * 0.845, 2.27, z]), [0, 1, 0], 0.03);
  p.box(m.rustDark, 1.3, 0.1, 1.36, 0, 1.0, 0, 0, 1.2); // the discharge frame under it
  for (const y of [1.22, 1.96]) body('beam', [1.68, 0.05, 1.31], [0, y, 0]); // the flanges its halves are bolted by
  for (const y of [1.2475, 1.9875]) for (const sx of [-1, 1]) bolts(p, m.rustDark, [-0.5, -0.25, 0, 0.25, 0.5].map((z) => [sx * 0.822, y - 0.0025, z]), [0, 1, 0], 0.03);
  for (const sx of [-1, 1]) for (const z of [-0.45, -0.15, 0.15, 0.45]) body('small', [0.07, 0.72, 0.035], [sx * 0.822, 1.59, z]);
  for (const sz of [-1, 1]) {
    p.wheel(m.rustDark, 0.16, 0.08, 0, 1.6, sz * 0.65, 14); // the bearing's housing
    flywheel(p, m, 0, 1.6, sz * 0.745);
    bolts(p, m.rustDark, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3) * 0.06, 1.6 + Math.sin((i * Math.PI) / 3) * 0.06, sz * 0.823]), [0, 0, sz], 0.022);
  }
  // The guard over the right wheel, on four stays off the body, with a folded edge.
  steel(p, m.crusher, MACHINE, 'bodyB', [1.3, 1.07, 0.02], [0, 1.615, 0.962], [0, 0, 0], { ends: 'small' });
  for (const sy of [-1, 1]) body('beam', [1.32, 0.02, 0.07], [0, 1.615 + sy * 0.53, 0.95]);
  for (const sx of [-1, 1]) body('small', [0.02, 1.04, 0.066], [sx * 0.645, 1.615, 0.95]);
  for (const sx of [-1, 1]) for (const y of [1.14, 2.08]) pole(p, m.rustDark, FRAME, [sx * 0.6, y, 0.6], [sx * 0.6, y, 0.96], 0.018, { sides: 6 });
  bolts(p, m.rustDark, [-1, 1].flatMap((sx) => [1.14, 2.08].map((y) => [sx * 0.6, y, 0.971])), [0, 0, 1], 0.026);
  // The motor: finned, on a bracket off the discharge frame with two struts under it.
  body('small', [0.7, 0.05, 0.94], [-0.2, 1.0, 1.1]);
  for (const x of [-0.45, 0.05]) pole(p, m.rustDark, FRAME, [x, 0.98, 1.5], [x, 0.6, 0.64], 0.022, { sides: 6 });
  motor(p, m, [-0.2, 1.3, 1.235], 0.17, 0.5, -1);
  for (const dx of [-0.12, 0.12]) p.box(m.dark, 0.07, 0.12, 0.35, -0.2 + dx, 1.08, 1.23, 0, 1);
  // The stand: four posts, a beam along each side for the crusher's frame to sit on, and the tie between them.
  for (const sz of [-1, 1]) {
    steel(p, m.frame, FRAME, 'beam', [1.62, 0.11, 0.1], [0, 0.898, sz * 0.64]);
    for (const x of [-0.72, 0.72]) {
      steel(p, m.frame, FRAME, 'legB', [0.09, 0.87, 0.09], [x, 0.415, sz * 0.64]);
      steel(p, m.frame, FRAME, 'small', [0.2, 0.016, 0.2], [x, 0.006, sz * 0.64]);
    }
  }
  steel(p, m.frame, FRAME, 'beam', [0.06, 0.06, 1.2], [-0.72, 0.3, 0]);
  // Rubber skirts hung either side of the belt's tail, bolted to the discharge frame.
  for (const sz of [-1, 1]) {
    p.box(m.dark, 1.1, 0.2, 0.014, 0.05, 0.86, sz * 0.535, 0, 1);
    steel(p, m.rustDark, FRAME, 'beam', [1.06, 0.04, 0.008], [0.05, 0.93, sz * 0.545]);
  }
  return p;
}

/** A conveyor's tail posts, from the pad up to its tail's bearings. */
function tailPosts(p: Parts, m: PlantMaterials, [x, y]: P2): void {
  for (const sz of [-1, 1]) {
    steel(p, m.frame, FRAME, 'legA', [0.09, y - 0.01, 0.05], [x, (y - 0.05) / 2, sz * 0.51]);
    steel(p, m.frame, FRAME, 'small', [0.2, 0.016, 0.16], [x, 0.006, sz * 0.52]);
  }
}

/** The screen: a deep box on four coil springs on posts, lower at its feed end where the belt comes in over it, a lid with a feed box on it, and its chute. */
function screen(m: PlantMaterials): Parts {
  const p = new Parts();
  for (const sx of [4.7, 8.1]) {
    for (const sz of [-1, 1]) {
      steel(p, m.frame, FRAME, 'legA', [0.16, 0.95, 0.16], [sx, 0.475, sz]);
      p.box(m.concrete, 0.4, 0.12, 0.4, sx, 0.03, sz, 0, 1);
      steel(p, m.frame, FRAME, 'small', [0.3, 0.02, 0.3], [sx, 0.095, sz]);
      bolts(p, m.rustDark, four(sx, sz, 0.115, 0.115, 0.104), [0, 1, 0], 0.028);
      const coil = Array.from({ length: 25 }, (_, i) => [sx + Math.cos((i * Math.PI) / 3) * 0.05, 0.968 + (i * 0.176) / 24, sz * 0.7 + Math.sin((i * Math.PI) / 3) * 0.05]);
      const spring = cableGeometry(coil, 0.012, { sag: 0, steps: 1, radial: 5 });
      spring.setAttribute('uv', new THREE.Float32BufferAttribute(coilUv(spring.getAttribute('position').count), 2));
      p.add(m.rustDark, spring);
      for (const y of [0.962, 1.147]) p.add(m.rustDark, new THREE.CylinderGeometry(0.075, 0.075, 0.014, 12), sx, y, sz * 0.7);
    }
    steel(p, m.frame, FRAME, 'beam', [0.13, 0.12, 2.1], [sx, 0.9, 0]);
    pole(p, m.rustDark, FRAME, [sx, 0.15, -1.0], [sx, 0.85, 1.0], 0.024, { sides: 6 });
  }
  for (const sz of [-1, 1]) steel(p, m.frame, FRAME, 'beam', [3.3, 0.08, 0.06], [6.4, 0.35, sz]); // the ties along between its posts
  const shape = new THREE.Shape([[4.4, 1.15], [8.4, 1.15], [8.4, 1.85], [5.08, 1.85], [4.96, 1.7], [4.4, 1.7]].map(([x, y]) => new THREE.Vector2(x, y)));
  p.add(m.crusher, sheet(new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false }).translate(0, 0, -0.8), MACHINE, MACHINE.parts.screenA, { other: MACHINE.parts.screenB, ends: MACHINE.parts.screenEnd }));
  const body = (part: string, size: P3, at: P3): void => steel(p, m.crusher, MACHINE, part, size, at);
  for (const sz of [-1, 1]) {
    // A flange along its foot and its top, ribs between them, and a row of rivets along each seam.
    body('beam', [3.96, 0.05, 0.05], [6.4, 1.185, sz * 0.823]);
    body('beamB', [3.24, 0.05, 0.05], [6.76, 1.79, sz * 0.823]);
    body('beamB', [0.54, 0.05, 0.05], [4.675, 1.67, sz * 0.823]);
    for (const x of [4.45, 5.3, 7.5, 8.35]) body('small', [0.045, x < 5 ? 0.48 : 0.56, 0.063], [x, x < 5 ? 1.445 : 1.487, sz * 0.824]);
    bolts(p, m.rustDark, Array.from({ length: 13 }, (_, i) => [4.62 + i * 0.3, 1.24, sz * 0.799]), [0, 0, sz], 0.024, 'rivet');
    bolts(p, m.rustDark, Array.from({ length: 10 }, (_, i) => [5.45 + i * 0.3, 1.735, sz * 0.799]), [0, 0, sz], 0.024, 'rivet');
    // The eccentric shaft that shakes it, its bearing bolted through each side.
    p.wheel(m.rustDark, 0.17, 0.05, 6.4, 1.49, sz * 0.815, 18);
    p.wheel(m.rustDark, 0.1, 0.1, 6.4, 1.49, sz * 0.83, 14);
    bolts(p, m.rustDark, [0, 1, 2, 3, 4, 5].map((i) => [6.4 + Math.cos((i * Math.PI) / 3) * 0.135, 1.49 + Math.sin((i * Math.PI) / 3) * 0.135, sz * 0.839]), [0, 0, sz], 0.026);
  }
  steel(p, m.crusher, MACHINE, 'beam', [3.4, 0.08, 1.8], [6.8, 1.888, 0], [0, 0, 0], { ends: 'lid' }); // the lid, standing proud of it
  bolts(p, m.rustDark, [-1, 1].flatMap((sz) => [5.3, 6.5, 7.4, 8.3].map((x) => [x, 1.927, sz * 0.84])), [0, 1, 0], 0.03);
  for (const [x, z] of [[7.9, 0.3], [7.9, -0.45]]) pole(p, m.rustDark, FRAME, [x - 0.1, 1.965, z], [x + 0.1, 1.965, z], 0.01, { sides: 6 }); // its lifting handles
  for (const [x, z] of [[7.9, 0.3], [7.9, -0.45]]) for (const dx of [-0.1, 0.1]) pole(p, m.rustDark, FRAME, [x + dx, 1.92, z], [x + dx, 1.967, z], 0.01, { sides: 6, open: false });
  for (const y of [1.19, 1.664]) body('beam', [0.05, 0.05, 1.62], [4.379, y, 0]);
  // The way in: a hole cut in the lid under the belt's head, its edge turned up, the screen's mesh across it and a few stones still lying there.
  const mouth = { x0: 5.56, x1: 6.12, z: 0.62, y: 1.934 };
  const [mx, mw] = [(mouth.x0 + mouth.x1) / 2, mouth.x1 - mouth.x0];
  p.add(m.red, swatch(new THREE.BoxGeometry(mw, 0.008, mouth.z * 2), 'hole'), mx, mouth.y, 0);
  for (let x = mouth.x0 + 0.07; x < mouth.x1; x += 0.07) p.box(m.rustDark, 0.012, 0.012, mouth.z * 2, x, mouth.y + 0.0095, 0, 0, 1.2);
  for (let z = -mouth.z + 0.0775; z < mouth.z; z += 0.0775) p.box(m.rustDark, mw, 0.006, 0.012, mx, mouth.y + 0.009, z, 0, 1.2);
  for (const sz of [-1, 1]) p.box(m.rustDark, mw + 0.05, 0.045, 0.02, mx, 1.95, sz * (mouth.z + 0.01), 0, 1.2);
  for (const x of [mouth.x0 - 0.01, mouth.x1 + 0.01]) p.box(m.rustDark, 0.02, 0.043, mouth.z * 2, x, 1.95, 0, 0, 1.2);
  const roll = seeded(15949);
  for (let i = 0; i < 9; i++) p.add(m.hardcore, stone(0.03 + roll() * 0.03).scale(1, 0.7, 0.85), 5.66 + roll() * 0.36, 1.975, (roll() - 0.5) * 1.05, roll() * 3, roll() * 3);
  // The feed box on the lid under the first conveyor's head: two cheeks and a front, open at the back where the belt comes in.
  for (const sz of [-1, 1]) p.add(m.rust, slab([[5.16, 1.91, sz * 0.75], [6.2, 1.91, sz * 0.75], [6.2, 2.46, sz * 0.75], [5.16, 2.3, sz * 0.75]], [0, 0, sz], 0.02));
  p.add(m.rust, slab([[6.19, 1.904, -0.745], [6.19, 1.904, 0.745], [6.19, 2.48, 0.745], [6.19, 2.48, -0.745]], [1, 0, 0], 0.02));
  for (const sz of [-1, 1]) steel(p, m.rustDark, FRAME, 'beam', [1.0, 0.045, 0.03], [5.68, 1.95, sz * 0.764]);
  steel(p, m.rustDark, FRAME, 'beam', [0.03, 0.045, 1.48], [6.204, 1.95, 0]);
  for (const sz of [-1, 1]) { // an angle round its top and up its front corners, bolted
    const lean = Math.atan2(0.16, 1.04);
    steel(p, m.frame, FRAME, 'beam', [1.06, 0.045, 0.036], [5.69, 2.372, sz * 0.77], [0, 0, lean]);
    steel(p, m.frame, FRAME, 'beam', [0.05, 0.5, 0.026], [6.17, 2.19, sz * 0.77]);
    steel(p, m.frame, FRAME, 'small', [0.04, 0.37, 0.028], [5.6, 2.145, sz * 0.769]); // and a stiffener up each cheek
    bolts(p, m.rustDark, [5.3, 5.56, 5.84, 6.1].map((x) => [x, 2.372 + (x - 5.69) * Math.tan(lean), sz * 0.788]), [0, 0, sz], 0.022);
  }
  steel(p, m.frame, FRAME, 'beam', [0.036, 0.045, 1.56], [6.21, 2.462, 0]);
  // The motor on the lid, finned, on its plate.
  steel(p, m.frame, FRAME, 'plate', [0.44, 0.03, 0.5], [6.9, 1.94, -0.35]);
  motor(p, m, [6.9, 2.1, -0.35], 0.115, 0.36, 1);
  p.wheel(m.rustDark, 0.09, 0.05, 6.9, 2.1, -0.06, 16); // the pulley on its shaft, its belt long gone
  for (const dx of [-0.09, 0.09]) p.box(m.dark, 0.05, 0.1, 0.28, 6.9 + dx, 1.99, -0.35, 0, 1);
  // The chute out to the second belt: a floor that narrows to fall inside the belt's sides, and a board up each edge of it.
  const [hx, hy, lx, ly] = [8.37, 1.53, 8.95, 1.06];
  const down = [hy - ly, lx - hx, 0];
  p.add(m.rust, slab([[hx, hy, -0.6], [hx, hy, 0.6], [lx, ly, 0.36], [lx, ly, -0.36]], down, 0.014));
  for (const sz of [-1, 1]) p.add(m.rust, slab([[hx, hy - 0.016, sz * 0.61], [lx, ly - 0.016, sz * 0.37], [lx, ly + 0.2, sz * 0.37], [hx, hy + 0.28, sz * 0.61]], [0.24, 0, sz * 0.58], 0.016));
  steel(p, m.rustDark, FRAME, 'beam', [0.03, 0.05, 1.2], [8.41, 1.505, 0]);
  p.add(m.red, swatch(new THREE.BoxGeometry(0.008, 0.2, 1.14), 'hole'), 8.4, 1.645, 0); // the slot it comes out by
  steel(p, m.rustDark, FRAME, 'beam', [0.03, 0.04, 1.2], [8.415, 1.76, 0]);
  return p;
}

/** Texture coordinates for a spring's wire: a small patch of the rust. */
const coilUv = (n: number): number[] => Array.from({ length: n * 2 }, (_, i) => ((i * 0.37) % 1) * 0.25);

/** The diesel generator beside the screen, on its skid: a tank, a canopy with louvres and doors, an exhaust with a rain cap. */
function generator(m: PlantMaterials, g: { x: number; z: number }, near: number): Parts {
  const p = new Parts();
  for (const sz of [-0.55, 0.55]) steel(p, m.frame, FRAME, 'beam', [2.9, 0.14, 0.13], [g.x, 0.07, g.z + sz]);
  for (const dx of [-1.2, 0, 1.2]) steel(p, m.frame, FRAME, 'beam', [0.12, 0.12, 1.16], [g.x + dx, 0.19, g.z]);
  p.box(m.rustDark, 2.46, 0.38, 1.04, g.x, 0.405, g.z, 0, 1.2); // the tank under it
  for (const sz of [-1, 1]) { // its seam, and the straps that hold it down
    steel(p, m.frame, FRAME, 'beam', [2.5, 0.03, 0.02], [g.x, 0.43, g.z + sz * 0.525]);
    for (const dx of [-0.8, 0.8]) steel(p, m.frame, FRAME, 'small', [0.06, 0.34, 0.016], [g.x + dx, 0.4, g.z + sz * 0.533]);
  }
  p.wheel(m.dark, 0.045, 0.06, g.x - 1.0, 0.5, g.z + near * 0.54, 10); // its filler
  steel(p, m.canopy, CANOPY, 'sideA', [2.5, 1.2, 1.1], [g.x, 1.18, g.z], [0, 0, 0], { ends: 'end', other: 'sideB' });
  steel(p, m.canopy, CANOPY, 'sideA', [2.64, 0.05, 1.24], [g.x, 1.8, g.z], [0, 0, 0], { ends: 'roof' }); // the roof, overhanging
  const face = (z: number): number => g.z + near * (0.55 + z);
  // The louvres on the near side: a dark opening, its frame, and slats across it tipped to shed the rain.
  p.box(m.dark, 0.92, 0.62, 0.02, g.x - 0.62, 1.12, face(-0.004), 0, 1);
  for (const sy of [-1, 1]) steel(p, m.canopy, CANOPY, 'sideA', [1.0, 0.045, 0.034], [g.x - 0.62, 1.12 + sy * 0.325, face(0.012)]);
  for (const sx of [-1, 1]) steel(p, m.canopy, CANOPY, 'sideA', [0.045, 0.605, 0.03], [g.x - 0.62 + sx * 0.478, 1.12, face(0.012)]);
  for (let i = 0; i < 8; i++) steel(p, m.canopy, CANOPY, 'sideA', [0.93, 0.062, 0.006], [g.x - 0.62, 0.86 + i * 0.074, face(0.019)], [-near * 0.7, 0, 0]);
  // A door each side, proud of the canopy, on two hinges with a handle.
  for (const [s, x, part] of [[near, 0.65, 'doorC'], [-near, -0.6, 'doorA'], [-near, 0.6, 'doorB']] as const) {
    const at = (z: number): number => g.z + s * (0.55 + z);
    steel(p, m.canopy, CANOPY, part, [0.94, 1.02, 0.024], [g.x + x, 1.16, at(0.008)]);
    for (const dy of [-0.33, 0.33]) {
      p.rod(m.rustDark, [g.x + x + 0.476, 1.16 + dy - 0.05, at(0.022)], [g.x + x + 0.476, 1.16 + dy + 0.05, at(0.022)], 0.012, 0.012, 8);
      p.box(m.rustDark, 0.1, 0.05, 0.008, g.x + x + 0.43, 1.16 + dy, at(0.023), 0, 1.2);
    }
    p.box(m.dark, 0.06, 0.16, 0.014, g.x + x - 0.38, 1.1, at(0.025), 0, 1);
    p.box(m.rustDark, 0.025, 0.12, 0.02, g.x + x - 0.38, 1.1, at(0.04), 0, 1.2);
  }
  // On the far side, which faces out: louvres let into one door, the gauges' window and the maker's plate on the other.
  const far = (z: number): number => g.z - near * (0.55 + z);
  p.box(m.dark, 0.6, 0.36, 0.01, g.x - 0.54, 1.4, far(0.0185), 0, 1);
  for (let i = 0; i < 5; i++) steel(p, m.canopy, CANOPY, 'sideA', [0.61, 0.07, 0.006], [g.x - 0.54, 1.26 + i * 0.07, far(0.036)], [near * 0.7, 0, 0]);
  steel(p, m.canopy, CANOPY, 'sideA', [0.34, 0.24, 0.014], [g.x + 0.68, 1.46, far(0.0265)]);
  p.box(m.dark, 0.28, 0.18, 0.006, g.x + 0.68, 1.46, far(0.034), 0, 1);
  p.box(m.box, 0.2, 0.1, 0.005, g.x + 0.68, 1.2, far(0.0215), 0, 0.5);
  p.box(m.box, 0.14, 0.14, 0.04, g.x + 0.65, 1.52, face(0.036), 0, 1); // the stop button's box, on the near door
  p.add(m.red, swatch(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateX(Math.PI / 2), 'red'), g.x + 0.65, 1.52, face(0.068));
  pole(p, m.rustDark, FRAME, [g.x + 1.0, 1.8, g.z - near * 0.2], [g.x + 1.0, 2.7, g.z - near * 0.2], 0.05, { sides: 12 });
  p.add(m.rustDark, new THREE.CylinderGeometry(0.085, 0.085, 0.02, 12), g.x + 1.0, 1.832, g.z - near * 0.2);
  p.add(m.rustDark, new THREE.CylinderGeometry(0.07, 0.07, 0.008, 12), g.x + 1.03, 2.74, g.z - near * 0.2, 0, 0, 0.5); // its flap, dropped half open
  p.box(m.rustDark, 0.05, 0.05, 0.03, g.x + 1.052, 2.705, g.z - near * 0.2, 0, 1.2);
  for (const dx of [-0.9, 0.55]) p.add(m.rustDark, new THREE.TorusGeometry(0.04, 0.01, 6, 12).translate(0, 0.045, 0), g.x + dx, 1.82, g.z); // its lifting eyes
  return p;
}

/**
 * The junction box (#1594): a grey steel box at standing height on the hopper's back leg on the generator's side, where you come to the plant, held off the leg
 * by two channels, its lid screwed on, a conduit up out of it, and out of the gland under it what is left of the crusher's cable, sawn off (#1003), its cores
 * splayed and their copper showing.
 */
function junctionBox(m: PlantMaterials, side: number): Parts {
  const p = new Parts();
  const [x, y, z] = [-LEG.x - 0.1, 1.42, side * LEG.z];
  for (const dy of [-0.11, 0.11]) {
    p.box(m.box, 0.03, 0.04, 0.34, x - 0.014, y + dy, z, 0, 0.5);
    bolts(p, m.rustDark, [-0.15, 0.15].map((dz) => [x - 0.029, y + dy, z + dz]), [-1, 0, 0], 0.018);
  }
  p.box(m.box, 0.12, 0.32, 0.25, x - 0.088, y, z, 0, 0.5);
  p.box(m.box, 0.016, 0.34, 0.27, x - 0.155, y, z, 0, 0.45); // the lid, lapped over it
  bolts(p, m.rustDark, [-0.15, 0.15].flatMap((dy) => [-0.115, 0.115].map((dz) => [x - 0.163, y + dy, z + dz])), [-1, 0, 0], 0.018, 'dome');
  for (const dy of [-0.1, 0.1]) { // its hinges
    p.box(m.box, 0.045, 0.045, 0.006, x - 0.12, y + dy, z + 0.1275, 0, 0.5);
    p.rod(m.rustDark, [x - 0.147, y + dy - 0.03, z + 0.14], [x - 0.147, y + dy + 0.03, z + 0.14], 0.007, 0.007, 8);
  }
  p.add(m.red, warningPlate(0.13, 0.081), x - 0.1665, y + 0.04, z); // the warning plate, faded
  // Two glands under it, one with nothing left in it and one with the stub.
  const under = y - 0.16;
  const cx = x - 0.088;
  for (const dz of [-0.06, 0.05]) {
    p.add(m.rustDark, new THREE.CylinderGeometry(0.032, 0.032, 0.022, 6), cx, under - 0.01, z + dz);
    p.add(m.box, new THREE.CylinderGeometry(0.02, 0.024, 0.03, 10), cx, under - 0.034, z + dz);
  }
  const cut = [cx - 0.1, under - 0.47, z + 0.1];
  const cable = (pts: readonly P3[], r: number, bit: Bit): void => void p.add(m.red, swatch(cableGeometry(pts, r, { sag: 0, steps: 6, radial: 8 }), bit));
  const sheath = cableGeometry([[cx, under - 0.045, z + 0.05], [cx - 0.005, under - 0.2, z + 0.052], [cx - 0.04, under - 0.36, z + 0.07], cut], 0.0165, { sag: 0, steps: 7, radial: 10 });
  sheath.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: sheath.getAttribute('position').count }, (_, i) => [Math.floor(i / 10) * 0.03, (i % 10) * 0.011]).flat(), 2));
  p.add(m.dark, sheath);
  const way = [-0.5, -0.8, 0.28];
  ([['brown', -0.022, 0.012], ['black', 0.016, 0.02], ['blue', -0.004, -0.02], ['green', 0.022, -0.012]] as const).forEach(([bit, a, b], i) => {
    const root = [cut[0] - way[0] * 0.012 + b * 0.25, cut[1] - way[1] * 0.012, cut[2] - way[2] * 0.012 + a * 0.3];
    const tip = [cut[0] + way[0] * 0.06 + b * 1.1, cut[1] + way[1] * (0.055 + i * 0.008), cut[2] + way[2] * 0.06 + a * 1.3];
    cable([root, [(root[0] + tip[0]) / 2 + b * 0.3, (root[1] + tip[1]) / 2, (root[2] + tip[2]) / 2 + a * 0.3], tip], 0.0055, bit);
    const end = [tip[0] + way[0] * 0.035 + b * 0.5, tip[1] + way[1] * 0.032, tip[2] + way[2] * 0.03 + a * 0.5];
    cable([[tip[0] - way[0] * 0.004, tip[1] - way[1] * 0.004, tip[2] - way[2] * 0.004], end], 0.0036, 'copper');
  });
  // The conduit up out of it and along the back beam to where the crusher's own cable came down, cut off there as well.
  const top = 2.36;
  const pipe = cableGeometry([[cx, y + 0.15, z], [cx, top - 0.14, z], [cx, top, z - side * 0.14], [cx, top, side * 0.3]], 0.0165, { sag: 0, steps: 6, radial: 10 });
  pipe.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: pipe.getAttribute('position').count }, (_, i) => [Math.floor(i / 10) * 0.06, (i % 10) * 0.02]).flat(), 2));
  p.add(m.box, pipe);
  p.add(m.box, new THREE.CylinderGeometry(0.026, 0.026, 0.025, 10), cx, y + 0.17, z);
  const left = cableGeometry([[cx, top, side * 0.34], [cx, top, side * 0.27], [cx - 0.01, top - 0.05, side * 0.2], [cx - 0.01, top - 0.17, side * 0.18]], 0.011, { sag: 0, steps: 6, radial: 8 });
  p.add(m.red, swatch(left, 'black')); // what is left of the cable it carried, hanging out of its end
  p.add(m.red, swatch(cableGeometry([[cx - 0.01, top - 0.165, side * 0.1805], [cx - 0.016, top - 0.2, side * 0.176]], 0.005, { sag: 0, steps: 2, radial: 6 }), 'copper'));
  for (const [cy, cz, deep] of [[1.95, z, 0.075], [2.47, side * 1.3, 0.11], [2.47, side * 0.6, 0.11]]) { // the clips that hold it to the leg, and to the beam
    const hang = cy > 2.4;
    const back = hang ? -LEG.x - 0.06 : x + 0.004;
    p.box(m.box, back - cx + 0.026, 0.02, 0.025, (back + cx - 0.026) / 2, cy, cz, 0, 0.5);
    if (hang) {
      p.box(m.box, 0.02, deep - 0.012, 0.016, cx - 0.012, cy - (deep - 0.004) / 2 + 0.003, cz, 0, 0.5);
      p.wheel(m.box, 0.022, 0.024, cx, cy - deep, cz, 10); // its strap, round the pipe
    }
    else p.box(m.box, 0.012, 0.05, 0.05, cx - 0.015, cy, cz, 0, 0.5);
  }
  return p;
}

/** Rust run down from bolts and seams where the rain has brought it, each on a face square to the plant. */
function streaks(m: PlantMaterials, g: { x: number; z: number }, side: number): Parts {
  const p = new Parts();
  const list: RustStreak[] = [];
  const roll = seeded(15948);
  const row = (n: number, normal: string, at: (i: number) => P3, len: number, w: number): void => {
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at(i);
      list.push({ x, y, z, normal, len: len * (0.55 + roll() * 0.7), w: w * (0.7 + roll() * 0.6) });
    }
  };
  for (const s of [-1, 1]) {
    const out = s > 0 ? '+z' : '-z';
    row(5, out, (i) => [5.62 + i * 0.48 + (i > 1 ? 0.25 : 0) + roll() * 0.12, 1.71, s * 0.8], 0.3, 0.07); // the screen's sides, off its rivets
    for (const sx of [-1, 1]) {
      row(1, out, () => [sx * LEG.x + 0.03, 2.41, s * (LEG.z + 0.1)], 0.6, 0.07); // the hopper's legs, below the beams' ends
      row(1, sx > 0 ? '+x' : '-x', () => [sx * (LEG.x + 0.1), 2.66, s * LEG.z - 0.03], 0.7, 0.07);
    }
    row(3, out, (i) => [g.x - 1.05 + i * 1.05 + roll() * 0.1, 1.74, g.z + s * 0.55], 0.45, 0.07); // the generator's, from under its roof
  }
  row(1, '-x', () => [-0.8, 1.19, 0.3], 0.16, 0.06);
  for (const dz of [-0.115, 0.115]) row(1, '-x', () => [-LEG.x - 0.263, 1.56, side * LEG.z + dz], 0.11, 0.018); // down the junction box's lid from its screws
  addRustStreaks(p, m.streak, list.filter((q) => !(q.y > 2 && q.x < -1 && q.normal === '-x' && Math.sign(q.z) === side))); // but not behind the junction box
  return p;
}

/** The plant's assemblies, each by itself, in the order they are put together: the pad, the hopper, the crusher, the two conveyors, the screen, the generator, the junction box and the rust run down them. */
export function plantAssemblies(
  m: PlantMaterials, { headX, headY, ground, side = -1 }: { headX: number, headY: number, ground: (x: number, z: number) => number, side?: number },
): Record<'pad' | 'hopper' | 'crusher' | 'conveyor1' | 'conveyor2' | 'screen' | 'generator' | 'junctionBox' | 'streaks', Parts> {
  const floorAt = (x: number, z: number): number => (x < PLANT.padX1 && Math.abs(z) < PLANT.padHz ? 0 : ground(x, z));
  const g = { x: 6.4, z: side * 2.45 };
  const conveyor1 = new Parts();
  const first = conveyor(conveyor1, m, FIRST_CONVEYOR.tail, FIRST_CONVEYOR.head, FIRST_LEGS, floorAt);
  tailPosts(conveyor1, m, first.tailDrum);
  const conveyor2 = new Parts();
  const [tail2, head2, legs2] = [[PLANT.tailX, PLANT.tailY], [headX, headY], secondLegs(headX)];
  const second = conveyor(conveyor2, m, tail2, head2, legs2, floorAt, { torn: tornAt(legs2, tail2, head2) });
  tailPosts(conveyor2, m, second.tailDrum);
  const roll = seeded(15953);
  const [a, b] = [FIRST_CONVEYOR.tail, FIRST_CONVEYOR.head];
  for (let i = 0; i < 26; i++) { // stone left lying on the first belt when it stopped
    const [t, size] = [0.14 + roll() * 0.66, 0.02 + roll() ** 2 * 0.035];
    const y = a[1] + (b[1] - a[1]) * t;
    conveyor1.add(m.hardcore, stone(size).scale(1, 0.7, 0.85), a[0] + (b[0] - a[0]) * t, y + size * 0.72 + 0.006, (roll() - 0.5) * 0.3, 0, roll() * 3, Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  return {
    pad: pad(m), hopper: hopper(m, side), crusher: crusher(m), conveyor1, conveyor2, screen: screen(m), generator: generator(m, g, -side), junctionBox: junctionBox(m, side), streaks: streaks(m, g, side),
  };
}

/** Where the first conveyor's trestles stand along it. */
const FIRST_LEGS = [2.7, 4.0];

/** The trestles' colliders, one for each leg. */
function legBoxes(a: P2, b: P2, legs: readonly number[], ground: (x: number, z: number) => number): number[][] {
  return legs.flatMap((x) => [-1, 1].map((sz) => {
    const top = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) - 0.55;
    const foot = ground(x, sz * 0.95) - 0.1;
    return [x, (foot + top) / 2, sz * 0.75, 0.2, (top - foot) / 2, 0.22];
  }));
}

/**
 * The plant: `{ group, boxes, parts }`. `headX` and `headY` say where the second conveyor's head hangs (its belt's top, in the plant's frame) and
 * `ground(x, z)` the ground's height there above the pad's top, so the second conveyor's trestles stand on the floor and the heap's foot where they
 * are. `side` (+1 or -1 along z) is the side the generator stands and the ladder goes up, the side the excavator stands (the cabin takes the other).
 * `boxes` are the colliders ([x, y, z, half x, half y, half z] in the frame); `parts` names the pieces a test holds to.
 */
export function buildScreeningPlant(
  m: PlantMaterials, { headX, headY, ground, side = -1 }: { headX: number, headY: number, ground: (x: number, z: number) => number, side?: number },
): ScreeningPlant {
  const { padX0: x0, padX1: x1, padHz: hz } = PLANT;
  const floorAt = (x: number, z: number): number => (x < x1 && Math.abs(z) < hz ? 0 : ground(x, z));
  const [tail2, head2, legs2] = [[PLANT.tailX, PLANT.tailY], [headX, headY], secondLegs(headX)];
  const head1 = FIRST_CONVEYOR.head;
  const g = { x: 6.4, z: side * 2.45 };
  const boxes: number[][] = [
    [(x0 + x1) / 2, -0.25, 0, (x1 - x0) / 2, 0.25, hz], // the pad
    [0, 1.95, 0, 1.3, 1.95, 1.85], // the hopper and the crusher under it
    ...legBoxes(FIRST_CONVEYOR.tail, head1, FIRST_LEGS, floorAt),
    ...legBoxes(tail2, head2, legs2, floorAt),
    ...[4.7, 8.1].flatMap((x) => [-1, 1].map((sz) => [x, 0.5, sz, 0.12, 0.5, 0.12])), // the screen's posts
    [6.4, 1.5, 0, 2.2, 0.5, 0.9],
    [g.x, 0.95, g.z, 1.4, 0.95, 0.65],
    ...conveyorBoxes(FIRST_CONVEYOR.tail, head1), // and the conveyors' frames, which you could walk through (#1594)
    ...conveyorBoxes(tail2, head2),
  ];
  const p = new Parts();
  const still = new THREE.Matrix4();
  for (const part of Object.values(plantAssemblies(m, { headX, headY, ground, side }))) p.merge(part, still);
  const group = p.build();
  group.name = 'screeningPlant';
  return { group, boxes, parts: { head1, tail2, head2, screen: { x: 6.4, y: 1.5, hx: 2.0, hy: 0.35 }, legs2, generator: g, torn: tornAt(legs2, tail2, head2), footings: plantFootings(headX, side) } };
}

/** Where the long conveyor's belt is torn (#1003): [from, to] as fractions along it, a gap of 0.9 m between its first two trestles (or past the first). */
export function tornAt(legs2: readonly number[], tail2: P2, head2: P2): number[] {
  const len = head2[0] - tail2[0];
  const mid = legs2.length > 1 ? (legs2[0] + legs2[1]) / 2 : (legs2[0] ?? tail2[0]) + 1.6;
  const t = (mid - tail2[0]) / len;
  const half = 0.45 / Math.hypot(len, head2[1] - tail2[1]);
  return [t - half, t + half];
}
