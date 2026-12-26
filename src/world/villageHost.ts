// The village in the running game: what you can buy there, the glow after dark and its sound (#1027). The shapes are world/village.ts's, the drawing
// villageProps.ts's and the buying world/villageShop.ts's; game.ts builds this and calls update() inside the frame guard. The debug panel and the
// console use the debug* methods.

import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { CoinAudio } from '../audio/coinAudio.ts';
import { stream } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { PARTS } from '../workshop/spares.ts';
import { MotHost } from './motHost.ts';
import { villageSpots, villageHeard, describeVillageSound, DEFAULT_VILLAGE_SOUND_PARAMS, VILLAGE_SOUND_RANGES } from './villageBed.ts';
import {
  DEFAULT_VILLAGE_PARAMS, VILLAGE_PARAM_RANGES, SHOP_STOCK, PUMP_FUELS, GARAGE_PARTS, partWhyNot, buyPart, Till, PumpBill, pounds,
  type VillageParams, type Purse, type SparesRack, type ShopItem, type GaragePart,
} from './villageShop.ts';
import type { MotGame, MotProps } from './motHost.ts';
import type { VillageSpots, VillageSoundParams } from './villageBed.ts';
import type { PumpProxy } from './villageBuildings.ts';
import type { buildVillage } from './villageProps.ts';
import type { SoundHub } from '../audio/soundHub.ts';

/** The village as villageProps.ts built it. */
type VillageProps = NonNullable<ReturnType<typeof buildVillage>>;

/** What the village reads of the game: where you are, the tin, the can, the rack, the girls, the light and the weather. */
export interface VillageGame extends MotGame {
  seed: number;
  world: {
    props: { village?: VillageProps | null };
    layout: Parameters<typeof villageSpots>[0];
    heights?: { brook?: Parameters<typeof villageSpots>[1] } | null;
    groundHeightAt(x: number, z: number): number;
  };
  audioHub: SoundHub & { setVillage(heard: ReturnType<typeof villageHeard>, compressorOn: number): void };
  interaction: { add(item: object): unknown, focused: unknown };
  can: { held: boolean, space: number, litres: number, params: { capacity: number, fillRate: number }, fill(litres: number, oil?: number, diesel?: number): number };
  market: Purse;
  handsFull: boolean;
  player: { isRiding: boolean, moveTo(at: { x: number, y: number, z: number }): unknown };
  spares: SparesRack & { count(id: string): number };
  sparesShelf: { paintCrates(): unknown };
  hud: { toast(text: string, seconds?: number): unknown };
  camera: { position: { x: number, z: number } & THREE.Vector3 };
  companions: (MotGame['companions'][number] & { character: { id: string }, needs: { warmth: number } })[];
  favour: { add(id: string, n: number): unknown };
  daylight?: { hour?: number, darkness?: number } | null;
  weather?: { wind?: number, rain?: number } | null;
}

/** Whether the village has Hollis Motors' MOT bay and its clipboard (the garage sets both). */
const hasMot = (p: VillageProps): p is VillageProps & MotProps => !!p.motProxy && !!p.motBay;

/** Whether `g` has what the village sets up from: the world, the sound and the interactions. */
const isVillageGame = (g: object): g is VillageGame => ['world', 'audioHub', 'interaction'].every((n) => n in g);

export class VillageHost {
  declare g: VillageGame;
  declare props: VillageProps | null;
  declare active: boolean;
  declare params: VillageParams;
  declare till: Till;
  declare bill: PumpBill;
  declare filling: PumpProxy | null;
  declare lastBought: string;
  declare coins: CoinAudio;
  declare mot: MotHost | null;
  declare soundParams: VillageSoundParams;
  declare spots: VillageSpots | null;

  constructor(game: VillageGame) {
    this.g = game;
    this.props = game.world.props.village ?? null;
    this.active = !!this.props;
    this.params = { ...DEFAULT_VILLAGE_PARAMS };
    if (!this.active) return;
    this.till = new Till();
    this.bill = new PumpBill();
    this.filling = null; // the pump being filled from, while E is held
    this.lastBought = 'nothing yet';
    this.coins = new CoinAudio(game.audioHub, stream(game.seed, 'villageCoinSound'), new THREE.Vector3(), 0.7); // chinks at the counter or the rack you are at, not at the farm's tin
    this.addTargets();
    const props = this.built;
    this.mot = hasMot(props) ? new MotHost(game, props) : null; // the MOT bay and clipboard (world/motHost.ts)
    this.soundParams = { ...DEFAULT_VILLAGE_SOUND_PARAMS }; // how Nether Thornby sounds (villageBed.ts, #1027)
    this.spots = villageSpots(game.world.layout, game.world.heights?.brook ?? null); // where each of its sounds comes from: null on a farm without the new village
  }

  /** What the village sounds like at `at` ({ x, z }, the camera) now: villageHeard's, from the hour and the weather. */
  heardAt(at: { x: number, z: number }): ReturnType<typeof villageHeard> {
    const g = this.g;
    const state = { hour: g.daylight?.hour ?? 12, darkness: g.daylight?.darkness ?? 0, wind: Math.min(1, (g.weather?.wind ?? 0) / 1.5), rain: g.weather?.rain ?? 0 };
    return villageHeard(this.spots, at.x, at.z, state, this.soundParams);
  }

  /** How loud the village is where you are, and what is loudest (the console's `village.sound` and the panel). */
  describeSound(): string {
    if (!this.spots) return 'no village sound on this farm';
    return describeVillageSound(this.heardAt(this.g.camera.position));
  }

  purseText(): string {
    return `£${this.g.market.purse.toLocaleString('en-GB')} in the tin`;
  }

  /** The village as built: there is one while the host is `active`. */
  get built(): VillageProps {
    if (!this.props) throw new TypeError('no village on this farm'); // reading it threw
    return this.props;
  }

  addTargets(): void {
    const g = this.g;
    for (const pump of this.built.pumpProxies) {
      const fuel = PUMP_FUELS[pump.fuel];
      g.interaction.add({
        target: pump.mesh,
        prompt: () => {
          const price = this.params[fuel.price];
          if (!g.can.held) return { text: `${fuel.label[0].toUpperCase()}${fuel.label.slice(1)}, ${pounds(price)} a litre: bring a jerry can to fill it` };
          if (g.can.space < 0.01) return { text: 'The jerry can is full' };
          if (this.bill.allow(0.1, price, g.market) < 0.1) return { text: `You can't pay for any more (${this.purseText()})` };
          return { text: `Hold [E] to fill the jerry can with ${fuel.label} (${g.can.litres.toFixed(1)} / ${g.can.params.capacity} L, ${pounds(price)} a litre, ${this.purseText()})` };
        },
        feedback: 'hold',
        interact: () => {},
        hold: (dt: number) => this.pour(pump, dt),
        holdSound: () => ({ sound: 'pourPetrol', full: g.can.litres / g.can.params.capacity }), // petrol or diesel into the can, rising as it fills (#2230)
      });
    }
    for (const part of this.built.partProxies) {
      g.interaction.add({
        target: part.mesh,
        isAvailable: () => !g.handsFull && !g.player.isRiding,
        prompt: () => {
          const name = this.partName(part.id);
          const why = partWhyNot(part.id, g.market.purse, g.spares, this.params, name);
          if (why) return { text: why };
          // A string is an E action: the HUD puts the key on it, as it does for getting on a quad.
          return `Buy a ${name}: ${pounds(this.params[GARAGE_PARTS[part.id].price])} (${g.spares.count(part.id)} on the barn's rack now, ${this.purseText()})`;
        },
        feedback: 'own',
        interact: () => this.buyPart(part.id),
      });
    }
    for (const stock of this.built.shopProxies) {
      g.interaction.add({
        target: stock.mesh,
        isAvailable: () => !g.handsFull && !g.player.isRiding,
        prompt: () => {
          const item = SHOP_STOCK[stock.id];
          const why = this.till.whyNot(stock.id, g.market.purse, this.params);
          if (why) return { text: why };
          return `Buy ${item.label}: ${pounds(this.params[item.price])} (${this.purseText()})`;
        },
        feedback: 'own',
        interact: () => this.buy(stock.id),
      });
    }
  }

  /** The chink of a purchase, where you are standing. */
  chink(): void {
    this.coins.chinkAt(this.g.camera.position, 0.9);
  }

  /** The garage's rack: what a part is called in the shelf's own words ("spark plug"). */
  partName(id: GaragePart): string {
    return PARTS[id].one;
  }

  /** Buys one part at the garage: the tin pays and it goes on the barn's rack. */
  buyPart(id: GaragePart): void {
    const g = this.g;
    const name = this.partName(id);
    const got = buyPart(id, g.market, g.spares, this.params, name);
    if (!got) {
      g.hud.toast(partWhyNot(id, g.market.purse, g.spares, this.params, name) ?? 'Not now', 2);
      return;
    }
    this.lastBought = `a ${name} (${pounds(got.price)})`;
    g.sparesShelf.paintCrates();
    this.chink();
    g.hud.toast(`Bought a ${name} for ${pounds(got.price)}. It is on the barn's rack now (${g.spares.count(id)} there). ${this.purseText()}`, 3.5);
  }

  /** One frame of E held at a pump with a can in your hands: fill what the tin can pay for, and bill it. */
  pour(pump: PumpProxy, dt: number): boolean {
    const g = this.g;
    const can = g.can;
    if (!can.held) return false;
    const fuel = PUMP_FUELS[pump.fuel];
    const price = this.params[fuel.price];
    if (this.filling !== pump) {
      this.filling = pump;
      this.bill.begin();
    }
    const want = this.bill.allow(can.params.fillRate * dt, price, g.market);
    if (want <= 0) return false;
    const added = can.fill(want, 0, fuel.diesel);
    if (added <= 0) return false;
    this.bill.charge(added, price, g.market);
    return true;
  }

  /** Buys at the shop's counter: the tin pays, the girls like it (favour) and a pasty warms them. */
  buy(item: ShopItem): void {
    const g = this.g;
    const got = this.till.buy(item, g.market, this.params);
    if (!got) {
      g.hud.toast(this.till.whyNot(item, g.market.purse, this.params) ?? 'Not now', 2);
      return;
    }
    for (const c of g.companions) {
      g.favour.add(c.character.id, got.favour);
      if (got.warmth) c.needs.warmth = Math.max(0, c.needs.warmth - got.warmth);
    }
    this.lastBought = `${SHOP_STOCK[item].label} (${pounds(got.price)})`;
    this.chink();
    g.hud.toast(`Bought ${SHOP_STOCK[item].label} for ${pounds(got.price)}. ${this.purseText()}`, 3);
  }

  update(dt: number): void {
    if (!this.active) return;
    this.till.update(dt);
    this.mot?.update(dt);
    const g = this.g;
    if (this.filling && !g.interaction.focused) this.filling = null;
    const dark = g.daylight?.darkness ?? 0;
    this.built.setNight(dark);
    if (this.spots) g.audioHub.setVillage(this.heardAt(g.camera.position), this.soundParams.compressorOn);
  }

  /** Puts you on foot at the pub, the shop or the garage (the debug panel and the console). False if you are riding or there is no village. */
  debugGoTo(where = 'pub'): boolean {
    if (!this.active || this.g.player.isRiding) return false;
    const s = this.built.shape;
    const shop = s.shop;
    if (!shop) throw new TypeError('a village with no shop'); // reading its place threw
    const face = (b: { yaw: number }): number => (Math.cos(b.yaw) > 0 ? 1 : -1);
    const spots: Record<string, { x: number, z: number } | undefined> & { pub: { x: number, z: number } } = {
      pub: { x: s.pubStop.x, z: s.pubStop.z },
      // The shop's and the garage's fronts face north (yaw PI) or south (yaw 0): in front is the way they face, and a turned frame's x runs the other way.
      shop: { x: shop.x + 1.5 * face(shop), z: face(shop) > 0 ? shop.outer.maxZ + 2.2 : shop.outer.minZ - 2.2 },
      garage: { x: s.v.garage.pumps.spots[1].x + 1.6, z: s.v.garage.pumps.spots[1].z }, // beside the middle pump: the row runs down the forecourt (#1520)
      parts: { x: s.v.garage.x - 0.6 * face(s.v.garage), z: s.v.garage.z + face(s.v.garage) * (s.v.garage.halfZ + 1.4) }, // its rack is 0.6 m along from the middle
    };
    const at = spots[where] ?? spots.pub;
    this.g.player.moveTo({ x: at.x, y: this.g.world.groundHeightAt(at.x, at.z), z: at.z });
    return true;
  }

  describe(): string {
    if (!this.active) return 'no village on this farm';
    const s = this.built.shape;
    return `${s.name}: ${s.limit} mph, last bought ${this.lastBought}; petrol ${pounds(this.params.petrolPrice)}/L, diesel ${pounds(this.params.dieselPrice)}/L`;
  }
}

// On the feature list (src/features.ts, #1885): the village down the lane, its pumps, its shop, its draw distance and its glow after dark.
export const villageFeature = defineFeature({
  name: 'updateVillage',
  stage: 'girls: village',
  tier: 'every',
  why: 'sound',
  needs: [
    'audioHub', 'camera', 'can', 'companions', 'daylight', 'farm', 'favour', 'handsFull', 'hud', 'interaction', 'market', 'notebook',
    'player', 'saveFarm', 'seed', 'spares', 'sparesShelf', 'units', 'villageHost', 'weather', 'world',
  ],
  field: 'villageHost',
  tuning: (host) => (host.active ? [tuningGroup(TUNE.world, 'Village', host.params, VILLAGE_PARAM_RANGES), tuningGroup(TUNE.world, 'Village sound', host.soundParams, VILLAGE_SOUND_RANGES)] : []),
  setup: (game: object): VillageHost => {
    if (!isVillageGame(game)) throw new Error('updateVillage needs the world, the sound and the interactions');
    return new VillageHost(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
