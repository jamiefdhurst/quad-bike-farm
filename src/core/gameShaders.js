// The game's shaders prepared behind the start card (#372, #1805): every program the scene draws with, then the variants play would otherwise
// link as it first shows them: the snow coat's on a day without snow, the shadow pass's for every caster, what the card builds ahead and keeps
// out of the scene, and the girls' changes of clothes as each garment is made. docs/decisions/performance.md, "No shader linked in a frame of
// play (#1805)".

import { prepareApart, prepareShaders, prepareShadowShaders } from './shaderPrep.js';
import { readyGarmentShaders } from '../npc/outfit.js';
import { propsAheadRoots } from '../start/propsAhead.js';
import { Group } from 'three';
import { DrawAhead } from '../npc/drawAhead.js';

/** Everything the scene draws with, then the snow coat's and the shadows' variants. Resolves once linked, with `g.shaderPrep` set to what it cost. */
export async function prepareGameShaders(g) {
  const { renderer, scene, camera } = g;
  // From here a change of clothes' garments have their programs asked for as each is made, before she wears it (outfit.js); what she wore
  // before now is in the scene, so in the passes below.
  for (const c of g.companions) c.rig.shadersAhead = (m) => readyGarmentShaders(m, renderer, scene, camera, (root) => g.weatherHost.coatAhead(root));
  // And drawn once out of sight before she wears them, writing nothing, so the swap's frame uploads none of their buffers (npc/drawAhead.js, #1832).
  if (!g.drawAhead) {
    const stage = new Group();
    stage.name = 'drawnAhead';
    scene.add(stage);
    g.drawAhead = new DrawAhead(stage);
  }
  for (const c of g.companions) c.rig.drawAhead = g.drawAhead;
  const started = performance.now();
  const r = await prepareShaders(renderer, scene, camera);
  // The snow coat's, on stand-in copies of the materials, a child of the scene at a time; then the girls' again, as they are refitted behind
  // the card (their shirts dealt) while it runs, and what they wear may be new.
  const before = renderer.info.programs.length;
  const coat = (root) => g.weatherHost.standInCoat(root);
  await prepareShaders(renderer, scene, camera, { around: coat });
  await prepareShaders(renderer, scene, camera, { roots: g.companions.map((c) => c.rig.root), around: coat });
  const snow = renderer.info.programs.length - before;
  const shadows = prepareShadowShaders(renderer, scene, camera);
  g.shaderPrep = { ...r, ms: performance.now() - started, snow, shadowPrograms: shadows.programs, programs: renderer.info.programs.length };
}

/**
 * What was built ahead behind a card and is kept out of the scene until play brings it (start/buildAhead.js, #1801), its programs and its
 * shadows' prepared apart once built: the mover's trailer, the rolling road and her smoke, each arriving vehicle's look and smoke, the lane's
 * masters and the effects, items and props (start/propsAhead.js). Returns the promise, or null when nothing new is waiting.
 */
export function prepareAheadShaders(g) {
  g.preparedAhead ??= new WeakSet();
  const roots = [g.moverRig?.group, g.trafficHost.road.model, g.trafficHost.road.smoke?.points];
  // The lane's masters, never in the scene: their copies share their materials, so the shadows' are made here, not in the frame a copy casts.
  for (const m of g.trafficHost.view.masters.values()) roots.push(m.object);
  // The effects, items and props made with the game or behind the card, kept out of the scene or hidden in it (start/propsAhead.js, #1806),
  // so the first look at one links no program of its own: the dip's pieces, the bench's parts, the batteries, the lunch bags and the rest.
  roots.push(...propsAheadRoots(g));
  for (const look of g.looksAhead?.looks.values() ?? []) {
    roots.push(look.quad.model);
    for (const fx of Object.values(look.smokes ?? {})) roots.push(fx?.points);
    if (look.effects) roots.push(look.effects.dust.points, look.effects.spray.points, look.effects.ruts.mesh);
  }
  const fresh = roots.filter((r) => r?.isObject3D && !g.preparedAhead.has(r));
  if (!fresh.length) return null;
  for (const r of fresh) g.preparedAhead.add(r);
  return prepareApart(g.renderer, g.scene, g.camera, fresh);
}
