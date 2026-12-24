// E and Space on a vehicle (#1890, from game.ts's addUnitPrompt): what looking at one says and what E, holding E, or Space does with it. E
// hooks the winch, chain, rope or jump leads on, washes it, fills it from a can, tops up its coolant, treats its diesel, boosts it, puts the
// toolbox down by it, straps it down on the bale trailer, knocks on a sulker's window or rights it; Space gets you on or in (#2119): riding
// it, on the back or the bench beside a girl driving, or asking her to pull up and let you on, so a press of E that misses a part can't put
// you on it. Each vehicle on the farm has one, a delivered one from when it is unloaded (#1347). The prompts and keys follow
// .claude/rules/controls.md. Tested on stand-in games in tests/ridingLoadParts.test.js.

import * as THREE from 'three';
import { washMud } from '../effects/mudBuildUp.ts';
import { fuelText } from '../engine/diesel.ts';
import { BOOSTER_ID } from '../items/boosterPack.ts';
import { isHeavy } from '../items/winchAnchor.ts';
import {
  benchSeatFor, canRideBench, canSitOnBack, lookingAtBack, mount, mountBench, mountPillion, sitOnBack, type GetOnOffGame,
} from '../player/getOnOff.ts';
import { hasChoke } from '../vehicle/controls.ts';
import { loadedPrompt, strapDown, type LoadingGame } from '../vehicle/trailerLoads.ts';
import { nearerPassenger } from './seatLook.ts';
import type { Quad } from '../vehicle/quad.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import type { HoldSoundNow } from '../audio/holdSounds.ts';

/** What a vehicle's own controls are, for the keys its prompt lists. */
/** A vehicle, as E on it reads it: the real one the game hands in (#1891), as E hands it on to getting on, loading and the hooks. */
export type PromptQuad = Quad;
/** One of the farm's vehicles, as E on it reads it: the real one (#1891). */
export type PromptUnit = QuadUnit;

/** Something you hook on with E: the winch's cable, the tractor's chain, the tow rope. */
interface Hook { state: string; target?: unknown; hookOn(q: PromptQuad): void; unhook(camera: THREE.Camera): void }
/** A can, with what is in it. */
interface Can { held: boolean; litres: number; oil: number; diesel: number; water: number; additive: number; params: { pourRate: number }; take(litres: number): number }
/** A girl, as E on her quad asks about her. */
interface PromptGirl { name: string; requestMount(quad: unknown): void; voice: { onRequest(what: string): void } }

/** What E on a vehicle reads of the game. */
export interface UnitPromptGame extends GetOnOffGame, Omit<LoadingGame, 'companions' | 'bigs' | 'winch' | 'towRope' | 'hud'> {
  units: PromptUnit[];
  bench?: { hand?: { active: boolean, unit: unknown } | null } | null; // a job by hand under way, and the vehicle it is on (#2120)
  yardPick?: { unit: unknown } | null; // the vehicle the toolbox stands open by, its parts offering the box's jobs (#1616, #2118)
  interaction: GetOnOffGame['interaction'] & { add(thing: object): unknown };
  audioHub: { useCue(cue: string): void };
  leads: { held: boolean, ends: unknown[], unclamp(camera: THREE.Camera): void };
  winch?: (Hook & { unit: { label: string } }) | null; // its unit: the RB300 it is on
  towRope: Hook & { puller?: unknown };
  bigs: GetOnOffGame['bigs'] & { carriedChain(): (Hook & { tractor: unknown }) | null, chainOn(q: unknown): Hook | null };
  hose: { held: boolean, params: { washRange: number } };
  tools: {
    seatPrompt(u: PromptUnit): unknown, bonnetPrompt(u: PromptUnit): unknown, bedPrompt(u: PromptUnit): unknown, seatOffPrompt(u: PromptUnit): unknown,
    stickKey(u: PromptUnit): string | undefined, tankKey(u: PromptUnit): string | undefined, clampLeads(q: PromptQuad): void,
    pressAtSeat(u: PromptUnit): unknown, pressAtBonnet(u: PromptUnit): unknown, pressAtBed(u: PromptUnit): unknown,
    engineBlocked(u: PromptUnit, what: string): unknown, coolantTopUp(u: PromptUnit, dt: number): boolean, antiGelDose(u: PromptUnit, dt: number): boolean,
  };
  power: { heldBattery(): { unitId?: string } | null, batteryPrompt(u: PromptUnit): unknown, fitHeldBattery(u: PromptUnit): void, boostWithPack(u: PromptUnit, dt: number): boolean };
  toolbox: { held: boolean };
  workshop: { prompt(u: PromptUnit): unknown, putDownBy(u: PromptUnit): void };
  coolantBottle: { held: boolean };
  antiGelBottle: { held: boolean };
  can: Can;
  favour: GetOnOffGame['favour'] & { p: { washPerSecond: number } };
  washing?: unknown;
  wrongMix?: unknown;
  herDriving(quad: unknown): PromptGirl | null;
  herOnBack(quad: unknown): { name: string } | null;
  sulkerIn(quad: unknown): { name: string } | null;
  knockOnWindow(girl: unknown): void;
  crankPrompt(quad: unknown): string;
  mixWrongFor(quad: unknown, can: Can): unknown;
}

/** Whether you are looking at the passenger's or the back seat rather than the driver's: Space there sits you in it (interaction/seatLook.js). */
export function lookingAtPassengerSeat(game: GetOnOffGame, quad: PromptQuad): boolean {
  const at = game.interaction.focusPoint;
  if (!at || game.interaction.focused?.unit?.quad !== quad) return false;
  if (lookingAtBack(game, quad)) return true;
  const spot = (anchor: THREE.Object3D | null | undefined) => {
    if (!anchor) return null;
    const l = quad.model.worldToLocal(anchor.getWorldPosition(new THREE.Vector3()));
    return { x: l.x, z: l.z };
  };
  const look = quad.model.worldToLocal(at.clone());
  return nearerPassenger({ x: look.x, z: look.z }, spot(quad.cameraAnchor), spot(quad.hasBench ? quad.benchCameras?.left : quad.pillionCameraAnchor));
}

/**
 * Whether `unit` is being worked on (#2118): 'job' with a job by hand on it, 'toolbox' with the toolbox standing open by it, else null.
 * Getting on or sitting on it waits until it isn't, so a look that misses a part can't put you on it and stop the job; the seat, the
 * bonnet, the bed and what you hold still work. Getting on is the one thing it holds back, with Space (#2119) as it was with E.
 */
export function workedOn(game: Pick<UnitPromptGame, 'bench' | 'yardPick'>, unit: PromptUnit): 'job' | 'toolbox' | null {
  const hand = game.bench?.hand;
  if (hand?.active && hand.unit === unit) return 'job';
  return game.yardPick?.unit === unit ? 'toolbox' : null;
}

/** What a vehicle being worked on says in place of riding it (workedOn): how to be done with the work first. */
function workedOnPrompt(unit: PromptUnit, why: 'job' | 'toolbox'): { info: string, keys: string[][] } {
  return why === 'job' ? { info: `The ${unit.label}: a job by hand is on`, keys: [['B', 'Stop the job']] } : { info: `The ${unit.label}: pick the toolbox up to ride it`, keys: [] };
}

/** The keys a vehicle's "Ride" prompt lists: its own controls, by what it is. */
function rideKeys(game: UnitPromptGame, unit: PromptUnit): (string | undefined)[][] { // undefined: a dip step with no key, as before
  const quad = unit.quad;
  const ep = quad.engine.params;
  const stick = () => game.tools.stickKey(unit);
  if (quad.tractor) return [['K', 'Key'], ['R', 'Start'], ['Q Z', 'Hand throttle'], ['O', 'Stop knob'], ['Y', stick()]];
  if (unit.spec.utv) return [['K', 'Key'], ['R', 'Start'], ['T', 'Tip the bed'], ['Y', stick()]]; // the reverse lever is on the dash: only from the seat
  if (unit.spec.landRover) {
    return [['K', 'Key'], ['R', 'Start'], ...(unit.spec.crag ? [] : [['Q Z', 'Choke'], ['[ ]', 'Hand throttle']]), ['Y', stick()], ...(unit.spec.crag ? [] : [['P', 'Starting handle (at the front)']])];
  }
  if (unit.spec.car) {
    if (!unit.spec.engine) throw new TypeError(`${unit.id} is a car with no engine in its spec`); // every car's has one (quadSpecs.ts), as the JavaScript read it
    return [['K', unit.spec.engine.compressionIgnition ? 'Key (wait for the glow lamp)' : 'Key'], ['R', 'Start'], ...(hasChoke(unit.spec.engine) ? [['Q Z', 'Choke']] : []), ['Y', stick()]];
  }
  return [
    ['K', 'Ignition'], ...(ep.noStarter ? [] : [['R', 'Start']]), ...(ep.pullStart ? [['O', ep.kickStart ? 'Kick' : 'Pull-start']] : []),
    ...(ep.manualTiming ? [['[ ]', 'Spark lever']] : []), ...(quad.barLights ? [['P', 'Lights']] : []), ...(hasChoke(ep) ? [['Q Z', 'Choke']] : []),
    ...(quad.fuel.params.noTap ? [] : [['F', 'Fuel tap']]), ...(quad.sump ? [['Y', stick()]] : ep.tickler ? [['Y', 'Tickle']] : []),
    ...(quad.reverseStyle === 'none' ? [['V', 'Push (no reverse)']] : []),
  ];
}

/** A prompt for getting on or in, which Space does (#2119): the prompt's own key, so the HUD names the key that does it now or the pad's button. */
const onWithSpace = (action: string): { action: string, key: string } => ({ action, key: 'Space' });

/** What looking at a vehicle says: the first of the things you could do with it that applies, in the order E and Space try them. */
export function unitPrompt(game: UnitPromptGame, unit: PromptUnit): unknown {
  const quad = unit.quad;
  if (quad.loadedOn) return loadedPrompt(game, quad);
  if (unit.barnFind && !unit.barnFind.tarpOff) {
    const what = unit.model === 'plover' ? 'The old bike' : 'The rusty quad';
    // With the tarp's job by hand begun on it, the bench has done its part: it is the tarp itself you take hold of (#2120).
    if (game.bench?.hand?.active && game.bench.hand.unit === unit) return { text: `${what}: under its tarp   ·   look at the tarp to take it off` };
    return { text: `${what}: an old shape under a tarp   ·   take it off at the workbench` };
  }
  const driving = game.herDriving(quad);
  if (game.tooFastToMount(quad) && driving && !quad.hasBench) return onWithSpace(`Ask ${driving.name} to stop and let you on`);
  if (game.tooFastToMount(quad)) {
    return { text: `The ${unit.label} is going too fast to get on   ·   [K] ignition` };
  }
  if (game.leads.held) return game.leads.ends.length ? `Clamp the other end on the ${unit.label}   ·   [G] put the leads down` : `Clamp the jump leads on the ${unit.label}   ·   [G] put them down`;
  if (game.leads.ends.includes(quad)) return `Take the jump leads off the ${unit.label}`;
  const winch = game.winch;
  if (winch?.state === 'carried') {
    if (unit === winch.unit) return { info: 'You are holding the winch hook', keys: [['G', 'Put it back']] };
    if (isHeavy(unit.spec)) return `Hook the winch cable on the ${unit.label}: the ${winch.unit.label} will pull itself up to it   ·   [G] put it back`;
    return `Hook the winch cable on the ${unit.label}${quad.bog.stuck ? ' (it\'s stuck)' : ''}   ·   [G] put it back`;
  }
  if (winch?.state === 'hooked' && winch.target === quad) return 'Unhook the winch   ·   hold [X] by the RB300 to wind in';
  const chain = game.bigs.carriedChain();
  if (chain) {
    if (quad === chain.tractor) return { info: 'You are holding the tow chain', keys: [['G', 'Put it back']] };
    return `Hook the tractor's chain on the ${unit.label}${quad.bog.stuck ? ' (it\'s stuck)' : ''}   ·   [G] put it back`;
  }
  if (game.bigs.chainOn(quad)) return 'Unhook the tow chain';
  const rope = game.towRope;
  if (rope.state === 'carried') {
    if (quad === rope.puller) return { info: 'You are holding the tow rope', keys: [['G', 'Put it back']] };
    return `Hook the tow rope on the ${unit.label}   ·   [G] put it back`;
  }
  if (rope.state === 'hooked' && rope.target === quad) return 'Unhook the tow rope';
  if (game.hose.held) {
    const muddy = Math.round(Math.max(unit.mud.state.body, unit.mud.state.wheels) * 100);
    return { text: muddy > 0 ? `Hold [E] to wash the ${unit.label} (${muddy}% muddy)   ·   [G] put the hose back` : `The ${unit.label} is clean   ·   [G] put the hose back` };
  }
  const tools = game.tools;
  // A quad's seat (#922), a bonnet (#920) or the Yak's bed (#924) first.
  if (tools.seatPrompt(unit) || tools.bonnetPrompt(unit) || tools.bedPrompt(unit) || game.power.heldBattery()) {
    return tools.seatPrompt(unit) ?? tools.bonnetPrompt(unit) ?? tools.bedPrompt(unit) ?? game.power.batteryPrompt(unit);
  }
  if (game.toolbox.held) return game.workshop.prompt(unit);
  if (game.coolantBottle.held) return { action: `Top up the ${unit.label}'s coolant`, hold: true, keys: [['G', 'Put the bottle down']] };
  if (game.antiGelBottle.held) return { action: `Treat the ${unit.label}'s diesel`, hold: true, keys: [['G', 'Put the bottle down']] };
  const can = game.can;
  if (can.held) {
    const pct = Math.round(quad.fuel.level * 100);
    if (quad.fuel.space < 0.01) return { text: `The ${unit.label} is full   ·   [G] put the can down` };
    if (can.litres < 0.01) return { text: 'The can is empty   ·   [G] put the can down' };
    return { text: `Hold [E] to fill the ${unit.label} (${pct}%) with ${fuelText(can.oil, can.diesel, can.water, can.additive)}   ·   [G] put the can down` };
  }
  const worked = workedOn(game, unit);
  if (worked) return workedOnPrompt(unit, worked); // no riding or sitting on it while it is being worked on (#2118)
  if (quad.crank && quad.atCrank && !game.player.isRiding) return { text: game.crankPrompt(quad) };
  const sulker = game.sulkerIn(quad);
  if (sulker) return { text: `${sulker.name} is sulking in the ${unit.label}   ·   [E] knock on the window` };
  if (quad.isTipped || tools.seatOffPrompt(unit)) return quad.isTipped ? `Right the ${unit.label}` : tools.seatOffPrompt(unit); // its seat off: nobody gets on (#922)
  const front = game.herAtTheFront(quad);
  if (front && canRideBench(game, quad)) return onWithSpace(lookingAtBack(game, quad) ? `Get in the back (${front.name}'s driving)` : `Get in beside ${front.name} (she's driving)`);
  if (front && quad.hasBench && !quad.passenger && !benchSeatFor(game, quad)) return { text: `${front.name}'s driving and the bench is full` };
  const back = game.herOnBack(quad);
  if (front && quad.hasPillion && !quad.passenger && back) return { text: `${front.name}'s driving and ${back.name}'s on the back: no room` };
  if (front && quad.hasPillion && !quad.passenger) return onWithSpace(`Get on the back (${front.name}'s driving)`);
  if (canSitOnBack(game, quad) && lookingAtPassengerSeat(game, quad)) {
    return onWithSpace(`Sit ${quad.hasBench ? (lookingAtBack(game, quad) ? 'in the back' : 'in the passenger seat') : 'on the back'} of the ${unit.label}`);
  }
  return { ...onWithSpace(`Ride the ${unit.label}`), keys: [...rideKeys(game, unit), ['U', tools.tankKey(unit)]] };
}

/**
 * Whether nothing E does at the vehicle comes before getting on (#2119): it isn't loaded or under its tarp, nothing is hooked on it or in
 * your hands, you aren't at its seat's catch or its bonnet, and it isn't being worked on (#2118). Space gets you on only where E used to,
 * so it reads what E's press would have spent itself on, without spending it.
 */
function freeToBoard(game: UnitPromptGame, unit: PromptUnit): boolean {
  const quad = unit.quad;
  if (quad.loadedOn || (unit.barnFind && !unit.barnFind.tarpOff)) return false;
  if (game.leads.held || game.leads.ends.includes(quad)) return false;
  const winch = game.winch;
  if (winch?.state === 'carried' || (winch?.state === 'hooked' && winch.target === quad)) return false;
  if (game.bigs.carriedChain() || game.bigs.chainOn(quad)) return false;
  const rope = game.towRope;
  if (rope.state === 'carried' || (rope.state === 'hooked' && rope.target === quad)) return false;
  const tools = game.tools;
  if (tools.seatPrompt(unit) || tools.bonnetPrompt(unit) || tools.bedPrompt(unit)) return false;
  if (quad.crank && quad.atCrank) return false; // its prompt there is the crank's, with no Space on it
  if (game.can.held || game.hose.held || game.coolantBottle.held || game.antiGelBottle.held || game.power.heldBattery() || game.toolbox.held) return false;
  return !workedOn(game, unit);
}

/** Space on a vehicle (#2119): on or in it, as its prompt said, or asking her to pull up and let you on. Nothing where E is for something else. */
export function unitGetOn(game: UnitPromptGame, unit: PromptUnit): void {
  const quad = unit.quad;
  if (quad.loadedOn || (unit.barnFind && !unit.barnFind.tarpOff)) return;
  const driving = game.herDriving(quad);
  if (game.tooFastToMount(quad) && driving && !quad.hasBench) {
    // She pulls up and moves onto the back for you: before what you hold, as the prompt says it is, so the key it names does it.
    driving.requestMount(quad);
    driving.voice.onRequest('back');
    return;
  }
  if (!freeToBoard(game, unit)) return;
  if (game.tooFastToMount(quad) || quad.isTipped || game.tools.seatOffPrompt(unit) || game.sulkerIn(quad)) return; // (its seat off, #922; righting and knocking are E)
  const front = game.herAtTheFront(quad);
  if (canRideBench(game, quad)) mountBench(game, unit);
  else if (quad.hasBench && front) return; // she's driving and the bench is full
  else if (front && game.herOnBack(quad)) return;
  else if (front && quad.hasPillion && !quad.passenger) mountPillion(game, unit);
  else if (canSitOnBack(game, quad) && lookingAtPassengerSeat(game, quad)) sitOnBack(game, unit);
  else mount(game, unit);
}

/** E on a vehicle: the first of the things you could do with it that applies, as its prompt said. Getting on is Space's (unitGetOn). */
export function unitPress(game: UnitPromptGame, unit: PromptUnit): void {
  const quad = unit.quad;
  const latch = () => game.audioHub.useCue('latch');
  if (quad.loadedOn) return (latch(), strapDown(game, quad));
  if (unit.barnFind && !unit.barnFind.tarpOff) return;
  if (game.leads.held) return (latch(), game.tools.clampLeads(quad));
  if (game.leads.ends.includes(quad)) return (latch(), game.leads.unclamp(game.camera));
  const winch = game.winch;
  if (winch?.state === 'carried') {
    if (unit !== winch.unit) (latch(), winch.hookOn(quad));
    return;
  }
  if (winch?.state === 'hooked' && winch.target === quad) return winch.unhook(game.camera);
  const carried = game.bigs.carriedChain();
  if (carried) {
    if (quad !== carried.tractor) carried.hookOn(quad);
    return;
  }
  const chainOn = game.bigs.chainOn(quad);
  if (chainOn) return chainOn.unhook(game.camera);
  const rope = game.towRope;
  if (rope.state === 'carried') {
    if (quad !== rope.puller) rope.hookOn(quad);
    return;
  }
  if (rope.state === 'hooked' && rope.target === quad) return rope.unhook(game.camera);
  const tools = game.tools;
  // E takes a quad's seat off (#922) or lifts a bonnet (#920), or is for pouring or spraying.
  if (tools.pressAtSeat(unit) || tools.pressAtBonnet(unit) || tools.pressAtBed(unit) || game.can.held || game.hose.held || game.coolantBottle.held || game.antiGelBottle.held) return;
  if (game.power.heldBattery()?.unitId === BOOSTER_ID) return; // E is for holding to boost with the pack
  if (game.power.heldBattery()) return game.power.fitHeldBattery(unit);
  if (game.toolbox.held) {
    game.achievements.note('toolbox');
    return game.workshop.putDownBy(unit); // down open by it: the jobs are on its parts (#1616)
  }
  if (workedOn(game, unit)) return; // E on its bodywork does nothing while it is worked on: B stops the job, or pick the toolbox up (#2118)
  if (game.tooFastToMount(quad)) return;
  const sulker = game.sulkerIn(quad);
  if (sulker) return game.knockOnWindow(sulker);
  if (quad.isTipped) quad.rightItself(); // anything else here is getting on, which is Space (unitGetOn, #2119)
}

/** Holding E by a vehicle: coolant, anti-gel, a boost from the pack, the hose's jet or a can's pour. Whether anything went in. */
export function unitHold(game: UnitPromptGame, unit: PromptUnit, dt: number): boolean {
  const quad = unit.quad;
  if (game.coolantBottle.held) return !game.tools.engineBlocked(unit, 'coolant') && game.tools.coolantTopUp(unit, dt);
  if (game.antiGelBottle.held) return game.tools.antiGelDose(unit, dt);
  if (game.power.heldBattery()?.unitId === BOOSTER_ID) return !game.tools.engineBlocked(unit, 'battery') && game.power.boostWithPack(unit, dt);
  if (game.hose.held) {
    // Close enough and the jet reaches it: the mud comes off.
    const near = quad.position.distanceTo(game.player.position) < game.hose.params.washRange + 1.2;
    if (near) {
      washMud(unit.mud.state, dt, unit.mud.params);
      game.washing = unit;
      game.favourQuad(unit, game.favour.p.washPerSecond * dt);
    }
    return false;
  }
  const can = game.can;
  if (!can.held || game.tooFastToMount(quad)) return false;
  const wanted = Math.min(can.params.pourRate * dt, quad.fuel.space);
  const poured = quad.fuel.add(can.take(wanted), can.oil, can.diesel, can.water, can.additive) > 0;
  if (poured) {
    game.wrongMix = game.mixWrongFor(quad, can);
    game.achievements.note('fuelPoured');
  }
  return poured;
}

/**
 * What holding E by a vehicle sounds like (#2230), in unitHold's order: coolant poured, anti-gel poured as oil is, a boost silent, the hose's
 * own spray, and a can's petrol or diesel with its note rising as the tank's gauge does.
 */
export function unitHoldSound(game: Pick<UnitPromptGame, 'coolantBottle' | 'antiGelBottle' | 'power' | 'hose'>, unit: PromptUnit): HoldSoundNow {
  if (game.coolantBottle.held) return { sound: 'pourCoolant', full: unit.engine.coolant };
  if (game.antiGelBottle.held) return { sound: 'pourOil', full: unit.quad.fuel.antiGel };
  if (game.power.heldBattery()?.unitId === BOOSTER_ID) return 'none';
  if (game.hose.held) return 'own';
  return { sound: 'pourPetrol', full: unit.quad.fuel.level };
}

/** E and Space on a vehicle (`interaction.add`): its prompt, what E does, what holding E does and what Space does (getting on, #2119). */
export function addUnitPrompt(game: UnitPromptGame, unit: PromptUnit): void {
  unit.interaction = game.interaction.add({
    unit,
    target: unit.quad.proxy,
    prompt: () => unitPrompt(game, unit),
    feedback: 'own',
    interact: () => unitPress(game, unit),
    hold: (dt: number) => unitHold(game, unit, dt),
    holdSound: () => unitHoldSound(game, unit),
    board: () => unitGetOn(game, unit),
  });
}
