// The electric fence across the hill pasture (#1890, from game.js's updateFence; world/electricFence.js has its rules): it ticks, its energiser's
// light blinks with it, and a quad's nose or tail or your feet on the wire get a jolt, which you feel, hear and are told about. The fence and its
// sound are made in Game.load (animalsSetUp.ts), as the console switches it and zaps you. Tested on a stand-in game in tests/animalFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { FENCE_PARAM_RANGES } from './electricFence.js';
import type { AnimalGirl, AnimalPlayer, AnimalQuad, AnimalUnit } from './animalGame.ts';

interface Vec { x: number; y: number; z: number }
interface FenceQuad extends AnimalQuad {
  rider?: unknown;
  passenger?: unknown;
  physics: { body: { linvel(): Vec, setLinvel(v: Vec, wake: boolean): void } };
}
interface FenceUnit extends AnimalUnit<FenceQuad> { vibration: { zap(kick: number): void } }
interface FenceGirl extends AnimalGirl { react(kind: string, o: object): void }
interface Toucher { id: string; kind: string; unit?: FenceUnit; points: { x: number, z: number }[] }
/** Something on the wire: the fence's tick, or a zap of `id` at (x, z). */
export interface FenceEvent { type: string; id?: string; kind?: string; x: number; z: number }
type At = { x: number, y: number, z: number };
interface FenceGame {
  fence?: { fence: { to: number[] } | null, update(dt: number, touchers: Toucher[]): FenceEvent[] };
  fenceParams: { hearWithin: number, zapKick: number, zapSlow: number };
  fenceAudio: { tick(at: At, within: number): void, zap(at: At): void };
  scene: { getObjectByName(name: string): unknown };
  units: FenceUnit[];
  boardUnit: FenceUnit | null;
  player: AnimalPlayer;
  companions: FenceGirl[];
  hud: { toast(text: string, seconds?: number): void };
  dares: { zap(): void };
  world: { groundHeightAt(x: number, z: number): number };
  notice(kind: string, at: At, o: { key: string, strength?: number }): void;
  herAtTheFront(quad: FenceQuad): FenceGirl | null;
  herOnBack(quad: FenceQuad): FenceGirl | null;
}
const isFenceGame = (g: object): g is FenceGame =>
  ['fence', 'fenceParams', 'fenceAudio', 'scene', 'units', 'boardUnit', 'player', 'companions', 'hud', 'dares', 'world', 'notice', 'herAtTheFront', 'herOnBack']
    .every((n) => n in g);
// The energiser's light: a mesh whose material's colour is set.
interface Led { material: { color: { setHex(hex: number): void } } }
const isLed = (o: unknown): o is Led => typeof o === 'object' && o !== null && 'material' in o;

export class FenceWatch {
  game: FenceGame;
  /** the energiser's light, if the fence has one */
  led: Led | null;
  /** how much longer it stays lit after a tick, seconds */
  ledOn = 0;

  constructor(game: FenceGame) {
    this.game = game;
    const led = game.scene.getObjectByName('fence led');
    this.led = isLed(led) ? led : null;
  }

  get params(): object {
    return this.game.fenceParams;
  }

  /** Where the energiser stands, for the tick's sound. */
  energiser(to: number[]): At {
    return { x: to[0], y: this.game.world.groundHeightAt(to[0], to[1]) + 1.1, z: to[1] };
  }

  /** Who could be touching the wire: every moving quad (its nose, middle and tail) and you on foot. */
  touchers(): Toucher[] {
    const g = this.game;
    const out: Toucher[] = [];
    for (const u of g.units) {
      const q = u.quad;
      if (q.speed < 0.2) continue;
      const sx = Math.sin(q.yaw);
      const cz = Math.cos(q.yaw);
      const x = q.position.x;
      const z = q.position.z;
      out.push({ id: u.id, kind: 'vehicle', unit: u, points: [{ x: x + sx, z: z + cz }, { x, z }, { x: x - sx, z: z - cz }] });
    }
    if (!g.player.isRiding) out.push({ id: 'you', kind: 'foot', points: [{ x: g.player.position.x, z: g.player.position.z }] });
    return out;
  }

  update(dt: number): void {
    const g = this.game;
    const wire = g.fence?.fence;
    if (!g.fence || !wire) return;
    const touchers = this.touchers();
    for (const e of g.fence.update(dt, touchers)) {
      if (e.type === 'tick') {
        g.fenceAudio.tick(this.energiser(wire.to), g.fenceParams.hearWithin);
        this.ledOn = 0.12;
      } else this.zap(e, touchers.find((t) => t.id === e.id)?.unit ?? null);
    }
    this.ledOn = Math.max(0, this.ledOn - dt);
    this.led?.material.color.setHex(this.ledOn > 0 ? 0xff2a1a : 0x400000);
  }

  /** Something caught the wire: the jolt, the snap, a yelp from whoever is on the quad, a word from a girl who saw, and every girl hears it. */
  zap(e: FenceEvent, unit: FenceUnit | null): void {
    const g = this.game;
    const p = g.fenceParams;
    const where = { x: e.x, y: g.world.groundHeightAt(e.x, e.z) + 0.8, z: e.z };
    g.fenceAudio.zap(where);
    g.notice('zap', where, { key: 'fence', strength: 1 });
    if (unit ? unit === g.boardUnit : e.kind === 'foot') g.dares.zap(); // it got you: Jess's dare
    const hit: FenceGirl[] = [];
    if (unit) {
      unit.vibration.zap(p.zapKick);
      const body = unit.quad.physics.body;
      const v = body.linvel();
      body.setLinvel({ x: v.x * p.zapSlow, y: v.y, z: v.z * p.zapSlow }, true);
      if (unit.quad.rider || (g.player.isRiding && unit.quad.passenger)) g.hud.toast('Ow! That fence is live.', 2);
      for (const c of [g.herAtTheFront(unit.quad), g.herOnBack(unit.quad)]) {
        if (!c) continue;
        hit.push(c);
        c.voice.say('fenceZap', { urgent: true, chance: 1 });
        c.react('flinch', { from: where, strength: 1.2, force: true });
      }
    } else if (e.kind === 'foot') g.hud.toast('Ow! That fence is live.', 2);
    // A girl who is free and nearby (not one of those hit) says something about it.
    const d = (c: FenceGirl): number => Math.hypot(c.root.position.x - e.x, c.root.position.z - e.z);
    const watcher = g.companions.filter((c) => !hit.includes(c) && c.availability().canRemark).sort((a, b) => d(a) - d(b))[0];
    if (watcher && d(watcher) < 40) watcher.voice.say('fenceZapSeen', { chance: 0.7 });
  }
}

// On the feature list (src/features.js): every frame.
export const fenceFeature = defineFeature({
  name: 'updateFence',
  stage: 'farm features: lane',
  needs: [
    'boardUnit', 'companions', 'dares', 'fence', 'fenceAudio', 'fenceParams', 'herAtTheFront', 'herOnBack', 'hud', 'notice', 'player', 'scene', 'units',
    'world',
  ],
  field: 'fenceWatch',
  setup: (game) => {
    if (!isFenceGame(game)) throw new Error('updateFence needs the fence, the vehicles, you and the girls');
    return new FenceWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Electric fence', host.params, FENCE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
