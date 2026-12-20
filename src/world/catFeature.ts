// The barn cat (#1890, from game.ts's updateCat; world/cat.js has its rules): it prowls the yard, sleeps on a warm engine or in the sun on a seat
// until you shoo it off, rubs round a girl stood about, goes into the barn when it is wet, frosty or dark, and runs from a revving or fast
// vehicle. The cat, its look, its sound and shooing it are made in Game.load (animalsHost.ts), as the console and the panel reach them. Tested on a
// stand-in game in tests/animalFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { perchWarmth, catShelter, CAT_PARAM_RANGES, type DEFAULT_CAT_PARAMS } from './cat.ts';
import { animalSay, type AnimalGirl, type AnimalPlayer, type AnimalQuad, type AnimalUnit } from './animalGame.ts';

interface CatQuad extends AnimalQuad { model: THREE.Object3D }
export interface CatUnit extends AnimalUnit<CatQuad> {
  idleRpm?: number;
  topRpm?: number;
  engine: { isRunning: boolean, rpm: number, soak: number, params: { idleRpmWarm?: number, maxRpm?: number } };
}
interface Perch { id: string; x: number; z: number; y: number; warm: number; taken: boolean }
interface CatContext {
  threats: { x: number, z: number, speed: number, loud: number }[];
  perches: Perch[];
  friends: { id: string, x: number, z: number, free: boolean }[];
  shelter: boolean;
}
/** What the cat did: see world/cat.js. */
interface CatEvent { kind: string; id?: string | null; scared?: boolean; x: number; z: number }
type At = { x: number, y?: number, z: number };
interface CatGame {
  cat?: { update(dt: number, ctx: CatContext): CatEvent[], at(): At, purring: boolean };
  catView: { root: { visible: boolean }, update(dt: number): void };
  catAudio: { mew(e: At, how?: string): void, update(dt: number, at: At, purring: boolean): void };
  catParams: typeof DEFAULT_CAT_PARAMS;
  catForceShelter: boolean;
  weather: { warmth: number, rain: number, snow: number, temperature: number };
  daylight?: { darkness: number };
  units: CatUnit[];
  boardUnit: CatUnit | null;
  player: AnimalPlayer;
  companions: AnimalGirl[];
  world: { inBarn(x: number, z: number, margin: number): boolean };
}
const isCatGame = (g: object): g is CatGame =>
  ['cat', 'catView', 'catAudio', 'catParams', 'catForceShelter', 'weather', 'daylight', 'units', 'boardUnit', 'player', 'companions', 'world'].every((n) => n in g);

export class CatWatch {
  game: CatGame;
  /** unit -> how high its seat or engine is for the cat to lie on, from its model */
  perchTop = new WeakMap<CatUnit, number>();

  constructor(game: CatGame) {
    this.game = game;
  }

  get params(): object {
    return this.game.catParams;
  }

  /** Whose seat or engine the cat can lie on and how high: open vehicles only (a cab's roof is no place for a nap). The panel's perch uses it. */
  perchHeight(unit: CatUnit): number {
    let h = this.perchTop.get(unit);
    if (h === undefined) {
      const box = new THREE.Box3().setFromObject(unit.quad.model);
      const top = box.max.y - unit.quad.position.y;
      h = top > 1.35 ? 0 : Math.min(1.0, Math.max(0.5, top * 0.62));
      this.perchTop.set(unit, h);
    }
    return h;
  }

  /** What the cat might lie on now, and what it keeps clear of: see world/cat.js for the shape of it. */
  context(): CatContext {
    const g = this.game;
    const w = g.weather;
    const idleOf = (u: CatUnit): number => u.idleRpm ?? u.engine.params.idleRpmWarm ?? 1000;
    const perches: Perch[] = [];
    const threats = [{ x: g.player.position.x, z: g.player.position.z, speed: 0, loud: 0 }];
    for (const u of g.units) {
      const q = u.quad;
      const running = u.engine.isRunning;
      const idle = idleOf(u);
      const span = Math.max(1, (u.topRpm ?? u.engine.params.maxRpm ?? idle + 4000) - idle);
      const loud = running ? Math.min(1, Math.max(0, (u.engine.rpm - idle) / (0.5 * span))) : 0;
      threats.push({ x: q.position.x, z: q.position.z, speed: Math.abs(q.speed ?? 0), loud });
      const h = this.perchHeight(u);
      if (!h) continue;
      const occupied = g.boardUnit === u || g.companions.some((c) => c.quad === u.quad && !c.fsm.is('idle'));
      const sheltered = g.world.inBarn(q.position.x, q.position.z, 0);
      perches.push({
        id: u.id,
        x: q.position.x,
        z: q.position.z,
        y: q.position.y + h,
        warm: perchWarmth({ soak: u.engine.soak, sun: sheltered ? 0 : w.warmth, wet: w.rain, snow: w.snow }),
        taken: running || occupied || Math.abs(q.speed ?? 0) > 0.3,
      });
    }
    const friends = g.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: !!c.availability().canRemark && c.fsm.is('idle') }));
    const shelter = g.catForceShelter || catShelter({ rain: w.rain, snow: w.snow, temperature: w.temperature, darkness: g.daylight?.darkness ?? 0 }, g.catParams);
    return { threats, perches, friends, shelter };
  }

  update(dt: number): void {
    const g = this.game;
    if (!g.cat) return;
    const on = !!g.catParams.enabled;
    g.catView.root.visible = on;
    if (!on) return;
    for (const e of g.cat.update(dt, this.context())) this.fire(e);
    g.catView.update(dt);
    g.catAudio.update(dt, g.cat.at(), g.cat.purring);
  }

  /** What the cat did, sounded and told to the girls. */
  fire(e: CatEvent): void {
    const { catAudio } = this.game;
    if (e.kind === 'mew') catAudio.mew(e);
    else if (e.kind === 'fled' || (e.kind === 'woke' && e.scared)) {
      catAudio.mew(e, 'cry');
      animalSay(this.game, 'catFled');
    } else if (e.kind === 'settled') animalSay(this.game, 'catPerched');
    else if (e.kind === 'greeted') {
      catAudio.mew(e);
      animalSay(this.game, 'catGreeted', e.id);
    } else if (e.kind === 'fussed') animalSay(this.game, 'catFussed', e.id);
  }
}

// On the feature list (src/features.ts): every frame.
export const catFeature = defineFeature({
  name: 'updateCat',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: ['boardUnit', 'cat', 'catAudio', 'catForceShelter', 'catParams', 'catView', 'companions', 'daylight', 'player', 'units', 'weather', 'world'],
  field: 'catWatch',
  setup: (game) => {
    if (!isCatGame(game)) throw new Error('updateCat needs the cat, the vehicles, the weather, you and the girls');
    return new CatWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Cat', host.params, CAT_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
