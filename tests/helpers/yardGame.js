import { vi } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../../src/workshop/bench.ts';
import { HandJobHost } from '../../src/workshop/handJobHost.ts';
import { DEFAULT_BENCH_PARAMS } from '../../src/workshop/benchJobs.ts';
import { Workshop } from '../../src/workshop/workshop.ts';
import { YardPick } from '../../src/workshop/yardPick.ts';
import { TyreValves } from '../../src/workshop/tyreValves.ts';
import { ToolKit } from '../../src/items/toolKit.ts';
import { Shed } from '../../src/farm/shed.ts';
import { applyIdle } from '../../src/vehicle/quadVariation.ts';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../../src/vehicle/fuelSystem.ts';
import { TyreSet } from '../../src/vehicle/tyres.ts';
import { faultKindsFor } from '../../src/vehicle/faults.ts';

/**
 * A vehicle with its real model and params (one of `buildAllModels`'s), by a toolbox standing open in the yard, in a stand-in game round the
 * real bench's job by hand, the toolbox, its picker on the vehicle's parts and the tyre valves (#1616, #2121). The farm has bought no
 * compressor; `compressor` stands one in the barn with the vehicle in its hose's reach. You stand beside it on foot. `valves` adds the tyre
 * valves' own targets (tyreValves.ts) after the picker's.
 */
export function yardGame(v, { compressor = false, valves = false } = {}) {
  const { id, spec } = v;
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  applyIdle(engine, vehicle, spec.idleRange[0]);
  const tyres = new TyreSet();
  const kinds = faultKindsFor({ gearbox: spec.tractor || spec.manual ? {} : null, manual: !!spec.manual, tractor: !!spec.tractor, car: !!spec.car, utv: !!spec.utv, chainDrive: !!spec.chainDrive, engine, fuel: spec.fuel ?? {} });
  const model = v.model; // shared: a clone can't copy what jobs leave in userData
  const quad = {
    model, params: vehicle, speed: 0, position: new THREE.Vector3(0, 0, 0), layout: { wheels: v.layout.wheels }, tyres, liftSeat: null, tipBed: null,
    fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, airLock: 0, hasWater: false, diesel: 0, bowlDiesel: 0 }, physics: { applyParams: vi.fn() },
    faults: { started: {}, levels: {}, caps: {}, tyre: -1, canHave: (k) => kinds.has(k), fix: vi.fn(() => false) },
    filter: { isClean: true, state: 'clean' },
  };
  const unit = { id, model: id, label: spec.name, spec, quad, engine: { params: engine, dayTemp: 12, dayDamp: 0.5, bore: 0, isRunning: false, state: 'off', wear: 0, scuff: 0, silencerOff: false, silencerBlown: 0, dieselSoak: 0 }, smoke: { params: { warmDensity: 0.2 } } };
  const kit = new ToolKit();
  kit.put('socketSet', 'box');
  const wheels = [];
  const toolbox = { held: false, carried: false, model: { position: new THREE.Vector3(1.2, 0, 0) } };
  const shed = new Shed();
  if (compressor) shed.give('compressor');
  const game = {
    scene: new THREE.Scene(), camera: new THREE.Object3D(), units: [unit], toolbox, handsFull: false,
    interaction: { items: [], add(i) { this.items.push(i); return i; } },
    player: { isRiding: false, lookEnabled: true, moveEnabled: true, position: new THREE.Vector3(1.4, 0, 0.6) },
    hud: { toast: vi.fn() }, audioHub: { useCue: vi.fn() }, companions: [], spares: { count: () => 9, has: () => true, take: vi.fn(), give: vi.fn() },
    shed, farm: { day: 3 }, shedParams: { hoseReach: 13 },
    toolBoard: { kit, standingOpen: true, panelWhyNot: () => null, models: {}, sync: vi.fn() },
    tools: { putToolboxDown: vi.fn(() => (toolbox.held = false)) },
    openWheel: (title, options) => wheels.push({ title, options }),
    world: { heightAt: () => 0, layout: { shed: { compressor: { x: 0, z: compressor ? 5 : 400 } } } }, podRack: null, utvTainted: () => false,
    input: { isDown: () => false, wasPressed: () => false },
    notebook: { note: vi.fn() }, girlBenchFinished: vi.fn(), farmJobs: { serviceJobNoted: vi.fn() }, // what a job done says and notes
  };
  const bench = Object.assign(Object.create(Bench.prototype), { game, params: { ...DEFAULT_BENCH_PARAMS }, unit: null, job: null, held: null, hidden: [], services: new Map(), render: () => {}, say: vi.fn(), close: vi.fn() });
  bench.hand = new HandJobHost(game, bench);
  game.bench = bench;
  game.workshop = new Workshop(game);
  game.yardPick = new YardPick(game);
  game.tyreValves = valves ? new TyreValves(game) : null;
  return { game, unit, wheels, pick: game.yardPick, ws: game.workshop, valves: game.tyreValves, kit };
}
