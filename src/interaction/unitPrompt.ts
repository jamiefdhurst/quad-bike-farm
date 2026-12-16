// E on a vehicle (#1890, from game.js's addUnitPrompt): what looking at one says and what E, or holding E, does with it. Ride it, get on the
// back or the bench beside a girl driving, hook the winch, chain, rope or jump leads on, wash it, fill it from a can, top up its coolant,
// treat its diesel, boost it, put the toolbox down by it, strap it down on the bale trailer, knock on a sulker's window or right it. Each
// vehicle on the farm has one, a delivered one from when it is unloaded (#1347). The prompts and keys follow .claude/rules/controls.md and
// are as they were. Tested on stand-in games in tests/ridingLoadParts.test.js.

import * as THREE from 'three';
import { washMud, type MudState } from '../effects/mudBuildUp.ts';
import { fuelText } from '../engine/diesel.ts';
import { BOOSTER_ID } from '../items/boosterPack.ts';
import { isHeavy } from '../items/winchAnchor.ts';
import {
  benchSeatFor, canRideBench, canSitOnBack, lookingAtBack, mount, mountBench, mountPillion, sitOnBack, type GetOnOffGame, type RideQuad,
  type RideUnit,
} from '../player/getOnOff.ts';
import { hasChoke } from '../vehicle/controls.ts';
import { loadedPrompt, strapDown, type LoadingGame, type LoadQuad } from '../vehicle/trailerLoads.ts';
import { nearerPassenger } from './seatLook.ts';

/** What a vehicle's own controls are, for the keys its prompt lists. */
interface EngineParams { noStarter?: boolean; pullStart?: boolean; kickStart?: boolean; manualTiming?: boolean; tickler?: boolean }
/** A vehicle, as E on it reads it. */
export interface PromptQuad extends RideQuad, LoadQuad {
  position: THREE.Vector3;
  model: THREE.Object3D;
  proxy: THREE.Object3D;
  loadedOn?: unknown;
  tractor?: unknown;
  barLights?: unknown;
  sump?: unknown;
  reverseStyle?: string;
  crank?: unknown;
  atCrank?: boolean;
  bog: { stuck: boolean };
  engine: { isRunning: boolean, params: EngineParams };
  fuel: { level: number, space: number, params: { noTap?: boolean }, add(litres: number, oil: number, diesel: number, water: number, additive: number): number };
  cameraAnchor?: THREE.Object3D | null;
  pillionCameraAnchor?: THREE.Object3D | null;
  benchCameras?: { left?: THREE.Object3D | null };
  rightItself(): void;
}
/** One of the farm's vehicles, as E on it reads it. */
export interface PromptUnit extends RideUnit {
  quad: PromptQuad;
  label: string;
  model?: string;
  barnFind?: { tarpOff: boolean } | null;
  spec: { utv?: boolean, landRover?: boolean, crag?: boolean, car?: boolean, tractor?: boolean, engine: { compressionIgnition?: boolean } };
  mud: { state: MudState, params: { washRate: number } };
  interaction?: unknown;
}

/** Something you hook on with E: the winch's cable, the tractor's chain, the tow rope. */
interface Hook { state: string; target?: unknown; hookOn(q: PromptQuad): void; unhook(camera: THREE.Camera): void }
/** A can, with what is in it. */
interface Can { held: boolean; litres: number; oil: number; diesel: number; water: number; additive: number; params: { pourRate: number }; take(litres: number): number }
/** A girl, as E on her quad asks about her. */
interface PromptGirl { name: string; requestMount(quad: unknown): void; voice: { onRequest(what: string): void } }

/** What E on a vehicle reads of the game. */
export interface UnitPromptGame extends GetOnOffGame, Omit<LoadingGame, 'companions' | 'bigs' | 'winch' | 'towRope' | 'hud'> {
  units: PromptUnit[];
  interaction: GetOnOffGame['interaction'] & { add(thing: object): unknown };
  audioHub: { useCue(cue: string): void };
  leads: { held: boolean, ends: unknown[], unclamp(camera: THREE.Camera): void };
  winch?: (Hook & { unit: PromptUnit }) | null;
  towRope: Hook & { puller?: unknown };
  bigs: GetOnOffGame['bigs'] & { carriedChain(): (Hook & { tractor: unknown }) | null, chainOn(q: unknown): Hook | null };
  hose: { held: boolean, params: { washRange: number } };
  tools: {
    seatPrompt(u: PromptUnit): unknown, bonnetPrompt(u: PromptUnit): unknown, bedPrompt(u: PromptUnit): unknown, seatOffPrompt(u: PromptUnit): unknown,
    stickKey(u: PromptUnit): string, tankKey(u: PromptUnit): string, clampLeads(q: PromptQuad): void,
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

/** Whether you are looking at the passenger's or the back seat rather than the driver's: E there sits you in it (interaction/seatLook.js). */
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

/** The keys a vehicle's "Ride" prompt lists: its own controls, by what it is. */
function rideKeys(game: UnitPromptGame, unit: PromptUnit): string[][] {
  const quad = unit.quad;
  const ep = quad.engine.params;
  const stick = () => game.tools.stickKey(unit);
  if (quad.tractor) return [['K', 'Key'], ['R', 'Start'], ['Q Z', 'Hand throttle'], ['O', 'Stop knob'], ['Y', stick()]];
  if (unit.spec.utv) return [['K', 'Key'], ['R', 'Start'], ['T', 'Tip the bed'], ['Y', stick()]]; // the reverse lever is on the dash: only from the seat
  if (unit.spec.landRover) {
    return [['K', 'Key'], ['R', 'Start'], ...(unit.spec.crag ? [] : [['Q Z', 'Choke'], ['[ ]', 'Hand throttle']]), ['Y', stick()], ...(unit.spec.crag ? [] : [['P', 'Starting handle (at the front)']])];
  }
  if (unit.spec.car) {
    return [['K', unit.spec.engine.compressionIgnition ? 'Key (wait for the glow lamp)' : 'Key'], ['R', 'Start'], ...(hasChoke(unit.spec.engine) ? [['Q Z', 'Choke']] : []), ['Y', stick()]];
  }
  return [
    ['K', 'Ignition'], ...(ep.noStarter ? [] : [['R', 'Start']]), ...(ep.pullStart ? [['O', ep.kickStart ? 'Kick' : 'Pull-start']] : []),
    ...(ep.manualTiming ? [['[ ]', 'Spark lever']] : []), ...(quad.barLights ? [['P', 'Lights']] : []), ...(hasChoke(ep) ? [['Q Z', 'Choke']] : []),
    ...(quad.fuel.params.noTap ? [] : [['F', 'Fuel tap']]), ...(quad.sump ? [['Y', stick()]] : ep.tickler ? [['Y', 'Tickle']] : []),
    ...(quad.reverseStyle === 'none' ? [['V', 'Push (no reverse)']] : []),
  ];
}

/** What looking at a vehicle says: the first of the things you could do with it that applies, in the order E tries them. */
export function unitPrompt(game: UnitPromptGame, unit: PromptUnit): unknown {
  const quad = unit.quad;
  if (quad.loadedOn) return loadedPrompt(game, quad);
  if (unit.barnFind && !unit.barnFind.tarpOff) return { text: `${unit.model === 'plover' ? 'The old bike' : 'The rusty quad'}: an old shape under a tarp   ·   take it off at the workbench` };
  const driving = game.herDriving(quad);
  if (game.tooFastToMount(quad) && driving && !quad.hasBench) return `Ask ${driving.name} to stop and let you on`;
  if (game.tooFastToMount(quad)) {
    return { text: `The ${unit.label} is going too fast to get on   ·   K ignition` };
  }
  if (game.leads.held) return game.leads.ends.length ? `Clamp the other end on the ${unit.label}   ·   G put the leads down` : `Clamp the jump leads on the ${unit.label}   ·   G put them down`;
  if (game.leads.ends.includes(quad)) return `Take the jump leads off the ${unit.label}`;
  const winch = game.winch;
  if (winch?.state === 'carried') {
    if (unit === winch.unit) return { info: 'You are holding the winch hook', keys: [['G', 'Put it back']] };
    if (isHeavy(unit.spec)) return `Hook the winch cable on the ${unit.label}: the ${winch.unit.label} will pull itself up to it   ·   G put it back`;
    return `Hook the winch cable on the ${unit.label}${quad.bog.stuck ? ' (it\'s stuck)' : ''}   ·   G put it back`;
  }
  if (winch?.state === 'hooked' && winch.target === quad) return 'Unhook the winch   ·   hold X by the RB300 to wind in';
  const chain = game.bigs.carriedChain();
  if (chain) {
    if (quad === chain.tractor) return { info: 'You are holding the tow chain', keys: [['G', 'Put it back']] };
    return `Hook the tractor's chain on the ${unit.label}${quad.bog.stuck ? ' (it\'s stuck)' : ''}   ·   G put it back`;
  }
  if (game.bigs.chainOn(quad)) return 'Unhook the tow chain';
  const rope = game.towRope;
  if (rope.state === 'carried') {
    if (quad === rope.puller) return { info: 'You are holding the tow rope', keys: [['G', 'Put it back']] };
    return `Hook the tow rope on the ${unit.label}   ·   G put it back`;
  }
  if (rope.state === 'hooked' && rope.target === quad) return 'Unhook the tow rope';
  if (game.hose.held) {
    const muddy = Math.round(Math.max(unit.mud.state.body, unit.mud.state.wheels) * 100);
    return { text: muddy > 0 ? `Hold E to wash the ${unit.label} (${muddy}% muddy)   ·   G put the hose back` : `The ${unit.label} is clean   ·   G put the hose back` };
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
    if (quad.fuel.space < 0.01) return { text: `The ${unit.label} is full   ·   G put the can down` };
    if (can.litres < 0.01) return { text: 'The can is empty   ·   G put the can down' };
    return { text: `Hold E to fill the ${unit.label} (${pct}%) with ${fuelText(can.oil, can.diesel, can.water, can.additive)}   ·   G put the can down` };
  }
  if (quad.crank && quad.atCrank && !game.player.isRiding) return { text: game.crankPrompt(quad) };
  const sulker = game.sulkerIn(quad);
  if (sulker) return { text: `${sulker.name} is sulking in the ${unit.label}   ·   E knock on the window` };
  if (quad.isTipped || tools.seatOffPrompt(unit)) return quad.isTipped ? `Right the ${unit.label}` : tools.seatOffPrompt(unit); // its seat off: nobody gets on (#922)
  const front = game.herAtTheFront(quad);
  if (front && canRideBench(game, quad)) return lookingAtBack(game, quad) ? `Get in the back (${front.name}'s driving)` : `Get in beside ${front.name} (she's driving)`;
  if (front && quad.hasBench && !quad.passenger && !benchSeatFor(game, quad)) return { text: `${front.name}'s driving and the bench is full` };
  const back = game.herOnBack(quad);
  if (front && quad.hasPillion && !quad.passenger && back) return { text: `${front.name}'s driving and ${back.name}'s on the back: no room` };
  if (front && quad.hasPillion && !quad.passenger) return `Get on the back (${front.name}'s driving)`;
  if (canSitOnBack(game, quad) && lookingAtPassengerSeat(game, quad)) {
    return `Sit ${quad.hasBench ? (lookingAtBack(game, quad) ? 'in the back' : 'in the passenger seat') : 'on the back'} of the ${unit.label}`;
  }
  return { action: `Ride the ${unit.label}`, keys: [...rideKeys(game, unit), ['U', tools.tankKey(unit)]] };
}

/** E on a vehicle: the first of the things you could do with it that applies, as its prompt said. */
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
  const driving = game.herDriving(quad);
  if (game.tooFastToMount(quad) && driving && !quad.hasBench) {
    // She pulls up and moves onto the back for you.
    driving.requestMount(quad);
    driving.voice.onRequest('back');
    return;
  }
  if (game.tooFastToMount(quad) || (!quad.isTipped && tools.seatOffPrompt(unit))) return; // (or its seat off, #922)
  const sulker = game.sulkerIn(quad);
  if (sulker) return game.knockOnWindow(sulker);
  const front = game.herAtTheFront(quad);
  if (quad.isTipped) quad.rightItself();
  else if (canRideBench(game, quad)) mountBench(game, unit);
  else if (quad.hasBench && front) return; // she's driving and the bench is full
  else if (front && game.herOnBack(quad)) return;
  else if (front && quad.hasPillion && !quad.passenger) mountPillion(game, unit);
  else if (canSitOnBack(game, quad) && lookingAtPassengerSeat(game, quad)) sitOnBack(game, unit);
  else mount(game, unit);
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

/** E on a vehicle (`interaction.add`): its prompt, what E does and what holding E does. */
export function addUnitPrompt(game: UnitPromptGame, unit: PromptUnit): void {
  unit.interaction = game.interaction.add({
    unit,
    target: unit.quad.proxy,
    prompt: () => unitPrompt(game, unit),
    feedback: 'own',
    interact: () => unitPress(game, unit),
    hold: (dt: number) => unitHold(game, unit, dt),
  });
}
