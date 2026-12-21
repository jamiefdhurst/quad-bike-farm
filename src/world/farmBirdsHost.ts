// The farm's birds in the running game (#124): the dawn chorus from the hedges and their trees round you, rooks going over at dusk, and the
// barn's swallows on a warm day and bats as the light goes (#1246), the owls and a vixen's scream at night (#1248), someone else's tractor working a far field and an aeroplane over (#1247), from the schedule in world/farmBirds.js, played through the wildlife's panner (audio/farmBirdsAudio.ts); and the debug side's pheasant flush, the
// pheasant being a farm bird too (world/wildlife.ts has its rules, world/wildlifeFeature.ts its notice for the girls).

import { FarmBirds, BarnBirds, NightBirds, birdsDue, barnBirdsDue, nightDue, nightNotice, songSpots, DEFAULT_FARM_BIRD_PARAMS, FARM_BIRD_PARAM_RANGES } from './farmBirds.ts';
import { FarSounds, farSoundsDue, farmBox, DEFAULT_FAR_SOUND_PARAMS, FAR_SOUND_PARAM_RANGES } from './farmBirds.ts';
import { OUTLINE_PLAN, fromPlan } from './layout.ts';
import { FarmBirdsAudio } from '../audio/farmBirdsAudio.ts';
import { FarSoundsAudio } from '../audio/farSoundsAudio.ts';
import { TUNE } from '../core/tuning.ts';
import { stream } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import type { BirdHedge, FarmBirdParams, FarSoundParams } from './farmBirds.ts';
import type { BarnLayout } from './barn.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import type { WildlifeAudio } from '../audio/wildlifeAudio.ts';
import type { PheasantEvent } from './wildlifeFeature.ts';

type XZ = { x: number, z: number };
type At = { x: number, y: number, z: number };

/** The game as the farm's birds read it. */
interface FarmBirdsGame {
  audioHub: SoundHub;
  camera: { position: XZ };
  date: { month: number };
  daylight: { hour: number, p: { sunrise: number, sunset: number } };
  notice(kind: string, at: At, o: { key: string, strength?: number }): void;
  pheasants?: { flush(x: number, z: number): PheasantEvent | null | undefined } | null;
  player: { position: XZ };
  seed: number;
  weather: { rain: number, snow: number, peak: number };
  wildlifeAudio: WildlifeAudio;
  wildlifeWatch: { firePheasant(e: PheasantEvent): void };
  world: {
    fields: { hedges: BirdHedge[], inGap(h: BirdHedge, s: number): boolean };
    layout: BarnLayout & { hill?: { hedgeOaks?: number[][] | null } | null, fieldLandmarks: Array<{ trees?: number[][] | null }> };
    groundHeightAt(x: number, z: number): number;
  };
}
const isFarmBirdsGame = (g: object): g is FarmBirdsGame =>
  ['audioHub', 'camera', 'date', 'daylight', 'notice', 'pheasants', 'player', 'seed', 'weather', 'wildlifeAudio', 'wildlifeWatch', 'world'].every((n) => n in g);

export class FarmBirdsHost {
  declare game: FarmBirdsGame;
  declare params: FarmBirdParams;
  declare birds: FarmBirds;
  declare barn: BarnBirds;
  declare night: NightBirds;
  declare audio: FarmBirdsAudio;
  declare farParams: FarSoundParams;
  declare far: FarSounds;
  declare farAudio: FarSoundsAudio;

  /** After `setUpWildlife` has made `game.wildlifeAudio`. */
  constructor(game: object) {
    if (!isFarmBirdsGame(game)) throw new Error('the farm\'s birds need the world, the day, the weather, the wildlife\'s sound and you');
    this.game = game;
    const f = game.world.fields;
    const L = game.world.layout;
    this.params = { ...DEFAULT_FARM_BIRD_PARAMS };
    const trees = [...(L.hill?.hedgeOaks ?? []), ...L.fieldLandmarks.flatMap((l) => l.trees ?? [])];
    this.birds = new FarmBirds({ spots: songSpots(f.hedges, f.inGap, trees), params: this.params, random: stream(game.seed, 'farmBirds') });
    this.barn = new BarnBirds({ layout: L, params: this.params, random: stream(game.seed, 'barnBirds') });
    this.night = new NightBirds({
      trees: trees.map(([x, z]) => ({ x, z })),
      hedgeSpots: songSpots(f.hedges, f.inGap),
      params: this.params,
      random: stream(game.seed, 'nightBirds'),
    });
    this.audio = new FarmBirdsAudio(game.wildlifeAudio, this.params);
    this.farParams = { ...DEFAULT_FAR_SOUND_PARAMS };
    this.far = new FarSounds({ box: farmBox(OUTLINE_PLAN.map((p: number[]) => fromPlan([p[0], p[1]]))), params: this.farParams, random: stream(game.seed, 'farSounds') });
    this.farAudio = new FarSoundsAudio(game.audioHub, stream(game.seed, 'farSoundCalls'), this.farParams);
  }

  /** Every frame: which birds are due at this hour, season and rain, and the ones that start now played from where they are. */
  update(dt: number): void {
    const g = this.game;
    const cam = g.camera.position;
    const due = birdsDue(g.daylight.hour, g.daylight.p, { month: g.date.month, rain: g.weather.rain });
    const groundAt = (x: number, z: number): number => g.world.groundHeightAt(x, z);
    for (const e of this.birds.update(dt, due, { x: cam.x, z: cam.z })) this.audio.play(e, groundAt);
    // The barn's by the day's warmest, so a warm day has its swallows from mid-morning however cool the morning was.
    const barnDue = barnBirdsDue(g.daylight.hour, g.daylight.p, { month: g.date.month, rain: g.weather.rain, warmest: g.weather.peak }, this.params.swallowWarm);
    for (const e of this.barn.update(dt, barnDue, { x: cam.x, z: cam.z })) this.audio.play(e, groundAt);
    const night = nightDue(g.daylight.hour, g.daylight.p, { rain: g.weather.rain });
    for (const e of this.night.update(dt, night, { x: cam.x, z: cam.z })) {
      this.audio.play(e, groundAt);
      // A vixen's scream is a notice where she is, which NOTICE_REACTIONS turns into a flinch for a girl near enough.
      const n = nightNotice(e, this.params.foxVolume, groundAt);
      if (n) g.notice(n.kind, n.at, n.opts);
    }
    const farDue = farSoundsDue(g.daylight.hour, g.daylight.p, { rain: g.weather.rain, snow: g.weather.snow });
    for (const e of this.far.update(dt, farDue, { x: cam.x, z: cam.z })) this.farAudio.play(e, groundAt);
    this.farAudio.update();
  }

  /** The debug panel's and console's: send someone's tractor out to work a far field ('tractor') or an aeroplane over ('plane'), whatever the hour. */
  forceFar(kind: string): boolean {
    return this.far.force(kind);
  }

  /** The far tractor and the aeroplane, now or next, for the panel and the console. */
  describeFar(): string {
    return this.far.describe();
  }

  /**
   * The debug panel's and console's: start the dawn chorus round you ('chorus'), send rooks over ('rooks'), or start swallows ('swallows') or bats
   * ('bats') round the barn for a minute and a half, owls calling round you for as long ('owls'), or a vixen screaming from a hedge near you ('fox'),
   * whatever the hour. False for anything else.
   */
  force(kind: unknown, near?: XZ | null): boolean {
    return this.birds.force(kind) || this.barn.force(kind) || this.night.force(kind, near);
  }

  /** What is due and how many are singing, for the panel and the console. */
  describe(): string {
    return `${this.birds.describe()}; ${this.barn.describe()}; ${this.night.describe()}`;
  }

  /** The debug panel's and console's flush: the pheasant nearest you bursts out as if you had walked up to it. */
  flushPheasant(): boolean {
    const g = this.game;
    const p = g.player.position;
    const e = g.pheasants?.flush(p.x, p.z);
    if (e) g.wildlifeWatch.firePheasant(e);
    return !!e;
  }
}

// On the feature list (src/features.ts, #1890): every frame, after the wildlife.
export const farmBirdsFeature = defineFeature({
  name: 'updateFarmBirds',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'sound',
  needs: ['audioHub', 'camera', 'date', 'daylight', 'notice', 'pheasants', 'player', 'seed', 'weather', 'wildlifeAudio', 'wildlifeWatch', 'world'],
  field: 'farmBirdsHost',
  setup: (game) => new FarmBirdsHost(game),
  tuning: (host) => [tuningGroup(TUNE.world, 'Farm birds', host.params, FARM_BIRD_PARAM_RANGES), tuningGroup(TUNE.world, 'Far sounds', host.farParams, FAR_SOUND_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
