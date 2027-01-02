// The farm's own vehicle models as bodies to set down as scenery: the lane's traffic and the visitors (visitors/trafficView.ts), and the vehicles
// parked in the village's car park (world/villageBuildings.ts) and the neighbour's yard (world/neighbourFarmProps.ts). Moved here from the
// traffic's view (#1933), so the world builds its parked vehicles from the vehicles' layer rather than from the visitors'.

import * as THREE from 'three';
import { TOR_LAYOUT, CRAG_LAYOUT, CAB_GROUND_OFFSET, CAB_SEATS } from './cabModel.ts';
import { buildCabModel } from './cabBuild.ts';
import { buildTractorModel, poseBaleSpike, TRACTOR_LAYOUT, TRACTOR_GROUND_OFFSET, TRACTOR_SEAT } from './tractorModel.ts';
import { buildLoaderTractorModel, LOADER_TRACTOR_LAYOUT, LOADER_TRACTOR_GROUND_OFFSET, LOADER_TRACTOR_SEAT } from './loaderTractorModel.ts';
import { buildUtvModel, UTV_LAYOUT, UTV_GROUND_OFFSET, UTV_SEATS } from './utvModel.ts';
import { buildMiniMotoModel, MOTO_LAYOUT, MOTO_GROUND_OFFSET } from './miniMotoModel.ts';
import { TZ_WHEELS } from './tz65Body.ts';
import { buildCarModel, carLayout, CAR_GROUND_OFFSET, CARS } from './carModel.ts';
import { buildLorryModel, LORRY_LAYOUT, LORRY_GROUND_OFFSET, LORRY_SEAT, LORRY_FLOOR } from '../world/lorryModel.ts';
import { CAR_FLOOR_TOP, FOOT_REACH } from './footMarks.ts';
import { CRAG_FEET, CRAG_FLOOR_TOP } from './cragBody.ts';
import { TOR_FEET, TOR_FLOOR_TOP } from './torBody.ts';
import { buildPickupModel, PICKUP_LAYOUT } from './pickupModel.ts';
import { CRAG_SPEC, TOR_SPEC, HARTLEY_SPEC, YAK_SPEC, FINCH_SPEC, GRIFFIN_SPEC } from './quadSpecs.ts';
import { DEFAULT_VEHICLE_PARAMS } from './vehicleParams.ts';
import { addPostLivery } from './postLivery.ts';
import { buildFarmQuad, buildFarmTrailer, FARM_QUAD_LAYOUT, FARM_QUAD_GROUND_OFFSET, TIP_TRAILER_LAYOUT } from './neighbourVehicles.ts';
import { numberPlate } from '../world/kits/numberPlates.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { PLATE_SIZES } from '../world/numberPlateFace.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QuadLook, TrailerLook } from '../world/neighbourFarm.ts';

/** A paint, as the models take it. */
export type Paint = THREE.ColorRepresentation | undefined;

/** What the farm's seed dealt a parked quad or trailer (neighbourVehicles.ts). */
type Look = QuadLook | TrailerLook;

const isQuadLook = (look: Look | null | undefined): look is QuadLook => !!look && 'blanket' in look;
const isTrailerLook = (look: Look | null | undefined): look is TrailerLook => !!look && 'tarp' in look;

/** A wheel of a model's layout: its node's name, where it is and how big. */
interface WheelSpot { name: string; x: number; z: number; radius: number; front?: boolean }

/** How to build one of the models, and where its wheels, its ground and its driver's seat are. */
export interface ModelSpec {
  build: (c: Paint, reg?: string | null, look?: Look | null) => THREE.Object3D;
  layout: { wheels: readonly WheelSpot[], spawnSag?: number };
  offset: number;
  seat: { x: number, y: number, z: number };
  /** Where a driver's feet go on the floor, for one built without its pedals, which have the marks (footMarks.ts). */
  feet?: { y: number, z: number };
}

/** Where a car's driver sits and where her feet go on its floor: its own seat's, risen with the body (#612). */
const carSeat = (kind: string): ModelSpec['seat'] => ({ ...CARS[kind].seats.driver, y: CARS[kind].seats.driver.y + CARS[kind].lift });
const carFeet = (kind: string): ModelSpec['feet'] => ({ y: CAR_FLOOR_TOP + CARS[kind].lift, z: CARS[kind].seats.driver.z + FOOT_REACH });

// Where the back plate of a tractor or a UTV that goes on the road is fixed (#1741): a farm machine has one at its back and none in front. The farm's own have none.
/** Where a plate goes on a body: its middle, its shape, and how far back to the panel it is bolted to, where it stands off on a bracket (its arms' heights and lengths). */
interface PlateAt { x: number; y: number; z: number; shape: 'square' | 'long'; arms?: readonly (readonly [number, number])[] }
// The tractor's stands behind the tail of its left mudguard, clear of the tread below and under its lamp; the buggy's is on the tailgate under its name.
const TRACTOR_PLATE: PlateAt = { x: 0.62, y: 1.205, z: -1.505, shape: 'square', arms: [[0.05, 0.22], [-0.06, 0.1]] };
const UTV_PLATE: PlateAt = { x: 0, y: 0.845, z: -1.685, shape: 'long' };

/** `model` with the registration `reg` on a plate at its back, on the body so it rocks with it. None without a registration. */
function withRearPlate(model: THREE.Group, reg: string | null | undefined, at: PlateAt): THREE.Group {
  if (!reg) return model;
  const plate = numberPlate(reg, { end: 'rear', shape: at.shape, plain: true });
  plate.position.set(at.x, at.y, at.z);
  plate.rotation.y = Math.PI;
  if (at.arms) {
    const { wide, high } = PLATE_SIZES[at.shape];
    const parts = [new THREE.BoxGeometry(wide / 1000, high / 1000, 0.004).translate(0, 0, -0.003)];
    for (const [y, long] of at.arms) for (const x of [-0.08, 0.08]) parts.push(new THREE.BoxGeometry(0.025, 0.004, long).translate(x, y, -long / 2));
    plate.add(new THREE.Mesh(mergeGeometries(parts), paletteMaterial('paintedSteel', { colour: 0x1b1c1d })));
  }
  (model.getObjectByName('bodyRoot') ?? model).add(plate);
  return model;
}

/** A wheel of a built body: its node, the node that spins, and its size. */
export interface BodyWheel { object: THREE.Object3D | null; spin: THREE.Object3D | null | undefined; radius: number; front: boolean }

export const MODELS: Record<string, ModelSpec> = {
  crag: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg }), layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver },
  passingCrag: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg, passing: true }), layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver, feet: { y: CRAG_FLOOR_TOP, z: CRAG_FEET.seatLeft.z } }, // the traffic's vans, without the rivets and bolts you only see beside one (#2329)
  visitingCrag: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg, passing: 'visits' }), layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver }, // and one whose driver gets out, the tuner's (#1507)
  tor: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'tor', variant: 'tor', reg, passing: true }), layout: TOR_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver, feet: { y: TOR_FLOOR_TOP, z: TOR_FEET.seatLeft.z } }, // (none of these is the farm's, so without the rivets, the links and the engine)
  visitingTor: { build: (c, reg) => buildCabModel({ bodyColor: c, dashStyle: 'tor', variant: 'tor', reg, passing: 'visits' }), layout: TOR_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver }, // and one whose driver gets out, the neighbour's (#2345)
  // The post's Crag (#122): the farm's own, whole (#1554), as she gets out of it and opens its back beside you, with the post's made-up logo on both front doors
  // (postLivery.ts, #1505). Its load, its dials and how it is drawn in few calls are visitors/postVan.ts's.
  postCrag: { build: (c, reg) => { const m = buildCabModel({ bodyColor: c, dashStyle: 'crag', variant: 'crag', reg }); addPostLivery(m); return m; }, layout: CRAG_LAYOUT, offset: CAB_GROUND_OFFSET, seat: CAB_SEATS.driver },
  tractor: { build: (c, reg) => withRearPlate(buildTractorModel({ bodyColor: c, dashStyle: 'tractor' }), reg, TRACTOR_PLATE), layout: TRACTOR_LAYOUT, offset: TRACTOR_GROUND_OFFSET, seat: TRACTOR_SEAT },
  // The neighbour's newer tractor with a front loader (#926): parked scenery, nobody sits in it.
  loaderTractor: { build: (c) => buildLoaderTractorModel({ bodyColor: c }), layout: LOADER_TRACTOR_LAYOUT, offset: LOADER_TRACTOR_GROUND_OFFSET, seat: LOADER_TRACTOR_SEAT },
  // The neighbours' kids' mini moto (kids.js): the TZ 65 stood upright on its two wheels, the rider sat on its anchor.
  moto: { build: (c) => buildMiniMotoModel({ bodyColor: c }), layout: { wheels: MOTO_LAYOUT.wheels.map((w) => ({ ...w, radius: TZ_WHEELS.radius })) }, offset: MOTO_GROUND_OFFSET, seat: { x: 0, y: 0.748, z: -0.2 } },
  utv: { build: (c, reg) => withRearPlate(buildUtvModel({ bodyColor: c, dashStyle: 'utv' }), reg, UTV_PLATE), layout: UTV_LAYOUT, offset: UTV_GROUND_OFFSET, seat: UTV_SEATS.driver },
  // The A-road's traffic (#687): the girls' cars, and a box lorry (lorryModel.ts). Drawn only.
  finch: { build: (c, reg) => buildCarModel({ kind: 'finch', bodyColor: c, reg, own: false, passing: true }), layout: carLayout('finch'), offset: CAR_GROUND_OFFSET, seat: carSeat('finch'), feet: carFeet('finch') },
  griffin: { build: (c, reg) => buildCarModel({ kind: 'griffin', bodyColor: c, reg, own: false, passing: true }), layout: carLayout('griffin'), offset: CAR_GROUND_OFFSET, seat: carSeat('griffin'), feet: carFeet('griffin') },
  lorry: { build: (c, reg) => buildLorryModel({ bodyColor: c, reg }), layout: LORRY_LAYOUT, offset: LORRY_GROUND_OFFSET, seat: LORRY_SEAT, feet: { y: LORRY_FLOOR, z: LORRY_SEAT.z + FOOT_REACH } },
  // The vehicle mover's pickup (#1345, #1347): her tilt-bed trailer is drawn behind it by visitors/deliveryHost.ts. Its glass is dark, so she is barely seen in the seat, and it always has her reg.
  pickup: { build: (c, reg) => buildPickupModel({ bodyColor: c, reg: reg ?? undefined }), layout: PICKUP_LAYOUT, offset: 0, seat: { x: -0.4, y: 0.98, z: 0.1 } },
  // The neighbour's farm quad and tipping trailer (#925): parked scenery, worn by what the farm's seed dealt (`look`, neighbourVehicles.ts). Nobody sits in either.
  quad: { build: (c, reg, look) => buildFarmQuad(c, isQuadLook(look) ? look : undefined), layout: FARM_QUAD_LAYOUT, offset: FARM_QUAD_GROUND_OFFSET, seat: { x: 0, y: 0.9, z: -0.1 } },
  tipTrailer: { build: (c, reg, look) => buildFarmTrailer(isTrailerLook(look) ? look : undefined), layout: TIP_TRAILER_LAYOUT, offset: 0, seat: { x: 0, y: 0.58, z: 0 } },
};

/** How far each model's front wheels turn, in degrees: the farm's own by the vehicle it is (quadSpecs.ts), any other as far as a vehicle does unless it says (vehicleParams.ts). */
const MAX_STEER_DEG: Record<string, number | undefined> = {
  crag: CRAG_SPEC.vehicle.maxSteerDeg, passingCrag: CRAG_SPEC.vehicle.maxSteerDeg, visitingCrag: CRAG_SPEC.vehicle.maxSteerDeg, postCrag: CRAG_SPEC.vehicle.maxSteerDeg,
  tor: TOR_SPEC.vehicle.maxSteerDeg, visitingTor: TOR_SPEC.vehicle.maxSteerDeg, tractor: HARTLEY_SPEC.vehicle.maxSteerDeg, utv: YAK_SPEC.vehicle.maxSteerDeg,
  finch: FINCH_SPEC.vehicle.maxSteerDeg, griffin: GRIFFIN_SPEC.vehicle.maxSteerDeg,
};

/** How far a model's front wheels turn, in radians. */
export const maxSteerOf = (model: string): number => ((MAX_STEER_DEG[model] ?? DEFAULT_VEHICLE_PARAMS.maxSteerDeg) * Math.PI) / 180;

/** How far apart a model's axles are (m): its front wheels to its furthest back. */
export const wheelbaseOf = (spec: Pick<ModelSpec, 'layout'>): number => {
  const z = spec.layout.wheels.map((w) => w.z);
  return Math.max(...z) - Math.min(...z);
};

/**
 * One of the farm's own vehicle models (`model`: crag, tor, tractor, loaderTractor, utv, quad or tipTrailer) in a paint, with its tyres set on the ground and the body
 * sunk by its springs, as quad.js does. Also used for the vehicles parked in the neighbour's yard (neighbourFarmProps.ts).
 */
export function buildVehicleBody(
  model: string, colour: Paint, reg: string | null = null, look: Look | null = null,
): { object: THREE.Object3D, spec: ModelSpec, wheels: BodyWheel[], bodyRoot: THREE.Object3D | undefined } {
  const spec = MODELS[model];
  const object = spec.build(colour, reg, look);
  const wheels = spec.layout.wheels.map((w) => {
    const o = object.getObjectByName(w.name);
    if (!o) throw new TypeError(`a ${model} with no ${w.name}`); // setting its place threw
    o.position.set(w.x, w.radius + spec.offset + (spec.layout.spawnSag ?? 0), w.z); // the tyre on the ground, the body sunk by its springs
    return { object: o, spin: o.getObjectByName('spin'), radius: w.radius, front: !!w.front };
  });
  const bodyRoot = object.getObjectByName('bodyRoot');
  if (bodyRoot) bodyRoot.position.y = spec.offset; // the body hangs from the chassis origin, as in quad.js
  if (model === 'tractor') object.userData.suspension.follow(wheels.map((w) => w.object.position.y - spec.offset)); // its stub axles to its wheels
  return { object, spec, wheels, bodyRoot };
}

/**
 * A vehicle parked in the neighbour's yard (neighbourFarmProps.ts): its body as `buildVehicleBody` makes it, and a tractor with no bale spike on its back (it
 * isn't a hay farm's, and the spike is for the player's). Here beside the body, so the world reaches up to the vehicles for one thing, not two (#1933).
 */
export function buildParkedBody(model: string, colour: Paint, reg: string | null, look: Look | null): ReturnType<typeof buildVehicleBody> {
  const body = buildVehicleBody(model, colour, reg, look);
  if (model === 'tractor') poseBaleSpike(body.object, 0, false);
  return body;
}
