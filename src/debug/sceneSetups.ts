import * as THREE from 'three';
// The parts of the scenes that need the game itself rather than console lines: dressing the girls, putting the mini moto in the paddock
// with Jess, the flock where you can see it. Each takes the game and a `say(line)` that runs a console line (and throws if it fails),
// and returns the lines to show. The game methods are the ones the in-game actions use, so a scene shows what play would.
import { girlActions } from './girlActions.ts';
import type { GirlActionsGame, GirlsCompanion, GirlsUnit, GameCall } from './girlActions.ts';
import type { RestSpot } from '../npc/sitSpots.ts';
import type { DrivingGirl } from '../npc/companionDriving.ts';
import type { Line } from '../npc/chatter.ts';
import type { RailSpot } from '../npc/jumpers.ts';
import { isObjectLike } from '../core/saveData.ts';
import type { RideMount, RideSlot } from '../npc/girlState.ts';
import type * as calling from '../npc/callingBack.ts';
import type * as getOnOff from '../player/getOnOff.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import type { Player } from '../player/player.ts';
import type { World } from '../world/world.ts';
import type { Bench } from '../workshop/bench.ts';
import type { Bay } from '../workshop/benchJobs.ts';
import type { WorkshopUnit } from '../workshop/workshop.ts';
import type { Workshop } from '../workshop/workshop.ts';
import type { Spares } from '../workshop/spares.ts';
import type { PowerHost } from '../items/powerHost.ts';
import type { PodRack } from '../vehicle/pods.ts';
import type { Toolbox } from '../items/toolbox.ts';
import type { JerryCan } from '../items/jerryCan.ts';
import type { RackHost } from '../items/rackHost.ts';
import type { TractorWorkHost } from '../items/tractorWorkHost.ts';
import type { LogStack } from '../items/logSplitter.ts';
import type { WoodOnTrailers } from '../items/woodOnTrailers.ts';
import type { TipTrailer } from '../vehicle/tipTrailer.ts';
import type { MuckLoad } from '../world/farmJobs.ts';
import type { ClassifiedsView } from '../visitors/classifiedsView.ts';
import type { Mugs } from '../items/mug.ts';
import type { Flock } from '../world/flock.ts';
import type { FarmBirdsHost } from '../world/farmBirdsHost.ts';
import type { Daylight } from '../world/daylight.ts';
import type { Weather } from '../world/weather.ts';
import type { DayEvents } from '../farm/dayStory.ts';
import type { TrafficHost } from '../visitors/trafficHost.ts';
import type { TrafficBody } from '../visitors/trafficView.ts';
import type { HandJobSpec } from '../workshop/handJob.ts';
import type { GraphicsParams } from '../core/graphics.ts';
import type { DEFAULT_COMPLEXION_PARAMS } from '../npc/complexion.ts';
import type { DEFAULT_EARLIER_PARAMS } from '../npc/earlier.ts';
import type { Pod } from '../vehicle/dashPod.ts';
import type { RiverRemarks } from '../npc/riverWatchFeature.ts';
import type { Tea, TeaContext, TeaEvent } from '../npc/tea.ts';
import type { LightEvent, WorkLight } from '../npc/workLight.ts';
import { parkClear, type ParkGame } from './parkClear.ts';
import { workSpot, type GirlBench, type GirlBenchEvent } from '../npc/girlBench.ts';
import type { BarnFind } from '../vehicle/barnFind.ts';
import { benchStand } from '../world/barn.ts';
import { carryWeight } from '../npc/carrying.ts';
import { showSilencer } from '../workshop/kitYardSteps.ts';
import { findFlockSpot } from '../world/flock.ts';
import { completeStyle, outfitsFor } from '../npc/outfits.ts';
import { wardrobeLook, styleFor, describeLook, OUTFIT_LOOKS, LAYERS } from './wardrobe.ts';
import { RoleLineup } from './roleLineup.ts';
import { KitLineup } from './kitLineup.ts';
import { polygonBounds } from '../world/polygons.ts';
import { suitColour } from '../npc/overalls.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../core/graphics.ts';
import { DASH_LAMPS } from '../vehicle/dashState.ts';
import { isBrandNew } from '../vehicle/pristine.ts';
import { pickupPlace } from '../vehicle/transporterModel.ts';
import { PLANT_TRAILER } from '../vehicle/plantTrailerModel.ts';
import { MoverRig } from '../visitors/moverRig.ts';
import { SliceClone } from '../world/sliceClone.ts';
import { VISITOR_KINDS } from '../world/traffic.ts';
import { FARM_QUAD_GROUND_OFFSET, FARM_QUAD_LAYOUT } from '../vehicle/neighbourVehicles.ts';
import { LORRY_PLAN, fromPlan } from '../world/layout.ts';
import { BenchJob } from '../workshop/benchJobs.ts';
import { jobSpec } from '../workshop/handJob.ts';
import { TUNE_WAYS, STOCK_KIND, isTuneKind } from '../workshop/tuneSteps.ts';
import { complexionTarget, freckleAmount } from '../npc/complexion.ts';
import { ridesAstride } from '../npc/ridingPose.ts';

/** A vehicle as the setups move, start and strip it: the unit's class, as the girls' actions take it, and what the farm gives it. */
export type SceneUnit = QuadUnit & GirlsUnit & WorkshopUnit & getOnOff.RideUnit & {
  engineOut?: boolean;
  barnFind?: BarnFind | null;
  tarp?: THREE.Object3D | null;
};

/** The game as the scenes' setups read it: the girls' actions' view of it, and what the setups move and set themselves. */
export type SceneGame = Omit<GirlActionsGame, 'units' | 'girlUnits' | 'world' | 'player' | 'riddenUnit' | 'companions'> & SceneOwnGame;

/** A girl as the setups read her: as the girls' actions take her, and whether she is on the mini moto (npc/companionDriving.ts). */
export type SceneGirl = GirlsCompanion & Pick<DrivingGirl, 'motoRide'>;

/** What a setup runs a console line with: it throws if the line fails. */
export type Say = (line: string) => void;

/** The transporter scene's rig as it stands in the yard: the group put in the scene, the mover's trailer, the pickup borrowed from the lane and the quad's copy. */
export interface Transporter { parked: THREE.Group, rig: MoverRig, pickup: TrafficBody, quad: THREE.Object3D }

/** The barn's two painted bays, the small one for the quads and the big one in the second span, as the bench reads them. */
interface SceneBays { bay: Bay, bay2: Bay }

interface SceneOwnGame extends Pick<ParkGame, 'physics' | 'RAPIER'> {
  moneyTin: { lidUp(): { x: number, z: number, heading: number } };
  companions: SceneGirl[];
  units: SceneUnit[];
  girlUnits: SceneUnit[];
  riddenUnit: SceneUnit | null;
  boardUnit: SceneUnit | null;
  ploverUnit: SceneUnit | null;
  player: GirlActionsGame['player'] & Pick<Player, 'moveTo' | 'yaw'>;
  world: Pick<World, 'fields' | 'heightAt' | 'floorTopAt' | 'inBarn' | 'terrain' | 'props' | 'heights'> & { layout: World['layout'] & SceneBays };
  scene: THREE.Object3D;
  bench: Bench;
  workshop: Workshop;
  spares: Spares;
  power: PowerHost;
  podRack: PodRack;
  pods: Record<string, Pod>;
  toolbox: Toolbox;
  petrolCan: JerryCan | null;
  rackLoads: RackHost;
  tractorWork: TractorWorkHost;
  logStack: LogStack | null;
  woodOnTrailers: WoodOnTrailers;
  tipTrailer: TipTrailer;
  muck: MuckLoad;
  classifiedsView: ClassifiedsView;
  mugs: Mugs;
  flock: Flock | null;
  hillFlockAllowed: ((x: number, z: number) => boolean) | null;
  flaskSpot: { x: number, z: number } | null;
  farmBirdsHost: FarmBirdsHost | null;
  daylight: Daylight;
  weather: Weather;
  season: string;
  graphics: GraphicsParams;
  complexionParams: typeof DEFAULT_COMPLEXION_PARAMS;
  dayEvents: DayEvents;
  earlierParams: typeof DEFAULT_EARLIER_PARAMS;
  trafficHost: TrafficHost;
  showBucketList(): void;
  turnBucketPage(by: number): void;
  // What a girl does for herself or for you, and the game's own hand in each (#2011).
  tea: Tea;
  teaContext(ridden: SceneUnit | null): TeaContext;
  handleTeaEvent(e: TeaEvent): void;
  workLight: WorkLight;
  workLightContext(c: SceneGirl): Parameters<WorkLight['offers']>[0];
  handleWorkLight(e: LightEvent): void;
  riverRemarks: RiverRemarks;
  girlBench: GirlBench;
  handleGirlBench(e: GirlBenchEvent | null): void;
  // What the scenes keep on the game between runs: which wardrobe look is next, the everyone-else line-up, the transporter's rig.
  sceneCounters?: { wardrobe?: number };
  roleLineup?: RoleLineup | null;
  kitLineup?: KitLineup | null;
  moverRig?: MoverRig;
  sceneTransporter?: Transporter | null;
  // The game's own methods, as play calls them.
  settleGirl: GameCall<typeof calling.settleGirl>;
  mount: GameCall<typeof getOnOff.mount>;
  tryDismount: GameCall<typeof getOnOff.tryDismount>;
  getOffBack: GameCall<typeof getOnOff.getOffBack>;
  canSitOnBack: GameCall<typeof getOnOff.canSitOnBack>;
  sitOnBack: GameCall<typeof getOnOff.sitOnBack>;
  showRack(): void;
  debugEngineOut(unit: SceneUnit, out: boolean): void;
  carryThing(girl: SceneGirl, thing: JerryCan, kind: string, dest: { x: number, z: number, yaw: number }, onDown?: () => void): boolean;
}

const HOLD = 'scene';

/** A girl's action by its verb (girlActions.ts), run for her; one she doesn't have throws, naming it, where the JavaScript threw. */
function runAction(g: SceneGame, id: string, verb: string): void {
  const a = girlActions(g).find(id, verb);
  if (!a) throw new TypeError(`no action "${verb}" for ${id}`);
  a.run(id);
}

/** Those of these girls the farm has, in that order. */
const girlsOf = (g: SceneGame, ids: string[]): SceneGirl[] => ids.map((id) => g.companions.find((c) => c.character.id === id)).filter((c): c is SceneGirl => !!c);
const ground = (g: SceneGame, x: number, z: number): number => g.world.heightAt(x, z);

/** Whether a girl is on her feet and free to be put somewhere: not still on a vehicle or getting down from one (the opening's hay trailer). */
const onFeet = (c: SceneGirl): boolean => c.fsm.is('idle', 'walking');
const stillDown = (g: SceneGame, girls: SceneGirl[] = g.companions): string[] => {
  const slow = girls.filter((c) => !onFeet(c)).map((c) => c.name);
  return slow.length ? [`${slow.join(' and ')} not on foot yet (still getting down from something): run it again in a few seconds`] : [];
};

/** Stands a girl at a spot facing a point, held there until `scene end`. */
function stand(g: SceneGame, c: SceneGirl | undefined, x: number, z: number, facing: { x: number, z: number }): void {
  if (!c) throw new TypeError('no girl to stand there on this farm'); // where settling her threw
  g.settleGirl(c);
  const h = Math.atan2(facing.x - x, facing.z - z);
  c.root.position.set(x, ground(g, x, z), z);
  c.heading = h;
  c.root.rotation.y = h;
  c.hold(HOLD, 'a scene has her standing here (scene end lets her go)');
}

/** Before any scene: off whatever you are on, driving it or riding on the back (the console's tp refuses while you are on one). */
export function getOff(g: SceneGame): void {
  if (g.riddenUnit) g.tryDismount();
  else if (g.boardUnit) g.getOffBack();
}

/**
 * Every kit's pieces in rows by kit, in Long Piece (wide, with an even rise; the farm's biggest field is the hill), with you at its near edge
 * facing them (#1895, debug/kitLineup.ts): the scene lines make it midday and sunny. On a farm without Long Piece, its widest field.
 */
export function kitLineup(g: SceneGame, say: Say): string[] {
  const fields = g.world.fields.polygons;
  const pts = fields.longpiece ?? Object.values(fields).sort((a, b) => {
    const wide = (q: typeof a): number => { const r = polygonBounds(q); return r.maxX - r.minX; };
    return wide(b) - wide(a);
  })[0];
  const b = pts ? polygonBounds(pts) : null;
  const me = b ? { x: (b.minX + b.maxX) / 2, z: b.minZ + 6 } : g.world.layout.yard;
  say(`tp me ${me.x} ${me.z} 0`); // facing +z, into the field
  return (g.kitLineup ??= new KitLineup(g)).show(me);
}

/** Lets the girls go about their day again. */
export function endScene(g: SceneGame): string[] {
  for (const c of g.companions) c.release(HOLD);
  callOffJobs(g);
  dropTransporter(g);
  g.roleLineup?.hide(); // the wardrobe scene's line-up of everyone else (#867)
  g.kitLineup?.hide(); // the kit line-up (#1895)
  g.graphics.hedgeFullDistance = DEFAULT_GRAPHICS_PARAMS.hedgeFullDistance;
  g.graphics.treeFullDistance = DEFAULT_GRAPHICS_PARAMS.treeFullDistance;
  g.graphics.pieceFullDistance = DEFAULT_GRAPHICS_PARAMS.pieceFullDistance;
  return ['the girls are free again, and the hedges go back to swapping at their usual distance'];
}

/**
 * Both girls stood close in front of you in the yard, facing you, the colour in their faces brought straight to what the weather now gives
 * rather than over a minute (#180): the cold's pink and pallor, or the heat's flush, and Jess's freckles.
 */
export function faces(g: SceneGame, say: Say): string[] {
  const me = g.world.layout.yard;
  say(`tp me ${me.x} ${me.z} 0`); // facing south
  g.companions.forEach((c, i) => {
    stand(g, c, me.x + (i === 0 ? -0.45 : 0.45), me.z + 1.3, me);
    Object.assign(c.complexion, complexionTarget({ temperature: g.weather.temperature, wind: g.weather.wind, speed: 0 }, g.complexionParams));
    c.complexion.freckles = freckleAmount(c.complexion.base, g.season);
  });
  return [...stillDown(g), `${g.weather.temperature} °C, ${g.season}: look down at their faces`];
}

/** The wardrobe from its first cardigan look (#868): buttoned over her polo with nothing over it; `scene wardrobe` again for each next layer. */
export function cardigans(g: SceneGame, say: Say): string[] {
  g.sceneCounters = { ...g.sceneCounters, wardrobe: OUTFIT_LOOKS.findIndex((o) => o.style.kind === 'cardigan') * LAYERS.length };
  return wardrobe(g, say);
}

/** The wardrobe from its first rugby shirt look (#869): done up with nothing over it; `scene wardrobe` again for each next layer. */
export function rugbyShirts(g: SceneGame, say: Say): string[] {
  g.sceneCounters = { ...g.sceneCounters, wardrobe: OUTFIT_LOOKS.findIndex((o) => o.style.kind === 'rugby') * LAYERS.length };
  return wardrobe(g, say);
}

/** The wardrobe scene from its first dungarees look (#870). */
export function dungareesOn(g: SceneGame, say: Say): string[] {
  g.sceneCounters = { ...g.sceneCounters, wardrobe: OUTFIT_LOOKS.findIndex((o) => o.style.dungarees) * LAYERS.length };
  return wardrobe(g, say);
}

export function wardrobe(g: SceneGame, say: Say): string[] {
  const me = g.world.layout.yard; // not the player's position: that only catches up with `tp` on the next physics step
  say(`tp me ${me.x} ${me.z} 0`); // facing south, the girls stood in front of you
  const look = wardrobeLook(g.sceneCounters?.wardrobe ?? 0);
  g.sceneCounters = { ...g.sceneCounters, wardrobe: look.number }; // look.number is one past the index shown: the next run shows the next look
  // Take everything off the rack first so the two girls never fight over a jumper, and bring in any coat left out.
  for (const c of g.companions) {
    const id = c.character.id;
    g.jumpers.hung(id);
    g.coats.hung(id);
  }
  g.coats.restoreLeft?.([]);
  // The look's coats left out (#186): Amy's over the front rack of the quad nearest you, Jess's over the nearest gate.
  const near = (kind: string): RailSpot | undefined => (g.layers?.spots() ?? []).filter((s) => s.kind === kind).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
  const spots = look.layer.leftCoat ? [near('quad'), near('gate')] : [];
  const left: string[] = [];
  g.companions.forEach((c, i) => {
    const id = c.character.id;
    stand(g, c, me.x + (i === 0 ? -1.3 : 1.3), me.z + 4, me);
    c.setStyle({ ...completeStyle(c.outfit.style), ...styleFor(look, id, (k) => outfitsFor(c.character.outfitOdds).includes(k), i) });
    const jumper = g.jumpers.list[i];
    const coat = g.coats.list[i];
    if ((look.layer.jumper || look.layer.tied) && jumper) {
      g.jumpers.dressed(id, jumper.id);
      c.setJumper(g.jumpers.colourOf(jumper.id));
      if (look.layer.tied) {
        g.jumpers.tied[id] = true; // round her waist (#186)
        c.setJumperTied(g.jumpers.colourOf(jumper.id));
      }
    } else c.setJumper(null);
    g.layers?.setSleeves(id, !!look.layer.sleevesUp, 3600); // her sleeves up (#186), held for the look
    if (spots[i] && coat) {
      g.coats.slung(id, coat.id, spots[i]);
      left.push(`${c.name}'s coat is over ${spots[i].kind === 'quad' ? `the ${spots[i].id}'s front rack` : `the ${spots[i].id} gate`}, ${Math.round(Math.hypot(spots[i].x - me.x, spots[i].z - me.z))} m off at ${spots[i].x.toFixed(1)} ${spots[i].z.toFixed(1)}`);
    }
    if (look.layer.coat && coat) {
      g.coats.dressed(id, coat.id);
      c.setCoat(g.coats.colourOf(coat.id));
      g.coats.hoodHeld[id] = { up: look.layer.hood, until: g.coats.clock + 3600 };
      c.setHood(look.layer.hood);
    } else {
      c.setCoat(null);
      delete g.coats.hoodHeld[id];
    }
    c.setOveralls(look.layer.overalls ? suitColour(id) : null); // her own boiler suit (#185)
  });
  g.showRack();
  // Behind them, one of everyone else in what her role is dealt today (#867, debug/roleLineup.ts).
  const others = (g.roleLineup ??= new RoleLineup(g)).show(me);
  return [describeLook(look), ...left, ...others, ...stillDown(g), 'run it again for the next look, scene end lets the girls go'];
}

/** Amy in her boiler suit and Jess greasy from the bench (#185), stood in front of you in the yard. */
export function benchClothes(g: SceneGame, say: Say): string[] {
  const me = g.world.layout.yard;
  say(`tp me ${me.x} ${me.z} 0`); // facing south, the girls stood in front of you
  g.companions.forEach((c, i) => {
    stand(g, c, me.x + (i === 0 ? -1.3 : 1.3), me.z + 4, me);
    if (c.character.id === 'amy') c.setOveralls(suitColour('amy'));
    if (c.character.id === 'jess') c.mucky.grease = 0.8;
  });
  return [...stillDown(g), 'Amy in her boiler suit, Jess greasy from the bench; scene end lets them go'];
}

/**
 * Both girls with black hands and a smear down the fronts of their thighs (#187), in shorts and their own clothes, stood in front of you
 * in the yard. Not wiping again for a while, so they hold still to be looked at.
 */
export function greaseHands(g: SceneGame, say: Say): string[] {
  const me = g.world.layout.yard;
  say(`tp me ${me.x} ${me.z} 0`);
  g.companions.forEach((c, i) => {
    stand(g, c, me.x + (i === 0 ? -1.3 : 1.3), me.z + 4, me);
    c.setOveralls(null);
    c.setStyle({ ...completeStyle(c.outfit.style), bottoms: 'shorts' });
    Object.assign(c.mucky, { hands: 0.9, smear: 0.7, grease: 0, sinceWipe: 0 });
  });
  return [...stillDown(g), 'black hands and a smear on their shorts; girl.<name>.hands and girl.<name>.smear set them, girl <name> wipe-hands has her wipe them; scene end lets them go'];
}

/** The old farm's paddock, where the mini moto was put: none since Home Ground's rails took its fences. */
function paddockOf(g: SceneGame): { x: number, z: number, half: number } | undefined {
  return g.world.layout.paddock;
}

export function moto(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.spec.miniMoto);
  if (!u) return ['this farm has no mini moto (one is bought from the barn\'s ads and turns up the next morning), so there is nothing to put in the paddock'];
  const p = paddockOf(g);
  if (!p) return ['this farm has no paddock (the new farm\'s is Home Ground, so ride the mini moto there with tp me home)'];
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (u.quad.rider || u.quad.driver) return ['the mini moto has someone on it already: scene end, then reset it'];
  u.quad.placeAt(p.x, p.z, Math.PI / 2); // along the paddock, nose to the yard
  say(`tp me ${p.x + p.half + 6} ${p.z} 270`);
  if (!jess) throw new TypeError('no girl "jess" on this farm'); // where settling her threw
  g.settleGirl(jess);
  jess.root.position.set(p.x + 3, ground(g, p.x + 3, p.z + 2), p.z + 2);
  runAction(g, 'jess', 'tz65');
  return ['the mini moto is in the paddock and Jess is going for it', 'she may refuse it or come off, as she would in play'];
}

/** On the back of the Farm 300 by itself, so a girl comes and drives you about: hold V to look closer from the back (#620). */
export function zoomBack(g: SceneGame): string[] {
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['this farm has no Farm 300'];
  if (!g.canSitOnBack(u.quad)) return ['the Farm 300 has someone on it, is moving or tipped, or your hands are full: scene end, then reset it'];
  g.sitOnBack(u);
  return ['you are on the back of the Farm 300: hold [V] (LT on a pad) to look closer, and a girl comes to drive you about within half a minute'];
}

/** At the wheel of the Crag (or the Tor, the Yak or a car), the handbrake on, to look across and move seats with E (#917). */
export function seatMove(g: SceneGame): string[] {
  const u = ['crag', 'tor', 'yak', 'finch', 'griffin', 'vauclair'].map((model) => g.units.find((x) => x.model === model)).find((x) => x?.quad.hasBench);
  if (!u) return ['this farm has no Crag, Tor, Yak or car'];
  if (u.quad.rider || u.quad.driver || u.quad.passenger) return [`the ${u.label} has someone in it already: scene end, then reset it`];
  g.mount(u);
  u.quad.parkBrake = true;
  return [`you are at the wheel of the ${u.label}: look across at the passenger seat (or back at the back seats) and press [E] to move to it, and look at the empty wheel to move back`];
}

/**
 * Amy in the Finch's passenger seat and Jess behind her (the Griffin's if there is no Finch), sat there as the morning sits them and
 * belted up a couple of seconds later, so their belts can be looked at from beside the car and from the driver's seat (#305).
 */
export function beltsWorn(g: SceneGame): string[] {
  const car = carToSit(g);
  if (!car) return ['this farm has no Finch or Griffin here today'];
  const out: string[] = [];
  for (const [id, seat] of [['amy', 'left'], ['jess', 'rearLeft']]) {
    const c = g.companions.find((x) => x.character.id === id);
    const slot = car.mount.slots[seat];
    if (!c || !slot || slot.girl || !c.sitInNow(car.mount, slot)) {
      out.push(`${id === 'amy' ? 'Amy' : 'Jess'} isn't free to sit in it just now (or the seat is taken): try again in a moment`);
      continue;
    }
    car.ride.ask(id); // she stays sat until you ask her out
  }
  out.push(`they're in the ${car.label}: their belts go on after a couple of seconds. Look from beside it, then get in at the wheel (tp me ${car.kind} puts you by it) and look across and back`);
  return out;
}

/** A car's seats as the scene sits the girls in them (vehicle/utvMount.ts): it reads the seats by name, and the girl takes the rest. */
type CarSeats = RideMount & { slots: Partial<Record<string, RideSlot>> };
const isCarSeats = (m: unknown): m is CarSeats => isObjectLike(m) && isObjectLike(m.slots);
/** Who sits in a car (npc/utvRide.ts), as the scene asks a girl to stay. */
interface CarRide { ask(id: string): void }
const isCarRide = (r: unknown): r is CarRide => isObjectLike(r) && typeof r.ask === 'function';

/** The Finch here today (or else the Griffin), with its seats and who sits in them. */
function carToSit(g: SceneGame): { kind: string, label: string | undefined, mount: CarSeats, ride: CarRide } | undefined {
  for (const kind of ['finch', 'griffin']) {
    const l = g.bigs.cabs().find((x) => x.kind === kind && x.unit && x.mount);
    if (!l?.unit) continue;
    const { unit, mount, ride } = l;
    if (!isCarSeats(mount) || !isCarRide(ride)) throw new TypeError(`the ${kind} has no seats to sit the girls in`); // a car's are always these
    return { kind, label: 'label' in unit && typeof unit.label === 'string' ? unit.label : undefined, mount, ride };
  }
  return undefined;
}

/** Jess at the wheel of the Finch (or the Griffin) and Amy beside her, for their feet on the pedals and the floor (#610). */
export function carFeet(g: SceneGame): string[] {
  const car = carToSit(g);
  if (!car) return ['this farm has no Finch or Griffin here today'];
  const out: string[] = [];
  for (const [id, seat] of [['jess', 'driver'], ['amy', 'left']]) {
    const c = g.companions.find((x) => x.character.id === id);
    const slot = car.mount.slots[seat];
    if (!c || !slot || slot.girl || !c.sitInNow(car.mount, slot)) {
      out.push(`${id === 'amy' ? 'Amy' : 'Jess'} isn't free to sit in it just now (or the seat is taken): try again in a moment`);
      continue;
    }
    car.ride.ask(id); // she stays sat until you ask her out
  }
  out.push(`they're in the ${car.label}: open the doors and look in at their feet, Jess's on the clutch and the accelerator, Amy's on the floor (tp me ${car.kind} puts you by it)`);
  return out;
}

/**
 * Starts a job by hand on a vehicle, as its bench row does. A job with no steps for that vehicle throws, naming both, where the JavaScript threw
 * starting it with none.
 */
function startByHand(g: SceneGame, u: SceneUnit, kind: string, spec: HandJobSpec | null): void {
  const job = new BenchJob(kind, g.bench.params, g.spares);
  if (!spec) throw new TypeError(`no "${kind}" job by hand for the ${u.model}`);
  g.bench.hand.start(u, job, spec);
}

/** Puts a girl at the foot of a rest spot and sends her up to sit on it until `scene end` (#611). */
function sitOn(g: SceneGame, c: SceneGirl, spot: RestSpot): boolean {
  g.settleGirl(c);
  const at = c.restStandPoint(spot);
  c.root.position.copy(at);
  if (!c.goRest(spot, { stay: Infinity })) return false;
  c.hold(HOLD, 'a scene has her sitting here (scene end lets her go)');
  return true;
}

/** Amy on the straw bale nearest Home Ground's rail and Jess on the rail, for their legs where they sit (#611). */
export function sitBales(g: SceneGame, say: Say): string[] {
  const missing = stillDown(g);
  if (missing.length) return missing;
  const [amy, jess] = ['amy', 'jess'].map((id) => g.companions.find((c) => c.character.id === id));
  if (!amy || !jess) return ['this farm needs both girls'];
  const rail = g.restSpots.find((s) => s.surface === 'rail');
  if (!rail) throw new TypeError('no rail to sit on on this farm');
  const near = (s: RestSpot): number => Math.hypot(s.x - rail.x, s.z - rail.z);
  const bale = g.restSpots.filter((s) => s.kind === 'bale').sort((a, b) => near(a) - near(b))[0];
  const out: string[] = [];
  const seats: [SceneGirl, RestSpot | undefined][] = [[amy, bale], [jess, rail]];
  for (const [c, spot] of seats) if (!spot || !sitOn(g, c, spot)) out.push(`${c.name} isn't free to sit down just now: try again in a moment`);
  if (!bale) throw new TypeError('no straw bale to sit on on this farm');
  // You, in front of the bale and to its side, looking at it.
  const fx = Math.sin(bale.yaw ?? NaN);
  const fz = Math.cos(bale.yaw ?? NaN);
  say(`tp me ${(bale.x + fx * 3 + fz * 1.5).toFixed(1)} ${(bale.z + fz * 3 - fx * 1.5).toFixed(1)}`);
  out.push(`Amy climbs onto the straw bale in front of you, and Jess onto the rail ${Math.round(near(bale))} m away: their thighs on top, their lower legs clear of the bale's face and the rails (girl amy fire and girl amy hut for the log and the bunk)`);
  return out;
}

/** Amy on the back of the Farm 300 side-saddle and Jess on its front rack, for their legs and feet on it (#611). */
export function sitQuads(g: SceneGame): string[] {
  const missing = stillDown(g);
  if (missing.length) return missing;
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['this farm has no Farm 300 here today'];
  if (u.quad.rider || u.quad.driver) return ['the Farm 300 has someone on it already: scene end, then get off it'];
  const out = [];
  for (const [id, seat] of [['amy', 'pillion'], ['jess', 'rack']]) {
    const c = g.companions.find((x) => x.character.id === id);
    if (!c?.availability({ asked: true }).free) {
      out.push(`${id === 'amy' ? 'Amy' : 'Jess'} isn't free just now: try again in a moment`);
      continue;
    }
    g.settleGirl(c);
    c.requestMount(u.quad, { seat });
    if (seat === 'pillion') c.sideSaddle = 1; // her legs over her left side
  }
  out.push("Amy gets on the back side-saddle, her feet together on the left fender, and Jess on the front rack with her feet on the nose; girl jess ride bruin for her astride on the Bruin's back, her feet up on its fenders");
  return out;
}

/** Jess on the back of the Farm 300 by herself, then Amy getting on to drive it, for what Jess's hands do behind each (after #2342). */
export const friendBack = (g: SceneGame): string[] => backOf(g, 'farm300', 'Farm 300');
/** The same on the farm bike, put in the yard for it, to see how she sits on its back (after #2339). */
export const friendBackBike = (g: SceneGame, say: Say): string[] => [...shepherdBeside(g, say), ...backOf(g, 'shepherd', 'farm bike')];
function backOf(g: SceneGame, model: string, name: string): string[] {
  const missing = stillDown(g);
  if (missing.length) return missing;
  const u = g.units.find((x) => x.model === model);
  if (!u) return [`this farm has no ${name} here today`];
  if (u.quad.rider || u.quad.driver) return [`the ${name} has someone on it already: scene end, then get off it`];
  const [amy, jess] = ['amy', 'jess'].map((id) => g.companions.find((x) => x.character.id === id));
  if (!amy?.availability({ asked: true }).free || !jess?.availability({ asked: true }).free) return ["the girls aren't both free just now: try again in a moment"];
  g.settleGirl(amy);
  g.settleGirl(jess);
  jess.requestMount(u.quad, { seat: 'pillion' });
  amy.requestDrive(u.quad);
  return ["Jess gets on the back, her hands on her thighs while she's by herself, and takes hold of Amy round the waist once Amy is on to drive"];
}

/** Jess in her polo with its neck open all the way, off to ride the RB300 by you, to watch her open neck as the quad shakes her (#1687). */
export function poloShake(g: SceneGame): string[] {
  const u = g.units.find((x) => x.model === 'rb300');
  if (!u) return ['this farm has no RB300 today'];
  if (u.quad.rider || u.quad.driver) return ['the RB300 has someone on it already: scene end, then reset it'];
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (!jess?.availability({ asked: true }).free) return ["Jess isn't free just now: scene end, then try again"];
  jess.setStyle({ ...completeStyle(jess.outfit.style), kind: 'polo' });
  jess.setPoloOpen(5);
  g.settleGirl(jess);
  jess.root.position.set(u.quad.position.x + 1.2, ground(g, u.quad.position.x + 1.2, u.quad.position.z + 0.5), u.quad.position.z + 0.5);
  jess.requestDrive(u.quad);
  return ["Jess is in her polo, open all the way, and getting on the RB300: watch the open neck as she rides and the quad shakes her (girl.jess.poloOpen 3 for two buttons done up)"];
}

/** You on the RB300 and Jess getting on behind you in her polo open two buttons, to look back and down her open neck (#1726). */
export function poloLookDown(g: SceneGame): string[] {
  const u = g.units.find((x) => x.model === 'rb300');
  if (!u) return ['this farm has no RB300 today'];
  if (u.quad.rider || u.quad.driver) return ['the RB300 has someone on it already: scene end, then reset it'];
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (!jess?.availability({ asked: true }).free) return ["Jess isn't free just now: scene end, then try again"];
  if (!jess.canRidePillion(u.quad)) return ["Jess can't ride on the back of the RB300"];
  jess.setStyle({ ...completeStyle(jess.outfit.style), kind: 'polo' });
  jess.setPoloOpen(2);
  g.settleGirl(jess);
  g.mount(u);
  const rider: unknown = u.quad.rider; // you, once you are on
  if (rider !== g.player) return ["you couldn't get on the RB300 just now (already riding, or it's moving or has its seat off): get off, then try again"];
  jess.root.position.set(u.quad.position.x + 1.2, ground(g, u.quad.position.x + 1.2, u.quad.position.z + 0.5), u.quad.position.z + 0.5);
  jess.requestMount(u.quad, { seat: 'pillion' });
  return ['You are on the RB300 and Jess is getting on behind you in her polo, open two buttons: look round and down her open neck for her skin in it (girl.jess.poloOpen 1 to 5 for more or fewer undone)'];
}

/**
 * You on a quad 30 m up the river crossing's south landing, facing down it with the engine running and its brake on, and Amy getting on behind you,
 * the warning ready to be given again, to ride down and hear her (#1684).
 */
export function riverWarn(g: SceneGame, say: Say): string[] {
  const at = g.world.heights.brook?.crossing()?.landing(1, 30);
  if (!at) return ['this farm has no river crossing to ride down to'];
  const [amy] = girlsOf(g, ['amy']);
  if (!amy) return ['this farm has no Amy to warn you'];
  const missing = stillDown(g, [amy]);
  if (missing.length) {
    g.settleGirl(amy); // still on the back from the last ride down, where she would wait minutes to be asked off
    return missing;
  }
  const free = (u: SceneUnit | undefined): u is SceneUnit => !!u && !u.engineOut && !u.quad.rider && !u.quad.driver && amy.canRidePillion(u.quad);
  const u = [g.units.find((x) => x.model === 'farm300'), ...g.girlUnits].find(free);
  if (!u) return ['no quad with room for Amy on the back is free just now: scene end, then try again'];
  g.settleGirl(amy);
  say(`tp ${u.id} ${at.x.toFixed(1)} ${at.z.toFixed(1)} 180`); // facing north, down to the water
  if (u.quad.manual) u.quad.parkInNeutral(); // left in first by the last ride down, it may stall against the brake
  say(`start ${u.id}`);
  g.mount(u);
  const rider: unknown = u.quad.rider; // you, once you are on
  if (rider !== g.player) return [`you couldn't get on the ${u.label} just now: get off what you are on, then try again`];
  u.quad.parkBrake = true; // it waits on the slope for her
  amy.root.position.set(at.x + 1.2, ground(g, at.x + 1.2, at.z + 0.5), at.z + 0.5);
  amy.requestMount(u.quad, { seat: 'pillion' });
  g.riverRemarks.clearWarning();
  return [`You are on the ${u.label} 30 m up from the river's crossing and Amy is getting on behind you: once she is sat, put it in gear, take the brake off ([Space]) and ride down to the water, and she warns you as you come to it (river.warn says whether she did, or why not)`];
}

/** On the Adder in the yard, warm and running with the parking brake on, so the throttle only revs it (#860). */
export function hotrev(g: SceneGame): string[] {
  const u = g.units.find((x) => x.model === 'adder');
  if (!u) return ['this farm has no Adder, so there is nothing to rev'];
  if (u.quad.rider || u.quad.driver) return ['the Adder has someone on it already: scene end, then reset it'];
  g.mount(u);
  u.quad.parkBrake = true;
  return ['you are on the Adder with the parking brake on: hold the throttle and feel the power go as it gets too hot within a minute or two (its dash has no gauge: fit a pod to watch the needle)'];
}

/** On a hot air-cooled quad in the yard, running: the Hornet if the farm has it, else another that pinks (#861). */
export function hotpink(g: SceneGame, say: Say): string[] {
  const prone = (u: SceneUnit): boolean => !u.engine.params.waterCooled && !u.engine.params.compressionIgnition && u.engine.params.pinkProne > 0 && !u.spec.miniMoto;
  const u = g.units.find((x) => x.model === 'hornet') ?? g.units.find((x) => prone(x) && !x.engineOut);
  if (!u) return ['this farm has no air-cooled quad that pinks'];
  if (u.quad.rider || u.quad.driver) return [`the ${u.label} has someone on it already: scene end, then reset it`];
  say(`tp ${u.id} to yard`);
  say(`start ${u.id}`);
  say(`tp me ${u.id}`);
  u.engine.metalC = u.engine.params.pinkFromC + 25; // hot already, as if it had been worked hard in the sun
  return [`you are on the ${u.label} with its engine hot: let it idle and it stays quiet, then pull away or rev it and it pinks`];
}

/** The Finch (or another car, the Tor or the Crag) running where it is parked, low on coolant and hot enough to boil over, you stood looking at its nose (#916). */
export function carboil(g: SceneGame, say: Say): string[] {
  const u = ['finch', 'griffin', 'vauclair', 'tor', 'crag'].map((model) => g.units.find((x) => x.model === model)).find((x) => x && !x.engineOut);
  if (!u) return ['this farm has no car, Tor or Crag to boil over'];
  if (u.quad.rider || u.quad.driver) return [`the ${u.label} has someone on it already: scene end, then reset it`];
  say(`start ${u.id}`);
  // Five metres ahead of its nose, facing it (not moved first: a vehicle sent somewhere only gets there on the next physics step).
  const q = u.quad;
  const x = q.position.x + Math.sin(q.yaw) * 5;
  const z = q.position.z + Math.cos(q.yaw) * 5;
  g.player.moveTo({ x, y: g.world.heightAt(x, z) + 0.5, z });
  g.player.yaw = q.yaw;
  u.engine.coolant = 0.3; // low: it steams from the radiator, and its boiling point is well under the stall
  u.engine.coolantC = u.engine.params.hotFromC + 10; // as if it had been worked hard: over that boiling point, so it boils over at once
  return [`the ${u.label} is boiling over in front of you: watch the steam come out of the grille and from under the bonnet's front edge, not the cab`];
}

/** Two vehicles side by side in the yard, one with a fortnight's use on a new body and one as new (#123): the Adder and the Hornet if the farm has them. */
export function bodyWear(g: SceneGame, say: Say): string[] {
  const free = (u: SceneUnit): boolean => !!u.bodyAge && !u.barnFind && !u.engineOut && !u.quad.rider && !u.quad.driver;
  const order = ['adder', 'hornet', 'farm300', 'rb300', 'tz65', 'bruin', 'ursa', 'shepherd'];
  const [aged, fresh] = [...order.map((model) => g.units.find((x) => x.model === model)).filter((u): u is SceneUnit => !!u && free(u)), ...g.units.filter(free)]
    .filter((u, i, all) => all.indexOf(u) === i);
  if (!aged || !fresh) return ['this farm has not two vehicles free to stand side by side'];
  // Placed by coordinates, as a vehicle sent somewhere only gets there on the next physics step: the second can't be sent to the first.
  say('tp me to yard'); // you move at once, so where you land is the yard's spot on this farm's layout
  const y = { x: g.player.position.x, z: g.player.position.z };
  say(`tp ${aged.id} ${y.x - 1.6} ${y.z} 0`);
  say(`tp ${fresh.id} ${y.x + 1.6} ${y.z} 0`);
  // Six metres in front of their noses, facing them (as carboil stands you).
  g.player.moveTo({ x: y.x, y: g.world.heightAt(y.x, y.z + 6) + 0.5, z: y.z + 6 });
  g.player.yaw = 0;
  aged.bodyAge.set(0.2); // about what a fortnight of ordinary use puts on a new body (tests/bodyAge.test.js)
  fresh.bodyAge.set(0);
  return [`the ${aged.label} has a fortnight of use on a new body and the ${fresh.label} beside it is as new: look at the edges, the seat and footboards, the folds and the plastics`];
}

export function flock(g: SceneGame, say: Say): string[] {
  const [cx, cz] = g.world.layout.hill.climb.points[0];
  if (!g.flock) return ['there is no flock on this farm'];
  // By the climb's first cones if the flock's half of the hill is there, else on the nearest ground it has (the fence leaves it one half, and the day may rest the other).
  const allowed = g.hillFlockAllowed;
  let at = { x: cx, z: cz + 14 };
  if (allowed && !allowed(at.x, at.z)) {
    const p = g.world.layout.hill.pasture;
    at = findFlockSpot(allowed, { minX: p.minX + 8, maxX: p.maxX - 8, minZ: p.minZ + 20, maxZ: p.maxZ - 8 }, () => 0.5) ?? at;
  }
  g.flock.place(at);
  say(`tp me ${at.x} ${at.z - 8} 0`);
  return ['the flock is grazing on its half of the hill, just past the stream where the ground allows; walk on and they will look up'];
}

export function flask(g: SceneGame, say: Say): string[] {
  const v = g.flaskSpot;
  if (!v) return ['there is no rock for the flask on this farm'];
  const amy = g.companions.find((c) => c.character.id === 'amy');
  say('weather fair');
  say('weather.time 15');
  if (!amy) throw new TypeError('no girl "amy" on this farm'); // where settling her threw
  g.settleGirl(amy);
  amy.root.position.set(v.x + 3, ground(g, v.x + 3, v.z), v.z);
  say(`tp me ${v.x - 3} ${v.z - 3} 0`);
  runAction(g, 'amy', 'flask');
  return ['Amy is a few steps from the rock with the flask, and you are beside it'];
}

/** Two things in today's log and the wait before the girls bring them up cut to a few seconds, with you stood by them. */
export function earlier(g: SceneGame): string[] {
  g.dayEvents.add('race', { winner: 'jess', loser: 'amy' });
  g.dayEvents.add('stranded', { girl: 'amy', how: 'tip', quad: 'Finch' });
  g.earlierParams.earlierAfter = 30;
  return ['Jess has beaten Amy in a race and Amy has tipped a quad, as far as the day goes; stand near them and wait half a minute or so'];
}

/**
 * The hedges' far strips (world/hedgeFar.ts), the far oaks and bushes (world/scatter.ts, #837) and the far version of any kit piece placed in numbers
 * that carries one (world/kits/inNumbers.ts, #2029) brought in to 25 m, so most of what you see from the yard is the far version and you can compare.
 */
export function farHedges(g: SceneGame): string[] {
  g.graphics.hedgeFullDistance = 25;
  g.graphics.treeFullDistance = 25;
  g.graphics.pieceFullDistance = 25;
  return ['every hedge more than 25 m from you is its plain far strip (usually 150 m), and every oak and bush the lighter far one (usually 70 m), as is the far version of any kit piece that has one (usually 60 m); walk along a hedge to see the swap, scene end puts it back'];
}

/** The tractor at the woodpile with the splitter on it, running and held, a round on the beam and you beside it (#338). Not lines alone,
 * as a farm with no tractor or log yard has nothing for them to set. */
export function splitter(g: SceneGame, say: Say): string[] {
  const yard = g.world.layout.logYard;
  const dealt = g.bigs.unitOf('tractor');
  const unit = g.units.find((u) => u === dealt); // the tractor, if it is one of the farm's vehicles today
  const q = unit?.quad;
  if (!yard || !q || !g.logStack || !unit) return ['this farm has no tractor and woodpile, so there is nowhere to split'];
  if (q.rider || q.driver) return ['the tractor has someone on it: get them off, then run the scene again'];
  if (g.tractorWork.splitterTrailerOn()) return ['a trailer is on the tractor\'s drawbar, which hides the splitter: unhitch it, then run the scene again'];
  q.placeAt(yard.park.x, yard.park.z, yard.park.yaw);
  // placeAt moves the body; the model only follows on the next frame, and where you stand is read from the model, so bring it now.
  q.model.position.copy(q.currPos);
  q.model.quaternion.copy(q.currQuat);
  q.model.updateMatrixWorld(true);
  say('farm.splitter true');
  say(`start ${unit.id}`);
  q.parkBrake = true;
  const loaded = g.tractorWork.debugLoadRound();
  const me = g.tractorWork.beamSide();
  say(`tp me ${me.x.toFixed(1)} ${me.z.toFixed(1)} ${Math.round(me.heading)}`);
  return [
    loaded ? 'the tractor is running with its brake on and a round on the splitter: hold [E] at the beam to push the ram through it' : 'no round left in the piles to put on the beam (the Farm tab\'s "Empty the log stack (rounds dealt back)" deals them again)',
    'listen for the pump\'s whine as the ram moves, the strain as it meets the round, and the hiss as it comes back',
  ];
}

/**
 * A night with the girls stood in front of you and a vixen screaming from a hedge near them (#1248): you 40 m out from the hedge nearest
 * the yard, towards the yard, so there is a hedge in the fox's 30 to 70 m whatever the farm.
 */
export function foxNight(g: SceneGame, say: Say): string[] {
  const night = g.farmBirdsHost?.night;
  const yard = g.world.layout.yard;
  const near = (s: { x: number, z: number }): number => Math.hypot(s.x - yard.x, s.z - yard.z);
  const hedge = night?.hedges.reduce((a, b) => (near(b) < near(a) ? b : a), night.hedges[0]);
  if (!hedge) return ['this farm has no hedge for a fox to scream from'];
  const d = near(hedge) || 1;
  const x = hedge.x + ((yard.x - hedge.x) / d) * 40;
  const z = hedge.z + ((yard.z - hedge.z) / d) * 40;
  const facing = Math.round((Math.atan2(hedge.x - x, hedge.z - z) * 180) / Math.PI); // you face the hedge, the girls between you and it
  say(`tp me ${Math.round(x)} ${Math.round(z)} ${facing}`);
  const me = { x, z };
  const along = { x: (hedge.x - x) / 40, z: (hedge.z - z) / 40 };
  g.companions.forEach((c, i) => {
    const side = i === 0 ? -1.3 : 1.3;
    stand(g, c, x + along.x * 4 + along.z * side, z + along.z * 4 - along.x * side, me);
  });
  g.farmBirdsHost?.force('fox', me); // there is one: the hedge came from its night
  return ['the girls are stood in front of you facing you, and a vixen screams from a hedge near them: both jump', ...stillDown(g), '`birds fox` for another, scene end lets the girls go'];
}

/** A quarter of an hour after this farm's sunset, whatever the date: the light going and the owl starting in Hollow Wood (#980). */
function dusk(g: SceneGame, say: Say): string[] {
  const hour = Math.round((g.daylight.p.sunset + 0.25) * 100) / 100;
  say(`weather.time ${hour}`);
  return [`weather.time ${hour}: a quarter of an hour after sunset on this farm's date`];
}

/** You beside the Bruin (or, on a farm without one, another vehicle whose dash has warning lamps) with its key off, to turn it and watch the bulb check (#164). */
export function bulbcheck(g: SceneGame, say: Say): string[] {
  const free = (u: SceneUnit): boolean => !u.engineOut && !u.quad.rider && !u.quad.driver && !!DASH_LAMPS[u.spec.dashStyle ?? ''];
  const u = ['bruin', 'ursa', 'farm300'].map((model) => g.units.find((x) => x.model === model)).find((x) => x && free(x)) ?? g.units.find(free);
  if (!u) return ['this farm has no free vehicle with warning lamps on its dash'];
  say(`vehicle.${u.id}.ignition off`);
  say(`tp me ${u.id}`);
  return [`you are by the ${u.label} with its key off: get on and turn the key to watch its lamps light for a second and go out one at a time; vehicle.${u.id}.quirks.blownBulb sets a blown one`];
}

/** The Crag (or, on a farm without one, the Tor) in the yard with its bonnet up on its stay, and you beside it (#920). */
export function bonnet(g: SceneGame, say: Say): string[] {
  const u = ['crag', 'tor'].map((model) => g.units.find((x) => x.model === model)).find((x) => x && !x.quad.rider && !x.quad.driver);
  if (!u) return ['this farm has no free Tor or Crag'];
  say(`tp ${u.id} to yard`);
  say(`bonnet open ${u.id}`);
  say(`tp me ${u.id}`);
  return [`the ${u.label}'s bonnet is up: walk round to the front to look in, [E] there drops it and lifts it again, then get in to see past it`];
}

/** The Yak in the yard with its bed tipped up and its bonnet up, and you beside it (#924). */
export function yakBay(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.model === 'yak' && !x.quad.rider && !x.quad.driver);
  if (!u) return ['this farm has no free Yak'];
  say(`tp ${u.id} to yard`);
  say(`vehicle.${u.id}.bedUp true`);
  say(`bonnet open ${u.id}`);
  say(`tp me ${u.id}`);
  return [`the ${u.label}'s bed is tipped and its bonnet is up: look down under the bed at the diesel, and round at the front at the radiator, the coolant's tank and the brake fluid; [T] lets the bed down, [E] at the front drops the bonnet`];
}

/** On the Bruin (or the loan quad), running in the yard, hot and on reserve, so its lit warnings show from the seat (#254). */
export function hotdash(g: SceneGame, say: Say): string[] {
  const u = ['bruin', 'ursa'].map((model) => g.units.find((x) => x.model === model)).find((x) => x && !x.engineOut && !x.quad.rider && !x.quad.driver);
  if (!u) return ['this farm has no free Bruin or loan quad'];
  say(`tp ${u.id} to yard`);
  say(`start ${u.id}`);
  say(`tp me ${u.id}`);
  const f = u.quad.fuel;
  f.litres = f.params.reserveLitres * 0.8; // on reserve, the tap turned to it so it keeps running
  if (!f.params.noTap) f.tap = 'reserve';
  // Too hot, as if revved standing still: it cools back out of the red idling in a minute or two. The loan quad is air-cooled, so its metal.
  if (u.engine.params.waterCooled) u.engine.coolantC = u.engine.params.hotFromC + 8;
  else u.engine.metalC = u.engine.params.pinkFromC + 25;
  return [`you are on the ${u.label}, hot and on reserve: look at the dash for the thermometer flashing and the fuel pump lit; let it idle and the thermometer goes out as it cools`];
}

/**
 * A brand-new RB300 ticking over warm beside a used one, and you in front of them (#2124): the farm's own (or one put on as an ordinary ad
 * deals it) and one put on brand new, each only if the farm has none yet, so running it again adds nothing. A seeded game keeps no spawn.
 */
export function brandNewBeside(g: SceneGame, say: Say): string[] {
  const free = (u: SceneUnit): boolean => u.model === 'rb300' && !u.engineOut && !u.delivering && !u.quad.rider && !u.quad.driver;
  const find = (fresh: boolean): SceneUnit | undefined => g.units.find((u) => free(u) && isBrandNew(u) === fresh);
  if (!find(true)) say('spawn rb300 new');
  if (!find(false)) say('spawn rb300');
  const fresh = find(true);
  const used = find(false);
  if (!fresh || !used) return ['no RB300 could be put on this farm (a seeded game keeps nothing put on it): load your own farm and run the scene again'];
  say('tp me to yard');
  const y = { x: g.player.position.x, z: g.player.position.z };
  say(`tp ${used.id} ${y.x - 1.6} ${y.z} 0`);
  say(`tp ${fresh.id} ${y.x + 1.6} ${y.z} 0`);
  g.player.moveTo({ x: y.x, y: g.world.heightAt(y.x, y.z + 6) + 0.5, z: y.z + 6 }); // six metres in front of their noses, facing them
  g.player.yaw = 0;
  say(`start ${used.id}`);
  say(`start ${fresh.id}`);
  return [`the ${used.label} (${used.id}) on your left is used and the brand-new one (${fresh.id}) on your right: both warm at tickover, so listen to the beat and watch the shake`];
}

/** A vehicle rebuilt from photos in the yard and you beside it (#2336, #2338, #2340 to #2343), put on the farm first where it has none, as it comes only from the ads. A seeded game keeps no spawn. */
const besideOwn = (model: string, name: string, then: string) => (g: SceneGame, say: Say): string[] => {
  const find = (): SceneUnit | undefined => g.units.find((u) => u.model === model && !u.delivering && !u.barnFind && !u.quad.rider && !u.quad.driver); // (not the one under the tarp)
  if (!find()) say(`spawn ${model}`);
  const u = find();
  if (!u) return [`no ${name} could be put on this farm (a seeded game keeps nothing put on it): load your own farm and run the scene again`];
  say(`tp ${u.id} to yard`);
  say(`tp me ${u.id}`);
  return [`you are by the ${u.label}: ${then}`];
};
export const aspBeside = besideOwn('asp', 'kids\' quad', 'walk round it, then get on and look down at its bars');
export const tz65Beside = besideOwn('tz65', 'mini moto', 'walk round it, then get on, turn the key and hold [O] and let go to kick it over');
export const ploverBeside = besideOwn('plover', 'Plover', 'walk round it, then get on, tap and key on, tickle it with [Y] and hold [O] and let go to kick it over');
export const shepherdBeside = besideOwn('shepherd', 'farm bike', 'walk round it, then get on, tap and key on, and hold [O] and let go to kick it over');
export const t185Beside = besideOwn('t185', 'three-wheeler', 'walk round it, then get on, tap and key on, and hold [O] and let go to pull its cord');
export const clipperBeside = besideOwn('clipper', 'mower', 'walk round it, then get on, key on and hold [R] to start it, and let the blade in with [T]');
export const hartleyBeside = besideOwn('hartley', 'tractor', 'walk round it, then get on, key on, wait for the GLOW lamp and hold [R] to start it');
export const yakBeside = besideOwn('yak', 'Yak', 'walk round it, then get on, key on, wait for the GLOW lamp and hold [R] to start it');
export const torBeside = besideOwn('tor', 'Tor', 'walk round it, then get in, key on, pull the choke and hold [R] to start it');

/** You beside this farm's bodged quad (#165, vehicle/bodges.ts), or the Bruin given the bodges on a farm without one, with its key off. */
export function bodges(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.quad.bodges?.kinds.length && !x.quad.rider && !x.quad.driver) ?? g.units.find((x) => x.quad.canBodge && !x.quad.rider && !x.quad.driver);
  if (!u) return ['this farm has no free quad that could be bodged'];
  if (!u.quad.bodges.kinds.length) {
    say(`vehicle.${u.id}.quirks.exhaustBodge true`);
    say(`vehicle.${u.id}.quirks.lightBar true`);
    say(`vehicle.${u.id}.quirks.oddTyre rear left`);
  }
  say(`vehicle.${u.id}.ignition off`);
  say(`tp me ${u.id}`);
  return [`you are by the ${u.label}, the bodged quad: start it to hear the loud exhaust, ride with the bars straight to feel the odd tyre pull, and with the key off press [9] for the light bar`];
}

/** The tipping trailer backed up to the log stack, its tub full of logs, and you beside it to tip them out with T (#342). Not lines alone,
 * as where the stack is depends on the farm. */
export function woodTrailer(g: SceneGame, say: Say): string[] {
  const site = g.world.layout.logYard?.stack;
  const t = g.tipTrailer;
  if (!site || !g.logStack) return ['this farm has no log stack, so there is nowhere to tip the wood'];
  if (t.hitched) return ['the tipping trailer is hitched to something: unhitch it, then run the scene again'];
  if (t.bed.tip > 0.02 || t.slots.tub.girl || !g.muck.empty) return ['the tub is up, has someone in it or has muck in it: empty it, then run the scene again'];
  // Its back to the stack's front (the stack lies along its own x, the hedge behind it), so what is tipped lands at the stack's foot.
  const c = Math.cos(site.yaw);
  const n = Math.sin(site.yaw);
  t.place(site.x + n * 3.6, site.z + c * 3.6, site.yaw);
  const loaded = g.woodOnTrailers.debugFill(t);
  const side = { x: site.x + n * 3.4 + c * 2.2, z: site.z + c * 3.4 - n * 2.2 };
  const heading = ((Math.atan2(t.model.position.x - side.x, t.model.position.z - side.z) * 180) / Math.PI + 360) % 360;
  say(`tp me ${side.x.toFixed(1)} ${side.z.toFixed(1)} ${Math.round(heading)}`);
  return [
    `the tipping trailer is backed up to the log stack with ${loaded} logs in its tub: press [T] beside it to tip them out at the stack's foot`,
    'look at a log in the tub and press [E] to take one out by hand, or with one in your hands, [E] at the tub to put it back',
  ];
}

/** Jess forgets the wipers on every drive from now on, so the screen-is-useless line comes at once (#647). */
function forgetWipers(g: SceneGame): string[] {
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (!jess) return ['Jess is not on this farm'];
  jess.params.wipersForget = 1;
  return ['Jess now forgets the wipers every drive until you reload (Tune, Jess, wipersForget sets it back)'];
}

/** An automatic with low range at the foot of Hill Pasture's climb, running (#919): the Bruin if the farm has it, else the Ursa, else the Yak, which is always there. */
export function lowrangeauto(g: SceneGame, say: Say): string[] {
  const u = ['bruin', 'ursa', 'yak'].map((model) => g.units.find((x) => x.model === model)).find((x) => x && !x.engineOut);
  if (!u) return ['this farm has no Bruin, Ursa or Yak'];
  if (u.quad.rider || u.quad.driver) return [`the ${u.label} has someone on it already: scene end, then reset it`];
  say(`tp ${u.id} to climb`);
  say(`start ${u.id}`);
  say(`tp me ${u.id}`);
  const lever = u.model === 'yak' ? 'the shorter lever beside the F / N / R one' : 'the lever by your left knee';
  return [`you are on the ${u.label} at the foot of the climb: try the bank in high, then stop, hold the brake ([S]) and press [G] (twice on the Bruin and the Yak) for low, and ${lever} goes to L. Try it again: slower, it walks up, and coming down off the throttle it holds itself back`];
}

/**
 * Each girl says a line about a quad as if the farm had two of it, then which she means (#1342): the old one, then six seconds later the newer
 * one, Amy first and then Jess. Nothing deals a second of a model until one can be bought (#1343), so this is the way to hear the lines in play.
 * Only you are moved (to Amy): a girl can't be moved while she is busy, so go to Jess for hers if she is far off.
 */
export function whichone(g: SceneGame, say: Say): string[] {
  const u = g.girlUnits?.find((x) => !x.quad.rider) ?? g.girlUnits?.[0];
  const girls = girlsOf(g, ['amy', 'jess']);
  if (!u || !girls.length) return ['this farm needs a girl and a quad of theirs'];
  say(`tp me ${girls[0].character.id}`);
  const pair = [u.id, `${u.model}-2`];
  girls.forEach((c, i) => pair.forEach((id, j) => setTimeout(() => c.voice.sayQuad('quadProud', id, { force: true }) && c.voice.whichOf(id, pair), (i * 2 + j) * 6000)));
  return [`${girls.map((c) => c.name).join(', then ')} each talk about the ${u.label} as if there were two, saying the old one and then the newer one, six seconds apart`];
}

/**
 * The ground in her walk (#190): Jess stood across the yard from you and Amy sent walking over to her, her first step slipping
 * and taking her down. Both are stopped first, whatever they were doing, as the console's tp refuses a girl who is busy.
 */
export function walkGround(g: SceneGame): string[] {
  const amy = g.companions.find((c) => c.character.id === 'amy');
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (!amy || !jess) return ['this farm needs both girls'];
  const y = g.world.layout.yard;
  const from = { x: y.x - 8, z: y.z - 4 };
  const to = { x: y.x + 8, z: y.z + 4 };
  stand(g, jess, to.x, to.z, from);
  g.settleGirl(amy);
  amy.root.position.set(from.x, ground(g, from.x, from.z), from.z);
  amy.heading = Math.atan2(to.x - from.x, to.z - from.z);
  amy.root.rotation.y = amy.heading;
  amy.slipNext(false);
  const there = amy.root.position.clone().set(to.x - 1.2, ground(g, to.x - 1.2, to.z - 0.6), to.z - 0.6);
  amy.walkTo(there, amy.heading);
  return ['Jess stands across the yard and Amy walks over to her, slipping on her first step and going down; girl amy pair-up sends her again', 'scene end lets Jess go'];
}

/**
 * Amy behind the Dutch barn's clad back, sent to the stackyard in front of it, with you off its east end where you see both sides (#615):
 * she walks round its end to the front, where she used to pace up and down the back wall for good.
 */
export function dutchBarnWalk(g: SceneGame, say: Say): string[] {
  const amy = g.companions.find((c) => c.character.id === 'amy');
  const db = g.world.layout.dutchBarn;
  if (!amy || !db) return ['this farm needs Amy and the Dutch barn'];
  g.settleGirl(amy);
  const slow = stillDown(g);
  if (slow.length) return slow;
  const from = { x: db.x - 1, z: db.z - db.halfZ - 2.5 };
  const to = { x: db.x - 2, z: db.z + db.halfZ + 6 };
  const me = { x: db.x + db.halfX + 12, z: db.z };
  say(`tp me ${me.x.toFixed(1)} ${me.z.toFixed(1)} ${Math.round((Math.atan2(db.x - me.x, db.z - me.z) * 180) / Math.PI)}`);
  amy.root.position.set(from.x, ground(g, from.x, from.z), from.z);
  amy.heading = Math.atan2(to.x - from.x, to.z - from.z);
  amy.root.rotation.y = amy.heading;
  amy.walkTo(amy.root.position.clone().set(to.x, ground(g, to.x, to.z), to.z), amy.heading);
  return ['Amy walks from behind the Dutch barn round its end to the front', 'girl.amy.gettingThere says how her walk is going; girl amy reroute sends her round the other way'];
}

/**
 * The pit's farm gate shut, you to one side of it, and the girls on foot in front of it: Amy sent over it climbing, then Jess vaulting it (#191).
 */
export function gateClimb(g: SceneGame, say: Say): string[] {
  const amy = g.companions.find((c) => c.character.id === 'amy');
  const jess = g.companions.find((c) => c.character.id === 'jess');
  const gw = g.world.fields.gateways.find((w) => w.gap?.id === 'quarry');
  const gate = g.trafficHost?.gate('quarry');
  if (!amy || !jess || !gw || !gate) return ['this farm needs both girls and the pit\'s farm gate'];
  for (const c of [amy, jess]) g.settleGirl(c);
  const slow = stillDown(g);
  if (slow.length) return slow;
  if (gate.isOpen && !gate.set(false, []).ok) return ['the pit\'s farm gate would not shut'];
  const { pa, pb } = gw;
  const len = Math.hypot(pb.x - pa.x, pb.z - pa.z);
  const [ax, az] = [(pb.x - pa.x) / len, (pb.z - pa.z) / len]; // across the gate, the way over
  const mid = { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2 };
  const at = (back: number, side: number): { x: number, z: number } => ({ x: mid.x - ax * back - az * side, z: mid.z - az * back + ax * side });
  const me = at(-1, 7);
  say(`tp me ${me.x.toFixed(1)} ${me.z.toFixed(1)} ${Math.round((Math.atan2(mid.x - me.x, mid.z - me.z) * 180) / Math.PI)}`);
  const send = (c: SceneGirl, side: number, style: string, delay: number): void => {
    const from = at(5, side);
    c.root.position.set(from.x, ground(g, from.x, from.z), from.z);
    c.heading = Math.atan2(ax, az);
    c.root.rotation.y = c.heading;
    const over = at(-4, side);
    setTimeout(() => {
      c.forceClimbStyle = style;
      c.walkTo(c.root.position.clone().set(over.x, ground(g, over.x, over.z), over.z), c.heading);
    }, delay);
  };
  send(amy, 0.6, 'climb', 500);
  send(jess, -0.9, 'vault', 5500);
  return ['the pit\'s farm gate is shut: Amy climbs it, then Jess vaults it', 'girl amy climb-gate and girl jess vault-gate send them over again'];
}

/**
 * Amy and then Jess say a recorded line to you, first as she would close by and then shouted, every five seconds for half a minute (#178):
 * her mouth opens with her voice, wider for the shout, and shuts between words.
 */
export function talking(g: SceneGame, say: Say): string[] {
  const girls = girlsOf(g, ['amy', 'jess']);
  if (!girls.length) return ['this farm needs a girl'];
  say(`tp me ${girls[0].character.id}`);
  const lines: { amy: string, [id: string]: string | undefined } = { amy: "It's my turn after this!", jess: 'Not likely!' };
  for (let i = 0; i < 6; i++) {
    const c = girls[Math.floor(i / 2) % girls.length];
    setTimeout(() => c?.voice.speak(lines[c.character.id] ?? lines.amy, { shout: i % 2 === 1 }), 1500 + i * 5000);
  }
  return [`${girls.map((c) => c.name).join(' and then ')} say a line to you, then shout it, five seconds apart: watch her mouth`];
}

/**
 * The frosty dawn (scene frost) with Amy and Jess stood facing each other a few steps in front of you in the yard (#181): they say a
 * line each and laugh, a few seconds apart, so their breath shows at their mouths and the wind takes it.
 */
export function frostBreath(g: SceneGame, say: Say): string[] {
  const girls = girlsOf(g, ['amy', 'jess']);
  if (!girls.length) return ['this farm needs a girl'];
  const me = g.world.layout.yard;
  say(`tp me ${me.x} ${me.z} 0`); // facing south
  const spots = [{ x: me.x - 0.6, z: me.z + 2.6 }, { x: me.x + 0.6, z: me.z + 2.6 }];
  girls.forEach((c, i) => stand(g, c, spots[i].x, spots[i].z, spots[1 - i] ?? me));
  const lines: [number, Line][] = [[0, "It's freezing out here."], [1, 'You should have brought a coat, then.'], [0, { sound: 'laugh' }], [1, 'Go on, warm a quad up.'], [1, { sound: 'laugh' }], [0, 'After my tea.']];
  lines.forEach(([i, line], k) => setTimeout(() => girls[i % girls.length]?.voice.speak(line), 1200 + k * 3500)); // girls is not empty
  const first = girls[0];
  if (!first) return ['this farm needs a girl']; // as above: there is one
  // Soaked by the scene's lines, they shiver on the move too (#608): the nearest quad Amy could drive, to send her to.
  const bars = g.units
    .filter((u) => !u.quad.rider && !u.quad.driver && u.quad.hasPillion && ridesAstride(first, u.quad) && first.canDrive?.(u.quad))
    .sort((a, b) => Math.hypot(a.quad.position.x - me.x, a.quad.position.z - me.z) - Math.hypot(b.quad.position.x - me.x, b.quad.position.z - me.z))[0];
  const shiver = bars ? `scene end, then girl ${first.character.id} drive ${bars.id} to watch her shiver walking over to it and driving it, and girl ${girls[1]?.character.id ?? first.character.id} pair-up to watch the other walk after her` : 'scene end, then send one to drive a quad';
  return [...stillDown(g), `${g.weather.temperature} °C: watch their breath as they talk and laugh, and your own at the bottom of the view`, `Both soaked and cold, so they shiver (#608): ${shiver}`];
}

/**
 * Both girls stood about beside a quad, facing you a few metres off (#192): each says a line talking with her hands, then says what she
 * thinks of the quad, pointing at it, five seconds apart.
 */
export function talkHands(g: SceneGame, say: Say): string[] {
  const girls = girlsOf(g, ['amy', 'jess']);
  const u = g.girlUnits[0];
  const q = u?.quad;
  if (!girls.length || !q) return ['this farm needs a girl and a quad'];
  const late = stillDown(g);
  if (late.length) return late;
  const { x, z } = q.position;
  const you = { x: x + 1, z: z + 6 }; // so the quad is off to their front left, not behind them
  girls.forEach((c, i) => stand(g, c, x + 4 + i * 1.3, z + i * 0.9, you));
  say(`tp me ${you.x.toFixed(1)} ${you.z.toFixed(1)}`);
  const steps = [...girls.map((c) => `girl ${c.character.id} talk-hands`), ...girls.map((c) => `girl ${c.character.id} point-quad`)];
  steps.forEach((line, i) => setTimeout(() => say(line), 1500 + i * 5000));
  return [`${girls.map((c) => c.name).join(' and then ')} say a line talking with their hands, then point at the ${u.label} beside them, five seconds apart`, 'scene end lets them go'];
}

/**
 * Amy stood still in front of you, glancing at something off to her left, then to her right, then back at you, every few seconds for half a
 * minute (#179): her eyes get there first and come back to the middle as her head turns after them.
 */
export function eyes(g: SceneGame, say: Say): string[] {
  const c = g.companions.find((o) => o.character.id === 'amy') ?? g.companions[0];
  if (!c) return ['this farm needs a girl'];
  say(`reset ${c.character.id}`);
  say(`tp me ${c.character.id}`);
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      const h = c.heading + (i % 2 ? -1 : 1) * 1.2; // her left, then her right, and a little forward of square
      const at = c.root.position;
      const point = { x: at.x + Math.sin(h) * 5, y: at.y + c.params.height * 0.9, z: at.z + Math.cos(h) * 5 };
      const t0 = performance.now();
      const hold = () => performance.now() - t0 < 2000 && (c.attend(point, { weight: 4, seconds: 0.2 }), requestAnimationFrame(hold));
      hold();
    }, 1500 + i * 5000);
  }
  return [`${c.name} looks off to her left, then her right, every five seconds, and back at you between: watch her eyes go before her head`];
}

/** Takes the transporter scene's rig apart: the mover's trailer back to her, the pickup back to the traffic, the quad's copy let go. */
function dropTransporter(g: SceneGame): void {
  const held = g.sceneTransporter;
  if (!held) return;
  const { parked, rig, pickup, quad } = held;
  quad.removeFromParent();
  rig.group.removeFromParent();
  rig.group.userData.borrowed = null;
  rig.cables.visible = false;
  rig.group.position.set(0, 0, 0);
  rig.group.rotation.set(0, 0, 0);
  pickup.object.position.set(0, 0, 0);
  g.trafficHost.view.release(pickup);
  parked.removeFromParent();
  g.sceneTransporter = null;
}

/** How far the transporter's middle is ahead of its origin (the trailer's axles): from the trailer's tail at -2.3 m to the pickup's nose at 8.9 m. */
const TRANSPORTER_MIDDLE = 3.3;

/**
 * The vehicle mover's pickup and tilt-bed trailer (#1345) parked across the yard's turning circle facing east for the drive, a quad strapped on its deck, and you
 * stood south-west of it looking at it. Only a model for now: nothing drives it and you can walk through it, and `scene end` takes it away. Built of what is
 * already made (#1801): the mover's own trailer (visitors/moverRig.ts), a copy of her pickup from the traffic's and a copy of the neighbour's parked quad.
 */
export function transporter(g: SceneGame, say: Say): string[] {
  dropTransporter(g);
  const host = g.trafficHost;
  if (host.mover.visit || host.collector.visit) return ['the mover is out with her trailer: try again once she has gone'];
  const parkedQuad = g.world.props.neighbourFarm?.vehicles.find((v) => v.kind === 'quad');
  if (!parkedQuad) return ['the neighbour has no quad parked to put on it'];
  const rig = (g.moverRig ??= new MoverRig());
  const kind = VISITOR_KINDS.mover;
  const pickup = host.view.take('pickup', kind.colour, false, kind.regs[0]);
  const parked = new THREE.Group();
  parked.name = 'transporter';
  const at = pickupPlace();
  pickup.object.position.set(at.x, at.y, at.z);
  pickup.object.rotation.set(0, 0, 0);
  rig.cables.visible = true; // the breakaway cable and the lights' lead, to the pickup where it stands here
  parked.add(rig.group, pickup.object);
  const quad = new SliceClone(parkedQuad.object).finish(); // its meshes share the parked one's, so nothing is built
  if (!quad) throw new TypeError('the neighbour\'s quad would not copy'); // a finished copy always has its root
  quad.visible = true;
  const z = -0.25;
  quad.position.set(0, PLANT_TRAILER.deckY - FARM_QUAD_GROUND_OFFSET, z);
  quad.rotation.set(0, 0, 0);
  rig.deck.add(quad);
  rig.deck.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(rig.deck.matrixWorld).invert();
  const box = new THREE.Box3();
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && !o.material.transparent) box.union(new THREE.Box3().setFromObject(o, true).applyMatrix4(inv));
  });
  rig.fit(FARM_QUAD_LAYOUT.wheels.map((w) => ({ name: w.name, x: w.x, z: z + w.z, radius: w.radius })), box.max.z, Math.min(0.42, (box.max.y - PLANT_TRAILER.deckY) * 0.4));
  parked.userData = { rig, pickup, quad };
  rig.group.userData.borrowed = () => dropTransporter(g); // the mover setting off takes her trailer back
  const [cx, cz] = fromPlan(LORRY_PLAN.circle.at);
  parked.rotation.y = Math.PI / 2; // its forward (+z) to the east (+x)
  parked.position.set(cx - TRANSPORTER_MIDDLE, ground(g, cx, cz), cz);
  g.scene.add(parked);
  g.sceneTransporter = { parked, rig, pickup, quad };
  const me = { x: cx - 6, z: cz + 9 };
  say(`tp me ${me.x.toFixed(1)} ${me.z.toFixed(1)} ${Math.round((Math.atan2(cx - me.x, cz - me.z) * 180) / Math.PI)}`);
  return [`the transporter is parked on the turning circle at ${cx.toFixed(0)}, ${cz.toFixed(0)} with the neighbour's quad strapped on: walk round it (scene end takes it away)`];
}

/** The money tin with its lid up and no card over it (#1390), you at the shelf looking down into it: what is in it at the balance the scene set. */
export function tinOpen(g: SceneGame, say: Say): string[] {
  const at = g.moneyTin.lidUp();
  say(`tp me ${at.x.toFixed(2)} ${at.z.toFixed(2)} ${Math.round(at.heading)}`);
  say('player.pitch -50');
  return ['the money tin is open in front of you: farm.purse 50, 200, 600, 1200 or 3000 shows each of its five steps, and the card shuts it when it next closes'];
}

/** The notebook (the bucket list, Tab) open at its second spread, as turning a page with the right arrow leaves it: the pages, what is crossed off, the tally. */
export function notebook(g: SceneGame): string[] {
  g.showBucketList();
  g.turnBucketPage(1);
  return ['the notebook is open at its second spread: the arrows turn its pages, [Tab] closes it'];
}

/**
 * Calls off the tea, the light and the bench job a girl is at, whoever started them: stopping her alone leaves each still counted as going on, and the
 * next refused. A job Jess left half done on the bench stays, as it is yours to finish.
 */
function callOffJobs(g: SceneGame): void {
  if (g.workLight.job) g.handleWorkLight(g.workLight.finish('failed'));
  const at = g.girlBench.girl;
  if (at) {
    if (g.girlBench.session?.suited) g.handleGirlBench({ type: 'suit', girl: at, on: false }); // the job's own end has her out of it, and this isn't that
    g.girlBench.cancel();
    g.handleGirlBench({ type: 'end', girl: at, why: 'lost' });
  }
  for (const c of g.companions) {
    const id = c.character.id;
    const mug = g.tea.pending[id]?.kind === 'place' && c.carry?.kind === 'mug' ? c.carry.model : null; // called away, she may have put it down and picked up a can since
    if (mug) {
      c.endCarry();
      g.mugs.remove(mug);
    }
    g.tea.cancel(id);
  }
}

/** Stands a girl at a spot facing a point and leaves her free to get on with something; false while she is still getting down from a vehicle. */
function standFree(g: SceneGame, c: SceneGirl, x: number, z: number, facing: { x: number, z: number }): boolean {
  stand(g, c, x, z, facing);
  c.release(HOLD);
  return onFeet(c);
}

/** Tea on the rack (#2011): Jess a few steps from a parked quad, off with a mug to leave on its rear rack, and you near enough to see it. */
export function rackTea(g: SceneGame, say: Say): string[] {
  const jess = g.companions.find((c) => c.character.id === 'jess');
  if (!jess) return ['this farm has no Jess'];
  callOffJobs(g);
  if (g.tea.mugOf('jess')) return ['Jess has a mug out on a rack already: ride that quad off, or wait for her to fetch it'];
  const free = g.teaContext(g.riddenUnit).quads.filter((q) => q.hasRack && !q.tipped);
  const on = g.tea.rackFor(g.world.layout.yard, { quads: free }) ?? free.find((q) => !q.rider && !q.driver && q.speed < 0.3);
  if (!on) return ['no quad with a rack is free: get off it, or call the girls back with the bell'];
  if (!standFree(g, jess, on.x + 4, on.z, on)) return stillDown(g);
  say(`tp me ${(on.x + 4).toFixed(1)} ${(on.z + 4).toFixed(1)} 225`);
  g.handleTeaEvent(g.tea.take({ girl: 'jess', spec: on.id }));
  return ['Jess takes a mug round to the back of the quad beside you and leaves it on the rack: ride off with it there and she lets you know'];
}

/** Lights to work by (#2011): you in the yard after dark and Amy, asked, off to bring a vehicle round and light you up. */
export function lightUp(g: SceneGame, say: Say): string[] {
  const amy = g.companions.find((c) => c.character.id === 'amy');
  if (!amy) return ['this farm has no Amy'];
  callOffJobs(g);
  const you = g.world.layout.yard;
  if (!standFree(g, amy, you.x + 2, you.z + 2, you)) return stillDown(g);
  say(`tp me ${you.x} ${you.z} 0`);
  // Where you are is given, not read: the camera, which the game reads it from, follows only on the next frame.
  const ctx = g.workLightContext(amy);
  const quads = new Set(g.teaContext(g.riddenUnit).quads.filter((q) => q.hasRack).map((q) => q.id)); // left to herself she may go for the mower, if it is the nearest
  const vehicles = ctx.vehicles.filter((v) => quads.has(v.id));
  const plan = g.workLight.ask({ id: 'amy', x: amy.root.position.x, z: amy.root.position.z }, { ...ctx, vehicles, you: { x: you.x, z: you.z, onFoot: true } });
  if ('why' in plan) return [`Amy can't: ${plan.why}`];
  g.handleWorkLight(g.workLight.take({ girl: 'amy', ...plan }));
  return [`Amy goes for the ${g.units.find((u) => u.id === plan.vehicle)?.label ?? plan.vehicle} and stops it a few metres off with its lights on you; walk off and she takes it that you're done`];
}

/** A girl at the bench (#2011): a quad parked in the small bay and Amy beside it, starting to change its plug. */
export function girlAtBench(g: SceneGame, say: Say): string[] {
  const amy = g.companions.find((c) => c.character.id === 'amy');
  if (!amy) return ['this farm has no Amy'];
  callOffJobs(g);
  if (g.girlBench.pending) return [`the bench is taken: ${g.girlBench.describe()}`];
  const there = g.bench.unitInBay()?.id;
  const usable = (u: SceneUnit): boolean => !u.quad.driver && !u.quad.rider && !u.engine.isRunning;
  const u = g.girlUnits.find((x) => x.id === there) ?? g.girlUnits.find(usable); // the one parked there, rather than moving it out for another
  if (!u || !usable(u)) return ['no quad is free and switched off for the bay: get off it or switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  say('tp me to bench');
  const spot = workSpot(bay); // where she works, as beside you would be beside where you were: you move on the next frame
  if (!standFree(g, amy, spot.x, spot.z, bay)) return stillDown(g);
  g.handleGirlBench(g.girlBench.begin('amy', u.id, 'plug', 'asked', { slips: false }));
  return [`Amy changes the ${u.label}'s plug at the bench: stay close, as she may ask you for a spanner`];
}

/** The bench menu (#394): the first free quad that isn't running, parked in the small bay in front of the workbench, and the bench opened on it. */
export function benchMenu(g: SceneGame): string[] {
  const u = g.girlUnits.find((x) => !x.quad.driver && !x.quad.rider && !x.engine.isRunning);
  if (!u) return ['no quad is free and switched off to park in the bay: get off it or switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  setTimeout(() => g.bench.open(), 500); // once a frame has moved the quad's position to the bay, which the bench reads
  return [`the ${u.label} is in the bay and the bench menu opens on it: [W], [S] and the arrows move through it, [B] closes it (it needs the toolbox on the bench)`];
}

/** The Farm 300 parked in the small bay, switched off, and its plug job started by hand (#220): the guide on screen and the cap glowing. */
export function handPlug(g: SceneGame, step = ''): string[] {
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['there is no Farm 300 on this farm'];
  if (u.quad.driver || u.quad.rider || u.engine.isRunning) return ['the Farm 300 is running or ridden: get off it and switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  setTimeout(() => (g.bench.hand.debugStart('plug'), step && g.bench.hand.debugSkipTo(step)), 500); // once a frame has moved the quad to the bay, which the bench reads
  return ['the Farm 300 is in the bay with its plug job started by hand: pull the cap, then the plug spanner on the plug (ask a girl for it on her wheel)'];
}

/** A new plug fetched (#2189): the plug job by hand on the Farm 300 in the bay, moved on to its fit step, so the plugs glow on the parts rack. */
export function handPlugFetch(g: SceneGame): string[] {
  if (!handPlug(g, 'fit')[0].startsWith('the Farm 300 is in')) return handPlug(g);
  return ['the Farm 300 is in the bay with its plug job by hand at the fit step: the spark plugs glow on the parts rack; take one, carry it over and screw it in'];
}

/** The scrap bin by the bench (#2190): every old part gone, then two old plugs laid on the bench and one thrown in the bin, you facing it. */
export function scrapBin(g: SceneGame, say: Say): string[] {
  const scrap = g.bench.scrap;
  if (!scrap) return ['this farm has no scrap bin'];
  scrap.debugOld('clear');
  scrap.debugOld('bin');
  scrap.debugOld('bench');
  scrap.debugOld('bench');
  const at = g.world.layout.scrapBin;
  const stand = benchStand(g.world.layout, -g.world.layout.bench.length / 4); // where `tp me to bench` stands you, at its left half, where you work a quad in the bay
  if (!stand) return ['this farm has no workbench'];
  g.player.position.set(stand.x, g.player.position.y, stand.z);
  g.player.yaw = Math.atan2(-(at.x - g.player.position.x), -(at.z - g.player.position.z)); // facing the bin
  say('player.pitch -30'); // looking down into it
  return ['two old plugs lie on the bench and one is in the scrap bin at the bench\'s end: [E] on one on the bench picks it up, [E] on the bin throws it in with a clatter, [G] lays it back'];
}

/** A tyre by hand (#1459): the Farm 300 in the small bay with a slow puncture in its rear left tyre, and "Fix a tyre" started by hand on it. */
export function handTyre(g: SceneGame): string[] {
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['there is no Farm 300 on this farm'];
  if (u.quad.driver || u.quad.rider || u.engine.isRunning) return ['the Farm 300 is running or ridden: get off it and switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  const f = u.quad.faults;
  if (!f.started.puncture) f.leave('puncture', 0.5);
  f.tyre = f.tyreWheels.includes(2) ? 2 : f.tyre; // the rear left, beside you at the bench
  setTimeout(() => g.bench.hand.debugStart('tyre'), 500); // once a frame has moved the quad to the bay, which the bench reads
  return ['the Farm 300 is in the bay with a puncture and "Fix a tyre" started by hand: [E] on the wheel to jack it, the socket set on the wheel nuts, the tyre levers on the tyre lying on the floor, the socket set again, the foot pump on the valve'];
}

/**
 * A car's plugs by hand (#1458): the first petrol car on the farm that nobody is in (the Finch, the Griffin or the Tor) in the big bay with
 * its bonnet up and its plug change started by hand, all four plugs in turn.
 */
export function handCar(g: SceneGame, say: Say): string[] {
  const u = ['finch', 'griffin', 'tor'].map((m) => g.units.find((x) => x.model === m && !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning)).find(Boolean);
  if (!u) return ['this farm has no petrol car free here just now (the Finch, the Griffin or the Tor: away, not bought, or someone is in it)'];
  const bay = g.world.layout.bay2;
  parkClear(g, u, bay);
  say(`bonnet open ${u.id}`);
  setTimeout(() => startByHand(g, u, 'plug', jobSpec(u.model, 'plug')), 500);
  return [`the ${u.label} is in the big bay with its bonnet up and its plug change started by hand: each cap off by hand, then the plug spanner on the plug, then the next`];
}

/**
 * The carb by hand (#1460): the Farm 300 in the small bay, the parts washer stood in the barn, and "Strip and dip the gummed carb" started
 * by hand on it.
 */
export function handCarb(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['there is no Farm 300 on this farm'];
  if (u.quad.driver || u.quad.rider || u.engine.isRunning) return ['the Farm 300 is running or ridden: get off it and switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  say('farm.washer true');
  setTimeout(() => g.bench.hand.debugStart('degum'), 500); // once a frame has moved the quad to the bay, which the bench reads
  return ['the Farm 300 is in the bay with "Strip and dip the gummed carb" started by hand: the flat screwdriver on the carb takes it off, then [E] at the parts washer to soak it and blow it through, then the screwdriver on the carb again; byhand carb, byhand tap for the other two'];
}

/** A car's carb by hand (#1460): the Tor or the Finch in the big bay with its bonnet up and "Clean the carb" started by hand. */
export function handCarCarb(g: SceneGame, say: Say): string[] {
  const u = ['tor', 'finch'].map((m) => g.units.find((x) => x.model === m && !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning)).find(Boolean);
  if (!u) return ['this farm has no carb car free here just now (the Tor or the Finch: away, not bought, or someone is in it)'];
  const bay = g.world.layout.bay2;
  parkClear(g, u, bay);
  say(`bonnet open ${u.id}`);
  setTimeout(() => startByHand(g, u, 'carb', jobSpec(u.model, 'carb')), 500);
  return [`the ${u.label} is in the big bay with its bonnet up and "Clean the carb" started by hand: the air cleaner by hand, the cross-head screwdriver on the float bowl, blow the jets through, the bowl back and its screws up`];
}

/** The old bike's varnished fuel by hand (#1460): its tarp off where it stands, you beside it, and the fuel drain started. */
export function handFuel(g: SceneGame, say: Say): string[] {
  const u = g.ploverUnit;
  if (!u?.barnFind) return ['there is no old bike on this farm'];
  if (!u.barnFind.tarpOff) {
    u.barnFind.finish('tarp');
    if (u.tarp) u.tarp.visible = false;
  }
  say(`tp me ${u.id}`);
  startByHand(g, u, 'fuel', jobSpec('plover', 'fuel'));
  return ['the old bike with its tarp off and its varnished fuel drain started by hand: [E] on the fuel line for the can, the flat screwdriver on its clip takes it off, [E] at the fuel tap runs fresh fuel through (let go in time), the screwdriver puts the line back'];
}

/**
 * Topping up by hand (#1461): `model` in the bay `bay` names, its bonnet up if it has one, its engine cooled so the radiator cap will come
 * off, and job `kind` started by hand on it.
 */
const handTopUp = (model: string, bayName: keyof SceneBays, kind: string, says: string) => (g: SceneGame, say: Say): string[] => {
  if (kind === 'filter' || kind === 'chainWash') say('farm.washer true'); // the filter and the chain are washed at the parts washer (#1462, #1466), as handCarb's carb is
  const u = g.units.find((x) => x.model === model && !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning);
  if (!u) return [`there is no ${model} free on this farm just now (away, not bought, running or someone is on it)`];
  const bay = g.world.layout[bayName];
  parkClear(g, u, bay);
  u.engine.heat = 0; // cooled, so the cap comes off
  u.engine.soak = 0;
  if (kind === 'topEnd') u.engine.scuff = Math.max(u.engine.scuff ?? 0, 0.6); // scored, so there is something to see on the old piston (#1464)
  if (kind === 'swap' && !u.engineOut) g.debugEngineOut(u, true); // its own engine out on the floor, so there is one to fit back (#1465)
  const battery = kind === 'chargeOn' || kind === 'chargeOff'; // the seat or the bonnet is the battery job's own first step (#1468)
  if (u.quad.bonnet && !battery) say(`bonnet open ${u.id}`);
  if (kind === 'chargeOff' && !u.engine.batteryOut) g.power.batteryOut(u); // out and in your hands, to fit
  if (TUNE_WAYS[kind]?.key === 'tyres') say('farm.compressor true'); // the tyres are aired at the compressor's line (#1470)
  // Something for the fuel jobs to do (#1613): air in a diesel's line, the wrong fuel in the tank, water in the sediment bowl.
  if (kind === 'bleed') u.quad.fuel.airLock = 1;
  if (kind === 'pumpOut') u.quad.fuel.diesel = u.engine.params.runsOnDiesel ? 0.5 : 0.4;
  if (kind === 'water') u.quad.fuel.sediment = 0.7;
  if (kind === STOCK_KIND) {
    // Something to put back (#1470): the idle up two clicks and the throttle stop out three turns, as if by hand.
    g.workshop.entryFor(u);
    const turns: [string, number][] = [['idleUp', 2], ['stopOut', 3]];
    for (const [k, n] of turns) for (let i = 0; i < n; i++) g.workshop.turnerFor(u, k).click('turn');
  }
  // once a frame has moved it to the bay; a tuning job's spec is its vehicle's as it is now (the wheels it has, the settings off stock)
  setTimeout(() => startByHand(g, u, kind, isTuneKind(kind) ? g.bench.hand.tuneSpec(u, kind) : jobSpec(u.model, kind)), 500);
  return [`the ${u.label} is in the bay with ${says}`];
};
export const handOil = handTopUp('hornet', 'bay', 'oil', '"Top up the two-stroke oil" started by hand: the tank cap off by hand, [E] held on it pours the oil (let go at the click), [E] on the handlebars rocks it to mix, the cap back on');
export const handSump = handTopUp('farm300', 'bay', 'sump', '"Top up the engine oil" started by hand: the dipstick out on its filler cap, [E] held there pours (let go at the click), give it a few seconds to settle, dip it again, the cap back on');
// The air jobs by hand (#1462), set up as the topping up is: the vehicle in its bay, its bonnet up if it has one, and the job started.
export const handFilter = handTopUp('farm300', 'bay', 'filter', '"Clean the air filter" started by hand: lift the seat off ([E] at the back), the air box clips by hand, [E] on the filter holds it up, [E] at the parts washer puts it in, hold [E] there to wash it, then again to oil it (let go at the click), the filter back in and the lid on');
export const handBoot = handTopUp('finch', 'bay2', 'boot', 'its bonnet up and "Renew the intake boot" started by hand: the air cleaner off by hand, [E] on the boot sprays round it, the flat screwdriver held on its clips takes the old one off and does the new one up (let go at the click), the air cleaner back on');
export const handSnorkel = handTopUp('tor', 'bay2', 'snorkel', 'its bonnet up and "Fit a snorkel" started by hand: the 13 mm spanner held on the base on the left wing (the 10 mm slips), [E] on the pipe up the screen\'s side, the flat screwdriver held on the joint at its foot and on the clamp at the air cleaner (let go at the click)');
// The exhaust jobs by hand (#1463): a two-stroke quad's silencer at the bench, the Tor over the open pit, the tractor's upright exhaust.
export const handPacking = handTopUp('hornet', 'bay', 'packing', '"Repack the silencer" started by hand: the 10 mm spanner held on the silencer under the tail undoes its bolts (the 13 mm slips), [E] on it pulls the burnt packing out, [E] held stuffs the new in (let go at the click, or it is rammed), the 10 mm spanner bolts it back on');
export const handPatch = handTopUp('tor', 'bay2', 'exhaust', '"Patch the holed silencer" started by hand over the open pit: walk down the steps and look up at the silencer under the right side, [E] on it looks along it, the 13 mm spanner held on the clamp where the tailpipe goes in, [E] held on the silencer wraps the bandage (let go at the click), the 13 mm spanner does the clamp up');
export const handJoint = handTopUp('hartley', 'bay2', 'exhaustJoint', '"Seal the exhaust joint" started by hand: [E] at the foot of the upright exhaust holds the rag over the joint, the 13 mm spanner held slackens its clamp (the 10 mm slips), [E] pastes it, [E] pushes it home, the 13 mm spanner does the clamp up (let go at the click)');
// Inside the engine by hand (#1464): the Hornet's top end and its big-bore kit, the Farm 300's valves and the tractor's.
export const handTopEnd = handTopUp('hornet', 'bay', 'topEnd', '"Rebuild the top end" started by hand: the socket set held on the head nuts (a spanner slips), [E] held on the barrel eases it off and the old piston comes up to look at, [E] lays it down, [E] fits the new one, [E] held eases the barrel back over the rings (let go at the click, or a ring snaps), the socket set does the head nuts up');
export const handBore = handTopUp('hornet', 'bay', 'bore', '"Fit the big-bore kit" started by hand: the socket set held on the head nuts, [E] slides the old barrel off, [E] rings the kit\'s piston, [E] held eases the kit\'s barrel on (let go at the click, or a ring snaps), the socket set does the head nuts up');
export const handValves = handTopUp('farm300', 'bay', 'valves', '"Set the valve clearances" started by hand: the 10 mm spanner on the tappet covers, the socket set held on the crank nut on the right turns it to the top, the feeler gauge in on the adjusters, the 10 mm on the locknuts, the flat screwdriver held on the adjusters (let go at the click, or they are tight), the locknuts done up, the covers back');
// The engine out and in by hand (#1465): the mounts on the Farm 300 and the tractor, the sump gasket on the Tor over the pit, the barn
// find's engine out and the Farm 300's put back in.
export const handMounts = handTopUp('farm300', 'bay', 'mounts', '"Renew the engine mounts" started by hand: [E] on the sump puts the jack under it, the socket set held on the engine mounts undoes them (a spanner slips), [E] on them drops the new rubbers in, [E] on the sump lets the jack down, the socket set does them up (let go at the click, or a bolt strips)');
export const handTractorMounts = handTopUp('hartley', 'bay2', 'mounts', '"Renew the engine mounts" started by hand: the jack under the sump, the socket set on the mounts low on the block\'s side, the rubbers, the jack down and the mounts done up, as on a quad');
export const handGasket = handTopUp('tor', 'bay2', 'gasket', '"Renew the sump gasket" started by hand over the open pit: down the steps, [E] on the sump looks for the weep, [E] held drains it into the tray, the 10 mm spanner held undoes the sump bolts (the 13 mm slips), the flat screwdriver held scrapes the old gasket off, [E] lays the new one, the 10 mm does the bolts up in order (let go at the click), [E] pours the oil back');
export const handPull = handTopUp('rusty', 'bay', 'pull', '"Take the engine out" started by hand: [E] held on the sump drains it, the 13 mm spanner held on the exhaust joint, the socket set held on the engine mounts, [E] held on the top of the engine lifts it on the hoist (let go at the click, or it swings), [E] stands it down');
export const handSwap = handTopUp('farm300', 'bay', 'swap', '"Fit the spare engine" started by hand with its own engine out on the floor: [E] on the engine mounts wheels the hoist over, [E] held on the top of the engine lets it down (let go at the click, or it knocks the frame), the socket set held on the mounts, the 13 mm spanner held on the exhaust joint, [E] on the engine fills it with oil');
// The drive by hand (#1466): the Hornet's chain at the bench and the farm bike's at the washer, the Bruin's belt, the Farm 300's throttle
// cable and the tractor's at its hand throttle, and the T185's clutch.
export const handChain = handTopUp('hornet', 'bay', 'chain', '"Adjust and oil the chain" started by hand: the 10 mm spanner on the chainguard, [E] on the chain holds it up to see its slack, the socket set held on the rear axle nuts (a spanner slips), the 13 mm held on the chain adjuster (let go at the click, or it is bar tight), [E] held oils it, the socket set does the nuts up, the guard back on');
export const handChainWash = handTopUp('shepherd', 'bay', 'chainWash', '"Wash and oil the chain" started by hand: the 10 mm spanner on the chainguard, [E] on the chain flexes the links, [E] held at the parts washer swills it, [E] held again oils it (let go at the click), the guard back on');
export const handBelt = handTopUp('bruin', 'bay', 'newBelt', '"Change the drive belt" started by hand: the socket set held on the belt cover on the left of the engine (a spanner slips), [E] on the belt works the old one off, [E] fits a new one from the shelf, the socket set does the cover up (let go at the click, or a bolt strips)');
export const handCable = handTopUp('farm300', 'bay', 'cable', '"Free and oil the throttle cable" started by hand: the pliers on the cable at the thumb throttle, [E] held drips oil down it (let go at the click), [E] opens the throttle and lets go, the 10 mm spanner held on the adjuster sets the free play (let go at the click, or there is none)');
export const handTractorCable = handTopUp('hartley', 'bay2', 'cable', '"Free and oil the throttle cable" started by hand at the hand throttle on the right of the cowl: the pliers, the oil, the throttle opened and let go, the free play set with the 10 mm spanner, as on a quad');
export const handClutch = handTopUp('t185', 'bay', 'clutch', '"Fit a new clutch plate" started by hand: the 10 mm spanner on the big clutch cover on the right, [E] on the plates measures them, the 10 mm held undoes the springs, held again does them up on the new plates (let go at the click, or a bolt strips), the cover back on');
export const handTractorValves = handTopUp('hartley', 'bay2', 'valves', '"Set the valve clearances" started by hand: the 10 mm spanner on the rocker cover on top of the engine, the socket set held on the crank nut on the fan belt pulley, then the gauge, the locknuts, the adjusters and the cover as on a quad');
export const handCoolant = handTopUp('tor', 'bay2', 'coolant', 'its bonnet up and "Top up the coolant" started by hand: the radiator cap off, the flat screwdriver on the hose clip (let go at the click), the 10 mm spanner on the thermostat housing, pour at the cap (let go at the click), then [E] on the cap bleeds it and puts it back');

/** The old bike's points by hand (#1458): its tarp off where it stands, you beside it, and the points job started. */
export function handPoints(g: SceneGame, say: Say): string[] {
  const u = g.ploverUnit;
  if (!u?.barnFind || u.barnFind.ready) return ['the old bike is running already: its points are a barn find\'s job, so there are none to do'];
  if (!u.barnFind.tarpOff) {
    u.barnFind.finish('tarp');
    if (u.tarp) u.tarp.visible = false;
  }
  say(`tp me ${u.id}`);
  startByHand(g, u, 'points', jobSpec('plover', 'points'));
  return ['the old bike with its tarp off and its points job started by hand: the flat screwdriver on the magneto cover, the points file and the feeler gauge on the points, the cover back on'];
}

/** The old bike's seized brake by hand (#1467): its tarp off and the job started on its rear wheel, as its bench row would, beside it. */
export function handBrake(g: SceneGame, say: Say): string[] {
  const u = g.ploverUnit;
  if (!u?.barnFind || !u.barnFind.brakeSeized) return ['the old bike has no seized brake to free: it is a barn find\'s job, and this one is done or never had it'];
  if (!u.barnFind.tarpOff) {
    u.barnFind.finish('tarp');
    if (u.tarp) u.tarp.visible = false;
  }
  say(`tp me ${u.id}`);
  startByHand(g, u, 'brake', g.bench.hand.specFor(u, 'brake'));
  return ['the old bike with its tarp off and "Free the seized brake" started by hand on its rear wheel: [E] under the frame jacks it, the socket set held on the axle nut takes the wheel out, [E] on the brake drum soaks it, the hammer taps it, the 13 mm spanner held works the cam free (let go at the click, or it bends), [E] greases it, the socket set puts the wheel back, [E] on the handlebars squeezes the lever'];
}

/**
 * Brakes and bearings by hand (#1467), on the wheel each is for: the vehicle in its bay with its fault started (a dragging caliper or a
 * worn bearing on its rear left wheel; caked brakes on no wheel in particular, washed on the first), and the job started as its bench row would.
 */
const handWheel = (model: string, bayName: keyof SceneBays, kind: string, fault: string, says: string) => (g: SceneGame, say: Say): string[] => {
  if (kind === 'brakeWash') say('farm.washer true');
  const u = g.units.find((x) => x.model === model && !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning);
  if (!u) return [`there is no ${model} free on this farm just now (away, not bought, running or someone is on it)`];
  const bay = g.world.layout[bayName];
  parkClear(g, u, bay);
  const f = u.quad.faults;
  const rear = f.tyreWheels?.find((i) => !(u.quad.layout?.wheels[i]?.front ?? true)) ?? 0;
  f.started[fault] = true;
  f.levels[fault] = Math.max(f.levels[fault] ?? 0, 0.7);
  if (f.wheelOf && fault in f.wheelOf) f.wheelOf[fault] = rear;
  setTimeout(() => startByHand(g, u, kind, g.bench.hand.specFor(u, kind)), 500); // once a frame has moved it to the bay
  return [`the ${u.label} is in the bay with ${says}`];
};
export const handBrakeWash = handWheel('farm300', 'bay', 'brakeWash', 'brakeMud', '"Wash the caked brakes" started by hand: [E] under the frame jacks it, the socket set held on the wheel nuts takes the wheel off, [E] on the caliper behind it looks at the pads, [E] held at the parts washer scrubs them (let go at the click, or they soak), [E] refits them, the socket set held does the nuts up (let go at the click, or one strips)');
export const handCaliper = handWheel('tor', 'bay2', 'caliper', 'caliper', '"Free the dragging caliper" started by hand over the open pit, on its rear left wheel: down the steps, [E] on the wheel feels it hot, the 13 mm spanner held on the caliper behind it undoes its bolts (the 10 mm slips), [E] held works the piston back with the clamp (let go at the click, or its seal tears), the 13 mm spanner does it up again (let go at the click, or a bolt strips)');
export const handBearing = handWheel('hartley', 'bay2', 'bearing', 'bearing', '"Replace the worn wheel bearing" started by hand over the open pit, on its rear left wheel: [E] on the wheel listens for the grumble, the socket set held on the hub nut takes the wheel and hub off, the hammer on the bearing drifts the old one out, [E] held presses the new one in at the vice (let go at the click, or its race cracks), [E] packs it with grease, the socket set does the hub nut up (let go at the click, or it runs hot)');

/**
 * The body and kit by hand (#1469): the Farm 300 in the bay with its front right track rod bent, or its front left mudguard cracked; the
 * RB300 in the bay with its snow blade off; and the job started as its bench row would.
 */
const handBody = (model: string, kind: string, hurt: (q: SceneUnit['quad']) => unknown, says: string) => (g: SceneGame, _say: Say): string[] => {
  const u = g.units.find((x) => x.model === model && !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning);
  if (!u) return [`there is no ${model} free on this farm just now (away, not bought, running or someone is on it)`];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  hurt(u.quad);
  setTimeout(() => startByHand(g, u, kind, g.bench.hand.specFor(u, kind)), 500); // once a frame has moved it to the bay
  return [`the ${u.label} is in the bay with ${says}`];
};
export const handCrash = handBody('farm300', 'crash', (q) => q.faults.damage('rod', 0.7, q.faults.steerWheels.at(-1) ?? 1), 'its front right track rod bent and "Mend the crash damage" started by hand on that wheel: [E] under the frame jacks it, [E] on the wheel spins it and sights along the rod, the socket set held on the wheel nuts takes it off, [E] held on the track rod behind it trues it at the vice (let go at the click, or it kinks), [E] puts the wheel back, the socket set does the nuts up (let go at the click, or one strips)');
export const handPlastic = handBody('farm300', 'plasticTie', (q) => q.faults.damage('plastic', 0.5, 0), 'its front left mudguard cracked and "Cable-tie the cracked plastic" started by hand: [E] on the crack looks it over, [E] held drills the holes (let go at the click, or the crack runs on), [E] held pulls the cable ties tight (let go at the click, or one snaps), the pliers snip the tails');
export const handSnowBlade = handBody('rb300', 'snowBlade', (q) => q.snowBlade.fitted && q.snowBlade.remove(), '"Fit the snow blade" started by hand: the socket set held on the mount plate between the front wheels (a spanner slips), [E] slides the push frame on to its hinge, the 13 mm spanner held on the angle pin (let go at the click, or it strips), [E] hooks the lift strap on the winch');

/** The old bike's tarp and its seized kickstart by hand (#1469), beside it, as its bench rows would start them. */
const handFind = (kind: string, says: string) => (g: SceneGame, say: Say): string[] => {
  const u = g.ploverUnit;
  if (!u?.barnFind) return ['the old bike is not a barn find on this farm just now'];
  if (kind === 'tarp' && u.barnFind.tarpOff) return ['the old bike\'s tarp is already off on this farm'];
  if (kind === 'kick' && !u.barnFind.kickSeized) return ['the old bike has no seized kickstart to free: it is done, or this one never had it'];
  if (kind === 'kick' && !u.barnFind.tarpOff) {
    u.barnFind.finish('tarp');
    if (u.tarp) u.tarp.visible = false;
  }
  say(`tp me ${u.id}`);
  startByHand(g, u, kind, g.bench.hand.specFor(u, kind));
  return [`the old bike with ${says}`];
};
export const handTarp = handFind('tarp', '"Take the tarp off" started by hand: [E] on the tarp unties the ropes, [E] held drags it off, [E] folds it up');
export const handKick = handFind('kick', 'its tarp off and "Free the seized kickstart" started by hand: the 10 mm spanner on the clutch cover takes it off (the 13 mm slips), [E] on the kickstart soaks it, the hammer taps it, [E] held works it (let go at the click, or it bends), [E] greases it, the 10 mm held does the cover up (let go at the click, or a bolt strips), [E] kicks it through');

/** The workshop manual (#221): the Farm 300 in the small bay, Amy stood by the bench, the steps on the card off and the bench opened on it. */
export function manualAmy(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.model === 'farm300');
  if (!u) return ['there is no Farm 300 on this farm'];
  if (u.quad.driver || u.quad.rider || u.engine.isRunning) return ['the Farm 300 is running or ridden: get off it and switch it off first'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  const manual = g.bench.manual;
  if (!manual) throw new TypeError('the bench has no workshop manual'); // where the JavaScript threw turning its steps off
  manual.setGuide(false);
  manual.debugOpen('farm300', 'contents');
  let busy = false;
  try {
    say('tp amy to bench');
  } catch {
    busy = true; // refused while she is busy: then she isn't by the bench, and the book stays at the contents
  }
  setTimeout(() => g.bench.open(), 500); // once a frame has moved the quad to the bay, which the bench reads
  return [busy ? 'Amy is busy, so she is not by the bench: call her back with the bell and run the scene again' : 'the Farm 300 is in the bay, Amy by the bench and the steps on the card off: start the plug change and she has the manual open at it; turn the steps back on from the foot of the bench menu'];
}

/**
 * A car in the yard with its bonnet up on its stay, and you beside it (#921): the Finch, the Griffin or the Vauclair, whichever is named. One a
 * girl is sitting in stays where it is (moving it would take her too), with its bonnet up all the same.
 */
export function carBonnet(model: string): (g: SceneGame, say: Say) => string[] {
  return (g: SceneGame, say: Say): string[] => {
    const u = g.units.find((x) => x.model === model);
    if (!u) return [`this farm has no ${model} here just now (away, or not bought)`];
    const taken = !!(u.quad.rider || u.quad.driver || u.quad.passenger);
    if (!taken) say(`tp ${u.id} to yard`);
    say(`bonnet open ${u.id}`);
    say(`tp me ${u.id}`);
    return [`the ${u.label}'s bonnet is up${taken ? ' where it stands, as someone is sitting in it' : ''}: walk round to its nose to look in, [E] there drops it and lifts it again, then get in to see past it`];
  };
}

/**
 * The Farm 300 in the yard with its seat off on the ground beside it, and you at its back (#922). On a farm without one, the first other
 * four-wheeled quad nobody is on, and it says so.
 */
export function seatOff(g: SceneGame, say: Say): string[] {
  const free = (x: SceneUnit): boolean => !!x.quad.liftSeat && !x.quad.rider && !x.quad.driver && !x.quad.passenger;
  const u = g.units.find((x) => x.model === 'farm300' && free(x)) ?? g.units.find(free);
  if (!u) return ['this farm has no quad free to take the seat off'];
  say(`tp ${u.id} to yard`);
  say(`seat off ${u.id}`);
  say(`tp me ${u.id}`);
  return [`${u.model === 'farm300' ? '' : 'no Farm 300 here, so '}the ${u.label}'s seat is off on the ground beside it: walk round to its back to look in at the battery and the air box, [E] there puts it back and takes it off again`];
}

/** The shed catalogue open on the workbench (#1387), to see each piece's picture beside its row. */
export function shedCatalogue(g: SceneGame): string[] {
  setTimeout(() => g.shedView.open(), 500); // once the tp has landed you at the bench
  return ['the shed catalogue is open: each piece has its picture beside its row, greyed with a row you can\'t buy now; [B] closes it'];
}

/** The small ads card open in the barn (#1392), to see each ad's photo beside it and, a page on, each of yours. */
export function smallAds(g: SceneGame): string[] {
  setTimeout(() => g.classifiedsView.open(), 500); // once the tp has landed you in the barn
  return ['the small ads card is open: each ad\'s photo fills in beside it a moment after; the right arrow turns to the Wanted page, [B] closes it'];
}

// The electrics by hand (#1468): the Tor's bulbs, blades and horn, the Farm 300's battery out from under its seat, the Tor's back in under
// its bonnet, and a pair of spotlamps on the Farm 300.
export const handElectrics = handTopUp('tor', 'bay2', 'electrics', '"Fit new bulbs, blades and horn" started by hand: the cross-head screwdriver held on the left headlamp\'s rim (the flat one cams out), [E] swaps the bulbs and puts the rim back, [E] on the wipers clips new blades on, the wire brush held on the horn behind the grille, the 10 mm spanner held on its terminal (let go at the click, or it strips)');
export const handBatteryOut = handTopUp('farm300', 'bay', 'chargeOn', '"Take the battery out" started by hand: [E] on the seat takes it off, the 10 mm spanner held on the black terminal first and then the red (the red first is refused), [E] on the battery lifts it out into your hands');
export const handBatteryIn = handTopUp('tor', 'bay2', 'chargeOff', 'its battery in your hands and "Fit the battery you are carrying" started by hand: [E] on the bonnet lifts it, [E] on the tray lowers the battery in, the 10 mm spanner held on the hold-down, the red terminal and then the black, each let go at the click, and [E] on the bonnet shuts it');
export const handSpotlamps = handTopUp('farm300', 'bay', 'spotlamps', '"Fit a pair of spotlamps" started by hand: the 13 mm spanner held on the stalks by the headlamps (the 10 mm slips), [E] mounts the lamps, the seat off and the 10 mm held on the red terminal (let go at the click), [E] held on the lamps aims them (let go at the click, or they point at the ground)');
// The air filter from the toolbox in the yard (#1613): the Farm 300 outside the barn, its seat off, and the job started as its button does.
function yardFilterScene(g: SceneGame, say: Say): string[] {
  const u = g.units.find((x) => x.model === 'farm300' && !x.quad.driver && !x.engine.isRunning);
  if (!u) return ['there is no Farm 300 free on this farm just now'];
  u.quad.filter.clog = 0.7;
  say(`seat off ${u.id}`);
  setTimeout(() => say(`byhand yard ${u.id} filter`), 500);
  return [`the ${u.label} has a clogged air filter and its seat off, and the toolbox's "Clean the air filter" is started by hand where it stands: the clips by hand, the filter held up, knocked out against the air box (no washer out here), back in and the lid on`];
}

// The toolbox's engine jobs by hand in the yard (#1614): the vehicle out where it stands, something for the job to do, and the job started
// as its button does.
const yardEngine = (model: string, kind: string, prep: (u: SceneUnit) => unknown, words: string) => (g: SceneGame, say: Say): string[] => {
  const u = g.units.find((x) => x.model === model && !x.quad.driver && !x.engine.isRunning);
  if (!u) return [`there is no ${model} free on this farm just now`];
  prep(u);
  setTimeout(() => say(`byhand yard ${u.id} ${kind}`), 300);
  return [`the ${u.label}, ${words}`];
};
const worn = (u: SceneUnit): number => (u.engine.wear = 0.5);
const fault = (kind: string) => (u: SceneUnit): void => {
  u.quad.faults.begin(kind);
  u.quad.faults.levels[kind] = 0.7;
};
export const yardService = yardEngine('farm300', 'yardService', worn, 'due a service, with the toolbox\'s "Service it" started by hand: the plug cap off, the plug spanner on the plug, the old plug held up, the feeler gauge on the new one, in and nipped up, then the dipstick');
export const yardTractorService = yardEngine('hartley', 'yardService', worn, 'due a service, with the toolbox\'s "Service it" started by hand: the 13 mm on the drain plug under the sump, back in, the oil poured in at the filler and the dipstick');
export const yardMounts = yardEngine('tor', 'nipMounts', fault('mounts'), 'its engine mounts going, with the toolbox\'s "Nip up the engine mounts" started by hand: the socket set on the mount bolts, a washer packed under the worst, the bolts nipped up');
export const yardTerminals = yardEngine('farm300', 'cleanTerminals', fault('terminals'), 'its battery terminals furred up, with the toolbox\'s "Clean the battery terminals" started by hand: the seat off, the 10 mm on the black then the red, the wire brush on the battery, grease, the red then the black back on');
export const yardTap = yardEngine('tor', 'tapStarter', (u) => {
  if (!u.quad.sticky) u.quad.giveSticky(true); // only one vehicle a game is dealt worn brushes: give the Tor them for the scene
  const sticky = u.quad.sticky;
  if (!sticky) throw new TypeError(`the ${u.model} would not take worn starter brushes`); // where the JavaScript threw
  sticky.stuck = true;
}, 'with the toolbox\'s "Tap the starter with the spanner" started by hand: the 13 mm held on the starter motor low on the block, let go at a tap');
export const yardStrip = yardEngine('adder', 'stripDown', (u) => (u.engine.scuff = 0.4), 'nipped up, with the toolbox\'s "Strip it down" started by hand: the socket set on the head nuts, the barrel eased up, the piston rubbed clean, the barrel down and the head nuts done up');

// The toolbox down open by the Farm 300 with no job started (#1616): every job it has is on the quad's own parts.
export const yardToolbox = (g: SceneGame): string[] => {
  const u = g.units.find((x) => x.model === 'farm300' && !x.quad.driver && !x.engine.isRunning);
  if (!u) return ['there is no farm300 free on this farm just now'];
  if (g.rackLoads.onRack(g.toolbox)) return ['the toolbox is on a rack: take it off first'];
  const q = u.quad.position;
  g.toolbox.putDown({ x: q.x + 1.3, z: q.z + 0.4 }, 0); // by its side, clear of the wheels
  g.toolBoard.standingOpen = true;
  return [`the ${u.label} with the toolbox down open beside it: look at a part for its jobs`];
};

/**
 * A slow puncture in the field (#1862): the Farm 300 with its rear left tyre punctured and the toolbox open by it, the foot pump on its
 * outline on the tool board, so the way from the tyre to the pump and back to a tyre that holds is walked as a player finds it.
 */
export const yardPuncture = (g: SceneGame): string[] => {
  const said = yardToolbox(g);
  const u = g.units.find((x) => x.model === 'farm300' && !x.quad.driver && !x.engine.isRunning);
  if (!u) return said;
  const f = u.quad.faults;
  if (!f.started.puncture) f.leave('puncture', 0.5);
  f.tyre = f.tyreWheels.includes(2) ? 2 : f.tyre; // the rear left
  return [`the ${u.label} with a slow puncture in its rear left tyre and the toolbox down open beside it, the foot pump on the tool board: look at the soft tyre, then its valve with the pump in your hands`];
};

// The toolbox's kit jobs by hand in the yard (#1615): the silencer off on a quad and a car, and a pod fitted or taken off. A pod wanted in the
// toolbox is taken off whatever it was dealt to first.
const podFree = (g: SceneGame, kind: string): void => {
  const from = g.units.find((x) => x.id === g.podRack.at[kind]);
  if (from && g.podRack.takeOff(from.id)) from.quad.removePod();
};
const podBare = (g: SceneGame) => (u: SceneUnit): void => {
  const on = g.podRack.podOn(u.id);
  if (on && g.podRack.takeOff(u.id)) u.quad.removePod();
};
const silencerOn = (u: SceneUnit): void => {
  u.engine.silencerOff = false;
  showSilencer(u.quad.model, true, u.quad.world?.farDetail);
};
export const yardSilencer = yardEngine('farm300', 'silencerOff', silencerOn, 'with the toolbox\'s "Take the silencer off" started by hand: the 10 mm on its bolts at the back on the right, and the silencer lifted off');
export const yardCarSilencer = yardEngine('tor', 'silencerOff', silencerOn, 'with the toolbox\'s "Take the silencer off" started by hand: the 10 mm on its bolts under the right side, and the silencer lifted off');
export const yardPod = (g: SceneGame, say: Say): string[] => {
  podFree(g, 'analogue');
  return yardEngine('farm300', 'podAnalogue', podBare(g), 'with the analogue pod fitted by hand from the toolbox: sat on its mount above the dash, and its clamp done up with the flat screwdriver')(g, say);
};
export const yardTractorPod = (g: SceneGame, say: Say): string[] => {
  podFree(g, 'digital');
  return yardEngine('hartley', 'podDigital', podBare(g), 'with the digital pod fitted by hand from the toolbox: sat on its post on the cowl, and its clamp done up with the flat screwdriver')(g, say);
};
export const yardPodOff = (g: SceneGame, say: Say): string[] => {
  const u = g.units.find((x) => x.model === 'farm300' && !x.quad.driver && !x.engine.isRunning);
  if (u && !g.podRack.podOn(u.id)) {
    podFree(g, 'analogue');
    if (g.podRack.fit('analogue', u.id)) u.quad.fitPod(g.pods.analogue);
  }
  return yardEngine('farm300', 'podOff', () => {}, 'an analogue pod over its dash, with the toolbox\'s "Take the pod off" started by hand: the flat screwdriver on its clamp, and the pod lifted off into the toolbox')(g, say);
};

// The toolbox's fuel jobs by hand (#1613), set up as the topping up is, with air, the wrong fuel or water in it to see go.
export const handBleed = handTopUp('crag', 'bay2', 'bleed', '"Bleed the fuel at the lift pump" started by hand, its line full of air: the 10 mm spanner held on the bleed screw on the fuel filter (the 13 mm slips), hold [E] on the lift pump to work its lever a stroke at a time with the line read out, let go once it runs clear, the bleed screw done up (let go at the click)');
export const handPumpOut = handTopUp('farm300', 'bay', 'pumpOut', '"Pump out the tank and carb" started by hand, red diesel in its petrol: the tank cap off by hand, hold [E] there to pump it out into a can, the cross-head held on the float bowl\'s drain screw, then held again to do it up (let go at the click), the cap back on');
export const handWater = handTopUp('farm300', 'bay', 'water', '"Drain the water at the tap" started by hand, water in its sediment bowl: [E] puts a tray under the bowl, the flat screwdriver held on its drain screw until it runs clean, then held to do it up (let go at the click)');
// The toolbox's adjustments by hand (#1470), set up as the topping up is.
export const tuneIdle = handTopUp('farm300', 'bay', 'idleUp', '"Set the idle" started by hand: the flat screwdriver on the idle screw on the carb, hold [E] and it winds in a click at a time, the tickover read out under the crosshair; let go and listen (the job stays on), hold [E] with Shift to back it out, tap [E] when it is right, or hold on at the end and the thread strips');
export const tuneTractorIdle = handTopUp('hartley', 'bay2', 'idleUp', '"Set the idle" started by hand on the injection pump\'s idle screw by the hand throttle: hold [E] with the flat screwdriver');
export const tuneJet = handTopUp('hornet', 'bay', 'jetBigger', '"Change the main jet" started by hand: the cross-head on the float bowl, the flat screwdriver on the jet, hold [E] to go up a size at a time from the jet kit, screw it in (let go at the click), the bowl back');
export const tuneStop = handTopUp('farm300', 'bay', 'stopOut', '"Set the throttle stop" started by hand: the 10 mm on its locknut at the thumb throttle, the flat screwdriver held on the stop screw a turn at a time, the locknut back up (let go at the click)');
export const tuneStopBruin = handTopUp('bruin', 'bay', 'stopOut', '"Set the throttle stop" started by hand on the Bruin: the locknut against its thumb throttle\'s housing, the stop screw out past it, each picked out at the first look; the 10 mm on the locknut, the flat screwdriver on the screw a turn at a time, the locknut back up');
export const tuneRevs = handTopUp('farm300', 'bay', 'revsUp', '"Set the rev limiter" started by hand: its plug pulled apart by the plug lead, the flat screwdriver held on the dial a click at a time, the plug pushed back');
export const tuneClutch = handTopUp('farm300', 'bay', 'clutchStiffer', '"Change the clutch springs" started by hand: the clutch cover and the spring bolts off with the 10 mm, hold [E] to swap to stiffer springs a step at a time, the bolts back up (let go at the click) and the cover on');
export const tuneTyresCompressor = handTopUp('tor', 'bay2', 'tyresUp', '"Set the tyre pressures" started by hand: the compressor\'s line on each tyre valve in turn, front left first, hold [E] and read the gauge, let go at the pressure you want (a tap leaves it)');

/**
 * A soft tyre and the foot pump in your hands, on a farm with no compressor (#2121): the Farm 300 in the small bay, its front left let
 * down to 2 psi, and no job on. Its valve offers pumping it up, a stroke a click; with empty hands, letting it down.
 */
export const tuneTyres = (g: SceneGame, say: Say): string[] => {
  say('farm.compressor false');
  const u = g.units.find((x) => x.model === 'farm300' && !x.quad.driver && !x.quad.rider && !x.quad.passenger);
  if (!u) return ['there is no Farm 300 free on this farm just now (away, not bought or someone is on it)'];
  const bay = g.world.layout.bay;
  parkClear(g, u, bay);
  u.quad.tyres.psi[0] = 2;
  u.quad.physics.applyParams();
  return [`the ${u.label} is in the small bay with its front left tyre soft (2 psi) and the foot pump in your hands: look at its tyre valve and hold [E] to pump it up, a stroke at a time, letting go at the pressure you want; put the pump down ([G]) and hold [E] there to let it down`];
};
/**
 * A car with its tyres let half down (#2183): the first car free on the farm, in the yard with you beside it, every tyre at half its own
 * stock (a Finch's 14 front and 15 rear against its 28 and 30), to drive and feel it sit and steer softer, as a quad does let half down.
 */
export const softCarTyres = (g: SceneGame, say: Say): string[] => {
  const u = g.units.find((x) => ['finch', 'griffin', 'vauclair', 'tor', 'crag'].includes(String(x.model)) && !x.quad.driver && !x.quad.rider && !x.quad.passenger);
  if (!u) return ['there is no car free on this farm just now (away, not bought or someone is in it)'];
  say(`tp ${u.model} to yard`);
  say(`tp me ${u.model}`);
  u.quad.tyres.level(u.quad.tyres.tune.stockPsi / 2); // on the quads' scale: half of each wheel's own
  u.quad.physics.applyParams();
  return [`the ${u.label} is in the yard with its tyres let half down (${u.quad.tyres.gauge()}, against ${u.quad.tyres.stockText()}): drive it and feel it sit and steer softer than at stock, as a quad does with its tyres let half down`];
};
export const tuneStock = handTopUp('farm300', 'bay', STOCK_KIND, '"Put it back to stock" started by hand, its idle two clicks up and its throttle stop out: the flat screwdriver on the idle screw, then on the throttle stop, each held until it is back');

/**
 * Her hands and feet on the controls (#193): the Farm 300 switched off and cold for Amy to start from its seat and ride off (the key, the
 * choke, her toe on the gear lever, a glance at the dash), and a pull-start quad with its battery flat for Jess to start by its cord or its kickstart.
 */
export function controlsHands(g: SceneGame, say: Say): string[] {
  const lines = [];
  const free = (x: SceneUnit | undefined): boolean => !!x && !x.engineOut && !x.quad.rider && !x.quad.driver;
  const red = g.units.find((x) => x.model === 'farm300' && free(x));
  if (red) {
    red.engine.setIgnition(false);
    red.engine.setTemperature(0);
    // The quads to the yard, where the girls are about, rather than the girls to the quads: a girl busy elsewhere can't be moved.
    say(`tp ${red.id} to yard`);
    say(`tp me to ${red.id}`);
    say(`girl amy drive ${red.id}`);
    lines.push(`Amy is starting the ${red.label} cold from its seat: her right hand to the key, her left to the choke, then her left toe on the gear lever as she pulls away and up the gears, and now and then a look down at the dash`);
  } else lines.push('this farm has no free Farm 300');
  const cord = ['hornet', 't185', 'tz65', 'adder', 'asp', 'shepherd', 'clipper'].map((m) => g.units.find((x) => x.model === m && free(x))).find(Boolean);
  if (cord) {
    cord.engine.setIgnition(false);
    cord.engine.battery = 0;
    say(`tp ${cord.id} to barndoor`);
    say(`girl jess start ${cord.id}`);
    lines.push(`Jess is off to the ${cord.label}, its battery flat: ${cord.engine.params.kickStart ? 'she stands by its kickstart and kicks it with her right foot' : "she holds the cord's handle and yanks it, out and up"} (8 m out of the barn's doors: tp me to ${cord.id} to watch)`);
  } else lines.push('this farm has no free quad with a pull-start or a kickstart for Jess');
  return lines;
}

/**
 * Getting down to look (#197): one of the girls' quads parked in the yard at midday, Amy stood beside its left front wheel and Jess its
 * right, and you a few steps off to the side. Amy kneels by the wheel; `girl amy duck-under` and `girl amy crouch-low` show the others, and
 * `girl jess ...` the same for Jess.
 */
export function lookingLow(g: SceneGame, say: Say): string[] {
  const missing = stillDown(g);
  if (missing.length) return missing;
  const unit = g.girlUnits.find((u) => !u.quad.rider && !u.quad.driver);
  if (!unit) return ['every one of the girls\' quads has someone on it: get them off, then run the scene again'];
  const y = g.world.layout.yard;
  const q = unit.quad;
  parkClear(g, unit, { x: y.x, z: y.z, yaw: 0 }); // whatever a scene before left on the yard's spot goes home first (#1611)
  q.model.position.copy(q.currPos);
  q.model.quaternion.copy(q.currQuat);
  q.model.updateMatrixWorld(true);
  const at = (x: number, z: number): THREE.Vector3 => q.model.localToWorld(q.model.position.clone().set(x, 0, z));
  const [amy, jess] = ['amy', 'jess'].map((id) => g.companions.find((c) => c.character.id === id));
  const front = at(0, 0.55);
  const sides: [SceneGirl | undefined, number][] = [[amy, 1], [jess, -1]];
  for (const [c, side] of sides) {
    const p = at(side * 1.05, 0.2);
    stand(g, c, p.x, p.z, front);
  }
  const me = at(3.2, -1.2);
  say(`tp me ${me.x.toFixed(1)} ${me.z.toFixed(1)} ${Math.round((Math.atan2(front.x - me.x, front.z - me.z) * 180) / Math.PI)}`);
  runAction(g, 'amy', 'kneel-wheel');
  return [`Amy kneels by the ${unit.id}'s left front wheel; girl amy duck-under and girl amy crouch-low show the other two, girl jess the same for Jess`, 'scene end lets them go'];
}

/**
 * Amy and Jess stood in the yard in front of you at midday (#198): Amy picks up the red jerry can beside her by its handle and carries it a
 * few steps; Jess holds a mug of tea by its handle, then has a sip and puts it down after a quarter of a minute.
 */
export function grips(g: SceneGame, say: Say): string[] {
  const missing = stillDown(g);
  if (missing.length) return missing;
  const [amy, jess] = ['amy', 'jess'].map((id) => g.companions.find((c) => c.character.id === id));
  if (!amy || !jess) return ['this farm needs both girls'];
  const y = g.world.layout.yard;
  const you = { x: y.x, z: y.z + 3.5 };
  stand(g, amy, y.x - 0.8, y.z, you);
  stand(g, jess, y.x + 0.8, y.z, you);
  say(`tp me ${you.x.toFixed(1)} ${you.z.toFixed(1)} 180`);
  const can = g.petrolCan;
  if (can && !can.held && !can.carried) {
    can.putDown({ x: y.x - 1.25, z: y.z + 0.25 }, Math.PI / 2);
    g.carryThing(amy, can, 'can', { x: y.x - 3.5, z: y.z + 0.5, yaw: Math.PI / 2 });
  }
  const mug = g.mugs.make(0xb8322a);
  mug.position.copy(jess.root.position);
  const side = { x: y.x + 1.3, z: y.z + 0.3 };
  if (jess.startCarry('mug', mug, carryWeight('mug'), { inHand: true })) setTimeout(() => jess.carry?.model === mug && jess.putDownCarry(side, 0, () => g.mugs.remove(mug)), 15000);
  else g.mugs.remove(mug);
  return [
    'Amy carries the red jerry can by its handle; Jess holds a mug of tea by its handle',
    'girl amy wait-phone and girl amy wait-phone-call show her phone in her hand; scene flask the mug and the flask in both hands; scene end lets them go',
  ];
}

export const SETUPS = { friendBack, friendBackBike, shepherdBeside, clipperBeside, hartleyBeside, yakBeside, torBeside, yardToolbox, yardPuncture, yardSilencer, yardCarSilencer, yardPod, yardTractorPod, yardPodOff, yardService, yardTractorService, yardMounts, yardTerminals, yardTap, yardStrip, handBleed, handPumpOut, handWater, yardFilter: yardFilterScene, tuneIdle, tuneTractorIdle, tuneJet, tuneStop, tuneStopBruin, tuneRevs, tuneClutch, tuneTyres, tuneTyresCompressor, tuneStock, softCarTyres, seatOff, shedCatalogue, smallAds, bonnet, yakBay, finchBonnet: carBonnet('finch'), griffinBonnet: carBonnet('griffin'), vauclairBonnet: carBonnet('vauclair'), benchMenu, handPlug, handPlugFetch, scrapBin, handTyre, handCar, handPoints, handCarb, handCarCarb, handFuel, handOil, handSump, handCoolant, handFilter, handBoot, handSnorkel, handPacking, handPatch, handJoint, handTopEnd, handBore, handValves, handTractorValves, handMounts, handTractorMounts, handGasket, handPull, handSwap, handChain, handChainWash, handBelt, handCable, handTractorCable, handClutch, handElectrics, handBatteryOut, handBatteryIn, handSpotlamps, handBrake, handBrakeWash, handCaliper, handBearing, handCrash, handPlastic, handTarp, handSnowBlade, handKick, manualAmy, transporter, whichone, talking, talkHands, eyes, lowrangeauto, seatMove, beltsWorn, carFeet, forgetWipers, farHedges, dusk, foxNight, prepare: getOff, wardrobe, kitLineup, cardigans, rugbyShirts, dungareesOn, benchClothes, greaseHands, faces, moto, flock, flask, earlier, splitter, woodTrailer, hotrev, zoomBack, hotpink, carboil, bodyWear, brandNewBeside, aspBeside, tz65Beside, ploverBeside, t185Beside, bulbcheck, hotdash, bodges, walkGround, dutchBarnWalk, gateClimb, controlsHands, lookingLow, frostBreath, grips, sitBales, sitQuads, poloShake, poloLookDown, riverWarn, notebook, tinOpen, rackTea, lightUp, girlAtBench, end: endScene };
