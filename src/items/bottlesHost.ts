// The four bottles and the bottle shelf in the barn (#246): game.ts builds this as `this.bottlesHost`, which makes the oil, coolant, anti-gel and
// plug-saver bottles (kept on the game as `oilBottle` and the rest, where the rest of the game reads them), their prompts and the jerry cans', and the
// shelf with its prompt. Putting a thing on the shelf is the tools host's (`shelfItem`, `putOnShelf`), as putting one on the bench is.

import * as THREE from 'three';
import { OilBottle } from './oilBottle.ts';
import { CoolantBottle } from './coolantBottle.ts';
import { AntiGelBottle } from './antiGelBottle.ts';
import { PlugAdditive, treatPrompt, treatStep } from './plugAdditive.ts';
import type { CarriedBottle } from './bottle.ts';
import type { JerryCan } from './jerryCan.ts';
import type { ItemWorld, ItemInteraction } from './itemShapes.ts';
import { fuelText } from '../engine/diesel.ts';
import { buildBottleShelfModel } from '../world/bottleShelfModel.ts';
import { BOTTLE_SHELF } from '../world/bottleShelf.ts';
import { barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import { stream } from '../core/random.ts';

/** A bottle's place on the shelf (world/bottleShelf.js): where it stands, facing which way, and the height of its board. */
interface ShelfSpot {
  x: number;
  z: number;
  yaw: number;
  lift: number;
}

/** The four bottles, by the name each is kept under on the game. */
export type BottleKey = 'oilBottle' | 'coolantBottle' | 'antiGelBottle' | 'plugAdditive';

/** The game, as the bottles and their shelf read it. The bottles are made first thing, so they are there for everything after. */
export interface BottlesGame {
  scene: THREE.Object3D;
  seed: number;
  world: ItemWorld & { layout: { barn: BarnData, bottleShelf: { x: number, z: number } } & Record<BottleKey, ShelfSpot> };
  interaction: ItemInteraction;
  tools: { shelfItem(): { name: string } | null, putOnShelf(item: { name: string }): void };
  player: { isRiding: boolean };
  petrolCan: JerryCan;
  premixCan: JerryCan;
  dieselCan: JerryCan;
  handsFull: boolean;
  rackLoads: { onRack(item: object): boolean };
  camera: THREE.Object3D;
  bottles: { held: boolean }[];
  can: JerryCan;
  oilBottle: OilBottle;
  coolantBottle: CoolantBottle;
  antiGelBottle: AntiGelBottle;
  plugAdditive: PlugAdditive;
  saySomethingAboutAdditive(): void;
}

export class BottlesHost {
  declare g: BottlesGame;
  declare shelf: THREE.Object3D;

  constructor(game: BottlesGame) {
    this.g = game;
    const g = game;
    const L = g.world.layout;
    // The bottles start on the bottle shelf (world/bottleShelf.js has their places, `lift` their board's height).
    const at = (k: BottleKey): { scene: THREE.Object3D, world: ItemWorld, position: ShelfSpot, yaw: number, lift: number } =>
      ({ scene: g.scene, world: g.world, position: L[k], yaw: L[k].yaw, lift: L[k].lift });
    g.oilBottle = new OilBottle(at('oilBottle'));
    g.coolantBottle = new CoolantBottle(at('coolantBottle'));
    g.antiGelBottle = new AntiGelBottle(at('antiGelBottle'));
    g.plugAdditive = new PlugAdditive(at('plugAdditive'));
    this.buildShelf();
    this.addPrompts();
  }

  /** The shelf against the bench's wall, and E with a bottle or a can in your hands puts it in its place. */
  buildShelf(): void {
    const g = this.g;
    const L = g.world.layout;
    const own = barnLocal(L).bottleShelf;
    const floor = g.world.heightAt(L.barn.x, L.barn.z);
    this.shelf = buildBottleShelfModel(stream(g.seed, 'bottles'));
    placeInBarn(L, this.shelf, own.x, floor, own.z);
    g.scene.add(this.shelf);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(BOTTLE_SHELF.length, BOTTLE_SHELF.height, BOTTLE_SHELF.depth + 0.2), new THREE.MeshBasicMaterial({ visible: false }));
    placeInBarn(L, proxy, own.x, floor + BOTTLE_SHELF.height / 2, own.z + BOTTLE_SHELF.depth / 2); // in the scene, not the shelf, which is merged while it stands still (farDetail.ts)
    g.scene.add(proxy);
    g.interaction.add({
      target: proxy,
      priority: -1, // a bottle or can standing on it wins when you look at it
      isAvailable: () => !!g.tools.shelfItem() && !g.player.isRiding,
      prompt: () => `Put the ${g.tools.shelfItem()?.name} on the bottle shelf`,
      feedback: 'putDown',
      interact: () => {
        const it = g.tools.shelfItem();
        if (it) g.tools.putOnShelf(it);
      },
    });
  }

  /** E on each bottle and each jerry can: pick it up, or pour, add oil or treat with what you are holding. */
  addPrompts(): void {
    const g = this.g;
    for (const can of [g.petrolCan, g.premixCan, g.dieselCan]) {
      g.interaction.add({
        target: can.proxy,
        // With the plug-saver in your hands, a can is something to treat rather than to pick up.
        isAvailable: () => (!g.handsFull || g.plugAdditive.held) && !can.carried && !g.rackLoads.onRack(can),
        prompt: () => {
          if (g.plugAdditive.held) return treatPrompt(can, { holdingBottle: true });
          return `Pick up the ${can === g.premixCan ? 'yellow' : can === g.dieselCan ? 'dark green' : 'red'} jerry can (${can.litres.toFixed(1)} L, ${fuelText(can.oil, can.diesel, can.water, can.additive)})`;
        },
        feedback: () => (g.plugAdditive.held ? 'hold' : 'pickUp'),
        interact: () => {
          if (!g.handsFull) can.pickUp(g.camera);
        },
        hold: (dt) => g.plugAdditive.held && this.treat(can, dt),
        holdSound: () => ({ sound: 'pourOil', full: can.additive }), // an additive poured as oil, rising as the can is treated (#2230)
      });
    }
    g.interaction.add({
      target: g.oilBottle.proxy,
      isAvailable: () => !g.bottles.some((b) => b.held), // holding a bottle, the shelf's prompt puts it in its place instead
      prompt: () => {
        if (!g.handsFull) return 'Pick up the oil bottle';
        if (!g.can.held) return { text: 'Engine oil: bring a jerry can to add some to the pre-mix' };
        if (g.can.space < 0.01) return { text: 'The jerry can is full' };
        return { text: `Hold [E] to add oil to the can (${fuelText(g.can.oil, g.can.diesel, g.can.water, g.can.additive)})` };
      },
      feedback: 'pickUp',
      interact: () => {
        if (!g.handsFull) g.oilBottle.pickUp(g.camera);
      },
      hold: (dt) => g.can.held && g.can.addOil(g.oilBottle.params.pourRate * dt) > 0,
      holdSound: () => ({ sound: 'pourOil', full: g.can.litres / g.can.params.capacity }),
    });
    const others: [CarriedBottle, string][] = [[g.coolantBottle, 'Coolant'], [g.antiGelBottle, 'Diesel anti-gel']];
    for (const [bottle, what] of others) {
      g.interaction.add({
        target: bottle.proxy,
        isAvailable: () => !g.bottles.some((b) => b.held),
        prompt: () => (g.handsFull ? { text: `${what}: put what you are holding down first` } : `Pick up the ${what === 'Coolant' ? 'coolant bottle' : 'diesel anti-gel'}`),
        feedback: 'pickUp',
        interact: () => {
          if (!g.handsFull) bottle.pickUp(g.camera);
        },
      });
    }
    g.interaction.add({
      target: g.plugAdditive.proxy,
      isAvailable: () => !g.bottles.some((b) => b.held),
      prompt: () => {
        if (g.can.held) return treatPrompt(g.can);
        if (!g.handsFull) return 'Pick up the plug-saver';
        return { text: 'Plug-saver: put what you are holding down first' };
      },
      feedback: () => (g.can.held ? 'hold' : 'pickUp'),
      interact: () => {
        if (!g.handsFull) g.plugAdditive.pickUp(g.camera);
      },
      hold: (dt) => g.can.held && this.treat(g.can, dt),
      holdSound: () => ({ sound: 'pourOil', full: g.can.additive }),
    });
  }

  /** One step of holding E to treat `can` with the plug-saver, from either of them in your hands. True while it treats. */
  treat(can: JerryCan, dt: number): boolean {
    const was = can.additive;
    const treated = treatStep(can, dt, this.g.plugAdditive.params);
    if (was < 0.5 && can.additive >= 0.5) this.g.saySomethingAboutAdditive();
    return treated > 0;
  }

  /** A bottle's place on the shelf as a home to bring it back to, with its height there (a girl carrying a lost one back, lostThings.ts). */
  shelfHome(key: BottleKey): { x: number, z: number, yaw: number, y: number } {
    const p = this.g.world.layout[key];
    return { x: p.x, z: p.z, yaw: p.yaw, y: this.g.world.heightAt(p.x, p.z) + 0.005 + p.lift };
  }
}
