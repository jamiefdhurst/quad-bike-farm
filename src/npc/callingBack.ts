// Calling the girls back and sending them off (#1890, from game.ts): the bell and the recall to the barn doors, settling one girl, the girls'
// autonomy, what catches their eye (notice, watchNotices) and sending them home at the end of the day. The game keeps a one-line delegate for
// each that the bell, the console, the panel and the features call. Tested on a stand-in game in tests/menusLoadParts.test.js.

import * as THREE from 'three';
import { outsideDoor } from '../world/barn.ts';
import { Bell, type BellOptions } from '../world/bellBuild.ts';
import { DEFAULT_NOTICE_PARAMS } from './attention.ts';
import { NoticeWatch } from './noticeWatch.ts';
import { CAR_KINDS } from './carGo.ts';
import { DEFAULT_GOING_HOME_PARAMS, homeVia, turnedCar, type HomeLayout } from './goingHome.ts';
import { GO_KINDS } from './tractorGo.ts';
import { stream } from '../core/random.ts';
import { girlOf, streamOf } from './menuGame.ts';
import type { Hud, MenuGirl, MenuUnit, Vec } from './menuGame.ts';
import { needs } from '../core/needs.ts';

/** Where a girl stands when called back, and which way she faces. */
export interface Spot { point: Vec; facing: number }
export interface Recall { left: number; spots: Spot[]; said: boolean; nudge?: number } // nudge: set by the recall's feature
interface Stands { stand(): void }

/** Who stands where when called back, and the contests the recall ends. */
export interface RecallGame {
  companions: MenuGirl[];
  world: { layout: object, heightAt(x: number, z: number): number };
  fallingOut: { active: boolean };
  recalling: Recall | null;
  race: Stands;
  drag: Stands;
  hillClimb: Stands;
  pitClimb: Stands | null;
  coneCourse: Stands;
  convoy: Stands;
  hud: Hud;
  bell: { ring(): void };
  achievements: { note(what: string): void };
  seed: number;
}

interface BellGame extends Pick<BellOptions, 'scene' | 'physics' | 'RAPIER' | 'world' | 'audioHub'> {
  farmSeed: number;
  recalling: unknown;
  interaction: { add(thing: object): void };
  ringBell(): void;
}

/** The bell beside the barn doors (`at`, the layout's place for it): ring it and the girls come back to the barn, wherever they are. */
export function setUpBell(game: BellGame, at: { x: number, z: number, yaw: number }): Bell {
  const bell = new Bell({ scene: game.scene, physics: game.physics, RAPIER: game.RAPIER, world: game.world, audioHub: game.audioHub, position: at, yaw: at.yaw, random: stream(game.farmSeed, 'bellShimmer') });
  game.interaction.add({
    target: bell.proxy,
    prompt: () => (game.recalling ? 'Ring the bell again' : 'Ring the bell to call the girls back'),
    feedback: 'own',
    interact: () => game.ringBell(),
  });
  return bell;
}

/** On: the girls start things on their own as usual. Off: nothing new starts; they follow, ride and answer you. */
export function setGirlsAuto(game: { girlsAuto: boolean, companions: MenuGirl[] }, on: boolean): void {
  game.girlsAuto = on;
  for (const c of game.companions) c.params.ownMind = on;
}

/**
 * Tells the girls something happened that might catch their eye: `kind` (a NOTICE_KINDS key, attention.js), where (`at`, any
 * { x, y, z }), and optionally `key` (what made it, so a repeat refreshes rather than piles up) and `strength` (1 usual). This is the
 * one way anything in the world gets their attention; see .claude/rules/girls-minds.md.
 */
export function notice(game: { companions: MenuGirl[] }, kind: string, at: { x: number, y: number, z: number }, { key = '', strength = 1 } = {}): void {
  for (const c of game.companions) c.notice({ kind, key, x: at.x, y: at.y, z: at.z, strength });
}

interface NoticeGame {
  companions: MenuGirl[];
  units: MenuUnit[];
  camera: { position: Vec };
  weather: { rain: number };
  noticeWatch?: NoticeWatch;
  attentionHeads?: Map<MenuGirl, Vec>;
  attentionWorld?: object | null;
}

/** What the girls can see and hear this frame (attention.js): the people and moving vehicles about, and what the vehicles just did. */
export function watchNotices(game: NoticeGame, dt: number): void {
  game.noticeWatch ??= new NoticeWatch(DEFAULT_NOTICE_PARAMS);
  const vehicles = game.units.map((u) => {
    const q = u.quad;
    const p = q.position;
    return { id: u.id, x: p.x, y: p.y + 0.8, z: p.z, events: u.engine.events.map((e) => e.type), rpm: u.engine.rpm, running: u.engine.isRunning, throttle: u.engine.throttle, idleRpm: u.engine.params.idleRpmWarm, maxRpm: u.engine.params.maxRpm, speed: Math.abs(q.forwardSpeed), horn: !!q.hornHeld, tipped: !!q.isTipped, airborne: !!q.airborne };
  });
  for (const n of game.noticeWatch.update(dt, vehicles)) notice(game, n.kind, n, { key: n.key, strength: n.strength });
  const eye = game.camera.position;
  const heads = (game.attentionHeads ??= new Map());
  const girls = game.companions.map((c) => {
    const head = heads.get(c) ?? heads.set(c, new THREE.Vector3()).get(c) ?? new THREE.Vector3();
    c.root.getWorldPosition(head);
    const ch = c.voice.chatter;
    return { key: c.character.id, x: head.x, y: head.y + c.params.height * 0.93, z: head.z, speaking: ch.speakingUntil > ch.time };
  });
  game.attentionWorld = {
    people: [{ key: 'you', x: eye.x, y: eye.y, z: eye.z }, ...girls],
    vehicles: vehicles.filter((v) => v.speed > 0.5).map((v) => ({ key: v.id, x: v.x, y: v.y, z: v.z, speed: v.speed })),
    engines: vehicles.filter((v) => v.running).map((v) => ({ x: v.x, z: v.z })), // what drowns out the rest, for her hearing
    rain: game.weather.rain,
  };
}

/** Where each girl stands when called back: in front of the barn doors, side by side. */
export function recallSpot(game: RecallGame, i: number): Spot {
  const side = game.fallingOut.active ? 3.5 : 1.4; // fallen out, they keep their distance
  const at = outsideDoor(game.world.layout, 3, i === 0 ? -side : side);
  return { point: new THREE.Vector3(at.x, game.world.heightAt(at.x, at.z), at.z), facing: at.facing };
}

/** Ends the shared things the girls can be part of (a race, a climb, the cones, a convoy), so nobody is left waiting on them. */
function standActivities(game: RecallGame): void {
  game.race.stand();
  game.drag.stand();
  game.hillClimb.stand();
  game.pitClimb?.stand();
  game.coneCourse.stand();
  game.convoy.stand();
}

/** One girl told to stop (the console's `reset amy`): off whatever she is on, out of what she is doing, stood about for a minute ready for the next thing. */
export function settleGirl(game: RecallGame, c: MenuGirl): void {
  standActivities(game);
  c.settle();
}

/** Stop whatever they're doing and gather by the barn doors. */
export function recallGirls(game: RecallGame): void {
  standActivities(game);
  game.recalling = { left: 120, spots: game.companions.map((c, i) => recallSpot(game, i)), said: false };
  game.hud.toast('Girls: stop what you are doing and come to the barn');
}

/** She is stood about at her spot by the barn doors. */
export const recallArrived = (c: MenuGirl, spot: Spot): boolean => c.fsm.is('idle') && c.root.position.distanceTo(spot.point) < 2.5;

/**
 * The bell: they hear it anywhere on the farm. Rung while they're already on their way, it just gives them longer to get
 * there, and one who isn't there yet may tell you she heard it the first time.
 */
export function ringBell(game: RecallGame): void {
  game.bell.ring();
  game.achievements.note('bell');
  const r = game.recalling;
  if (!r) return recallGirls(game);
  r.left = 120;
  if (!r.said) return;
  const late = game.companions.filter((c, i) => !recallArrived(c, r.spots[i]));
  late[Math.floor(streamOf(game, 'bellAgain')() * late.length)]?.voice.say('bellAgain', { chance: 0.6 });
}

interface HomeEntry { unit?: MenuUnit | null; spec: { owner?: string | null } }
interface GoingHomeGirl { girl: string; how: string }
/** Sending the girls home at the end of the day. */
export interface HomeGame {
  companions: MenuGirl[];
  units: MenuUnit[];
  riddenUnit: MenuUnit | null;
  seed: number;
  world: { layout: HomeLayout & { cars: Record<string, { x: number, z: number }> } };
  drivingTest: { away: boolean };
  arrivalDeal: { lift: string[] };
  goingHome: { p: typeof DEFAULT_GOING_HOME_PARAMS, girls: Record<string, { state: string, how: string } | undefined>, begin(girls: object[]): GoingHomeGirl[], gone(id: string): void };
  bigs: {
    first(kind: string): HomeEntry | null | undefined;
    unitOf(kind: string): MenuUnit | null | undefined;
    mountOf(kind: string): unknown;
    rideOf(kind: string): { dismiss(id: string): void } | null | undefined; // a vehicle with seats has one
  };
  trafficHost: { gate(which: string): { set(open: boolean, by: Iterable<never>): unknown } | null | undefined }; // opened with nothing in the way
  homeKinds: Record<string, string>;
  homeVia: Record<string, string>;
  goFree(kind: string): boolean;
  boardCab(c: MenuGirl, kind: string, o: { passenger: boolean }): boolean;
  driveHome(c: MenuGirl): void;
}

/**
 * Calling it a day sends the girls home first (npc/goingHome.ts): each walks to her own car in the row by the garden, drives down the drive,
 * over the cattle grid and away along the lane; a girl you gave a lift this morning goes and sits in your car to wait. Returns whether anyone is going.
 */
export function sendGirlsHome(game: HomeGame): boolean {
  const girls: { id: string, how: string, kind?: string }[] = [];
  for (const c of game.companions) {
    const id = c.character.id;
    if (id === 'amy' && game.drivingTest.away) continue;
    const kind = CAR_KINDS.find((k) => game.bigs.first(k)?.unit && game.bigs.first(k)?.spec.owner === id);
    if (kind && game.goFree(kind) && game.riddenUnit !== game.bigs.unitOf(kind)) girls.push({ id, how: 'drive', kind });
    else if (game.arrivalDeal.lift.includes(id) && game.bigs.first('vauclair')?.unit) girls.push({ id, how: 'lift' });
  }
  if (!girls.length) return false;
  const driving = girls.flatMap((g) => (g.kind ? [{ id: g.id, kind: g.kind }] : []));
  game.homeKinds = Object.fromEntries(driving.map((g) => [g.id, g.kind]));
  const dealRoute = stream(game.seed, 'homeRoute');
  game.homeVia = Object.fromEntries(driving.map((g) => [g.id, homeVia(game.world.layout, g.id, dealRoute(), game.goingHome.p)]));
  const gate = game.trafficHost.gate('road');
  gate?.set(true, []);
  for (const ev of game.goingHome.begin(girls)) sendHome(game, ev);
  return true;
}

/** One girl sets off for her car, or for yours. */
export function sendHome(game: HomeGame, ev: GoingHomeGirl): void {
  const c = girlOf(game.companions, ev.girl);
  if (!c) return game.goingHome.gone(ev.girl);
  c.hold('goingHome', 'on her way home');
  c.interrupt();
  const seatedIn = c.onHayRide ? GO_KINDS.find((k) => k !== 'tractor' && game.bigs.mountOf(k) && c.trailer === game.bigs.mountOf(k)) : null; // sat in a cab or a car: she gets out first
  if (seatedIn) {
    needs(game.bigs.rideOf(seatedIn), `the ${seatedIn}'s seats`).dismiss(ev.girl);
    c.leaveTrailer();
  }
  if (ev.how === 'lift') {
    c.voice.say('liftHome', { force: true });
    if (!game.boardCab(c, 'vauclair', { passenger: true })) girlGone(game, ev.girl);
    return;
  }
  c.voice.say('carHome', { force: true });
  const [x, z, yaw] = turnedCar(game.world.layout.cars[game.homeKinds[ev.girl]]);
  game.bigs.unitOf(game.homeKinds[ev.girl])?.quad.placeAt(x, z, yaw); // out of the row, facing the drive
  game.driveHome(c);
}

/** She has got away: her car and she are gone from the farm (hidden, switched off), or she is sat in yours. `gaveUp`: counted gone already, by the give-up. */
export function girlGone(game: HomeGame, id: string, { gaveUp = false } = {}): void {
  const g = game.goingHome.girls[id];
  if (!g || (g.state === 'gone' && !gaveUp)) return;
  if (g.how === 'drive') {
    const q = game.bigs.unitOf(game.homeKinds[id])?.quad;
    q?.engine.setIgnition(false);
    for (const o of [q?.model, girlOf(game.companions, id)?.root]) if (o) o.visible = false;
  }
  game.goingHome.gone(id);
}
