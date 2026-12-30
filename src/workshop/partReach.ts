// Whether a look can reach each part a job by hand is on (#2117): for each, whether its node is on the model and in sight, where you could
// stand within reach of it, and what the game's own Interaction (interaction/interaction.ts) picks for looks at it from there: the part, or
// what it lands on instead (the vehicle, another part by name, or nothing). Nothing is drawn here: the flash (partFlash.ts) and the console's
// `byhand targets` and `byhand aim` (handJobHost.ts) read it, and the tests that find every part (#1878, #2118, #2125) call it.
//
// The rules it measures by, so a later change can be held to the same ones:
//   - Where you stand: placesToStand. On the floor the vehicle stands on, outside the vehicle's own footprint (its drawn meshes' box in its
//     own frame, widened by your body's radius), with your eye at eye height and within the part's reach of where you look.
//   - What you look at: aimsAt. A part drawn as its own node is looked at where you see it, its drawn middle and a spread over its shape; a
//     part that is a spot on or by its node (a valve on a wheel, a marker behind it, a carb screw) has only its spot, its unseen ball.

import * as THREE from 'three';
import { Interaction, type Interactable } from '../interaction/interaction.ts';
import { normalisePrompt } from '../interaction/prompt.ts';

/** Your body's radius, from the player's capsule (player/player.ts CAPSULE_RADIUS): how far you stand off anything. */
export const BODY_RADIUS = 0.3;
/** Of the drawn part's size, how far off its middle the spread of looks goes: half way to its edge. */
const SPREAD = 0.5;

/** A part a look is tried at. */
export interface PartAim {
  key: string;
  name: string;
  node: THREE.Object3D | null; // null: the vehicle's model hasn't it
  item: Interactable | null; // what you point at on it, as the Interaction has it; null when nothing was put on it
  spot: boolean; // its target is a spot on or by its node, not the node's own middle (a valve on its wheel, a marker)
  uses?: boolean; // whether the job does anything with it (#222: the others are named and offer nothing)
}

/** Where the looks are cast from and among what. */
export interface ReachWorld {
  model: THREE.Object3D; // the vehicle's model: where you can't stand
  items: readonly Interactable[]; // everything the game's Interaction chooses among
  range: number; // the player's reach, for anything with no range of its own (player/playerParams.ts interactRange)
  eyeHeight: number; // the eye above the feet (player/playerParams.ts eyeHeight)
  floor?: number; // the floor's height; the foot of the vehicle's drawn meshes when not given
}

/** A place you can stand: your feet and your eye. */
export interface Stand {
  feet: THREE.Vector3;
  eye: THREE.Vector3;
}

/** One part's line of the report. */
export interface PartReach {
  key: string;
  name: string;
  uses: boolean;
  onModel: boolean; // its node is on the model
  inSight: boolean; // it, and everything it hangs on, is shown (not under a seat that is on)
  drawn: boolean; // it has a shape of its own you can see to aim at; false: only its spot
  stand: Stand | null; // the nearest place you can stand within reach of it, or null when there is none
  looks: number; // how many looks were tried at it from there
  hits: number; // how many of them the Interaction gave the part
  focused: boolean; // the look at its middle (its spot, or its drawn middle) gives the part
  landsOn: string | null; // where the look at its middle doesn't: 'the vehicle', 'the <part>', what else says, or 'nothing'
  misses: Record<string, number>; // what every look that missed landed on, counted
}

/** Whether `node` and everything it hangs on is shown, up to the scene's root. */
export function shown(node: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = node; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * Whether material `m` draws something there: shown, and not light added over the scene (a headlamp's beam, always drawn and at nothing
 * when the lamp is off, reaches 7 m ahead of the bars it hangs on: #1878).
 */
export function drawsSomething(m: THREE.Material): boolean {
  return m.visible && m.blending !== THREE.AdditiveBlending;
}

/** Whether `m` is drawn: a visible mesh whose material shows (not an unseen target), and with `light`, a beam of light too. */
function isDrawn(o: THREE.Object3D, light = false): o is THREE.Mesh {
  if (!(o instanceof THREE.Mesh) || !o.visible) return false;
  const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
  return mats.some((m) => (light ? m.visible : drawsSomething(m)));
}

/**
 * The drawn meshes under `root` that are shown, leaving out any of `skip` (the parts' unseen targets and what is under them). A part's
 * shape leaves out a beam of light; the vehicle's footprint and floor (`light`) still count it, as #2117 measured them.
 */
function drawnMeshes(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D> = new Set(), light = false): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible || skip.has(o)) return;
    if (isDrawn(o, light)) out.push(o);
    for (const c of o.children) walk(c);
  };
  walk(root);
  return out;
}

/** The box round `meshes` in world space, from their geometry's own boxes. */
function worldBox(meshes: readonly THREE.Mesh[], out = new THREE.Box3()): THREE.Box3 {
  out.makeEmpty();
  const b = new THREE.Box3();
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) out.union(b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
  }
  return out;
}

/** The vehicle's footprint, in its own frame: its drawn meshes' box. */
function footprint(model: THREE.Object3D): THREE.Box3 {
  model.updateWorldMatrix(true, true);
  const inv = model.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  const m = new THREE.Matrix4();
  for (const mesh of drawnMeshes(model, new Set(), true)) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) box.union(b.copy(mesh.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, mesh.matrixWorld)));
  }
  return box;
}

/** The floor under the vehicle: the foot of its drawn meshes. */
export function floorUnder(model: THREE.Object3D): number {
  const box = worldBox(drawnMeshes(model, new Set(), true));
  return box.isEmpty() ? model.getWorldPosition(new THREE.Vector3()).y : box.min.y;
}

/**
 * The places you can stand to reach point `at` (world space), nearest first: one in each of `ways` directions round it, the first step out
 * from it that is clear of `model`'s footprint (widened by your body's radius) on the floor, kept only where your eye, `eyeHeight` above
 * your feet, is within `reach` of `at`. Empty when nowhere is. The walls, the bench and anything else in the barn aren't counted: only the
 * vehicle is in the way.
 */
export function placesToStand(at: THREE.Vector3, model: THREE.Object3D, { reach, eyeHeight, floor = floorUnder(model), ways = 24, clear = BODY_RADIUS }: { reach: number, eyeHeight: number, floor?: number, ways?: number, clear?: number }): Stand[] {
  const box = footprint(model);
  const inv = model.matrixWorld.clone().invert();
  const local = new THREE.Vector3();
  const inside = (p: THREE.Vector3): boolean => {
    if (box.isEmpty()) return false;
    local.copy(p).applyMatrix4(inv);
    return local.x > box.min.x - clear && local.x < box.max.x + clear && local.z > box.min.z - clear && local.z < box.max.z + clear;
  };
  const out: Stand[] = [];
  for (let i = 0; i < ways; i++) {
    const a = (i / ways) * Math.PI * 2;
    for (let r = 0; r <= reach; r += 0.05) {
      const feet = new THREE.Vector3(at.x + Math.cos(a) * r, floor, at.z + Math.sin(a) * r);
      if (inside(feet)) continue;
      const eye = feet.clone().setY(floor + eyeHeight);
      if (eye.distanceTo(at) <= reach) out.push({ feet, eye });
      break;
    }
  }
  return out.sort((p, q) => p.eye.distanceTo(at) - q.eye.distanceTo(at));
}

/** Where part `p`'s target is, in world space: the middle of its unseen ball (or a whole part's own shape). */
function targetMiddle(p: PartAim): THREE.Vector3 | null {
  if (!p.item) return null;
  const box = new THREE.Box3().setFromObject(p.item.target);
  return box.isEmpty() ? p.item.target.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
}

/** The targets of every part, and what hangs under them, so a part's drawn shape leaves them out. */
function targetsOf(parts: readonly PartAim[]): Set<THREE.Object3D> {
  const out = new Set<THREE.Object3D>();
  for (const p of parts) p.item?.target.traverse((o) => out.add(o));
  return out;
}

/** What you look at on part `p`: its drawn meshes (none for a spot or a marker). */
function shapeOf(p: PartAim, parts: readonly PartAim[]): THREE.Mesh[] {
  return p.spot || !p.node ? [] : drawnMeshes(p.node, targetsOf(parts));
}

/** The middle of what you look at on part `p`: its drawn middle, or its spot. */
export function middleOf(p: PartAim, parts: readonly PartAim[] = [p]): THREE.Vector3 | null {
  const held = p.node && heldAt(p.node);
  if (held) return targetMiddle(p);
  const shape = shapeOf(p, parts);
  return shape.length ? worldBox(shape).getCenter(new THREE.Vector3()) : targetMiddle(p);
}

/** Where `node` is taken hold of, in its own frame, where its model says: bars that carry a mudguard and a lamp too, whose middle is in the wheel (the Plover's, #2340). */
function heldAt(node: THREE.Object3D): THREE.Vector3 | null {
  const at: unknown = node.userData.heldAt;
  return at instanceof THREE.Vector3 ? at : null;
}

/**
 * Where on `node` its target goes, in its own frame, into `out`: a mesh built in its parent's frame (the cap's tube) has its middle in its
 * geometry, not at its origin; a group at the middle of what it draws, hidden or not (#1878: a car's bonnet was at its hinge, and a silencer
 * off still has its place); a marker, which draws nothing, just above its spot.
 */
export function nodeMiddle(node: THREE.Object3D, out = new THREE.Vector3()): THREE.Vector3 {
  if (node instanceof THREE.Mesh) {
    node.geometry.computeBoundingSphere();
    const sphere = node.geometry.boundingSphere;
    return sphere ? out.copy(sphere.center) : out.set(0, 0, 0);
  }
  const held = heldAt(node);
  if (held) return out.copy(held);
  node.updateWorldMatrix(true, true);
  const inv = node.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  const m = new THREE.Matrix4();
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some(drawsSomething)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox) box.union(b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
  });
  return box.isEmpty() ? out.set(0, 0.012, 0) : box.getCenter(out);
}

/** The middle in world space of what `node` shows (its drawn meshes that are shown), or null where it shows nothing: a marker. */
export function shownMiddle(node: THREE.Object3D): THREE.Vector3 | null {
  const held = heldAt(node);
  if (held) return node.localToWorld(held.clone());
  const shape = drawnMeshes(node);
  return shape.length ? worldBox(shape).getCenter(new THREE.Vector3()) : null;
}

/** At most this many of a shape's corners are read to find its edges, every so many taken from a big one (a tarp). */
const MOST_CORNERS = 4000;

/** The corners of `shape`'s meshes in world space, at most MOST_CORNERS of them. */
function cornersOf(shape: readonly THREE.Mesh[]): THREE.Vector3[] {
  const total = shape.reduce((n, m) => n + (m.geometry.getAttribute('position')?.count ?? 0), 0);
  const every = Math.max(1, Math.ceil(total / MOST_CORNERS));
  const out: THREE.Vector3[] = [];
  for (const m of shape) {
    const pos = m.geometry.getAttribute('position');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += every) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}

/**
 * The points a look at part `p` from `eye` is aimed at, its middle first: for a drawn part, then one each way across it as you see it (left,
 * right, up, down and the four between), half way from its middle to its furthest corner that way, kept where a look there meets its shape;
 * for a spot, only the spot.
 */
export function aimsAt(p: PartAim, eye: THREE.Vector3, parts: readonly PartAim[] = [p]): THREE.Vector3[] {
  const shape = shapeOf(p, parts);
  const middle = shape.length ? worldBox(shape).getCenter(new THREE.Vector3()) : targetMiddle(p);
  if (!middle) return [];
  if (!shape.length) return [middle];
  const ahead = middle.clone().sub(eye).normalize();
  const right = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, ahead).normalize();
  const corners = cornersOf(shape).map((c) => c.sub(middle));
  const ray = new THREE.Raycaster();
  const out = [middle];
  for (let k = 0; k < 8; k++) {
    const way = right.clone().multiplyScalar(Math.cos((k * Math.PI) / 4)).addScaledVector(up, Math.sin((k * Math.PI) / 4));
    let far: THREE.Vector3 | null = null;
    for (const c of corners) if (!far || c.dot(way) > far.dot(way)) far = c;
    if (!far || far.dot(way) <= 1e-4) continue;
    const to = middle.clone().addScaledVector(far, SPREAD);
    ray.set(eye, to.sub(eye).normalize());
    const hit = ray.intersectObjects(shape, false)[0];
    if (hit) out.push(hit.point);
  }
  return out;
}

/** Whether `o` hangs on `model`. */
function isOn(o: THREE.Object3D, model: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === model) return true;
  return false;
}

/** What a look focused, in words: the part by name, the vehicle (`model`'s own; another by its name), what anything else says, or nothing. */
function landedOn(f: Interactable | null, parts: readonly PartAim[], model: THREE.Object3D): string {
  if (!f) return 'nothing';
  const part = parts.find((p) => p.item === f);
  if (part) return `the ${part.name}`;
  if (f.unit) return isOn(f.target, model) ? 'the vehicle' : `the ${f.unit.label}`;
  let said: string | null = null;
  try {
    const p = normalisePrompt(f.prompt());
    said = p?.action ?? p?.info ?? null;
  } catch {
    said = null; // a prompt that needs something not there now: named as something unnamed
  }
  return said ? `"${said}"` : 'something unnamed';
}

/** A look from `eye` at `to`, through the game's own choosing (Interaction.update), over `world`'s items: what it focuses. */
export function lookAt(eye: THREE.Vector3, to: THREE.Vector3, world: Pick<ReachWorld, 'items' | 'range'>, chooser = new Interaction()): Interactable | null {
  chooser.items = [...world.items];
  const dir = to.clone().sub(eye).normalize();
  return chooser.update({ getViewRay: (r: THREE.Ray) => r.set(eye, dir) }, world.range);
}

/** What a look from `eye` at `to` lands on, in words (landedOn's), with the item it focused. */
export function lookFrom(eye: THREE.Vector3, to: THREE.Vector3, parts: readonly PartAim[], world: Pick<ReachWorld, 'items' | 'range' | 'model'>): { item: Interactable | null, says: string } {
  const item = lookAt(eye, to, world);
  return { item, says: landedOn(item, parts, world.model) };
}

/** The report: a line for each of `parts`, in their order (PartReach). */
export function partReport(parts: readonly PartAim[], world: ReachWorld): PartReach[] {
  const chooser = new Interaction();
  const floor = world.floor ?? floorUnder(world.model);
  return parts.map((p): PartReach => {
    const line: PartReach = {
      key: p.key, name: p.name, uses: p.uses ?? true, onModel: !!p.node, inSight: !!p.node && shown(p.node), drawn: shapeOf(p, parts).length > 0,
      stand: null, looks: 0, hits: 0, focused: false, landsOn: p.node ? null : 'nothing', misses: {},
    };
    const at = middleOf(p, parts);
    if (!p.node || !at) return line;
    const reach = p.item?.range?.() ?? world.range;
    const stand = placesToStand(at, world.model, { reach, eyeHeight: world.eyeHeight, floor })[0] ?? null;
    line.stand = stand;
    if (!stand) {
      line.landsOn = 'nothing: nowhere to stand within reach';
      return line;
    }
    aimsAt(p, stand.eye, parts).forEach((to, i) => {
      const item = lookAt(stand.eye, to, world, chooser);
      line.looks++;
      if (item && item === p.item) {
        line.hits++;
        if (i === 0) line.focused = true;
        return;
      }
      const says = landedOn(item, parts, world.model);
      line.misses[says] = (line.misses[says] ?? 0) + 1;
      if (i === 0) line.landsOn = says;
    });
    return line;
  });
}

/**
 * A look from `eye` that just misses `at` (#2118): `degrees` off the line to it, the `k`th of `ways` round it (0 to the right as you see it,
 * then up), as far off as `at` is. Where it points, a point to hand to lookAt.
 */
export function offAim(eye: THREE.Vector3, at: THREE.Vector3, degrees: number, k: number, ways = 8): THREE.Vector3 {
  const to = at.clone().sub(eye);
  const far = to.length();
  const ahead = to.normalize();
  const right = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, ahead).normalize();
  const a = (k / ways) * Math.PI * 2;
  const t = (degrees * Math.PI) / 180;
  const way = right.multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
  return eye.clone().addScaledVector(ahead.multiplyScalar(Math.cos(t)).addScaledVector(way, Math.sin(t)), far);
}

/** One part's line of the off-centre report: how many looks just off its middle were given the part, and what the rest landed on. */
export interface OffReach {
  key: string;
  name: string;
  uses: boolean;
  stand: Stand | null; // where the looks were cast from: the nearest place to stand within reach, as the report's
  looks: number;
  hits: number;
  misses: Record<string, number>; // what every look that missed landed on, counted ('the vehicle', 'the <part>', ...)
}

/**
 * The off-centre report (#2118): for each of `parts` on the model and in sight, from the nearest place to stand within its reach (as
 * partReport stands), `ways` looks `degrees` off the middle of what you look at on it, all round, through the game's own choosing. Kept apart
 * from partReport's "reached", which is the look dead on: this is how forgiving a near miss is, as a player's aim is.
 */
export function offReport(parts: readonly PartAim[], world: ReachWorld, degrees: number, { ways = 8 }: { ways?: number } = {}): OffReach[] {
  const chooser = new Interaction();
  const floor = world.floor ?? floorUnder(world.model);
  const out: OffReach[] = [];
  for (const p of parts) {
    const at = p.node && shown(p.node) ? middleOf(p, parts) : null;
    if (!at) continue;
    const reach = p.item?.range?.() ?? world.range;
    const stand = placesToStand(at, world.model, { reach, eyeHeight: world.eyeHeight, floor })[0] ?? null;
    const line: OffReach = { key: p.key, name: p.name, uses: p.uses ?? true, stand, looks: 0, hits: 0, misses: {} };
    out.push(line);
    if (!stand) continue;
    for (let k = 0; k < ways; k++) {
      const item = lookAt(stand.eye, offAim(stand.eye, at, degrees, k, ways), world, chooser);
      line.looks++;
      if (item && item === p.item) line.hits++;
      else {
        const says = landedOn(item, parts, world.model);
        line.misses[says] = (line.misses[says] ?? 0) + 1;
      }
    }
  }
  return out;
}

/** One part's line: whether a look at its middle reaches it or what it lands on, how many of the looks across it do, and what the rest hit. */
export function partLine(l: PartReach): string {
  const name = `the ${l.name}${l.uses ? '' : ' (not part of this job)'}`;
  if (!l.onModel) return `${name}: not on the model now`; // missing, or a node made only the first time it is reached (under the seat)
  const sight = l.inSight ? '' : ', out of sight';
  if (!l.stand) return `${name}${sight}: nowhere to stand within reach`;
  const spread = l.drawn ? `, ${l.hits} of ${l.looks} looks across it` : ', its spot only';
  const misses = Object.entries(l.misses).map(([what, n]) => `${what} ${n}`).join(', ');
  return `${name}${sight}: ${l.focused ? 'a look reaches it' : `a look lands on ${l.landsOn}`}${spread}${misses ? ` (missed: ${misses})` : ''}`;
}

/**
 * The report as lines to read, headed with `title`: how many parts the job works on and how many of them a look reaches, and the same for
 * the other parts it names (#222), then a line for each, the job's own first. `short` leaves the other parts' lines out (the panel's toast).
 */
export function reportText(title: string, lines: readonly PartReach[], { short = false }: { short?: boolean } = {}): string {
  const own = lines.filter((l) => l.uses);
  const rest = lines.filter((l) => !l.uses);
  const reached = (ls: readonly PartReach[]): number => ls.filter((l) => l.focused).length;
  const parts = (n: number): string => `${n} part${n === 1 ? '' : 's'}`;
  const others = rest.length ? `; ${rest.length} more part${rest.length === 1 ? '' : 's'} it names, ${rest.filter((l) => !l.onModel).length} of them not on the model now, a look reaches ${reached(rest)}` : '';
  return [`${title}: ${parts(own.length)} it works on, a look reaches ${reached(own)}${others}`, ...own.map(partLine), ...(short ? [] : rest.map(partLine))].join('\n');
}
