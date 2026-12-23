import * as THREE from 'three';
import { Parts } from './parts.ts';
import { context2d } from '../core/pageElement.ts';
import { sleeveMaterial, tiledUVs, workshopMaterial } from './kits/workshop.ts';

// The start and finish line the girls race from: a few traffic cones either side of the track, near the yard. Just
// something to look at (no collider), so a quad can drive straight through one.

// What a cone says: orange is any plain cone (Amy's course), green says START and blue says FINISH, so a start or a finish can be found across the
// farm. The word is painted on the band as well as the colour, for anyone who can't tell green from orange.
// The lap's and the strip's cones are a bit bigger than a plain cone so their lettering reads; the climbs' start and finish pairs bigger again.
export const LAP_SCALE = 1.4;

/** A cone's kind: a plain one, or a lettered one at a start or a finish. */
export type ConeKind = 'orange' | 'start' | 'finish';

/** A gate of a climb (npc/hillClimb.ts `climbGates`): its middle, the way the course runs and half its width. */
interface ClimbGate { x: number; z: number; tx: number; tz: number; half: number }

/** A track as the start line reads it: a point and the way it runs at a fraction round it. */
interface SampledTrack { sample(u: number): { x: number, z: number, tx: number, tz: number } }

export const CONE_KINDS: Record<ConeKind, { colour: number, word: string | null }> = {
  orange: { colour: 0xe8541a, word: null },
  start: { colour: 0x2e9a44, word: 'START' },
  finish: { colour: 0x1f6dcc, word: 'FINISH' },
};

// The cone's moulding (#738): a body a little flared at its foot, rising to an open top with a rolled lip, on a square base with its corners cut
// and a raised collar round the foot of the body. The body's radius at a height, for the sleeve to sit on.
const FOOT = { y: 0.03, r: 0.152 };
const TOP = { y: 0.52, r: 0.034 };
const radiusAt = (y: number): number => FOOT.r + ((TOP.r - FOOT.r) * (y - FOOT.y)) / (TOP.y - FOOT.y);

let shapes: { body: THREE.LatheGeometry, base: THREE.BufferGeometry, collar: THREE.BufferGeometry } | null = null;
/** The cone's shapes, made once and shared by every cone. */
function coneShapes(): NonNullable<typeof shapes> {
  if (shapes) return shapes;
  const outline: [number, number][] = [
    [0.166, 0.028], [0.157, 0.04], [radiusAt(0.06), 0.06], [radiusAt(0.2), 0.2], [radiusAt(0.36), 0.36], [TOP.r, TOP.y], // up the outside
    [0.043, 0.523], [0.045, 0.534], [0.031, 0.539], // over the rolled lip
    [0.026, 0.5], [0.021, 0.43], // and down into the hollow
  ];
  const body = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 24);
  const square = new THREE.Shape();
  const s = 0.17;
  const cut = 0.045;
  square.moveTo(-s + cut, -s);
  for (const [x, y] of [[s - cut, -s], [s, -s + cut], [s, s - cut], [s - cut, s], [-s + cut, s], [-s, s - cut], [-s, -s + cut]] as const) square.lineTo(x, y);
  square.closePath();
  const base = tiledUVs(new THREE.ExtrudeGeometry(square, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), 4, 4)
    .rotateX(-Math.PI / 2).translate(0, 0.004, 0); // lying flat, its underside on the ground and its top at 2.8 cm
  // The texture runs from the foot to the top by height, not by the outline's points, so the mud's band is level and lies where the foot is.
  const pos = body.getAttribute('position');
  const uv = body.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / 0.54);
  const collar = tiledUVs(new THREE.CylinderGeometry(0.163, 0.172, 0.014, 24), 4, 1).translate(0, 0.031, 0);
  return (shapes = { body, base, collar });
}

/**
 * A traffic cone of `kind` ('orange', 'start' or 'finish'). A lettered one has a wider sleeve, lower down where the cone is wider, to fit the word.
 * `fade` bleaches its colour (a cone left out in the sun for years).
 */
export function cone(kind: ConeKind = 'orange', { fade = 0 }: { fade?: number } = {}): THREE.Group {
  const k = CONE_KINDS[kind];
  const g = new THREE.Group();
  const { body: bodyShape, base: baseShape, collar: collarShape } = coneShapes();
  const rubber = workshopMaterial('rubber', { dust: 0.6 });
  const body = new THREE.Mesh(bodyShape, workshopMaterial('cone', { colour: `#${k.colour.toString(16).padStart(6, '0')}`, fade }));
  // The reflective sleeve round the middle: a short cone section, sized to sit on the body's surface.
  const bandY = (k.word ? 0.2 : 0.3) + 0.03;
  const bandH = k.word ? 0.16 : 0.1;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radiusAt(bandY + bandH / 2) + 0.003, radiusAt(bandY - bandH / 2) + 0.003, bandH, 24, 1, true), sleeveMaterial(k.word));
  band.position.y = bandY;
  const base = new THREE.Mesh(baseShape, rubber);
  const collar = new THREE.Mesh(collarShape, rubber);
  for (const m of [body, band, base, collar]) {
    m.castShadow = true;
    g.add(m);
  }
  g.userData.kind = kind;
  return g;
}

/**
 * Fraction round the track (0..1) of the point nearest to (x, z), for choosing where the start line goes.
 */
export function nearestTrackFraction(track: { sample(u: number): { x: number, z: number } }, x: number, z: number, steps = 200): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < steps; i++) {
    const s = track.sample(i / steps);
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) {
      bestD = d;
      best = i / steps;
    }
  }
  return best;
}

/** Cones either side of the track at fraction `u`, `halfWidth` out from its middle. Returns the group. */
export function buildStartLine(
  scene: THREE.Object3D, heightAt: (x: number, z: number) => number, track: SampledTrack, u: number, halfWidth: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'startLine';
  const s = track.sample(u);
  for (const side of [-1, 1]) {
    for (const along of [-0.6, 0.6]) {
      const out = halfWidth + 0.9;
      const x = s.x - s.tz * out * side + s.tx * along;
      const z = s.z + s.tx * out * side + s.tz * along;
      const c = cone('start'); // the line by the yard is the start and the finish of a lap
      c.scale.setScalar(LAP_SCALE);
      c.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2; // the words are at local +-x, so turn them to face along the track
      c.position.set(x, heightAt(x, z), z);
      group.add(c);
    }
  }
  scene.add(group);
  return group;
}

/**
 * Cones for a climb's gates (npc/hillClimb.ts climbGates), bigger than the lap's so they read from across the pasture: one pair (a cone
 * either side) at each gate, plain between, and larger again at the start (green, START) and the finish (blue, FINISH): a gate at each end, not a box.
 */
export function buildClimbCones(
  scene: THREE.Object3D, heightAt: (x: number, z: number) => number, gates: readonly ClimbGate[],
  { scale = 1.8, endScale = 2.2 }: { scale?: number, endScale?: number } = {},
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'climbCones';
  gates.forEach((g, i) => {
    const end = i === 0 || i === gates.length - 1;
    const kind = i === 0 ? 'start' : end ? 'finish' : 'orange';
    for (const side of [-1, 1]) {
      const x = g.x - g.tz * (g.half + 0.5) * side;
      const z = g.z + g.tx * (g.half + 0.5) * side;
      const c = cone(kind);
      c.scale.setScalar(end ? endScale : scale);
      c.position.set(x, heightAt(x, z), z);
      // Face the lettering along the course, so the band's two words read riding in (and out).
      c.rotation.y = Math.atan2(g.tx, g.tz) + Math.PI / 2;
      group.add(c);
    }
  });
  scene.add(group);
  return group;
}

// A flag for the pit climb's gates (#685): on a wall of 30 to 47 degrees a cone stands plumb against the face and reads as lying flat, so the pit plants a
// pole in the ground instead, upright whatever the slope, with a cloth reaching in across the gate. The same colours and words as the cones.
export const FLAG = { pole: 0.03, height: 2.1, endHeight: 2.7, cloth: [0.8, 0.5], sink: 0.4, collar: 0.07 };

const poleMaterial = new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.55, metalness: 0.25 });
const collarMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2825, roughness: 0.85 });
const clothMaterials: Record<string, THREE.MeshStandardMaterial | undefined> = {};

/** A flag's cloth: its colour with the word across it, or two white stripes on the orange gates. Plain colour with no canvas (tests). */
function clothMaterial(kind: ConeKind): THREE.MeshStandardMaterial {
  const made = clothMaterials[kind];
  if (made) return made;
  const k = CONE_KINDS[kind];
  const colour = `#${k.colour.toString(16).padStart(6, '0')}`;
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const ctx = context2d(canvas, 'A flag\'s cloth');
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#f2f2ee';
    if (k.word) {
      ctx.font = '700 64px Arial Narrow, Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(k.word, 128, 84, 220);
    } else {
      ctx.fillRect(0, 46, 256, 14);
      ctx.fillRect(0, 100, 256, 14);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(0, 0, 256, 8); // a hem at the top and a darker one at the foot, as a sewn flag has
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 152, 256, 8);
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  // A worded cloth shows its word on its front only, so it never reads backwards from behind (Jamie, walking the Old Pit, #1202): its back is
  // `clothBack`, plain. The orange cloth's stripes read the same from either side.
  return (clothMaterials[kind] = new THREE.MeshStandardMaterial({ color: map ? 0xffffff : k.colour, map, roughness: 0.8, side: k.word ? THREE.FrontSide : THREE.DoubleSide }));
}

/** The back of a worded cloth: its colour alone, drawn on the faces the front leaves out. Null for a cloth with no word, drawn both sides. */
function clothBack(kind: ConeKind): THREE.MeshStandardMaterial | null {
  const k = CONE_KINDS[kind];
  if (!k.word) return null;
  const key = `${kind}Back`;
  return (clothMaterials[key] ??= new THREE.MeshStandardMaterial({ color: k.colour, roughness: 0.8, side: THREE.BackSide }));
}

/**
 * Flags for a climb's gates (npc/hillClimb.ts climbGates) in place of cones: a pole planted in the ground at each side of each gate, plumb whatever the
 * slope, a collar at its foot and a finial on top, and a cloth reaching in across the gate and facing along the course. Green at the start, blue at the
 * finish and orange between, with START and FINISH written on the cloth's front and its back plain. The poles are taller at the two ends. One group, a few meshes (a set piece).
 */
export function buildClimbFlags(scene: THREE.Object3D, heightAt: (x: number, z: number) => number, gates: readonly ClimbGate[]): THREE.Group {
  const parts = new Parts();
  gates.forEach((g, i) => {
    const end = i === 0 || i === gates.length - 1;
    const kind = i === 0 ? 'start' : end ? 'finish' : 'orange';
    const height = end ? FLAG.endHeight : FLAG.height;
    const [cw, ch] = FLAG.cloth;
    const cloth = clothMaterial(kind);
    for (const side of [-1, 1]) {
      const x = g.x - g.tz * (g.half + 0.5) * side;
      const z = g.z + g.tx * (g.half + 0.5) * side;
      const y = heightAt(x, z);
      parts.rod(poleMaterial, [x, y - FLAG.sink, z], [x, y + height, z], FLAG.pole, FLAG.pole * 0.8, 6);
      parts.add(collarMaterial, new THREE.CylinderGeometry(FLAG.collar, FLAG.collar * 1.3, 0.12, 8), x, y + 0.04, z);
      parts.add(cloth, new THREE.SphereGeometry(0.05, 8, 6), x, y + height + 0.04, z); // the finial, in the cloth's colour
      // The cloth hangs from the pole towards the middle of the gate, facing the way the course runs (so the word reads riding in), with a wave
      // that grows away from the pole.
      const plane = new THREE.PlaneGeometry(cw, ch, 6, 3);
      const pos = plane.getAttribute('position');
      for (let v = 0; v < pos.count; v++) {
        const away = Math.abs(pos.getX(v) - (side < 0 ? -cw / 2 : cw / 2)) / cw; // 0 at the pole, 1 at the free edge
        pos.setZ(v, Math.sin(away * 5 + pos.getY(v) * 3) * 0.05 * away);
      }
      plane.computeVertexNormals();
      const toward = [side * g.tz, -side * g.tx]; // the unit vector from the pole to the gate's middle
      const at: [number, number, number, number, number, number] = [x + (toward[0] * cw) / 2, y + height - ch / 2 - 0.1, z + (toward[1] * cw) / 2, 0, Math.atan2(-g.tx, -g.tz), 0];
      parts.add(cloth, plane, ...at);
      const back = clothBack(kind);
      if (back) parts.add(back, plane.clone(), ...at);
    }
  });
  const group = parts.build({ castShadow: false });
  group.name = 'pitFlags';
  scene.add(group);
  return group;
}

/** How far the cone course's crooked cone leans, in radians. */
const CROOKED = 0.13;

/**
 * The cone course's cones (npc/coneCourse.ts coneSpots), one group each so a knocked one can be tipped over. Returns { group, cones }, the
 * cones in the order of `spots`. `lay` tips cone i by `fall` (0 up, 1 flat) away along (dx, dz).
 */
export function buildConeCourse(
  scene: THREE.Object3D, heightAt: (x: number, z: number) => number, spots: readonly { x: number, z: number }[], { scale = 1.4 }: { scale?: number } = {},
): { group: THREE.Group, cones: THREE.Group[] } {
  const group = new THREE.Group();
  group.name = 'coneCourse';
  const cones = spots.map((s, i) => {
    const pivot = new THREE.Group(); // at the cone's foot, so it tips about its base
    // Borrowed road cones are never a matched set (#738): the third has stood out in the sun for years, and the second sits crooked, up on
    // one edge of its base where something is under it. By place in the course, so no stream's draws move.
    const c = cone('orange', { fade: i === 2 ? 0.7 : 0 });
    c.scale.setScalar(scale);
    if (i === 1) {
      c.rotation.z = CROOKED;
      c.position.y = 0.17 * scale * Math.sin(CROOKED); // its low edge still on the ground
    }
    pivot.add(c);
    pivot.position.set(s.x, heightAt(s.x, s.z), s.z);
    group.add(pivot);
    return pivot;
  });
  scene.add(group);
  return { group, cones };
}

/** Tips a cone's pivot over by `fall` (0 standing, 1 on its side) in the direction (dx, dz), settling a little off the ground. */
export function layCone(pivot: THREE.Object3D, fall: number, dx: number, dz: number): void {
  pivot.rotation.set(0, 0, 0);
  if (fall <= 0) return;
  const a = fall * (Math.PI / 2 - 0.1);
  pivot.rotation.order = 'YXZ';
  pivot.rotation.y = Math.atan2(dx, dz);
  pivot.rotation.x = a; // after the yaw, local +z is the way it falls
}
