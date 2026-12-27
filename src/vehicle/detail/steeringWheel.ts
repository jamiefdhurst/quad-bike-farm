import * as THREE from 'three';
import { cabMats, merge, mesh, rounded, type KitMats } from './parts.ts';
import { sweepGeometry } from '../quadGeometry.ts';
import { bevelBox } from './moulded.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// Steering wheels (TODO 340). A wheel lies in its group's XZ plane with the column along +Y (as the cars' and the Tor's and Crag's wheels
// sit on their columns): +Z is twelve o'clock, +X the driver's left (nine o'clock as they see it). The layout is pure: which way
// each spoke goes and where the hands hold it. The grips' own names (gripLeft, gripRight) stay with the vehicle, which places
// them at `userData.grips`.

/**
 * Each style: `spokes` (2, 3 or 4), `rim` the rim's thickness, `boss` ('cap' round with a horn push, 'pad' a padded oblong, 'small'
 * a sport wheel's, 'disc' a round one let in to the spokes, 'plate' a square one on them, 'halves' a wide square one in two parts, the spokes out of its corners, 'shield' a broad one drawn in to its foot), `angles` where its spokes point if not the usual, `broad` one moulding across for the two spokes, `wire` sprung wire spokes (three wires to each), `fingers` finger grips under the rim, `mark` a stripe at twelve.
 */
export interface WheelStyle { spokes: number; rim: number; boss: string; broad?: BroadShape; fingers?: number; wire?: boolean; mark?: boolean; angles?: readonly number[] }

export const WHEEL_STYLES: Record<string, WheelStyle | undefined> = {
  bakelite: { spokes: 3, rim: 0.015, boss: 'cap', fingers: 16 }, // an old tractor's or Tor's: a thin hard rim with grips for the fingers
  banjo: { spokes: 4, rim: 0.012, boss: 'cap', wire: true }, // sprung wire spokes, as on old cars and some tractors
  flat: { spokes: 2, rim: 0.016, boss: 'pad' }, // a late-'70s car's: two spokes across and a padded centre
  broad: { spokes: 2, rim: 0.0145, boss: 'disc', broad: 'droop' }, // a late-'70s small car's: one broad moulding across, drooping to each side of a round middle
  gable: { spokes: 2, rim: 0.0165, boss: 'plate', broad: 'gable' }, // an '80s family car's: a fat rim, and one broad moulding flat across the top and sloping down like a roof to each side, a square plate in its middle
  utility: { spokes: 3, rim: 0.02, boss: 'pad' }, // a Crag's or a UTV's: thick rim, a big pad
  square: { spokes: 4, rim: 0.0145, boss: 'halves', angles: [Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42, Math.PI / 2 + 0.42, -Math.PI / 2 - 0.42] }, // an '80s truck's: a big thin rim, four flat spokes and a wide square pad
  hatch: { spokes: 4, rim: 0.0155, boss: 'shield', angles: [Math.PI / 2 - 0.12, -Math.PI / 2 + 0.12, Math.PI - 0.5, Math.PI + 0.5] }, // a '90s hatchback's: a fat rim and a big moulded middle on four short spokes
  sport: { spokes: 3, rim: 0.022, boss: 'small', mark: true }, // a small leather sports wheel with a mark at the top
};

/**
 * Which way each spoke points, as angles from twelve o'clock towards +X: two straight across (nine and three), three as a T (nine,
 * three and six), four as an X a little below the middle, as most four-spoke wheels have.
 */
export function spokeAngles(n: number): number[] {
  if (n === 2) return [Math.PI / 2, -Math.PI / 2];
  if (n === 3) return [Math.PI / 2, -Math.PI / 2, Math.PI];
  if (n === 4) return [Math.PI / 2 - 0.35, -Math.PI / 2 + 0.35, Math.PI / 2 + 0.55, -Math.PI / 2 - 0.55];
  throw new Error(`A wheel has 2, 3 or 4 spokes, not ${n}`);
}

/** Where the hands hold a wheel of radius `r`: at quarter to three, on the rim. */
export function wheelGrips(r: number): { left: number[]; right: number[] } {
  return { left: [r, 0, 0], right: [-r, 0, 0] };
}

/** The rim's arcs: the stretches round where the hands go are `worn` (a different material), the rest plain. Angles as spokeAngles. */
export function rimArcs(worn: boolean): { from: number; to: number; worn: boolean }[] {
  if (!worn) return [{ from: 0, to: Math.PI * 2, worn: false }];
  const span = 0.45; // each hand wears about a fist's width either side of where it sits
  return [
    { from: -Math.PI / 2 + span, to: Math.PI / 2 - span, worn: false },
    { from: Math.PI / 2 - span, to: Math.PI / 2 + span, worn: true },
    { from: Math.PI / 2 + span, to: (3 * Math.PI) / 2 - span, worn: false },
    { from: (3 * Math.PI) / 2 - span, to: (3 * Math.PI) / 2 + span, worn: true },
  ];
}

type BroadShape = 'droop' | 'gable';
const BROAD: Record<BroadShape, readonly (readonly [number, number])[]> = {
  droop: [
    [0, 0.19], [0.22, 0.18], [0.32, 0.145], [0.72, -0.12], [0.8, -0.15], [0.86, -0.135], [0.905, -0.075], [0.93, 0.01], [0.985, 0.01], [0.992, -0.12], [0.975, -0.22], [0.93, -0.36], [0.86, -0.51], [0.81, -0.585],
    [0.765, -0.56], [0.735, -0.5], [0.69, -0.45], [0.62, -0.41], [0.31, -0.255], [0.22, -0.23], [0, -0.225],
  ],
  gable: [
    [0, 0.22], [0.27, 0.22], [0.37, 0.19], [0.73, -0.075], [0.8, -0.1], [0.86, -0.075], [0.9, -0.02], [0.93, 0.05], [0.985, 0.05], [0.995, -0.1], [0.965, -0.26], [0.88, -0.46], [0.825, -0.54],
    [0.775, -0.485], [0.7, -0.41], [0.36, -0.215], [0.26, -0.195], [0, -0.195],
  ],
};

/** The broad moulding across a wheel of radius `r`, [across, up] points, the right-hand half from the top of the middle round to its foot: it slopes to the rim and flares into it. */
export function broadSpoke(r: number, shape: BroadShape = 'droop'): [number, number][] {
  let line: [number, number][] = BROAD[shape].map(([x, y]) => [x * r, y * r]);
  for (let pass = 0; pass < (shape === 'gable' ? 1 : 2); pass++) { // its corners cut twice over, so what was drawn in straight lines runs in curves (once for the gable, whose edges are straight)
    line = [line[0], ...line.slice(1).flatMap(([x, y], i): [number, number][] => {
      const [px, py] = line[i];
      return [[px * 0.75 + x * 0.25, py * 0.75 + y * 0.25], [px * 0.25 + x * 0.75, py * 0.25 + y * 0.75]];
    }), line[line.length - 1]];
  }
  return line;
}

const onRim = (a: number, r: number, y = 0) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

/**
 * A steering wheel of radius `r` in `style`. `worn` makes the rim where the hands go a shinier, paler material (`mats.wornRim`, by
 * default a polished copy of the rim's). Returns a group with `userData.grips`; add it to the column at the wheel's centre.
 */
export function buildSteeringWheel({ r = 0.19, style = 'flat', worn = false, mats = {} }: { r?: number; style?: string; worn?: boolean; mats?: KitMats & { rim?: THREE.MeshStandardMaterial } } = {}): THREE.Group {
  const s = WHEEL_STYLES[style];
  if (!s) throw new Error(`Unknown steering wheel style: ${style}`);
  const m = { ...cabMats(), ...mats };
  const rimMat = mats.rim ?? (style === 'sport' ? m.leather : style === 'bakelite' || style === 'banjo' ? m.bakelite : m.plastic);
  let wornMat: THREE.Material;
  if (mats.wornRim) wornMat = mats.wornRim;
  else {
    const polished = Object.assign(rimMat.clone(), { roughness: Math.max(0.12, rimMat.roughness * 0.45) });
    polished.color.offsetHSL(0, -0.05, 0.06);
    wornMat = polished;
  }
  const group = new THREE.Group();
  group.name = 'steeringWheel';
  const plain: THREE.BufferGeometry[] = [];
  const rubbed: THREE.BufferGeometry[] = [];
  for (const arc of rimArcs(worn)) {
    if (!arc.worn && arc.to - arc.from > 6) { // all the way round: one ring, with no join in it
      plain.push(new THREE.TorusGeometry(r, s.rim, s.broad ? 12 : 8, s.broad ? 60 : 40).rotateX(Math.PI / 2));
      continue;
    }
    const n = Math.max(6, Math.round(((arc.to - arc.from) / (Math.PI * 2)) * 40));
    const pts = Array.from({ length: n + 1 }, (_, i) => onRim(arc.from + ((arc.to - arc.from) * i) / n, r));
    const g = sweepGeometry(pts, s.rim, { radial: 8, caps: false });
    (arc.worn ? rubbed : plain).push(g);
  }
  if (s.fingers) {
    for (let i = 0; i < s.fingers; i++) {
      const a = (i / s.fingers) * Math.PI * 2;
      const bump = new THREE.SphereGeometry(s.rim * 0.75, 6, 4);
      bump.translate(...onRim(a, r - s.rim * 0.7, -s.rim * 0.35).toArray());
      plain.push(bump);
    }
  }
  if (s.mark) {
    const mark = rounded(s.rim * 1.6, s.rim * 2.2, s.rim * 2.2, s.rim * 0.4);
    mark.translate(0, 0, r);
    mesh(mark, mats.mark ?? m.red, group, 'wheelMark');
  }
  // Spokes, from the boss out to the rim; wire spokes are three thin wires fanned to each.
  const spokeMat = s.wire ? m.chrome : mats.spoke ?? rimMat;
  const spokes: THREE.BufferGeometry[] = [];
  if (s.broad) {
    const half = broadSpoke(r, s.broad);
    const shape = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y)));
    spokes.push(new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, 0.006, 0));
  }
  for (const a of s.broad ? [] : s.angles ?? spokeAngles(s.spokes)) {
    if (s.wire) {
      for (const k of [-1, 0, 1]) spokes.push(sweepGeometry([onRim(a, r * 0.18, 0.025), onRim(a + k * 0.09, r - s.rim * 0.6)], 0.0022, { radial: 4 }));
    } else if (s.boss === 'halves') { // flat, and flared where it runs into the rim
      const flat = new THREE.Shape(([[0.015, 0.05], [0.0135, r * 0.72], [0.018, r * 0.88], [0.034, r - 0.004], [-0.034, r - 0.004], [-0.018, r * 0.88], [-0.0135, r * 0.72], [-0.015, 0.05]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
      spokes.push(new THREE.ExtrudeGeometry(flat, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.003, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 0.006, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(a)));
    } else {
      const w = style === 'flat' ? 0.034 : 0.022;
      const spoke = rounded(w, 0.01, r - 0.04, 0.004);
      spoke.translate(0, 0.012, (r - 0.04) / 2 + 0.03);
      spoke.applyMatrix4(new THREE.Matrix4().makeRotationY(a));
      spokes.push(spoke);
    }
  }
  mesh(merge(plain), rimMat, group, 'wheelRim');
  if (rubbed.length) mesh(merge(rubbed), wornMat, group, 'wheelRimWorn');
  mesh(merge(spokes), spokeMat, group, 'wheelSpokes');
  // The boss (raised towards the driver, +Y) and its horn push.
  const bossMat = mats.boss ?? m.plastic;
  if (s.boss === 'disc') {
    const br = r * 0.165;
    const pts = [[0, 0.0145], [br * 0.8, 0.014], [br * 0.95, 0.012], [br, 0.009]].map(([a, b]) => new THREE.Vector2(a, b)).reverse();
    mesh(merge([new THREE.LatheGeometry(pts, 28), new THREE.CylinderGeometry(r * 0.2, r * 0.23, 0.035, 20).translate(0, -0.024, 0)]), bossMat, group, 'wheelBoss');
    mesh(new THREE.RingGeometry(br * 0.985, br * 1.04, 28).rotateX(-Math.PI / 2).translate(0, 0.0114, 0), m.dark, group, 'bossGap');
  } else if (s.boss === 'plate') {
    mesh(merge([bevelBox(r * 0.25, 0.012, r * 0.27, 0.0025).translate(0, 0.012, r * 0.01), new THREE.CylinderGeometry(r * 0.2, r * 0.23, 0.035, 20).translate(0, -0.024, 0)]), bossMat, group, 'wheelBoss');
  } else if (s.boss === 'halves') {
    const [w, h] = [r * 0.88, r * 0.29];
    const half = () => new THREE.ExtrudeGeometry(new THREE.Shape(([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.62], [w / 2 - h * 0.3, h], [-w / 2 + h * 0.3, h], [-w / 2, h * 0.62]] as const).map(([x, y]) => new THREE.Vector2(x, y))), {
      depth: 0.03, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.008, bevelSegments: 2,
    }).translate(0, 0.006, 0).rotateX(-Math.PI / 2);
    mesh(merge([half().rotateY(Math.PI), half(), new THREE.BoxGeometry(w * 0.96, 0.03, 0.03).translate(0, 0.015, 0), new THREE.CylinderGeometry(r * 0.16, r * 0.19, 0.05, 18).translate(0, -0.024, 0)]), bossMat, group, 'wheelBoss');
  } else if (s.boss === 'shield') {
    const outline = ([[0, 0.19], [0.3, 0.185], [0.43, 0.14], [0.49, 0.04], [0.44, -0.16], [0.34, -0.38], [0.22, -0.45], [0, -0.46]] as const).map(([x, y]): [number, number] => [x * r, y * r]);
    const half = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(20);
    const face = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map((q) => new THREE.Vector2(-q.x, q.y))]);
    mesh(merge([new THREE.ExtrudeGeometry(face, { depth: 0.018, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3 }).rotateX(Math.PI / 2).translate(0, 0.022, 0), new THREE.CylinderGeometry(r * 0.2, r * 0.24, 0.05, 20).translate(0, -0.03, 0)]), bossMat, group, 'wheelBoss');
  } else if (s.boss === 'pad') {
    mesh(rounded(r * 0.62, 0.05, r * 0.42, 0.018).translate(0, 0.03, -r * 0.05), bossMat, group, 'wheelBoss');
  } else {
    const br = s.boss === 'small' ? r * 0.26 : r * 0.2;
    mesh(new THREE.CylinderGeometry(br, br * 1.1, 0.05, 20).translate(0, 0.025, 0), bossMat, group, 'wheelBoss');
    mesh(new THREE.CylinderGeometry(br * 0.62, br * 0.62, 0.012, 20).translate(0, 0.054, 0), mats.horn ?? (style === 'bakelite' ? m.chrome : m.plastic), group, 'hornPush');
  }
  group.userData.grips = wheelGrips(r);
  return group;
}

/** What the steering wheel kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Steering wheels',
  about: 'Steering wheels for the cab, each with its spokes and where the hands go',
  helpers: {
    spokeAngles: 'the spokes\' angles, as numbers',
    wheelGrips: 'where the hands grip, as positions',
    broadSpoke: 'the outline of the broad moulding across, as points',
    rimArcs: 'the rim\'s arcs, as numbers',
  },
  pieces: [
    {
      name: 'buildSteeringWheel', about: 'A steering wheel at its own centre, its `userData.grips` marking where the hands go, to go on the column',
      takes: '{ r, style, worn, mats }', kinds: Object.keys(WHEEL_STYLES), sample: (kind = 'flat') => buildSteeringWheel({ style: kind }),
    },
  ],
};
