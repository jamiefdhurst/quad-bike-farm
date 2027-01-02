// The farm's animals made in Game.load (#1890, from game.ts): the flocks, the rabbits and pheasants, the barn cat, the dog and the electric fence,
// their looks and sounds, and shooing the cat; and the panel's and console's buttons for them. What each does every frame is its feature beside
// this (flockFeature.ts and the rest), which reads what is made here off the game. Each deals from its own stream of the seed, so where it is
// called in the load decides nothing about where an animal starts. Tested on a stand-in game in tests/animalsLoadParts.test.js.

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { Flock, findFlockSpot, hillHalfFor, hillFlockAllowed, DEFAULT_FLOCK_PARAMS, type FlockHill } from './flock.ts';
import { FlockView, setUpMoorFlock, type MoorFlockGame } from './flockView.ts';
import { Rabbits, Pheasants, hedgeSpots, DEFAULT_WILDLIFE_PARAMS, type HedgeLine } from './wildlife.ts';
import { WildlifeView } from './wildlifeView.ts';
import { Cat, DEFAULT_CAT_PARAMS } from './cat.ts';
import { CatView } from './catView.ts';
import { Dog, DEFAULT_DOG_PARAMS } from './dog.ts';
import { DogView } from './dogView.ts';
import { ElectricFence, createElectricFence, DEFAULT_FENCE_PARAMS, type FencePlan } from './electricFence.ts';
import { barnFrame, inBarnWalls, inDoorway, outsideDoor, type BarnData } from './barn.ts';
import { SheepAudio } from '../audio/sheepAudio.ts';
import { WildlifeAudio } from '../audio/wildlifeAudio.ts';
import { CatAudio } from '../audio/catAudio.ts';
import { DogAudio } from '../audio/dogAudio.ts';
import { SnoreAudio } from '../audio/snoreAudio.ts';
import { FenceAudio } from '../audio/fenceAudio.ts';
import { ThunderAudio } from '../audio/thunderAudio.ts';
import { PhoneAudio } from '../audio/phoneAudio.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import { animalSay, type AnimalGirl, type AnimalPlayer, type Point } from './animalGame.ts';
import type { DogContext, DogEvent } from './dogFeature.ts';
import type { FenceEvent, FenceUnit } from './fenceFeature.ts';
import type { CatUnit } from './catFeature.ts';

type Allowed = (x: number, z: number) => boolean;
interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
interface Hill extends FlockHill { pasture: Rect; east?: Rect | null; sheepFieldOk: Allowed }

/** The world, as the animals are put down in it. */
interface AnimalWorld {
  roads: MoorFlockGame['world']['roads'];
  layout: {
    yard: { x: number, z: number, radius: number };
    barn: BarnData;
    hill: { foot: number, paddocks: { east: { wall?: { z: number } } }, fence?: FencePlan | null };
  } & MoorFlockGame['world']['layout'];
  heights: MoorFlockGame['world']['heights'];
  fields: {
    hill?: Hill | null;
    hedges: readonly (HedgeLine & { gaps: { at: number, half: number }[] })[];
    inGap(h: HedgeLine & { gaps: { at: number, half: number }[] }, s: number): boolean;
    tarmacAt(x: number, z: number): number;
    hedgeDistance(x: number, z: number): number;
    hedgedAt(x: number, z: number, margin: number): boolean;
    areaOf(x: number, z: number): string;
  };
  outbuildings: { builtAt(x: number, z: number, margin: number): boolean };
  inBarn(x: number, z: number, margin: number): boolean;
  groundHeightAt(x: number, z: number): number;
}

/** Something the player can look at and use (interaction/interaction.js). */
interface Interactable {
  target: THREE.Object3D;
  isAvailable?: () => boolean;
  range?: () => number;
  prompt: () => string | { text: string };
  feedback: string;
  interact: () => unknown;
}

/** The game as the animals are made on it: what they read, and the fields they are kept in for their features, the panel and the console. */
export interface AnimalsSetUpGame {
  world: AnimalWorld;
  scene: THREE.Scene;
  audioHub: SoundHub;
  seed: number;
  farmSeed: number;
  date: MoorFlockGame['date'];
  farm?: { day: number };
  interaction: { add(o: Interactable): void };
  player: AnimalPlayer;
  companions: AnimalGirl[];
  riddenUnit: unknown;
  flock?: Flock | null;
  flocks?: { flock: Flock, view: FlockView, moor?: boolean }[];
  flockParams?: typeof DEFAULT_FLOCK_PARAMS;
  hillFlockAllowed?: Allowed;
  flockView?: FlockView;
  sheepAudio?: SheepAudio;
  wildlifeParams?: typeof DEFAULT_WILDLIFE_PARAMS;
  rabbits?: Rabbits;
  pheasants?: Pheasants;
  wildlifeView?: WildlifeView;
  wildlifeAudio?: WildlifeAudio;
  catParams?: typeof DEFAULT_CAT_PARAMS;
  cat?: Cat;
  catView?: CatView;
  catAudio?: CatAudio;
  catForceShelter?: boolean;
  dogParams?: typeof DEFAULT_DOG_PARAMS;
  dog?: Dog;
  dogView?: DogView;
  dogAudio?: DogAudio;
  snoreAudio?: SnoreAudio;
  fenceParams?: typeof DEFAULT_FENCE_PARAMS;
  fence?: ElectricFence;
  fenceAudio?: FenceAudio;
  thunderAudio?: ThunderAudio;
  phoneAudio?: PhoneAudio;
}

/** The flocks, the rabbits and pheasants, the cat and the dog, in the order the load always made them. */
export function setUpAnimals(game: AnimalsSetUpGame): void {
  setUpFlock(game);
  setUpWildlife(game);
  setUpCat(game);
  setUpDog(game);
}

/** The flocks (world/flock.js): the hill pasture's, grazing on the gentler ground past the stream, out of the gorse, the wood and the water. */
export function setUpFlock(game: AnimalsSetUpGame): void {
  const hill = game.world.fields.hill;
  game.flock = null;
  const flocks: { flock: Flock, view: FlockView }[] = [];
  game.flocks = flocks;
  if (!hill) return;
  const params = { ...DEFAULT_FLOCK_PARAMS }; // tuned and moved by its feature (world/flockFeature.ts)
  game.flockParams = params;
  // The electric fence splits the pasture: the flock grazes one half (`hillHalf`) and never steps across the wire.
  const fence = createElectricFence(game.world.layout);
  const half = hillHalfFor(params.hillHalf, game.farm?.day ?? 1);
  const allowed = hillFlockAllowed(hill, game.world.layout.hill.foot, fence, half);
  game.hillFlockAllowed = allowed; // the flock scene looks for ground by the same rule
  const p = hill.pasture;
  const random = stream(game.seed, 'wildlife');
  const spot = findFlockSpot(allowed, { minX: p.minX + 8, maxX: p.maxX - 8, minZ: p.minZ + 20, maxZ: p.maxZ - 8 }, random);
  if (!spot) return;
  const flock = new Flock({ allowed, random, params });
  game.flock = flock;
  flock.place(spot);
  const view = new FlockView(game.scene, flock, (x: number, z: number) => game.world.groundHeightAt(x, z));
  game.flockView = view;
  flocks.push({ flock, view });
  game.sheepAudio = new SheepAudio(game.audioHub, stream(game.seed, 'sheepSound'));
  setUpFieldFlock(game, hill, params, flocks, random);
  setUpMoorFlock(game, random, params, flocks); // and the Moor's summer flock (#821): `params` and `flocks` are the game's `flockParams` and `flocks`
}

/** A smaller flock in the sheep field beside the lane, south of its drystone wall (hill.sheepFieldOk). */
function setUpFieldFlock(game: AnimalsSetUpGame, hill: Hill, params: typeof DEFAULT_FLOCK_PARAMS, flocks: { flock: Flock, view: FlockView }[], random: () => number): void {
  const e = hill.east;
  if (!e || !params.fieldCount) return;
  const wallZ = game.world.layout.hill.paddocks.east.wall?.z ?? e.minZ;
  const spot = findFlockSpot(hill.sheepFieldOk, { minX: e.minX + 8, maxX: e.maxX - 6, minZ: wallZ + 6, maxZ: e.maxZ - 6 }, random);
  if (!spot) return;
  const flock = new Flock({ allowed: hill.sheepFieldOk, random, params, count: params.fieldCount });
  flock.place(spot);
  flocks.push({ flock, view: new FlockView(game.scene, flock, (x: number, z: number) => game.world.groundHeightAt(x, z)) });
}

/**
 * Rabbits on Home Ground and pheasants lying in the hedge feet (world/wildlife.ts). Both go from what comes near: the rabbits
 * bolt for the hedge and freeze in a headlight after dark, the pheasants burst out and the girls hear it (the 'pheasant' notice).
 */
export function setUpWildlife(game: AnimalsSetUpGame): void {
  const world = game.world;
  const f = world.fields;
  const L = world.layout;
  const random = stream(game.seed, 'birds');
  const params = { ...DEFAULT_WILDLIFE_PARAMS }; // tuned and moved by its feature (world/wildlifeFeature.ts)
  game.wildlifeParams = params;
  const clear = (x: number, z: number): boolean =>
    f.tarmacAt(x, z) < 0.05 && f.hedgeDistance(x, z) > 1.2 && !world.outbuildings.builtAt(x, z, 2) && !world.inBarn(x, z, 3) &&
    Math.hypot(x - L.yard.x, z - L.yard.z) > L.yard.radius;
  const spots = hedgeSpots(f.hedges, f.inGap, (x: number, z: number) => ['grass', 'north', 'south'].includes(f.areaOf(x, z)) && clear(x, z));
  const burrows = spots.filter((s: { x: number, z: number }) => f.areaOf(s.x, s.z) === 'grass');
  const rabbits = new Rabbits({ allowed: (x: number, z: number) => f.areaOf(x, z) === 'grass' && clear(x, z), burrows, random, params });
  rabbits.place();
  const pheasants = new Pheasants({ spots, random, params });
  pheasants.place();
  game.rabbits = rabbits;
  game.pheasants = pheasants;
  game.wildlifeView = new WildlifeView(game.scene, rabbits, pheasants, (x: number, z: number) => world.groundHeightAt(x, z));
  game.wildlifeAudio = new WildlifeAudio(game.audioHub, stream(game.seed, 'wildlifeSound'));
}

/**
 * The barn cat (world/cat.js): one cat that prowls the yard, sleeps on a warm engine or in the sun on a seat until you shoo it off, rubs
 * round a girl stood about, goes into the barn when it is wet, frosty or dark, and runs from a revving or fast vehicle.
 */
export function setUpCat(game: AnimalsSetUpGame): void {
  const world = game.world;
  const L = world.layout;
  const b = L.barn;
  const params = { ...DEFAULT_CAT_PARAMS }; // tuned and moved by its feature (world/catFeature.ts)
  game.catParams = params;
  const f = world.fields;
  const inside = (x: number, z: number, m = 0.5): boolean => inBarnWalls(L, x, z, m);
  // The barn's wall is shut except at its door; the cat comes and goes by the door.
  const inDoor = (x: number, z: number): boolean => inDoorway(L, x, z);
  const allowed = (x: number, z: number): boolean => {
    if (inside(x, z) || inDoor(x, z)) return true;
    if (world.inBarn(x, z, 0.4) || world.outbuildings.builtAt(x, z, 0.5)) return false;
    return Math.hypot(x - L.yard.x, z - L.yard.z) < L.yard.radius + 12 && f.hedgeDistance(x, z) > 0.8;
  };
  const frame = barnFrame(L);
  const home = { ...frame.toWorld(b.x - 1.5, b.z + 2.2), via: outsideDoor(L, 1.2) };
  const random = stream(game.farmSeed, 'cat');
  const cat = new Cat({ allowed, home, inHome: (x: number, z: number) => inside(x, z, 0.1), groundAt: (x: number, z: number) => world.groundHeightAt(x, z), random, params });
  game.cat = cat;
  // Starts somewhere in the yard, off the barn's wall, as the farm's seed has it.
  for (let i = 0; i < 30; i++) {
    const a = random() * Math.PI * 2;
    const r = 3 + random() * (L.yard.radius - 3);
    const x = L.yard.x + Math.cos(a) * r;
    const z = L.yard.z + Math.sin(a) * r;
    if (allowed(x, z)) {
      cat.place(x, z);
      break;
    }
  }
  const view = new CatView(game.scene, cat, (x: number, z: number) => world.groundHeightAt(x, z));
  game.catView = view;
  game.catAudio = new CatAudio(game.audioHub, stream(game.seed, 'catSound'));
  game.catForceShelter = false;
  game.interaction.add({
    target: view.proxy,
    isAvailable: () => !!params.enabled && !cat.panicked && !game.riddenUnit,
    range: () => 3,
    prompt: () => (cat.perched ? 'Shoo the cat off' : 'Shoo the cat'),
    feedback: 'own',
    interact: () => shooCat(game),
  });
}

/** E at the cat: off the seat or out of your way; it hisses, goes, and keeps off that perch for a while. */
export function shooCat(game: AnimalsSetUpGame): boolean {
  const { cat, catAudio } = game;
  if (!cat || !catAudio) return false;
  const p = game.player.position;
  const how = cat.shoo(p.x, p.z);
  if (!how) return false;
  catAudio.hiss(cat.at());
  animalSay(game, 'catShooed');
  return true;
}

/**
 * The farm dog, Meg (world/dog.js): she follows you, sits when you stop, hops up on the rear rack of the quad you pull up on, chases the
 * girls' quads and goes after their heels, and jumps out of the way of a vehicle coming at her. Nothing about her is saved.
 */
export function setUpDog(game: AnimalsSetUpGame): void {
  const world = game.world;
  const L = world.layout;
  const f = world.fields;
  const params = { ...DEFAULT_DOG_PARAMS }; // tuned and moved by its feature (world/dogFeature.ts)
  game.dogParams = params;
  const inside = (x: number, z: number, m = 0.5): boolean => inBarnWalls(L, x, z, m);
  const inDoor = (x: number, z: number): boolean => inDoorway(L, x, z);
  // A hedge stops her except through a gap with its gate open.
  const hedged = (x: number, z: number): boolean => f.hedgedAt(x, z, 0.45);
  const allowed = (x: number, z: number): boolean => {
    if (inside(x, z) || inDoor(x, z)) return true;
    return !world.inBarn(x, z, 0.4) && !world.outbuildings.builtAt(x, z, 0.5) && !hedged(x, z);
  };
  const dog = new Dog({ allowed, groundAt: (x: number, z: number) => world.groundHeightAt(x, z), random: stream(game.farmSeed, 'dog'), params });
  game.dog = dog;
  game.dogView = new DogView(game.scene, dog, (x: number, z: number) => world.groundHeightAt(x, z));
  game.dogAudio = new DogAudio(game.audioHub, stream(game.seed, 'dogSound'));
  game.snoreAudio = new SnoreAudio(game.audioHub, stream(game.seed, 'snoreSound'));
}

/** The electric fence across the hill pasture (world/electricFence.js): it ticks, and a quad's nose or tail or your feet on the wire get a jolt. */
export function setUpFence(game: AnimalsSetUpGame): void {
  const fence = createElectricFence(game.world.layout);
  const params = { ...DEFAULT_FENCE_PARAMS }; // tuned and ticked by its feature (world/fenceFeature.ts)
  game.fenceParams = params;
  game.fence = new ElectricFence(fence, params);
  game.fenceAudio = new FenceAudio(game.audioHub);
  game.thunderAudio = new ThunderAudio(game.audioHub, stream(game.seed, 'thunderSound'));
  game.phoneAudio = new PhoneAudio(game.audioHub);
}

// The panel's and console's buttons ------------------------------------------------------------

/** A vehicle, as the buttons read one. */
interface ButtonUnit extends FenceUnit, CatUnit {
  quad: FenceUnit['quad'] & CatUnit['quad'] & { position: Point & { x: number, y: number, z: number }, rider?: unknown, passenger?: unknown };
  engine: FenceUnit['engine'] & CatUnit['engine'];
}

/** The game as the panel's and console's animal buttons read it, once the load has made the animals and their features. */
export interface AnimalButtonsGame {
  player: AnimalPlayer;
  camera: THREE.Camera;
  units: ButtonUnit[];
  cat: Cat;
  catForceShelter: boolean;
  catWatch: { perchHeight(unit: ButtonUnit): number };
  dog: Dog;
  dogWatch: { ctx: DogContext | null, fire(e: DogEvent): void };
  fence?: ElectricFence;
  fenceWatch: { zap(e: FenceEvent, unit: ButtonUnit | null): void };
}

/** A spot a couple of metres in front of where you look, for calling an animal over. */
function inFront(game: AnimalButtonsGame): { x: number, z: number } {
  const p = game.player.position;
  const d = game.camera.getWorldDirection(new THREE.Vector3());
  const n = Math.hypot(d.x, d.z) || 1;
  return { x: p.x + (d.x / n) * 2.5, z: p.z + (d.z / n) * 2.5 };
}

/** The debug panel's and console's cat buttons. */
export function debugCat(game: AnimalButtonsGame, action: string, arg?: unknown): boolean {
  const cat = game.cat;
  const p = game.player.position;
  if (action === 'call') {
    const at = inFront(game);
    cat.place(at.x, at.z);
  } else if (action === 'shoo') return !!cat.shoo(p.x, p.z);
  else if (action === 'perch') {
    const unit = [...game.units].filter((u) => game.catWatch.perchHeight(u)).sort((a, b) => a.quad.position.distanceTo(p) - b.quad.position.distanceTo(p))[0];
    if (!unit) return false;
    unit.engine.soak = Math.max(unit.engine.soak, 0.7);
    const q = unit.quad.position;
    cat.place(q.x, q.z);
    cat.perchId = unit.id;
    cat.y = q.y + game.catWatch.perchHeight(unit);
    cat.mode = 'sleep';
    cat.t = cat.p.sleepMax;
  } else if (action === 'visit') return !!cat.visit(arg);
  else if (action === 'shelter') game.catForceShelter = typeof arg === 'boolean' ? arg : !game.catForceShelter;
  return true;
}

/** The debug panel's and console's dog buttons. */
export function debugDog(game: AnimalButtonsGame, action: string, arg?: string): boolean {
  const dog = game.dog;
  const ctx = game.dogWatch.ctx;
  if (action === 'call') {
    const at = inFront(game);
    dog.place(at.x, at.z);
  } else if (action === 'ride') {
    if (!ctx?.rack?.ok) return false;
    dog.mount(ctx.rack);
  } else if (action === 'down') {
    if (!dog.riding) return false;
    dog.banned = 0;
    dog.lastRack = ctx?.rack ?? dog.lastRack;
    const events: DogEvent[] = [];
    dog.getDown(events);
    for (const e of events) game.dogWatch.fire(e);
  } else if (action === 'chase') {
    const v = ctx?.vehicles.filter((q) => q.speed > 0.5).sort((a, b) => Math.hypot(a.x - dog.x, a.z - dog.z) - Math.hypot(b.x - dog.x, b.z - dog.z))[0];
    if (!v) return false;
    dog.chaseCool = 0;
    const e = dog.start('chase', v.id, ctx);
    if (e) game.dogWatch.fire(e);
    return !!e;
  } else if (action === 'boots') {
    const g = ctx?.girls.find((o) => o.id === arg) ?? ctx?.girls[0];
    if (!g) return false;
    const e = dog.start('nip', g.id, ctx);
    if (e) game.dogWatch.fire(e);
    return !!e;
  } else if (action === 'bark') {
    game.dogWatch.fire({ kind: 'bark', ...dog.at(), excited: true });
  }
  return true;
}

/** The debug panel's and console's zap: you (or the quad you are on) catch the wire where you are, whether or not you are near it. */
export function debugZapFence(game: AnimalButtonsGame): boolean {
  if (!game.fence?.fence) return false;
  const f = game.fence.fence;
  const pos = game.player.position;
  const unit = game.units.find((u) => u.quad.rider || (game.player.isRiding && u.quad.passenger)) ?? null;
  const at = f.pointAt(Math.max(0, Math.min(f.length, f.along(pos.x, pos.z).s))); // the nearest point on the wire
  const e = game.fence.zapNow(unit ? unit.id : 'you', unit ? 'vehicle' : 'foot', at.x, at.z);
  game.fenceWatch.zap(e, unit);
  return true;
}
