import * as THREE from 'three';
import { fitCamera, addStudio } from '../effects/studioShot.ts';
import { MudCoat } from '../effects/mudCoat.ts';
import { buildQuadModel, BODY_STYLES, poseSuspension } from './quadModel.ts';
import { QUAD_LAYOUT, quadLayout } from './quadPhysics.ts';
import { buildAtcModel, T185_LAYOUT } from './t185Model.ts';
import { buildMiniMotoModel, MOTO_LAYOUT } from './miniMotoModel.ts';
import { buildPloverModel, PLOVER_LAYOUT } from './ploverModel.ts';
import { buildAgModel, AG_LAYOUT } from './shepherdModel.ts';
import { buildMowerModel, MOWER_LAYOUT } from './mowerModel.ts';
import { buildTractorModel, TRACTOR_LAYOUT } from './tractorModel.ts';
import { buildUtvModel, UTV_LAYOUT } from './utvModel.ts';
import { TOR_LAYOUT, CRAG_LAYOUT } from './cabModel.ts';
import { buildCabModel } from './cabBuild.ts';
import { buildCarModel, carLayout, carModelOptions } from './carModel.ts';
import type { UnitSpec } from './quadUnit.ts';

/**
 * A photo of a vehicle for a small ad (#1392): its own model, built fresh in the colour the ad gives and wearing the wear the ad says (the
 * same wear layer the vehicles in the yard wear, effects/mudCoat.ts, with no mud: a seller washes it for the photo), shot as the shed
 * catalogue's pieces are (effects/studioShot.ts) from three-quarter front and a little above. Built fresh rather than copied from a vehicle
 * in the yard, so nothing the picture's renderer touches is shared with the game's.
 */

export const VEHICLE_PICTURE_SIZE = { w: 128, h: 96 }; // the kept picture in pixels, shown at half that on the card, so it is sharp on a high-density screen
const VIEW = [1.25, 0.75, 1.5] as const; // the direction to the camera: front is +z and the right side +x, so three-quarter front from a little above

/** A vehicle's spec as its picture reads it (quadSpecs.ts): what kind it is, its colour and its body, and nothing it is called. */
export type PictureSpec = Partial<UnitSpec>;
/** Where a picture stands a model's wheels: each one's name and place, and its radius if the layout gives it. */
interface PictureLayout { wheels: readonly { name: string; x: number; z: number; radius?: number }[]; restSag?: number }
/** The model's options a picture builds with. */
interface PictureOpts { bodyColor?: number; dashStyle?: string }
type Builder = (s: PictureSpec, o: PictureOpts) => [THREE.Group, PictureLayout];

/** Which of the girls' cars a spec is: a car's spec always names it, and its layout threw without one, as this does, naming it. */
function carKindOf(s: PictureSpec): string {
  if (typeof s.car !== 'string') throw new TypeError(`vehicle spec ${s.id}: a car with no kind of car`);
  return s.car;
}

// Each kind of vehicle's model and layout, as QuadUnit builds it (vehicle/quadUnit.ts), by the flag on its spec that says which it is.
// (The T185 and the cars take no choke style or dash style of their own: their models draw their own.)
const KINDS: readonly (readonly [keyof PictureSpec, Builder])[] = [
  ['miniMoto', (s, o) => [buildMiniMotoModel(o), MOTO_LAYOUT]],
  ['classicBike', (s, o) => [buildPloverModel({ ...o, reg: s.reg }), PLOVER_LAYOUT]],
  ['farmBike', (s, o) => [buildAgModel(o), AG_LAYOUT]],
  ['mower', (s, o) => [buildMowerModel(o), MOWER_LAYOUT]],
  ['threeWheeler', (s, o) => [buildAtcModel(o), T185_LAYOUT]],
  ['tractor', (s, o) => [buildTractorModel(o), TRACTOR_LAYOUT]],
  ['utv', (s, o) => [buildUtvModel(o), UTV_LAYOUT]],
  ['landRover', (s, o) => [buildCabModel({ ...o, variant: s.crag ? 'crag' : 'tor', reg: s.reg }), s.crag ? CRAG_LAYOUT : TOR_LAYOUT]],
  // as the game builds it; an ad's car is shot as nobody's (adSpec)
  ['car', (s, o) => [buildCarModel({ ...o, reg: s.reg, ...carModelOptions({ car: carKindOf(s), owner: s.owner }) }), carLayout(carKindOf(s))]],
];

/** A quad: no kind flag, and a body style the quad model knows. */
function buildQuad(s: PictureSpec, o: PictureOpts): [THREE.Group, PictureLayout] {
  const model = buildQuadModel({ ...o, style: s.style, solo: s.solo, plateNumber: s.plateNumber, chokeStyle: s.chokeStyle, tapStyle: s.tapStyle, driveSwitch: s.driveSwitch ? { lock: !!s.diffLock } : null, wheels: s.wheels ?? null });
  return [model, s.wheels ? quadLayout(s.wheels) : QUAD_LAYOUT];
}

/**
 * The spec an ad's photo is shot from: nobody's, as the bought one will be (`usedSpec`), so a Griffin has none of Jess's things (#1574), with the
 * registration the ad was dealt (#2301).
 */
export const adSpec = <S extends PictureSpec>(spec: S | null | undefined, reg?: string): (S & { owner: undefined, reg: string | undefined }) | null | undefined => spec && { ...spec, owner: undefined, reg };

/** How a spec's model is built, or null for one with no model to shoot. */
export function pictureBuilder(spec: PictureSpec | null | undefined): Builder | null {
  const kind = KINDS.find(([flag]) => spec?.[flag]);
  if (kind) return kind[1];
  return spec && spec.style !== undefined && BODY_STYLES.includes(spec.style) ? buildQuad : null;
}

/** The vehicle's model in `colour` (a hex number, the spec's own if none) and its layout: throws for a spec with no model, so a new one can't reach the ads without its picture. */
export function pictureModel(spec: PictureSpec | null | undefined, colour: number | undefined = spec?.bodyColor): { model: THREE.Group; layout: PictureLayout } {
  const build = pictureBuilder(spec);
  if (!build || !spec) throw new Error(`The small ads have no picture model for "${spec?.id}": give it a builder in vehiclePictures.ts`);
  const [model, layout] = build(spec, { bodyColor: colour, dashStyle: spec.dashStyle });
  const beams: THREE.Object3D[] = model.userData.beams ?? [];
  for (const o of beams) o.removeFromParent(); // the headlamps' beams and glows, unlit in a photo, and cones metres long that would set the frame
  standOnWheels(model, layout);
  return { model, layout };
}

/**
 * Stands the model on its wheels as it would stand parked: the game places the wheels each frame from the physics, so a fresh model has them
 * all at its middle. Each goes where the layout puts it with its tyre on the ground at y = 0 (as `measureModel` stands them, realSizes.js),
 * and a quad's suspension arms and shocks follow them.
 */
function standOnWheels(model: THREE.Object3D, layout: PictureLayout): void {
  model.updateMatrixWorld(true);
  const sag = model.userData.suspension?.follow || model.userData.drawnStood ? layout.restSag ?? 0 : 0; // one drawn as it stands on its springs, not as it hangs from them (the T185, #2341, and the mower, #2342)
  const wheelY = layout.wheels.map((w) => {
    const wheel = model.getObjectByName(w.name);
    if (!wheel) return 0;
    const spin = wheel.getObjectByName('spin') ?? wheel;
    const r = w.radius ?? new THREE.Box3().setFromObject(spin).getSize(new THREE.Vector3()).y / 2;
    wheel.position.set(w.x, r + sag, w.z);
    return r + sag;
  });
  model.updateMatrixWorld(true);
  if (model.userData.suspension) poseSuspension(model, wheelY);
  model.userData.stand?.(1, wheelY); // parked on its centre stand, if it has one (the Plover, #2340)
  model.position.y -= sag;
  model.updateMatrixWorld(true);
}

/** How the picture is shot: the colour, the wear (0 new to 1 derelict) and whether the wear is baked into the edges. */
export interface PictureLook { colour?: number; wear?: number; bake?: boolean }
/** A picture's scene, ready to render: the model in its studio, the camera on it and the box it fills. */
export interface PictureStage { scene: THREE.Scene; camera: THREE.OrthographicCamera; box: THREE.Box3 }

/**
 * The scene for one vehicle's picture, and its camera, a piece at a time: a generator that yields after the build and after each piece of the
 * wear bake, so the work can be spread over spare moments, and returns { scene, camera, box }: the model in `colour` with `wear` (0 new to
 * 1 derelict) on it, its shadow and the studio's lights. `bake` false leaves out the wear layer's bake of the model's edges and nooks (for a
 * test, where it would be slow and shows nothing).
 */
export function* vehicleStageSteps(
  spec: PictureSpec | null | undefined, { colour = spec?.bodyColor, wear = 0, bake = true }: PictureLook = {}, aspect: number = VEHICLE_PICTURE_SIZE.w / VEHICLE_PICTURE_SIZE.h,
): Generator<undefined, PictureStage, unknown> {
  const { model, layout } = pictureModel(spec, colour);
  yield;
  const scene = new THREE.Scene();
  scene.add(model);
  // The wear: the coat the yard's vehicles wear, at the ad's wear and with no mud on it, its bake run through so the scuffs find the edges.
  const wheels = layout.wheels.map((w) => model.getObjectByName(w.name)).filter((o): o is THREE.Object3D => !!o).map((object) => ({ object }));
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
export function vehicleStage(spec: PictureSpec | null | undefined, look?: PictureLook, aspect?: number): PictureStage {
  const steps = vehicleStageSteps(spec, look, aspect);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
