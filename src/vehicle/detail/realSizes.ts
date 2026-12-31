import * as THREE from 'three';
import { type Kit } from '../../world/kits/catalogue.ts';

// How big each vehicle's real counterpart is (TODO 87; the real vehicle is named on the first line of its body file), so the detail items (88 to 101) can bring each model into proportion and
// a test keeps it there. Millimetres, from the makers' published figures as best known; a vehicle item checks its own before
// relying on them and corrects this table if they are wrong. The game builds some vehicles a size up (the Tor and the Crag and cars
// at 1.15, so they don't look small beside the girls), so what is compared is shape, not size: every measure over the wheelbase.

/** A real vehicle's sizes in millimetres (a bike's track 0). */
export interface RealSize { length: number; width: number; height: number; wheelbase: number; track: number; tyre: number }

export const REAL_SIZES: Record<string, RealSize> = {
  farm300: { length: 1895, width: 1064, height: 1100, wheelbase: 1234, track: 880, tyre: 610 }, // the 1988 to 1992 book; its mudguards are as wide, its wheels stand further out (OUT_ON_PURPOSE)
  bruin: { length: 2085, width: 1150, height: 1210, wheelbase: 1275, track: 926, tyre: 635 }, // as published for the 2002 to 2006 one; its bars are 5 cm lower and its wheels 3.5 cm closer, as your hands and its handling have them
  ursa: { length: 1984, width: 1085, height: 1120, wheelbase: 1233, track: 830, tyre: 635 }, // as published for the 2003 to 2006 one, the track from its width and its rear tyres' 254 mm; its wheels stand further out, as its handling has them (OUT_ON_PURPOSE)
  rb300: { length: 2245, width: 1120, height: 1105, wheelbase: 1200, track: 852, tyre: 610 }, // as published for the 1993 one, but its length: that is 1,860, and the farm's wears a winch ahead of its guard (30 cm) and a drawbar behind (8.5 cm)
  hornet: { length: 1735, width: 1035, height: 1040, wheelbase: 1115, track: 790, tyre: 520 }, // length, width and height from the maker's owner's manual, which gives the wheelbase as 1,100: that sets its wheels, so it stays
  adder: { length: 1830, width: 1175, height: 1105, wheelbase: 1240, track: 925, tyre: 520 }, // the maker's wheelbase was 1,280 (#2335): this one sets where its wheels are (#235), which stay, so its body is built to the 1,280 and they are 3 cm further apart than they would be
  asp: { length: 1045, width: 640, height: 680, wheelbase: 765, track: 495, tyre: 355 }, // as published for the 1985 to 1990 ones (#2336), the track from its width and its tyres' 145 mm; the game's wheels stand further out, as its handling has them
  tz65: { length: 1615, width: 760, height: 1000, wheelbase: 1140, track: 0, tyre: 464 }, // as published, the tyre off the photos (#2338)
  plover: { length: 1930, width: 700, height: 1020, wheelbase: 1245, track: 0, tyre: 620 }, // the book: 76 in long, 2.75-19 tyres, the bars about 40 in up; its 51 in wheelbase is 49 in a second source and by the photos (#2340)
  shepherd: { length: 2085, width: 840, height: 1130, wheelbase: 1330, track: 0, tyre: 670 }, // the book: 2,085 long, 840 over the bars, 1,130 high, 1,330 wheelbase, 2.75-21 and 4.10-18 tyres
  clipper: { length: 2225, width: 965, height: 1041, wheelbase: 1120, track: 780, tyre: 457 }, // a seller's sheet for the twin of the one it is after (#2342): 1,651 long by itself, and ours has its collector on, 57 cm more; its wheelbase, solved off photos, is 1,147, and ours stands on the game's wheels, their track as the handling has it
  t185: { length: 1720, width: 1000, height: 965, wheelbase: 1120, track: 721, tyre: 559 }, // as published for the early '80s one in two sources (#2341), the track from its width and its tyres' 279 mm; the game's wheels stand 2.5 cm further out, as its handling has them
  dene: { length: 6000, width: 2500, height: 2950, wheelbase: 2450, track: 1900, tyre: 1450 }, // the neighbour's 100 hp four-wheel-drive tractor with a front loader, its bucket down: about 6 m from the drawbar to the bucket's lip, 2.5 m over the rear tyres, 2.95 m to the top of the beacon, a 600/65R38 rear tyre about 1.5 m across
  drover: { length: 5520, width: 1880, height: 1950, wheelbase: 3220, track: 1560, tyre: 780 }, // the vehicle mover's double-cab pickup (#1345): a typical one's 5.36 m with a towbar's 16 cm, 1.86 m over the flares, about 1.82 m high and 1.95 m to the top of a light bar, 265/65 R17 tyres
  hartley: { length: 2970, width: 1650, height: 1920, wheelbase: 1830, track: 1270, tyre: 1170 }, // height is to the top of the exhaust
  yak: { length: 3015, width: 1580, height: 1925, wheelbase: 1910, track: 1230, tyre: 650 },
  tor: { length: 3640, width: 1680, height: 1970, wheelbase: 2235, track: 1310, tyre: 757 },
  crag: { length: 3883, width: 1790, height: 1963, wheelbase: 2360, track: 1486, tyre: 757 },
  finch: { length: 3565, width: 1567, height: 1360, wheelbase: 2286, track: 1340, tyre: 537 },
  griffin: { length: 3729, width: 1608, height: 1420, wheelbase: 2443, track: 1400, tyre: 547 },
  vauclair: { length: 4051, width: 1628, height: 1380, wheelbase: 2469, track: 1380, tyre: 561 },
};

/**
 * The trailers' (TODO 101), compared on their own sizes rather than over a wheelbase (a trailer has none): typical published figures for the
 * kinds they stand for, overall from the back of the lights to the lunette or the coupling, over the tyres, to the top of the headboard or the tub.
 */
export const TRAILER_SIZES = {
  bale: { like: 'a 10 ft by 6 ft 6 in single-axle farm flatbed with a headboard (the Fenwick F10)', length: 4470, width: 2560, height: 1550, tyre: 840 },
  tb3: { like: 'a 14 ft by 6 ft 6 in twin-axle tilt-bed plant trailer with a winch post (the Fenwick TB3)', length: 5800, width: 2000, height: 1250, tyre: 590 }, // typical for the kind: 4.27 m of deck and a 1.4 m drawbar, the deck over its 185 R13 wheels, the winch's top about 1.25 m up
  tip: { like: 'a 5 ft by 3 ft 8 in tipping quad trailer with a ball coupling (the Fenwick Q5)', length: 2790, width: 1580, height: 1080, tyre: 600 },
};

/**
 * Where a quad's wheels go to match its real counterpart's track and tyres (#235), at the wheelbase the game builds it on (the shared
 * 1.24 m): the wheel centres' distance either side and the tyre's radius, each scaled as the real wheelbase is to the game's.
 */
export function realWheels(real: Pick<RealSize, 'wheelbase' | 'track' | 'tyre'>, wheelbase = 1.24): { x: number; radius: number } {
  const k = (wheelbase * 1000) / real.wheelbase; // the table is in millimetres
  return { x: Math.round((real.track * k) / 2) / 1000, radius: Math.round((real.tyre * k) / 2) / 1000 };
}

/** The measures compared, each over the wheelbase. */
export const PROPORTIONS = ['length', 'width', 'height', 'track', 'tyre'] as const;

/** Where a layout puts the wheels (each its own radius, or the tyre's), and how far the body sinks on its springs. */
export interface MeasureLayout { wheels: readonly { x: number; z: number; radius?: number }[]; restSag?: number }

/** A visible lit part: a mesh in a standard material. */
const isPart = (o: THREE.Object3D): o is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> => o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial;

/**
 * A built model's sizes in metres, in its own frame before any game scale, where the ground is y = 0 (the game sinks the body by
 * its ground offset later). The body is the box round every visible lit part except the wheels and the accessories (`skip`): not the
 * headlight beams, not a bale spike. The wheels stand where the `layout` puts them (the game places them, not the model), each as
 * big as what turns in it (its `spin` group), and the length and width take them in. A three-wheeler's track is its rear pair's.
 */
export function measureModel(model: THREE.Object3D, layout: MeasureLayout, { skip = /proxy|tarp|baleSpike|mirror|aerial/i }: { skip?: RegExp } = {}): RealSize {
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const local = (o: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const visit = (o: THREE.Object3D) => {
    if (/^wheel_/.test(o.name) || skip.test(o.name) || !o.visible) return;
    if (isPart(o)) {
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      if (bb) box.union(part.copy(bb).applyMatrix4(local(o)));
    }
    for (const c of o.children) visit(c);
  };
  visit(model);
  const tyre = new THREE.Vector3();
  model.traverse((o) => {
    if (o.name !== 'spin') return;
    const wb = new THREE.Box3();
    o.traverse((m) => {
      if (!isPart(m)) return;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      if (bb) wb.union(part.copy(bb).applyMatrix4(new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(o.matrixWorld).invert(), m.matrixWorld)));
    });
    if (!wb.isEmpty()) tyre.max(wb.getSize(new THREE.Vector3()));
  });
  for (const w of layout.wheels) {
    const r = w.radius ?? tyre.y / 2;
    box.expandByPoint(new THREE.Vector3(w.x + Math.sign(w.x) * tyre.x / 2, 0, w.z + r));
    box.expandByPoint(new THREE.Vector3(w.x - Math.sign(w.x) * tyre.x / 2, 0, w.z - r));
  }
  const zs = layout.wheels.map((w) => w.z);
  const xs = layout.wheels.map((w) => w.x);
  const size = box.getSize(new THREE.Vector3());
  return {
    length: size.z,
    width: size.x,
    height: box.max.y - (layout.restSag ?? 0), // standing on its springs, for a layout that says how far they sink (the cars, #612)
    wheelbase: Math.max(...zs) - Math.min(...zs),
    track: Math.max(...xs) - Math.min(...xs),
    tyre: tyre.y,
  };
}

/**
 * How far each measure is from the real one, as a fraction (0.1 = 10% too big, -0.1 = 10% too small), all over the wheelbase.
 * Measures the real table leaves at 0 (a bike's track) are left out.
 */
export function proportionErrors(measured: RealSize, real: RealSize): Partial<Record<(typeof PROPORTIONS)[number], number>> {
  const out: Partial<Record<(typeof PROPORTIONS)[number], number>> = {};
  for (const k of PROPORTIONS) {
    if (!real[k] || !measured.wheelbase) continue;
    out[k] = measured[k] / measured.wheelbase / (real[k] / real.wheelbase) - 1;
  }
  return out;
}

/** The vehicles a detail item has brought into proportion; tests/proportions.test.js holds each within `PROPORTION_TOLERANCE`. */
export const IN_PROPORTION = ['farm300', 'bruin', 'rb300', 'hornet', 'adder', 'asp', 'tz65', 'shepherd', 'clipper', 'plover', 't185', 'ursa', 'hartley', 'yak', 'tor', 'crag', 'finch', 'griffin', 'vauclair'];

export const PROPORTION_TOLERANCE = 0.08;

/**
 * The measures known to be further out than that, and why they stay: the Farm 300 is as wide as the real one over its mudguards (1,064 mm, held in
 * tests/farm300Shape.test.js), but its wheels are where its handling has them, the tyres 6.5 cm past its plastics on each side (#2331).
 * The Bruin's plastics are as wide as published (1,150 mm, tests/bruinShape.test.js) and its tyres stand past them the same way (#2332).
 * The loan quad's too (1,085 mm, tests/ursaShape.test.js): its track is the handling's 96 cm against 83 (#2337).
 * The RB300's too (1,120 mm, tests/rb300Shape.test.js): its track is the handling's 96 cm against 85 (#2333).
 * The Asp's published length is its body's, bumper to tail (tests/juniorShape.test.js): its tyres stand past both ends, on the real one as well.
 * Its wheels are where its handling has them, 10 cm further apart across it than the real one's 50 (#2336).
 * The mower's steering wheel is where your hands on it are fixed, 7 cm higher than the real one's (tests/mowerShape.test.js), and is measured here with its springs hanging, 5 cm up (#2342).
 */
export const OUT_ON_PURPOSE: Record<string, Record<string, number> | undefined> = { farm300: { width: 0.13, track: 0.09 }, bruin: { width: 0.11 }, ursa: { width: 0.13, track: 0.16 }, rb300: { track: 0.12 }, asp: { length: 0.09, width: 0.21, track: 0.20 }, clipper: { height: 0.11 } };

/** What the real sizes kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Real sizes',
  about: 'How big each vehicle\'s real counterpart is, and the measures that check a model against it',
  helpers: {
    realWheels: 'real sizes, as numbers',
    measureModel: 'measures a model, as numbers',
    proportionErrors: 'how far a model is out, as numbers',
  },
  pieces: [],
  noPieces: 'Only measures: the real sizes, a model\'s measurement and its proportion errors. Nothing here is built to be seen.',
};
