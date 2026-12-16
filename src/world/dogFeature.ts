// The farm dog, Meg (#1890, from game.js's updateDog; world/dog.js has her rules): she follows you, sits when you stop, hops up on the rear rack of
// the quad you pull up on, chases the girls' quads and goes after their heels, and jumps out of the way of a vehicle coming at her; and a girl
// asleep snores. The dog, her look and her sound are made in Game.load (animalsSetUp.ts), as the console and the panel reach her. Nothing about her is
// saved. Tested on a stand-in game in tests/animalFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DOG_PARAM_RANGES } from './dog.js';
import { animalSay, type AnimalGirl, type AnimalPlayer, type AnimalQuad, type AnimalUnit, type Point } from './animalGame.ts';

interface DogQuad extends AnimalQuad { mugAnchor?: THREE.Object3D; isTipped?: boolean }
type DogUnit = AnimalUnit<DogQuad>;
interface DogGirl extends AnimalGirl { isAsleep?: boolean; nap: { asleep: boolean } }
interface Owner { x: number; z: number; speed: number; yaw: number; riding: boolean }
interface Rack { id: string; x: number; y: number; z: number; yaw: number; ok: boolean }
/** What the dog reads each frame: see world/dog.js for the shape. */
export interface DogContext {
  owner: Owner;
  rack: Rack | null;
  vehicles: { id: string, x: number, z: number, speed: number, yaw: number, driver: string | null }[];
  girls: { id: string, x: number, z: number, yaw: number, speed: number }[];
}
/** What the dog did: see world/dog.js. */
export interface DogEvent { kind: string; x: number; z: number; excited?: boolean; girl?: string; id?: string }
type At = { x: number, y?: number, z: number };
interface DogGame {
  dog?: { update(dt: number, ctx: DogContext): DogEvent[], at(): At, panting: number, catchUp(o: Owner): boolean, place(x: number, z: number): void };
  dogView: { root: { visible: boolean }, update(dt: number): void, bark(): void };
  dogAudio: { bark(e: At, excited?: boolean): void, yelp(e: At): void, update(dt: number, at: At, panting: number): void };
  snoreAudio: { update(dt: number, id: string, at: Point, asleep: boolean, range: number, pitch: number): void };
  dogParams: { enabled: number | boolean };
  places: { p: { dozeSnoreRange: number } };
  units: DogUnit[];
  boardUnit: DogUnit | null;
  player: AnimalPlayer & { velocity: { x: number, z: number }, yaw: number };
  companions: DogGirl[];
  herOnBack(quad: DogQuad): unknown;
  quadUser(u: DogUnit, ridden: object | null): string | null;
}
const isDogGame = (g: object): g is DogGame =>
  ['dog', 'dogView', 'dogAudio', 'snoreAudio', 'dogParams', 'places', 'units', 'boardUnit', 'player', 'companions', 'herOnBack', 'quadUser'].every((n) => n in g);

export class DogWatch {
  game: DogGame;
  /** whether she has been put down near you yet: on the first frame, as you are wherever the farm starts you */
  placed = false;
  /** girl id -> where she was last frame, for how fast she is walking */
  girlPrev = new Map<string, { x: number, z: number }>();
  rackAt = new THREE.Vector3();
  /** the last frame's context, for the panel's and console's buttons */
  ctx: DogContext | null = null;

  constructor(game: DogGame) {
    this.game = game;
  }

  get params(): object {
    return this.game.dogParams;
  }

  /** What the dog needs to know about you, the quad you are on, the other vehicles and the girls on foot. */
  context(dt: number, ridden: object | null): DogContext {
    const g = this.game;
    const boarded = g.boardUnit;
    const q = boarded?.quad;
    const p = q ? q.position : g.player.position;
    const owner = q
      ? { x: p.x, z: p.z, speed: Math.abs(q.speed ?? 0), yaw: q.yaw, riding: true }
      : { x: p.x, z: p.z, speed: Math.hypot(g.player.velocity.x, g.player.velocity.z), yaw: g.player.yaw, riding: false };
    let rack = null;
    // ridden is the unit you are at the controls of, so the quad you are on.
    if (ridden && boarded && q?.mugAnchor) {
      const at = q.mugAnchor.getWorldPosition(this.rackAt);
      rack = { id: boarded.id, x: at.x, y: at.y, z: at.z, yaw: q.yaw, ok: !g.herOnBack(q) && !q.isTipped };
    }
    const vehicles = g.units
      .filter((u) => u !== boarded)
      .map((u) => ({ id: u.id, x: u.quad.position.x, z: u.quad.position.z, speed: Math.abs(u.quad.speed ?? 0), yaw: u.quad.yaw, driver: g.quadUser(u, ridden) }));
    const girls = [];
    for (const c of g.companions) {
      const id = c.character.id;
      const at = c.root.position;
      const prev = this.girlPrev.get(id);
      const speed = prev && dt > 0 ? Math.hypot(at.x - prev.x, at.z - prev.z) / dt : 0;
      this.girlPrev.set(id, { x: at.x, z: at.z });
      if (c.fsm.is('walking')) girls.push({ id, x: at.x, z: at.z, yaw: c.root.rotation.y, speed });
    }
    return { owner, rack, vehicles, girls };
  }

  update(dt: number, ridden: object | null): void {
    const g = this.game;
    if (!g.dog) return;
    const on = !!g.dogParams.enabled;
    g.dogView.root.visible = on;
    if (!on) return;
    const ctx = this.context(dt, ridden);
    if (!this.placed) {
      this.placed = true;
      if (!g.dog.catchUp(ctx.owner)) g.dog.place(ctx.owner.x + 3, ctx.owner.z + 3);
    }
    this.ctx = ctx;
    for (const e of g.dog.update(dt, ctx)) this.fire(e);
    g.dogView.update(dt);
    g.dogAudio.update(dt, g.dog.at(), g.dog.panting);
    for (const c of g.companions) g.snoreAudio.update(dt, c.character.id, c.root.position, !!(c.isAsleep || c.nap.asleep), g.places.p.dozeSnoreRange, c.character.id === 'jess' ? 1.15 : 1);
  }

  /** What the dog did, sounded and told to the girls. The panel's and console's buttons fire theirs through it too. */
  fire(e: DogEvent): void {
    const { dogAudio, dogView } = this.game;
    if (e.kind === 'bark') {
      dogAudio.bark(e, e.excited);
      dogView.bark();
    } else if (e.kind === 'yelp') {
      dogAudio.yelp(e);
      animalSay(this.game, 'dogYelp');
    } else if (e.kind === 'mounted') animalSay(this.game, 'dogMounted');
    else if (e.kind === 'chase') animalSay(this.game, 'dogChasing', e.girl);
    else if (e.kind === 'nip') animalSay(this.game, 'dogBoots', e.id);
  }
}

// On the feature list (src/features.js): every frame.
export const dogFeature = defineFeature({
  name: 'updateDog',
  stage: 'farm features: lane',
  needs: ['boardUnit', 'companions', 'dog', 'dogAudio', 'dogParams', 'dogView', 'herOnBack', 'places', 'player', 'quadUser', 'snoreAudio', 'units'],
  field: 'dogWatch',
  setup: (game) => {
    if (!isDogGame(game)) throw new Error('updateDog needs the dog, the vehicles, you and the girls');
    return new DogWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Dog', host.params, DOG_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
