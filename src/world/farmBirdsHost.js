// The farm's birds in the running game (#124): the dawn chorus from the hedges and their trees round you, rooks going over at dusk, and the
// barn's swallows on a warm day and bats as the light goes (#1246), the owls and a vixen's scream at night (#1248), someone else's tractor working a far field and an aeroplane over (#1247), from the schedule in world/farmBirds.js, played through the wildlife's panner (audio/farmBirdsAudio.ts); and the debug side's pheasant flush, the
// pheasant being a farm bird too (world/wildlife.js has its rules, world/wildlifeFeature.ts its notice for the girls).

import { FarmBirds, BarnBirds, NightBirds, birdsDue, barnBirdsDue, nightDue, nightNotice, songSpots, DEFAULT_FARM_BIRD_PARAMS, FARM_BIRD_PARAM_RANGES } from './farmBirds.js';
import { FarSounds, farSoundsDue, farmBox, DEFAULT_FAR_SOUND_PARAMS, FAR_SOUND_PARAM_RANGES } from './farmBirds.js';
import { OUTLINE_PLAN, fromPlan } from './layout.js';
import { FarmBirdsAudio } from '../audio/farmBirdsAudio.ts';
import { FarSoundsAudio } from '../audio/farSoundsAudio.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';

export class FarmBirdsHost {
  /** After `setUpWildlife` has made `game.wildlifeAudio`. */
  constructor(game) {
    this.game = game;
    const f = game.world.fields;
    const L = game.world.layout;
    this.params = { ...DEFAULT_FARM_BIRD_PARAMS };
    const trees = [...(L.hill?.hedgeOaks ?? []), ...L.fieldLandmarks.flatMap((l) => l.trees ?? [])];
    this.birds = new FarmBirds({ spots: songSpots(f.hedges, f.inGap, trees), params: this.params, random: createRandom(game.seed ^ 0xb12d5) });
    this.barn = new BarnBirds({ layout: L, params: this.params, random: createRandom(game.seed ^ 0xba7b1) });
    this.night = new NightBirds({
      trees: trees.map(([x, z]) => ({ x, z })),
      hedgeSpots: songSpots(f.hedges, f.inGap),
      params: this.params,
      random: createRandom(game.seed ^ 0x0e1f0),
    });
    this.audio = new FarmBirdsAudio(game.wildlifeAudio, this.params);
    this.farParams = { ...DEFAULT_FAR_SOUND_PARAMS };
    this.far = new FarSounds({ box: farmBox(OUTLINE_PLAN.map(fromPlan)), params: this.farParams, random: createRandom(game.seed ^ 0xfa70f) });
    this.farAudio = new FarSoundsAudio(game.audioHub, this.farParams);
  }

  /** Every frame: which birds are due at this hour, season and rain, and the ones that start now played from where they are. */
  update(dt) {
    const g = this.game;
    const cam = g.camera.position;
    const due = birdsDue(g.daylight.hour, g.daylight.p, { month: g.date.month, rain: g.weather.rain });
    const groundAt = (x, z) => g.world.groundHeightAt(x, z);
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
  forceFar(kind) {
    return this.far.force(kind);
  }

  /** The far tractor and the aeroplane, now or next, for the panel and the console. */
  describeFar() {
    return this.far.describe();
  }

  /**
   * The debug panel's and console's: start the dawn chorus round you ('chorus'), send rooks over ('rooks'), or start swallows ('swallows') or bats
   * ('bats') round the barn for a minute and a half, owls calling round you for as long ('owls'), or a vixen screaming from a hedge near you ('fox'),
   * whatever the hour. False for anything else.
   */
  force(kind, near) {
    return this.birds.force(kind) || this.barn.force(kind) || this.night.force(kind, near);
  }

  /** What is due and how many are singing, for the panel and the console. */
  describe() {
    return `${this.birds.describe()}; ${this.barn.describe()}; ${this.night.describe()}`;
  }

  /** The debug panel's and console's flush: the pheasant nearest you bursts out as if you had walked up to it. */
  flushPheasant() {
    const g = this.game;
    const p = g.player.position;
    const e = g.pheasants?.flush(p.x, p.z);
    if (e) g.wildlifeWatch.firePheasant(e);
    return !!e;
  }
}

// On the feature list (src/features.js, #1890): every frame, after the wildlife.
export const farmBirdsFeature = defineFeature({
  name: 'updateFarmBirds',
  stage: 'farm features: lane',
  needs: ['audioHub', 'camera', 'date', 'daylight', 'notice', 'pheasants', 'player', 'seed', 'weather', 'wildlifeAudio', 'wildlifeWatch', 'world'],
  field: 'farmBirdsHost',
  tuning: (host) => [tuningGroup(TUNE.world, 'Farm birds', host.params, FARM_BIRD_PARAM_RANGES), tuningGroup(TUNE.world, 'Far sounds', host.farParams, FAR_SOUND_PARAM_RANGES)],
  setup: (game) => new FarmBirdsHost(game),
  update: (host, frame) => host.update(frame.dt),
});
