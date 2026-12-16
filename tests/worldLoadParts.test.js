import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { createRandom } from '../src/core/random.ts';
import { getTuningGroups } from '../src/core/tuning.ts';
import { setUpDate, setUpTimeOfDay, dealWeather, setUpSky, setUpWeatherHost } from '../src/world/daySetUp.ts';
import { seasonText, sunWarmth, updateLeafFall, describeQuarry } from '../src/world/dayReads.ts';
import { setUpGlass } from '../src/effects/glassSetUp.ts';
import { makeScreenRain, makeCabMist, debugScreenRain, debugCabMist, debugLens } from '../src/vehicle/glass.ts';
import { updateStorm } from '../src/npc/storm.ts';
import { vehicleBlocksSight, girlSees, sightsFor } from '../src/npc/girlSight.ts';
import { grassCoverAt } from '../src/items/grassCover.ts';
import { applyDebugCamera, resizeView, updateSmokeScale } from '../src/core/view.ts';
import { layGirlsBelts } from '../src/start/startCardHost.js';
import { DEFAULT_AUTUMN_PARAMS } from '../src/world/autumn.js';
import { DEFAULT_LOST_PARAMS } from '../src/items/lostThings.js';

// The lens draws on a canvas, which the tests have none of: what it draws is its own (tests/lensMud.test.js).
vi.mock('../src/effects/lensMudView.js', () => ({ LensMudView: class {} }));

// The world's part of Game.load and the helpers that went with it (#1890, the last line): each on a stand-in game. The numbers a seed deals
// were taken from main's load() before the move (the same calls, in the same order, on the same streams), so a change to what a seed deals fails.

/** A stand-in game as far as the day's set-up has got: the seed, the date and the time of day, and a world to set the weather on. */
function dayGame(seed, farmSeed, day) {
  const game = { seed, scene: new THREE.Scene() };
  setUpDate(game, { farmSeed, day }, '');
  setUpTimeOfDay(game, '');
  game.world = { dustParams: { seasonDust: 0 }, props: { moor: { setDate: vi.fn() } }, setWeather: vi.fn() };
  return game;
}

/** The layout's stream, with its two draws before the weather's, as a stand-in for the vehicles dealt ahead of it. */
const layoutStream = (seed) => {
  const random = createRandom(seed);
  random();
  random();
  return random;
};

describe('the day as the game loads', () => {
  it('deals the date, the time of day, the weather, the forecast and the wind as main did for a seed', () => {
    const game = dayGame(1234, 99, 3);
    expect(game.date.dayOfYear).toBe(51);
    expect(game.season).toBe('winter');
    expect(game.autumn).toBe(false);
    expect(game.daylight.hour).toBeCloseTo(9.970847841585055, 12);
    expect(game.daylight.drop).toBeCloseTo(5.9869475001469254, 12);
    expect(game.daylight.p.moonPhase).toBeCloseTo(0.18496908503584564, 12);
    expect(game.vehicleLights.pool.length).toBeGreaterThan(0);
    const random = layoutStream(1234);
    dealWeather(game, random, '');
    expect(game.weather.name).toBe('snowing');
    expect(game.weather.season).toBe('winter');
    expect(game.weather.temperature).toBe(1.9);
    expect(game.weather.wet).toBe(0.4);
    expect(game.weather.cover).toBe(0.45);
    expect(game.weather.promise).toBe(null);
    expect(game.wind.heading).toBeCloseTo(4.15389672859781, 12);
    expect(game.wind.nextGust).toBeCloseTo(7.123757218010724, 12);
    // The weather takes as many draws from the layout's stream as it did, so what is dealt after it is the same.
    expect(random()).toBeCloseTo(0.04096397617831826, 12);
    expect(game.world.props.moor.setDate).toHaveBeenCalledWith(game.date);
    expect(game.world.dustParams.seasonDust).toBeGreaterThan(0);
    expect(game.world.daylight).toBe(game.daylight);
  });

  it('deals a summer farm\'s day as main did', () => {
    const game = dayGame(77, 4242, 40);
    expect(game.date.dayOfYear).toBe(188);
    expect(game.season).toBe('summer');
    expect(game.daylight.hour).toBeCloseTo(13.3102445602417, 12);
    const random = layoutStream(77);
    dealWeather(game, random, '');
    expect(game.weather.name).toBe('sunny intervals');
    expect(game.weather.temperature).toBe(17.9);
    expect(game.wind.heading).toBeCloseTo(2.5232079270637953, 12);
    expect(random()).toBeCloseTo(0.1157626323401928, 12);
  });

  it('takes the season, the time, the weather and the temperature from the URL', () => {
    const game = { seed: 5, scene: new THREE.Scene() };
    setUpDate(game, {}, '?season=autumn');
    expect(game.season).toBe('autumn');
    expect(game.autumn).toBe(true);
    setUpTimeOfDay(game, '?time=16.5');
    expect(game.daylight.hour).toBe(16.5);
    game.world = { dustParams: { seasonDust: 0 }, props: {} };
    dealWeather(game, createRandom(5), '?weather=rain&temp=-3');
    expect(game.weather.kind).toBe('rain');
    expect(game.weather.temperature).toBe(-3);
    expect(game.forecast.shift).toBe(null); // a forced weather stays put
  });

  it('sets up the sky, the snow coat, the weather\'s host and the leaves, with their tuning', () => {
    const game = dayGame(77, 4242, 40);
    dealWeather(game, layoutStream(77), '');
    setUpSky(game);
    expect(game.world.setWeather).toHaveBeenCalledWith(game.weather);
    expect(game.thunder.strike().distance).toBeCloseTo(2155.921661156144, 9);
    expect(game.rain).toBeTruthy();
    expect(game.snow).toBeTruthy();
    expect(game.worldSnow.p).toBe(game.snowCoatParams);
    setUpWeatherHost(game);
    expect(game.weatherHost.g).toBe(game);
    expect(game.weatherHost.snowCoated).toBe(false); // no snow, so no coat and no cost
    expect(game.autumnParams).toEqual(DEFAULT_AUTUMN_PARAMS);
    expect(game.leafFall).toBeTruthy();
    const names = getTuningGroups().map((g) => g.name);
    for (const n of ['Time of day', 'Forecast', 'Wind', 'Thunderstorm', 'Snow coat', 'Autumn']) expect(names).toContain(n);
  });
});

describe('the day as the game reads it', () => {
  it('says the date in a line', () => {
    const game = dayGame(1234, 99, 3);
    expect(seasonText(game)).toMatch(/^21 February, year 1: winter \(.+\); daylight [\d.]+-[\d.]+$/);
  });

  it('warms with the sun, not in rain', () => {
    expect(sunWarmth({ def: { sky: { sunIntensity: 2.6 } }, rain: 0, sunUp: 1 })).toBe(1);
    expect(sunWarmth({ def: { sky: { sunIntensity: 2.6 } }, rain: 1, sunUp: 1 })).toBe(0);
  });

  it('brings leaves down only on an autumn day, fewer in heavy rain', () => {
    const leafFall = { update: vi.fn() };
    const woods = { inWoods: () => true };
    const game = { camera: { position: { x: 0, z: 0 } }, autumn: true, autumnParams: DEFAULT_AUTUMN_PARAMS, world: { fields: { woods } }, leafFall, weather: { rain: 0 } };
    updateLeafFall(game, 0.1);
    expect(leafFall.update.mock.calls[0][2]).toBe(DEFAULT_AUTUMN_PARAMS.leafFall);
    game.weather.rain = 1;
    updateLeafFall(game, 0.1);
    expect(leafFall.update.mock.calls[1][2]).toBeCloseTo(DEFAULT_AUTUMN_PARAMS.leafFall * 0.4);
    game.autumn = false;
    updateLeafFall(game, 0.1);
    expect(leafFall.update.mock.calls[2][2]).toBe(0);
  });

  it('says when a farm has no gravel pit', () => {
    const game = { world: { fields: { quarry: null } }, camera: { position: { x: 0, z: 0 } }, pitClimb: {}, records: {} };
    expect(describeQuarry(game)).toBe('no gravel pit on this farm');
  });
});

describe('the glass', () => {
  const glassGame = () => {
    const game = { seed: 3 };
    setUpGlass(game);
    return game;
  };

  it('sets up the lens, the screens\' rain and the cabs\' mist on streams of the seed', () => {
    const game = glassGame();
    expect(game.lens.splats).toEqual([]);
    expect(game.lensRandom()).toBe(createRandom(3 ^ 0x1e45)());
    expect(game.screenRainRandom()).toBe(createRandom(3 ^ 0x5c4e)());
    expect(game.cabMistParams).toBeTruthy();
  });

  it('splats mud on the lens, wipes it and clears it', () => {
    const game = glassGame();
    debugLens(game, 'splat');
    expect(game.lens.splats.length).toBe(3);
    debugLens(game, 'clear');
    expect(game.lens.splats.length).toBe(0);
  });

  it('has no screen or mist on a model with no rain glass, and says so to the panel', () => {
    const game = glassGame();
    const quad = { model: new THREE.Group(), wipers: { blade: 0 } };
    quad.model.userData.cabin = true;
    expect(makeScreenRain(game, quad)).toBe(null);
    expect(makeCabMist(game, quad)).toBe(null);
    expect(debugScreenRain(game, { quad }, 'soak')).toBe(false);
    expect(debugCabMist(game, { quad }, 'mist')).toBe(false);
    expect(debugScreenRain(game, { quad: { model: new THREE.Group() } }, 'soak')).toBe(false); // no wipers, no screen
  });
});

describe('the storm', () => {
  const girl = (refuses) => ({
    availability: () => ({ canRemark: true }),
    voice: { say: vi.fn() },
    refusesStorm: () => refuses,
    fsm: { is: (s) => s === 'seated' },
    quad: { speed: 0 },
    requestStandBeside: vi.fn(),
  });
  const stormGame = (storm, events, flash = 0) => {
    const colour = () => new THREE.Color(0x000000);
    return {
      seed: 9,
      weather: { storm },
      thunder: { update: () => events, flash },
      thunderParams: { farMax: 4000, nearMax: 800 },
      thunderAudio: { rumble: vi.fn() },
      notice: vi.fn(),
      camera: { position: { x: 0, y: 0, z: 0 } },
      companions: [girl(true), girl(false)],
      world: { sky: { hemi: { intensity: 1 }, sun: { intensity: 1 }, scene: { fog: { color: colour() }, background: colour() }, uniforms: { horizonColor: { value: colour() }, zenithColor: { value: colour() } } } },
      renderer: { toneMappingExposure: 1 },
    };
  };

  it('rumbles, is noticed and has a girl remark on thunder close by', () => {
    const game = stormGame(1, [{ type: 'thunder', strike: { distance: 100 } }]);
    updateStorm(game, 0.1, 0);
    expect(game.thunderAudio.rumble).toHaveBeenCalledWith(expect.any(Number), true, 0);
    expect(game.notice).toHaveBeenCalledWith('thunder', game.camera.position, expect.objectContaining({ key: 'thunder' }));
    const said = game.companions.flatMap((c) => c.voice.say.mock.calls.map((call) => call[0]));
    expect(said).toContain('thunderClose');
  });

  it('gets the girl who won\'t ride in a storm off a quad stood still, once, and lights the sky in a flash', () => {
    const game = stormGame(1, [], 0.5);
    updateStorm(game, 0.1, 0);
    updateStorm(game, 0.1, 0);
    const [amy, jess] = game.companions;
    expect(amy.requestStandBeside).toHaveBeenCalledTimes(1);
    expect(amy.voice.say).toHaveBeenCalledWith('stormGetOff', expect.anything());
    expect(jess.requestStandBeside).not.toHaveBeenCalled();
    expect(game.world.sky.hemi.intensity).toBeGreaterThan(1);
    expect(game.renderer.toneMappingExposure).toBeGreaterThan(1);
    game.weather.storm = 0;
    updateStorm(game, 0.1, 0);
    expect(amy.stormTold).toBe(false);
  });
});

describe('what the girls can see', () => {
  const sightGame = (hit) => ({
    units: [{ quad: { physics: { collider: { handle: 1 } } } }],
    trailer: { obstacle: { collider: { handle: 2 } } },
    physics: { castRay: vi.fn((ray, len, solid, a, b, c, d, pred) => (hit !== null && pred({ handle: hit }) ? {} : null)) },
    RAPIER: { Ray: class { constructor(o, dir) { this.o = o; this.dir = dir; } } },
    player: { params: { eyeHeight: 1.6 } },
    world: { fields: { hedges: [] }, sightBuildings: [] },
  });

  it('counts a vehicle or a trailer between two eyes, not anything else', () => {
    const a = { x: 0, y: 1, z: 0 };
    const b = { x: 10, y: 1, z: 0 };
    expect(vehicleBlocksSight(sightGame(2), a, b)).toBe(true);
    expect(vehicleBlocksSight(sightGame(7), a, b)).toBe(false);
    expect(vehicleBlocksSight(sightGame(1), a, a)).toBe(false); // the same spot
    expect(girlSees(sightGame(null), { root: { position: { x: 0, y: 0, z: 0 } } }, { x: 10, y: 0, z: 0 })).toBe(true);
    expect(girlSees(sightGame(1), { root: { position: { x: 0, y: 0, z: 0 } } }, { x: 10, y: 0, z: 0 })).toBe(false);
  });

  it('finds a gate left open, the view up the hill and a quad left running that isn\'t hers', () => {
    const left = { culprit: (id) => (id === 'red' ? 'you' : null), times: () => 0, p: { againAfter: 2 } };
    const red = { id: 'red', quad: { position: { x: 3, z: 4 } }, engine: { isRunning: true } };
    const blue = { id: 'blue', quad: { position: { x: 0, z: 0 } }, engine: { isRunning: true } };
    const game = {
      world: { fields: { hill: { waitSpot: { x: 1, z: 2 } } }, props: { gates: [{ id: 'road', isOpen: true, x: 5, z: 6 }, { id: 'yard', isOpen: true, x: 0, z: 0 }] } },
      girlUnits: [red, blue],
      wearWatch: { left },
    };
    expect(sightsFor(game, { quad: blue.quad })).toEqual({
      gates: [{ x: 5, z: 6 }],
      view: { x: 1, z: 2, look: { x: 1, z: 52 } },
      running: [{ x: 3, z: 4, line: 'leftRunningYou' }],
    });
    expect(sightsFor(game, { quad: red.quad }).running).toEqual([]);
    expect(sightsFor({ ...game, wearWatch: null }, { quad: null }).running).toEqual([]);
  });
});

describe('the grass\'s cover', () => {
  const coverGame = (area) => ({
    world: {
      layout: { yard: { x: 0, z: 0, radius: 10 } },
      inBarn: () => false,
      outbuildings: { builtAt: () => false },
      fields: { areaOf: () => area },
      tarmacAt: () => 0,
      stubbleAt: () => 0,
    },
    lost: { p: DEFAULT_LOST_PARAMS },
  });

  it('is none on the yard\'s hard ground and the field\'s own elsewhere', () => {
    expect(grassCoverAt(coverGame('grass'), 5, 0)).toBe(0);
    expect(grassCoverAt(coverGame('grass'), 50, 0)).toBe(1);
    expect(grassCoverAt(coverGame('lane'), 50, 0)).toBe(0.5);
  });
});

describe('the view', () => {
  afterEach(() => {
    delete globalThis.window;
  });

  const viewGame = () => ({
    camera: { position: new THREE.Vector3(), rotation: new THREE.Euler(), aspect: 1, fov: 75, updateProjectionMatrix: vi.fn() },
    renderer: { getPixelRatio: () => 2, setPixelRatio: vi.fn(), setSize: vi.fn() },
    graphics: { renderScale: 1.5 },
    units: [{ setViewport: vi.fn() }],
    breathView: { setViewport: vi.fn() },
    trafficHost: { road: { smoke: { setViewport: vi.fn() } } },
  });

  it('places the camera from ?cam= and holds it there', () => {
    const game = viewGame();
    applyDebugCamera(game, '');
    expect(game.debugCamera).toBeUndefined();
    applyDebugCamera(game, '?cam=1,2,3,90,0');
    expect(game.debugCamera).toBe(true);
    expect(game.camera.position.toArray()).toEqual([1, 2, 3]);
    expect(game.camera.rotation.y).toBeCloseTo(Math.PI / 2);
  });

  it('follows the window\'s size and sizes every smoke for the screen', () => {
    globalThis.window = { innerWidth: 800, innerHeight: 400, devicePixelRatio: 2 };
    const game = viewGame();
    resizeView(game);
    expect(game.camera.aspect).toBe(2);
    expect(game.renderer.setPixelRatio).toHaveBeenCalledWith(1.5);
    expect(game.renderer.setSize).toHaveBeenCalledWith(800, 400);
    expect(game.redraw).toBe(true);
    expect(game.units[0].setViewport).toHaveBeenCalledWith(800, 75);
    updateSmokeScale(game);
    expect(game.breathView.setViewport).toHaveBeenCalledTimes(2);
    expect(game.trafficHost.road.smoke.setViewport).toHaveBeenCalledWith(800, 75);
  });
});

describe('the belts laid behind the card', () => {
  it('draws the card again once the last belt is laid', () => {
    const game = { bigs: { cabs: () => [] }, companions: [], beltsLaying: true, redraw: false };
    layGirlsBelts(game, 12);
    expect(game.beltsLaying).toBe(false);
    expect(game.redraw).toBe(true);
  });
});
