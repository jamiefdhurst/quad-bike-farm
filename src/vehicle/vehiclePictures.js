import * as THREE from 'three';
import { fitCamera, addStudio } from '../effects/studioShot.js';
import { MudCoat } from '../effects/mudCoat.js';
import { buildQuadModel, BODY_STYLES, poseSuspension } from './quadModel.js';
import { QUAD_LAYOUT, quadLayout } from './quadPhysics.js';
import { buildAtcModel, T185_LAYOUT } from './t185Model.js';
import { buildMiniMotoModel, MOTO_LAYOUT } from './miniMotoModel.js';
import { buildPloverModel, PLOVER_LAYOUT } from './ploverModel.js';
import { buildAgModel, AG_LAYOUT } from './shepherdModel.js';
import { buildMowerModel, MOWER_LAYOUT } from './mowerModel.js';
import { buildTractorModel, TRACTOR_LAYOUT } from './tractorModel.js';
import { buildUtvModel, UTV_LAYOUT } from './utvModel.js';
import { buildCabModel, TOR_LAYOUT, CRAG_LAYOUT } from './cabModel.js';
import { buildCarModel, carLayout, carModelOptions } from './carModel.js';

/**
 * A photo of a vehicle for a small ad (#1392): its own model, built fresh in the colour the ad gives and wearing the wear the ad says (the
 * same wear layer the vehicles in the yard wear, effects/mudCoat.js, with no mud: a seller washes it for the photo), shot as the shed
 * catalogue's pieces are (effects/studioShot.js) from three-quarter front and a little above. Built fresh rather than copied from a vehicle
 * in the yard, so nothing the picture's renderer touches is shared with the game's.
 */

export const VEHICLE_PICTURE_SIZE = { w: 128, h: 96 }; // the kept picture in pixels, shown at half that on the card, so it is sharp on a high-density screen
const VIEW = [1.25, 0.75, 1.5]; // the direction to the camera: front is +z and the right side +x, so three-quarter front from a little above

// Each kind of vehicle's model and layout, as QuadUnit builds it (vehicle/quadUnit.js), by the flag on its spec that says which it is.
const KINDS = [
  ['miniMoto', (s, o) => [buildMiniMotoModel(o), MOTO_LAYOUT]],
  ['classicBike', (s, o) => [buildPloverModel(o), PLOVER_LAYOUT]],
  ['farmBike', (s, o) => [buildAgModel(o), AG_LAYOUT]],
  ['mower', (s, o) => [buildMowerModel(o), MOWER_LAYOUT]],
  ['threeWheeler', (s, o) => [buildAtcModel({ ...o, chokeStyle: s.chokeStyle }), T185_LAYOUT]],
  ['tractor', (s, o) => [buildTractorModel(o), TRACTOR_LAYOUT]],
  ['utv', (s, o) => [buildUtvModel(o), UTV_LAYOUT]],
  ['landRover', (s, o) => [buildCabModel({ ...o, variant: s.crag ? 'crag' : 'tor' }), s.crag ? CRAG_LAYOUT : TOR_LAYOUT]],
  ['car', (s, o) => [buildCarModel({ ...o, ...carModelOptions(s) }), carLayout(s.car)]], // as the game builds it; an ad's car is shot as nobody's (adSpec)
];

/** A quad: no kind flag, and a body style the quad model knows. */
function buildQuad(s, o) {
  const model = buildQuadModel({ ...o, style: s.style, solo: s.solo, plateNumber: s.plateNumber, chokeStyle: s.chokeStyle, tapStyle: s.tapStyle, driveSwitch: s.driveSwitch ? { lock: !!s.diffLock } : null, wheels: s.wheels ?? null });
  return [model, s.wheels ? quadLayout(s.wheels) : QUAD_LAYOUT];
}

/** The spec an ad's photo is shot from: nobody's, as the bought one will be (`usedSpec`), so a Griffin has none of Jess's things (#1574). */
export const adSpec = (spec) => spec && { ...spec, owner: undefined };

/** How a spec's model is built, or null for one with no model to shoot. */
export function pictureBuilder(spec) {
  const kind = KINDS.find(([flag]) => spec?.[flag]);
  if (kind) return kind[1];
  return spec && BODY_STYLES.includes(spec.style) ? buildQuad : null;
}

/** The vehicle's model in `colour` (a hex number, the spec's own if none) and its layout: throws for a spec with no model, so a new one can't reach the ads without its picture. */
export function pictureModel(spec, colour = spec?.bodyColor) {
  const build = pictureBuilder(spec);
  if (!build) throw new Error(`The small ads have no picture model for "${spec?.id}": give it a builder in vehiclePictures.js`);
  const [model, layout] = build(spec, { bodyColor: colour, dashStyle: spec.dashStyle });
  for (const o of model.userData.beams ?? []) o.removeFromParent(); // the headlamps' beams and glows, unlit in a photo, and cones metres long that would set the frame
  standOnWheels(model, layout);
  return { model, layout };
}

/**
 * Stands the model on its wheels as it would stand parked: the game places the wheels each frame from the physics, so a fresh model has them
 * all at its middle. Each goes where the layout puts it with its tyre on the ground at y = 0 (as `measureModel` stands them, realSizes.js),
 * and a quad's suspension arms and shocks follow them.
 */
function standOnWheels(model, layout) {
  model.updateMatrixWorld(true);
  const wheelY = layout.wheels.map((w) => {
    const wheel = model.getObjectByName(w.name);
    if (!wheel) return 0;
    const spin = wheel.getObjectByName('spin') ?? wheel;
    const r = w.radius ?? new THREE.Box3().setFromObject(spin).getSize(new THREE.Vector3()).y / 2;
    wheel.position.set(w.x, r, w.z);
    return r;
  });
  model.updateMatrixWorld(true);
  if (model.userData.suspension) poseSuspension(model, wheelY);
  model.updateMatrixWorld(true);
}

/**
 * The scene for one vehicle's picture, and its camera, a piece at a time: a generator that yields after the build and after each piece of the
 * wear bake, so the work can be spread over spare moments, and returns { scene, camera, box }: the model in `colour` with `wear` (0 new to
 * 1 derelict) on it, its shadow and the studio's lights. `bake` false leaves out the wear layer's bake of the model's edges and nooks (for a
 * test, where it would be slow and shows nothing).
 */
export function* vehicleStageSteps(spec, { colour = spec?.bodyColor, wear = 0, bake = true } = {}, aspect = VEHICLE_PICTURE_SIZE.w / VEHICLE_PICTURE_SIZE.h) {
  const { model, layout } = pictureModel(spec, colour);
  yield;
  const scene = new THREE.Scene();
  scene.add(model);
  // The wear: the coat the yard's vehicles wear, at the ad's wear and with no mud on it, its bake run through so the scuffs find the edges.
  const wheels = layout.wheels.map((w) => model.getObjectByName(w.name)).filter(Boolean).map((object) => ({ object }));
  const coat = new MudCoat({ model, wheels });
  coat.look.wear = Math.max(0, Math.min(1, wear));
  yield;
  if (bake) while (coat.bakeStep()) yield;
  coat.update({ body: 0, wheels: 0, wet: 0 });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  addStudio(scene, box, box.min.y);
  return { scene, camera: fitCamera(box, VIEW, aspect), box };
}

/** The same, all at once. */
export function vehicleStage(spec, look, aspect) {
  const steps = vehicleStageSteps(spec, look, aspect);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
