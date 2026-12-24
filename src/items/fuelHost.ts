// Refuelling (#1890, from Game.load): the petrol tank by the barn, the red diesel bowser south of it, and the three jerry cans (petrol,
// pre-mix and red diesel), each starting at a different one of the layout's spots, with E at each tank to fill the can you hold. The tanks,
// the cans and the bottles' host go on the game, where the pours, the racks, the save and the girls' tidying read them. Tested on a stand-in
// game in tests/jobsLoadParts.test.js.

import { randomJerryCanSpots, type JerryCanLayout } from '../world/spawns.ts';
import { fuelText } from '../engine/diesel.ts';
import { FuelTank } from './fuelTank.ts';
import { JerryCan, DEFAULT_JERRY_CAN_PARAMS, PREMIX_CAN_COLOURS, DIESEL_CAN_COLOURS } from './jerryCan.ts';
import { BottlesHost, type BottlesGame } from './bottlesHost.ts';
import type { ItemPhysics, ItemRapier } from './itemShapes.ts';

/** A spot a can starts at (world/spawns.ts). */
export interface CanSpot { x: number; y?: number; z: number; yaw: number }

/**
 * The game, as refuelling reads it: what the bottles' host reads too, as it is made here. The fields it makes are optional, as they are not
 * there until it has made them; the cans are made before anything reads them.
 */
interface FuelGame extends BottlesGame {
  physics: ItemPhysics;
  RAPIER: ItemRapier;
  world: BottlesGame['world'] & { layout: JerryCanLayout & { fuelTank: CanSpot, dieselBowser: CanSpot } };
  fuelTank?: FuelTank;
  dieselBowser?: FuelTank;
  canHomes?: Record<string, CanSpot>;
  bottlesHost?: BottlesHost;
}
const isFuelGame = (g: object): g is FuelGame => ['scene', 'physics', 'RAPIER', 'world', 'interaction', 'can'].every((n) => n in g);

/** The words on a tank as you look at it with the can you hold. */
function tankPrompt(can: JerryCan, empty: string, filling: string): { text: string } {
  if (!can.held) return { text: empty };
  if (can.space < 0.01) return { text: 'The jerry can is full' };
  return { text: `${filling} (${can.litres.toFixed(1)} / ${can.params.capacity} L, ${fuelText(can.oil, can.diesel, can.water, can.additive)})` };
}

/** Builds the tanks and the cans onto the game. `random` is the day's own stream, which the cans' spots draw from where the load always drew them. */
export function setUpFuel(game: object, random: () => number): void {
  if (!isFuelGame(game)) throw new Error('refuelling needs the scene, the physics, the world and the interaction');
  const g = game;
  const L = g.world.layout;
  // The petrol tank's board takes the tank's own colours, yellow and black with the flammable triangle: `paper` and `ink` unset.
  const fuelTank = new FuelTank({ scene: g.scene, physics: g.physics, RAPIER: g.RAPIER, world: g.world, position: L.fuelTank, yaw: L.fuelTank.yaw, paper: undefined, ink: undefined });
  g.fuelTank = fuelTank;
  const [canSpot, premixSpot, dieselSpot]: CanSpot[] = randomJerryCanSpots(L, random, 3); // the three cans start in different places
  g.canHomes = { petrolCan: canSpot, premixCan: premixSpot, dieselCan: dieselSpot }; // where each lives, for putting it back (npc/tidyUp.ts)
  g.petrolCan = new JerryCan({ scene: g.scene, world: g.world, position: canSpot, yaw: canSpot.yaw, params: { ...DEFAULT_JERRY_CAN_PARAMS }, colours: undefined }); // the can's own colours
  // The yellow can of pre-mix for the two-strokes, with a bottle of oil to top it up with.
  g.premixCan = new JerryCan({
    scene: g.scene,
    world: g.world,
    position: premixSpot,
    yaw: premixSpot.yaw,
    params: { ...DEFAULT_JERRY_CAN_PARAMS, startLitres: 12, startOil: 0.02 },
    colours: PREMIX_CAN_COLOURS,
    name: 'premixCan',
  });
  // Red diesel for the tractor: a bowser south of the petrol tank, and a dark green can beside it. Petrol engines hate it.
  const bowser = new FuelTank({
    scene: g.scene,
    physics: g.physics,
    RAPIER: g.RAPIER,
    world: g.world,
    position: L.dieselBowser,
    yaw: L.dieselBowser.yaw,
    text: 'RED DIESEL',
    sub: 'FARM USE ONLY',
    flammable: false, // diesel is not highly flammable, so its board has no triangle
    colour: 0x2d5a38,
    paper: '#b3261e',
    ink: '#f4efe0',
    scale: 0.8,
  });
  g.dieselBowser = bowser;
  g.dieselCan = new JerryCan({
    scene: g.scene,
    world: g.world,
    position: dieselSpot,
    yaw: dieselSpot.yaw,
    params: { ...DEFAULT_JERRY_CAN_PARAMS, startLitres: 10, startDiesel: 1 },
    colours: DIESEL_CAN_COLOURS,
    name: 'dieselCan',
  });
  g.bottlesHost = new BottlesHost(g); // the four bottles, the cans' prompts and the bottle shelf (#246)
  g.interaction.add({
    target: fuelTank.proxy,
    prompt: () => tankPrompt(g.can, 'Petrol tank: bring the jerry can to fill it', 'Hold [E] to fill the jerry can'),
    feedback: 'hold',
    interact: () => {},
    hold: (dt: number) => g.can.held && g.can.fill(g.can.params.fillRate * dt) > 0,
    holdSound: () => ({ sound: 'pourPetrol', full: g.can.litres / g.can.params.capacity }), // petrol into the can, rising as it fills (#2230)
  });
  g.interaction.add({
    target: bowser.proxy,
    prompt: () => tankPrompt(g.can, 'Red diesel, for the tractor: bring a jerry can to fill it', 'Hold [E] to fill the jerry can with red diesel'),
    feedback: 'hold',
    interact: () => {},
    hold: (dt: number) => g.can.held && g.can.fill(g.can.params.fillRate * dt, 0, 1) > 0,
    holdSound: () => ({ sound: 'pourPetrol', full: g.can.litres / g.can.params.capacity }), // diesel pours as petrol does
  });
}
