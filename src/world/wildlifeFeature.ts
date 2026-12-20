// Rabbits on Home Ground and pheasants lying in the hedge feet (#1890, from game.ts's updateWildlife; world/wildlife.ts has their rules). Both go
// from what comes near: the rabbits bolt for the hedge and freeze in a headlight after dark, the pheasants burst out and the girls hear it (the
// 'pheasant' notice). They are made in Game.load (animalsHost.ts), as the farm's birds and the debug side read them. Tested on a stand-in game in
// tests/animalFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { WILDLIFE_PARAM_RANGES } from './wildlife.ts';
import { groundPoint, type AnimalGirl, type AnimalPlayer, type AnimalQuad, type AnimalUnit } from './animalGame.ts';

interface Threat { x: number; z: number; speed: number; yaw: number; beam: number }
/** What a pheasant did: called, or burst out of the hedge. */
export interface PheasantEvent { kind: string; x: number; z: number; strength?: number }
type At = { x: number, y: number, z: number };
interface WildlifeGame {
  rabbits?: { update(dt: number, threats: Threat[], darkness: number): { x: number, z: number, thump?: boolean }[] };
  pheasants: { update(dt: number, threats: Threat[], you: Threat): PheasantEvent[] };
  wildlifeView: { update(dt: number, darkness: number): void };
  wildlifeAudio: { thump(at: At): void, call(at: At): void, burst(at: At & { strength?: number }): void };
  wildlifeParams: object;
  daylight?: { darkness: number };
  units: AnimalUnit<AnimalQuad>[];
  player: AnimalPlayer;
  companions: AnimalGirl[];
  world: { groundHeightAt(x: number, z: number): number };
  notice(kind: string, at: At, o: { key: string, strength?: number }): void;
}
const isWildlifeGame = (g: object): g is WildlifeGame =>
  ['rabbits', 'pheasants', 'wildlifeView', 'wildlifeAudio', 'wildlifeParams', 'daylight', 'units', 'player', 'companions', 'world', 'notice'].every((n) => n in g);

export class WildlifeWatch {
  game: WildlifeGame;

  constructor(game: WildlifeGame) {
    this.game = game;
  }

  get params(): object {
    return this.game.wildlifeParams;
  }

  /** What the wildlife shies from: every vehicle (with its headlights' bearing and brightness), you and the girls. You are first. */
  threats(): Threat[] {
    const { player, units, companions } = this.game;
    const threats = [{ x: player.position.x, z: player.position.z, speed: 0, yaw: 0, beam: 0 }];
    for (const u of units) threats.push({ x: u.quad.position.x, z: u.quad.position.z, speed: u.quad.speed, yaw: u.quad.yaw, beam: u.quad.headlightLevel ?? 0 });
    for (const c of companions) threats.push({ x: c.root.position.x, z: c.root.position.z, speed: 0, yaw: 0, beam: 0 });
    return threats;
  }

  update(dt: number): void {
    const g = this.game;
    if (!g.rabbits) return;
    const threats = this.threats();
    const dark = g.daylight?.darkness ?? 0;
    for (const e of g.rabbits.update(dt, threats, dark)) {
      if (e.thump) g.wildlifeAudio.thump(groundPoint(g.world, e.x, e.z, 0.3));
    }
    for (const e of g.pheasants.update(dt, threats, threats[0])) this.firePheasant(e);
    g.wildlifeView.update(dt, dark);
  }

  /** A pheasant's call, or its burst out of the hedge, which the girls hear (and the debug side's flush, world/farmBirdsHost.js). */
  firePheasant(e: PheasantEvent): void {
    const g = this.game;
    const where = groundPoint(g.world, e.x, e.z, 0.5);
    if (e.kind === 'call') return g.wildlifeAudio.call(where);
    g.wildlifeAudio.burst({ ...where, strength: e.strength });
    g.notice('pheasant', where, { key: 'pheasant', strength: e.strength });
  }
}

// On the feature list (src/features.ts): every frame.
export const wildlifeFeature = defineFeature({
  name: 'updateWildlife',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: ['companions', 'daylight', 'notice', 'pheasants', 'player', 'rabbits', 'units', 'wildlifeAudio', 'wildlifeParams', 'wildlifeView', 'world'],
  field: 'wildlifeWatch',
  setup: (game) => {
    if (!isWildlifeGame(game)) throw new Error('updateWildlife needs the rabbits, the pheasants, the vehicles, you and the girls');
    return new WildlifeWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Wildlife', host.params, WILDLIFE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
