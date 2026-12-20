// A leaking radiator leaves a damp patch under a parked water-cooled quad (engine/coolant.js; moved from game.ts in #1890), where it first showed:
// it follows a parked quad while it is small and stays put once it has grown, and a boil-over's spill lands at once, full size. The girls' voices
// read the patches (game.coolantLeak.patches). Tested on a stand-in game in tests/faultFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';

/** A coolant puddle's shape and look, [geometry, material]: one of each, shared by every puddle, made behind the start card (start/propsAhead.ts). */
export const coolantLook = (): [THREE.BufferGeometry, THREE.Material] => [
  new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x4f7a4a, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }),
];

interface CoolantUnit {
  id: string;
  engine: { params: { waterCooled?: boolean }, coolantPuddle: number, isRunning: boolean, events: { type: string }[] };
  quad: { position: { x: number, z: number } };
}
interface CoolantGame {
  units: CoolantUnit[];
  scene: { add(o: object): void };
  world: { heightAt(x: number, z: number): number };
  coolantLook?: [THREE.BufferGeometry, THREE.Material];
}
const isCoolantGame = (g: object): g is CoolantGame => ['units', 'scene', 'world'].every((n) => n in g);

export class CoolantPatches {
  game: CoolantGame;
  /** quad id -> the damp patch under a leaking radiator */
  patches = new Map<string, THREE.Mesh>();
  /** a patch just made, still to be put where its vehicle is */
  fresh = new Set<THREE.Mesh>();

  constructor(game: CoolantGame) {
    this.game = game;
  }

  update(): void {
    const { units, scene, world } = this.game;
    for (const unit of units) {
      if (!unit.engine.params.waterCooled) continue;
      const q = unit.quad;
      const size = unit.engine.coolantPuddle;
      let patch = this.patches.get(unit.id);
      if (!patch && size > 0) {
        const look = this.game.coolantLook ?? (this.game.coolantLook = coolantLook()); // made ahead behind the start card, or now
        patch = new THREE.Mesh(...look);
        patch.renderOrder = 1;
        this.fresh.add(patch);
        scene.add(patch);
        this.patches.set(unit.id, patch);
      }
      if (!patch) continue;
      // It drips where it stands, so the patch follows a parked quad while it's small and stays put once it's grown. A new patch, and the
      // spill from a boil-over (running, and at once full size, #1292), land where the vehicle is now.
      const boiled = unit.engine.events.some((ev) => ev.type === 'boilOver');
      if (this.fresh.has(patch) || boiled || (size < 0.1 && !unit.engine.isRunning)) {
        patch.position.set(q.position.x, world.heightAt(q.position.x, q.position.z) + 0.03, q.position.z);
        this.fresh.delete(patch);
      }
      patch.visible = size > 0.01;
      patch.scale.setScalar(0.12 + 0.7 * size);
    }
  }
}

// On the feature list (src/features.ts): the radiators' puddles. Kept as game.coolantLeak, whose patches the girls' voices read.
export const coolantLeakFeature = defineFeature({
  name: 'updateCoolantLeak',
  stage: 'farm features: faults',
  tier: 'every',
  why: 'event',
  needs: ['coolantLook', 'scene', 'units', 'world'],
  field: 'coolantLeak',
  setup: (game) => {
    if (!isCoolantGame(game)) throw new Error('updateCoolantLeak needs the units, the scene and the world');
    return new CoolantPatches(game);
  },
  update: (host) => host.update(),
});
