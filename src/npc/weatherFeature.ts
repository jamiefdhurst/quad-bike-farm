// The weather on the farm each frame (#1890, from game.ts): the snow laid over it, the girls' remark when the stream comes up or goes down or
// you come by a frozen pond (waterRemarks.js, #248), the wind, the rain and the snow falling, leaves coming down, the storm, the rain heard on
// the barn's tin, its bulb, and the smoke, steam, dust, mud and haze that are drawn in their own fixed light dimmed with the daylight, or they
// would glow at night. Here in npc, as the remark is the girls'. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { stream } from '../core/random.ts';
import { waterRemark, POND_REMARK_REACH } from './waterRemarks.ts';
import { barnLampShare, lightBarn } from '../world/barn.ts';
import type { BarnData, DEFAULT_BARN_PARAMS } from '../world/barn.ts';
import type { AirGirl, Point } from '../effects/airGame.ts';

const BARN_BULB = 45; // candela of the bulb in the barn (raised from 30 with the strip lights in every bay), scaled by how far in you are and how gloomy the day is

interface Shade { clone(): Shade; copy(v: Shade): Shade; multiplyScalar(s: number): Shade }
/** A material drawn in its own light: its light (or colour) uniform, and that uniform's value in daylight, kept the first time it is dimmed. */
interface LitMaterial { uniforms?: Record<string, { value: Shade } | undefined>; userData: { baseLight?: Shade } }
interface Tinted { color: { setHex(hex: number): { multiplyScalar(s: number): unknown } } }
interface WindXZ { x: number; z: number }

/** The yard's loose tin for the sound (#1408): where it is and the gust now, or null with no barn. */
const tinNow = (at: { x: number, y: number, z: number } | null, gust: number): { at: { x: number, y: number, z: number }, gust: number } | null => (at ? { at, gust } : null);
interface Smoke { material?: LitMaterial; params: { windX: number, windZ: number }; darkness: number }
interface WeatherUnit {
  smoke: Smoke;
  steam?: { material?: LitMaterial };
  heatSteam?: { material?: LitMaterial };
  dustCloud?: { material?: LitMaterial, wind: WindXZ };
  mud?: { spray?: { material?: LitMaterial } };
}
interface Falling { wind: WindXZ; update(dt: number, camera: object, amount: number, scale: number, covered: (x: number, z: number) => unknown): void }
interface Bulb { material: Tinted; userData: { lit?: number } }
interface Lamp { intensity: number }
interface Barn {
  lights?: Lamp[];
  light?: Lamp;
  light2?: Lamp;
  shadowLamps?: Array<Lamp & { shadow: { autoUpdate: boolean } }> | null;
  bulbs?: (Bulb | undefined)[];
  bulb?: Bulb;
  bulb2?: Bulb;
}
interface WeatherWorld {
  streamEvent: 'up' | 'down' | null;
  pondIce?: { frozenNear(x: number, z: number, reach: number): unknown };
  indoor(x: number, z: number): number;
  covered(x: number, z: number): unknown;
  inBarn(x: number, z: number): boolean;
  barnParams: typeof DEFAULT_BARN_PARAMS;
  yardHeard(x: number, z: number, indoor: number): unknown;
  moorHeard(x: number, z: number, date: object, darkness: number): unknown;
  tapHeard(x: number, z: number, indoor: number): unknown;
  yardTinAt(): { x: number, y: number, z: number } | null;
  props?: { barn?: Barn };
  sky: { hemi: { intensity: number } };
  layout: { barn: BarnData };
}
interface WeatherGame {
  weather: { rain: number, snow: number, wind: number, warmth: number };
  weatherHost: { updateSnowCoat(dt: number): void, updateWind(dt: number): void };
  world: WeatherWorld;
  camera: { position: Point };
  companions: AirGirl[];
  wind: WindXZ & { gust: number };
  rain: Falling & { lines?: { material?: Tinted } };
  snow: Falling & { points?: { material?: Tinted } };
  audioHub: {
    setRain(rain: number, indoor: number, barn: object, yard: unknown, wind: number, moor: unknown, tap: unknown, tin: unknown): void;
    room?: { inside(x: number, z: number): boolean, params: object, listenerIn: boolean };
  };
  date: object;
  daylight: { darkness: number, p: { nightLight: number }, sun: { light: number } };
  generator: { powered: boolean };
  shedView?: { setLamps(on: boolean): void };
  bonfireView?: { smoke: { material?: LitMaterial } };
  hutHost?: { view?: { smoke: { material?: LitMaterial } } };
  generatorSmoke?: { material?: LitMaterial };
  breathView?: { material?: LitMaterial };
  trafficHost?: { road?: { smoke?: Smoke } };
  units: WeatherUnit[];
  hazeHost?: { layer?: { blobs: { sprite: { material: Tinted } }[] } };
  barnFumesHost?: { layer?: { blobs: { sprite: { material: Tinted } }[] } };
  mistHost?: { layer?: { blobs: { sprite: { material: Tinted } }[] } };
  seed: number;
  updateLeafFall(dt: number): void;
  updateStorm(dt: number, indoor: number): void;
}
// The generator, the shed, the bonfire, the hut, the lane and the layers of air are made later in the load than the list is set up, or as the
// day goes on (each is read only in update), so they aren't asked for.
const isWeatherGame = (g: object): g is WeatherGame =>
  ['weather', 'weatherHost', 'world', 'camera', 'companions', 'wind', 'rain', 'snow', 'audioHub', 'date', 'daylight', 'units', 'seed', 'updateLeafFall', 'updateStorm']
    .every((n) => n in g);

export class WeatherFrame {
  game: WeatherGame;
  /** who remarks on the stream or the pond, when more than one is near */
  random: () => number;
  /** whether the barn's bulb was last drawn lit */
  bulbLit: boolean | undefined = undefined;

  constructor(game: WeatherGame) {
    this.game = game;
    this.random = stream(game.seed, 'weatherTalk');
  }

  update(dt: number): void {
    const game = this.game;
    const w = game.weather;
    game.weatherHost.updateSnowCoat(dt);
    // The stream came up or went back down, or you have come by a pond frozen over (waterRemarks.js, #248): whoever is stood about near you
    // says so. At a frozen pond the stream's lines aren't said.
    const remark = waterRemark(game.world.streamEvent, game.world.pondIce?.frozenNear(game.camera.position.x, game.camera.position.z, POND_REMARK_REACH) ?? null);
    if (remark) {
      const near = game.companions.filter((c) => c.availability().canRemark && c.root.position.distanceTo(game.camera.position) < 40);
      near[Math.floor(this.random() * near.length)]?.voice.say(remark, { chance: 0.85 });
    }
    const cam = game.camera.position;
    const world = game.world;
    // The barn: no rain under its roof, the drumming of it on the tin, a dimmer light inside with the bulb on, and a room's echo.
    const indoor = world.indoor(cam.x, cam.z);
    game.weatherHost.updateWind(dt);
    const wind = game.wind;
    game.rain.wind = { x: wind.x, z: wind.z };
    game.snow.wind = { x: wind.x, z: wind.z };
    game.rain.update(dt, game.camera, w.rain, 1, (x, z) => world.covered(x, z));
    game.snow.update(dt, game.camera, w.snow, 1, (x, z) => world.covered(x, z));
    game.updateLeafFall(dt);
    game.audioHub.setRain(w.rain, indoor, world.barnParams, world.yardHeard(cam.x, cam.z, indoor), w.wind, world.moorHeard(cam.x, cam.z, game.date, game.daylight.darkness), world.tapHeard(cam.x, cam.z, indoor), tinNow(world.yardTinAt(), wind.gust)); // the yard's tin and tap (#817, #1408), the Moor's wind and birds (#821)
    game.updateStorm(dt, indoor);
    game.audioHub.room ??= { inside: (x, z) => world.inBarn(x, z), params: world.barnParams, listenerIn: false };
    game.audioHub.room.listenerIn = world.inBarn(cam.x, cam.z);
    const barn = world.props?.barn;
    if (barn) {
      world.sky.hemi.intensity *= 1 - 0.55 * indoor;
      const gloom = Math.min(1, 1.3 - w.warmth * 0.9);
      // After dark the bulb is left on, so the barn glows from outside too.
      const dark = game.daylight?.darkness ?? 0;
      // The bulb and the light work off the generator (items/generator.ts): with it off the barn is as dark as the day makes it.
      const lit = game.generator.powered;
      const lamps = barn.lights ?? [barn.light, barn.light2].filter((l) => !!l); // however many hang in it, they share what two bulbs gave
      const level = lit ? barnLampShare(BARN_BULB, lamps.length) * Math.max(indoor * gloom, dark > 0.5 ? 0.8 : 0) : 0;
      lightBarn(barn, lamps, level, Math.hypot(cam.x - world.layout.barn.x, cam.z - world.layout.barn.z), world.barnParams); // and its lamp's shadows near (#465)
      if (this.bulbLit !== lit) {
        this.bulbLit = lit;
        for (const b of barn.bulbs ?? [barn.bulb, barn.bulb2]) b?.material.color.setHex(lit ? (b.userData.lit ?? 0xfff1c9) : 0x5d5c55); game.shedView?.setLamps(lit); // (and the inspection pit's lamps)
      }
    }
    // Smoke, steam, dust and mud are drawn with their own fixed light, so they're dimmed with the daylight or they'd glow at night.
    const light = game.daylight ? game.daylight.p.nightLight + (1 - game.daylight.p.nightLight) * game.daylight.sun.light : 1;
    const dim = (m: LitMaterial | undefined, name: string): void => {
      const u = m?.uniforms?.[name];
      if (!m || !u) return;
      m.userData.baseLight ??= u.value.clone();
      u.value.copy(m.userData.baseLight).multiplyScalar(light);
    };
    dim(game.bonfireView?.smoke.material, 'uLight');
    dim(game.hutHost?.view?.smoke.material, 'uLight');
    dim(game.generatorSmoke?.material, 'uLight');
    dim(game.breathView?.material, 'uLight');
    const tunerSmoke = game.trafficHost?.road?.smoke; // the rolling road tuner's Crag (#1507)
    dim(tunerSmoke?.material, 'uLight');
    if (tunerSmoke) Object.assign(tunerSmoke.params, { windX: wind.x, windZ: wind.z });
    for (const unit of game.units) {
      for (const fx of [unit.smoke, unit.steam, unit.heatSteam]) dim(fx?.material, 'uLight');
      dim(unit.dustCloud?.material, 'uLight');
      dim(unit.mud?.spray?.material, 'uLight');
      const s = unit.smoke.params;
      s.windX = wind.x;
      s.windZ = wind.z;
      if (unit.dustCloud) unit.dustCloud.wind = { x: wind.x, z: wind.z };
      // A pop's flash from the pipe shows in poor light: none on a sunny day, plenty under heavy cloud.
      unit.smoke.darkness = Math.max(0, Math.min(1, 1 - w.warmth * 1.3));
    }
    const tint = (m: Tinted | undefined, hex: number): unknown => m?.color.setHex(hex).multiplyScalar(light);
    for (const layer of [game.hazeHost?.layer, game.barnFumesHost?.layer, game.mistHost?.layer]) for (const b of layer?.blobs ?? []) tint(b.sprite.material, 0xaeb9c8);
    tint(game.rain.lines?.material, 0xc4ccd2);
    tint(game.snow.points?.material, 0xf2f5f8);
  }
}

// On the feature list (src/features.ts): every frame, after the world's own update.
export const weatherFeature = defineFeature({
  name: 'updateWeather',
  stage: 'world, weather and effects: weather',
  tier: 'every',
  why: 'moves',
  needs: [
    'audioHub', 'barnFumesHost', 'bonfireView', 'breathView', 'camera', 'companions', 'date', 'daylight', 'generator', 'generatorSmoke', 'hazeHost',
    'hutHost', 'mistHost', 'rain', 'seed', 'shedView', 'snow', 'trafficHost', 'units', 'updateLeafFall', 'updateStorm', 'weather', 'weatherHost',
    'wind', 'world',
  ],
  setup: (game) => {
    if (!isWeatherGame(game)) throw new Error('updateWeather needs the weather, its host, the world, the camera, the girls, the sound and the vehicles');
    return new WeatherFrame(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
