// The game's shaders prepared behind the start card (#372, #1805): every program the scene draws with, then the variants play would otherwise
// link as it first shows them: the snow coat's on a day without snow, the shadow pass's for every caster, what the card builds ahead and keeps
// out of the scene, and the girls' changes of clothes as each garment is made. docs/decisions/performance.md, "No shader linked in a frame of
// play (#1805)".

import { prepareApart, prepareShaders, prepareShadowShaders, type ShaderSplit } from './shaderPrep.ts';
import { readyGarmentShaders } from '../npc/outfit.ts';
import { propsAheadRoots, type GlassAhead, type RootsGame } from '../start/propsAhead.ts';
import { Group } from 'three';
import type { Camera, Material, Object3D, Scene, WebGLRenderer } from 'three';
import { DrawAhead } from '../npc/drawAhead.ts';

/** What a girl's rig is given for her changes of clothes. */
interface GarmentRig {
  root: Object3D;
  shadersAhead?: ((meshes: Object3D[]) => void) | null;
  drawAhead?: DrawAhead | null;
}

/** Something drawn as points or a mesh, made ahead (smoke, dust, spray, ruts). */
interface Drawn {
  points?: Object3D;
  mesh?: Object3D;
}

/** Someone on the lane with a rig of her own: a visitor, or one of the kids. */
interface Rider { rig: { root: Object3D } }

/** The lane's bodies and riders, as their shaders are prepared. */
interface LaneView { masters: Map<string, { object: Object3D }>, rigs: Record<string, Rider | undefined>, kidRigs: (Rider | undefined)[], bevs?: Map<string, Rider>, tuners?: Map<string, Rider> }

/** What the shader step behind the card cost (#372, #1805), and in ms where it went (#2034). */
export interface ShaderPrep {
  children: number;
  ms: number;
  split: ShaderSplit;
  pauses: number; // how many times the page was given back between slices
  snow: number;
  shadowPrograms: number;
  seeThrough: number; // the job by hand's cutaway's (#2185)
  programs: number;
}

/** A job by hand's host, as the card asks for its cutaway's programs (workshop/handJobHost.ts seeThroughStandIns). */
interface SeeThroughHost {
  plug: unknown;
  seeThroughStandIns(root: Object3D, done: Set<Material>): { back: (() => void) | undefined, more: boolean };
}

/** The game as its shaders are prepared from it. `drawAhead`, `shaderPrep` and `preparedAhead` are the ones this gives it. */
export interface ShaderGame extends RootsGame {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  companions: { rig: GarmentRig, phone?: unknown }[];
  weatherHost: { coatAhead(root: object): (() => void) | null, standInCoat(root: Object3D, covered?: null): (() => void) | null };
  drawAhead?: DrawAhead | null;
  shaderPrep?: ShaderPrep;
  preparedAhead?: WeakSet<Object3D>;
  moverRig?: { group: Object3D } | null;
  trafficHost: { road: { model: Object3D | null, smoke?: Drawn | null }, view: LaneView }; // the road's model: on a day it comes
  looksAhead?: { looks: Map<string, GlassAhead & { quad: { model: Object3D }, smokes?: Record<string, Drawn | null>, effects?: { dust: Drawn, spray: Drawn, ruts: Drawn } }> } | null;
  units?: (GlassAhead & { quad: { model: Object3D } })[];
  bench?: { parts?: { models: Map<unknown, unknown> }, hand: SeeThroughHost } | null;
}

/**
 * Milliseconds of asking for programs between giving the page back, behind the card (#2034). Each time it is given back the card's paused frame
 * runs whole (the wear's bake, a vehicle's look built ahead, the girls' clothes fitted: about 280 ms as the laptop), so at `prepareShaders`' own
 * 8 ms the step was 80% that frame's work and 13% its own, and at 50 still 74%. At 250 it gives the page back about seven times as the laptop
 * rather than 170; the card is drawn twice a second, its tips change every few seconds and it takes no click before "Ready".
 */
export const CARD_SLICE_MS = 250;

/** Everything the scene draws with, then the snow coat's and the shadows' variants. Resolves once linked, with `g.shaderPrep` set to what it cost. */
export async function prepareGameShaders(g: ShaderGame): Promise<void> {
  const { renderer, scene, camera } = g;
  // From here a change of clothes' garments have their programs asked for as each is made, before she wears it (outfit.js); what she wore
  // before now is in the scene, so in the passes below.
  for (const c of g.companions) c.rig.shadersAhead = (m: Object3D[]) => readyGarmentShaders(m, renderer, scene, camera, (root) => g.weatherHost.coatAhead(root));
  // And drawn once before she wears them, a mesh a frame, writing nothing, so the swap's frame draws none of them first (npc/drawAhead.ts, #1832).
  if (!g.drawAhead) {
    const stage = new Group();
    stage.name = 'drawnAhead';
    scene.add(stage);
    g.drawAhead = new DrawAhead(stage);
  }
  for (const c of g.companions) c.rig.drawAhead = g.drawAhead;
  const started = performance.now();
  const sliceMs = CARD_SLICE_MS;
  const r = await prepareShaders(renderer, scene, camera, { sliceMs });
  // The snow coat's, on stand-in copies of the materials, a child of the scene at a time; then the girls' again, as they are refitted behind
  // the card (their shirts dealt) while it runs, and what they wear may be new.
  const before = (renderer.info.programs?.length ?? 0);
  const coat = (root: Object3D): (() => void) | void => coatAll(g, root);
  const coated = await prepareShaders(renderer, scene, camera, { around: coat, sliceMs });
  const girls = await prepareShaders(renderer, scene, camera, { roots: g.companions.map((c) => c.rig.root), around: coat, sliceMs });
  const snow = (renderer.info.programs?.length ?? 0) - before;
  const seeThrough = await prepareSeeThrough(g, (g.units ?? []).map((u) => u.quad.model), sliceMs);
  const shadowsFrom = performance.now();
  const shadows = prepareShadowShaders(renderer, scene, camera);
  // Where the step's time went (#2034), summed over the three passes: asking, the pauses between slices, the driver after the last ask, the shadows' draw.
  const passes = [r, coated, girls];
  const sum = (k: 'askMs' | 'pausedMs' | 'pauses' | 'waitMs'): number => passes.reduce((t, p) => t + p[k], 0);
  const split = { asking: sum('askMs'), paused: sum('pausedMs'), driver: sum('waitMs'), shadows: performance.now() - shadowsFrom };
  g.shaderPrep = { children: r.children, ms: performance.now() - started, split, pauses: sum('pauses'), snow, shadowPrograms: shadows.programs, seeThrough, programs: (renderer.info.programs?.length ?? 0) };
}

/**
 * What was built ahead behind a card and is kept out of the scene until play brings it (start/buildAhead.ts, #1801), its programs and its
 * shadows' prepared apart once built: the mover's trailer, the rolling road and her smoke, each arriving vehicle's look and smoke, the lane's
 * masters, the visitors and the kids, and the effects, items and props (start/propsAhead.ts). Returns the promise, or null when nothing new is waiting.
 */
export function prepareAheadShaders(g: ShaderGame): Promise<number> | null {
  const prepared = (g.preparedAhead ??= new WeakSet());
  const roots: unknown[] = [g.moverRig?.group, g.trafficHost.road.model, g.trafficHost.road.smoke?.points];
  // The lane's masters, never in the scene: their copies share their materials, so the shadows' are made here, not in the frame a copy casts.
  for (const m of g.trafficHost.view.masters.values()) roots.push(m.object);
  // The visitors and the kids, built one a frame beside the scene's own pass (TrafficView.stockUp): one built after it had gone by was prepared
  // nowhere, so the first kid out in a plaid shirt linked three programs in play (#1950).
  // Bev and the tuner are one in each of their uniforms, and only the one she has on is among the rigs (#1555).
  const { rigs, bevs, tuners, kidRigs } = g.trafficHost.view;
  const riders = [...new Set([...Object.values(rigs), ...bevs?.values() ?? [], ...tuners?.values() ?? [], ...kidRigs])].flatMap((r) => (r ? [r.rig.root] : [])).filter((r) => !prepared.has(r));
  roots.push(...riders);
  // The effects, items and props made with the game or behind the card, kept out of the scene or hidden in it (start/propsAhead.ts, #1806),
  // so the first look at one links no program of its own: the dip's pieces, the bench's parts, the batteries, the lunch bags and the rest.
  roots.push(...propsAheadRoots(g));
  for (const look of g.looksAhead?.looks.values() ?? []) {
    roots.push(look.quad.model);
    for (const fx of Object.values(look.smokes ?? {})) roots.push(fx?.points);
    if (look.effects) roots.push(look.effects.dust.points, look.effects.spray.points, look.effects.ruts.mesh);
  }
  const fresh = roots.filter((r): r is Object3D => isObject3D(r) && !prepared.has(r));
  if (!fresh.length) return null;
  for (const r of fresh) prepared.add(r);
  // An arriving vehicle may go straight to the bench: its cutaway's too (#2185).
  const arriving = [...g.looksAhead?.looks.values() ?? []].map((look) => look.quad.model).filter((m) => fresh.includes(m));
  const apart = prepareApart(g.renderer, g.scene, g.camera, fresh).then(async (n) => n + (arriving.length ? await prepareSeeThrough(g, arriving) : 0));
  return riders.length ? apart.then(async (n) => n + await prepareCoated(g, riders)) : apart;
}

/**
 * The job by hand's cutaway's programs for the vehicles `roots` (#2185): the bodywork between you and the step's part is drawn with a
 * see-through copy of its material, a program its own material never asks for. Resolves with how many were linked.
 */
async function prepareSeeThrough(g: ShaderGame, roots: Object3D[], sliceMs?: number): Promise<number> {
  const hand = g.bench?.hand;
  if (!hand) return 0;
  const before = g.renderer.info.programs?.length ?? 0;
  const done = new Set<Material>();
  // Again for a vehicle with more materials than the pool has spares (it lends them a vehicle at a time), with what it had left out.
  for (let todo = roots; todo.length;) {
    const again: Object3D[] = [];
    const around = (root: Object3D): (() => void) | undefined => {
      const { back, more } = hand.seeThroughStandIns(root, done);
      if (more) again.push(root);
      return back;
    };
    await prepareShaders(g.renderer, g.scene, g.camera, { roots: todo, around, ...(sliceMs ? { sliceMs } : {}) });
    todo = again;
  }
  return (g.renderer.info.programs?.length ?? 0) - before;
}

/** The snow coat's programs for `roots`, which the scene's own pass with the coat on may have missed. Resolves with how many were linked. */
async function prepareCoated(g: ShaderGame, roots: Object3D[]): Promise<number> {
  const before = g.renderer.info.programs?.length ?? 0;
  // At the default slice: this also runs behind a pause card, which takes the click to play at any moment.
  await prepareShaders(g.renderer, g.scene, g.camera, { roots, around: (root) => coatAll(g, root) });
  return (g.renderer.info.programs?.length ?? 0) - before;
}

/**
 * The snow coat's stand-ins on everything under `root` that could take it, wherever it stands now (#2128). The coat itself (weatherHost.coatSnow)
 * leaves out what is indoors where it stands when the first snow comes, not where it stood behind the card: a bottle carried from the barn's
 * shelf to the bench end, or a can left in the yard, is coated in play. Measured here, the indoor things' coated programs were never asked for,
 * and the first look at one after the snow linked its program in the frame. Asking for the ones that never leave the barn as well costs little:
 * on the smoke test's farm 996 more meshes take a stand-in and 2 more programs are linked.
 */
function coatAll(g: ShaderGame, root: Object3D): (() => void) | undefined {
  return g.weatherHost.standInCoat(root, null) ?? undefined; // null: indoors is not measured; undefined: nothing to take off
}

/** Whether a root is one of three's objects (a stand-in's `isObject3D` counts, as three's own checks do). */
function isObject3D(r: unknown): r is Object3D {
  return typeof r === 'object' && r !== null && 'isObject3D' in r && r.isObject3D === true;
}
