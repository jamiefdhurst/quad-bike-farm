import * as THREE from 'three';
import { buildBottleModel } from './bottleModels.js';
import { holdInView } from './heldView.js';

// What the four bottles (oil, coolant, anti-gel, plug-saver) share as things you carry (#246): E picks one up, G puts it down, it stands in the
// tipping trailer and a bed (cargoHold.js) and tips out with them, and it has a marked place on the bottle shelf in the barn (world/bottleShelf.js).
// Each bottle's own use (pouring, dosing, treating) is in its own file.

/** What each bottle is called where you read it (docs/glossary.md), by its model's name. */
export const BOTTLE_NAMES = { oilBottle: 'oil bottle', coolantBottle: 'coolant bottle', antiGelBottle: 'diesel anti-gel', plugAdditive: 'plug-saver' };

export class CarriedBottle {
  /** `name` is its model's name (a key of BOTTLE_LOOKS); `lift` stands it that far above the ground (its board on the shelf). */
  constructor({ name, scene, world, position, yaw = 0, lift = 0, params }) {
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

  putDown(position, yaw) {
    this.held = false;
    this.scene.add(this.model);
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  /** Carried low in front of the camera, to the right, where the cans go. */
  pickUp(camera) {
    this.held = true;
    camera.add(this.model);
    holdInView(this.model, this.model.name); // its grip just out of shot (heldView.js)
  }

  /** Where it is in the world, held or not. */
  worldPosition() {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}
