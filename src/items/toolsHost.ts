// The hand tools and bottles in the running game: putting each down in front of you, the jump leads, the bench's places for what you
// carry, the oil dipstick and the tank dip by eye (dipCheck.js, dipView.ts), and pouring coolant or anti-gel (items/jerryCan.ts, toolbox.ts, jumpLeads.ts, oilBottle.ts,
// coolantBottle.ts, antiGelBottle.ts, feedBucket.ts). game.js builds this as `this.tools` and keeps the items themselves on itself;
// updateDip() and updateOilChecks() are run each frame by their features (items/dipFeature.ts, items/oilChecksFeature.ts).

import * as THREE from 'three';
import { BOOSTER_ID } from './boosterPack.ts';
import { pourStep, type PouredEngine } from './coolantBottle.ts';
import { doseStep, type DosedFuel } from './antiGelBottle.ts';
import { levelText } from '../engine/coolant.ts';
import { bowlNeedsDraining } from '../npc/girlControls.ts';
import { walkRound, type DEFAULT_WALK_PARAMS, type QuadCondition } from '../npc/walkRound.ts';
import { greaseHands, DEFAULT_MUDDY_PARAMS } from '../npc/muddiness.ts';
import { walkRoundLow, DEFAULT_LOW_LOOK_PARAMS, LOW_LOOK_PARAM_RANGES } from '../npc/lookingLow.ts';
import { WONT_LINE } from '../npc/wontRide.ts';
import { readTank, gaugeLies, type DEFAULT_DIP_PARAMS } from '../vehicle/tankDip.ts';
import type { DEFAULT_SUMP_PARAMS } from '../vehicle/sump.ts';
import { OilCheck, TankCheck, OIL_KEY, TANK_KEY, torchOn, jessHears } from '../vehicle/dipCheck.ts';
import { DipView } from './dipView.ts';
import { featuresOf } from '../vehicle/quirks.ts';
import { placeOnShelf } from '../world/bottleShelf.ts';
import { barnFrame, barnLocal, type BarnData } from '../world/barn.ts';
import { BOTTLE_NAMES } from './bottle.ts';
import { BONNET_PARAMS, BONNET_PARAM_RANGES, HELD_ACTS, atFront, bonnetPress, bonnetPrompt, engineAccess, whoShouts, SEAT_PARAMS, SEAT_PARAM_RANGES, atBack, seatAccess, seatPress, seatPrompt, seatRideBlock, bedAccess, bedPrompt, bedPress, type Bonnet, type Seat } from '../vehicle/bonnet.ts';
import type { UtvBed } from '../vehicle/utvBed.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { BAY, bayKind } from '../vehicle/engineBay.ts';
import type { GroundSpot, PlacedItem } from './itemShapes.ts';
import type { JerryCan } from './jerryCan.ts';
import type { CarriedBottle } from './bottle.ts';
import type { OilBottle } from './oilBottle.ts';
import type { CoolantBottle } from './coolantBottle.ts';
import type { AntiGelBottle } from './antiGelBottle.ts';
import type { Toolbox } from './toolbox.ts';
import type { JumpLeads } from './jumpLeads.ts';
import type { FeedBucket } from './feedBucket.ts';

/** Jess's rocks of a quad, as shares of rockImpulse: a start, two full swings, and a check that leaves it still. */
const ROCKS = [0.5, -1, 1, -0.5];

// The words on Y and U, and what each thing in your hands does at the engine, read by the step or the thing's name.
const OIL_KEYS: Record<string, string | undefined> = OIL_KEY;
const TANK_KEYS: Record<string, string | undefined> = TANK_KEY;
const ACTS_HELD: Record<string, string | undefined> = HELD_ACTS;
const WONT_LINES: Record<string, string> = WONT_LINE;
const BAYS: Record<string, { face: number }> = BAY;

/** A four-stroke's sump, as the dipstick and Amy read it (vehicle/sump.ts). */
interface Sump {
  level: number;
  tooMuch: boolean;
  checked: boolean;
  drain(dt: number): unknown;
  pour(dt: number): number;
  fill(): unknown;
}

/** A quad, as the tools read it. */
export interface ToolQuad {
  model: THREE.Object3D;
  position: THREE.Vector3;
  sump?: Sump | null;
  engine?: { params?: { tickler?: boolean, runsOnDiesel?: boolean } };
  fuel: DosedFuel & { params: { tankCapacity: number, noTap?: boolean, reserveLitres: number }, sediment: number, drainSediment(): void };
  pod?: unknown;
  shownFuel: number;
  quirks: Set<string>;
  tyres: QuadCondition['tyres'];
  faults: QuadCondition['faults'];
  bonnet?: Bonnet | null; // a bonnet, a lifting seat or a tipping bed (vehicle/bonnet.ts, vehicle/utvBed.ts)
  liftSeat?: Seat | null;
  tipBed?: UtvBed | null;
  physics?: { rollTorque?: (torque: number, seconds: number) => void };
  tractor?: unknown;
  bike?: unknown;
  isTipped?: boolean;
  driver?: unknown;
  rider?: unknown;
  passenger?: unknown;
  crank?: unknown;
  atCrank?: unknown;
}

/** A vehicle, as the tools read it: its quad, its engine and what kind of vehicle it is. */
export interface ToolUnit {
  id: string;
  name: string; // what the logbook files a note under (workshop/notebook.ts)
  label?: string;
  spec: { car?: unknown, utv?: unknown, landRover?: unknown, threeWheeler?: unknown, crag?: unknown };
  quad: ToolQuad;
  engine: PouredEngine & { params: { compressionIgnition?: boolean }, wear?: number };
}

/** A girl, as the walk-round, the tank dip and the rocks read her. */
interface ToolGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  quad?: ToolQuad | null;
  oilChecked?: ToolQuad | null;
  walkAhead?: { quad: ToolQuad, walks: boolean, found: string[] } | null;
  walkFound: string[];
  forceWalkRound?: boolean;
  mucky?: unknown;
  knows: { learn(id: string, found: string[]): void };
  voice: { say(key: string, how?: { urgent?: boolean, chance?: number }): void, knowsQuirk(unit: ToolUnit, quirk: string): boolean };
  root: { position: { x: number, z: number } };
  wontRide(quad: ToolQuad): string | null;
  requestStandBeside(quad: ToolQuad): void;
  lowPointOn(quad: ToolQuad, name: string): unknown;
  availability(): { canRemark: boolean };
}

/** A spot on the bench a thing goes back to. */
interface Place extends GroundSpot {
  yaw: number;
}

/** A thing in your hands that has a place on the bench, and that place. */
export interface BenchPlacing {
  name: string;
  item: PlacedItem;
  spot: Place;
}

/** A bottle or a can in your hands, and its marked place on the bottle shelf with the height of its board. */
export interface ShelfPlacing {
  name: string;
  item: PlacedItem;
  spot: Place & { lift: number };
}

/** The game, as the tools read it. */
export interface ToolsGame {
  camera: THREE.Object3D;
  companions: ToolGirl[];
  units: ToolUnit[];
  player: { position: THREE.Vector3, yaw: number, isRiding: boolean };
  riddenUnit?: ToolUnit | null;
  hud: { toast(text: string, seconds?: number): void, setStatus(text: string): void };
  achievements: { note(id: string): void };
  audioHub: { useCue(name: string): void };
  notebook: { note(unit: ToolUnit, entry: object, how?: object): void };
  daylight?: { darkness: number } | null;
  sumpParams: typeof DEFAULT_SUMP_PARAMS;
  dipParams: typeof DEFAULT_DIP_PARAMS;
  walkParams: typeof DEFAULT_WALK_PARAMS;
  muddyParams?: { dipHands: number };
  world: { layout: { barn: BarnData, bottleShelf: { x: number, z: number }, toolbox: Place, benchLeads: Place, benchPack: Place, benchOil: Place, bench: { height: number } } };
  can: JerryCan;
  petrolCan: JerryCan;
  premixCan: JerryCan;
  dieselCan: JerryCan;
  bottles: CarriedBottle[];
  oilBottle: OilBottle;
  coolantBottle: CoolantBottle;
  antiGelBottle: AntiGelBottle;
  toolbox: Toolbox;
  leads: JumpLeads;
  hose: { held: boolean };
  feedBucket: FeedBucket;
  power: { heldBattery(): (PlacedItem & { unitId: string }) | null | undefined };
  eHeld?: number;
  eventOn(): boolean;
  crankPrompt(quad: ToolQuad): string;
}

/** The check you have going: the dipstick out, or the tank's cap off, on a vehicle. `pinned` keeps it up wherever you look (the panel's). */
type Dip =
  | { kind: 'oil', unit: ToolUnit, check: OilCheck, pinned?: boolean }
  | { kind: 'tank', unit: ToolUnit, check: TankCheck, reading: { share: number, low?: boolean }, shown: number | null, pinned?: boolean };

/** Where you stand at a bonnet: the bonnet, whether at its front, and what is in your hands. */
interface AtBonnet {
  bonnet: Bonnet | null;
  front: boolean;
  held: string | null;
}

export class ToolsHost {
  declare g: ToolsGame;
  declare view: DipView;
  declare lowLookParams: typeof DEFAULT_LOW_LOOK_PARAMS;
  declare dip: Dip | null | undefined;
  declare yAt: ToolUnit | null | undefined;
  declare yTap: boolean | undefined;
  declare yHeld: number | undefined;
  declare seen: ToolUnit | null | undefined;
  declare rocks: { quad: ToolQuad, t: number, n: number }[] | undefined;
  declare satIn: ToolUnit | null | undefined;

  constructor(game: ToolsGame) {
    registerTuning(TUNE.driving, 'Bonnet', BONNET_PARAMS, BONNET_PARAM_RANGES); // the Tor's and the Crag's, shared (vehicle/bonnet.ts)
    registerTuning(TUNE.driving, 'Quad seat', SEAT_PARAMS, SEAT_PARAM_RANGES); // every four-wheeled quad's, shared (vehicle/bonnet.ts, #922)
    this.g = game;
    this.view = new DipView(game.camera); // the dipstick and the tank's neck in front of you, built with the game (#1806)
    // Getting down to look: by a wheel, under the engine, at the bowl (npc/lookingLow.ts, #197), and Amy's walk-round before she gets on.
    this.lowLookParams = { ...DEFAULT_LOW_LOOK_PARAMS };
    registerTuning(TUNE.girlsMoving, 'Getting down to look', this.lowLookParams, LOW_LOOK_PARAM_RANGES);
    for (const c of game.companions ?? []) Object.assign(c, { lowLookParams: this.lowLookParams, walkRoundLook: () => this.walkRoundAhead(c) });
  }

  /** Puts a held item on the ground just behind where you face, turned by `turn` (the can lies across). */
  putInFront(item: PlacedItem, turn = 0): void {
    const p = this.g.player.position;
    const yaw = this.g.player.yaw;
    item.putDown(new THREE.Vector3(p.x - Math.sin(yaw) * 0.7, 0, p.z - Math.cos(yaw) * 0.7), yaw + turn);
  }

  /** Puts the jerry can on the ground just in front of the player. */
  putCanDown(): void {
    this.putInFront(this.g.can, Math.PI / 2);
  }

  /** Stood looking at a vehicle: Y works its dipstick (not while a bottle you pour with E is in your hands, `stickFree`) and U its tank. */
  dipKeys(unit: ToolUnit, input: { wasPressed(key: string): boolean, isDown(key: string): boolean }, dt: number, stickFree = true): void {
    if (this.yAt !== unit) this.yTap = false; // a press of Y at another vehicle doesn't carry over to this one
    this.yAt = unit;
    this.seen = unit; // the vehicle you're stood looking at this frame (updateDip reads it)
    if (stickFree) this.dipstick(unit, input, dt);
    if (input.wasPressed('KeyU')) this.dipTank(unit);
  }

  /**
   * Stood looking at a four-stroke, a tap of Y works the dipstick by hand (#224): pull it, wipe it on the rag, push it home and pull it
   * again, and put it back (dipCheck.js OilCheck); what it shows is the film against the marks, never words. Holding Y beside the oil bottle
   * (wherever it stands: it starts on the bottle shelf) pours some in; away from it, on an overfilled sump, it lets some out at the drain plug.
   */
  dipstick(unit: ToolUnit, input: { wasPressed(key: string): boolean, isDown(key: string): boolean }, dt: number): void {
    const shut = this.dip?.kind === 'oil' && this.dip.unit === unit ? null : this.engineBlocked(unit, 'dipstick'); // a Tor's, Crag's or car's is under the bonnet (#920, #921), the Yak's under its bed (#924); one already out stays out
    if (shut) {
      if (input.wasPressed('KeyY')) this.g.hud.toast(shut);
      return;
    }
    const sump = unit.quad.sump;
    if (!sump) {
      if (input.wasPressed('KeyY') && !unit.quad.engine?.params?.tickler) this.g.hud.toast('A two-stroke has no dipstick: its oil goes in with the petrol'); // (Y is the old bike's tickler)
      return;
    }
    if (input.wasPressed('KeyY')) {
      this.yHeld = 0;
      this.yTap = true;
      return;
    }
    if (!input.isDown('KeyY')) {
      if (this.yTap) this.stickStep(unit); // let go before it counts as a hold: the next step of the check
      this.yTap = false;
      this.yHeld = 0;
      return;
    }
    const held = (this.yHeld ?? 0) + dt;
    this.yHeld = held;
    if (held < 0.5) return;
    this.yTap = false;
    if (this.dip?.kind === 'oil') this.putDipBack(); // the stick goes home while you pour or drain
    const bottle = this.g.oilBottle.worldPosition();
    const q = unit.quad.position;
    if (Math.hypot(q.x - bottle.x, q.z - bottle.z) > this.g.sumpParams.bottleRange) {
      // Too much in: away from the bottle, holding the key lets it out at the drain plug, down to the line.
      if (sump.tooMuch || sump.level > 1) {
        sump.drain(dt);
        this.g.hud.setStatus('Letting oil out at the drain plug');
      } else if (held < 0.6) this.g.hud.toast('The oil bottle is on the bottle shelf in the barn: pick it up and bring it here', 2.5);
      return;
    }
    if (sump.pour(dt) > 0) {
      this.g.achievements.note('oilPoured');
      this.g.hud.setStatus('Topping up the oil');
    } else if (held < 0.6) this.g.hud.toast('As full as it will hold');
  }

  /** The vehicle's sump, which only a four-stroke has. */
  sumpOf(unit: ToolUnit): Sump {
    const sump = unit.quad.sump;
    if (!sump) throw new TypeError(`the ${unit.label ?? unit.id} has no sump`);
    return sump;
  }

  /** A tap of Y at a four-stroke: pulls the dipstick, or takes the check you have going on to its next step. */
  stickStep(unit: ToolUnit): void {
    const dip = this.dip;
    if (dip?.kind !== 'oil' || dip.unit !== unit) {
      const check = new OilCheck({ level: this.sumpOf(unit).level, wear: unit.engine?.wear ?? 0, noise: Math.random() * 2 - 1 }, this.g.sumpParams, this.g.dipParams);
      this.openDip({ kind: 'oil', unit, check });
      this.g.audioHub?.useCue('pickUp');
      return;
    }
    const step = dip.check.press();
    if (step === 'done') this.putDipBack();
    else this.g.audioHub?.useCue(step === 'wiped' ? 'paper' : 'latch');
    this.showDip();
  }

  /** What a dip of this quad's tank shows: the stick's reading and whether it has a fuel gauge to compare with (null: none to show). */
  tankDipOf(unit: ToolUnit): { reading: { share: number, low?: boolean }, shown: number | null } {
    const f = unit.quad.fuel;
    const reading = readTank({ litres: f.litres, capacity: f.params.tankCapacity, reserve: f.params.noTap ? 0 : f.params.reserveLitres, noise: Math.random() * 2 - 1 }, this.g.dipParams);
    const hasGauge = featuresOf(unit.spec, !!unit.quad.pod).fuelGauge;
    return { reading, shown: hasGauge ? unit.quad.shownFuel : null };
  }

  /**
   * Stood looking at a quad, a press of U takes the tank's cap off to look in, dips a stick and holds it up wet to the line, and puts the
   * cap back (dipCheck.js TankCheck): what is in it shows, nothing says it. If Amy is near enough to see it, a gauge that is off goes in her
   * logbook once the stick is out.
   */
  dipTank(unit: ToolUnit): void {
    const dip = this.dip;
    if (dip?.kind !== 'tank' || dip.unit !== unit) {
      const { reading, shown } = this.tankDipOf(unit);
      const check = new TankCheck({ share: reading.share, diesel: !!unit.quad.engine?.params?.runsOnDiesel }, this.g.dipParams);
      this.openDip({ kind: 'tank', unit, check, reading, shown });
      this.g.audioHub?.useCue('latch');
      return;
    }
    const step = dip.check.press();
    if (step === 'done') return this.putDipBack();
    this.g.audioHub?.useCue('pickUp');
    const { reading, shown } = dip;
    const quirk = ['fuelSticks', 'fuelHigh'].find((k) => unit.quad.quirks.has(k));
    if (quirk && shown !== null && gaugeLies(shown, reading.share, this.g.dipParams)) this.g.notebook.note(unit, { kind: 'quirk', quirk });
    this.showDip();
  }

  /** The words on Y and U in the prompt at this vehicle: what the next press does (dipCheck.js). */
  stickKey(unit: ToolUnit): string | undefined {
    const shut = this.dip?.kind === 'oil' && this.dip.unit === unit ? null : this.engineBlocked(unit, 'dipstick');
    if (shut) return shut; // 'Open the bonnet first' (#920)
    return OIL_KEYS[this.dip?.kind === 'oil' && this.dip.unit === unit ? this.dip.check.step : 'none'];
  }

  tankKey(unit: ToolUnit): string | undefined {
    return TANK_KEYS[this.dip?.kind === 'tank' && this.dip.unit === unit ? this.dip.check.step : 'none'];
  }

  openDip(dip: Dip): void {
    if (this.dip) this.putDipBack(true);
    this.dip = dip;
    if (dip.kind === 'oil') this.view.showOil(dip.check);
    else this.view.showTank(dip.check, { depth: this.g.dipParams.tankDepth, neck: this.g.dipParams.neckDepth });
    this.showDip();
  }

  /** The stick back in, or the cap back on. `quiet`: no sound (another check is taking its place). */
  putDipBack(quiet = false): void {
    if (!this.dip) return;
    this.dip = null;
    this.view.hide();
    if (!quiet) this.g.audioHub?.useCue('latch');
  }

  /**
   * Each frame, after the keys: moves the check you have going on along and shows it, with the torch once it is dark. Looking away from
   * the vehicle, getting on anything or a close-up screen puts it back: only on foot looking at a vehicle does dipKeys run and say which.
   */
  updateDip(dt: number): void {
    this.watchBonnet(); // (here, as it runs every frame and game.js only gets smaller)
    if (this.dip?.kind === 'oil' && this.dip.unit.quad.bonnet && !this.dip.unit.quad.bonnet.open) return this.putDipBack(); // the bonnet dropped on it
    const focused = this.seen ?? null;
    this.seen = null;
    if (!focused) this.yAt = null;
    const dip = this.dip;
    if (!dip) return;
    if ((!dip.pinned && focused !== dip.unit) || this.g.player?.isRiding) return this.putDipBack();
    const was = dip.check.step;
    dip.check.update(dt);
    if (dip.kind === 'oil' && was !== 'read' && dip.check.step === 'read') {
      this.sumpOf(dip.unit).checked = true;
      this.g.achievements?.note('dipstick');
    }
    this.showDip();
  }

  /** Draws the check you have going as it stands: each frame, and straight after a press, so a step shows the frame it's taken. */
  showDip(): void {
    if (this.dip) this.view.update(this.dip.check, torchOn(this.g.daylight?.darkness ?? 0, this.g.dipParams) ? 1 : 0);
  }

  /** The check the panel has just opened, which it pins up. */
  opened(): Dip {
    if (!this.dip) throw new TypeError('no check is out');
    return this.dip;
  }

  /**
   * The panel's and the console's `dip` (to look at it by eye): 'oil' pulls the vehicle's dipstick and holds it up read, 'look' takes the
   * tank's cap off to look in, 'tank' holds the stick up out of it, 'down' puts it back. It stays up wherever you look until put back.
   */
  debugDip(unit: ToolUnit, what: string): string {
    if (what === 'down') {
      if (!this.dip) return 'Nothing is out';
      this.putDipBack();
      return 'Put back';
    }
    if (what === 'oil') {
      if (!unit.quad.sump) throw new Error(`the ${unit.label ?? unit.id} has no dipstick: a two-stroke's oil goes in with the petrol`);
      if (this.dip) this.putDipBack(true);
      this.stickStep(unit);
      const check = this.opened().check;
      check.press();
      check.press();
      check.update(this.g.dipParams.dipSeconds + 0.01);
    } else if (what === 'look' || what === 'tank') {
      if (this.dip) this.putDipBack(true);
      this.dipTank(unit);
      if (what === 'tank') this.dipTank(unit);
    } else throw new Error('dip what? oil, look, tank or down');
    this.opened().pinned = true;
    this.showDip();
    return what === 'oil' ? `Holding up the ${unit.label ?? unit.id}'s dipstick (dip down to put it back)` : what === 'look' ? 'Cap off, looking in (dip down to put it back)' : 'Holding up the stick out of the tank (dip down to put it back)';
  }

  /**
   * Amy walks round a quad before she rides it: squeezes the tyres, looks it over and checks the dipstick, and tops it up if it wants some,
   * saying what she finds. Jess goes straight to the starter, though on a quad with no gauge she trusts she rocks it on its wheels first and
   * listens to the fuel slosh (#224). Once per ride. `c.walkFound` keeps what she found, for the girls to act on later.
   */
  updateOilChecks(dt = 0): void {
    this.updateRocks(dt);
    for (const c of this.g.companions) {
      const driving = c.fsm.is('driving');
      if (!driving) {
        c.oilChecked = null;
        if (!c.fsm.is('walking', 'mounting')) c.walkAhead = null; // a roll on arriving lasts only until she's on (walkRoundAhead)
        continue;
      }
      const quad = c.quad;
      if (!quad || c.oilChecked === quad) continue;
      c.oilChecked = quad;
      c.walkFound = [];
      const driven = this.g.units.find((u) => u.quad === quad);
      if (c.character.id === 'jess' && driven) this.jessRocks(c, driven);
      if (c.character.id !== 'amy') continue;
      // Rolled as she got to it, if she walked round it before getting on (walkRoundAhead).
      const ahead = c.walkAhead?.quad === quad ? c.walkAhead : null;
      c.walkAhead = null;
      if (ahead ? ahead.walks : Math.random() < this.g.walkParams.amyWalks) {
        c.walkFound = ahead ? ahead.found : walkRound({ tyres: quad.tyres, faults: quad.faults }, this.g.walkParams);
        if (driven) c.knows.learn(driven.id, c.walkFound);
        const refused = driven ? c.wontRide(quad) : null;
        if (refused && !this.g.eventOn()) {
          // Not on that: she says why instead of the usual remark, pulls up and gets off.
          c.voice.say(WONT_LINES[refused], { urgent: true, chance: 1 });
          c.requestStandBeside(quad);
          if (driven) for (const finding of c.walkFound) this.g.notebook.note(driven, { kind: 'walk', finding }, { saw: true });
          continue;
        } else {
          c.walkFound.forEach((key, i) => c.voice.say(key, { urgent: i === 0, chance: 1 }));
        }
        if (driven) for (const finding of c.walkFound) this.g.notebook.note(driven, { kind: 'walk', finding }, { saw: true });
      }
      if (driven && !c.walkFound.length && this.amyDipsTank(c, driven)) continue;
      if (driven && bowlNeedsDraining(quad.fuel)) {
        quad.fuel.drainSediment(); // she opens the drain on the tap's bowl and shuts it again
        c.voice.say('bowlDrained', { urgent: true, chance: 1 });
        continue;
      }
      const sump = quad.sump;
      if (!sump || Math.random() > this.g.sumpParams.amyChecks) continue;
      if (c.mucky) greaseHands(c.mucky, (this.g.muddyParams ?? DEFAULT_MUDDY_PARAMS).dipHands); // the dipstick wiped through her fingers (#187)
      if (sump.tooMuch) {
        sump.drain(1e6); // she has the drain plug out and back in without ceremony
        c.voice.say('oilOver', { urgent: true, chance: 1 });
        if (driven) this.g.notebook.note(driven, { kind: 'oil' }, { saw: true });
      } else if (sump.level < this.g.sumpParams.minMark + this.g.sumpParams.amyTopUpMargin) {
        sump.fill();
        c.voice.say('oilTopUp', { urgent: true, chance: 1 });
        if (driven) this.g.notebook.note(driven, { kind: 'oil' }, { saw: true });
      } else if (!c.walkFound.length) {
        c.voice.say('oilFine', { chance: 0.35 });
      }
    }
  }

  /**
   * Amy has walked up to a quad to drive it: whether she walks round it, and what she finds, settled now so she can be seen down at it
   * (npc/lookingLow.ts, #197) before she gets on; updateOilChecks says what she found once she's on. Returns { name, at } for her pose,
   * or null if she doesn't walk round it (Jess never does).
   */
  walkRoundAhead(c: ToolGirl): { name: string, at: unknown } | null {
    const quad = c.quad;
    if (c.character.id !== 'amy' || !quad?.tyres || !quad.faults || c.oilChecked === quad) return null;
    const walks = c.forceWalkRound || Math.random() < this.g.walkParams.amyWalks;
    c.forceWalkRound = false;
    const found: string[] = walks ? walkRound({ tyres: quad.tyres, faults: quad.faults }, this.g.walkParams) : [];
    c.walkAhead = { quad, walks, found };
    if (!walks) return null;
    const name = walkRoundLow(found, { bowl: bowlNeedsDraining(quad.fuel) });
    const at = c.lowPointOn(quad, name);
    return at ? { name, at } : null;
  }

  /**
   * Amy dips the tank of a quad whose gauge she knows lies, before she rides it, and says what she finds. Returns true if she did,
   * which is her remark for the walk-round. She writes it up as she does the oil.
   */
  amyDipsTank(c: ToolGirl, unit: ToolUnit): boolean {
    const quirk = ['fuelSticks', 'fuelHigh'].find((k) => c.voice.knowsQuirk(unit, k));
    if (!quirk || Math.random() > this.g.dipParams.amyDips) return false;
    const { reading, shown } = this.tankDipOf(unit);
    if (shown === null) return false;
    c.voice.say(reading.low ? 'tankDipLow' : gaugeLies(shown, reading.share, this.g.dipParams) ? 'tankDipLies' : 'tankDipFine', { urgent: true, chance: 1 });
    if (unit.quad.quirks.has(quirk)) this.g.notebook.note(unit, { kind: 'quirk', quirk }, { saw: true });
    return true;
  }

  /**
   * Jess, setting off on a quad with no fuel gauge, or one she knows lies, rocks it side to side on its wheels and listens to the fuel
   * slosh, and says whether there's plenty or next to nothing (dipCheck.js jessHears). Returns true if she did. `force` skips the dice
   * (the panel's button).
   */
  jessRocks(c: ToolGirl, unit: ToolUnit, force = false): boolean {
    const D = this.g.dipParams;
    const trusted = featuresOf(unit.spec, !!unit.quad.pod).fuelGauge && !['fuelSticks', 'fuelHigh'].some((k) => c.voice.knowsQuirk(unit, k));
    if (!force && (trusted || Math.random() > D.jessRocks)) return false;
    const quad = !unit.spec.car && !unit.spec.utv && !unit.spec.landRover && !unit.spec.threeWheeler && !unit.quad.tractor && !unit.quad.bike;
    if (!quad || !unit.quad.physics?.rollTorque) return false; // a four-wheeled quad: light enough to rock, and steady on its wheels
    (this.rocks ??= []).push({ quad: unit.quad, t: 0, n: 0 });
    const f = unit.quad.fuel;
    c.voice.say(jessHears(f.litres / f.params.tankCapacity, D) === 'low' ? 'tankSloshLow' : 'tankSloshPlenty', { urgent: true, chance: 1 });
    return true;
  }

  /** Each frame: the rocks Jess gives a quad, one way then the other, about a third of a second apart, ending where it started. */
  updateRocks(dt: number): void {
    if (!this.rocks?.length) return;
    for (const r of this.rocks) {
      r.t += dt;
      if (r.t < r.n * 0.35) continue;
      const physics = r.quad.physics;
      if (!physics?.rollTorque) throw new TypeError('a quad Jess rocks has no roll'); // jessRocks only rocks one that has
      physics.rollTorque(ROCKS[r.n] * this.g.dipParams.rockImpulse, 1); // an impulse each way: rollTorque's torque over one second
      r.n += 1;
    }
    this.rocks = this.rocks.filter((r) => r.n < ROCKS.length);
  }

  /** E on a quad with the jump leads in hand. */
  clampLeads(quad: Parameters<JumpLeads['clamp']>[0]): void {
    this.g.achievements.note('leads');
    const result = this.g.leads.clamp(quad);
    if (result === 'first') this.g.hud.toast('Clamped on. Now the other end on a running quad');
    else if (result === 'joined') this.g.hud.toast('Leads on: a running quad charges a flat one. Keep them close, nose to nose');
  }

  putLeadsDown(): void {
    this.putInFront(this.g.leads);
  }

  /** The toolbox, jump leads or oil bottle in your hands, which the workbench has a place for: { name, item, spot }, or null. */
  benchItem(): BenchPlacing | null {
    const L = this.g.world.layout;
    if (this.g.toolbox.held) return { name: 'toolbox', item: this.g.toolbox, spot: L.toolbox };
    if (this.g.leads.held) return { name: 'jump leads', item: this.g.leads, spot: L.benchLeads };
    const pack = this.g.power.heldBattery();
    if (pack?.unitId === BOOSTER_ID) return { name: 'booster pack', item: pack, spot: L.benchPack };
    if (this.g.oilBottle.held) return { name: 'oil bottle', item: this.g.oilBottle, spot: L.benchOil };
    return null;
  }

  /** Where the thing for `key` stands on the bottle shelf (#246), in the world: { x, z, yaw, lift }, `lift` its board's height above the floor. */
  shelfSpot(key: string): { x: number, z: number, yaw: number, lift: number } {
    const L = this.g.world.layout;
    const p = placeOnShelf(barnLocal(L).bottleShelf, key);
    if (!p) throw new TypeError(`the bottle shelf has no place for the ${key}`);
    const f = barnFrame(L);
    return { ...f.toWorld(p.x, p.z), yaw: p.yaw + f.yaw, lift: p.lift };
  }

  /** The bottle or jerry can in your hands, which the bottle shelf has a marked place for: { name, item, spot }, or null. */
  shelfItem(): ShelfPlacing | null {
    const g = this.g;
    const bottle = g.bottles.find((b) => b.held);
    if (bottle) return { name: BOTTLE_NAMES[bottle.model.name], item: bottle, spot: this.shelfSpot(bottle.model.name) };
    const cans: Record<string, PlacedItem | undefined> = { petrolCan: g.petrolCan, premixCan: g.premixCan, dieselCan: g.dieselCan };
    const key = Object.keys(cans).find((k) => cans[k]?.held);
    if (!key) return null;
    const can = cans[key];
    if (!can) return null; // (found held, so it is there)
    const colours: Record<string, string> = { petrolCan: 'red', premixCan: 'yellow', dieselCan: 'dark green' };
    return { name: `${colours[key]} jerry can`, item: can, spot: this.shelfSpot(key) };
  }

  /** E at the bottle shelf with a bottle or a can in your hands: into its own marked place. */
  putOnShelf({ item, spot }: ShelfPlacing): void {
    item.putDown(new THREE.Vector3(spot.x, 0, spot.z), spot.yaw);
    item.model.position.y += spot.lift;
  }

  /** E at the workbench with the toolbox or the leads in your hands: back in their place on top of it. */
  putOnBench({ item, spot }: BenchPlacing): void {
    item.putDown(new THREE.Vector3(spot.x, 0, spot.z), spot.yaw);
    item.model.position.y += this.g.world.layout.bench.height;
  }

  /** Holding E looking at a vehicle with the coolant bottle in your hands: tops the radiator up, then flushes a stuck thermostat free (items/coolantBottle.ts). True while it pours. */
  coolantTopUp(unit: ToolUnit, dt: number): boolean {
    const e = unit.engine;
    const how = pourStep(e, dt, this.g.coolantBottle.params);
    const held = (this.g.eHeld ?? 0) + dt;
    this.g.eHeld = held;
    if (how === 'pouring') this.g.hud.setStatus(`Topping up the coolant: ${levelText(e.coolant)}`);
    else if (how === 'flushing') this.g.hud.setStatus('Flushing coolant through the engine');
    else if (how === 'freed') this.g.hud.toast('Flushed right through: the thermostat has freed up', 3);
    else if (held < 0.6) {
      this.g.hud.toast(how === 'air' ? 'No radiator: that one is air-cooled' : how === 'hot' ? 'Too hot to open the cap: switch it off and let it cool' : 'The radiator is full', 2.5);
    }
    return how === 'pouring' || how === 'flushing';
  }

  /** Holding E looking at a vehicle with the anti-gel in your hands: doses a diesel's tank (items/antiGelBottle.ts). True while it pours. */
  antiGelDose(unit: ToolUnit, dt: number): boolean {
    const q = unit.quad;
    const how = doseStep(q.fuel, unit.engine, dt, this.g.antiGelBottle.params);
    const held = (this.g.eHeld ?? 0) + dt;
    this.g.eHeld = held;
    if (how === 'pouring') this.g.hud.setStatus(`Treating the diesel: ${Math.round(q.fuel.antiGel * 100)}% of the tank`);
    else if (held < 0.6) {
      this.g.hud.toast(how === 'petrol' ? 'That runs on petrol: it never waxes' : how === 'empty' ? 'Nothing in the tank to treat' : 'The tank is already treated', 2.5);
    }
    return how === 'pouring';
  }

  putToolboxDown(): void {
    this.putInFront(this.g.toolbox);
  }

  putFeedBucketDown(): void {
    this.putInFront(this.g.feedBucket);
  }

  /**
   * Stood by a Tor's, Crag's or car's bonnet (#920, #921): { bonnet, front, held }, the bonnet (null on anything else, or riding), whether you are at
   * the front of it, and what is in your hands that is for the engine ('toolbox', 'coolant', 'battery', 'booster'), 'other' or null.
   */
  atBonnet(unit: ToolUnit): AtBonnet {
    const quad = unit.quad;
    if (!quad.bonnet || this.g.player.isRiding || quad.isTipped || quad.driver || quad.rider) return { bonnet: null, front: false, held: null }; // (righting it, or someone at the wheel, comes first)
    const local = quad.model.worldToLocal(this.g.player.position.clone());
    const pack = this.g.power.heldBattery();
    const held = this.g.toolbox.held ? 'toolbox' : this.g.coolantBottle.held ? 'coolant' : pack ? (pack.unitId === BOOSTER_ID ? 'booster' : 'battery')
      : this.g.can.held || this.g.antiGelBottle.held || this.g.hose.held || this.g.leads.held ? 'other' : null;
    return { bonnet: quad.bonnet, front: atFront(local, BAYS[bayKind(unit.spec)].face, quad.bonnet.p), held };
  }

  /**
   * Why an act on the engine can't be done now at this vehicle ('Open the bonnet first', or on a quad 'Take the seat off first' for the
   * battery), or null when it can (bonnet.js ENGINE_ACTS and SEAT_ACTS).
   */
  engineBlocked(unit: ToolUnit, act: string): string | null {
    const at = this.atBonnet(unit);
    return engineAccess(at.bonnet, at.front, act) ?? seatAccess(unit.quad.liftSeat, act) ?? bedAccess(unit.quad.tipBed, act);
  }

  /** At the Yak with the toolbox in your hands (#924): { bed, held }, its bed (null on anything else, or riding) and what you hold. */
  atBed(unit: ToolUnit): { bed: UtvBed | null, held: 'toolbox' | null } {
    const quad = unit.quad;
    if (!quad.tipBed || this.g.player.isRiding || quad.isTipped || quad.driver || quad.rider) return { bed: null, held: null }; // (as atBonnet: someone at the wheel comes first)
    return { bed: quad.tipBed, held: this.g.toolbox.held ? 'toolbox' : null };
  }

  /** The prompt at the Yak with the toolbox and its bed down: 'Tip the bed up first'. Null otherwise. */
  bedPrompt(unit: ToolUnit): ReturnType<typeof bedPrompt> {
    return bedPrompt(this.atBed(unit));
  }

  /** A press of E at the Yak with the toolbox and its bed down: spent, so the toolbox stays shut. True when E was spent. */
  pressAtBed(unit: ToolUnit): boolean {
    return bedPress(this.atBed(unit)) === 'blocked';
  }

  /**
   * Stood by a quad's seat (#922): { seat, back, held }, the seat (null on anything without one, while riding, or with it tipped or someone
   * on it), whether you stand at its back, and what is in your hands ('battery', 'booster', 'other' or null).
   */
  atSeat(unit: ToolUnit): { seat: Seat | null, back: boolean, held: string | null } {
    const quad = unit.quad;
    const L = quad.model.userData.seatLift;
    if (!quad.liftSeat || !L || this.g.player.isRiding || quad.isTipped || quad.driver || quad.rider || quad.passenger) return { seat: null, back: false, held: null };
    const local = quad.model.worldToLocal(this.g.player.position.clone());
    const pack = this.g.power.heldBattery();
    const g = this.g;
    const held = pack ? (pack.unitId === BOOSTER_ID ? 'booster' : 'battery') : g.toolbox.held || g.coolantBottle.held || g.can.held || g.antiGelBottle.held || g.hose.held || g.leads.held ? 'other' : null;
    return { seat: quad.liftSeat, back: atBack(local, L.tail, quad.liftSeat.p), held };
  }

  /** At a quad with its seat off (#922), the prompt where E would get you on: why you can't, with the dipstick's and the tank's keys. Null otherwise. */
  seatOffPrompt(unit: ToolUnit): { info: string, keys: (string | undefined)[][] } | null {
    const why = seatRideBlock(unit.quad.liftSeat);
    return why ? { info: why, keys: [...(unit.quad.sump ? [['Y', this.stickKey(unit)]] : []), ['U', this.tankKey(unit)]] } : null;
  }

  /** The prompt at a quad's seat: E at the back takes it off or puts it back; a battery in your hands says to take it off first. Null otherwise. */
  seatPrompt(unit: ToolUnit): ReturnType<typeof seatPrompt> {
    return seatPrompt(this.atSeat(unit));
  }

  /**
   * A press of E at a quad, for its seat: at the back it takes it off or puts it back (the catch's latch, and the seat moving, are the
   * feedback); with a battery in your hands and the seat on, it does nothing, as the prompt says why. True when E was spent.
   */
  pressAtSeat(unit: ToolUnit): boolean {
    const at = this.atSeat(unit);
    if (seatPress(at) === 'toggle') {
      const seat = unit.quad.liftSeat;
      if (!seat) throw new TypeError(`the ${unit.label ?? unit.id} has no seat to lift`);
      seat.toggle();
      this.g.audioHub.useCue('latch');
      return true;
    }
    return (at.held === 'battery' || at.held === 'booster') && !!seatAccess(at.seat, 'battery');
  }

  /** The prompt at a Tor's, Crag's or car's bonnet, with the dipstick's key (or the starting handle's prompt) when you are at the front with your hands free. */
  bonnetPrompt(unit: ToolUnit): ReturnType<typeof bonnetPrompt> | { text: string } {
    const at = this.atBonnet(unit);
    const p = bonnetPrompt(at);
    if (!p || !('action' in p) || !p.action || at.held) return p;
    if (unit.quad.crank && unit.quad.atCrank) return { text: `${this.g.crankPrompt(unit.quad)}   ·   E ${p.action.toLowerCase()}` }; // the Tor's starting handle is at the front too
    const bonnet = at.bonnet;
    if (!bonnet) throw new TypeError('a bonnet prompt with no bonnet'); // bonnetPrompt gives an action only at one
    if (bonnet.up || !bonnet.acts.includes('dipstick')) p.keys.push(['Y', this.stickKey(unit)]); // the Yak's dipstick is under its bed, not its bonnet
    if (unit.quad.tipBed) p.keys.push(['T', 'Tip the bed']); // and the bed is the way to its engine, T from anywhere beside it
    return p;
  }

  /**
   * A press of E at a vehicle, for its bonnet: at the front it lifts it onto its stay or drops it shut (the catches' latch, and the bonnet
   * moving, are the feedback); round the side with something for the engine it does nothing, as the prompt says why. True when E was spent.
   */
  pressAtBonnet(unit: ToolUnit): boolean {
    const at = this.atBonnet(unit);
    if (bonnetPress(at) === 'toggle') {
      const bonnet = unit.quad.bonnet;
      if (!bonnet) throw new TypeError(`the ${unit.label ?? unit.id} has no bonnet`);
      bonnet.toggle();
      this.g.audioHub.useCue('latch');
      return true;
    }
    return !!engineAccess(at.bonnet, at.front, at.held === null ? undefined : ACTS_HELD[at.held]);
  }

  /** Each frame: you just sat in at the wheel of one with its bonnet up, so the nearest girl who can see shouts it before you drive off (#920). */
  watchBonnet(): void {
    const unit = this.g.player.isRiding ? this.g.riddenUnit : null;
    const sat = unit && unit !== this.satIn && unit.quad.bonnet?.open;
    this.satIn = unit;
    if (!sat) return;
    const at = unit.quad.position;
    const girls = this.g.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, canRemark: c.availability().canRemark }));
    const id = whoShouts(girls, at, BONNET_PARAMS);
    this.g.companions.find((c) => c.character.id === id)?.voice.say('shoutBonnet', { urgent: true });
  }
}
