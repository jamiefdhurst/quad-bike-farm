import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { smokeSenseFeature } from '../src/npc/smokeSenseFeature.ts';
import { dustCloudsFeature } from '../src/world/dustCloudsFeature.ts';
import { hazeFeature } from '../src/world/hazeFeature.ts';
import { mistFeature } from '../src/world/mistFeature.ts';
import { barnFumesFeature } from '../src/world/barnFumesFeature.ts';
import { muddinessFeature } from '../src/npc/muddinessFeature.ts';
import { soakingFeature } from '../src/npc/soakingFeature.ts';
import { complexionFeature } from '../src/npc/complexionFeature.ts';
import { lensFeature } from '../src/effects/lensFeature.ts';
import { screenRainFeature } from '../src/effects/screenRainFeature.ts';
import { cabMistFeature } from '../src/effects/cabMistFeature.ts';
import { daylightFeature } from '../src/world/daylightFeature.ts';
import { weatherFeature } from '../src/npc/weatherFeature.ts';
import { riverSoundFeature } from '../src/world/riverSoundFeature.ts';
import { pitSoundFeature } from '../src/world/pitSoundFeature.ts';
import { woodsSoundFeature } from '../src/world/woodsSoundFeature.ts';
import { createSoak, DEFAULT_SOAK_PARAMS } from '../src/npc/soaking.ts';
import { createComplexion, DEFAULT_COMPLEXION_PARAMS } from '../src/npc/complexion.ts';
import { createMuddiness, DEFAULT_MUDDY_PARAMS } from '../src/npc/muddiness.ts';
import { createLens, DEFAULT_LENS_PARAMS } from '../src/effects/lensMud.ts';
import { createCabMist, CabMistTalk, DEFAULT_CAB_MIST_PARAMS } from '../src/effects/cabMist.ts';
import { createRandom } from '../src/core/random.ts';

// The layers of air draw their blobs on a canvas, which the tests have none of: what a layer draws is its own.
vi.mock('../src/effects/hazeLayer.ts', () => ({
  HazeLayer: class {
    blobs = [{ sprite: {} }];
    update = vi.fn();
  },
}));

let breathFeature;
beforeAll(async () => {
  globalThis.window ??= { innerHeight: 700 }; // the breath's points are sized to the window
  ({ breathFeature } = await import('../src/effects/breathView.ts'));
});

// The weather on you and the air as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic each drives
// (how a haze builds, how soaked a girl gets, how the rain runs on glass) has its own tests; these check what the feature does with it.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as these features see her: `state` is what her fsm says she is doing. */
const girl = (id, { state = 'idle', x = 0, z = 0, ...more } = {}) => ({
  character: { id },
  fsm: { is: (...s) => s.includes(state) },
  root: { position: at(x, z) },
  voice: { say: vi.fn() },
  availability: () => ({ free: true, canRemark: true }),
  react: vi.fn(() => true),
  waveOff: vi.fn(),
  recall: vi.fn(),
  quad: null,
  ...more,
});
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null) => ({ dt, ridden, input: {}, auto: true });
const engine = (more = {}) => ({ isRunning: true, throttle: 0, temperature: 60, params: { strokes: 4 }, setIgnition: vi.fn(), ...more });
const quad = (x, z = 0, more = {}) => ({
  position: at(x, z), yaw: 0, speed: 0, forwardSpeed: 0, dust: 0, dustIn: 0, engine: engine(), physics: { wheelInfo: [{ puddle: 0 }], wheelMud: [0] }, ...more,
});
const smokeWind = (windX = 0, windZ = 0) => ({ smoke: { params: { windX, windZ } } });
const groundWorld = (layout) => ({ layout, groundHeightAt: () => 0, heightAt: () => 0, inBarn: () => false });

describe('two-stroke smoke (updateSmokeSense)', () => {
  it('has Amy turn away and cough, or wave it off when she can\'t turn, and Jess love it', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const unit = { id: 'red', ...smokeWind(1, 0), quad: quad(2) };
    const h = smokeSenseFeature.setup(standInGame(smokeSenseFeature, { companions: [amy, jess], girlUnits: [unit] }));
    expect(smokeSenseFeature.tuning(h).map((t) => t.name)).toEqual(['Two-stroke smoke']);
    h.sense.update = () => [{ type: 'cough', girl: 'amy', spec: 'red' }, { type: 'love', girl: 'jess', spec: 'red' }];
    smokeSenseFeature.update(h, frame());
    expect(amy.react).toHaveBeenCalledWith('turnAway', { from: unit.quad.position });
    expect(amy.waveOff).not.toHaveBeenCalled();
    expect(said(amy)).toEqual(['smokeCough']);
    expect(said(jess)).toEqual(['smokeLove']);
    amy.react.mockReturnValue(false);
    smokeSenseFeature.update(h, frame());
    expect(amy.waveOff).toHaveBeenCalledWith(h.sense.p.waveFor);
  });
});

describe('dust clouds (updateDustClouds)', () => {
  it('has a quad close behind another breathe its dust, and none at all when nobody raises any', () => {
    const lead = { quad: quad(0, 0, { dust: 1 }) };
    const behind = { quad: quad(0, -3) }; // a quad's forward is +z, so its cloud trails towards -z
    const game = standInGame(dustCloudsFeature, { units: [lead, behind], world: { dustParams: { cloudLength: 16, cloudWidth: 1.4, cloudSpread: 0.12 } } });
    const h = dustCloudsFeature.setup(game);
    dustCloudsFeature.update(h, frame());
    expect(behind.quad.dustIn).toBeGreaterThan(0);
    expect(lead.quad.dustIn).toBe(0);
    lead.quad.dust = 0;
    dustCloudsFeature.update(h, frame());
    expect(behind.quad.dustIn).toBe(0);
  });
});

describe('the yard\'s haze (updateHaze)', () => {
  it('has a girl in it turn from the wind and cough, and keeps its layer on the game for the weather to dim', () => {
    const amy = girl('amy', { x: 1 });
    const yard = { x: 0, z: 0, radius: 12 };
    const h = hazeFeature.setup(standInGame(hazeFeature, {
      companions: [amy], girlUnits: [smokeWind(2, 0)], units: [{ quad: quad(0) }], weather: { wind: 0.5, rain: 0 }, world: groundWorld({ yard }),
      scene: new THREE.Scene(), seed: 1,
    }));
    expect(hazeFeature.field).toBe('hazeHost');
    expect(h.layer.blobs.length).toBeGreaterThan(0);
    expect(hazeFeature.tuning(h).map((t) => t.name)).toEqual(['Yard haze']);
    h.haze.update = () => [{ type: 'cough', girl: 'amy' }];
    hazeFeature.update(h, frame());
    expect(amy.react).toHaveBeenCalledWith('turnAway', { from: { x: 1 - 5, z: 0 } }); // upwind of her, where it comes from
    expect(said(amy)).toEqual(['hazeCough']);
  });
});

describe('the mist and the rainbow (updateMist)', () => {
  it('eases the mist to a level the console holds it at, and draws the rainbow at its strength', () => {
    const hollow = { x: 0, z: 0, rx: 30, rz: 20 };
    const h = mistFeature.setup(standInGame(mistFeature, {
      weather: { temperature: 12, wet: 0, wind: 1, rain: 0, snow: 0, baseSky: { sunIntensity: 1.25 } },
      daylight: { hour: 14, p: { sunrise: 7 }, sun: { light: 1, elevation: 0.5, dir: new THREE.Vector3(0, 1, 0) } },
      girlUnits: [smokeWind()], camera: new THREE.PerspectiveCamera(), world: groundWorld({ stubbleFields: { north: { hollow } } }),
      scene: new THREE.Scene(), seed: 1,
    }));
    expect(mistFeature.field).toBe('mistHost');
    expect(mistFeature.tuning(h).map((t) => t.name)).toEqual(['Mist', 'Rainbows']);
    h.setMist(0.7);
    expect(h.mist.level).toBe(0.7);
    h.setMist(null);
    expect(h.mist.forced).toBe(null);
    h.setRainbow(0.4);
    h.rainbowView.update = vi.fn();
    mistFeature.update(h, frame());
    expect(h.rainbowView.update.mock.calls[0][0]).toBe(0.4);
    expect(h.mist.level).toBeLessThan(0.7); // a sunny afternoon lifts it
  });
});

describe('fumes in the barn (updateBarnFumes)', () => {
  it('sends a coughing girl out of the doors, has Amy go to switch it off, and switches it off', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const red = { id: 'red', quad: quad(0) };
    const barn = { x: 0, z: 0, halfX: 6, halfZ: 8, wall: 0.2, yaw: 0, door: { halfWidth: 2 } };
    const h = barnFumesFeature.setup(standInGame(barnFumesFeature, {
      companions: [amy, jess], girlUnits: [smokeWind()], units: [red], weather: { wind: 1 }, world: groundWorld({ barn }), scene: new THREE.Scene(), seed: 1,
    }));
    expect(barnFumesFeature.field).toBe('barnFumesHost');
    expect(barnFumesFeature.tuning(h).map((t) => t.name)).toEqual(['Fumes in the barn']);
    h.fumes.update = () => [{ type: 'cough', girl: 'jess' }, { type: 'amyGoes' }, { type: 'switchOff', engine: 'red' }, { type: 'tell', girl: 'amy' }];
    barnFumesFeature.update(h, frame());
    expect(jess.recall).toHaveBeenCalledTimes(1);
    expect(jess.recall.mock.calls[0][0].x).toBeCloseTo(6 + 1.4 + 2); // out of the doors and two metres on
    expect(said(jess)).toEqual(['fumesCough']);
    expect(amy.recall.mock.calls[0][0].x).toBeCloseTo(6 + 1.4);
    expect(said(amy)).toEqual(['fumesSwitchOff', 'fumesTell']);
    expect(red.quad.engine.setIgnition).toHaveBeenCalledWith(false);
  });
});

describe('the weather on the girls', () => {
  it('muddies a girl and has her wipe greasy hands and see to her clothes (updateMuddiness)', () => {
    const jess = girl('jess', { state: 'walking', mucky: createMuddiness(), soaked: createSoak(), wipeIfGreasy: vi.fn(), girlMud: { update: vi.fn() }, voice: { say: vi.fn(), onMuddy: vi.fn(() => false) } });
    const h = muddinessFeature.setup(standInGame(muddinessFeature, { companions: [jess], units: [], muddyParams: DEFAULT_MUDDY_PARAMS }));
    muddinessFeature.update(h, frame());
    expect(jess.wipeIfGreasy).toHaveBeenCalledWith(DEFAULT_MUDDY_PARAMS);
    expect(jess.girlMud.update).toHaveBeenCalledWith(jess.mucky, DEFAULT_MUDDY_PARAMS, jess.soaked);
  });

  it('soaks a girl out in the rain and not one under a roof (updateSoaking)', () => {
    const out = girl('amy', { soaked: createSoak(), voice: { say: vi.fn(), onSoaked: vi.fn(() => false) } });
    const under = girl('jess', { soaked: createSoak(), coveredNow: true, voice: { say: vi.fn(), onSoaked: vi.fn(() => false) } });
    const h = soakingFeature.setup(standInGame(soakingFeature, {
      companions: [out, under], weather: { rain: 1 }, coats: { worn: {} }, jumpers: { worn: {} }, soakParams: DEFAULT_SOAK_PARAMS,
    }));
    for (let i = 0; i < 50; i++) soakingFeature.update(h, frame(1));
    expect(out.soaked.soak).toBeGreaterThan(0.2);
    expect(under.soaked.soak).toBe(0);
  });

  it('brings colour to the face of a girl on the back of a fast open quad, and less to one in a cab (updateComplexion)', () => {
    const open = { model: 'red', quad: quad(0, 0, { speed: 15 }) };
    const shut = { model: 'tor', quad: quad(5, 0, { speed: 15 }) };
    const amy = girl('amy', { state: 'seated', isSeated: true, quad: open.quad, complexion: createComplexion(), girlMud: { complexion: vi.fn() } });
    const jess = girl('jess', { state: 'seated', isSeated: true, quad: shut.quad, complexion: createComplexion(), girlMud: { complexion: vi.fn() } });
    const h = complexionFeature.setup(standInGame(complexionFeature, {
      companions: [amy, jess], units: [open, shut], weather: { temperature: 2, wind: 1 }, season: 'winter', complexionParams: DEFAULT_COMPLEXION_PARAMS,
    }));
    for (let i = 0; i < 30; i++) complexionFeature.update(h, frame(1));
    expect(amy.complexion.flush).toBeGreaterThan(jess.complexion.flush);
    expect(amy.girlMud.complexion).toHaveBeenCalledWith(amy.complexion);
  });

  it('breathes in the cold, as game.breathView with its tuning (updateBreath)', () => {
    const camera = new THREE.PerspectiveCamera();
    const game = standInGame(breathFeature, {
      camera, companions: [], player: { velocity: { x: 0, z: 0 }, isRiding: false }, renderer: { getPixelRatio: () => 1 }, scene: new THREE.Scene(),
      weather: { temperature: -5 }, wind: { x: 0, z: 0 }, world: { groundHeightAt: () => 0 },
    });
    const view = breathFeature.setup(game);
    expect(breathFeature.field).toBe('breathView');
    expect(breathFeature.tuning(view).map((t) => t.name)).toEqual(['Breath in the cold']);
    for (let i = 0; i < 300 && !view.smoke.points.visible; i++) breathFeature.update(view, frame(0.05));
    expect(view.smoke.points.visible).toBe(true); // your breath shows on a frosty day
  });
});

describe('the glass and your view', () => {
  const lensGame = (more = {}) => standInGame(lensFeature, {
    units: [], weather: { rain: 0 }, world: { covered: () => false }, headgear: { you: { goggles: false }, guard: () => 0.9 }, menu: { isOpen: false },
    input: { wasPressed: () => false }, hud: { toast: vi.fn() }, daylight: { darkness: 0 }, lens: createLens(), lensParams: { ...DEFAULT_LENS_PARAMS },
    lensRandom: createRandom(3), lensView: { setLight: vi.fn(), update: vi.fn() }, ...more,
  });

  it('splats mud on your view riding an open quad through a puddle, and X wipes it (updateLens)', () => {
    const ridden = { model: 'red', quad: quad(0, 0, { forwardSpeed: 8, speed: 8, physics: { wheelInfo: [{ puddle: 1 }], wheelMud: [1] } }) };
    const game = lensGame({ units: [ridden] });
    const h = lensFeature.setup(game);
    for (let i = 0; i < 100 && !game.lens.splats.length; i++) lensFeature.update(h, frame(0.1, ridden));
    expect(game.lens.splats.length).toBeGreaterThan(0);
    expect(game.lensView.update).toHaveBeenLastCalledWith(0.1, game.lens, true);
    game.input.wasPressed = (code) => code === 'KeyX';
    lensFeature.update(h, frame(0.1, ridden));
    expect(game.hud.toast).toHaveBeenCalled();
  });

  it('throws nothing up in a cab, and the view is shown off (updateLens)', () => {
    const ridden = { model: 'tor', quad: quad(0, 0, { forwardSpeed: 8, physics: { wheelInfo: [{ puddle: 1 }], wheelMud: [1] } }) };
    const game = lensGame({ units: [ridden] });
    const h = lensFeature.setup(game);
    for (let i = 0; i < 50; i++) lensFeature.update(h, frame(0.1, ridden));
    expect(game.lens.splats.length).toBe(0);
    expect(game.lensView.update).toHaveBeenLastCalledWith(0.1, game.lens, false);
  });

  it('draws a near screen again when its wipers sweep, and leaves a far one alone (updateScreenRain)', () => {
    const near = { quad: quad(5, 0, { wipers: { blade: 0 } }) };
    const far = { quad: quad(100, 0, { wipers: { blade: 0 } }) };
    const screen = { glass: { drops: [] }, wipers: [], blade: 0, view: { update: vi.fn() } };
    const game = standInGame(screenRainFeature, {
      units: [near, far], camera: { position: at(0) }, weather: { rain: 0 }, world: { covered: () => true }, screenRainParams: {},
      screenRainRandom: createRandom(1), makeScreenRain: vi.fn(() => screen),
    });
    const h = screenRainFeature.setup(game);
    near.quad.wipers.blade = 0.5;
    screenRainFeature.update(h, frame());
    expect(game.makeScreenRain).toHaveBeenCalledTimes(1);
    expect(game.makeScreenRain).toHaveBeenCalledWith(near.quad);
    expect(screen.blade).toBe(0.5);
    expect(screen.view.update).toHaveBeenCalledWith(screen.glass);
  });

  it('mists a cab with people aboard on a cold wet day (updateCabMist)', () => {
    const rect = [[-0.7, -0.3], [0.7, -0.3], [0.7, 0.3], [-0.7, 0.3]];
    const cab = { quad: quad(3, 0, { model: { userData: { cabin: true } } }), engine: { temperature: 5, isRunning: false } };
    const amy = girl('amy', { state: 'seated', quad: cab.quad });
    const ms = { grid: createCabMist([rect]), view: { update: vi.fn(), setLight: vi.fn() }, wipers: [], blade: 0, acc: 0, dirty: false, talk: new CabMistTalk(), slots: [0.2, 0.5, 0.8] };
    const game = standInGame(cabMistFeature, {
      units: [cab], companions: [amy], camera: { position: at(0) }, weather: { rain: 1, wet: 1, temperature: 3 }, world: { covered: () => false },
      daylight: { darkness: 0 }, seed: 1, cabMistParams: DEFAULT_CAB_MIST_PARAMS, makeCabMist: () => ms,
    });
    const h = cabMistFeature.setup(game);
    for (let i = 0; i < 600; i++) cabMistFeature.update(h, frame(0.1));
    expect(ms.grid.cells.some((c) => c > 0)).toBe(true);
    expect(ms.view.setLight).toHaveBeenCalledWith(1);
  });

  it('has Jess draw a face on her side and Amy wipe hers (updateCabMist)', () => {
    const rect = [[-0.7, -0.3], [0.7, -0.3], [0.7, 0.3], [-0.7, 0.3]];
    const h = cabMistFeature.setup(standInGame(cabMistFeature, {
      units: [], companions: [], camera: { position: at(0) }, weather: { rain: 0, temperature: 10 }, world: {}, seed: 1, makeCabMist: () => null,
    }));
    const ms = { grid: createCabMist([rect]), dirty: false };
    ms.grid.cells.fill(1);
    expect(h.act(ms, 'jess', false)).toBe(true);
    expect(ms.dirty).toBe(true);
    expect(ms.grid.cells.some((c) => c < 1)).toBe(true);
  });
});

describe('the day and the weather', () => {
  it('moves the day on through the weather\'s host (updateDaylight)', () => {
    const weatherHost = { updateDaylight: vi.fn() };
    const h = daylightFeature.setup(standInGame(daylightFeature, { weatherHost }));
    daylightFeature.update(h, frame(0.25));
    expect(weatherHost.updateDaylight).toHaveBeenCalledWith(0.25);
  });

  /** A stand-in game for the weather: a barn with two bulbs, a quad's smoke and the layers of air. */
  const weatherGame = (more = {}) => {
    const material = () => ({ uniforms: { uLight: { value: new THREE.Vector3(1, 1, 1) } }, userData: {} });
    const bulb = () => ({ material: { color: new THREE.Color() }, userData: {} });
    const falling = () => ({ wind: null, update: vi.fn() });
    const sprite = { material: { color: new THREE.Color() } };
    return standInGame(weatherFeature, {
      weather: { rain: 0, snow: 0, wind: 1, warmth: 1 },
      weatherHost: { updateSnowCoat: vi.fn(), updateWind: vi.fn() },
      world: {
        streamEvent: null, indoor: () => 0, covered: () => false, inBarn: () => false, barnParams: {}, yardHeard: () => 0, moorHeard: () => 0, tapHeard: () => 0, yardTinAt: () => null,
        props: { barn: { lights: [], bulbs: [bulb(), bulb()] } }, sky: { hemi: { intensity: 1 } }, layout: { barn: { x: 0, z: 0 } },
      },
      camera: { position: at(0) }, companions: [], wind: { x: 2, z: -1 }, rain: falling(), snow: falling(), audioHub: { setRain: vi.fn() }, date: {},
      daylight: { darkness: 0.8, p: { nightLight: 0.2 }, sun: { light: 0 } }, generator: { powered: true }, shedView: { setLamps: vi.fn() },
      bonfireView: undefined, hutHost: undefined, generatorSmoke: undefined, breathView: { material: material() }, trafficHost: undefined,
      units: [{ smoke: { material: material(), params: { windX: 0, windZ: 0 }, darkness: 0 }, dustCloud: { material: material(), wind: { x: 0, z: 0 } } }],
      hazeHost: { layer: { blobs: [{ sprite }] } }, barnFumesHost: undefined, mistHost: undefined, seed: 1, updateLeafFall: vi.fn(), updateStorm: vi.fn(),
      ...more,
    });
  };

  it('blows the smoke with the wind, dims what is drawn in its own light at night, and lights the barn\'s bulbs once (updateWeather)', () => {
    const game = weatherGame();
    const h = weatherFeature.setup(game);
    weatherFeature.update(h, frame());
    expect(game.units[0].smoke.params).toEqual({ windX: 2, windZ: -1 });
    expect(game.units[0].smoke.material.uniforms.uLight.value.x).toBeCloseTo(0.2); // the night's light
    expect(game.breathView.material.uniforms.uLight.value.x).toBeCloseTo(0.2);
    expect(game.units[0].dustCloud.material.uniforms.uLight.value.x).toBeCloseTo(0.2); // the dust's pool is lit by the same light (#1896)
    expect(game.units[0].dustCloud.wind).toEqual({ x: 2, z: -1 });
    expect(game.hazeHost.layer.blobs[0].sprite.material.color.r).toBeLessThan(0.2);
    expect(game.shedView.setLamps).toHaveBeenCalledWith(true);
    expect(game.world.props.barn.bulbs[0].material.color.getHex()).toBe(0xfff1c9);
    expect(game.updateLeafFall).toHaveBeenCalled();
    expect(game.updateStorm).toHaveBeenCalledWith(0.1, 0);
    weatherFeature.update(h, frame());
    expect(game.shedView.setLamps).toHaveBeenCalledTimes(1); // only when it changes
    game.generator.powered = false;
    weatherFeature.update(h, frame());
    expect(game.shedView.setLamps).toHaveBeenLastCalledWith(false);
  });

  it('has a girl stood near you say the stream has come up (updateWeather)', () => {
    const amy = girl('amy', { x: 3 });
    const game = weatherGame({ companions: [amy] });
    game.world.streamEvent = 'up';
    const h = weatherFeature.setup(game);
    weatherFeature.update(h, frame());
    expect(said(amy)).toEqual(['streamUp']);
  });
});

describe('the places\' sounds', () => {
  const places = { audioHub: { setRiver: vi.fn(), setPit: vi.fn(), setWoods: vi.fn() }, camera: { position: at(1) }, date: { dom: 3 }, daylight: { darkness: 0.5 }, weather: { wind: 1.5 } };
  const world = { riverHeardFrom: vi.fn(() => 'river'), pitHeardFrom: vi.fn(() => 'pit'), woodsHeardFrom: vi.fn(() => 'woods') };

  it('plays the river where you are (updateRiverSound)', () => {
    const { date: _date, ...river } = places;
    const h = riverSoundFeature.setup(standInGame(riverSoundFeature, { ...river, world }));
    riverSoundFeature.update(h, frame());
    expect(world.riverHeardFrom).toHaveBeenCalledWith(places.camera.position, 0.5, 1.5);
    expect(places.audioHub.setRiver).toHaveBeenCalledWith('river');
  });

  it('plays the gravel pit and the wood where you are (updatePitSound, updateWoodsSound)', () => {
    const pit = pitSoundFeature.setup(standInGame(pitSoundFeature, { ...places, world }));
    pitSoundFeature.update(pit, frame());
    expect(world.pitHeardFrom).toHaveBeenCalledWith(places.camera.position, places.date, 0.5, 1.5);
    expect(places.audioHub.setPit).toHaveBeenCalledWith('pit');
    const woods = woodsSoundFeature.setup(standInGame(woodsSoundFeature, { ...places, world, daylight: undefined }));
    woodsSoundFeature.update(woods, frame(0.2));
    expect(world.woodsHeardFrom).toHaveBeenCalledWith(places.camera.position, 0.2, places.date, 0, 1.5);
    expect(places.audioHub.setWoods).toHaveBeenCalledWith('woods');
  });
});
