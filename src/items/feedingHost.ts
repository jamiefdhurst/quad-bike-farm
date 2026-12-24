// The hens and the pig made in Game.load, with the feed bin and bucket and feeding them (#1890, from game.ts): the prompts at the run and the
// sty, holding E to feed them, ticking the job off the board, and the panel's and console's buttons. What the animals do every frame is
// world/farmAnimalsFeature.ts, which reads what is made here off the game. Tested on a stand-in game in tests/animalsLoadParts.test.js.

import type * as R from '@dimforge/rapier3d';
import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { FarmAnimals, DEFAULT_ANIMAL_PARAMS } from '../world/farmAnimals.ts';
import { FarmAnimalsView } from '../world/farmAnimalsView.ts';
import { henKeepOut } from '../world/runGround.ts';
import { FeedBucket, FeedBin } from './feedBucket.ts';
import type { ItemWorld } from './itemShapes.ts';
import { AnimalAudio } from '../audio/animalAudio.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import type { HoldSound } from '../audio/holdSounds.ts';

type Which = 'hens' | 'pig';
interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
interface Spot { x: number; z: number; yaw: number }
type Prompt = string | { text: string } | { action: string, hold: boolean };

/** Something the player can look at and use, or hold E at (interaction/interaction.js). */
interface Interactable {
  target: THREE.Object3D;
  isAvailable?: () => boolean;
  prompt: () => Prompt;
  feedback: string;
  interact: () => void;
  hold?: (dt: number) => boolean;
  holdSound?: HoldSound;
}

/** The game as the hens and the pig are made on it and fed: what it reads, and the fields they are kept in for their feature and the rest. */
export interface FeedingGame {
  world: ItemWorld & { layout: { farmAnimals: { pen: Rect, sty: Rect, bin: Spot, bucket: Spot } }, groundHeightAt(x: number, z: number): number };
  scene: THREE.Scene;
  physics: R.World;
  RAPIER: typeof R;
  audioHub: SoundHub;
  seed: number;
  farmSeed: number;
  camera: THREE.Camera;
  interaction: { add(o: Interactable): void };
  player: { position: { x: number, z: number }, isRiding: boolean };
  handsFull: boolean;
  hud: { toast(text: string, seconds?: number): void };
  jobBoard: { has(id: string): boolean, finished: Set<string>, add(id: string, def: unknown): void };
  jobBoardView: { refresh(): void };
  jobDefs: Record<string, unknown>;
  farmJobs: { say(key: string, force: boolean, at: THREE.Vector3): void, tickOff(id: string, text: string): void };
  feedStartSaid?: boolean;
  animalParams?: typeof DEFAULT_ANIMAL_PARAMS;
  farmAnimals?: FarmAnimals;
  farmAnimalsView?: FarmAnimalsView;
  animalAudio?: AnimalAudio;
  feedBin?: FeedBin;
  feedBucket?: FeedBucket;
}

/** What the feeding reads once the load has made it all. */
interface Fed { a: FarmAnimals, bucket: FeedBucket, bin: FeedBin }
function fed(game: FeedingGame): Fed {
  const { farmAnimals: a, feedBucket: bucket, feedBin: bin } = game;
  if (!a || !bucket || !bin) throw new Error('the hens and the pig are not set up yet (setUpFarmAnimals)');
  return { a, bucket, bin };
}

/** The hens' run, the pig's sty, the feed bin and bucket (world/farmAnimals.js, items/feedBucket.ts). The feeding job is on the board on some days. */
export function setUpFarmAnimals(game: FeedingGame): void {
  const L = game.world.layout.farmAnimals;
  const world = game.world;
  const scene = game.scene;
  const params = { ...DEFAULT_ANIMAL_PARAMS };
  game.animalParams = params;
  const a = new FarmAnimals({ pen: L.pen, sty: L.sty, random: stream(game.farmSeed, 'farmAnimals'), pigRandom: stream(game.seed, 'pigSnorts'), henKeepOut: henKeepOut(L.pen, L.sty), params });
  game.farmAnimals = a;
  game.farmAnimalsView = new FarmAnimalsView({ scene, animals: a, groundAt: (x: number, z: number) => world.groundHeightAt(x, z), physics: game.physics, RAPIER: game.RAPIER });
  game.animalAudio = new AnimalAudio(game.audioHub, stream(game.seed, 'animalSound'), stream(game.seed, 'pigVoice'));
  const bin = new FeedBin({ scene, world, position: L.bin, yaw: L.bin.yaw });
  const bucket = new FeedBucket({ scene, world, position: L.bucket, yaw: L.bucket.yaw });
  game.feedBin = bin;
  game.feedBucket = bucket;
  // One proxy over each of the run and the sty, so that looking at the hens or the pig is looking at what to feed.
  const proxyFor = (rect: Rect, which: Which): void => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d), new THREE.MeshBasicMaterial({ visible: false }));
    m.position.set((rect.minX + rect.maxX) / 2, world.groundHeightAt((rect.minX + rect.maxX) / 2, (rect.minZ + rect.maxZ) / 2) + 0.65, (rect.minZ + rect.maxZ) / 2);
    scene.add(m);
    game.interaction.add({
      target: m,
      isAvailable: () => !game.player.isRiding,
      prompt: () => feedPrompt(game, which),
      feedback: 'hold',
      interact: () => {},
      hold: (dt) => feedAnimals(game, which, dt),
      holdSound: 'feed', // pellets poured from the bucket (#2230)
    });
  };
  proxyFor(L.pen, 'hens');
  proxyFor(L.sty, 'pig');
  game.interaction.add({
    target: bin.proxy,
    isAvailable: () => !game.player.isRiding,
    prompt: () => (bucket.held ? { text: bucket.full ? 'The feed bucket is full' : 'Hold [E] to fill the bucket with feed' } : { text: 'The feed bin: bring the bucket to fill it' }),
    feedback: 'hold',
    interact: () => {},
    hold: (dt) => bucket.held && bucket.fill(dt),
    holdSound: () => ({ sound: 'feed', full: bucket.feed }), // rising as the bucket fills
  });
  game.interaction.add({
    target: bucket.proxy,
    isAvailable: () => !bucket.held,
    prompt: () => (game.handsFull ? { text: 'The feed bucket: put what you are holding down first' } : `Pick up the feed bucket (${Math.round(bucket.feed * 100)}% full)`),
    feedback: 'pickUp',
    interact: () => {
      if (!game.handsFull) bucket.pickUp(game.camera);
    },
  });
}

/** What the prompt says at the hens' run or the pig's sty. */
export function feedPrompt(game: FeedingGame, which: Which): { text: string } | { action: string, hold: boolean } {
  const { a, bucket } = fed(game);
  const name = which === 'hens' ? 'hens' : 'pig';
  const state = a.hungry(which) ? `the ${name} ${which === 'hens' ? 'are' : 'is'} hungry` : `the ${name} ${which === 'hens' ? 'look' : 'looks'} content`;
  if (!bucket.held) return { text: `${which === 'hens' ? 'The hens' : 'The pig'}: ${state}   ·   bring the feed bucket to feed ${which === 'hens' ? 'them' : 'her'}` };
  if (a.hunger[which] <= 0.02) return { text: `${which === 'hens' ? 'The hens have' : 'The pig has'} just been fed` };
  if (bucket.empty) return { text: 'The bucket is empty: fill it at the feed bin by the barn' };
  const p = game.player.position;
  if (!a.canFeed(which, p.x, p.z)) return { text: `Go right up to the fence to feed the ${name}` };
  // The pig is fed by pouring into her trough, from the fence beside it (#1399).
  if (which === 'pig') return a.atTrough(p.x, p.z) ? { action: 'Pour the feed in the trough', hold: true } : { text: 'Go along the fence to the trough to feed the pig' };
  return { text: `Hold [E] to feed the ${name}` };
}

/** Holding E at the run or the sty with the bucket: feeds them. Returns whether feed went (the pouring sound). */
export function feedAnimals(game: FeedingGame, which: Which, dt: number): boolean {
  const { a, bucket: b, bin } = fed(game);
  const p = game.player.position;
  if (!b.held || !a.canFeed(which, p.x, p.z)) return false;
  const { used, events } = a.feeding(which, dt, b.feed, { x: p.x, z: p.z });
  if (used > 0) b.use(used);
  if (used > 0 && which === 'pig') b.pour(dt); // tipped over the rails into her trough
  for (const e of events) {
    if (e.type === 'empty') game.hud.toast('The bucket has run out: fill it at the feed bin', 2.5);
    else if (e.type === 'fed') animalsFed(game, e.which);
  }
  if (used > 0 && !game.feedStartSaid) {
    game.feedStartSaid = true; // once a game: they remark when you begin, not at every scoop
    if (game.jobBoard.has('feed') && !game.jobBoard.finished.has('feed')) game.farmJobs.say('feedStart', false, bin.model.position);
  }
  return used > 0;
}

/** One lot has had enough. Both, with the job on the board, ticks it off. */
function animalsFed(game: FeedingGame, which: Which): void {
  const { a } = fed(game);
  game.hud.toast(which === 'hens' ? 'The hens swarm the feed' : 'The pig buries her nose in it', 2.5);
  if (game.jobBoard.has('feed') && !game.jobBoard.finished.has('feed') && a.allFed) finishFeeding(game);
}

function finishFeeding(game: FeedingGame): void {
  game.farmJobs.tickOff('feed', 'Everyone fed. Ticked off the board on the barn door');
  game.farmJobs.say('feedDone', false, fed(game).bin.model.position);
}

/** The debug panel's and console's animal buttons. */
export function debugAnimals(game: FeedingGame, action: string): boolean {
  const { a, bucket } = fed(game);
  if (action === 'hungry') a.hunger.hens = a.hunger.pig = 1;
  else if (action === 'fed') {
    a.hunger.hens = a.hunger.pig = 0;
    a.fed.hens = a.fed.pig = true;
    if (game.jobBoard.has('feed')) finishFeeding(game);
  } else if (action === 'bucket') bucket.setFeed(1);
  else if (action === 'scatter') {
    const h = a.hens[0];
    for (const hen of a.hens) hen.panic = a.p.panicSeconds;
    game.animalAudio?.squawk({ x: h.x, z: h.z });
  } else if (action === 'squeal') game.animalAudio?.squeal(a.pig);
  else if (action === 'wake') a.wakePig();
  else if (action === 'trough') a.troughFeed = 1; // a whole feed in her trough: she comes to it and eats it down (#1399)
  else if (action === 'day') {
    a.reset();
    bucket.setFeed(0);
  } else if (action === 'job') {
    if (!game.jobBoard.has('feed')) game.jobBoard.add('feed', game.jobDefs.feed);
    game.jobBoardView.refresh();
  } else return false;
  return true;
}
