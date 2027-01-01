import * as THREE from 'three';
import type { MudSpray } from './mudSpray.ts';
import type { SprayVehicle } from './mudSpray.ts';
import { MudRuts } from './mudRuts.ts';
import type { RutWheel } from './mudRuts.ts';
import { MudCoat } from './mudCoat.ts';
import type { CoatedVehicle } from './mudCoat.ts';
import { createMudState, updateMudBuildUp } from './mudBuildUp.ts';
import type { MudWheel } from './mudBuildUp.ts';

// Everything mud does to one quad: spray off the tyres, ruts left behind and
// mud building up on the bike. Grip in mud and puddles is in traction.js.

export const DEFAULT_MUD_PARAMS = {
  // Washing with the hose
  washRate: 0.1, // bodywork mud (0..1) off per second of spraying: a muddy quad takes about 8 s
  washDryTime: 60, // seconds for washed paint to dry off
  // Spray
  maxPerSecond: 500, // spawn cap for the quad
  rollRate: 5, // clumps per second per wheel for each m/s, rolling through mud
  spinRate: 22, // clumps per second per wheel for each m/s of wheelspin
  puddleRate: 18, // drops per second per wheel for each m/s, through a puddle
  dripRate: 14, // drips a second off a waterlogged quad at full water, falling from under the front and the seat until it has drained
  splashCount: 60, // drops per wheel driving into a puddle at speed
  flingLift: 0.32, // how hard clumps leave the tyre upwards, per m/s of speed
  clumpSize: 0.045, // metres
  dropSize: 0.035,
  drag: 0.5, // 1/s
  gravity: 9.81,
  groundLife: 3, // seconds a landed clump stays before it's gone
  mudGray: 0.16, // colour of the clumps (0 black, 1 white)
  waterGray: 0.5, // colour of puddle splashes

  // Ruts
  rutSegments: 4000, // ring buffer size per quad: about 400 m (a lap) of track for each wheel
  rutStep: 0.4, // metres between rut points
  rutMudLife: 150, // seconds before a rut in mud has faded away
  rutGrassLife: 40, // seconds on grass
  rutGrassAlpha: 0.22, // how dark tracks on grass are

  // Build-up
  wheelBuildRate: 0.03, // tyres coat at this rate per m/s through mud
  bodyBuildRate: 0.004, // bodywork, slower than the tyres: about half-coated after 20 s through mud at 9 m/s
  puddleSplashRate: 0.04, // extra per m/s through a puddle
  tyreCleanRate: 0.0008, // rolling on grass sheds mud off the tyres, per m/s
  dryTime: 360, // seconds for fresh mud to dry
};

export const MUD_PARAM_RANGES = {
  washRate: [0, 2, 0.01],
  washDryTime: [1, 600, 1],
  maxPerSecond: [0, 2000, 10],
  rollRate: [0, 40, 0.5],
  spinRate: [0, 100, 1],
  puddleRate: [0, 100, 1],
  dripRate: [0, 60, 1],
  splashCount: [0, 120, 1],
  flingLift: [0, 1.5, 0.01],
  clumpSize: [0.005, 0.2, 0.005],
  dropSize: [0.005, 0.2, 0.005],
  drag: [0, 5, 0.05],
  gravity: [0, 20, 0.1],
  groundLife: [0, 20, 0.5],
  mudGray: [0, 1, 0.01],
  waterGray: [0, 1, 0.01],
  rutSegments: [100, 5000, 50],
  rutStep: [0.1, 1, 0.05],
  rutMudLife: [5, 600, 5],
  rutGrassLife: [5, 600, 5],
  rutGrassAlpha: [0, 1, 0.01],
  wheelBuildRate: [0, 0.2, 0.001],
  bodyBuildRate: [0, 0.02, 0.0001],
  puddleSplashRate: [0, 0.2, 0.001],
  tyreCleanRate: [0, 0.05, 0.0005],
  dryTime: [10, 1200, 10],
};

export const MUD_STATE_RANGES = {
  body: [0, 1, 0.01],
  wheels: [0, 1, 0.01],
  wet: [0, 1, 0.01],
  washed: [0, 1, 0.01],
};

const _p = new THREE.Vector3();

export type MudParams = typeof DEFAULT_MUD_PARAMS;

/** What the mud reads of a vehicle: the spray's and the coat's needs, its speed, its wheels' ground, its engine's water and any snow chains. */
export interface MuddyVehicle extends SprayVehicle, CoatedVehicle {
  wheels: { object: THREE.Object3D, x: number, front?: boolean }[];
  speed: number;
  physics: { wheelInfo: readonly MudWheel[], spinSlip: number };
  engine: { water?: number };
  snowChains?: { fitted: readonly boolean[] } | null;
}

/** The world the mud lies on: its ground and its weather's snow cover. */
export interface MudWorld { groundHeightAt(x: number, z: number): number; waterBodyAt?(x: number, z: number): number; weather?: { cover?: number } | null }

/**
 * How much river, stream or pond there is at a wheel (`waterBodyAt`, 0 to 1; the crossing's wade is a third) for it to leave no track: one laid on the bed was
 * drawn over the water, as tracks are drawn over whatever lies on the ground (#563). A puddle is paint and takes a track as it did.
 */
const UNDER_WATER = 0.1;

/** One wheel's rut this step (mudRuts.ts), with its snow chain's share. */
type RutTrack = RutWheel & { chain: number };

export class QuadMud {
  declare params: MudParams;
  declare quad: MuddyVehicle;
  declare world: MudWorld;
  declare state: ReturnType<typeof createMudState>;
  declare spray: MudSpray;
  declare ruts: MudRuts;
  declare coat: MudCoat;
  declare rutWheels: RutTrack[];

  /** `sport`: wider rear tyres. Its spray is the vehicle's, dealt with its id (quadUnit.ts unitEffects); ruts or a coat made ahead are used in place of new ones. */
  constructor({ scene, world, quad, sport, params, coat = null, spray, ruts = null }: {
    scene: THREE.Object3D, world: MudWorld, quad: MuddyVehicle, sport?: boolean, params: MudParams,
    coat?: MudCoat | null, spray: MudSpray, ruts?: MudRuts | null,
  }) {
    this.params = params;
    this.quad = quad;
    this.world = world;
    this.state = createMudState();
    const ground = (x: number, z: number): number => world.groundHeightAt(x, z);
    this.spray = spray;
    this.ruts = ruts ?? new MudRuts(scene, ground, params);
    this.coat = coat ?? new MudCoat(quad); // one made ahead, its wear baked, for a vehicle that arrives in play (vehicle/looksAhead.ts)
    this.coat.quad = quad;
    this.rutWheels = quad.wheels.map((w) => ({ x: 0, z: 0, contact: false, mud: 0, chain: 0, width: w.front ? 0.22 : sport ? 0.29 : 0.25 }));
  }

  setViewport(heightPx: number, fovDeg: number): void {
    this.spray.setViewport(heightPx, fovDeg);
  }

  update(dt: number): void {
    const quad = this.quad;
    const info = quad.physics.wheelInfo;
    const spinSlip = quad.physics.spinSlip;
    updateMudBuildUp(this.state, dt, info, quad.speed, spinSlip, this.params);
    this.coat.update(this.state);
    this.spray.update(dt, quad, spinSlip, quad.engine.water ?? 0);
    for (let i = 0; i < quad.wheels.length; i++) {
      const r = this.rutWheels[i];
      quad.wheels[i].object.getWorldPosition(_p);
      r.x = _p.x;
      r.z = _p.z;
      r.contact = info[i].contact && (this.world.waterBodyAt?.(r.x, r.z) ?? 0) < UNDER_WATER;
      r.mud = Math.min(1, Math.max(info[i].mud, info[i].puddle));
      r.chain = quad.snowChains?.fitted[i] ? (this.world.weather?.cover ?? 0) : 0; // a snow chain's links pressed into the snow (#142)
    }
    this.ruts.update(dt, this.rutWheels);
  }
}
