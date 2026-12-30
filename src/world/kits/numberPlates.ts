// Number plates (#2301): a plate of its real size with the registration in the real lettering, in the colours and with the edge one of its age had
// (numberPlateFace.ts), on its back, held by two screws. Every road vehicle's is made here, whoever's it is. The face is a texture, as a road sign's is, and
// the back and the screws are the palette's painted steel, so a vehicle's own merge takes them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../outbuildingProps.ts';
import { PLATE_SIZES, paintPlate, plateScrews, type PlateEnd, type PlateShape } from '../numberPlateFace.ts';
import { boltGeometry } from './fixings.ts';
import { paletteMaterial } from './palette.ts';
import type { Kit } from './catalogue.ts';

const PX = 2; // to the millimetre, so a stroke is 28 px and its edges stay sharp from a stride away
const THICK = 0.003; // m

/**
 * How a plate is made: which end of the vehicle it is on, its shape, and how far forward (m) its face stands at `x` across it, to bend it to a bumper.
 * `plain` is one for a vehicle that isn't the farm's: the face alone, square at the corners, with no back and its screws painted on.
 */
export interface PlateOpts { end: PlateEnd; shape?: PlateShape; bend?: (x: number) => number; plain?: boolean }

/** The plate's outline as columns across it, round its corners and, on a bent one, between them: `x`, and how far up and down from its middle it reaches there (m). */
function columns(wide: number, high: number, round: number, bent: boolean): [number, number][] {
  if (!round) return Array.from({ length: bent ? 7 : 2 }, (_, i): [number, number] => [(i / (bent ? 6 : 1) - 0.5) * wide, high / 2]);
  const corner = [0, 45, 90].map((a) => (a * Math.PI) / 180).map((a): [number, number] => [-wide / 2 + round * (1 - Math.cos(a)), high / 2 - round * (1 - Math.sin(a))]);
  const inner = Array.from({ length: bent ? 4 : 0 }, (_, i): [number, number] => [(-wide / 2 + round) + ((wide - 2 * round) * (i + 1)) / 5, high / 2]);
  return [...corner, ...inner, ...corner.map(([x, y]): [number, number] => [-x, y]).reverse()];
}

/** The plate's face, or its back with the rim round it, both to the same outline and the same bend. */
function plateGeometry(shape: PlateShape, bend: ((x: number) => number) | undefined, part: 'face' | 'back', plain = false): THREE.BufferGeometry {
  const [w, h, r] = [PLATE_SIZES[shape].wide / 1000, PLATE_SIZES[shape].high / 1000, plain ? 0 : PLATE_SIZES[shape].round / 1000];
  const cols = columns(w, h, r, !!bend);
  const at = bend ?? ((): number => 0);
  const position: number[] = [];
  const uv: number[] = [];
  const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): void => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p);
      uv.push(p[0] / w + 0.5, p[1] / h + 0.5);
    }
  };
  for (let i = 1; i < cols.length; i++) {
    const [[x0, y0], [x1, y1]] = [cols[i - 1], cols[i]];
    const [z0, z1] = [at(x0), at(x1)];
    if (part === 'face') {
      quad([x0, -y0, z0], [x1, -y1, z1], [x1, y1, z1], [x0, y0, z0]);
      continue;
    }
    quad([x1, -y1, z1 - THICK], [x0, -y0, z0 - THICK], [x0, y0, z0 - THICK], [x1, y1, z1 - THICK]);
    quad([x0, y0, z0], [x1, y1, z1], [x1, y1, z1 - THICK], [x0, y0, z0 - THICK]);
    quad([x1, -y1, z1], [x0, -y0, z0], [x0, -y0, z0 - THICK], [x1, -y1, z1 - THICK]);
  }
  for (const s of part === 'back' ? [-1, 1] : []) { // the two short ends
    const [x, y] = [(s * w) / 2, cols[0][1]];
    const z = at(x);
    quad([x, s * y, z], [x, -s * y, z], [x, -s * y, z - THICK], [x, s * y, z - THICK]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * The plate that says `reg`, its face towards +z and its middle at the origin, 3 mm thick behind the face. `userData.reg` is what it says and `userData.end`
 * which end it is for. A registration that was never a British one throws.
 */
export function numberPlate(reg: string, { end, shape = 'long', bend, plain = false }: PlateOpts): THREE.Group {
  const { wide, high } = PLATE_SIZES[shape];
  const map = canvasTexture(wide * PX, high * PX, (ctx, w) => paintPlate(ctx, w, reg, end, shape, plain));
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8; // it is read from low and to one side
  const face = new THREE.Mesh(plateGeometry(shape, bend, 'face', plain), new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0 }));
  face.receiveShadow = true;
  face.userData.wearNookMax = 0.12; // flat and close to a panel, it would count as a crevice all over and be buried in dried mud (vehicle/detail/wear.ts)
  const plate = new THREE.Group();
  plate.name = 'registration';
  plate.userData.reg = reg;
  plate.userData.end = end;
  plate.add(face);
  if (plain) return plate;
  const back = new THREE.Mesh(plateGeometry(shape, bend, 'back'), paletteMaterial('paintedSteel', { colour: 0x1b1c1d }));
  const screws = new THREE.Mesh(
    mergeGeometries(plateScrews(reg, shape).map((s) => (
      boltGeometry({ size: s.wide / 1200, kind: 'rivet', washer: false }).rotateX(Math.PI / 2).translate(s.x / 1000, s.y / 1000, bend?.(s.x / 1000) ?? 0)
    ))),
    paletteMaterial('paintedSteel', { colour: 0xa9aba9 }),
  );
  back.userData.farOff = screws.userData.farOff = true; // from across the farm the face alone is enough
  plate.add(back, screws);
  return plate;
}

/** A plate bent flat round an arc, as those along a motorbike's front mudguard are: radii in m, angles in radians from straight up, forward positive. `out` is how far out the panel under it stands at an angle, for it to lie on. */
export interface CurvedPlateOpts { inner: number; outer: number; from: number; to: number; side: number; out?: (angle: number) => number }

/**
 * One of the pair along a motorbike's front mudguard, standing on its side (`side` 1 the left, -1 the right) about the arc's middle at the origin, reading
 * from its front on the left and from its back on the right. Its edge is in the one mesh, in the plate's own ground.
 */
export function curvedPlate(reg: string, { inner, outer, from, to, side, out = () => 0 }: CurvedPlateOpts): THREE.Group {
  const { wide, high } = PLATE_SIZES.long;
  const steps = 10;
  const [position, uv]: [number[], number[]] = [[], []];
  const at = (k: number, r: number, x: number): number[] => { const a = from + (to - from) * k; return [x + side * out(a), Math.cos(a) * r, Math.sin(a) * r]; };
  const [inX, inY] = [5 / wide, 5 / high]; // inside the pressed rim, which these haven't got
  const over = (k: number, v: number): [number, number] => [inX + (side > 0 ? 1 - k : k) * (1 - 2 * inX), inY + v * (1 - 2 * inY)];
  const quad = (corners: readonly number[][], uvs: readonly (readonly [number, number])[]): void => {
    for (const i of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[i]);
      uv.push(...uvs[i]);
    }
  };
  const ground: [number, number] = [0.012, 0.5];
  const plain = [ground, ground, ground, ground];
  const back = -side * THICK * 0.6;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i / steps, (i + 1) / steps];
    quad([at(a, inner, 0), at(b, inner, 0), at(b, outer, 0), at(a, outer, 0)], [over(a, 0), over(b, 0), over(b, 1), over(a, 1)]);
    quad([at(a, outer, 0), at(b, outer, 0), at(b, outer, back), at(a, outer, back)], plain);
    quad([at(b, inner, 0), at(a, inner, 0), at(a, inner, back), at(b, inner, back)], plain);
  }
  quad([at(1, inner, 0), at(1, inner, back), at(1, outer, back), at(1, outer, 0)], plain);
  quad([at(0, inner, back), at(0, inner, 0), at(0, outer, 0), at(0, outer, back)], plain);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = canvasTexture(wide * PX, high * PX, (ctx, w) => paintPlate(ctx, w, reg, 'front', 'long'));
  map.anisotropy = 8;
  const face = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0 }));
  face.receiveShadow = true;
  face.userData.wearNookMax = 0.12; // as a flat plate's
  const plate = new THREE.Group();
  plate.name = 'registration';
  plate.userData.reg = reg;
  plate.userData.end = 'front';
  plate.add(face);
  return plate;
}

/** The plates the line-up stands, one of each age and shape. */
const SAMPLES: Record<string, [string, PlateOpts]> = {
  'suffix, rear': ['KPB 412V', { end: 'rear' }],
  'suffix, front': ['KPB 412V', { end: 'front' }],
  'prefix, rear': ['L238 FKR', { end: 'rear' }],
  'prefix, front': ['E412 KTV', { end: 'front' }],
  'before 1973': ['FRM 88L', { end: 'front' }],
  'since 2001': ['DV19 KXW', { end: 'rear' }],
  square: ['H471 DKP', { end: 'rear', shape: 'square' }],
  "a bike's": ['JNP 386', { end: 'rear', shape: 'bike' }],
  'going by': ['K412 PBW', { end: 'front', plain: true }],
};

/** What the number plates' kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Number plates',
  about: 'British registration plates in the real lettering, coloured and edged by the age the registration says',
  pieces: [
    {
      name: 'numberPlate', about: 'A plate with its registration on it, on its back with two screws, for the front or the rear, long, square or a bike\'s, bent to a bumper if asked',
      takes: 'reg, { end, shape, bend, plain }', kinds: Object.keys(SAMPLES),
      sample: (kind = 'suffix, rear'): THREE.Group => {
        const [reg, opts] = SAMPLES[kind];
        const plate = numberPlate(reg, opts);
        plate.position.y = PLATE_SIZES[opts.shape ?? 'long'].high / 2000;
        const out = new THREE.Group();
        out.add(plate);
        return out;
      },
    },
    {
      name: 'curvedPlate', about: 'One of the pair of curved plates along the sides of an old motorbike\'s front mudguard, its registration bent round with it',
      takes: 'reg, { inner, outer, from, to, side }',
      sample: (): THREE.Group => {
        const out = new THREE.Group();
        const plate = curvedPlate('JNP 386', { inner: 0.342, outer: 0.396, from: -0.36, to: 0.36, side: 1 });
        plate.rotation.y = -Math.PI / 2;
        plate.position.y = -0.31;
        out.add(plate);
        return out;
      },
    },
  ],
};
