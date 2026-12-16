import type * as THREE from 'three';
import { MudCoat } from './mudCoat.ts';
import type { CoatedVehicle } from './mudCoat.ts';
import { createMudState, updateMudBuildUp } from './mudBuildUp.ts';
import { DEFAULT_MUD_PARAMS } from './quadMud.ts';
import type { MudParams } from './quadMud.ts';

// Mud and wear on a trailer (TODO 101): the same coat the quads wear (effects/mudCoat.ts: dirt creeping up from the wheels, the wear layer's
// scuffs, rust and fading in the folds), on a trailer's model. It picks up mud as its own two wheels roll through it, at the quads' rates, so a
// trailer that has stood in the yard all week is only as dirty as it was left. Not hosed down yet.

/** The world's mud and water at a point, where it has them. */
export interface TrailerGround {
  mudAt?: (x: number, z: number) => number;
  openWaterAt?: (x: number, z: number) => number;
  puddleAt?: (x: number, z: number) => number;
}

/** What the coat needs of a vehicle: a model and the wheel groups, as a Quad has them. */
function standIn(model: THREE.Object3D, wheels: THREE.Object3D[]): CoatedVehicle {
  return { model, wheels: wheels.map((object) => ({ object })) };
}

export class TrailerCoat {
  declare coat: MudCoat;
  declare state: ReturnType<typeof createMudState>;
  declare params: MudParams;
  declare wheels: THREE.Object3D[];
  declare _p: null;

  /** `model` the trailer's model; `wheels` its wheel groups (each with a `spin` child), left and right; `wear` how worn it looks, 0 new to 1 derelict. */
  constructor(model: THREE.Object3D, wheels: THREE.Object3D[], wear = 0.4, params: MudParams = { ...DEFAULT_MUD_PARAMS }) {
    this.coat = new MudCoat(standIn(model, wheels));
    this.coat.look.wear = wear;
    this.state = createMudState();
    this.params = params;
    this.wheels = wheels;
    this._p = null;
  }

  /** One step: `speed` m/s along it, and the world's mud and water at a point (`world.mudAt`, `world.puddleAt`). */
  update(dt: number, speed: number, world: TrailerGround | null | undefined, vec: THREE.Vector3): void {
    if (!this.wheels.length) return;
    const info = this.wheels.map((w) => {
      w.getWorldPosition(vec);
      const mud = world?.mudAt ? world.mudAt(vec.x, vec.z) : 0;
      const puddle = world?.openWaterAt ? world.openWaterAt(vec.x, vec.z) : world?.puddleAt ? world.puddleAt(vec.x, vec.z) : 0; // not through ice (#248)
      return { contact: true, mud, puddle, driven: false };
    });
    updateMudBuildUp(this.state, dt, info, Math.abs(speed), 0, this.params);
    this.coat.update(this.state);
  }

  /** One piece of the wear bake (mudCoat.ts); false once it is all done. */
  bakeStep(): boolean {
    return this.coat.bakeStep();
  }
}
