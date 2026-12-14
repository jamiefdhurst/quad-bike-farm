// The game as the console sees it: a tree of values (vehicle.farm300.temperature, girl.amy.favour, weather.rain, tune.<group>.<key>...)
// built over the live game. Every value reads and writes through the same fields and methods the debug panel uses.
import { describeGait } from '../npc/groundGait.js';
import { tempGaugeFraction, WARM_AT, HOT_FROM } from '../vehicle/tempGauge.js';
import { tinLevel, ledgerText, FOR_SALE } from '../farm/classifieds.js';
import { debugBuy } from '../farm/secondBigs.js';
import { SEASONS } from '../world/seasons.js';
import { LOSABLE } from '../items/lostThings.js';
import { netCharge } from '../engine/charging.js';
import { NEEDS, NEED_LABELS } from '../npc/needs.js';
import { describeMind, OFFER_KINDS } from '../npc/chooser.js';
import { describeLift } from '../npc/farWalk.js';
import { REMEMBERED_KINDS } from '../npc/memory.js';
import { describeStance } from '../npc/ridingStance.js';
import { ridingNow } from '../npc/ridingPose.js';
import { describeShoulderLook } from '../npc/shoulderLook.js';
import { describeArmSignal } from '../npc/girlControls.js';
import { strengthOf } from '../vehicle/strength.js';
import { AGENDA_IDS } from '../npc/agenda.js';
import { FACE_PICKS, pickFace } from '../npc/faceExpression.js';
import { GAZE_HOLDS, describeGaze } from '../npc/eyeGaze.js';
import { group, value, slug } from './shell.js';
import { PARTS, ALL_PART_IDS } from '../workshop/spares.js';
import { getTuningGroups } from '../core/tuning.js';
import { FAULT_KINDS, PLASTIC_PIECES } from '../vehicle/faults.js';
import { applicableQuirks, featuresOf, bulbLamps } from '../vehicle/quirks.js';
import { WHEEL_NAMES } from '../vehicle/tyres.js';
import { setFault, setQuirk, setBlownBulb, setBodge, setOddTyre, oddTyreName, setStarterStuck, engineReadouts, setCrackedPlastic, setTiedPlastic } from '../debug/vehicleDebug.js';
import { canStick } from '../vehicle/stickyStarter.js';
import { TAP_POSITIONS } from '../vehicle/fuelSystem.js';
import { LIGHT_MODES } from '../vehicle/lightSwitch.js';
import { STATIONS } from '../audio/radioStation.js';
import { SIGNAL_MODES } from '../vehicle/indicators.js';
import { DRIVE_MODES } from '../vehicle/driveMode.js';
import { RANGES, setRange } from '../vehicle/manualDrivetrain.js';
import { lensCoverage } from '../effects/lensMud.js';
import { screenCover } from '../effects/screenRain.js';
import { cabMistCover } from '../effects/cabMist.js';
import { WEATHER_KINDS } from '../world/weather.js';
import { describeRoadUnder } from '../world/roads.js';
import { completeStyle, outfitsFor, shirtButtonsUndone, withShirtButtons, CARDIGAN_COLOURS, CARDIGAN_UNDER, RUGBY_PICKS, rugbyPick } from '../npc/outfits.js';
import { describeFitting } from '../npc/outfit.js';
import { HAT_COLOURS, GLOVE_COLOURS, HAIR_BAND_COLOURS, picks, pickName } from '../npc/accessories.js';
import { BOTTOM_KINDS, SOCK_COLOURS, DUNGAREE_COLOURS, bottomsOf, withDungarees } from '../npc/bottoms.js';
import { GILET_COLOURS, QUILTS } from '../npc/gilet.js';
import { suitColour } from '../npc/overalls.js';
import { angleName, BLADE_ANGLE_OF } from '../vehicle/snowBlade.js';
import { chainWheels } from '../vehicle/snowChains.js';
import { clothWindText } from '../npc/clothWind.js';

const DEG = 180 / Math.PI;
const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;

// Small makers, so the tree below reads as a list of what exists.
const num = (get, set, min, max, unit = '', help = '') => value({ type: 'number', get: () => round(get()), set, min, max, unit, help });
const ro = (get, unit = '', help = '') => value({ type: 'number', get: () => round(get()), unit, help });
const flag = (get, set, help = '') => value({ type: 'bool', get, set, help });
const text = (get, help = '') => value({ type: 'text', get, help });
const choice = (choices, get, set, help = '') => value({ type: 'choice', choices, get, set, help });

/**
 * The registered tuning groups as nested folders. "Red quad/Engine" becomes red-quad then engine. `only` picks groups by name and
 * `strip` is the part of the name to leave off ("Red quad/"); a group whose whole name is stripped puts its values straight in.
 */
export function tuningTree(only = () => true, strip = '') {
  const root = {};
  for (const g of getTuningGroups()) {
    if (!only(g.name)) continue;
    const rest = strip && g.name.startsWith(strip) ? g.name.slice(strip.length) : g.name;
    let at = root;
    for (const part of rest.split('/').filter(Boolean).map(slug)) at = at[part] ??= {};
    at.$groups = [...(at.$groups ?? []), g];
  }
  return foldersOf(root);
}

function foldersOf(map) {
  return group(() => {
    const out = {};
    for (const [name, sub] of Object.entries(map)) {
      if (name === '$groups') continue;
      out[name] = foldersOf(sub);
    }
    for (const g of map.$groups ?? []) Object.assign(out, valuesOf(g));
    return out;
  });
}

/** The values of one registered group: every ranged number or choice, and every boolean. */
function valuesOf({ params, ranges, onChange }) {
  const out = {};
  const changed = () => onChange?.();
  for (const [key, range] of Object.entries(ranges)) {
    if (typeof range[0] === 'string') out[key] = choice(range, () => params[key], (v) => ((params[key] = v), changed()));
    else if (typeof params[key] === 'number') out[key] = num(() => params[key], (v) => ((params[key] = v), changed()), range[0], range[1]);
  }
  for (const [key, v] of Object.entries(params)) if (typeof v === 'boolean') out[key] = flag(() => params[key], (b) => ((params[key] = b), changed()));
  return out;
}

/** @param {import('../game.js').Game} g @param {object} host  gameHost's position helpers */
export function buildGameTree(g, host) {
  const unitOf = (id) => g.units.find((u) => u.id === id);

  const where = (thing) => ({
    x: num(() => host.locate(thing).x, (v) => host.put(thing, { x: v, z: host.locate(thing).z }), -500, 500, 'm', 'east'),
    z: num(() => host.locate(thing).z, (v) => host.put(thing, { x: host.locate(thing).x, z: v }), -500, 500, 'm', 'south'),
    y: ro(() => host.locate(thing).y, 'm', 'height'),
    heading: num(() => host.locate(thing).heading, (v) => host.put(thing, { ...host.locate(thing), heading: v }), -360, 360, '°', '0 faces +z, 90 faces +x'),
  });

  // Vehicles ---------------------------------------------------------------------------------------------------------------
  const vehicle = (id) => {
    const u = () => unitOf(id);
    const e = () => u().engine;
    const q = () => u().quad;
    return group(() => {
      const spec = u().spec;
      const out = {
        state: text(() => e().state),
        ...where(id),
        speed: ro(() => q().speed * 2.237, 'mph'),
        rpm: ro(() => e().rpm),
        throttle: ro(() => e().throttle),
        load: ro(() => e().load),
        rolled: ro(() => e().rollSpeed, '', 'how fast the wheels turn it over (bump-start), 0 to 1 of a starter'),
        temperature: num(() => e().temperature, (v) => e().setTemperature(v), 0, 1, '', '0 cold, 1 warm'),
        soak: num(() => e().soak, (v) => (e().soak = v), 0, 1, '', 'the heat held in the metal after work, from its °C: switched off it ticks as it cools from 0.3, and a hot carb starts rich from 0.5 (setting it sets the metal)'),
        gauge: ro(() => tempGaugeFraction(e().gauge), '', `where the temperature needle is: 0 C, ${WARM_AT} warm, ${HOT_FROM} the red, 1 H (the coolant's °C with a radiator, the metal's without)`),
        trailer: text(() => (q().loadedOn ? (g.trailer.load.mode === 'aboard' ? (g.trailer.load.strapped ? 'strapped on' : 'on, loose') : 'on the ramps') : 'off'), 'on the bale trailer?'),
        rack: text(() => g.rackLoads.rackSummary(u()), 'what is on its rack, and whether it is strapped (the verbs rackcan, racktoolbox, strap and clearrack change it)'),
        back: text(() => g.backSummary(u()), 'what is in the back of a Tor or Crag (the verbs backcan, backtoolbox and clearback change it)'),
        hitchAngle: ro(() => (g.trailerOf(q()) ? (g.trailerOf(q()).motion.hitchAngle * 180) / Math.PI : 0), 'deg', 'how far the trailer on its hook is off straight behind it, left positive'),
        folded: flag(() => !!g.trailerOf(q())?.motion.jammed, (v) => g.debugJackknife(u(), !!v), 'is the trailer on its hook folded against it? Set true to fold it, false to straighten it'),
        winch: flag(() => { const w = g.winch; return !!w && w.state === 'hooked' && (u() === w.unit ? !!w.anchor : w.target === q()); }, (v) => { const w = g.winch; const on = !!w && w.state === 'hooked' && (u() === w.unit ? !!w.anchor : w.target === q()); if (!!v !== on) g.hud.toast(g.towing.debugWinch(u())); }, 'is the green\'s winch hooked on it? Set true to hook it (on the green itself, the nearest tree), false to take it off'),
        towRope: flag(() => g.towRope.target === q(), (v) => { if (!!v !== (g.towRope.target === q())) g.hud.toast(g.towing.debugTowRope(u())); }, 'is the tow rope hooked on it? Set true to hook it from the nearest utility quad, false to take it off'),
        engineOut: flag(() => !!u().engineOut, (v) => g.debugEngineOut(u(), !!v), 'is the engine out on the floor by the parts rack? Set true to take it out, false to fit the first spare that suits it'),
        engineFrom: text(() => (u().engineOrigin ? `the ${u().engineOrigin.label}'s` : 'its own'), 'whose engine is in it (swapped at the bench)'),
        battery: num(() => e().battery, (v) => (e().battery = v), 0, 1),
        charging: ro(() => (e().isRunning ? netCharge(e().rpm, e().params.idleRpmWarm, e().params.maxRpm, e().lightLoad, e().params.batteryChargeRate, e().params) * 60 : 0), '/min', 'battery gained a minute at these revs and lamps'),
        fuel: num(() => q().fuel.litres, (v) => (q().fuel.litres = v), 0, q().fuel.params.tankCapacity, 'litres'),
        tap: choice(TAP_POSITIONS, () => q().fuel.tap, (v) => (q().fuel.tap = v), 'the fuel tap'),
        tapUncovered: text(() => (q().fuel.uncovered ? 'yes' : 'no'), 'has the fuel slopped away from the tap (low tank, steep nose-up bank)?'),
        hours: num(() => q().usage.hours, (v) => (q().usage.hours = v), 0, 5000),
        odometer: num(() => q().usage.odoMiles, (v) => (q().usage.odoMiles = v), 0, 100000, 'miles'),
        trip: num(() => q().tripMiles, (v) => (q().tripMiles = v), 0, 1000, 'miles'),
        parkbrake: flag(() => !!q().parkBrake, (v) => (q().parkBrake = v)),
        ignition: flag(() => e().ignitionOn, (v) => e().setIgnition(v)),
        mixture: ro(() => e().mixture),
        roughness: ro(() => e().roughness),
        shake: ro(() => u().vibration.intensity),
        idle: ro(() => u().idleRpm ?? 0, 'rpm', 'dealt at the start'),
        topRpm: ro(() => u().topRpm ?? 0, 'rpm', 'dealt at the start'),
        tune: tuningTree((n) => n.startsWith(`${u().name}/`), `${u().name}/`),
      };
      if (q().lights) out.lights = choice(LIGHT_MODES, () => q().lights.mode, (v) => q().lights.set(v), 'the UTV light switch');
      if (q().barLights) out.lights = choice(q().barLights.modes, () => q().barLights.mode, (v) => q().barLights.set(v), 'the lights switch on the bars (off, low is dipped, high is main beam; the yellow\'s plain switch has only off and low)');
      if (q().snorkel.canFit) {
        out.snorkel = flag(() => q().snorkel.fitted, (v) => (v ? q().snorkel.fit(1) : q().snorkel.remove()), 'is a snorkel fitted? (the bench job fits one; set true or false here)');
        out.snorkelSeal = num(() => q().snorkel.seal, (v) => (q().snorkel.seal = v), 0, 1, '', '1 is bedded in, lower lets water in when it is deep; "Put it right" sets it to 1');
      }
      if (q().snowBlade?.canFit) {
        out.snowBlade = flag(() => q().snowBlade.fitted, (v) => (v ? q().snowBlade.fit(false) : q().snowBlade.remove()), 'is the snow blade fitted? (the bench job fits one; set true or false here)');
        out.snowBladeDown = flag(() => q().snowBlade.lowered, (v) => (q().snowBlade.lowered = v && q().snowBlade.fitted), 'is the snow blade let down? (T from the seat; the winch takes it there)');
        out.snowBladeAngle = choice(Object.keys(BLADE_ANGLE_OF), () => angleName(q().snowBlade.angle), (v) => (q().snowBlade.angle = BLADE_ANGLE_OF[v]), 'which way the angle pin sets it (E at the blade on foot)');
        out.snowBladeSloppy = flag(() => q().snowBlade.sloppy, (v) => (q().snowBlade.sloppy = v && q().snowBlade.fitted), 'is its angle pin sloppy, so it rattles? (a botched fitting; "Put it right" tightens it)');
      }
      if (q().liftSeat) out.seatOff = flag(() => q().liftSeat.off, (v) => q().liftSeat.set(!!v), 'is its seat off, on the ground beside it? (E at the back takes it off or puts it back; `seat off` and `seat on` too)');
      if (q().bonnet) out.bonnet = flag(() => q().bonnet.open, (v) => q().bonnet.set(!!v), 'is its bonnet up? (E at the front lifts it or drops it; `bonnet open` and `bonnet close` too)');
      if (q().tipBed) out.bedUp = flag(() => q().tipBed.want, (v) => q().tipBed.set(!!v), 'is the Yak\'s bed going up or up? Set true and it is all the way up at once (T beside it or from the seat works the ram; its engine is under it, #924)');
      if (q().snowChains?.canFit) {
        const chains = () => q().snowChains;
        out.snowChains = flag(() => chains().count === chains().fitted.length, (v) => chains().setAll(!!v), 'are snow chains on all four wheels? (hold E at a wheel on foot to fit or take off one; set true or false here for all four)');
        out.snowChainWheels = text(() => chainWheels(chains()), 'which wheels have a snow chain on');
        out.snowChainWear = num(() => Math.max(...chains().wear), (v) => chains().wear.fill(v), 0, 1, '', 'how worn the snow chains are, 0 new to 1 worn through (driven off the snow); sets all four; "Put it right" sets it to 0');
      }
      if (q().motWear) {
        out.bulbs = num(() => q().motWear.bulbs, (v) => (q().motWear.bulbs = v), 0, 1, '', 'how worn the bulbs are, 0 new to 1 gone; the MOT fails them from 0.6, the bench renews them, "Put it right" sets it to 0');
        out.wiperRubbers = num(() => q().motWear.blades, (v) => (q().motWear.blades = v), 0, 1, '', 'how worn the wiper rubbers are, 0 new to 1 gone; the MOT fails them from 0.6');
        out.hornContacts = num(() => q().motWear.horn, (v) => (q().motWear.horn = v), 0, 1, '', 'how worn the horn contacts are, 0 new to 1 gone; the MOT fails them from 0.6');
      }
      if (q().spotlamps.canFit) {
        out.spotlamps = flag(() => q().spotlamps.fitted, (v) => (v ? q().spotlamps.fit(1) : q().spotlamps.remove()), 'are spotlamps fitted? (the bench job fits them; set true or false here)');
        out.spotlampsOn = flag(() => q().spotlamps.on, (v) => (q().spotlamps.on = !!v && q().spotlamps.fitted), 'the spotlamps switch (9 in the game)');
        out.spotlampAim = num(() => q().spotlamps.aim, (v) => (q().spotlamps.aim = v), 0, 1, '', '1 is aimed true, lower points low and off to one side; "Put it right" sets it to 1');
      }
      if (q().radio) {
        out.radio = flag(() => q().radio.on, (v) => q().radio.set(v), 'the radio is on (it also needs the key on to make a sound)');
        out.radioStation = choice(STATIONS.map((s) => s.id), () => q().radio.station, (v) => q().radio.setStation(v), 'the station it is tuned to: dale (Dale FM, easy listening and pop) or quarry (Quarry Rock)');
        out.radioNow = text(() => g.describeRadioStation(u()), 'what is on the station it is tuned to');
        out.radioVolume = num(() => q().radio.volume, (v) => q().radio.setVolume(v), 0, 1);
        out.radioState = text(() => `${q().radio.describe()}, signal ${q().radio.signal.toFixed(2)}`, 'what the radio is doing');
      }
      if (u().spec.mower) {
        out.blade = flag(() => q().bladeOn, (v) => q().bladeOn !== !!v && g.toggleBlade(u()), 'the blade lever is forward (T in the game; the engine must be running)');
        out.bladeDull = num(() => g.bladeOf(u()).dull, (v) => (g.bladeOf(u()).dull = v), 0, 1, '', 'how blunt the blade is, 0 sharp to 1 blunt (gravel and tarmac blunt it; "Put it right" sharpens it)');
      }
      if (q().signals) out.indicators = choice(SIGNAL_MODES, () => q().signals.mode, (v) => q().signals.set(v), 'the indicators and hazards');
      if (q().wipers) {
        out.wipers = choice(q().wipers.positions(), () => q().wipers.setting, (v) => q().wipers.set(v), 'the windscreen wipers\' stalk (X from the seat steps it on)');
        out.screenRain = ro(() => (u().screenRain ? screenCover(u().screenRain.glass) : 0), '', 'how much of the windscreen has rain on it, 0 to 1');
        if (q().model.userData.cabin) out.screenMist = ro(() => (u().cabMist ? cabMistCover(u().cabMist.grid) : 0), '', 'how much of the windscreen is misted on the inside, 0 to 1');
      }
      if (q().drive) out.drive = choice(q().drive.hasLock ? DRIVE_MODES : ['2wd', '4wd'], () => q().drive.mode, (v) => (q().drive.mode = q().drivetrain.range === 'low' && v === '2wd' ? '4wd' : v), 'the 2WD / 4WD switch (low range keeps it in 4WD)');
      if (q().drivetrain.hasLow) out.range = choice(RANGES, () => q().drivetrain.range, (v) => setRange(q(), v), q().manual ? `the range lever: low takes every gear to ${q().gearbox.lowRatio} of its speed (Tune, Gearbox, lowRatio)` : `the range lever: low takes it to ${q().params.lowRatio} of its speed (its tuning, lowRatio)`);
      if (!q().engine.params.injected && (!q().fuel.params.noTap || (q().landRover && !q().engine.params.compressionIgnition))) out.choke = num(() => q().choke, (v) => (q().choke = v), 0, 1); // the Tor or Crag has a choke but no tap
      for (const m of engineReadouts(e(), { manual: !!q().manual })) out[m.key] = typeof m.get(e()) === 'number' ? ro(() => m.get(e()), '', m.label) : text(() => String(m.get(e())), m.label);
      if (e().params.manualTiming) out.sparkLever = num(() => e().advance, (v) => (e().advance = v), 0, 1, '', 'the advance-retard lever on the left bar: 0 retarded (easy and safe to kick, no power), 1 advanced (kicks back when kicked, wants the revs up)');
      if (e().params.tickler) out.tickled = num(() => e().tickled, (v) => (e().tickled = v), 0, 3, '', 'fuel the tickler has put in the carb: enriches a cold start, floods the plug past ' + e().params.tickleFloodAbove);
      if (e().params.waterCooled) out.coolant = num(() => e().coolant, (v) => (e().coolant = v), 0, 1);
      if (e().params.waterCooled) out.thermostat = num(() => e().thermostat, (v) => (e().thermostat = v), 0, 1);
      if (q().sump) out.oil = num(() => q().sump.level, (v) => (q().sump.level = v), 0, q().sump.params.maxLevel, '', 'engine oil level (over 1 is overfilled)');

      const faults = {};
      for (const kind of FAULT_KINDS) faults[kind] = num(() => (q().faults.started[kind] ? q().faults.levels[kind] : 0), (v) => setFault(q().faults, kind, v), 0, 1, '', '0 clears it');
      out.faults = group(() => faults, 'the faults');
      out.valvesTight = flag(() => q().faults.kept.valveTight, (v) => (q().faults.kept.valveTight = v));
      if (q().faults.plasticPieces.length) {
        // A cracked plastic and the cable ties holding the ones bodged at the bench (#144); "Put it right" clears both.
        const pieces = q().faults.plasticPieces.map((i) => PLASTIC_PIECES[i]);
        out.plasticCrack = choice(['none', ...pieces], () => (q().faults.started.plastic ? PLASTIC_PIECES[q().faults.plasticPiece] ?? 'none' : 'none'), (v) => setCrackedPlastic(q().faults, v), 'which plastic is cracked, as a hard knock leaves it (the bench job ties it; none puts it right)');
        out.plasticTied = group(() => Object.fromEntries(pieces.map((p) => [p, flag(() => q().faults.isTied(PLASTIC_PIECES.indexOf(p)), (v) => setTiedPlastic(q().faults, p, v))])), 'the plastics held with cable ties at the bench');
      }
      if (q().faults.hasChain) {
        out.chain = group(() => ({
          oil: num(() => q().faults.kept.chainLube, (v) => (q().faults.kept.chainLube = v), 0, 1, '', '1 fresh, 0 bone dry'),
          off: flag(() => q().faults.chainOff, (v) => (q().faults.kept.chainOff = v)),
        }), 'the drive chain');
      }

      out.brakes = group(() => ({
        wet: num(() => q().brakes.wet, (v) => (q().brakes.wet = v), 0, 1, '', '1 is soaked: they barely bite until they dry'),
        heat: num(() => q().brakes.heat, (v) => (q().brakes.heat = v), 0, 1, '', '1 is cooked: held brake on a hill fades them, a low gear spares them'),
        binding: flag(() => q().brakes.binding, (v) => q().brakes.setBinding(v)),
      }), 'the brakes');
      out.carbIce = group(() => ({
        ice: num(() => q().carbIce.ice, (v) => (q().carbIce.ice = v), 0, 1, '', '1 is iced solid: power gone at steady part throttle until a blip or a stop clears it'),
      }), 'the carb\'s ice');
      if (canStick(e().params)) {
        out.stickyStarter = group(() => ({
          brushes: flag(() => !!q().sticky, (v) => q().giveSticky(v), 'the starter has worn brushes and can stick on a cold start'),
          stuck: flag(() => !!q().sticky?.stuck, (v) => setStarterStuck({ quad: q() }, v), 'it only clicks until it is tapped with the spanner (toolbox, or Jess once she has learnt)'),
        }), 'the starter motor\'s worn brushes');
      }
      if (e().params.compressionIgnition) {
        out.dieselWax = group(() => ({
          wax: num(() => q().fuel.wax, (v) => (q().fuel.wax = v), 0, 1, '', '1 is waxed solid: a diesel loses power, cuts out and will not catch until it warms or is treated'),
          antiGel: num(() => q().fuel.antiGel, (v) => (q().fuel.antiGel = v), 0, 1, '', 'the share of the tank treated with anti-gel'),
        }), 'the diesel\'s wax');
        out.dieselAir = group(() => ({
          airLock: num(() => q().fuel.airLock, (v) => (q().fuel.airLock = v), 0, 1, '', '1 is air in the line after running dry: the engine will not catch until it is bled at the lift pump'),
        }), 'air in the diesel\'s fuel line');
      }
      out.iceCable = group(() => ({
        ice: num(() => q().iceCable.ice, (v) => (q().iceCable.ice = v), 0, 1, '', '1 is frozen solid: it will not open (or, if it freezes open, shut) until it thaws'),
        open: flag(() => q().iceCable.mode === 'open', (v) => (q().iceCable.mode = v ? 'open' : 'shut')),
      }), 'the throttle cable\'s ice');

      out.engineHealth = group(() => ({
        plugFouling: num(() => e().fouling, (v) => (e().fouling = v), 0, 1),
        airFilterClog: num(() => e().clog, (v) => (e().clog = v), 0, 1),
        wear: num(() => e().wear, (v) => (e().wear = v), 0, e().params.wearMax ?? 1),
        pistonLooseness: num(() => e().pistonWear ?? e().wear, (v) => (e().pistonWear = v), 0, e().params.wearMax ?? 1, '', 'how loose the piston is: it rises with the wear but a service does not clear it, only a new piston and rings do; the knock itself is `slap`'),
        scuffing: num(() => e().scuff, (v) => (e().scuff = v), 0, 1, '', '1 seizes it'),
        seized: flag(() => e().seized, (v) => (e().seized = v)),
        hardStart: num(() => q().startTrouble, (v) => (q().startTrouble = Math.round(v)), 0, 6, '', 'goes the last start took; 2 or more makes the girls keep it going'),
        water: num(() => e().water, (v) => (e().water = v), 0, 1),
        fuelWater: num(() => q().fuel.water, (v) => (q().fuel.water = v), 0, 0.3, '', 'fraction of the tank that is water'),
        plugSaver: num(() => q().fuel.additive, (v) => (q().fuel.additive = v), 0, 1, '', 'share of the tank treated with plug-saver; cuts the oily idle fouling'),
        tapBowl: num(() => q().fuel.sediment, (v) => (q().fuel.sediment = v), 0, 1, '', 'how full the sediment bowl on the tap is; full, the water reaches the carb'),
        dieselSoak: num(() => e().dieselSoak, (v) => (e().dieselSoak = v), 0, 1),
        ...(e().params.strokes === 2 ? { silencerBlown: num(() => e().silencerBlown, (v) => (e().silencerBlown = v), 0, 1) } : {}),
      }));

      const quirks = {};
      for (const kind of applicableQuirks(featuresOf(spec, !!g.podRack.podOn(id)))) quirks[kind] = flag(() => q().quirks.has(kind), (v) => setQuirk(q().quirks, kind, v));
      const bulbs = bulbLamps(spec.dashStyle);
      if (bulbs.length) quirks.blownBulb = choice(['none', ...bulbs], () => q().quirks.blownLamp ?? 'none', (v) => setBlownBulb(q().quirks, v), 'the warning lamp whose bulb has gone: it never lights, at key-on or for its warning');
      if (q().canBodge) {
        quirks.exhaustBodge = flag(() => q().bodges.has('exhaust'), (v) => setBodge(q(), 'exhaust', v), 'a previous owner\'s loud aftermarket exhaust: louder, and a little more drive');
        quirks.lightBar = flag(() => q().bodges.has('lightBar'), (v) => setBodge(q(), 'lightBar', v), 'a light bar on the front rack, wired past the key: it lights only with the key off');
        quirks.lightBarOn = flag(() => q().bodges.barOn, (v) => { if (q().bodges.has('lightBar')) q().bodges.barOn = !!v; }, 'the light bar\'s toggle (9)');
        quirks.oddTyre = choice(['none', 'rear left', 'rear right'], () => oddTyreName(q()), (v) => setOddTyre(q(), v), 'a smaller tyre on one back corner: it pulls to that side');
      }
      out.quirks = group(() => quirks, 'tick one to give it that quirk');

      const tyres = {};
      WHEEL_NAMES.forEach((name, i) => {
        tyres[`${slug(name)}Psi`] = num(() => q().tyres.psi[i], (v) => { q().tyres.psi[i] = v; q().physics.applyParams(); }, 0.5, 7, 'psi');
      });
      tyres.frontTread = num(() => q().tyres.tread.front, (v) => (q().tyres.tread.front = v), 0, 1, '', '0 bald, 1 new');
      tyres.rearTread = num(() => q().tyres.tread.rear, (v) => (q().tyres.tread.rear = v), 0, 1, '', '0 bald, 1 new');
      out.tyres = group(() => tyres);
      out.strength = text(() => strengthOf(u().spec) ?? 'none', 'its hidden strength (hill, mud or tarmac): what the girls work out by riding');
      if (u().bodyAge && !u().barnFind) out.bodyWear = num(() => u().bodyAge.wear, (v) => u().bodyAge.set(v), 0, 1, '', 'how worn its body looks, 0 new to 1 derelict: grows with riding, rain, sun and nights out');
      return out;
    }, `${u().name}`);
  };
  const vehicles = group(() => Object.fromEntries(g.units.map((u) => [u.id, vehicle(u.id)])), 'every vehicle in this game');

  // Girls ------------------------------------------------------------------------------------------------------------------
  const girl = (id) => {
    const c = () => g.companions.find((o) => o.character.id === id);
    return group(() => ({
      state: text(() => c().state),
      free: text(() => { const a = c().availability(); return a.free ? 'yes' : `no: ${a.why}`; }),
      lookingAt: text(() => c().attention.describe()),
      hearing: text(() => `${Math.round((c().hearingK ?? 1) * 100)}%`),
      needs: group(() => Object.fromEntries(NEEDS.map((n) => [n, num(() => c().needs[n], (v) => (c().needs[n] = v), 0, 1, '', `how much she wants ${NEED_LABELS[n]} (0 met, 1 pressing)`)]))),
      mood: num(() => c().mood.value, (v) => (c().mood.value = v), -1, 1, '', 'how she has been feeling lately (-1 low, 1 high); it eases towards how her needs have been'),
      chose: text(() => describeMind(c().mind).chose),
      nearlyChose: text(() => describeMind(c().mind).nearly),
      thinking: text(() => describeMind(c().mind).next),
      lift: text(() => describeLift(c().lift, c().root.position, (k) => OFFER_KINDS[k]?.label ?? k), 'a lift to a far place she is on: what for, how, and how far off it is (the verb lift sends her up to the hut)'),
      agenda: choice(['none', ...AGENDA_IDS], () => c().agenda.id ?? 'none', (v) => c().agenda.set(v, c().params), 'what she has in mind for the day, which she is keener on all game and says early on'),
      remembers: text(() => c().memory.describe(), 'what has gone well or badly for her lately, and so what she is keener or warier of'),
      quadViews: text(() => c().opinion.describe(g.strengthIds(), g.strengthTruth), 'which quad she thinks best on a hill, in mud and on tarmac, from riding them'),
      memory: group(() => Object.fromEntries(REMEMBERED_KINDS.map((k) => [k, num(() => c().memory.weight(k), (v) => (c().memory.feel[k] = v), 0.1, 3, '', `how keen (over 1) or wary (under 1) she is of: ${OFFER_KINDS[k]?.label ?? k}`)]))),
      setOn: text(() => c().intent.describe((k) => OFFER_KINDS[k]?.label ?? k)),
      reacting: text(() => c().reactingText),
      controls: text(() => c().controlsText(), 'what her hands and feet are on at a quad\'s controls: the key, the starter, the choke, the cord, her toe on the gear lever, a glance at the dash (npc/controlHands.js)'),
      gesture: text(() => c().gestureText(), 'what her hands are doing with what she says: pointing at what it is about, talking with them, or still (npc/talkGestures.js)'),
      low: text(() => c().lowLookText(), 'whether she is down to look: kneeling by a wheel, ducked under the engine, crouched down, or stood (npc/lookingLow.js)'),
      ground: text(() => describeGait(c().gait), 'how the ground and the wind are taking her walk: rough, slippery, a strong wind, picking round a puddle, a slip (npc/groundGait.js)'),
      riding: text(() => describeStance(c().ridingStance, ridingNow(c())), 'how she sits the quad she is driving: leaning into a turn, up on the footboards over the rough (Jess for fun), sat back downhill (npc/ridingStance.js)'),
      reversing: text(() => describeShoulderLook(c().shoulderLook, c().fsm.is('driving')), 'whether she is looking over her shoulder backing up, and which (npc/shoulderLook.js)'),
      armSignal: text(() => (c().fsm.is('driving') ? describeArmSignal(c().drive?.armSignal) : 'not driving'), 'whether she has an arm out for a turn off the lane, on a quad with no indicators, and which (npc/girlControls.js)'),
      shake: text(() => `${c().rig.bodyShake.bustCm.toFixed(1)} cm`, 'how far her bust is moved from where it would be, by a bump, the seat\'s buzz or running (npc/bodyShake.js)'),
      flap: text(() => clothWindText(c().rig.clothWind), 'how far the wind blows her open shirt\'s fronts out, left and right (npc/clothWind.js)'),
      eyes: text(() => { const l = c().blink.lid; return l > 1 ? 'squeezed shut' : l > 0.98 ? 'shut' : l > 0.02 ? `${Math.round(l * 100)}% shut` : 'open'; }, 'how far her eyelids are down'),
      blinkRate: num(() => c().blink.rate, (v) => (c().blink.rate = v), 0.1, 5, '', 'how often she blinks, times the usual (about every 2 to 6 seconds)'),
      eyesShut: flag(() => c().blink.hold, (v) => (c().blink.hold = v), 'her eyes held shut, as if asleep'),
      gaze: text(() => describeGaze(c().gaze), 'where her eyes look from where her head faces: they go to what catches her eye before her head does (npc/eyeGaze.js)'),
      gazeHeld: choice(Object.keys(GAZE_HOLDS), () => c().gaze.held, (v) => (c().gaze.held = v), 'hold her eyes looking one way, to look at them; auto lets them follow what catches her eye'),
      face: text(() => c().expression.describe(), 'the expression she is wearing: her mood, a reaction or a laugh'),
      talkOpen: text(() => c().talk.open.toFixed(2), 'how far her mouth is open with her voice this moment, 0 shut (npc/mouthTalk.js); never under a helmet'),
      talkHeld: num(() => c().talk.held ?? 0, (v) => (c().talk.held = v > 0 ? v : null), 0, 1, '', 'hold her mouth open this far as if talking, to look at it (up to talkMost); 0 lets her voice open it'),
      faceHeld: choice(FACE_PICKS, () => c().expression.held ?? 'auto', (v) => pickFace(c().expression, v), 'hold her face in one expression; auto lets it follow what is going on'),
      helmet: text(() => g.headgear.describe(id), 'where her helmet is: on the hooks, on her head, on a seat or on the ground'),
      donning: text(() => c().donText(), 'what she is doing as she puts her helmet on: lifting it over her head, the strap, her goggles (npc/helmetDon.js)'),
      coat: text(() => g.coats.describe(id), 'whether she has a wax jacket on, and her hood up or down, or left it over a quad\'s rack or a gate'),
      jumper: text(() => g.layers.describeJumper(id), 'whether she has a jumper from the barn on, or tied round her waist (#186)'),
      sleeves: flag(() => !!c().outfit.sleevesUp, (v) => g.layers.setSleeves(id, v), 'her sleeves pushed or rolled up, as when she is working or hot: on a jumper or a shirt and tie done up (#186)'),
      outfit: choice(outfitsFor(c().character.outfitOdds), () => completeStyle(c().outfit.style).kind, (v) => c().setStyle({ ...completeStyle(c().outfit.style), kind: v }), 'what she has on top today'),
      plaidOpen: flag(() => completeStyle(c().outfit.style).plaidOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), plaidOpen: v }), 'a plaid shirt worn open over her polo'),
      cardiganOpen: flag(() => completeStyle(c().outfit.style).cardiganOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganOpen: v }), 'a cardigan worn open rather than buttoned (#868)'),
      cardiganOver: choice(CARDIGAN_UNDER.map(([k]) => k), () => completeStyle(c().outfit.style).cardiganOver, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganOver: v }), 'what she has on under a cardigan: her polo, a shirt, or a plaid buttoned over her polo'),
      cardigan: choice(Object.keys(picks(CARDIGAN_COLOURS)).filter((k) => k !== 'none'), () => pickName(CARDIGAN_COLOURS, completeStyle(c().outfit.style).cardigan), (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardigan: picks(CARDIGAN_COLOURS)[v] }), "her cardigan's wool: oatmeal, bottle green, navy or mustard"),
      cardiganButtons: num(() => completeStyle(c().outfit.style).cardiganButtons, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganButtons: Math.round(v) }), 0, 4, '', "buttons undone from the top on a buttoned cardigan (0 to 4; worn open, all five are)"),
      cardiganPushed: flag(() => completeStyle(c().outfit.style).cardiganPushed, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganPushed: v }), "her cardigan's sleeves pushed up her forearms, as Jess wears hers"),
      rugby: choice(Object.keys(RUGBY_PICKS), () => rugbyPick(completeStyle(c().outfit.style).rugby), (v) => c().setStyle({ ...completeStyle(c().outfit.style), rugby: RUGBY_PICKS[v] }), "her rugby shirt's hoops: navy and gold, bottle green and white, red and navy, or burgundy and sky blue (#869)"),
      rugbyButtons: num(() => completeStyle(c().outfit.style).rugbyButtons, (v) => c().setStyle({ ...completeStyle(c().outfit.style), rugbyButtons: Math.round(v) }), 0, 2, '', "her rugby shirt's two buttons, how many undone from the top"),
      popped: flag(() => completeStyle(c().outfit.style).popped, (v) => c().setStyle({ ...completeStyle(c().outfit.style), popped: v }), 'her collar popped'),
      tieLoose: flag(() => completeStyle(c().outfit.style).tieLoose, (v) => c().setStyle({ ...completeStyle(c().outfit.style), tieLoose: v }), 'a shirt and tie loosened rather than done right up'),
      ponytail: flag(() => completeStyle(c().outfit.style).ponytail, (v) => c().setStyle({ ...completeStyle(c().outfit.style), ponytail: v }), 'her hair tied back in a ponytail today'),
      shirtOverPolo: flag(() => completeStyle(c().outfit.style).shirtOverPolo, (v) => c().setStyle({ ...completeStyle(c().outfit.style), shirtOverPolo: v }), 'a shirt and tie worn over her polo'),
      shirtButtons: num(() => shirtButtonsUndone(completeStyle(c().outfit.style)), (v) => c().setStyle(withShirtButtons(completeStyle(c().outfit.style), Math.round(v))), 0, 8, '', 'buttons undone on a buttoned plaid or a shirt and tie (0: done right up, to all of them: a shirt has 7, a plaid 8; on a shirt and tie, any loosens the tie)'),
      underOpen: num(() => completeStyle(c().outfit.style).underOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), underOpen: Math.round(v) }), 0, 5, '', 'in two polos, buttons undone on hers under the other'),
      hat: choice(Object.keys(picks(HAT_COLOURS)), () => pickName(HAT_COLOURS, c().outfit.style?.hat), (v) => c().setStyle({ ...completeStyle(c().outfit.style), hat: picks(HAT_COLOURS)[v] }), 'her woolly hat today, dealt on a frosty day (none takes it off); off under her helmet or her hood'),
      bobble: flag(() => !!c().outfit.style?.bobble, (v) => c().setStyle({ ...completeStyle(c().outfit.style), bobble: v }), 'a bobble on her woolly hat'),
      gloves: choice(Object.keys(picks(GLOVE_COLOURS)), () => pickName(GLOVE_COLOURS, c().outfit.style?.gloves), (v) => c().setStyle({ ...completeStyle(c().outfit.style), gloves: picks(GLOVE_COLOURS)[v] }), 'her gloves today, dealt on a frosty day (none takes them off)'),
      sunglasses: flag(() => !!c().outfit.style?.sunglasses, (v) => c().setStyle({ ...completeStyle(c().outfit.style), sunglasses: v }), 'sunglasses pushed up on her head, dealt on a bright day (not with a hat on); off under her helmet'),
      hairBand: choice(Object.keys(picks(HAIR_BAND_COLOURS)), () => pickName(HAIR_BAND_COLOURS, c().outfit.style?.hairBand), (v) => c().setStyle({ ...completeStyle(c().outfit.style), hairBand: picks(HAIR_BAND_COLOURS)[v] }), 'a hair band holding her hair back, dealt on a windy day (not with a hat or sunglasses on); off under her helmet'),
      bottoms: choice(Object.keys(BOTTOM_KINDS).filter((k) => k !== 'dungarees'),() => completeStyle(c().outfit.style).bottoms ?? 'shorts', (v) => c().setStyle({ ...completeStyle(c().outfit.style), bottoms: v }), 'her bottoms today, dealt by the day\'s warmest (never shorts in the cold or the snow): shorts, jeans (tucked into her wellies), leggings or joggers'),
      socks: choice(Object.keys(picks(SOCK_COLOURS)), () => pickName(SOCK_COLOURS, c().outfit.style?.socks), (v) => c().setStyle({ ...completeStyle(c().outfit.style), socks: picks(SOCK_COLOURS)[v] }), 'thick socks folded over her welly tops (none takes them off; not shown in trainers)'),
      dungarees: flag(() => bottomsOf(completeStyle(c().outfit.style)) === 'dungarees', (v) => c().setStyle(withDungarees(completeStyle(c().outfit.style), v)), 'dungarees in place of her long bottoms, tucked into her wellies (#870); into them from her shorts puts her in jeans\' weather'),
      strapDown: flag(() => !!completeStyle(c().outfit.style).strapDown, (v) => c().setStyle({ ...completeStyle(c().outfit.style), strapDown: v }), 'one of her dungarees\' straps let down, hanging behind her, as Jess often wears them'),
      sideOpen: flag(() => !!completeStyle(c().outfit.style).sideOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), sideOpen: v }), 'the upper button at her dungarees\' left hip undone, her top showing through'),
      dungareesColour: choice(Object.keys(picks(DUNGAREE_COLOURS)).filter((k) => k !== 'none'), () => pickName(DUNGAREE_COLOURS, completeStyle(c().outfit.style).dungareesColour), (v) => c().setStyle({ ...completeStyle(c().outfit.style), dungareesColour: picks(DUNGAREE_COLOURS)[v] }), 'her dungarees\' cloth: mid-blue denim or faded navy drill'),
      gilet: choice(Object.keys(picks(GILET_COLOURS)), () => pickName(GILET_COLOURS, c().outfit.style?.gilet), (v) => c().setStyle({ ...completeStyle(c().outfit.style), gilet: picks(GILET_COLOURS)[v] }), 'her quilted gilet today, dealt on a cool day (none takes it off): over her top, under a jumper she fetches and a wax jacket'),
      quilt: choice(QUILTS, () => completeStyle(c().outfit.style).quilt, (v) => c().setStyle({ ...completeStyle(c().outfit.style), quilt: v }), 'how her gilet is quilted: in diamonds or in channels across her'),
      giletChest: flag(() => !!c().outfit.style?.giletChest, (v) => c().setStyle({ ...completeStyle(c().outfit.style), giletChest: v }), 'a chest pocket on her gilet as well as the two hip pockets'),
      trainers: flag(() => !!c().outfit.style?.trainers, (v) => c().setStyle({ ...completeStyle(c().outfit.style), trainers: v }), 'white trainers in place of her wellies, dealt on a dry warm day'),
      mud: num(() => c().mucky.mud, (v) => (c().mucky.mud = v), 0, 1, '', 'how muddy her jeans are'),
      dust: num(() => c().mucky.dust, (v) => (c().mucky.dust = v), 0, 1, '', 'how dusty her hair and face are'),
      grease: num(() => c().mucky.grease ?? 0, (v) => (c().mucky.grease = v), 0, 1, '', 'grease on her clothes from working at the bench without her boiler suit; the hose shifts it slowly'),
      hands: num(() => c().mucky.hands ?? 0, (v) => (c().mucky.hands = v), 0, 1, '', 'grease on her hands from the bench or the dipstick; she wipes them on her shorts, and the hose clears them'),
      smear: num(() => c().mucky.smear ?? 0, (v) => (c().mucky.smear = v), 0, 1, '', 'the smear down the fronts of her thighs from wiping her hands; the hose shifts it slowly'),
      overalls: flag(() => !!c().outfit.overalls, (v) => c().setOveralls(v ? suitColour(id) : null), 'her boiler suit on over everything, as for a job at the bench'),
      soaked: num(() => c().soaked.soak, (v) => (c().soaked.soak = c().soaked.hair = v), 0, 1, '', 'how soaked through she is from the rain (her hair, shorts and top go dark; once soaked she gets cold and shivers)'),
      cold: ro(() => c().soaked.cold, '', 'how cold the rain has made her: it follows how soaked she is and the day, and eases by a fire, a heater or in a jumper'),
      shiver: ro(() => c().shiverNow ?? 0, '', 'how much she is shivering walking, sat or driving (hunched, shoulders up, shaking), from how cold she is: stood about she wraps her arms round herself instead'),
      flush: num(() => c().complexion.flush, (v) => (c().complexion.flush = v), 0, 1, '', 'the pink the cold, the wind and a fast ride bring to her cheeks, nose and ears (it eases back to what the weather gives)'),
      pale: num(() => c().complexion.pale, (v) => (c().complexion.pale = v), 0, 1, '', 'how pale the cold makes the rest of her face'),
      warm: num(() => c().complexion.warm, (v) => (c().complexion.warm = v), 0, 1, '', 'the warm flush the heat brings to her face and the back of her neck'),
      freckles: num(() => c().complexion.base, (v) => (c().complexion.base = v), 0, 1, '', 'how freckled she is (Jess 1, Amy 0); the season sets how many show, most in summer'),
      poloOpen: num(() => c().outfit.poloOpen ?? 0, (v) => c().setPoloOpen(v), 0, 5, '', "how many of her polo's buttons are undone (0 to 5)"),
      fitted: text(() => describeFitting(c().rig), 'her last change of clothes: what was built again, what was kept and how long it took'),
      pairedWith: text(() => g.pairState(id)),
      askingAlong: text(() => g.askAlongState(id)),
      practising: text(() => g.practising.describe(id)),
      waiting: text(() => c().waitingText()),
      ...where(id),
      quadCare: num(() => g.quadCare.care[id], (v) => (g.quadCare.care[id] = v), 0, 1, '', 'how much she cares about her quad'),
      favour: num(() => g.favour.scores[id], (v) => (g.favour.scores[id] = v), -30, 30, '', 'how she rates you'),
      standing: ro(() => g.favour.standing(id)),
      favoured: text(() => g.favour.mood(id), 'favoured, neglected or even, from how you have treated her beside the other'),
      autonomy: flag(() => c().params.ownMind, (v) => (c().params.ownMind = v), 'does things on her own when left standing about'),
      speech: flag(() => c().params.voice, (v) => (c().params.voice = v), 'talks at all'),
      tripsRoundTheBack: num(() => g.romance.girls[id].visits, (v) => (g.romance.girls[id].visits = Math.round(v)), 0, 6),
      lockedIn: flag(() => g.romance.girls[id].locked, (v) => {
        g.romance.girls[id].locked = v;
        if (v) g.favour.lock(id, g.romance.p.lockScore);
        else g.favour.unlock(id);
      }),
      skills: group(() => Object.fromEntries(Object.keys(g.skills.levels[id]).map((s) => [s, num(() => g.skills.level(id, s), (v) => g.skills.set(id, s, v), 0, 1)]))),
      ...(id === 'amy' && { drivingTest: text(() => g.drivingTest.describe(g.farm.day), 'where she is with her driving test') }),
      lessonsPassed: text(() => [...g.lessons.passed[id]].join(', ') || 'none', 'the driving lessons she has passed you on'),
      tune: girlTune(c().name),
    }), id);
  };
  /** Her own build and her pillion riding, side by side: "Amy" straight in, "Amy pillion" in a folder. */
  const girlTune = (name) => {
    const own = getTuningGroups().find((x) => x.name === name);
    const pillion = getTuningGroups().find((x) => x.name === `${name} pillion`);
    return group(() => ({ ...(own ? valuesOf(own) : {}), ...(pillion ? { pillion: group(() => valuesOf(pillion)) } : {}) }));
  };
  const girls = group(() => Object.fromEntries(g.companions.map((c) => [c.character.id, girl(c.character.id)])), 'Amy and Jess');

  // You, the day, sound --------------------------------------------------------------------------------------------------
  const player = group(() => ({
    ...where('me'),
    road: text(() => describeRoadUnder(g), 'the road under you (or the quad you ride): which one, its surface and how far from its middle (world/roads.js)'),
    pitch: num(() => g.player.pitch * DEG, (v) => (g.player.pitch = v / DEG), -88, 88, '°', 'up is positive'),
    flying: flag(() => !!g.player.flying, (v) => g.setFlying(v), 'free-fly: no gravity, no walls'),
    riding: text(() => (g.riddenUnit ? g.riddenUnit.id : 'on foot')),
    call: flag(() => false, (v) => v && g.mindsHost.callThem(), 'set to true: whistle for the girls, as Call them on your wheel does: those who can walk to you come, those further off say where they are'),
  }), 'you');

  const w = () => g.weather;
  const weather = group(() => ({
    kind: choice(Object.keys(WEATHER_KINDS), () => w().kind, (v) => g.weatherHost.setKind(v)),
    rain: num(() => w().rain, (v) => g.weatherHost.setRain(v), 0, 1, '', 'falling now'),
    snow: num(() => w().snow, (v) => g.weatherHost.setSnow(v), 0, 1, '', 'snowing now'),
    snowCover: num(() => w().cover, (v) => g.weatherHost.setSnowCover(v), 0, 1, '', 'how far the ground and seats are under snow'),
    snowTops: ro(() => g.worldSnow?.look.tops ?? 0, '', 'how far roofs, hedge tops, branches and props are under snow (the ground\'s cover times a little more; it shows once a snowy game or snowCover has coated them)'),
    yardCleared: ro(() => g.weatherHost.yardCleared(), '', 'how much of the yard the RB300\'s snow blade has cleared, 0 to 1 (`plough yard` clears it, `plough fill` fills it in again)'),
    snowMelt: ro(() => g.worldSnow?.look.wet ?? 0, '', 'how damp the bare roofs and walls look from a melt, 0 to 1'),
    stream: num(() => g.world.streamLevel.level, (v) => g.setStreamLevel(v), 0, 1, '', 'how high the stream stands, low to full (the ford deepens and runs faster)'),
    wet: num(() => w().wet, (v) => (w().wet = v), 0, 1, '', 'how wet the ground is'),
    temperature: num(() => w().temperature, (v) => g.weatherHost.setTemperature(v), -15, 35, '°C'),
    season: choice(SEASONS, () => g.season, (v) => g.reloadAsSeason(v), 'the season of the farm\'s date (spring, summer, autumn, winter); setting it loads the game again with ?season= (it shapes the weather, the daylight, the ground and the trees)'),
    date: text(() => g.seasonText(), 'the farm\'s date, its season and the length of the daylight'),
    autumn: text(() => (g.autumn ? 'an autumn day: turned leaves, conkers, a slippery wood' : 'not an autumn day (set season)'), 'whether it is autumn (decided as the farm loads)'),
    frost: ro(() => w().frost),
    roadWet: num(() => g.world.roadWet.value, (v) => g.world.roadWet.set(v), 0, 1, '', 'how wet and shiny the tarmac is (it takes rain at once and dries in the sun and wind, in patches)'),
    lane: num(() => g.world.wear.laneMean(), (v) => g.world.wear.setLane(v), 0, 1, '', 'how rutted the green lane and the boundary track are, 0 sound to 1 a bog (the lane wears and recovers on its own as well)'),
    puddleIce: num(() => g.world.puddleIce.thickness[0] ?? 0, (v) => g.world.puddleIce.setAll(v), 0, 1, '', 'how thick the ice is on every puddle (0 open water; it then follows the temperature again)'),
    breakIce: flag(() => !g.world.puddleIce.thickness.some((_, i) => g.world.puddleIce.isIce(i)), (v) => v && g.world.puddleIce.breakAll(), 'on: every puddle\'s ice breaks now'),
    pondIce: num(() => Math.max(0, ...g.world.pondIce.thickness), (v) => g.world.pondIce.setAll(v), 0, 1, '', 'how thick the ice is on the ponds (0 open water; it then follows the temperature again)'),
    breakPondIce: flag(() => !g.world.pondIce.thickness.some((_, i) => g.world.pondIce.isIce(i)), (v) => v && g.world.pondIce.breakAll(), 'on: the ice on every pond breaks now'),
    riverIce: num(() => Math.max(0, ...g.world.riverIce.thickness), (v) => g.world.riverIce.setAll(v), 0, 1, '', 'how far the ice has grown out from the river\'s and the stream\'s banks (0 none; never the middle; it then follows the temperature again)'),
    chill: ro(() => w().chill),
    damp: ro(() => w().damp),
    band: text(() => w().band),
    wind: ro(() => w().wind),
    windNow: ro(() => g.wind.strength),
    windHeading: num(() => Math.round(((g.wind.heading * 180) / Math.PI + 360) % 360), (v) => g.wind.setHeading((v * Math.PI) / 180), 0, 360, '°', 'the way the wind blows towards, in degrees from south (z) round towards east (x)'),
    strike: flag(() => g.thunder.flash > 0.05, (v) => v && g.strikeNow(), 'on: a flash of lightning now, somewhere in the hills (thunder follows)'),
    storm: ro(() => w().storm),
    gust: flag(() => g.wind.gust > 0.05, (v) => v && g.wind.blowGust(), 'on: a gust now'),
    time: num(() => g.daylight.hour, (v) => g.weatherHost.setTime(v), 0, 30, 'h', 'time of day, hours after midnight (past 24 is the same night going on)'),
    clock: text(() => g.daylight.text()),
    forecast: text(() => g.forecast.describe(g.daylight.hour), 'what the barn board says and what the day will do'),
    turn: flag(() => !!g.weather.from, (v) => v && g.weatherHost.turnNow(), 'on: the weather turns now (to what the forecast has, else something believable)'),
    darkness: ro(() => g.daylight.darkness),
    mist: num(() => g.mist.level, (v) => g.setMist(v), 0, 1, '', 'mist in the barley hollow (setting it holds it there; mistAuto lets the day decide)'),
    mistAuto: flag(() => g.mist.forced === null, (v) => v && g.setMist(null), 'on: the day decides the mist again'),
    rainbow: num(() => g.rainbow.strength, (v) => g.setRainbow(v), 0, 1, '', 'a rainbow opposite the sun, which has to be up (setting it holds it there; rainbowAuto lets the weather decide)'),
    rainbowAuto: flag(() => g.rainbow.forced === null, (v) => v && g.setRainbow(null), 'on: a shower with the sun out decides the rainbow again'),
  }), 'the day');

  const gAll = group(() => ({
    autonomy: flag(() => g.girlsAuto, (v) => g.setGirlsAuto(v), 'off: they start nothing on their own, but follow and answer you'),
    speech: flag(() => g.companions.every((c) => c.params.voice), (v) => g.companions.forEach((c) => (c.params.voice = v)), 'off: they say nothing out loud'),
    dares: text(() => g.dares.describe()),
    girlBench: text(() => g.girlBench.describe()),
    girlShed: text(() => g.mindsHost.girlShed.shed.describe(), 'a girl at the compressor or the parts washer'),
    phoneCall: text(() => g.phoneCalls.describe()),
    cars: text(() => g.describeCars(), "the girls' cars: who's in them, who has them, when each girl next takes hers out"),
    arrival: text(() => g.describeArrival(), 'this morning: who came in your car, who is still sat in hers and when she gets out'),
    workLight: text(() => g.workLight.describe()),
    trailerGuide: text(() => g.trailerGuide.describe()),
    moverWatch: text(() => g.mindsHost.moverWatch.watch.describe(), 'a girl watching the vehicle mover load or unload'),
  }), 'both girls');
  const farm = group(() => ({
    muck: num(() => g.muck.load, (v) => g.farmJobs.debugSetMuck(v), 0, 1, '', 'muck in the tipping trailer'),
    laid: ro(() => g.muck.laid, '', 'patches laid on the stubble this job'),
    hensHunger: num(() => g.farmAnimals.hunger.hens, (v) => (g.farmAnimals.hunger.hens = Math.max(0, Math.min(1, v))), 0, 1, '', 'how hungry the hens are, 0 fed to 1 starving'),
    pigHunger: num(() => g.farmAnimals.hunger.pig, (v) => (g.farmAnimals.hunger.pig = Math.max(0, Math.min(1, v))), 0, 1, '', 'how hungry the pig is, 0 fed to 1 starving'),
    feedBucket: num(() => g.feedBucket.feed, (v) => g.feedBucket.setFeed(v), 0, 1, '', 'feed in the bucket, 0 empty to 1 full'),
    feedJob: flag(() => g.jobBoard.has('feed'), (v) => v && g.debugAnimals('job'), 'the feeding job is on the board (setting it puts it there)'),
    hensScatter: flag(() => false, (v) => v && g.debugAnimals('scatter'), 'set to true: the hens scatter'),
    muckDone: flag(() => g.muck.done, (v) => v && g.farmJobs.debugFinishMuck(), 'the muck job is done (ticks the board)'),
    bonfire: text(() => `${g.bonfire.state}, ${g.bonfire.piled} on the pile, ${Math.round(g.bonfire.intensity * 100)}% blaze`, 'the bonfire (world/bonfire.js)'),
    radios: flag(() => g.radioUnits().some((u) => u.quad.radio.on), (v) => g.setAllRadios(v), 'every radio in the Tor, the Crag and the cars: set on or off together'),
    keys: text(() => g.keyBoard.describe(), 'where each farm vehicle\'s key and spare is (workshop/keyBoard.js); the key command moves them'),
    tools: text(() => g.toolBoard.describe(), 'where each tool in the kit is: the toolbox, the board over the bench, your hands, lying, or with Jess (workshop/toolBoard.js, #517); the tool command moves them'),
    manual: text(() => g.bench.manual.describe(), 'the workshop manual on the bench: the page it is open at, who turned it there, and the steps on the card (workshop/manualHost.js, #221); the manual command turns it'),
    manualSteps: flag(() => g.bench.manual.guide, (v) => g.bench.manual.setGuide(v), 'the steps on the bench card and on a job by hand: off, the workshop manual is the only place they are (#221)'),
    handJob: text(() => g.bench.hand.describe(), 'the job done by hand on the vehicle at the bench, and its step (workshop/handJobHost.js, #220); the byhand command starts one'),
    toolboxOpen: flag(() => g.toolbox.open > 0.5, (v) => g.toolBoard.debugOpen(v), 'the toolbox stands open on its trays (setting it opens it where it stands)'),
    yardJobs: text(() => g.yardPick.describe(), "the vehicle by the open toolbox and the toolbox's jobs on each of its parts (workshop/yardPick.js, #1616); scene yardToolbox sets one up"),
    hut: text(() => g.hutHost.describe(), "the shepherd's hut stove and kettle (world/hut.js)"),
    hutLit: flag(() => g.hutHost.stove.burning, (v) => (v ? g.hutHost.debugLight() : g.hutHost.debugPutOut()), "the hut's stove is lit (setting it lights it at full heat with the kettle boiled)"),
    hutDoorOpen: flag(() => g.hutHost.door.isOpen, (v) => g.hutHost.debugDoor(v), "the hut's door is open (setting it swings it, as a girl would)"),
    bonfireLit: flag(() => g.bonfire.burning, (v) => (v ? g.debugLightFire() : g.bonfire.putOut()), 'the bonfire is lit (setting it builds the pile and lights it)'),
    hay: text(() => (g.hay ? `${g.hay.describe()}; ${g.hayLoading.describe()}` : 'no hay patch on this farm'), 'the hay job (world/haymaking.js): its stage, bales and who is loading'),
    spray: text(() => (g.spray ? g.spray.describe() : 'no spray field on this farm'), 'the spraying job (world/spraying.js): its stage, coverage, tank and boom'),
    sprayTank: num(() => g.spray?.tank ?? 0, (v) => g.spray && (g.spray.tank = Math.max(0, Math.min(1, v))), 0, 1, '', 'the sprayer tank, 0 empty to 1 full'),
    sprayBoom: flag(() => !!g.spray?.boomWant, (v) => g.fieldWork.debugSpray(v ? 'out' : 'in'), 'the sprayer boom is folded out'),
    sprayDone: flag(() => g.spray?.done ?? false, (v) => g.fieldWork.debugSpray(v ? 'done' : 'clear'), 'the field is sprayed (setting it ticks the board; clearing makes it need spraying again)'),
    harrow: text(() => (g.harrow ? g.harrow.describe() : 'no harrow field on this farm'), 'the harrowing job (world/harrowing.js): its stage, how much is combed and the tines'),
    harrowTines: flag(() => !!g.harrow?.downWant, (v) => g.fieldWork.debugHarrow(v ? 'down' : 'up'), 'the harrows\' tines are down on the ground'),
    harrowed: flag(() => g.harrow?.done ?? false, (v) => g.fieldWork.debugHarrow(v ? 'done' : 'clear'), 'the field is harrowed (setting it ticks the board; clearing makes it need harrowing again)'),
    mowing: text(() => (g.mowGrid ? g.mowGrid.describe(g.farm.day) : 'no lawns on this farm'), 'the mowing job (world/mowing.js): how much of the lawns is cut today'),
    mowed: flag(() => !!g.mowGrid && g.mowGrid.done(g.farm.day), (v) => g.mowGrid && (v ? g.debugFinishMowing() : g.debugGrowLawns()), 'the lawns are mown (setting it cuts both and ticks the board; clearing lets them grow back)'),
    hayTracks: text(() => g.grassTracks?.describe() ?? 'no hay patch on this farm', 'the lines wheels have pressed in the long grass (world/grassTracks.js)'),
    hayTracksLifted: flag(() => !g.grassTracks?.live, (v) => v && g.fieldWork.debugHayTracksClear(), 'the grass in the hay patch is standing (setting it to true lifts every track at once)'),
    hayStacked: ro(() => g.hay?.stacked ?? 0, '', 'hay bales stacked in the Dutch barn (kept from day to day)'),
    hayDone: flag(() => g.jobBoard.finished.has('hay'), (v) => v && g.fieldWork.debugHayStage('done'), 'the hay job is done (ticks the board)'),
    silageDone: flag(() => g.jobBoard.finished.has('silage'), (v) => v && g.farmJobs.debugFinishSilage(), 'the silage job is done (ticks the board)'),
    splitter: flag(() => !!g.splitterFitted, (v) => g.logStack && g.tractorWork.fitSplitter(!!v), 'the log splitter is fitted on the tractor in place of the bale spike'),
    logsStacked: num(() => g.logStack?.count ?? 0, (v) => g.logStack && (g.logStack.count = Math.max(0, Math.min(g.splitterParams.capacity, Math.round(v))), g.stackView.set(g.logStack.count)), 0, 120, '', 'logs on the stack at the wood (kept from day to day)'),
    logsDone: flag(() => g.jobBoard.finished.has('logs'), (v) => v && g.farmJobs.debugFinishLogs(), 'the log job is done (ticks the board)'),
    spikeLift: num(() => g.baleRig.lift.lift, (v) => { g.baleRig.lift.lift = Math.max(0, Math.min(1, v)); }, 0, 1, '', 'the bale spike arms, 0 down to 1 up'),
    snowJob: text(() => g.farmJobs.describeSnowJob(), 'clearing the snow off the yard and the drive (#1346): the share cleared, read from the grid, and whether the job is on (`job snow board` puts it up)'),
    service: text(() => (g.serviceJob ? `${g.serviceJob.name}: ${g.serviceJob.kinds.join(', ')} (${g.serviceJob.left.size} left)` : 'no service job on the board'), 'the service job on the barn board'),
    purse: num(() => g.market.purse, (v) => g.debugSetPurse(v), 0, 100000, '£', 'money in the tin, for second-hand buying'),
    tin: text(() => `£${g.market.purse} in the tin (${['a coin or two', 'change', 'stacks of coins', 'bundles of notes', 'notes over the rim'][tinLevel(g.market.purse)]}); ${g.market.ledger.length ? g.market.ledger.map(ledgerText).join('; ') : 'no deals yet'}`, 'what is in the money tin and the last few deals'),
    market: text(() => g.describeMarket(), 'the ads on the barn board and what you have bought (farm/classifieds.js)'),
    ads: flag(() => g.market.ads.length > 0, (v) => (v ? g.debugDealAds() : g.debugClearAds()), 'there are ads on the barn board (setting it puts some up, or takes them down)'),
    buy: choice(Object.keys(FOR_SALE), () => g.market.bought.at(-1)?.specId ?? 'none', (v) => debugBuy(g, v), 'buy one of a model now, as from the board, a second if the farm has one (#1343); the mover brings it later today, or it is here when the next day loads (mover bring sets her off now)'),
    delivery: text(() => g.trafficHost.mover.status, 'the vehicle mover (#1347): what she is bringing and where she is, or when the next is due (mover bring sets her off now)'),
    sell: choice(Object.keys(FOR_SALE), () => g.market.collections.at(-1)?.id ?? 'none', (v) => { const item = g.sellable().find((x) => x.unit.model === v && !x.why); if (item) g.sellUnit(item); }, 'sell one of a model on the farm now, as from the board (#1348): the mover collects it later today (mover collect sets her off now), or it goes in the morning'),
    collection: text(() => g.trafficHost.collector.status, 'the vehicle mover collecting what you sold (#1348): what she has come for, where she is with it and what she is waiting for, or when she is due (mover collect sets her off now)'),
    shed: text(() => g.describeShed(), 'the shed kit in the barn: what is standing, what is on the way (farm/shed.js)'),
    compressor: flag(() => g.shed.has('compressor', g.farm.day), (v) => g.giveShedPiece('compressor', v), 'the compressor is in the barn (setting it stands it there at once, or takes it away)'),
    washer: flag(() => g.shed.has('washer', g.farm.day), (v) => g.giveShedPiece('washer', v), 'the parts washer is in the barn (setting it stands it there at once, or takes it away)'),
    pit: flag(() => g.shed.has('pit', g.farm.day), (v) => g.giveShedPiece('pit', v), 'the inspection pit is in the big bay (setting it opens it at once, or fills it in)'),
    pitCover: num(() => g.shedView.pitHost.cover.covered, (v) => g.shedView.pitHost.setCovered(v), 0, 4, 'm', 'how much of the inspection pit its cover is over, from the drum end (#329): 0 wound right back, 3.98 right over'),
    pitState: text(() => g.shedView.pitHost.describe(), 'the inspection pit: its cover, who is down in it and what is over it'),
    board: text(() => g.jobBoard.lines().map((l) => `${l.done ? '[x]' : '[ ]'} ${l.text}`).join('; ') || 'nothing on', "today's jobs on the barn door"),
    records: text(() => g.records.lines().map((l) => `${l.label}: ${l.text}`).join('; '), 'the bests on the barn board'),
    challenges: text(() => g.describeChallenges(), 'the chalkboard challenges: the bests, and the cold-start clock'),
    coldStart: flag(() => g.coldRun.active, (v) => (v !== g.coldRun.active ? g.startColdStart() : null), 'the cold-start clock is running (setting it starts it, or calls it off)'),
    lineUp: text(() => { const r = g.lineUpNow(); return `${r.score} / 100 with ${r.inBays} in the bays${r.ok ? '' : ` (${r.why})`}`; }, 'how the quads stand in the yard bays now, without putting it on the board'),
    judgeLineUp: flag(() => false, (v) => v && g.judgeLineUp(), 'judge the line-up now and put it on the board'),
    day: text(() => g.farmText(), 'the farm that remembers: which day it is and when it last saved (the save command does the rest)'),
    show: text(() => g.describeShow(), 'the farm show on the last Sunday of a month (farm/showDay.js): today, and the rosettes won'),
    showday: flag(() => g.isShowToday(), (v) => (g.showForced = v), 'make today show day (call it a day at the calendar to be judged; the last quad you rode is the entry)'),
    briefing: flag(() => g.briefing.active, (v) => (v ? g.startBriefing() : g.briefing.skip()), "Amy's briefing of the day (npc/briefing.js): setting it on starts it at once, off cuts it short"),
    earlier: text(() => g.earlier.describe(g.dayEvents.list), 'what the girls would bring up from earlier in the day, and when (npc/earlier.js)'),
    story: text(() => g.storyNow().join(' '), "the day's story as it would read on the end-of-day card now (farm/dayStory.js)"),
    goinghome: text(() => g.describeGoingHome(), 'the girls going home when you call it a day (npc/goingHome.js): who is walking to her car, driving off or gone (save home sends them now)'),
    calendar: text(() => g.endOfDayNow().text, 'what the barn calendar says about calling it a day (save day does it at once)'),
    ask: group(() => ({
      race: text(() => g.askNow('race').join('; ') || 'nothing in the way', 'what would stop asking for the lap race working now'),
      drag: text(() => g.askNow('drag').join('; ') || 'nothing in the way', 'what would stop asking for the drag race working now'),
      climb: text(() => g.askNow('climb').join('; ') || 'nothing in the way', 'what would stop asking for the hill climb working now'),
      cones: text(() => g.askNow('cones').join('; ') || 'nothing in the way', 'what would stop asking for the cone course working now'),
      last: text(() => g.lastAsk ?? 'none', 'why the last ask came to nothing'),
    }), 'asking the girls for a race, a drag run or the climb'),
    cones: text(() => `${g.coneCourse.active ? `${g.coneCourse.girl} (${g.coneCourse.phase})` : g.coneCourse.youArmed ? 'you are asked for' : 'idle'}; ${g.coneField.downCount} of ${g.coneField.cones.length} cones down`, 'the cone course'),
    climb: text(() => (g.hillClimb.active ? `${g.hillClimb.girl} (${g.hillClimb.phase})` : g.hillClimb.youArmed ? 'you are asked for' : 'idle'), 'the hill climb'),
  }), 'farm jobs');
  const wildlife = group(() => ({
    rabbits: ro(() => g.rabbits.rabbits.filter((r) => r.mode !== 'down').length, '', 'rabbits above ground (the rest are in the hedge)'),
    caught: ro(() => g.rabbits.rabbits.filter((r) => r.mode === 'caught').length, '', 'rabbits frozen in a headlight'),
    pheasants: text(() => g.pheasants.birds.map((b) => b.mode).join(', ') || 'none', 'each pheasant: hidden, fly or gone'),
    flush: flag(() => false, (v) => v && g.farmBirdsHost.flushPheasant(), 'set to true: the nearest pheasant bursts out as if you had come up to it'),
  }), 'rabbits and pheasants');
  const cat = group(() => ({
    mode: text(() => `${g.cat.mode}${g.cat.perchId != null ? ` on ${g.cat.perchId}` : ''}`, 'what the cat is doing (sit, walk, seek, sleep, flee, hide, greeted, curl...) and what it is on'),
    purring: ro(() => (g.cat.purring ? 1 : 0), '', 'whether the cat is purring'),
    call: flag(() => false, (v) => v && g.debugCat('call'), 'set to true: the cat is put down a few metres in front of you'),
    shoo: flag(() => false, (v) => v && g.debugCat('shoo'), 'set to true: shoo the cat as if you had pressed E at it'),
    perch: flag(() => false, (v) => v && g.debugCat('perch'), 'set to true: warm the nearest open vehicle and put the cat asleep on it'),
    shelter: flag(() => g.catForceShelter, (v) => g.debugCat('shelter', v), 'keep the cat in the barn whatever the weather'),
  }), 'the barn cat');
  const dog = group(() => ({
    mode: text(() => `${g.dog.mode}${g.dog.riding ? ` on ${g.dog.rackId}` : ''}${g.dog.target ? ` after ${g.dog.target}` : ''}`, 'what the dog is doing (idle, wander, sniff, follow, seek, hop, ride, down, chase, nip, dodge) and what she is on or after'),
    call: flag(() => false, (v) => v && g.debugDog('call'), 'set to true: the dog is put down a few metres in front of you'),
    ride: flag(() => g.dog.riding, (v) => (v ? g.debugDog('ride') : g.debugDog('down')), 'true: put the dog on the rear rack of the quad you are on; false: get her down'),
    chase: flag(() => false, (v) => v && g.debugDog('chase'), 'set to true: the dog goes after the nearest moving vehicle'),
    bark: flag(() => false, (v) => v && g.debugDog('bark'), 'set to true: the dog barks'),
  }), 'the farm dog');
  const fence = group(() => ({
    on: flag(() => g.fence.live, (v) => { g.fenceParams.live = v ? 1 : 0; }, 'whether the electric fence on the hill is switched on'),
    last: text(() => (g.fence.lastZap ? `${g.fence.lastZap.id} (${g.fence.lastZap.kind})` : 'nobody yet'), 'who last got a jolt from it'),
    zap: flag(() => false, (v) => v && g.debugZapFence(), 'set to true: you (or the quad you are on) catch the wire now'),
  }), 'the electric fence across the hill pasture');
  const generator = group(() => ({
    now: text(() => g.power.describeGenerator(), 'whether it runs, its fuel and what it powers'),
    fuel: num(() => g.generator.fuel, (v) => g.power.debugGeneratorFuel(v), 0, 20, ' L', 'diesel in the tank (setting it switches the set off)'),
    running: flag(() => g.generator.running, (v) => (v ? g.power.debugGeneratorPull() : g.power.switchGeneratorOff()), 'set to true: pull the cord once (it may not catch); false: switch it off'),
  }), 'the diesel generator outside the barn');
  const lying = group(() => ({
    now: text(() => g.lost.describe(), 'what is lying out in the field, what Jess has kept and who is fetching'),
    ...Object.fromEntries(Object.entries(LOSABLE).map(([kind, { name }]) => [kind, flag(() => !!g.lost.lying[kind], (v) => v && g.debugLoseThing(kind), `set to true: leave the ${name} lying in the grass ahead of you`)])),
  }), 'jump leads and bottles left lying in the field');
  const boosterPack = group(() => ({
    now: text(() => g.power.describeBoosterPack(), 'its charge and where it is'),
    charge: num(() => g.boosterPack.engine.battery, (v) => g.power.debugBoosterCharge(v), 0, 1, '', 'its charge (0 flat, 1 full)'),
  }), 'the booster pack from the workbench');
  const spares = group(() => ({
    now: text(() => g.sparesShelf.describe(), 'what is on the rack, on order and in the parcel'),
    ...Object.fromEntries(ALL_PART_IDS.map((id) => [id, num(() => g.spares.count(id), (v) => ((g.spares.counts[id] = Math.max(0, Math.round(v))), g.sparesShelf.paintCrates()), 0, 20, '', `${PARTS[id].many} on the rack`)])),
    orderAll: flag(() => false, (v) => v && g.sparesShelf.debugOrderAll(), 'set to true: order a pack of every part'),
    openParcel: flag(() => false, (v) => v && g.spares.hasParcel && g.sparesShelf.collect(), 'set to true: open the parcel at the barn door'),
  }), 'the spares shelf in the barn');
  const lane = group(() => ({
    now: text(() => g.trafficHost.describe(), 'what is on the lane and who is visiting'),
    spares: text(() => g.trafficHost.view.describeSpares(), 'the lane\'s spare bodies (#1827): how many of each are made behind the start card, the most of one body out at once, and how many copies were made in play (a pool that ran short, or more asked for in the tuning)'),
    pass: flag(() => false, (v) => v && g.trafficHost.debugPass(), 'set to true: a vehicle goes along the lane now'),
    backLane: flag(() => false, (v) => v && g.trafficHost.debugBackLane(), 'set to true: a vehicle sets off round Back Lane now'),
    aRoad: flag(() => false, (v) => v && g.trafficHost.debugARoad(), 'set to true: a car, van or lorry sets off down the A-road now'),
    moor: text(() => g.world.props.moor?.describe() ?? 'no moor on this farm', 'the Moor beyond Back Lane: what is on it, and the month its heather, bracken and cotton grass are dressed for'),
    moorMonth: num(() => g.world.props.moor?.month ?? 0, (v) => g.world.props.moor?.setDate({ month: Math.max(0, Math.min(11, Math.round(v))), dom: 15 }), 0, 11, '', 'the month the moor\'s plants are dressed for, 0 January to 11 December: 7 and 8 are the purple heather, 5 the white cotton grass, 9 the rust bracken (the new farm only)'),
    moorGate: flag(() => !!g.trafficHost.gate('moor')?.isOpen, (v) => g.trafficHost.gate('moor')?.set(!!v), 'the moor gate in Hill Pasture\'s wall onto Back Lane: true is open'),
    turnRound: text(() => g.trafficHost.turnRound.describe(), 'being turned round at the A-road\'s junctions and the lane\'s southern line: the lines, and the last time it happened'),
    turnYouRound: flag(() => false, (v) => v && g.trafficHost.turnRound.debugStart(), 'set to true: the fade to black, and you are put 25 m back up the lane from the nearest line (or 25 m east of the moor\'s stile), as if you had crossed it'),
    kids: flag(() => false, (v) => v && g.trafficHost.debugKids(), 'set to true: the neighbours\' kids ride along the lane now (they stop at the end of the drive to watch if you or a girl are near it)'),
    wearing: text(() => g.roles.describe().join('; '), 'what everyone else has on today, each dealt from her role as the girls are (#867): the neighbour, Bev, the tuner, the vehicle mover and each lane kid by her place in the line'),
    // Each reads back whether the post is on the farm now, so a refusal (a visitor still here) shows as off rather than looking like a typo (found testing #1204).
    post: flag(() => g.trafficHost.traffic.visit?.kind === 'post', (v) => v && g.trafficHost.debugVisit('post'), 'set to true: the post van comes up the drive over the cattle grid; stays off while a visitor is still on the farm'),
    postParked: flag(() => g.trafficHost.traffic.visit?.kind === 'post', (v) => v && g.trafficHost.debugVisit('post', undefined, { parked: true }), 'set to true: the post van stood at the barn as if just arrived, Bev about to get out with the parcel (#122); stays off while a visitor is still on the farm'),
    postNow: text(() => g.trafficHost.describePost(), 'Bev, the post\'s driver: what she is doing, what she has on, and the wellies joke with Jess'),
    postJoke: num(() => g.trafficHost.joke.step, (v) => (g.trafficHost.joke.step = Math.max(0, Math.min(7, Math.round(v)))), 0, 7, '', 'the step of the wellies joke Bev and Jess are on next, 0 to 7 (kept by the farm)'),
    neighbour: flag(() => false, (v) => v && g.trafficHost.debugVisit('neighbour'), 'set to true: a neighbour calls'),
    southGate: flag(() => g.trafficHost.gate('south').isOpen, (v) => g.trafficHost.gate('south').set(!!v), 'the south gate onto the green lane: true is open'),
    bypassGate: flag(() => !!g.trafficHost.gate('bypass')?.isOpen, (v) => g.trafficHost.gate('bypass')?.set(!!v), 'the field gate beside the drive\'s cattle grid: true is open (the new farm only)'),
  }), 'the public lane, the A-road, the visitors and the two gates');
  const road = group(() => ({
    now: text(() => g.trafficHost.road.describe(), 'the tuner and her rolling road: the next road day, where she is and what is on the sheet'),
    price: num(() => g.trafficHost.road.params.price, (v) => (g.trafficHost.road.params.price = Math.round(v)), 0, 100, '£', 'what a run costs from the tin'),
    call: flag(() => false, (v) => v && g.trafficHost.road.debugCall(), 'set to true: the tuner comes in with the rolling road now, whatever the day'),
    parked: flag(() => false, (v) => v && g.trafficHost.road.debugPark(), 'set to true: the tuner is stood at the barn in her Crag as if just arrived, and steps out to set up (#1507)'),
    tuner: text(() => g.trafficHost.road.describeTuner(), 'the tuner herself: what she has on today and what she is doing'),
    sendHome: flag(() => false, (v) => v && g.trafficHost.road.debugSendHome(), 'set to true: she packs up and goes (once nothing is on the rollers)'),
    run: flag(() => false, (v) => v && g.trafficHost.road.debugRun(), 'set to true: a free run for the quad sat on the rollers (engine running, out of gear)'),
    clearSheet: flag(() => false, (v) => v && g.trafficHost.road.debugClearSheet(), 'set to true: take the results sheet down and forget every run'),
  }), 'the rolling road, which comes on certain days');
  const neighbour = group(() => ({
    now: text(() => g.neighbourHost.describe(), 'where the neighbour is and what she did last'),
    wearing: text(() => g.neighbourHost.describeWear(), 'what she has on today, dealt from her role as the girls\' clothes are, so it changes from day to day (#867)'),
    hello: flag(() => false, (v) => v && g.neighbourHost.debugGreet(), 'set to true: she says hello now'),
    go: flag(() => false, (v) => v && g.neighbourHost.debugGoTo(), 'set to true: put you on foot at her gate'),
  }), 'the neighbour over the lane');
  const river = group(() => ({
    now: text(() => g.describeRiver(), 'where you are at the river (on the crossing, on a riffle, in a deep pool, on the bank) and how far up it is'),
    sound: text(() => g.describeRiverSound(), 'how loud the river is where you are: its babble and murmur, the willows and how often a bird calls (#999)'),
  }), 'the river past the pasture, and its crossing');
  const pit = group(() => ({
    now: text(() => g.describeQuarry(), 'where you are at the gravel pit, how it is dealt on this farm, and the pit climb'),
    ask: flag(() => !!g.pitClimb?.youArmed, (v) => v && g.askForPit(), 'set to true: ask to be timed up the pit climb now (the clock runs when you ride through the start cones)'),
    pond: text(() => { const q = g.world.fields.quarry; return q ? `${q.pond.rx.toFixed(1)} by ${q.pond.rz.toFixed(1)} m, ${q.pond.water} m of water` : 'none'; }, 'the pit\'s pond'),
  }), 'the gravel pit north of the barley field, and its pit climb');
  const mot = group(() => ({
    now: text(() => g.villageHost.mot?.describe() ?? 'no village on this farm', 'each Tor or Crag: when it was last tested and how it went'),
    price: num(() => g.villageHost.mot?.params.price ?? 0, (v) => g.villageHost.mot && (g.villageHost.mot.params.price = Math.round(v)), 0, 200, '£', 'what a test costs from the tin'),
    test: flag(() => false, (v) => v && (g.villageHost.mot?.debugTest() || g.hud.toast('Park a Tor or Crag in the MOT bay first')), 'set to true: a free test of the Tor or Crag in the bay, at once'),
    forget: flag(() => false, (v) => v && g.villageHost.mot?.debugForget(), 'set to true: forget every test and certificate'),
  }), 'the MOT at Hollis Motors (tp to motbay to park, tp me to mot for the clipboard)');
  const village = group(() => ({
    now: text(() => g.villageHost.describe(), 'the village down the lane: its limit, what was last bought and the fuel prices'),
    sound: text(() => g.villageHost.describeSound(), 'how far into Nether Thornby\'s sound you are and how loud each part of it is where you stand (#1027)'),
    stayed: text(() => `${g.pubVisit.stayed.toFixed(0)} s at the pub with both girls (they say goodbye after ${g.pubParams.pubStay} s)`, 'how long you and the girls have been at the pub'),
    pub: flag(() => false, (v) => v && g.villageHost.debugGoTo('pub'), 'set to true: put you on foot in the pub car park'),
    shop: flag(() => false, (v) => v && g.villageHost.debugGoTo('shop'), 'set to true: put you on foot outside the shop'),
    garage: flag(() => false, (v) => v && g.villageHost.debugGoTo('garage'), 'set to true: put you on foot at the garage pumps'),
    parts: flag(() => false, (v) => v && g.villageHost.debugGoTo('parts'), 'set to true: put you on foot at the garage parts rack'),
  }), 'the village down the lane (Nether Thornby): its pub, shop and garage');
  const photos = group(() => ({
    now: text(() => g.photos.describe(), 'the photos pinned on the barn cork board and the last one taken'),
    count: ro(() => g.photos.wall.photos.length, '', 'photos pinned'),
    take: flag(() => false, (v) => v && g.photos.press(), 'set to true: raise the camera now'),
    clear: flag(() => false, (v) => v && g.photos.clear(), 'set to true: take every photo down'),
    mode: flag(() => g.photos.modeActive, (v) => (v ? g.photos.enterMode() : g.photos.exitMode()), 'photo mode (key 8): the world stands still and the camera flies free'),
    hud: flag(() => g.photos.hudHidden, (v) => g.photos.modeActive && g.photos.setHudHidden(!!v), 'in photo mode: true hides the HUD'),
    pose: flag(() => g.photos.girlsPosing, (v) => g.photos.modeActive && g.photos.setGirlsPosing(!!v), 'in photo mode: true has the girls in the shot pose'),
  }), 'the camera and the barn cork board');
  const waving = group(() => ({
    wave: flag(() => false, (v) => v && g.waveAtGirls(), 'set to true: wave as if you had pressed 6'),
  }), 'waving at the girls (key 6)');
  const towRope = group(() => ({
    now: text(() => { const r = g.towRope; return r.state === 'hooked' ? `${r.puller.unit?.label} to ${r.target.unit?.label}: ${r.tight ? `tight, ${Math.round(r.force)} N` : 'slack'}, ${r.length.toFixed(1)} m long` : r.state; }, 'where the tow rope is and how tight'),
    off: flag(() => false, (v) => v && g.towRope.stow(), 'set to true: take the rope off and put it back'),
  }), 'the tow rope on the utility quads');
  const kit = group(() => ({
    helmet: flag(() => g.headgear.you.helmet, (v) => v !== g.headgear.you.helmet && g.toggleYourGear('you'), 'your helmet is on'),
    goggles: flag(() => g.headgear.you.goggles, (v) => v !== g.headgear.you.goggles && g.toggleYourGear('goggles'), 'your goggles are on (they keep most of the mud off your view)'),
  }), 'your helmet and goggles from the hooks in the barn');
  const lens = group(() => ({
    covered: ro(() => lensCoverage(g.lens), '', 'how much of your view has mud or drops on it, 0 to 1'),
    guard: num(() => g.lensParams.guard, (v) => (g.lensParams.guard = v), 0, 1, '', 'how much is kept off the lens (your goggles raise it while they are on)'),
    splat: flag(() => false, (v) => v && g.debugLens('splat'), 'set to true: three splats of mud on the lens'),
    wipe: flag(() => false, (v) => v && g.debugLens('wipe'), 'set to true: wipe it (the first smears, the second clears)'),
    clear: flag(() => false, (v) => v && g.debugLens('clear'), 'set to true: clean it off'),
  }), 'the mud on your view on an open vehicle');
  const audio = group(() => ({ sound: flag(() => !g.audioHub.params.muted, (v) => (g.audioHub.params.muted = !v), 'all game sound') }));

  return group(() => ({
    vehicle: vehicles,
    girl: girls,
    girls: gAll,
    player,
    weather,
    farm,
    wildlife,
    cat,
    dog,
    fence,
    lane,
    road,
    neighbour,
    river,
    pit,
    village,
    mot,
    generator,
    lying,
    boosterPack,
    spares,
    photos,
    waving,
    towRope,
    lens,
    kit,
    audio,
    tune: tuningTree(),
  }));
}
