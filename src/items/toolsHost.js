// The hand tools and bottles in the running game: putting each down in front of you, the jump leads, the bench's places for what you
// carry, the oil dipstick and the tank dip by eye (dipCheck.js, dipView.js), and pouring coolant or anti-gel (items/jerryCan.js, toolbox.js, jumpLeads.js, oilBottle.js,
// coolantBottle.js, antiGelBottle.js, feedBucket.js). game.js builds this as `this.tools` and keeps the items themselves on itself;
// updateDip() and updateOilChecks() are run each frame by their features (items/dipFeature.ts, items/oilChecksFeature.ts).

import * as THREE from 'three';
import { BOOSTER_ID } from './boosterPack.js';
import { pourStep } from './coolantBottle.js';
import { doseStep } from './antiGelBottle.js';
import { levelText } from '../engine/coolant.ts';
import { bowlNeedsDraining } from '../npc/girlControls.js';
import { walkRound } from '../npc/walkRound.js';
import { greaseHands, DEFAULT_MUDDY_PARAMS } from '../npc/muddiness.js';
import { walkRoundLow, DEFAULT_LOW_LOOK_PARAMS, LOW_LOOK_PARAM_RANGES } from '../npc/lookingLow.js';
import { WONT_LINE } from '../npc/wontRide.js';
import { readTank, gaugeLies } from '../vehicle/tankDip.js';
import { OilCheck, TankCheck, OIL_KEY, TANK_KEY, torchOn, jessHears } from '../vehicle/dipCheck.js';
import { DipView } from './dipView.js';
import { featuresOf } from '../vehicle/quirks.js';
import { placeOnShelf } from '../world/bottleShelf.js';
import { barnFrame, barnLocal } from '../world/barn.js';
import { BOTTLE_NAMES } from './bottle.js';
import { BONNET_PARAMS, BONNET_PARAM_RANGES, HELD_ACTS, atFront, bonnetPress, bonnetPrompt, engineAccess, whoShouts, SEAT_PARAMS, SEAT_PARAM_RANGES, atBack, seatAccess, seatPress, seatPrompt, seatRideBlock, bedAccess, bedPrompt, bedPress } from '../vehicle/bonnet.js';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { BAY, bayKind } from '../vehicle/engineBay.js';

/** Jess's rocks of a quad, as shares of rockImpulse: a start, two full swings, and a check that leaves it still. */
const ROCKS = [0.5, -1, 1, -0.5];

export class ToolsHost {
  constructor(game) {
    registerTuning(TUNE.driving, 'Bonnet', BONNET_PARAMS, BONNET_PARAM_RANGES); // the Tor's and the Crag's, shared (vehicle/bonnet.js)
    registerTuning(TUNE.driving, 'Quad seat', SEAT_PARAMS, SEAT_PARAM_RANGES); // every four-wheeled quad's, shared (vehicle/bonnet.js, #922)
    this.g = game;
    this.view = new DipView(game.camera); // the dipstick and the tank's neck in front of you, built with the game (#1806)
    // Getting down to look: by a wheel, under the engine, at the bowl (npc/lookingLow.js, #197), and Amy's walk-round before she gets on.
    this.lowLookParams = { ...DEFAULT_LOW_LOOK_PARAMS };
    registerTuning(TUNE.girlsMoving, 'Getting down to look', this.lowLookParams, LOW_LOOK_PARAM_RANGES);
    for (const c of game.companions ?? []) Object.assign(c, { lowLookParams: this.lowLookParams, walkRoundLook: () => this.walkRoundAhead(c) });
  }

  /** Puts a held item on the ground just behind where you face, turned by `turn` (the can lies across). */
  putInFront(item, turn = 0) {
    const p = this.g.player.position;
    const yaw = this.g.player.yaw;
    item.putDown(new THREE.Vector3(p.x - Math.sin(yaw) * 0.7, 0, p.z - Math.cos(yaw) * 0.7), yaw + turn);
  }

  /** Puts the jerry can on the ground just in front of the player. */
  putCanDown() {
    this.putInFront(this.g.can, Math.PI / 2);
  }

  /** Stood looking at a vehicle: Y works its dipstick (not while a bottle you pour with E is in your hands, `stickFree`) and U its tank. */
  dipKeys(unit, input, dt, stickFree = true) {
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
  dipstick(unit, input, dt) {
    const shut = this.dip?.kind === 'oil' && this.dip.unit === unit ? null : this.engineBlocked(unit, 'dipstick'); // a Tor's, Crag's or car's is under the bonnet (#920, #921), the Yak's under its bed (#924); one already out stays out
    if (shut) {
      if (input.wasPressed('KeyY')) this.g.hud.toast(shut);
      return;
    }
    const sump = unit.quad.sump;
    if (!sump) {
      if (input.wasPressed('KeyY') && !unit.quad.engine.params.tickler) this.g.hud.toast('A two-stroke has no dipstick: its oil goes in with the petrol'); // (Y is the old bike's tickler)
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
    this.yHeld = (this.yHeld ?? 0) + dt;
    if (this.yHeld < 0.5) return;
    this.yTap = false;
    if (this.dip?.kind === 'oil') this.putDipBack(); // the stick goes home while you pour or drain
    const bottle = this.g.oilBottle.worldPosition();
    const q = unit.quad.position;
    if (Math.hypot(q.x - bottle.x, q.z - bottle.z) > this.g.sumpParams.bottleRange) {
      // Too much in: away from the bottle, holding the key lets it out at the drain plug, down to the line.
      if (sump.tooMuch || sump.level > 1) {
        sump.drain(dt);
        this.g.hud.setStatus('Letting oil out at the drain plug');
      } else if (this.yHeld < 0.6) this.g.hud.toast('The oil bottle is on the bottle shelf in the barn: pick it up and bring it here', 2.5);
      return;
    }
    if (sump.pour(dt) > 0) {
      this.g.achievements.note('oilPoured');
      this.g.hud.setStatus('Topping up the oil');
    } else if (this.yHeld < 0.6) this.g.hud.toast('As full as it will hold');
  }

  /** A tap of Y at a four-stroke: pulls the dipstick, or takes the check you have going on to its next step. */
  stickStep(unit) {
    if (this.dip?.kind !== 'oil' || this.dip.unit !== unit) {
      const check = new OilCheck({ level: unit.quad.sump.level, wear: unit.engine?.wear ?? 0, noise: Math.random() * 2 - 1 }, this.g.sumpParams, this.g.dipParams);
      this.openDip({ kind: 'oil', unit, check });
      this.g.audioHub?.useCue('pickUp');
      return;
    }
    const step = this.dip.check.press();
    if (step === 'done') this.putDipBack();
    else this.g.audioHub?.useCue(step === 'wiped' ? 'paper' : 'latch');
    this.showDip();
  }

  /** What a dip of this quad's tank shows: the stick's reading and whether it has a fuel gauge to compare with (null: none to show). */
  tankDipOf(unit) {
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
  dipTank(unit) {
    if (this.dip?.kind !== 'tank' || this.dip.unit !== unit) {
      const { reading, shown } = this.tankDipOf(unit);
      const check = new TankCheck({ share: reading.share, diesel: !!unit.quad.engine?.params?.runsOnDiesel }, this.g.dipParams);
      this.openDip({ kind: 'tank', unit, check, reading, shown });
      this.g.audioHub?.useCue('latch');
      return;
    }
    const step = this.dip.check.press();
    if (step === 'done') return this.putDipBack();
    this.g.audioHub?.useCue('pickUp');
    const { reading, shown } = this.dip;
    const quirk = ['fuelSticks', 'fuelHigh'].find((k) => unit.quad.quirks.has(k));
    if (quirk && shown !== null && gaugeLies(shown, reading.share, this.g.dipParams)) this.g.notebook.note(unit, { kind: 'quirk', quirk });
    this.showDip();
  }

  /** The words on Y and U in the prompt at this vehicle: what the next press does (dipCheck.js). */
  stickKey(unit) {
    const shut = this.dip?.kind === 'oil' && this.dip.unit === unit ? null : this.engineBlocked(unit, 'dipstick');
    if (shut) return shut; // 'Open the bonnet first' (#920)
    return OIL_KEY[this.dip?.kind === 'oil' && this.dip.unit === unit ? this.dip.check.step : 'none'];
  }

  tankKey(unit) {
    return TANK_KEY[this.dip?.kind === 'tank' && this.dip.unit === unit ? this.dip.check.step : 'none'];
  }

  openDip(dip) {
    if (this.dip) this.putDipBack(true);
    this.dip = dip;
    if (dip.kind === 'oil') this.view.showOil(dip.check);
    else this.view.showTank(dip.check, { depth: this.g.dipParams.tankDepth, neck: this.g.dipParams.neckDepth });
    this.showDip();
  }

  /** The stick back in, or the cap back on. `quiet`: no sound (another check is taking its place). */
  putDipBack(quiet = false) {
    if (!this.dip) return;
    this.dip = null;
    this.view.hide();
    if (!quiet) this.g.audioHub?.useCue('latch');
  }

  /**
   * Each frame, after the keys: moves the check you have going on along and shows it, with the torch once it is dark. Looking away from
   * the vehicle, getting on anything or a close-up screen puts it back: only on foot looking at a vehicle does dipKeys run and say which.
   */
  updateDip(dt) {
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
      dip.unit.quad.sump.checked = true;
      this.g.achievements?.note('dipstick');
    }
    this.showDip();
  }

  /** Draws the check you have going as it stands: each frame, and straight after a press, so a step shows the frame it's taken. */
  showDip() {
    if (this.dip) this.view.update(this.dip.check, torchOn(this.g.daylight?.darkness ?? 0, this.g.dipParams) ? 1 : 0);
  }

  /**
   * The panel's and the console's `dip` (to look at it by eye): 'oil' pulls the vehicle's dipstick and holds it up read, 'look' takes the
   * tank's cap off to look in, 'tank' holds the stick up out of it, 'down' puts it back. It stays up wherever you look until put back.
   */
  debugDip(unit, what) {
    if (what === 'down') {
      if (!this.dip) return 'Nothing is out';
      this.putDipBack();
      return 'Put back';
    }
    if (what === 'oil') {
      if (!unit.quad.sump) throw new Error(`the ${unit.label ?? unit.id} has no dipstick: a two-stroke's oil goes in with the petrol`);
      if (this.dip) this.putDipBack(true);
      this.stickStep(unit);
      this.dip.check.press();
      this.dip.check.press();
      this.dip.check.update(this.g.dipParams.dipSeconds + 0.01);
    } else if (what === 'look' || what === 'tank') {
      if (this.dip) this.putDipBack(true);
      this.dipTank(unit);
      if (what === 'tank') this.dipTank(unit);
    } else throw new Error('dip what? oil, look, tank or down');
    this.dip.pinned = true;
    this.showDip();
    return what === 'oil' ? `Holding up the ${unit.label ?? unit.id}'s dipstick (dip down to put it back)` : what === 'look' ? 'Cap off, looking in (dip down to put it back)' : 'Holding up the stick out of the tank (dip down to put it back)';
  }

  /**
   * Amy walks round a quad before she rides it: squeezes the tyres, looks it over and checks the dipstick, and tops it up if it wants some,
   * saying what she finds. Jess goes straight to the starter, though on a quad with no gauge she trusts she rocks it on its wheels first and
   * listens to the fuel slosh (#224). Once per ride. `c.walkFound` keeps what she found, for the girls to act on later.
   */
  updateOilChecks(dt = 0) {
    this.updateRocks(dt);
    for (const c of this.g.companions) {
      const driving = c.fsm.is('driving');
      if (!driving) {
        c.oilChecked = null;
        if (!c.fsm.is('walking', 'mounting')) c.walkAhead = null; // a roll on arriving lasts only until she's on (walkRoundAhead)
        continue;
      }
      if (!c.quad || c.oilChecked === c.quad) continue;
      c.oilChecked = c.quad;
      c.walkFound = [];
      const driven = this.g.units.find((u) => u.quad === c.quad);
      if (c.character.id === 'jess' && driven) this.jessRocks(c, driven);
      if (c.character.id !== 'amy') continue;
      // Rolled as she got to it, if she walked round it before getting on (walkRoundAhead).
      const ahead = c.walkAhead?.quad === c.quad ? c.walkAhead : null;
      c.walkAhead = null;
      if (ahead ? ahead.walks : Math.random() < this.g.walkParams.amyWalks) {
        c.walkFound = ahead ? ahead.found : walkRound({ tyres: c.quad.tyres, faults: c.quad.faults }, this.g.walkParams);
        if (driven) c.knows.learn(driven.id, c.walkFound);
        const refused = driven ? c.wontRide(c.quad) : null;
        if (refused && !this.g.eventOn()) {
          // Not on that: she says why instead of the usual remark, pulls up and gets off.
          c.voice.say(WONT_LINE[refused], { urgent: true, chance: 1 });
          c.requestStandBeside(c.quad);
          if (driven) for (const finding of c.walkFound) this.g.notebook.note(driven, { kind: 'walk', finding }, { saw: true });
          continue;
        } else {
          c.walkFound.forEach((key, i) => c.voice.say(key, { urgent: i === 0, chance: 1 }));
        }
        if (driven) for (const finding of c.walkFound) this.g.notebook.note(driven, { kind: 'walk', finding }, { saw: true });
      }
      if (driven && !c.walkFound.length && this.amyDipsTank(c, driven)) continue;
      if (driven && bowlNeedsDraining(c.quad.fuel)) {
        c.quad.fuel.drainSediment(); // she opens the drain on the tap's bowl and shuts it again
        c.voice.say('bowlDrained', { urgent: true, chance: 1 });
        continue;
      }
      const sump = c.quad.sump;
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
   * (npc/lookingLow.js, #197) before she gets on; updateOilChecks says what she found once she's on. Returns { name, at } for her pose,
   * or null if she doesn't walk round it (Jess never does).
   */
  walkRoundAhead(c) {
    if (c.character.id !== 'amy' || !c.quad?.tyres || !c.quad.faults || c.oilChecked === c.quad) return null;
    const walks = c.forceWalkRound || Math.random() < this.g.walkParams.amyWalks;
    c.forceWalkRound = false;
    const found = walks ? walkRound({ tyres: c.quad.tyres, faults: c.quad.faults }, this.g.walkParams) : [];
    c.walkAhead = { quad: c.quad, walks, found };
    if (!walks) return null;
    const name = walkRoundLow(found, { bowl: bowlNeedsDraining(c.quad.fuel) });
    const at = c.lowPointOn(c.quad, name);
    return at && { name, at };
  }

  /**
   * Amy dips the tank of a quad whose gauge she knows lies, before she rides it, and says what she finds. Returns true if she did,
   * which is her remark for the walk-round. She writes it up as she does the oil.
   */
  amyDipsTank(c, unit) {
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
  jessRocks(c, unit, force = false) {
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
  updateRocks(dt) {
    if (!this.rocks?.length) return;
    for (const r of this.rocks) {
      r.t += dt;
      if (r.t < r.n * 0.35) continue;
      r.quad.physics.rollTorque(ROCKS[r.n] * this.g.dipParams.rockImpulse, 1); // an impulse each way: rollTorque's torque over one second
      r.n += 1;
    }
    this.rocks = this.rocks.filter((r) => r.n < ROCKS.length);
  }

  /** E on a quad with the jump leads in hand. */
  clampLeads(quad) {
    this.g.achievements.note('leads');
    const result = this.g.leads.clamp(quad);
    if (result === 'first') this.g.hud.toast('Clamped on. Now the other end on a running quad');
    else if (result === 'joined') this.g.hud.toast('Leads on: a running quad charges a flat one. Keep them close, nose to nose');
  }

  putLeadsDown() {
    this.putInFront(this.g.leads);
  }

  /** The toolbox, jump leads or oil bottle in your hands, which the workbench has a place for: { name, item, spot }, or null. */
  benchItem() {
    const L = this.g.world.layout;
    if (this.g.toolbox.held) return { name: 'toolbox', item: this.g.toolbox, spot: L.toolbox };
    if (this.g.leads.held) return { name: 'jump leads', item: this.g.leads, spot: L.benchLeads };
    if (this.g.power.heldBattery()?.unitId === BOOSTER_ID) return { name: 'booster pack', item: this.g.power.heldBattery(), spot: L.benchPack };
    if (this.g.oilBottle.held) return { name: 'oil bottle', item: this.g.oilBottle, spot: L.benchOil };
    return null;
  }

  /** Where the thing for `key` stands on the bottle shelf (#246), in the world: { x, z, yaw, lift }, `lift` its board's height above the floor. */
  shelfSpot(key) {
    const L = this.g.world.layout;
    const p = placeOnShelf(barnLocal(L).bottleShelf, key);
    const f = barnFrame(L);
    return { ...f.toWorld(p.x, p.z), yaw: p.yaw + f.yaw, lift: p.lift };
  }

  /** The bottle or jerry can in your hands, which the bottle shelf has a marked place for: { name, item, spot }, or null. */
  shelfItem() {
    const g = this.g;
    const bottle = g.bottles.find((b) => b.held);
    if (bottle) return { name: BOTTLE_NAMES[bottle.model.name], item: bottle, spot: this.shelfSpot(bottle.model.name) };
    const cans = { petrolCan: g.petrolCan, premixCan: g.premixCan, dieselCan: g.dieselCan };
    const key = Object.keys(cans).find((k) => cans[k]?.held);
    if (!key) return null;
    const colour = { petrolCan: 'red', premixCan: 'yellow', dieselCan: 'dark green' }[key];
    return { name: `${colour} jerry can`, item: cans[key], spot: this.shelfSpot(key) };
  }

  /** E at the bottle shelf with a bottle or a can in your hands: into its own marked place. */
  putOnShelf({ item, spot }) {
    item.putDown(new THREE.Vector3(spot.x, 0, spot.z), spot.yaw);
    item.model.position.y += spot.lift;
  }

  /** E at the workbench with the toolbox or the leads in your hands: back in their place on top of it. */
  putOnBench({ item, spot }) {
    item.putDown(new THREE.Vector3(spot.x, 0, spot.z), spot.yaw);
    item.model.position.y += this.g.world.layout.bench.height;
  }

  /** Holding E looking at a vehicle with the coolant bottle in your hands: tops the radiator up, then flushes a stuck thermostat free (items/coolantBottle.js). True while it pours. */
  coolantTopUp(unit, dt) {
    const e = unit.engine;
    const how = pourStep(e, dt, this.g.coolantBottle.params);
    this.g.eHeld = (this.g.eHeld ?? 0) + dt;
    if (how === 'pouring') this.g.hud.setStatus(`Topping up the coolant: ${levelText(e.coolant)}`);
    else if (how === 'flushing') this.g.hud.setStatus('Flushing coolant through the engine');
    else if (how === 'freed') this.g.hud.toast('Flushed right through: the thermostat has freed up', 3);
    else if (this.g.eHeld < 0.6) {
      this.g.hud.toast(how === 'air' ? 'No radiator: that one is air-cooled' : how === 'hot' ? 'Too hot to open the cap: switch it off and let it cool' : 'The radiator is full', 2.5);
    }
    return how === 'pouring' || how === 'flushing';
  }

  /** Holding E looking at a vehicle with the anti-gel in your hands: doses a diesel's tank (items/antiGelBottle.js). True while it pours. */
  antiGelDose(unit, dt) {
    const q = unit.quad;
    const how = doseStep(q.fuel, unit.engine, dt, this.g.antiGelBottle.params);
    this.g.eHeld = (this.g.eHeld ?? 0) + dt;
    if (how === 'pouring') this.g.hud.setStatus(`Treating the diesel: ${Math.round(q.fuel.antiGel * 100)}% of the tank`);
    else if (this.g.eHeld < 0.6) {
      this.g.hud.toast(how === 'petrol' ? 'That runs on petrol: it never waxes' : how === 'empty' ? 'Nothing in the tank to treat' : 'The tank is already treated', 2.5);
    }
    return how === 'pouring';
  }

  putToolboxDown() {
    this.putInFront(this.g.toolbox);
  }

  putFeedBucketDown() {
    this.putInFront(this.g.feedBucket);
  }

  /**
   * Stood by a Tor's, Crag's or car's bonnet (#920, #921): { bonnet, front, held }, the bonnet (null on anything else, or riding), whether you are at
   * the front of it, and what is in your hands that is for the engine ('toolbox', 'coolant', 'battery', 'booster'), 'other' or null.
   */
  atBonnet(unit) {
    const quad = unit.quad;
    if (!quad.bonnet || this.g.player.isRiding || quad.isTipped || quad.driver || quad.rider) return { bonnet: null, front: false, held: null }; // (righting it, or someone at the wheel, comes first)
    const local = quad.model.worldToLocal(this.g.player.position.clone());
    const pack = this.g.power.heldBattery();
    const held = this.g.toolbox.held ? 'toolbox' : this.g.coolantBottle.held ? 'coolant' : pack ? (pack.unitId === BOOSTER_ID ? 'booster' : 'battery')
      : this.g.can.held || this.g.antiGelBottle.held || this.g.hose.held || this.g.leads.held ? 'other' : null;
    return { bonnet: quad.bonnet, front: atFront(local, BAY[bayKind(unit.spec)].face, quad.bonnet.p), held };
  }

  /**
   * Why an act on the engine can't be done now at this vehicle ('Open the bonnet first', or on a quad 'Take the seat off first' for the
   * battery), or null when it can (bonnet.js ENGINE_ACTS and SEAT_ACTS).
   */
  engineBlocked(unit, act) {
    const at = this.atBonnet(unit);
    return engineAccess(at.bonnet, at.front, act) ?? seatAccess(unit.quad.liftSeat, act) ?? bedAccess(unit.quad.tipBed, act);
  }

  /** At the Yak with the toolbox in your hands (#924): { bed, held }, its bed (null on anything else, or riding) and what you hold. */
  atBed(unit) {
    const quad = unit.quad;
    if (!quad.tipBed || this.g.player.isRiding || quad.isTipped || quad.driver || quad.rider) return { bed: null, held: null }; // (as atBonnet: someone at the wheel comes first)
    return { bed: quad.tipBed, held: this.g.toolbox.held ? 'toolbox' : null };
  }

  /** The prompt at the Yak with the toolbox and its bed down: 'Tip the bed up first'. Null otherwise. */
  bedPrompt(unit) {
    return bedPrompt(this.atBed(unit));
  }

  /** A press of E at the Yak with the toolbox and its bed down: spent, so the toolbox stays shut. True when E was spent. */
  pressAtBed(unit) {
    return bedPress(this.atBed(unit)) === 'blocked';
  }

  /**
   * Stood by a quad's seat (#922): { seat, back, held }, the seat (null on anything without one, while riding, or with it tipped or someone
   * on it), whether you stand at its back, and what is in your hands ('battery', 'booster', 'other' or null).
   */
  atSeat(unit) {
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
  seatOffPrompt(unit) {
    const why = seatRideBlock(unit.quad.liftSeat);
    return why ? { info: why, keys: [...(unit.quad.sump ? [['Y', this.stickKey(unit)]] : []), ['U', this.tankKey(unit)]] } : null;
  }

  /** The prompt at a quad's seat: E at the back takes it off or puts it back; a battery in your hands says to take it off first. Null otherwise. */
  seatPrompt(unit) {
    return seatPrompt(this.atSeat(unit));
  }

  /**
   * A press of E at a quad, for its seat: at the back it takes it off or puts it back (the catch's latch, and the seat moving, are the
   * feedback); with a battery in your hands and the seat on, it does nothing, as the prompt says why. True when E was spent.
   */
  pressAtSeat(unit) {
    const at = this.atSeat(unit);
    if (seatPress(at) === 'toggle') {
      unit.quad.liftSeat.toggle();
      this.g.audioHub.useCue('latch');
      return true;
    }
    return (at.held === 'battery' || at.held === 'booster') && !!seatAccess(at.seat, 'battery');
  }

  /** The prompt at a Tor's, Crag's or car's bonnet, with the dipstick's key (or the starting handle's prompt) when you are at the front with your hands free. */
  bonnetPrompt(unit) {
    const at = this.atBonnet(unit);
    const p = bonnetPrompt(at);
    if (!p?.action || at.held) return p;
    if (unit.quad.crank && unit.quad.atCrank) return { text: `${this.g.crankPrompt(unit.quad)}   ·   E ${p.action.toLowerCase()}` }; // the Tor's starting handle is at the front too
    if (at.bonnet.up || !at.bonnet.acts.includes('dipstick')) p.keys.push(['Y', this.stickKey(unit)]); // the Yak's dipstick is under its bed, not its bonnet
    if (unit.quad.tipBed) p.keys.push(['T', 'Tip the bed']); // and the bed is the way to its engine, T from anywhere beside it
    return p;
  }

  /**
   * A press of E at a vehicle, for its bonnet: at the front it lifts it onto its stay or drops it shut (the catches' latch, and the bonnet
   * moving, are the feedback); round the side with something for the engine it does nothing, as the prompt says why. True when E was spent.
   */
  pressAtBonnet(unit) {
    const at = this.atBonnet(unit);
    if (bonnetPress(at) === 'toggle') {
      unit.quad.bonnet.toggle();
      this.g.audioHub.useCue('latch');
      return true;
    }
    return !!engineAccess(at.bonnet, at.front, HELD_ACTS[at.held]);
  }

  /** Each frame: you just sat in at the wheel of one with its bonnet up, so the nearest girl who can see shouts it before you drive off (#920). */
  watchBonnet() {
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
