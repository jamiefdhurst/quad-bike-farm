import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import { Parts } from '../world/parts.ts';
import { crocClamp, mouldedPlasticMaterial, workshopMaterial } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { cableGeometry } from '../vehicle/detail/cables.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { buildLampLens } from '../vehicle/detail/switchgear.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';

// A jump-start booster pack: a sealed lead-acid pack with its own clamps, charged on the bench charger and carried to a flat vehicle.
// Hold E on a switched-off vehicle to push charge from the pack into its battery, up to starting. The pack gives more than it
// is worth (`drainPerCharge`), so a full one starts about one and a half flat batteries before it is flat itself, and it loses a
// little each night on the shelf. It is kept in the game's `batteries` map under `BOOSTER_ID`, so carrying, putting down and the
// charger treat it like any battery (`engine.battery` is its charge).

export const BOOSTER_ID = 'boosterPack';

export const DEFAULT_BOOSTER_PARAMS = {
  rate: 0.12, // battery (0..1) gained per second while you hold E: flat to starting in about five seconds
  boostTo: 0.6, // it stops there: enough to start on, not a full charge
  drainPerCharge: 1.4, // pack charge used for each 1 of battery given
  nightDrain: 0.06, // pack charge lost overnight sitting unused
  minPack: 0.02, // below this it has nothing left to give
};

/** The pack's tunings. */
export type BoosterParams = typeof DEFAULT_BOOSTER_PARAMS;

export const BOOSTER_PARAM_RANGES = {
  rate: [0.02, 0.5, 0.01],
  boostTo: [0.3, 1, 0.05],
  drainPerCharge: [0.5, 4, 0.1],
  nightDrain: [0, 0.5, 0.01],
  minPack: [0, 0.2, 0.01],
};

/** A vehicle's engine, as the pack boosts it. */
export interface BoostedEngine {
  batteryOut?: boolean;
  isRunning: boolean;
  state?: string;
  battery: number;
}

/**
 * One step of boosting `engine` from a pack whose charge is `pack.battery`. Returns 'boosting' while charge moves, or why not:
 * 'out' (no battery in the vehicle to charge), 'running' (it is already going), 'enough' (it is up to starting), 'flat' (the pack is empty).
 */
export function boostStep(pack: { battery: number }, engine: BoostedEngine, dt: number, P: BoosterParams = DEFAULT_BOOSTER_PARAMS): 'out' | 'running' | 'enough' | 'flat' | 'boosting' {
  if (engine.batteryOut) return 'out';
  if (engine.isRunning || engine.state === 'cranking') return 'running';
  if (engine.battery >= P.boostTo) return 'enough';
  if (pack.battery <= P.minPack) return 'flat';
  const gain = Math.min(P.rate * dt, P.boostTo - engine.battery, (pack.battery - P.minPack) / P.drainPerCharge);
  engine.battery += gain;
  pack.battery = Math.max(0, pack.battery - gain * P.drainPerCharge);
  return 'boosting';
}

/** The pack's charge after a night unused. */
export function packOvernight(charge: number, P: Pick<BoosterParams, 'nightDrain'> = DEFAULT_BOOSTER_PARAMS): number {
  return Math.max(0, charge - P.nightDrain);
}

export const PACK_SIZE = { w: 0.24, d: 0.11, h: 0.17 };

/** A rounded oblong w by h with corners of radius r, centred on its origin: the pack's case seen from the front. */
function roundedOblong(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

/**
 * The pack's body (#1411): a black moulded case with rounded edges between yellow moulded end caps, on a rubber foot, a carrying handle across
 * the top, its printed label on the front, four charge lamps under it and the 12 V socket, and its red and black clamps clipped onto holsters
 * on its side, their short cables looping back into it. The mouldings are the Workshop kit's, the label the decal kit's, the lamps the
 * switchgear's and the clamps the Workshop kit's.
 */
export function buildBoosterModel(): THREE.Group {
  const { w, d, h } = PACK_SIZE;
  const g = new THREE.Group();
  g.name = 'boosterPack';
  const black = mouldedPlasticMaterial('#1d1f22');
  const yellow = workshopMaterial('plastic', { colour: '#e2a312', chips: 0.3, oil: 0.2, dust: 0.3 });
  const rubber = paletteMaterial('rubber');
  const p = new Parts();
  // Every part's faces stand at least 4 mm off its neighbours' planes (the foot widest, then the end caps, then the body), so none fights for the same depth.
  const bodyH = h * 0.74;
  const bevel = 0.004;
  const body = new THREE.ExtrudeGeometry(roundedOblong(w - 2 * bevel, bodyH - 2 * bevel, 0.012), { depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  // The moulding's texture laid once across the front and back, its foot at the bottom (an extrusion's caps take the shape's metres).
  const uv = body.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / bodyH + 0.5);
  p.add(black, body, 0, h * 0.04 + h * 0.37, -d / 2 + bevel);
  p.box(rubber, w * 1.1, h * 0.1, d * 1.2, 0, h * 0.05, 0, 0, 0.25); // the rubber foot, wider than the caps all round
  // The end caps, proud of the body, moulded with rounded edges.
  const capW = w * 0.12 - 2 * bevel;
  for (const sx of [-1, 1]) {
    const cap = new THREE.ExtrudeGeometry(roundedOblong(d * 1.1 - 2 * bevel, h * 0.73 - 2 * bevel, 0.012), { depth: capW, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
    cap.rotateY(Math.PI / 2);
    p.add(yellow, cap, sx * w * 0.47 - capW / 2, h * 0.07 + h * 0.365, 0);
  }
  p.box(yellow, w * 0.8, h * 0.06, d * 0.9, 0, h * 0.8, 0, 0, 0.25); // the lid trim, standing above the body's top
  // The handle across the top, from two posts that stop short of the bar's ends.
  for (const sx of [-1, 1]) p.box(yellow, 0.016, h * 0.2, 0.016, sx * w * 0.3, h * 0.9, 0, 0, 0.25);
  p.box(rubber, w * 0.7, 0.016, 0.026, 0, h * 1.0, 0, 0, 0.25);
  // The 12 V socket beside the lamps, with its rubber cap hinged open above it.
  p.add(rubber, new THREE.CylinderGeometry(0.014, 0.014, 0.012, 14).rotateX(Math.PI / 2), w * 0.3, h * 0.17, d / 2 + 0.006);
  p.add(black, new THREE.CylinderGeometry(0.008, 0.008, 0.004, 12).rotateX(Math.PI / 2), w * 0.3, h * 0.17, d / 2 + 0.0125);
  // The clamps' holsters: a moulded tab on the -x cap for each, and the clamps clipped onto them, hanging handles down.
  const capFace = -(w * 0.47 + w * 0.06);
  const clampMats: Array<[THREE.Material, string, number]> = [[paletteMaterial('plastic', { colour: '#b51f1a' }), '#a81c16', -0.028], [paletteMaterial('plastic', { colour: '#1c1c1c' }), '', 0.028]];
  for (const [handle, cable, z] of clampMats) {
    p.box(yellow, 0.012, 0.03, 0.016, capFace - 0.006, h * 0.72, z, 0, 0.25);
    const clamp = new Parts();
    crocClamp(clamp, handle, { x: 0, y: 0, z: 0 }, 0.09, 0.08);
    // Lying flat it runs along z with its thickness up; hung here its jaws point up, its thickness out from the cap and it opens along z.
    const hang = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)).setPosition(capFace - 0.012, h * 0.56, z);
    p.merge(clamp, hang);
    const lead = new THREE.Mesh(cableGeometry([[capFace - 0.02, h * 0.56 - 0.045, z], [capFace - 0.026, h * 0.2, z * 1.3], [capFace - 0.012, h * 0.16, z * 1.1], [capFace + 0.004, h * 0.2, z]], 0.0038, { sag: 0.004, steps: 4, radial: 6 }), paletteMaterial('rubber', cable ? { colour: cable } : {}));
    lead.castShadow = true;
    g.add(lead);
  }
  g.add(p.build());
  // The label, printed, on the front above the lamps.
  const label = decalMesh('warning', { text: 'JUMP START 12V|500 peak amps|Red to +, black to -|Recharge after every use' }, { width: w * 0.62, name: 'packLabel' });
  label.position.set(0, h * 0.48, d / 2 + 0.0015);
  g.add(label);
  // Four charge lamps in a row under the label: three amber and a red for low.
  for (let i = 0; i < 4; i++) {
    const lamp = buildLampLens({ r: 0.0055, colour: i < 3 ? 'Amber' : 'Red', bezel: 'black' });
    lamp.position.set(-w * 0.28 + i * 0.024, h * 0.17, d / 2 + 0.001);
    g.add(lamp);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** The booster pack as a thing you carry. Same shape as a vehicle's `BatteryItem` where the charger and the hands need it. */
export class BoosterPack {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare unitId: string;
  declare name: string;
  declare engine: { battery: number, batteryOut: boolean };
  declare size: 'small';
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;
  declare where: 'held' | 'loose' | 'charger';

  constructor({ scene, world, charge = 1 }: { scene: THREE.Object3D, world: ItemWorld, charge?: number }) {
    this.scene = scene;
    this.world = world;
    this.unitId = BOOSTER_ID;
    this.name = 'booster pack';
    this.engine = { battery: charge, batteryOut: false }; // its charge, in the one field the charger already raises
    this.size = 'small';
    this.model = buildBoosterModel();
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(PACK_SIZE.w + 0.14, PACK_SIZE.h + 0.12, PACK_SIZE.d + 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = PACK_SIZE.h / 2;
    this.model.add(this.proxy);
    this.where = 'loose'; // 'held', 'loose' (the ground, the bench, a bed) or 'charger'
  }

  get held(): boolean {
    return this.where === 'held';
  }

  get out(): boolean {
    return true; // it is never in a vehicle
  }

  sync(): void {}

  putDown(position: GroundSpot, yaw = 0, y: number | null = null): void {
    this.where = 'loose';
    this.scene.add(this.model);
    this.model.visible = true;
    this.model.position.set(position.x, y ?? this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  setOnCharger(at: { x: number, y: number, z: number }, yaw: number): void {
    this.putDown(at, yaw, at.y);
    this.where = 'charger';
  }

  pickUp(camera: THREE.Object3D): void {
    this.where = 'held';
    this.model.visible = true;
    camera.add(this.model);
    holdInView(this.model, 'boosterPack'); // its grip just out of shot (heldView.ts)
  }

  worldPosition(): THREE.Vector3 {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}
