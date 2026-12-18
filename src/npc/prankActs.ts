// The girls' mischief (#1890, from game.ts): what the pranks read and her going to do one (pranks.js), Jess nicking a quad you left running
// (nicking.js) and her conkers in the autumn wood (conkers.js). What each reads and what its events do; the per-frame parts are their
// features, and the game keeps a one-line method for each of these, as the chooser, the panel and the features call them there. A prank
// found out stays on the game (handlePrankEvent), as the discovery it notes is in achievements, above npc. Tested on a stand-in game in
// tests/girlsActs.test.js.

import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { hasChoke } from '../vehicle/controls.ts';
import type { ConkerCtx, ConkerEvent } from './conkers.ts';
import { girlOf, type ActGirl, type ActQuad, type ActUnit, type Later } from './actsGame.ts';

/** A quad as the pranks read it: its tap, choke and heat too. */
export type PrankQuad = ActQuad;

/** The can or the toolbox, as the pranks move it. */
export interface PrankThing { model: THREE.Object3D, held?: boolean, carried?: unknown, putDown(at: Home, yaw: number): void }

/** A spot on the ground to put a thing down, facing `yaw`. */
export interface Home { x: number, z: number, yaw: number, y?: number }

/** A girl, as the mischief also reads her. */
export interface PrankGirl extends ActGirl {
  throwing?: object | null;
  nickQuad(q: ActQuad, o: { seconds: number, returnSpeed: number }): void;
  throwConker(facing: number, seconds: number): boolean;
  attend(at: THREE.Vector3, o: { weight: number, seconds: number }): void;
}

/** A prank as pranks.js picks it. */
export interface Prank { girl: string, kind: string, quad?: string, item?: string, spot?: { x: number, z: number } }


/** What these acts read of the game. */
export interface PrankGame {
  seed: number;
  companions: PrankGirl[];
  girlUnits: (ActUnit & { quad: PrankQuad })[];
  player: { position: THREE.Vector3 };
  camera: { position: THREE.Vector3 };
  scene: THREE.Scene;
  favour: { mood(id: string): string };
  petrolCan: PrankThing;
  toolbox: PrankThing;
  itemHome: Record<string, Home | undefined>;
  world: { layout: { jerryCanSpots: unknown }, fields: { woods?: { inWoods(x: number, z: number): boolean } | null } };
  pranks: { active: Prank[], cancel(a: Prank): void, apply(a: Prank): void };
  nicking: { p: { returnSpeed: number }, awayFor(): number };
  autumn: boolean;
  weather: { wet: number };
  conkers: { windup: unknown, offers(ctx: object): { girl: string }[], take(o: object, ctx: object): ConkerEvent };
  conkerMesh: THREE.Mesh | null;
  conkerAudio: { thock(at: object, loud: number): void };
  later: Later;
  herOn(q: ActQuad): ActGirl | null;
  carryThing(girl: PrankGirl, thing: PrankThing, kind: string, home: Home, done: (() => void) | null): boolean;
}

/** Which way she sets a hidden thing down: a stream of the game's seed for each game (it was Math.random in game.ts). */
const hiding = new WeakMap<object, () => number>();
const hideRandom = (game: PrankGame): (() => number) => {
  let r = hiding.get(game);
  if (!r) hiding.set(game, (r = createRandom(game.seed ^ 0x9a2c)));
  return r;
};

// Pranks -----------------------------------------------------------------

/** What the prank logic needs to know about the farm right now. */
export function prankContext(game: PrankGame, ridden: { id: string } | null): object {
  const at = (thing: PrankThing): THREE.Vector3 => thing.model.getWorldPosition(new THREE.Vector3()); // it may be standing in the trailer
  const item = (thing: PrankThing, name: string): object =>
    ({ x: at(thing).x, z: at(thing).z, held: thing.held || !!thing.carried, home: game.itemHome[name] ?? thing.model.position });
  return {
    you: { x: game.player.position.x, z: game.player.position.z, riding: ridden?.id ?? null },
    girls: game.companions.map((c) => ({ id: c.character.id, free: c.availability().free, mood: game.favour.mood(c.character.id) })),
    quads: game.girlUnits.map((u) => ({
      id: u.id,
      x: u.quad.position.x,
      z: u.quad.position.z,
      taken: !!u.quad.rider || game.companions.some((c) => c.quad === u.quad && !c.fsm.is('idle')),
      running: u.quad.engine.isRunning,
      tap: u.quad.fuel.tap,
      hasTap: !u.quad.fuel.params.noTap, hasChoke: hasChoke(u.quad.engine.params),
      choke: u.quad.choke,
      temperature: u.quad.engine.temperature,
    })),
    items: { can: item(game.petrolCan, 'can'), toolbox: item(game.toolbox, 'toolbox') },
    spots: game.world.layout.jerryCanSpots,
  };
}

/** Time's up: she goes and fetches it back to where it was, or just puts it back if she's busy. */
export function restoreItem(game: PrankGame, girl: PrankGirl | undefined, thing: PrankThing, kind: string, home: Home): void {
  const put = (): void => {
    thing.putDown(home, home.yaw);
    if (home.y !== undefined) thing.model.position.y = home.y; // back on the bench, not under it
  };
  const at = thing.model.position;
  const from = girl?.root.position;
  const d = from ? Math.hypot(from.x - at.x, from.z - at.z) || 1 : 1;
  const spot = from ? { x: at.x + ((from.x - at.x) / d) * 0.55, z: at.z + ((from.z - at.z) / d) * 0.55 } : null;
  if (!girl || !spot) return put();
  const act = (): void => {
    if (thing.held || thing.carried) return;
    if (!game.carryThing(girl, thing, kind, home, null)) put();
  };
  if (!girl.sneakTo(spot, act)) put();
}

/** She sets off to do it; it only happens if it's still fair game when she gets there. */
export function startPrank(game: PrankGame, a: Prank, girl: PrankGirl | undefined): void {
  if (!girl) return game.pranks.cancel(a);
  const quad = a.quad ? game.girlUnits.find((u) => u.id === a.quad)?.quad ?? null : null;
  const thing = a.item === 'can' ? game.petrolCan : a.item === 'toolbox' ? game.toolbox : null;
  const at = quad ? quad.position : thing?.model.position;
  if (!at) return game.pranks.cancel(a);
  // Stops short of it, on her side (an arm's length from an item she's to pick up).
  const from = girl.root.position;
  const d = Math.hypot(from.x - at.x, from.z - at.z) || 1;
  const gap = quad ? 1.3 : 0.55;
  const spot = { x: at.x + ((from.x - at.x) / d) * gap, z: at.z + ((from.z - at.z) / d) * gap };
  const act = (): void => {
    if (quad) {
      if (quad.rider || quad.engine.isRunning) return game.pranks.cancel(a);
      if (a.kind === 'tap') quad.fuel.tap = 'off';
      else quad.choke = 1;
      game.pranks.apply(a);
      return;
    }
    const item = a.item;
    if (!thing || !item || thing.held || thing.carried) return game.pranks.cancel(a);
    game.itemHome[item] = { x: thing.model.position.x, z: thing.model.position.z, yaw: thing.model.rotation.y, y: thing.model.position.y };
    // She picks it up, carries it to where she's hiding it and sets it down there.
    const spot = a.spot;
    if (!spot) throw new TypeError(`a ${a.kind} prank with nowhere to hide the ${item}`); // a hiding prank is always dealt one, as the JavaScript read it
    const ok = game.carryThing(girl, thing, item, { x: spot.x, z: spot.z, yaw: hideRandom(game)() * Math.PI * 2 }, () => {
      if (game.pranks.active.includes(a)) game.pranks.apply(a);
      else delete game.itemHome[item];
    });
    if (!ok) game.pranks.cancel(a);
  };
  if (!girl.sneakTo(spot, act)) game.pranks.cancel(a);
}

// Nicking your quad --------------------------------------------------------

/** She takes this quad off for a while; Amy, if she sees it go, objects. */
export function startNick(game: PrankGame, c: PrankGirl, quad: ActQuad): void {
  c.nickQuad(quad, { seconds: game.nicking.awayFor(), returnSpeed: game.nicking.p.returnSpeed });
  const watching = (): PrankGirl | undefined => game.companions.find((o) => o !== c && o.availability().canRemark && o.root.position.distanceTo(quad.position) < 60);
  game.later.add(3, () => watching()?.voice.say('nickWatch', { urgent: true }));
}

/** What nicking your quad needs to know (npc/nicking.ts): what you're riding, where you are, the quads and the girls. */
export function nickContext(game: PrankGame, ridden: { id: string } | null): object {
  const quads = game.girlUnits.map((u) => {
    const q = u.quad;
    const claimed = game.companions.some((c) => c.quad === q && c.fsm.is('walking', 'starting'));
    return { id: u.id, x: q.position.x, z: q.position.z, running: q.engine.isRunning, free: !q.rider && !q.driver && !q.passenger && !q.isTipped && !q.isGhostRiding && !game.herOn(q) && !claimed };
  });
  const girls = game.companions.map((c) => ({
    id: c.character.id,
    x: c.root.position.x,
    z: c.root.position.z,
    free: c.availability().free,
    chance: c.params.nickChance ?? 0,
  }));
  const you = { x: game.player.position.x, z: game.player.position.z };
  return { riding: ridden?.id ?? null, you, quads, girls };
}

/** Acts on nicking your quad (npc/nicking.ts): Jess taking it (her choice). */
export function handleNickEvent(game: PrankGame, e: { girl: string, spec: string }): void {
  const c = girlOf(game.companions, e.girl);
  const quad = game.girlUnits.find((u) => u.id === e.spec)?.quad;
  if (c && quad && !c.takenByOther(quad, 'rider') && c.canDrive(quad)) startNick(game, c, quad);
}

// Conkers ------------------------------------------------------------------

/** What the conkers need to know (npc/conkers.ts): where you are, and where each girl is and whether she is free to throw. */
export function conkerContext(game: PrankGame, ridden: unknown): ConkerCtx {
  const woods = game.world.fields.woods;
  const cam = game.camera.position;
  const girls = game.companions.map((c) => {
    const r = c.root.position;
    return { id: c.character.id, free: c.availability().free, x: r.x, z: r.z, inWoods: !!woods?.inWoods(r.x, r.z), throwing: !!c.throwing };
  });
  const amy = girlOf(game.companions, 'amy');
  const amyNear = amy && amy.root.position.distanceTo(cam) < 30;
  return {
    autumn: game.autumn,
    you: { x: cam.x, y: cam.y, z: cam.z },
    girls,
    youInWoods: !!woods?.inWoods(cam.x, cam.z),
    youRiding: !!ridden,
    wet: game.weather.wet,
    amyCanRemark: !!amyNear && !!amy.availability().canRemark,
  };
}

/** Jess throwing a conker at you, as an offer for the chooser (npc/conkers.ts). */
export function conkerOffers(game: PrankGame, c: ActGirl, ridden: unknown): object[] {
  const ctx = conkerContext(game, ridden);
  return game.conkers.offers(ctx).filter((o) => o.girl === c.character.id).map((o) => ({ ...o, take: () => handleConkerEvent(game, game.conkers.take(o, ctx)) }));
}

/** What a step of a throw always carries for its kind (npc/conkers.ts sends each): one without it is a mistake. */
function step<T>(x: T | undefined, what: string, e: ConkerEvent): T {
  if (x === undefined) throw new TypeError(`a conker's ${e.type} with no ${what}`);
  return x;
}

/** The throw and what follows it: her arm goes back, the conker flies, it lands with a thock and a line (npc/conkers.ts). */
export function handleConkerEvent(game: PrankGame, e: ConkerEvent): void {
  const c = e.girl === undefined ? undefined : girlOf(game.companions, e.girl);
  if (e.type === 'windup') {
    const seconds = step(e.seconds, 'seconds', e);
    if (!c?.throwConker(step(e.facing, 'facing', e), seconds)) {
      game.conkers.windup = null;
      return;
    }
    c.attend(game.camera.position, { weight: 1, seconds: seconds + 1 });
    c.voice.say('conkerGo', { force: true });
  } else if (e.type === 'release') {
    if (!game.conkerMesh) {
      game.conkerMesh = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0x4a2a12, roughness: 0.35 }));
      game.scene.add(game.conkerMesh);
    }
    const from = step(e.from, 'start', e);
    game.conkerMesh.position.set(from.x, from.y, from.z);
    game.conkerMesh.visible = true;
  } else if (e.type === 'land') {
    if (game.conkerMesh) game.conkerMesh.visible = false;
    game.conkerAudio.thock(step(e.at, 'landing', e), e.hit ? 1 : 0.5);
    c?.voice.say(e.hit ? 'conkerHit' : 'conkerMiss', { force: true });
    const amy = girlOf(game.companions, 'amy');
    if (amy && amy !== c && amy.root.position.distanceTo(game.camera.position) < 40 && amy.availability().canRemark) amy.voice.say('conkerAmy', { chance: 0.7 });
  } else if (e.type === 'remark') {
    girlOf(game.companions, 'amy')?.voice.say(e.kind === 'slippery' ? 'conkerSlippery' : 'conkerWood', { force: true });
  }
}
