import './workshop.css';
import { jetError, leanStarve, jetTrue, jetText, adviceText } from '../engine/jetting.js';
import { registerTuning } from '../core/tuning.js';
import { FIX_PARTS, PARTS, jetShelfChange } from './spares.js';
import { hasBattery } from '../items/battery.js';
import { airText } from '../vehicle/bleeding.js';
import { canStick } from '../vehicle/stickyStarter.js';
import { seatAccess, bedAccess } from '../vehicle/bonnet.js';
import { pressureWhyNot } from '../farm/shed.js';
import { nextPick, stepHold } from './toolboxPick.js';
import { TOOL_BY_ID } from '../items/toolKit.js';
import { jobSpec, yardFilter } from './handJob.js';
import { BenchJob } from './benchJobs.js';
import { HAND } from './handJob.js';
import { TUNE_WAYS, STOCK_KIND, STOCK_ORDER } from './tuneSteps.js';
import { YARD_REPAIR_JOBS } from './engineYardSteps.js';
import { POD_NAMES, isKitYardKind, kitWhyNot, showSilencer } from './kitYardSteps.js';
import {
  DEFAULT_TUNE_PARAMS,
  TUNE_PARAM_RANGES,
  tuneTarget,
  captureStock,
  stockSettings,
  limits,
  nudge,
  applyTune,
} from '../vehicle/tuneUp.js';

// Holding an adjust key steps again after this delay, then at this interval.
const REPEAT_DELAY = 0.35;
const REPEAT_INTERVAL = 0.09;
const FAST_SAY_AFTER = 1.5; // seconds above the old top speed, with her on the back, before she notices

/** The toolbox's bodges that are the bench's job done by hand where the vehicle stands, left rough until the bench (#1466): by the fault. */
const YARD_BY_HAND = { chain: 'chain', belt: 'newBelt', cable: 'cable' };
/** The jobs by hand that are left rough when the toolbox starts them in the yard (#1459, #1460, #1466); the plug kit's is its own. */
const ROUGH_BY_HAND = ['tyre', 'carb', 'chain', 'newBelt', 'cable'];
const REPAIR_DONE = {
  puncture: 'Put a spare inner tube in and pumped it up: it will do for now',
  plug: 'Reamed the hole, pushed a tyre plug in and pumped it up: it holds, though the bench would do it better',
  belt: 'Swapped in a spare belt: it grips a bit better',
  cable: 'Squirted some oil on the cable: it is freer, but not right',
  carb: 'Gave the carb a clean with what is in the toolbox: better, not perfect',
  mounts: 'Nipped up the engine mount bolts and packed a washer under the worst: it shakes less, but the rubber is still perished',
  chain: 'Put the chain back on the sprocket and gave it a squirt of oil: it still wants adjusting at the bench',
  terminals: 'Took the leads off, scrubbed the posts and clamps bright with the wire brush and smeared them with grease: clean',
};
const REPAIR_NOTHING = {
  puncture: 'Pumped the tyres up: they were fine',
  belt: 'Drive belt looks fine',
  cable: 'Throttle cable runs freely',
  carb: 'Carb is clean',
  mounts: 'Engine mounts look sound',
  chain: 'The chain is on the sprocket and not too slack',
  terminals: 'Scrubbed the battery posts with the wire brush: they were clean already',
};
const SILENCER_OFF = 'Took the silencer off: it will be a lot louder, and a bit stronger';
const SILENCER_ON = 'Put the silencer back on';
const POD_JOB_SECONDS = 3; // fitting or taking off an accessory pod
// The buttons under the rows, in the order W and S reach them after the last row. `hold` ones take a hold on E (`holdSeconds`); `own` ones
// (the air filter, the lift pump) time themselves; the rest are a press. `run` names the method; `kind` is its argument where it has one.
export const ACTIONS = [
  { sel: '.ws-service', run: 'service' }, // a job by hand now (#1614), started with a press
  { sel: '.ws-plugChange', run: 'changePlug' },
  { sel: '.ws-bleed', own: 'bleed' },
  { sel: '.ws-filter', own: 'filter' },
  ...['puncture', 'belt', 'cable', 'carb', 'mounts', 'battery', 'terminals', 'chain', 'tap'].map((kind) => ({ sel: `[data-fix="${kind}"]`, run: 'repair', kind })),
  { sel: '.ws-drain', run: 'drainFuel' }, // each a job by hand now (#1613), started with a press
  { sel: '.ws-water', run: 'drainWater' },
  { sel: '.ws-strip', run: 'stripDown' },
  { sel: '.ws-silencer', run: 'toggleSilencer' },
  { sel: '.ws-reset', run: 'backToStock' },
  { sel: '[data-pod="analogue"]', run: 'startPod', args: ['fit', 'analogue'] },
  { sel: '[data-pod="digital"]', run: 'startPod', args: ['fit', 'digital'] },
  { sel: '.ws-podoff', run: 'startPod', args: ['off'] },
  { sel: '.ws-take', run: 'takeTool' }, // ← and → pick which tool (#517)
];

const rpm = (n) => `${Math.round(n).toLocaleString('en-GB')} rpm`;
const pct = (f) => `${f >= 0 ? '+' : '−'}${Math.round(Math.abs(f) * 100)}%`;
const clicks = (n, word) => `${n} click${n === 1 ? '' : 's'} ${word}`;

// What's on the panel, top to bottom: value(settings, P, unit) is what it's set
// to, stock(stockSettings, stock) what it came with, effect(settings, P, unit) a
// short note of what that does.
export const ROWS = [
  {
    key: 'idle',
    name: 'Idle screw',
    explain:
      "Wind it in for a faster, steadier tickover that copes better from cold, or back it out for a quieter, lazier one. Too low and it'd stall when you brake hard, so it stops at the safe minimum. Wind it right up and the clutch has to be stiffened to stop it creeping.",
    value: (s) => rpm(s.idle),
    stock: (st) => rpm(st.idle),
    effect: () => 'warm idle',
  },
  {
    key: 'mixture',
    petrolOnly: true,
    carbOnly: true,
    name: 'Carb mixture',
    explain:
      'Leaner gives a touch more go and uses less petrol, but it runs hotter, wants more choke from cold and can stumble and miss. Richer is happier from cold, but smokier and thirstier, and right at the end it slowly fouls its plug.',
    value: (s) => (s.mixture === 0 ? 'Middle' : s.mixture < 0 ? clicks(-s.mixture, 'lean') : clicks(s.mixture, 'rich')),
    stock: () => 'middle',
    effect: (s, P, unit) => {
      if (s.mixture === 0) return 'as it came';
      const lean = Math.max(0, -s.mixture);
      const rich = Math.max(0, s.mixture);
      // The pull it gains, less what lean running costs it (see the engine's leanPowerLoss).
      const e = unit.engine.params;
      const floor = unit.quad.params.drivePowerFloor;
      const leanLoss = (1 - floor) * e.leanPowerLoss * P.leanTrim * lean;
      const pull = (1 + P.leanDrive * lean - P.richDrive * rich) * (1 - leanLoss) - 1;
      return `pull ${pct(pull)}, fuel ${pct(P.richFuel * rich - P.leanFuel * lean)}`;
    },
  },
  {
    key: 'jet',
    name: 'Main jet (jet kit)',
    twoStrokeOnly: true,
    explain:
      "A two-stroke breathes thick cold air and thin hot, muggy air, so it wants a bigger jet on a cold day and a smaller one on a hot or damp day. Jetted right for the day it is the cleanest power it makes. Too small on a cold day and it runs hot, scuffs and seizes, the way straight petrol does. Too big and it is sluggish, smoky and fouls its plug. The jet that came with it is right at 12 °C.",
    value: (s) => jetText(s.jet),
    stock: () => 'stock jet',
    effect: (s, P, unit) => {
      const e = unit.engine;
      const p = e.params;
      const day = e.dayTemp;
      const err = jetError(s.jet, day, p, e.bore, e.dayDamp);
      const word = leanStarve(err, p) > 0 ? 'too lean, it will run hot and scuff' : jetTrue(err, p) > 0.85 ? 'spot on for the day' : err < 0 ? 'a bit lean' : 'a bit rich';
      return `${adviceText(day, p, e.bore, e.dayDamp)}: ${word}`;
    },
  },
  {
    key: 'limiter',
    petrolOnly: true,
    name: 'Throttle stop (speed limiter)',
    explain:
      'Farm quads leave the factory with a stop screw so the throttle never opens all the way. Wind it out and it goes faster and revs a bit higher, but it drinks more and everything comes at you quicker over the bumps.',
    value: (s, P) => (s.limiter === 0 ? 'Fitted' : s.limiter >= P.limiterTurns ? 'Taken off' : `Out ${s.limiter} turn${s.limiter === 1 ? '' : 's'}`),
    stock: () => 'fitted',
    effect: (s, P) => (s.limiter === 0 ? 'as it came' : `top speed ${pct(P.limiterSpeed * s.limiter)}, fuel ${pct(P.limiterFuel * s.limiter)}`),
  },
  {
    key: 'revs',
    petrolOnly: true,
    name: 'Rev limiter',
    explain:
      'The ignition cuts out at a set number of revs. Raise it and the engine revs harder (and louder) flat out, but anything over the revs it was built for wears it out faster. Lower it and it is calmer and kinder to itself. The redline on the dash moves with it. It leaves the top speed alone: that is the throttle stop.',
    value: (s, P, unit) => rpm(unit.engine.params.maxRpm),
    stock: (st, stock) => rpm(stock.engine.maxRpm),
    effect: (s, P) => (s.revs === 0 ? 'as it came' : `${pct(s.revs * P.revStep)} revs flat out${s.revs > 0 ? ', wears faster' : ''}`),
  },
  {
    key: 'clutch',
    name: 'Clutch springs',
    explain:
      "Softer springs let the clutch bite sooner, for gentle pull-aways at low revs. Stiffer ones let it rev up before it goes, so it leaps off the line, but the take-up is snatchier. It always bites well above the idle, so it won't creep.",
    value: (s, P, unit) => `Bites at ${rpm(unit.quad.params.clutchEngageRpm)}`,
    stock: (st, stock) => rpm(stock.vehicle.clutchEngageRpm),
    effect: (s) => (s.clutch === 0 ? 'as it came' : s.clutch < 0 ? clicks(-s.clutch, 'softer') : clicks(s.clutch, 'stiffer')),
  },
  {
    key: 'tyres',
    name: 'Tyre pressures',
    explain:
      'Softer tyres grip better in mud and on slopes but squash and bounce about. Harder ones roll easier and feel sharper on the track, but slide about in the wet.',
    // The gauge reads each wheel. The setting levels all four to one pressure, so the readings change as you adjust.
    value: (s, P, unit) => unit.quad.tyres.gauge(unit.quad.faults.tyre, unit.quad.faults.started.puncture ? unit.quad.faults.levels.puncture : 0),
    stock: (st) => `all ${st.tyres.toFixed(1)} psi`,
    effect: (s, P, unit) => {
      const grip = -P.psiGrip * (unit.quad.tyres.meanPsi - P.stockPsi);
      return Math.abs(grip) < 0.005 ? 'about as it should be' : `average grip ${pct(grip)}, ${grip > 0 ? 'bouncier' : 'firmer'}`;
    },
  },
];

/**
 * The toolbox panel: tinkering with a quad that's switched off. Opens over the
 * game with the mouse free (pointer lock released, like the tuning panel), and
 * works from the keyboard or with clicks. Every change goes straight into that
 * quad's params, so you can hear and feel it, and stays for the rest of the game.
 */
export class Workshop {
  constructor(game) {
    this.game = game;
    this.params = { ...DEFAULT_TUNE_PARAMS };
    this.quads = new Map(); // unit -> { stock, settings }
    this.unit = null;
    this.selected = 0; // the picked item: a row (below ROWS.length) or one of the ACTIONS buttons after them
    this.hold = { held: 0, spent: false };
    this.repeat = {};
    this.fastTime = 0;
    this.fastSaid = false;
    registerTuning('Toolbox', this.params, TUNE_PARAM_RANGES);
    this.build();
  }

  get isOpen() {
    return !!this.unit;
  }

  /** The prompt when you look at a quad with the toolbox in your hands. */
  prompt(unit) {
    const e = unit.engine;
    if (e.isRunning || e.state === 'cranking') return { text: `Switch the ${unit.label} off first   ·   K ignition   ·   G put the toolbox down` };
    if (unit.quad.speed > 0.5) return { text: `Wait for the ${unit.label} to stop` };
    if (unit.engine.params.runsOnDiesel && this.game.utvTainted(unit)) return `Get the spanners out on the ${unit.label}: there's petrol in it   ·   G put the toolbox down`;
    return `Get the spanners out on the ${unit.label}   ·   G put the toolbox down`;
  }

  /** This vehicle's stock and settings, snapshotted the first time anything is tuned on it (the panel, or a job by hand, #1470). */
  entryFor(unit) {
    if (!this.quads.has(unit)) {
      // A quad that came with someone's tinkering left in (history.js) opens as it is, with stock the factory settings.
      this.quads.set(unit, unit.leftovers ?? (() => {
        const stock = captureStock(tuneTarget(unit));
        return { stock, settings: stockSettings(stock, this.params) };
      })());
    }
    return this.quads.get(unit);
  }

  /** Opens the panel on this quad, if it's switched off and still. */
  open(unit) {
    const e = unit.engine;
    if (e.isRunning || e.state === 'cranking') {
      this.game.hud.toast('Switch it off first');
      return;
    }
    if (unit.quad.speed > 0.5) return;
    this.entryFor(unit);
    this.unit = unit;
    this.hold = { held: 0, spent: false };
    this.repeat = {};
    this.tookTool = false;
    // The box goes down at your feet and opens on its trays while you work (#517); it comes back into your hands when you close the panel.
    this.setBoxDown = !!this.game.toolbox.held;
    if (this.setBoxDown) this.game.tools.putToolboxDown();
    this.render();
    if (!this.itemShown(this.selected)) this.selected = 0; // the jet row isn't there on a four-stroke
    this.render();
    this.el.style.display = 'flex';
    document.getElementById('overlay')?.classList.add('workshop');
    document.body.classList.add('workshop-open');
    this.game.input.exitPointerLock();
    this.freezePlayer(true);
    for (const c of this.game.companions) c.voice.onTinker?.('open');
  }

  close() {
    if (!this.unit) return;
    this.unit = null;
    this.podJob = null;
    this.filterHeld = 0;
    this.filterKey = false;
    this.bleedKey = false;
    this.bleedButton = false;
    this.bleedHeld = false;
    this.el.style.display = 'none';
    document.getElementById('overlay')?.classList.remove('workshop');
    document.body.classList.remove('workshop-open');
    this.freezePlayer(false);
    const box = this.game.toolbox;
    if (this.tookTool) this.game.toolBoard.standingOpen = true; // the box stays open on the ground until you pick it up
    else if (this.setBoxDown && !box.held && !box.carried && !this.game.handsFull) box.pickUp(this.game.camera);
    this.setBoxDown = false;
    this.game.input.requestPointerLock();
  }

  freezePlayer(frozen) {
    this.game.player.lookEnabled = !frozen;
    this.game.player.moveEnabled = !frozen;
  }

  /** This quad's settings so far (stock if you've not touched it). */
  settingsFor(unit) {
    return this.quads.get(unit)?.settings ?? null;
  }

  /** Changes one setting by a click; returns whether anything changed. */
  adjust(key, direction) {
    // Done by hand on its part where the vehicle has a job for it (#1470): the panel shuts and the job starts.
    const byHand = Object.keys(TUNE_WAYS).find((k) => TUNE_WAYS[k].key === key && TUNE_WAYS[k].dir === direction && this.game.bench?.hand?.tuneSpec(this.unit, k));
    if (byHand) return this.startTune(byHand);
    if (this.lacks(`row:${key}`)) return false;
    if (key === 'tyres' && this.pressureWhyNot(this.unit)) {
      this.game.hud.toast(this.pressureWhyNot(this.unit));
      return false;
    }
    const q = this.quads.get(this.unit);
    const next = nudge(q.settings, key, direction, q.stock, this.params);
    if (Object.keys(next).every((k) => next[k] === q.settings[k])) return false;
    const shelf = key === 'jet' ? jetShelfChange(q.settings.jet, next.jet) : null;
    if (shelf === 'take' && !this.game.spares.has('jet')) {
      this.game.hud.toast('There is no spare main jet on the shelf: order one from the parts rack in the barn');
      return false;
    }
    if (shelf === 'take') this.game.spares.take('jet');
    else if (shelf === 'give') this.game.spares.give('jet');
    const raisedLimiter = key === 'limiter' && next.limiter > q.settings.limiter;
    this.apply(next);
    let kind = raisedLimiter ? 'limiter' : 'adjust';
    if (key === 'jet') {
      const p = this.unit.engine.params;
      const err = jetError(p.jet, this.unit.engine.dayTemp, p, this.unit.engine.bore, this.unit.engine.dayDamp);
      if (leanStarve(err, p) > 0) kind = 'jetLean';
      else if (jetTrue(err, p) > 0.85) kind = 'jetRight';
    }
    for (const c of this.game.companions) c.voice.onTinker?.(kind);
    return true;
  }

  /** A service: new plug, clean filter, carb tickled over. Clears the wear and leaves it running as sweetly as this quad can. */
  service() {
    const unit = this.unit;
    if (unit && this.byHand('yardService')) return; // the plug, the oil and the checks by hand on the vehicle (#1614)
    if (!unit || this.isServiced(unit) || this.lacks('act:service')) return;
    if (!this.game.spares.take('plug')) {
      this.game.hud.toast('A service wants a new spark plug and there is none on the shelf: order one from the parts rack in the barn');
      return;
    }
    unit.engine.wear = 0;
    unit.engine.silencerBlown = 0;
    const best = unit.spec.roughnessRange?.[0];
    if (best !== undefined) unit.engine.params.baseRoughness = Math.min(unit.engine.params.baseRoughness, best);
    // A diesel can't go on the bench, so its service is the oil change too (a quad's oil is topped up at the dipstick or done at the bench).
    if (unit.engine.params.runsOnDiesel) unit.quad.sump?.fill();
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** The job spec for changing this vehicle's plug by hand, or null when it has none (a diesel). */
  plugSpec(unit) {
    return jobSpec(unit?.model, 'plug');
  }

  /**
   * The plug changed by hand out here in the yard (#1458): the panel shuts, the toolbox stays open at your feet, and the job is done on the
   * vehicle itself with the box's tools, as it is at the bench (handJobHost.js), the old plug going in your pocket. A new plug off the
   * shelf is as good fitted here as at the bench, so it isn't left rough.
   */
  changePlug() {
    const unit = this.unit;
    const spec = this.plugSpec(unit);
    const bench = this.game.bench;
    if (!unit || !spec || !bench?.hand || this.lacks('act:plugChange')) return;
    const need = spec.rounds?.length ?? 1; // a car's four plugs, one for each
    if (this.game.spares.count('plug') < need) {
      this.game.hud.toast(need > 1 ? `It wants ${need} new spark plugs and the shelf hasn't got them: order some from the parts rack in the barn` : 'There is no new spark plug on the shelf: order one from the parts rack in the barn');
      return;
    }
    this.tookTool = true; // the box stays open on the ground for its plug spanner
    this.close();
    bench.hand.start(unit, new BenchJob('plug', bench.params, this.game.spares), spec, { yard: true });
    bench.say('jobStart', 'plug');
  }

  /**
   * Holding the key (or button) works the lift pump's priming lever on a diesel with air in its line (bleeding.js): a few seconds' hold,
   * and what's done stays done if you let go. It needs fuel in the tank to push, and says so if there is none.
   */
  bleedLever(dt) {
    const unit = this.unit;
    const q = unit?.quad;
    if (!q) return;
    const pumping = !!(q?.canAirLock && q.fuel.airLock > 0 && this.bleedKey && !this.podJob);
    if (pumping && !q.bleed(dt)) {
      if (!this.bleedWarned) this.game.hud.toast('Nothing in the tank to push through: put some red diesel in first');
      this.bleedWarned = true;
    } else if (!pumping) this.bleedWarned = false;
    if (pumping !== this.bleedHeld) {
      this.bleedHeld = pumping;
      if (!pumping && q.fuel.airLock <= 0) {
        this.game.hud.toast('Bled: fuel right through to the injectors');
        for (const c of this.game.companions) c.voice.onTinker?.('service');
      }
    }
    if (pumping) this.render();
  }

  /**
   * Holding the key (or button) cleans the air filter: a few seconds' hold, which starts again if you let go. It
   * says so while you do, and only a filter that has anything in it takes the time.
   */
  cleanFilter(dt) {
    const unit = this.unit;
    const filter = unit?.quad.filter;
    if (!filter || !this.filterKey || filter.isClean || this.podJob || seatAccess(unit.quad.liftSeat, 'filter') || bedAccess(unit.quad.tipBed, 'filter')) { // the air box is under a quad's seat (#922), the Yak's under its bed (#924)
      if (this.filterHeld > 0) {
        this.filterHeld = 0;
        if (unit) this.render();
      }
      return;
    }
    this.filterHeld += dt;
    if (this.filterHeld >= filter.p.cleanSeconds) {
      this.filterHeld = 0;
      filter.clean();
      this.filterButton = false;
      this.game.hud.toast('Air filter cleaned out');
      for (const c of this.game.companions) c.voice.onTinker?.('service');
    }
    this.render();
  }

  /** Empties the tank and carb, for fuel that's gone wrong (red diesel). The fuel is lost; the engine's soak goes with it. */
  drainFuel() {
    const unit = this.unit;
    if (unit && this.byHand('pumpOut')) return; // pumped out by hand at the tank cap, the bowl drained (#1613)
    if (!unit || !this.canDrain(unit) || this.lacks('act:drain')) return;
    const lost = unit.quad.drainFuel();
    if (this.isDiesel) {
      this.game.hud.toast(`Tank drained: ${lost.toFixed(1)} L gone. It needs red diesel`);
    } else this.game.hud.toast(`Tank and carb drained: ${lost.toFixed(1)} L gone`);
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** Opens the drain on the sediment bowl under the fuel tap: the water runs out of the bowl, the tank's bottom and the carb. */
  drainWater() {
    const unit = this.unit;
    if (unit && this.byHand('water')) return; // drained by hand at the sediment bowl (#1613)
    if (!unit || !this.canDrainWater(unit)) return;
    const lost = unit.quad.fuel.drainSediment();
    this.game.hud.toast(`Drained at the tap: the water has run out with ${lost.toFixed(1)} L of fuel`);
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  // The fuel and air by hand (#1613) ------------------------------------------------------------------------------------

  /** Why fuel or air job `kind` has nothing to do on `unit`, or null: the buttons' own tests, which the bench's menu keeps to as well. */
  fuelWhyNot(unit, kind) {
    const q = unit.quad;
    if (kind === 'bleed') return !q.canAirLock ? 'It has no lift pump to bleed' : q.fuel.airLock <= 0 ? 'There is no air in the line to bleed' : null;
    if (kind === 'pumpOut') return this.canDrain(unit) ? null : 'There is nothing wrong in the tank to pump out';
    if (kind === 'water') return q.fuel.params.noTap || unit.engine.params.runsOnDiesel ? 'It has no sediment bowl' : q.fuel.hasWater ? null : 'There is no water in the sediment bowl';
    if (kind === 'filter') return q.filter?.isClean ? 'The air filter is clean' : (seatAccess(q.liftSeat, 'filter') ?? bedAccess(q.tipBed, 'filter') ?? null);
    return null;
  }

  /**
   * Why engine job `kind` (#1614) can't start on `unit`, or null: a service it doesn't need or a plug the shelf hasn't got, an engine seized
   * solid (the bench's job) or with nothing nipped up. The mounts, the terminals and the starter always go, as the buttons always did, so
   * they don't give a fault away.
   */
  engineWhyNot(unit, kind) {
    const e = unit.engine;
    if (kind === 'yardService') {
      if (this.isServiced(unit)) return 'It has had its service: it is running as sweet as it will';
      const need = e.params.runsOnDiesel ? 0 : (this.plugSpec(unit)?.rounds?.length ?? 1);
      if (this.game.spares.count('plug') < need) return need > 1 ? `It wants ${need} new spark plugs and the shelf hasn't got them: order some from the parts rack in the barn` : 'A service wants a new spark plug and there is none on the shelf: order one from the parts rack in the barn';
    }
    if (kind === 'stripDown') {
      if (e.seized) return 'It is seized solid: the barrel has to come off at the bench, and it wants a new piston and rings';
      if ((e.scuff ?? 0) < 0.05) return 'It turns over freely: there is nothing nipped up to strip down';
    }
    return null;
  }

  /**
   * Starts fuel, air or engine job `kind` by hand where the vehicle stands (#1613, #1614), as the plug change does: the panel shuts and the
   * box stays open at your feet. The air filter is the bench's job with no parts washer or filter oil, so it is knocked out and left rough
   * until the bench. Its tools have to be in the box. False when the vehicle has no spec for it, so the panel's own way does it; true when
   * it is dealt with.
   */
  byHand(kind) {
    const unit = this.unit;
    const bench = this.game.bench;
    if (!unit || !bench?.hand) return false;
    const base = kind === 'filter' ? jobSpec(unit.model, 'filter') : bench.hand.specFor(unit, kind);
    if (!base) return false;
    const spec = kind === 'filter' ? yardFilter(base) : base;
    const kit = isKitYardKind(kind) ? kitWhyNot(kind, unit, this.game.podRack) : null; // the silencer and the pods (#1615)
    const why = this.fuelWhyNot(unit, kind) ?? this.engineWhyNot(unit, kind) ?? kit ?? this.boxWhyNot(spec);
    if (why) {
      this.game.hud.toast(why, 3);
      return true;
    }
    const job = new BenchJob(kind, bench.params, this.game.spares);
    if (kind === 'filter') job.rough = true;
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    bench.hand.start(unit, job, spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /** Worth opening the tap's drain: there's water in the sediment bowl, the tank or the carb. The diesels have no tap or bowl. */
  canDrainWater(unit) {
    return !unit.quad.fuel.params.noTap && !unit.engine.params.runsOnDiesel && unit.quad.fuel.hasWater;
  }

  /** Worth draining: there's diesel in a petrol quad's fuel or its engine is soaked with it, or petrol in a diesel's. */
  canDrain(unit) {
    if (unit.engine.params.runsOnDiesel) return this.game.utvTainted(unit); // red diesel is its fuel: it's petrol in the tank that's wrong
    return unit.quad.fuel.diesel > 0.005 || unit.quad.fuel.bowlDiesel > 0.005 || unit.engine.dieselSoak > 0.005;
  }

  /** Strip a nipped-up engine down and free it (top the oil up first, or it goes again). A seized one is a job for the bench (`topEnd`). */
  stripDown() {
    const unit = this.unit;
    if (unit && this.byHand('stripDown')) return; // the head and barrel off by hand on a two-stroke (#1614)
    if (!unit || this.lacks('act:strip')) return;
    if (unit.engine.seized) {
      this.game.hud.toast('It is seized solid: the barrel has to come off at the bench, and it wants a new piston and rings');
      return;
    }
    if (!unit.engine.freeSeized()) return;
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /**
   * The quick jobs for faults that develop. Each does its job if there is one, and says so either way, so it doesn't give a fault away.
   * In the yard it's only a rough fix (the fault stays, mildly); the barn bench does it properly.
   */
  repair(kind) {
    const unit = this.unit;
    if (!unit || !this.repairShown(kind)) return;
    if (kind === 'battery' && !this.lacks('act:battery') && this.batteryByHand(unit)) return; // the seat off is its first step (#1468)
    if (YARD_REPAIR_JOBS[kind] && this.byHand(YARD_REPAIR_JOBS[kind])) return; // the mounts, the terminals and the starter by hand on their parts (#1614)
    const seat = seatAccess(unit.quad.liftSeat, kind); // the battery and its terminals are under a quad's seat (#922)
    if (seat) return void this.game.hud.toast(seat);
    const f = unit.quad.faults;
    const plug = kind === 'puncture' && f.started.puncture && f.caps.puncture >= 1 && this.game.spares.has('strip'); // a plug wants only the pump
    if (this.lacks(plug ? 'act:plug' : `act:${kind}`)) return;
    if (kind === 'battery') return this.battery(unit);
    if (kind === 'tap') return this.tapStarter(unit);
    if (plug) return this.patchByHand(unit, 'plugTyre');
    const part = FIX_PARTS[kind];
    if (part && f.started[kind] && f.caps[kind] >= 1 && !this.game.spares.has(part)) {
      // Something to fix and nothing on the shelf to fix it with.
      this.game.hud.toast(`There is no spare ${PARTS[part].one} on the shelf: order one from the parts rack in the barn`);
      return;
    }
    if (kind === 'puncture' && f.started.puncture && this.patchByHand(unit, 'tyre')) return; // a spare tube, put in by hand (#1459)
    if (kind === 'carb' && f.started.carb && this.carbByHand(unit)) return; // the carb cleaned by hand, left rough until the bench (#1460)
    if (YARD_BY_HAND[kind] && f.started[kind] && this.patchByHand(unit, YARD_BY_HAND[kind])) return; // the drive's bodges by hand, left rough (#1466)
    const noAir = kind === 'puncture' && this.pressureWhyNot(unit);
    if (kind === 'puncture' && !noAir) this.levelTyres(unit); // pumping up is pumping up, whether or not there was a puncture
    const done = unit.quad.faults.fix(kind, { rough: true });
    if (done && part) this.game.spares.take(part);
    this.game.hud.toast(done ? (noAir ? `${REPAIR_DONE[kind]}. It needs air from the compressor, though` : REPAIR_DONE[kind]) : REPAIR_NOTHING[kind]);
    if (done) for (const c of this.game.companions) c.voice.onTinker?.('service');
    this.render(); // the pump's readings changed
  }

  /** A rap on the starter motor with the spanner: frees worn brushes if they are stuck, and says so either way (it doesn't give the fault away). */
  tapStarter(unit) {
    const was = this.game.tapStarter(unit);
    this.game.hud.toast(was ? 'Gave the starter a tap with the spanner: it turns over now' : 'Tapped the starter with the spanner: nothing was stuck');
    for (const c of this.game.companions) c.voice.onTinker?.('service');
    this.render();
  }

  /**
   * A punctured tyre seen to by hand where it stands (#1459), as the plug change is (changePlug): `plugTyre`, a tyre plug from the kit in
   * the toolbox pushed into the hole with no wheel off, which leaves the puncture milder than a spare tube and its pump brings just that
   * tyre up (finishJob); or `tyre`, the wheel off and a spare tube in, left rough until the bench. False when the job can't be done by hand here.
   */
  patchByHand(unit, kind) {
    const bench = this.game.bench;
    const spec = bench?.hand?.specFor(unit, kind);
    if (!spec) return false;
    const job = new BenchJob(kind, bench.params, this.game.spares);
    if (ROUGH_BY_HAND.includes(kind)) job.rough = true;
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    bench.hand.start(unit, job, spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /**
   * The carb cleaned by hand where it stands (#1460): the same steps as at the bench, left rough until the bench, as the toolbox's clean
   * always was. Its float bowl's screws want the cross-head screwdriver, which lives on the tool board: without it in the box, it says so.
   * False when the vehicle has no carb job by hand.
   */
  carbByHand(unit) {
    if (!this.game.bench?.hand?.specFor(unit, 'carb')) return false;
    const kit = this.game.toolBoard?.kit;
    if (kit && !kit.toHand(false).has('crossScrewdriver')) {
      this.game.hud.toast("The float bowl's screws want the cross-head screwdriver: fetch it from the tool board and put it in the box", 3);
      return true;
    }
    return this.patchByHand(unit, 'carb');
  }

  /**
   * The battery out or in by hand where the vehicle stands (#1468), the same steps as the bench's: the seat off or the bonnet up, the
   * terminals and the hold-down with the 10 mm spanner, and out it comes into your hands; or the one you have brought over, lying by it or
   * in your hands, lowered in and done up. False when the vehicle has no job by hand for it, and the old quick job does it.
   */
  batteryByHand(unit) {
    const g = this.game;
    const kind = unit.engine.batteryOut ? 'chargeOff' : 'chargeOn';
    if (!g.bench?.hand?.specFor(unit, kind)) return false;
    if (kind === 'chargeOff') {
      const b = g.batteries.get(unit.id);
      const held = g.power.heldBattery?.()?.unitId === unit.id;
      if (!held && (!b || b.where !== 'loose' || b.worldPosition().distanceTo(unit.quad.position) > g.charger.params.fitRange)) {
        g.hud.toast(b?.where === 'charger' ? 'Its battery is on the charger in the barn' : `Bring the ${unit.label} battery over to fit it`);
        return true;
      }
    }
    return this.patchByHand(unit, kind);
  }

  /**
   * The battery: out, it stands on the ground at your feet (your hands have the toolbox) for you to pick up and carry; with it
   * lying within `fitRange` of the vehicle, the same key fits it back. The bench job does the same with the spanners.
   */
  battery(unit) {
    const g = this.game;
    const e = unit.engine;
    if (!e.batteryOut) {
      const b = g.power.batteryOf(unit);
      const p = g.player.position;
      const yaw = g.player.yaw;
      b.putDown({ x: p.x - Math.sin(yaw) * 0.7, z: p.z - Math.cos(yaw) * 0.7 }, yaw);
      g.hud.toast(`The ${unit.label} battery is out and standing by your feet: it is dead until it goes back`);
    } else {
      const b = g.batteries.get(unit.id);
      if (!b || b.where !== 'loose' || b.worldPosition().distanceTo(unit.quad.position) > g.charger.params.fitRange) {
        g.hud.toast(b?.where === 'charger' ? 'Its battery is on the charger in the barn' : `Bring the ${unit.label} battery over to fit it`);
        return;
      }
      g.power.batteryIn(unit);
      g.hud.toast(e.battery >= 0.9 ? `The ${unit.label} battery is back in, fully charged` : `The ${unit.label} battery is back in, though it is not fully charged`);
    }
    for (const c of g.companions) c.voice.onTinker?.('service');
    this.render();
  }

  /** Whether a quick job is on the panel: only for a part the vehicle has (faultKindsFor: no carb on a diesel or an injected engine, no belt behind a gearbox). */
  repairShown(kind) {
    if (kind === 'battery' || kind === 'terminals') return hasBattery(this.unit);
    if (kind === 'tap') return canStick(this.unit?.engine.params ?? {});
    if (kind === 'carb' || kind === 'chain' || kind === 'belt') return !!this.unit?.quad.faults.canHave(kind);
    return true;
  }

  /** Why the pressures can't be changed from the toolbox, or null if they can (farm/shed.js): they are set at the barn's compressor. */
  pressureWhyNot(unit) {
    const g = this.game;
    return pressureWhyNot(g.shed, g.farm.day, g.world.layout.shed.compressor, unit.quad.position.x, unit.quad.position.z, g.shedParams.hoseReach);
  }

  /** Pumps (or lets down) all four tyres to the pressure the toolbox is set to. */
  levelTyres(unit) {
    const q = this.quads.get(unit);
    unit.quad.tyres.level(q?.settings.tyres ?? this.params.stockPsi);
    unit.quad.physics.applyParams();
  }

  /** The pump: lets one tyre down or tops it up by a step, whatever the toolbox's all-four setting says. */
  pumpWheel(i, dir) {
    const unit = this.unit;
    if (unit && this.game.bench?.hand?.tuneSpec(unit, dir > 0 ? 'tyresUp' : 'tyresDown')) return this.startTune(dir > 0 ? 'tyresUp' : 'tyresDown'); // by hand at each valve (#1470)
    if (!unit || this.lacks('row:tyres')) return;
    const why = this.pressureWhyNot(unit);
    if (why) {
      this.game.hud.toast(why);
      return;
    }
    const t = unit.quad.tyres;
    t.pump(i, dir * t.P.pumpStep);
    unit.quad.physics.applyParams();
    this.render();
  }

  /** The pump's rows: a gauge reading per real wheel with a bleed and a pump button. */
  renderPump(unit) {
    const t = unit.quad.tyres;
    const f = unit.quad.faults;
    const reading = t.reading(f.tyre, f.started.puncture ? f.levels.puncture : 0);
    const why = this.pressureWhyNot(unit);
    this.pumpEl.innerHTML = `<div class="ws-pumphead">${why ? 'Tyre gauge' : 'Tyre gauge and compressor'}</div>${why ? `<div class="ws-tread low">${why}</div>` : ''}${t.realWheels
      .map(
        (w) => `<div class="ws-wheel${t.rimLevel(w.i) > 0 ? ' low' : ''}"><span class="ws-wname">${w.name}</span>
          <button type="button" data-wheel="${w.i}" data-dir="-1" aria-label="Let some out"${why || t.psi[w.i] <= t.P.ventMinPsi ? ' disabled' : ''}>−</button>
          <span class="ws-wpsi">${reading[w.i].toFixed(1)} psi</span>
          <button type="button" data-wheel="${w.i}" data-dir="1" aria-label="Pump up"${why || t.psi[w.i] >= t.P.maxPsi ? ' disabled' : ''}>+</button></div>`,
      )
      .join('')}<div class="ws-tread${t.tread.front < 0.3 || t.tread.rear < 0.3 ? ' low' : ''}">Tread: ${t.treadText()}</div>`;
  }

  /** Takes the silencer off, or puts it back. */
  toggleSilencer() {
    const unit = this.unit;
    if (unit && this.byHand(unit.engine.silencerOff ? 'silencerOn' : 'silencerOff')) return; // its bolts on the 10 mm spanner, by hand (#1615)
    if (!unit || this.isDiesel || this.lacks('act:silencer')) return;
    unit.engine.silencerOff = !unit.engine.silencerOff;
    showSilencer(unit.quad.model, !unit.engine.silencerOff, this.game.world?.farDetail);
    this.game.hud.toast(unit.engine.silencerOff ? SILENCER_OFF : SILENCER_ON);
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.(unit.engine.silencerOff ? 'silencerOff' : 'silencerOn');
  }

  /** Starts fitting a pod from the toolbox to this quad, or taking its pod off. Each takes a few seconds. */
  startPod(action, kind) {
    const unit = this.unit;
    const rack = this.game.podRack;
    if (unit && this.byHand(action === 'fit' ? (kind === 'digital' ? 'podDigital' : 'podAnalogue') : 'podOff')) return; // its clamp on the bars, by hand (#1615)
    if (!unit || !rack || this.podJob || !this.canPod || this.lacks('act:pod')) return; // the pods fit the quads and the tractor
    if (action === 'fit') {
      if (rack.podOn(unit.id)) return this.game.hud.toast(`There's already a ${POD_NAMES[rack.podOn(unit.id)]} on it`);
      if (!rack.inToolbox(kind)) return this.game.hud.toast(`The ${POD_NAMES[kind]} is on another quad`);
      if (!unit.quad.model.userData.podMount) return this.game.hud.toast("Nowhere to mount it on this one");
    } else {
      kind = rack.podOn(unit.id);
      if (!kind) return this.game.hud.toast('There is no pod on it');
    }
    this.podJob = { action, kind, unit, t: 0 };
    this.render();
  }

  finishPod() {
    const { action, kind, unit } = this.podJob;
    const rack = this.game.podRack;
    this.podJob = null;
    if (action === 'fit' && rack.fit(kind, unit.id)) {
      unit.quad.fitPod(this.game.pods[kind]);
      this.game.hud.toast(`The ${POD_NAMES[kind]} is fitted`);
    } else if (action === 'off' && rack.takeOff(unit.id)) {
      unit.quad.removePod();
      this.game.hud.toast(`The ${POD_NAMES[kind]} is off and back in the toolbox`);
    }
    this.render();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  isServiced(unit) {
    const best = unit.spec.roughnessRange?.[0] ?? unit.engine.params.baseRoughness;
    if (unit.engine.params.runsOnDiesel && unit.quad.sump && unit.quad.sump.level < 0.995) return false;
    return unit.engine.wear < 0.005 && unit.engine.silencerBlown < 0.005 && unit.engine.params.baseRoughness <= best + 0.001;
  }

  backToStock() {
    const q = this.quads.get(this.unit);
    const e = this.unit.engine;
    if ((!this.offStock(this.unit).length && !e.silencerOff) || this.lacks('act:reset')) return;
    // By hand, a setting at a time on its part (#1470); the silencer goes back on here at once, though it is a job of its own by hand too (#1615).
    const spec = this.game.bench?.hand?.tuneSpec(this.unit, STOCK_KIND);
    const why = spec && (this.tuneWhyNot(this.unit, STOCK_KIND) ?? this.boxWhyNot(spec));
    if (why) return this.game.hud.toast(why, 3); // nothing changed, the silencer included, until it can start
    if (spec) {
      if (e.silencerOff) {
        e.silencerOff = false;
        showSilencer(this.unit.quad.model, true, this.game.world?.farDetail);
        this.game.hud.toast(SILENCER_ON);
      }
      this.startTune(STOCK_KIND);
      return;
    }
    e.silencerOff = false;
    showSilencer(this.unit.quad.model, true, this.game.world?.farDetail);
    if (q.settings.jet !== 0) this.game.spares.give('jet'); // the stock jet goes back in, the other comes out
    const stock = stockSettings(q.stock, this.params);
    if (this.pressureWhyNot(this.unit)) stock.tyres = q.settings.tyres; // no air to put them back to stock with
    this.apply(stock);
    if (!this.pressureWhyNot(this.unit)) this.levelTyres(this.unit);
    for (const c of this.game.companions) c.voice.onTinker?.('stock');
  }

  apply(settings, unit = this.unit) {
    const q = this.quads.get(unit);
    const before = q.settings.tyres;
    q.settings = applyTune(tuneTarget(unit), q.stock, settings, this.params);
    if (q.settings.tyres !== before) this.levelTyres(unit); // moving the setting pumps all four to it, which levels them out
    unit.quad.physics.applyParams();
    unit.idleRpm = q.settings.idle;
    if (this.unit) this.render();
  }

  // The adjustments by hand (#1470) ----------------------------------------------------------------------------------

  /** Why tuning job `kind` can't be done on `unit` here, or null: the tyres want the compressor's line to reach. */
  tuneWhyNot(unit, kind) {
    const off = this.offStock(unit);
    if (kind === STOCK_KIND && !off.length) return 'It is as it came already';
    const air = TUNE_WAYS[kind]?.key === 'tyres' || (kind === STOCK_KIND && off.includes('tyres'));
    return air ? this.pressureWhyNot(unit) : null;
  }

  /** The settings `unit` has off stock, in the order back to stock puts them back: what its job's steps are. */
  offStock(unit) {
    const q = this.quads.get(unit);
    if (!q) return [];
    const stock = stockSettings(q.stock, this.params);
    // A tyre aired or let down by hand at its valve counts, though the all-four setting hasn't moved.
    return STOCK_ORDER.filter((k) => q.settings[k] !== stock[k] || (k === 'tyres' && q.tyresByHand));
  }

  /**
   * Starts tuning job `kind` by hand on the panel's vehicle, out in the yard (#1470): the panel shuts and the box stays open at your feet,
   * as the plug change does. Its tools have to be in the box, the compressor in reach for the tyres. True when it is dealt with.
   */
  startTune(kind) {
    const unit = this.unit;
    const bench = this.game.bench;
    const spec = bench?.hand?.tuneSpec(unit, kind);
    if (!unit || !spec) return false;
    const why = this.tuneWhyNot(unit, kind) ?? this.boxWhyNot(spec);
    if (why) {
      this.game.hud.toast(why, 3);
      return true;
    }
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    bench.hand.start(unit, new BenchJob(kind, bench.params, this.game.spares), spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /** Which tool a job by hand wants that isn't in the box, said; null when the box has them all (out here only the box is to hand). */
  boxWhyNot(spec) {
    const kit = this.game.toolBoard?.kit;
    if (!kit) return null;
    const box = kit.toHand(false);
    const want = [...new Set(Object.values(spec.steps).map((a) => a?.with).filter((w) => w && w !== HAND))];
    const missing = want.find((id) => !box.has(id));
    return missing ? `It wants the ${TOOL_BY_ID[missing].name}: fetch it from the tool board and put it in the box` : null;
  }

  /**
   * What moves a tuning job's setting on `unit` as its turn step clicks round (#1470, benchJobs.js BenchJob): `click` a click its way,
   * saying 'moved', 'stop' at the end of its travel (held on, it is forced) or 'end' where there is no harm in going on; `reading` the
   * setting as the guide shows it; `done` what the job left, said at the end, with the girls' reaction to it.
   */
  turnerFor(unit, kind) {
    const q = this.entryFor(unit);
    const way = TUNE_WAYS[kind];
    const before = { ...q.settings };
    const turner = {
      clicked: false, // whether anything moved, for the girls' word at the end
      click: (step) => {
        const r = this.tuneClick(unit, way, step);
        if (r === 'moved') turner.clicked = true;
        return r;
      },
      reading: (step) => this.tuneReading(unit, way?.key, step),
      done: (job) => this.tuneDone(unit, kind, before, job, turner.clicked),
    };
    return turner;
  }

  /** The tyre index a tyre job's step (its wheel, 'fl') is on, or -1. */
  wheelIndex(unit, step) {
    return (unit.quad.layout?.wheels ?? []).findIndex((w) => w.name === `wheel_${step}`);
  }

  /** One click of a setting (`way`: its key and direction) on `unit`. */
  tuneClick(unit, way, step) {
    const q = this.entryFor(unit);
    if (way.key === 'tyres') {
      const t = unit.quad.tyres;
      const i = this.wheelIndex(unit, step);
      if (i < 0) return 'end';
      if (way.dir > 0 && t.psi[i] >= t.P.maxPsi - 1e-6) return 'stop'; // blown up past what it is rated for, held on
      if (way.dir < 0 && t.psi[i] <= t.P.ventMinPsi + 1e-6) return 'end';
      t.pump(i, way.dir * t.P.pumpStep);
      unit.quad.physics.applyParams();
      q.tyresByHand = true; // back to stock levels them again
      return 'moved';
    }
    const next = nudge(q.settings, way.key, way.dir, q.stock, this.params);
    // A jet or a spring there is no more of in the kit is the end of it, no harm done; a screw or a dial wound on past its end is forced.
    const soft = way.key === 'jet' || way.key === 'clutch';
    if (next[way.key] === q.settings[way.key]) return soft ? 'end' : 'stop';
    const shelf = way.key === 'jet' ? jetShelfChange(q.settings.jet, next.jet) : null;
    if (shelf === 'take' && !this.game.spares.has('jet')) {
      this.game.hud.toast('There is no spare main jet on the shelf: order one from the parts rack in the barn');
      return 'end';
    }
    if (shelf === 'take') this.game.spares.take('jet');
    else if (shelf === 'give') this.game.spares.give('jet');
    this.apply(next, unit);
    return 'moved';
  }

  /** What the guide reads out on a turn step: the setting as it is now, as the panel's row says it (a tyre's own gauge). */
  tuneReading(unit, key, step) {
    if (key === 'tyres') {
      const i = this.wheelIndex(unit, step);
      return i < 0 ? '' : `The gauge: ${unit.quad.tyres.psi[i].toFixed(1)} psi`;
    }
    const row = ROWS.find((r) => r.key === key);
    const q = this.entryFor(unit);
    return row ? `${row.name}: ${row.value(q.settings, this.params, unit)}` : '';
  }

  /** A tuning job finished: what it left, and the girls' word on it, as the panel's adjustments had (onTinker). */
  tuneDone(unit, kind, before, job, clicked = true) {
    const q = this.entryFor(unit);
    if (kind === STOCK_KIND) {
      for (const c of this.game.companions) c.voice.onTinker?.('stock');
      return job?.botched ? 'Back to stock, near enough' : 'Back to stock: it is as it came';
    }
    const { key } = TUNE_WAYS[kind];
    let say = key === 'limiter' && q.settings.limiter > before.limiter ? 'limiter' : 'adjust';
    if (key === 'jet') {
      const p = unit.engine.params;
      const err = jetError(p.jet, unit.engine.dayTemp, p, unit.engine.bore, unit.engine.dayDamp);
      if (leanStarve(err, p) > 0) say = 'jetLean';
      else if (jetTrue(err, p) > 0.85) say = 'jetRight';
    }
    const moved = key === 'tyres' ? clicked : q.settings[key] !== before[key];
    if (moved) for (const c of this.game.companions) c.voice.onTinker?.(say);
    if (key === 'tyres') return `The tyres: ${unit.quad.tyres.realWheels.map((w) => `${unit.quad.tyres.psi[w.i].toFixed(1)}`).join(', ')} psi`;
    const row = ROWS.find((r) => r.key === key);
    return moved ? `${row.name}: ${row.value(q.settings, this.params, unit)}` : `${row.name}: left as it was`;
  }

  /** Back to stock by hand (#1470): setting `key` put back as it came on `unit`, exactly, from the snapshot; the stock jet back on the shelf's terms. */
  resetOne(unit, key) {
    const q = this.quads.get(unit);
    if (!q || !STOCK_ORDER.includes(key) || !this.offStock(unit).includes(key)) return; // never levels tyres that weren't moved
    const stock = stockSettings(q.stock, this.params);
    if (key === 'jet' && q.settings.jet !== 0) this.game.spares.give('jet'); // the stock jet goes back in, the other comes out
    if (key === 'tyres') {
      this.apply({ ...q.settings, tyres: stock.tyres }, unit);
      this.levelTyres(unit);
      q.tyresByHand = false;
      return;
    }
    this.apply({ ...q.settings, [key]: stock[key] }, unit);
  }

  /** Keyboard while the panel is open (the mouse works through the buttons). */
  handleInput(input) {
    if (!this.unit) return;
    this.freezePlayer(true);
    input.takeWheelSteps();
    const pressed = (...codes) => codes.some((c) => input.wasPressed(c));
    if (pressed('KeyB', 'Escape')) {
      this.close();
      return;
    }
    for (let i = 0; i < ROWS.length; i++) {
      if (pressed(`Digit${i + 1}`, `Numpad${i + 1}`)) this.select(i);
    }
    if (pressed('ArrowUp', 'KeyW')) this.select(this.nextItem(-1));
    if (pressed('ArrowDown', 'KeyS')) this.select(this.nextItem(1));
    this.pressPicked(input);
    const row = ROWS[this.selected];
    if (ACTIONS[this.selected - ROWS.length]?.run === 'takeTool') {
      if (pressed('ArrowLeft')) this.pickTool(-1);
      if (pressed('ArrowRight')) this.pickTool(1);
    }
    if (!row) return;
    if (this.repeatKey(input, ['ArrowLeft'])) this.adjust(row.key, -1);
    if (this.repeatKey(input, ['ArrowRight'])) this.adjust(row.key, 1);
  }

  // The tools in the box (#517) ---------------------------------------------------------------------------------

  /** The tools in the box, in the kit's order. */
  get boxTools() {
    return this.game.toolBoard?.inBox() ?? [];
  }

  /** ← or → on the take-out button: the next tool in the box. */
  pickTool(direction) {
    const n = this.boxTools.length;
    if (!n) return;
    this.toolPick = ((this.toolPick ?? 0) + direction + n) % n;
    this.render();
  }

  /** Takes the picked tool out of the box into your hands: the panel closes, and the box stays open at your feet. */
  takeTool() {
    const tools = this.boxTools;
    const id = tools[Math.min(this.toolPick ?? 0, tools.length - 1)];
    if (!id || !this.game.toolBoard.takeOut(id)) return;
    this.tookTool = true;
    this.game.audioHub?.useCue('pickUp');
    this.close();
  }

  /** Says which tool a job wants that isn't in the box, and true, or false when they are all there (#517, items/toolKit.js PANEL_TOOLS). */
  lacks(job) {
    const why = this.game.toolBoard?.panelWhyNot(job);
    if (why) this.game.hud.toast(why, 3);
    return !!why;
  }

  /** Whether the box has what a job wants, without saying anything. */
  hasTools(job) {
    return !this.game.toolBoard?.panelWhyNot(job);
  }

  /** E on the picked button: a press does it, a hold fills over `holdSeconds` and does it once, and the filter and the lift pump work while E is down. */
  pressPicked(input) {
    const act = ACTIONS[this.selected - ROWS.length];
    const el = act && this.actionEls[this.selected - ROWS.length];
    const down = input.isDown('KeyE');
    if (act?.own && !el.disabled && input.wasPressed('KeyE') && this.byHand(act.own)) return; // a job by hand on the part (#1613)
    if (act?.own && !el.disabled && input.wasPressed('KeyE')) this.lacks(`act:${act.own}`); // the filter and the lift pump want their tools too
    this.filterKey = ((act?.own === 'filter' && down && !el.disabled) || this.filterButton) && this.hasTools('act:filter');
    this.bleedKey = ((act?.own === 'bleed' && down && !el.disabled) || this.bleedButton) && this.hasTools('act:bleed');
    if (!act || act.own || el.disabled) {
      this.hold = stepHold(this.hold, false, 0, 1).state;
    } else if (act.hold) {
      const r = stepHold(this.hold, down, this.dt ?? 1 / 60, this.params.holdSeconds);
      this.hold = r.state;
      if (r.fired) this.runAction(act);
      this.paintHold(el, this.hold.held / this.params.holdSeconds);
      return;
    } else if (input.wasPressed('KeyE')) this.runAction(act);
  }

  runAction(act) {
    this[act.run](act.kind ?? act.args?.[0], act.args?.[1]);
  }

  paintHold(el, fraction) {
    el.style.setProperty('--hold', `${Math.round(Math.min(1, fraction) * 100)}%`);
  }

  /** True on a press, then repeatedly while held. */
  repeatKey(input, codes) {
    const id = codes[0];
    const dt = this.dt ?? 1 / 60;
    if (codes.some((c) => input.wasPressed(c))) {
      this.repeat[id] = REPEAT_DELAY;
      return true;
    }
    if (codes.some((c) => input.isDown(c)) && this.repeat[id] !== undefined) {
      this.repeat[id] -= dt;
      if (this.repeat[id] <= 0) {
        this.repeat[id] += REPEAT_INTERVAL;
        return true;
      }
      return false;
    }
    delete this.repeat[id];
    return false;
  }

  /** Whether a row is on the panel for this quad: the jet only shows on a two-stroke, and the diesels leave out the petrol carb's settings. */
  rowShown(i) {
    if (ROWS[i].petrolOnly && this.isDiesel) return false;
    if (ROWS[i].carbOnly && this.unit?.engine.params.injected) return false; // an injected engine has no needle or jet to set
    return !ROWS[i].twoStrokeOnly || this.unit?.engine.params.strokes === 2;
  }

  /** Whether this vehicle has a place to mount a pod (the quads and the tractor; not the UTV). */
  get canPod() {
    return !!this.unit?.quad.model.userData.podMount;
  }

  /** The tractor and UTV: a diesel has no carb mixture, throttle stop or rev limiter to fiddle with, no belt on the tractor, and no silencer to swap (and no pods on the UTV). */
  get isDiesel() {
    return !!this.unit?.engine.params.runsOnDiesel;
  }

  /** Whether a row or button is on the panel for this quad (the buttons that don't apply are hidden, which keeps their place). */
  itemShown(i) {
    if (i < ROWS.length) return this.rowShown(i);
    const el = this.actionEls[i - ROWS.length];
    return !!el && getComputedStyle(el).visibility !== 'hidden'; // (a hidden pods box hides its buttons too, as visibility is inherited)
  }

  /** The row or button below (1) or above (-1) the picked one, skipping any that aren't shown. */
  nextItem(direction) {
    return nextPick(ROWS.length + ACTIONS.length, this.selected, direction, (i) => this.itemShown(i));
  }

  select(i) {
    if (i === this.selected || !this.itemShown(i)) return;
    this.selected = i;
    this.hold = { held: 0, spent: false };
    this.render();
  }

  /**
   * Every frame: shuts the panel if the quad starts or moves, and lets her
   * notice when a quad you've de-restricted goes faster than it used to.
   */
  update(dt) {
    this.dt = dt;
    const unit = this.unit;
    if (this.podJob && (this.podJob.t += dt) >= POD_JOB_SECONDS) this.finishPod();
    this.cleanFilter(dt);
    this.bleedLever(dt);
    if (unit && (unit.engine.isRunning || unit.quad.speed > 1 || this.game.player.isRiding)) {
      this.close();
      this.game.hud.toast(unit.engine.isRunning ? "It's running: toolbox away" : 'Toolbox away');
    }

    const ridden = this.game.riddenUnit;
    const q = ridden && this.quads.get(ridden);
    const c = q && this.game.companions.find((h) => h.isSeated && h.quad === ridden.quad);
    const together = !!c;
    const quicker = together && q.settings.limiter > 0 && Math.abs(ridden.quad.forwardSpeed) > q.stock.vehicle.maxSpeed * 0.97;
    this.fastTime = quicker ? this.fastTime + dt : 0;
    if (!quicker) this.fastSaid = false;
    if (this.fastTime > FAST_SAY_AFTER && !this.fastSaid) this.fastSaid = !!c.voice.onTinker?.('fast');
  }

  // DOM ------------------------------------------------------------------

  build() {
    const el = document.createElement('div');
    el.className = 'workshop';
    el.style.display = 'none';
    el.innerHTML = `
      <div class="ws-card">
        <div class="ws-head">
          <div class="ws-title"></div>
          <div class="ws-sub">Changes take effect straight away and stay for the rest of the game.</div>
          <div class="ws-cond"></div>
        </div>
        <div class="ws-rows"></div>
        <div class="ws-pump"></div>
        <div class="ws-explain"></div>
        <div class="ws-foot">
          <button type="button" class="ws-btn ws-service">Service it</button>
          <button type="button" class="ws-btn ws-plugChange">Change the spark plug</button>
          <button type="button" class="ws-btn ws-bleed">Bleed the fuel at the lift pump</button>
          <button type="button" class="ws-btn ws-filter">Clean the air filter</button>
          <button type="button" class="ws-btn ws-fix" data-fix="puncture">Pump and patch tyres</button>
          <button type="button" class="ws-btn ws-fix" data-fix="belt">Check the belt</button>
          <button type="button" class="ws-btn ws-fix" data-fix="cable">Oil the throttle cable</button>
          <button type="button" class="ws-btn ws-fix" data-fix="carb">Clean the carb</button>
          <button type="button" class="ws-btn ws-fix" data-fix="mounts">Nip up the engine mounts</button>
          <button type="button" class="ws-btn ws-fix" data-fix="battery">Battery out, or back in</button>
          <button type="button" class="ws-btn ws-fix" data-fix="terminals">Clean the battery terminals</button>
          <button type="button" class="ws-btn ws-fix" data-fix="tap">Tap the starter with the spanner</button>
          <button type="button" class="ws-btn ws-fix" data-fix="chain">Put the chain back and oil it</button>
          <button type="button" class="ws-btn ws-drain">Pump out the tank and carb</button>
          <button type="button" class="ws-btn ws-water">Drain the water at the tap</button>
          <button type="button" class="ws-btn ws-strip">Strip it down</button>
          <button type="button" class="ws-btn ws-silencer">Take the silencer off</button>
          <button type="button" class="ws-btn ws-reset">Back to stock</button>
          <button type="button" class="ws-btn ws-done"><span class="key">B</span>Done</button>
        </div>
        <div class="ws-pods">
          <div class="ws-podline"></div>
          <button type="button" class="ws-btn ws-pod" data-pod="analogue">Fit analogue pod</button>
          <button type="button" class="ws-btn ws-pod" data-pod="digital">Fit digital pod</button>
          <button type="button" class="ws-btn ws-podoff">Pod off</button>
        </div>
        <div class="ws-kit">
          <div class="ws-kitline"></div>
          <button type="button" class="ws-btn ws-take">Take a tool out</button>
        </div>
        <div class="ws-keys">W S pick a row or button   ·   ← → do a row by hand, that way   ·   E press it, hold E for the jobs that take time   ·   B put the toolbox away   ·   or use the mouse</div>
      </div>`;
    document.body.appendChild(el);
    this.el = el;
    this.titleEl = el.querySelector('.ws-title');
    this.rowsEl = el.querySelector('.ws-rows');
    this.explainEl = el.querySelector('.ws-explain');
    this.pumpEl = el.querySelector('.ws-pump');
    this.actionEls = ACTIONS.map((a) => el.querySelector(a.sel));
    this.actionEls.forEach((b, i) => b.addEventListener('mouseenter', () => this.select(ROWS.length + i)));
    // One click handler for the pump's buttons, as the wheels (and so the buttons) change with the quad.
    this.pumpEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-wheel]');
      if (b) this.pumpWheel(Number(b.dataset.wheel), Number(b.dataset.dir));
    });
    this.rowsEl.innerHTML = ROWS.map(
      (r, i) => `
        <div class="ws-row" data-row="${i}">
          <div class="ws-name"><span class="key">${i + 1}</span>${r.name}</div>
          <div class="ws-ctrl">
            <button type="button" class="ws-step" data-dir="-1" aria-label="Less">−</button>
            <div class="ws-value"><div class="ws-now"></div><div class="ws-meter"><div class="ws-fill"></div><div class="ws-stock-tick"></div></div></div>
            <button type="button" class="ws-step" data-dir="1" aria-label="More">+</button>
          </div>
          <div class="ws-detail"><span class="ws-effect"></span><span class="ws-stock"></span></div>
        </div>`,
    ).join('');
    this.rowEls = [...this.rowsEl.querySelectorAll('.ws-row')];
    this.rowEls.forEach((rowEl, i) => {
      rowEl.addEventListener('mouseenter', () => this.select(i));
      for (const b of rowEl.querySelectorAll('.ws-step')) {
        b.addEventListener('click', () => {
          this.select(i);
          this.adjust(ROWS[i].key, Number(b.dataset.dir));
        });
      }
    });
    el.querySelector('.ws-reset').addEventListener('click', () => this.backToStock());
    el.querySelector('.ws-silencer').addEventListener('click', () => this.toggleSilencer());
    el.querySelector('.ws-service').addEventListener('click', () => this.service());
    el.querySelector('.ws-plugChange').addEventListener('click', () => this.changePlug());
    el.querySelector('.ws-strip').addEventListener('click', () => this.stripDown());
    el.querySelector('.ws-drain').addEventListener('click', () => this.drainFuel());
    el.querySelector('.ws-water').addEventListener('click', () => this.drainWater());
    // The air filter takes a hold, with the key or the mouse button.
    const bleedBtn = el.querySelector('.ws-bleed');
    bleedBtn.addEventListener('mousedown', () => (this.bleedButton = !this.byHand('bleed') && !this.lacks('act:bleed'))); // by hand where it can be (#1613)
    for (const ev of ['mouseup', 'mouseleave']) bleedBtn.addEventListener(ev, () => (this.bleedButton = false));
    const filterBtn = el.querySelector('.ws-filter');
    filterBtn.addEventListener('mousedown', () => (this.filterButton = !this.byHand('filter') && !this.lacks('act:filter')));
    for (const ev of ['mouseup', 'mouseleave']) filterBtn.addEventListener(ev, () => (this.filterButton = false));
    for (const b of el.querySelectorAll('.ws-fix')) b.addEventListener('click', () => this.repair(b.dataset.fix));
    for (const b of el.querySelectorAll('.ws-pod')) b.addEventListener('click', () => this.startPod('fit', b.dataset.pod));
    el.querySelector('.ws-podoff').addEventListener('click', () => this.startPod('off'));
    el.querySelector('.ws-take').addEventListener('click', () => this.takeTool());
    el.querySelector('.ws-done').addEventListener('click', () => this.close());
    // Keep clicks on the panel from reaching the game.
    el.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  render() {
    const unit = this.unit;
    if (!unit) return;
    const { stock, settings } = this.quads.get(unit);
    const P = this.params;
    const st = stockSettings(stock, P);
    this.titleEl.textContent = `Toolbox   ·   ${unit.name}`;
    const picked = ACTIONS[this.selected - ROWS.length];
    this.explainEl.textContent = ROWS[this.selected]?.explain ?? (picked.hold || picked.own ? 'Hold E to do this one.' : 'Press E to do this one.');
    this.actionEls.forEach((b, i) => {
      b.classList.toggle('picked', ROWS.length + i === this.selected);
      b.style.setProperty('--hold', '0%');
    });
    this.renderPump(unit);
    ROWS.forEach((r, i) => {
      const rowEl = this.rowEls[i];
      rowEl.style.display = this.rowShown(i) ? '' : 'none';
      rowEl.classList.toggle('selected', i === this.selected);
      const changed = settings[r.key] !== st[r.key];
      rowEl.classList.toggle('changed', changed);
      rowEl.querySelector('.ws-now').textContent = r.value(settings, P, unit);
      rowEl.querySelector('.ws-effect').textContent = r.effect(settings, P, unit);
      rowEl.querySelector('.ws-stock').textContent = `stock ${r.stock(st, stock)}`;
      const [lo, hi] = limits(r.key, settings, stock, P);
      const at = (v) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
      rowEl.querySelector('.ws-fill').style.width = `${Math.round(at(settings[r.key]) * 100)}%`;
      rowEl.querySelector('.ws-stock-tick').style.left = `${Math.round(Math.min(1, Math.max(0, at(st[r.key]))) * 100)}%`;
      const [less, more] = rowEl.querySelectorAll('.ws-step');
      less.disabled = settings[r.key] <= lo;
      more.disabled = settings[r.key] >= hi;
    });
    this.el.querySelector('.ws-reset').disabled = !this.offStock(unit).length && !unit.engine.silencerOff;
    this.el.querySelector('.ws-silencer').lastChild.textContent = unit.engine.silencerOff ? 'Put the silencer back' : 'Take the silencer off';
    // How it's running: roughness from its build plus wear, which a service clears.
    const e = unit.engine;
    const rough = Math.min(1, e.params.baseRoughness + e.wear);
    const word = rough < 0.15 ? 'sweet' : rough < 0.35 ? 'a bit lumpy' : rough < 0.6 ? 'rough' : 'very rough';
    this.el.querySelector('.ws-cond').textContent = `Running ${word}: roughness ${rough.toFixed(2)}${e.wear >= 0.005 ? ` (${e.wear.toFixed(2)} of it wear)` : ''}. A service clears the wear.`;
    this.el.querySelector('.ws-service').disabled = this.isServiced(unit);
    this.el.querySelector('.ws-plugChange').style.visibility = this.plugSpec(unit) ? '' : 'hidden'; // a diesel has no plug
    this.el.querySelector('.ws-drain').disabled = !this.canDrain(unit);
    this.el.querySelector('.ws-water').disabled = !this.canDrainWater(unit);
    this.el.querySelector('.ws-water').style.visibility = this.isDiesel ? 'hidden' : '';
    this.el.querySelector('.ws-drain').lastChild.textContent = this.isDiesel ? 'Pump the petrol out of the tank' : 'Pump out the tank and carb';
    this.el.querySelector('.ws-silencer').style.visibility = this.isDiesel ? 'hidden' : '';
    this.el.querySelector('.ws-pods').style.visibility = this.canPod ? '' : 'hidden';
    for (const b of this.el.querySelectorAll('.ws-fix')) {
      b.style.visibility = this.repairShown(b.dataset.fix) ? '' : 'hidden';
      // The battery and its terminals are under a quad's seat (#922): the button says so until it is off.
      b.dataset.label ??= b.textContent;
      const seat = seatAccess(unit.quad.liftSeat, b.dataset.fix);
      b.disabled = !!seat;
      b.textContent = seat ? `${b.dataset.label} · ${seat}` : b.dataset.label;
    }
    this.el.querySelector('.ws-service').lastChild.textContent = this.isDiesel ? 'Service it (oil, wear)' : 'Service it';
    const filter = unit.quad.filter;
    const bleedBtn = this.el.querySelector('.ws-bleed');
    const air = unit.quad.fuel.airLock;
    bleedBtn.style.visibility = unit.quad.canAirLock ? '' : 'hidden';
    // A press starts each by hand (#1613); only a vehicle with no job by hand for it keeps the old hold, and says "hold E".
    bleedBtn.classList.toggle('hold', !this.game.bench?.hand?.specFor(unit, 'bleed'));
    this.el.querySelector('.ws-filter').classList.toggle('hold', !jobSpec(unit.model, 'filter'));
    bleedBtn.disabled = air <= 0;
    bleedBtn.lastChild.textContent = this.bleedHeld ? `Bleeding... ${Math.round((1 - air) * 100)}%` : `Bleed the fuel at the lift pump (${airText(air)})`;
    if (this.bleedHeld) this.paintHold(bleedBtn, 1 - air);
    const filterBtn = this.el.querySelector('.ws-filter');
    const underSeat = seatAccess(unit.quad.liftSeat, 'filter') ?? bedAccess(unit.quad.tipBed, 'filter'); // the air box is under a quad's seat (#922), the Yak's under its bed (#924)
    filterBtn.disabled = filter.isClean || !!underSeat;
    filterBtn.lastChild.textContent = this.filterHeld > 0 ? `Cleaning... ${Math.round((this.filterHeld / filter.p.cleanSeconds) * 100)}%` : `Clean the air filter (${filter.state})${underSeat ? ` · ${underSeat}` : ''}`;
    if (this.filterHeld > 0) this.paintHold(filterBtn, this.filterHeld / filter.p.cleanSeconds);
    // The pods: what's on this quad, what's in the toolbox, and the job in hand.
    const rack = this.canPod ? this.game.podRack : null;
    if (rack) {
      const fitted = rack.podOn(unit.id);
      const loose = ['analogue', 'digital'].filter((k) => rack.inToolbox(k)).map((k) => POD_NAMES[k]);
      const job = this.podJob;
      this.el.querySelector('.ws-podline').textContent = job
        ? `${job.action === 'fit' ? 'Fitting' : 'Taking off'} the ${POD_NAMES[job.kind]}...`
        : `On this quad: ${fitted ? `the ${POD_NAMES[fitted]}` : 'no pod'}.   In the toolbox: ${loose.length ? loose.join(' and ') : 'nothing'}.`;
      for (const b of this.el.querySelectorAll('.ws-pod')) b.disabled = !!job || !!fitted || !rack.inToolbox(b.dataset.pod);
      this.el.querySelector('.ws-podoff').disabled = !!job || !fitted;
    }
    // The tools in the box, and the one the take-out button would take.
    const tools = this.boxTools;
    const names = tools.map((id) => TOOL_BY_ID[id].name);
    this.toolPick = Math.min(this.toolPick ?? 0, Math.max(0, tools.length - 1));
    this.el.querySelector('.ws-kitline').textContent = `In the box: ${names.length ? names.join(', ') : 'no tools at all'}.`;
    const take = this.el.querySelector('.ws-take');
    take.disabled = !tools.length;
    take.textContent = tools.length ? `Take the ${names[this.toolPick]} out   ← →` : 'Take a tool out';
    // Only an engine that's scuffed or seized has anything to strip.
    const strip = this.el.querySelector('.ws-strip');
    strip.style.visibility = (e.seized || e.scuff >= 0.05) ? '' : 'hidden'; // keeps its place, so the others don't move
    if (e.seized) this.el.querySelector('.ws-cond').textContent = 'Seized solid: it needs its top end rebuilt at the bench before it will turn over.';
  }
}
