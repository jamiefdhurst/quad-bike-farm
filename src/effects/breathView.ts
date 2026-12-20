import * as THREE from 'three';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS } from './exhaustSmoke.ts';
import { Breath, DEFAULT_BREATH_PARAMS, BREATH_PARAM_RANGES } from './coldBreath.ts';
import type { BreathParams } from './coldBreath.ts';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { stream } from '../core/random.ts';

// Draws breath in the cold (#181): coldBreath.ts says when a puff is due, and the exhaust's cold vapour (exhaustSmoke.ts),
// small, white and short-lived, carries it from her mouth into the wind. One set of points for both girls and you, hidden
// whenever nobody has breathed for a while, so a warm day costs nothing to draw.

const PUFF = { opacity: 0.95, startSize: 0.05, exitSpeed: 0.7, drag: 2.4, buoyancy: 0.15, spread: 0.1, coldGray: 1 };
// Breath is lit brighter than smoke: the game dims it with the daylight (updateWeather), and at the smoke's light a puff against
// frosted ground in the dawn read as a grey smudge darker than the frost behind it, which breath never is.
const LIGHT = 1.35;

const _at = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** A girl as her breath reads her: her face's mouth, her voice, whether she laughs or jogs, and whether she is shown. */
interface BreathingGirl {
  faceParts?: { mouth?: THREE.Mesh } | null;
  voice?: { loudness(): number } | null;
  laughLeft: number;
  jogging: boolean;
  root: THREE.Object3D;
  chance(name: string): () => number; // her own streams (npc/companion.ts): when she breathes out is hers
}

/** What the breath reads of the game: its scene, world, camera, renderer, girls, player, wind and weather. */
interface BreathGame {
  scene: THREE.Object3D;
  seed: number;
  world: { groundHeightAt(x: number, z: number): number };
  camera: THREE.PerspectiveCamera;
  renderer: { getPixelRatio(): number };
  companions: BreathingGirl[];
  player: { velocity: { x: number, z: number }, isRiding: boolean };
  wind: { x: number, z: number };
  weather: { temperature: number };
}

// The girls, you, the wind and the weather are read only in update, as they were before it was TypeScript, so they aren't asked for here.
const isBreathGame = (g: object): g is BreathGame => ['scene', 'world', 'camera', 'renderer'].every((n) => n in g);

/** One girl this step: who, her mouth's mesh on her Head bone (face.js), her voice's loudness, laughing, jogging and shown. */
interface GirlBreath { who: object; mouth?: THREE.Mesh; loudness: number; laughing: boolean; jogging: boolean; shown: boolean; chance: () => number }

export class BreathView {
  declare g: BreathGame;
  declare p: BreathParams;
  declare smoke: ExhaustSmoke;
  declare material: THREE.ShaderMaterial;
  declare girls: Map<object, Breath>;
  declare yours: Breath;
  declare quiet: number;

  /** `g` the game: its scene, world, camera, renderer, girls, player, wind and weather. */
  constructor(g: BreathGame) {
    this.g = g;
    this.p = { ...DEFAULT_BREATH_PARAMS };
    this.smoke = new ExhaustSmoke(g.scene, (x, z) => g.world.groundHeightAt(x, z), { ...DEFAULT_SMOKE_PARAMS, ...PUFF }, stream(g.seed, 'breathPuffs'));
    this.material = this.smoke.material;
    this.material.uniforms.uLight.value.setScalar(LIGHT);
    this.girls = new Map(); // girl -> Breath
    this.yours = new Breath(this.p, stream(g.seed, 'yourBreath'));
    this.quiet = Infinity; // s since anyone breathed
    this.smoke.points.visible = false;
    this.setViewport(window.innerHeight * g.renderer.getPixelRatio(), g.camera.fov);
  }

  setViewport(heightPx: number, fovDeg: number): void {
    this.smoke.setViewport(heightPx, fovDeg);
  }

  /** One frame: a puff from a girl's mouth when she talks, laughs or pants on a cold day, and yours now and then. */
  update(dt: number): void {
    const g = this.g;
    const v = g.player.velocity;
    this.step(dt, {
      girls: g.companions.map((c) => ({ who: c, mouth: c.faceParts?.mouth, loudness: c.voice?.loudness() ?? 0, laughing: c.laughLeft > 0, jogging: c.jogging, shown: c.root.visible, chance: c.chance('breath') })),
      camera: g.camera,
      you: { speed: Math.hypot(v.x, v.z), onFoot: !g.player.isRiding },
      wind: { x: g.wind.x, z: g.wind.z },
      temperature: g.weather.temperature,
    });
  }

  /**
   * `girls`: [{ who, mouth (her mouth's mesh on her Head bone, face.js), loudness, laughing, jogging, shown }];
   * `camera` for your own breath, `you` { speed, onFoot }; `wind` { x, z } in m/s; `temperature` the air's in °C.
   */
  step(dt: number, { girls, camera, you, wind, temperature }: {
    girls: readonly GirlBreath[], camera?: THREE.Object3D | null, you: { speed: number, onFoot: boolean }, wind: { x: number, z: number }, temperature: number,
  }): void {
    const p = this.p;
    const s = this.smoke.params;
    Object.assign(s, { windX: wind.x, windZ: wind.z, endSize: p.puffSize, lifeMin: p.puffLife * 0.7, lifeMax: p.puffLife * 1.3 });
    this.quiet += dt;
    for (const g of girls) {
      let b = this.girls.get(g.who);
      if (!b) this.girls.set(g.who, (b = new Breath(p, g.chance)));
      const k = b.girl(dt, { temperature, loudness: g.loudness, laughing: g.laughing, jogging: g.jogging });
      if (!k || !g.shown || !g.mouth) continue;
      const sphere = g.mouth.geometry.boundingSphere;
      // (Her mouth's bounds are worked out when her face is made: JavaScript threw on a missing one here, and this throws the same, naming it.)
      if (!sphere) throw new TypeError('a girl\'s mouth has no bounds to breathe from');
      const c = sphere.center;
      g.mouth.localToWorld(_at.copy(c));
      g.mouth.localToWorld(_ahead.copy(c).add(_dir.set(0, -0.2, 1))); // out of her mouth and a little down, as a breath goes
      this.puff(_at, _dir.subVectors(_ahead, _at).normalize(), k);
    }
    const k = this.yours.you(dt, { temperature, speed: you.speed, onFoot: you.onFoot });
    if (k && camera) {
      // Just under your nose in the camera's own frame, so it rises in from the bottom edge of the view and drifts off,
      // however far you look up or down: seen at the edge, never in your face.
      camera.localToWorld(_at.set(0, -0.16, -0.22));
      this.puff(_at, _dir.set(0, -0.3, -1).normalize().applyQuaternion(camera.getWorldQuaternion(_q)), k);
    }
    const awake = this.quiet < p.puffLife * 1.5;
    this.smoke.points.visible = awake;
    if (awake) this.smoke.simulate(dt);
  }

  puff(at: THREE.Vector3, dir: THREE.Vector3, strength: number): void {
    this.smoke.breath(at, dir, strength);
    this.quiet = 0;
  }
}

// On the feature list (src/features.ts, #1890): every frame, after the colour in the girls' faces. It is `game.breathView`, which the weather
// dims with the daylight and a resize fits to the window.
export const breathFeature = defineFeature({
  name: 'updateBreath',
  stage: 'girls: village',
  tier: 'every',
  why: 'moves',
  needs: ['camera', 'companions', 'player', 'renderer', 'scene', 'seed', 'weather', 'wind', 'world'],
  field: 'breathView',
  tuning: (view) => [tuningGroup(TUNE.girlsDo, 'Breath in the cold', view.p, BREATH_PARAM_RANGES)],
  setup: (game: object): BreathView => {
    if (!isBreathGame(game)) throw new Error('updateBreath needs the scene, the world, the camera and the renderer');
    return new BreathView(game);
  },
  update: (view, frame) => view.update(frame.dt),
});
