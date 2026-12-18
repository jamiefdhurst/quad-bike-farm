import * as THREE from 'three';
import { buildBottleModel } from './bottleModels.ts';
import { holdInView } from './heldView.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';

// What the four bottles (oil, coolant, anti-gel, plug-saver) share as things you carry (#246): E picks one up, G puts it down, it stands in the
// tipping trailer and a bed (cargoHold.js) and tips out with them, and it has a marked place on the bottle shelf in the barn (world/bottleShelf.js).
// Each bottle's own use (pouring, dosing, treating) is in its own file.

/** What each bottle is called where you read it (docs/glossary.md), by its model's name. */
export const BOTTLE_NAMES: Record<string, string> = { oilBottle: 'oil bottle', coolantBottle: 'coolant bottle', antiGelBottle: 'diesel anti-gel', plugAdditive: 'plug-saver' };

/** What a bottle is made with; each bottle's own class fills in its name and its params. */
export interface BottleOptions<P> {
  name: string;
  scene: THREE.Object3D;
  world: ItemWorld;
  position: GroundSpot;
  yaw?: number;
  lift?: number;
  params: P;
}

/** A bottle's options as its own class takes them: no name, and its params its own defaults unless given. */
export type OwnBottleOptions<P> = Omit<BottleOptions<P>, 'name' | 'params'> & { params?: P };

export class CarriedBottle<P = object> {
  declare params: P;
  declare model: THREE.Group;
  declare carried?: boolean; // set while a girl carries it off (game.ts carryThing)
  declare lostHidden?: boolean; // hidden in long grass where it was lost (items/lostThingsFeature.ts)
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare held: boolean;
  declare proxy: THREE.Mesh;

  /** `name` is its model's name (a key of BOTTLE_LOOKS); `lift` stands it that far above the ground (its board on the shelf). */
  constructor({ name, scene, world, position, yaw = 0, lift = 0, params }: BottleOptions<P>) {
    this.params = params;
    this.model = buildBottleModel(name);
    this.scene = scene;
    this.world = world;
    this.held = false;
    this.putDown(position, yaw);
    this.model.position.y += lift;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.15;
    this.model.add(this.proxy);
  }

  putDown(position: GroundSpot, yaw: number): void {
    this.held = false;
    this.scene.add(this.model);
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  /** Carried low in front of the camera, to the right, where the cans go. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    camera.add(this.model);
    holdInView(this.model, this.model.name); // its grip just out of shot (heldView.ts)
  }

  /** Where it is in the world, held or not. */
  worldPosition(): THREE.Vector3 {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}
