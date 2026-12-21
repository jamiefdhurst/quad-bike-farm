import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { LateGame, hasAll } from '../src/core/lateGame.ts';
import { Later } from '../src/core/later.ts';
import { stockTrafficFeature } from '../src/world/stockTrafficFeature.ts';
import { mergeAheadFeature } from '../src/world/mergeAheadFeature.ts';
import { startCardFeature } from '../src/start/startCardFeature.ts';
import { swapClothesFeature } from '../src/npc/swapClothesFeature.ts';
import { laterFeature } from '../src/core/laterFeature.ts';
import { dipFeature } from '../src/items/dipFeature.ts';
import { oilChecksFeature } from '../src/items/oilChecksFeature.ts';
import { rumbleFeature } from '../src/input/rumbleFeature.ts';
import { canWaterFeature } from '../src/items/canWaterFeature.ts';
import { hoseFeature } from '../src/items/hoseFeature.ts';
import { winchFeature } from '../src/items/winchFeature.ts';
import { chainFeature } from '../src/items/chainFeature.ts';
import { towRopeFeature } from '../src/items/towRopeFeature.ts';
import { chargerFeature } from '../src/items/chargerFeature.ts';
import { generatorFeature } from '../src/items/generatorFeature.ts';
import { barnFindFeature } from '../src/vehicle/barnFindFeature.ts';
import { kickBackFeature } from '../src/npc/kickBackFeature.ts';
import { audioFeature } from '../src/audio/audioFeature.ts';
import { workLightFeature } from '../src/npc/workLightFeature.ts';
import { trailerGuideFeature } from '../src/npc/trailerGuideFeature.ts';
import { lostThingsFeature } from '../src/items/lostThingsFeature.ts';
import { achievementsFeature } from '../src/achievements/achievementsFeature.ts';
import { dayStoryFeature } from '../src/farm/dayStoryFeature.ts';
import { hudFeature } from '../src/hud/hudFeature.ts';
import { mirrorsFeature } from '../src/vehicle/mirrorsFeature.ts';
import { DEFAULT_FUEL_WATER_PARAMS } from '../src/vehicle/fuelWater.ts';
import { DEFAULT_LOST_PARAMS } from '../src/items/lostThings.ts';
import { DEFAULT_MIRROR_PARAMS } from '../src/vehicle/mirrorView.ts';
import { runSwaps } from '../src/npc/swapQueue.ts';
import { achievementSnapshot } from '../src/achievements/snapshot.ts';

// The swap queue and the bucket list's snapshot read a whole game; here each is a stand-in, so the features are tested on their own.
vi.mock('../src/npc/swapQueue.ts', () => ({ runSwaps: vi.fn(() => 0) }));
vi.mock('../src/achievements/snapshot.ts', () => ({ achievementSnapshot: vi.fn(() => ({ the: 'snapshot' })) }));

// The tools, the HUD and the frame's own housekeeping as features on the list (#1890), each on a stand-in game that holds it to its needs.
// The logic each drives (the dipstick, the tow rope, the rumble's motors) has its own tests; these check what the feature does with it.

const frame = (o = {}) => ({ dt: 0.1, ridden: null, input: {}, auto: true, baked: false, ...o });
const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** Sets a feature up on a stand-in game holding `values`, and runs it once with `fr` if its `when` lets it. */
function run(feature, values, fr = frame()) {
  const game = standInGame(feature, values);
  const host = feature.setup(game);
  if (!feature.when || feature.when(game, fr)) feature.update(host, fr);
  return { game, host };
}

describe('a game checked on the first frame (core/lateGame.ts)', () => {
  it('checks once, on the first get, and throws then if something is missing', () => {
    const is = vi.fn((g) => hasAll(g, ['tools']));
    const game = {};
    const late = new LateGame(game, is, 'needs the tools');
    expect(() => late.get()).toThrow('needs the tools');
    game.tools = {};
    expect(late.get()).toBe(game);
    expect(late.get()).toBe(game);
    expect(is).toHaveBeenCalledTimes(2);
  });
});

describe('building ahead, paused or not', () => {
  it('stocks the lane once the first frame is done, saying whether it is paused (stockTraffic)', () => {
    const trafficHost = { stockUp: vi.fn() };
    const game = standInGame(stockTrafficFeature, { trafficHost, paused: true, firstFrameDone: undefined });
    expect(stockTrafficFeature.when(game, frame())).toBe(false);
    const done = standInGame(stockTrafficFeature, { trafficHost, paused: true, firstFrameDone: true });
    expect(stockTrafficFeature.when(done, frame())).toBe(true);
    stockTrafficFeature.update(stockTrafficFeature.setup(done), frame());
    expect(trafficHost.stockUp).toHaveBeenCalledWith(true);
  });

  it('merges what stands still only behind the card on a baked frame, and keeps whether it is done (mergeAhead)', () => {
    const mergeAhead = vi.fn(() => true);
    const camera = { position: at(3) };
    const values = { world: { farDetail: { mergeAhead } }, camera, paused: true };
    const { game } = run(mergeAheadFeature, values, frame({ baked: true }));
    expect(mergeAhead).toHaveBeenCalledWith(camera.position, 12);
    expect(game.mergedAhead).toBe(true);
    expect(mergeAheadFeature.when(standInGame(mergeAheadFeature, values), frame({ baked: false }))).toBe(false);
    expect(mergeAheadFeature.when(standInGame(mergeAheadFeature, { ...values, paused: false }), frame({ baked: true }))).toBe(false);
  });

  it('finishes the start card behind it until it is playable, and lets you play if it throws (startCard)', () => {
    const card = { playable: false, update: vi.fn(), letPlay: vi.fn() };
    const game = standInGame(startCardFeature, { card, paused: true, firstFrameDone: true });
    expect(startCardFeature.when(game, frame())).toBe(true);
    const host = startCardFeature.setup(game);
    startCardFeature.update(host, frame({ baked: true }));
    expect(card.update).toHaveBeenCalledWith(true);
    card.update.mockImplementation(() => { throw new Error('snapped'); });
    expect(() => startCardFeature.update(host, frame())).toThrow('snapped');
    expect(card.letPlay).toHaveBeenCalledWith('it threw');
    card.playable = true;
    expect(startCardFeature.when(game, frame())).toBe(false);
    expect(startCardFeature.when(standInGame(startCardFeature, { card: { playable: false }, paused: false, firstFrameDone: true }), frame())).toBe(false);
    expect(startCardFeature.when(standInGame(startCardFeature, { card: { playable: false }, paused: true, firstFrameDone: undefined }), frame())).toBe(false);
  });

  it('runs the girls\' changes of clothes once the first frame is done (swapClothes)', () => {
    expect(swapClothesFeature.when(standInGame(swapClothesFeature, {}), frame())).toBe(false);
    run(swapClothesFeature, { firstFrameDone: true });
    expect(runSwaps).toHaveBeenCalledTimes(1);
  });
});

describe('the frame\'s own housekeeping', () => {
  it('moves the game\'s clock on and runs what is due (updateLater)', () => {
    const later = new Later();
    const ran = vi.fn();
    later.add(0.05, ran);
    run(laterFeature, { later });
    expect(ran).toHaveBeenCalled();
  });

  it('sends the sound hub the camera, then moves the footsteps on (updateAudio)', () => {
    const order = [];
    const camera = {};
    const audioHub = { update: vi.fn(() => order.push('hub')) };
    const footsteps = { update: vi.fn(() => order.push('steps')) };
    run(audioFeature, { audioHub, camera, footsteps });
    expect(audioHub.update).toHaveBeenCalledWith(0.1, camera);
    expect(order).toEqual(['hub', 'steps']);
  });

  it('ticks off the bucket list from the frame\'s snapshot, with what you ride (updateAchievements)', () => {
    const achievements = { update: vi.fn() };
    const ridden = { id: 'red' };
    const { game } = run(achievementsFeature, { achievements }, frame({ ridden }));
    expect(achievementSnapshot).toHaveBeenCalledWith(game, ridden);
    expect(achievements.update).toHaveBeenCalledWith(0.1, { the: 'snapshot' });
  });

  it('tells the day\'s story of a quad seizing once, but not of one seized when the day loaded (updateDayStory)', () => {
    const old = { name: 'Old quad', engine: { seized: true } };
    const red = { name: 'Red quad', engine: { seized: false } };
    const dayEvents = { add: vi.fn() };
    const game = standInGame(dayStoryFeature, { units: [old, red], dayEvents });
    const host = dayStoryFeature.setup(game);
    dayStoryFeature.update(host, frame());
    expect(dayEvents.add).not.toHaveBeenCalled();
    red.engine.seized = true;
    dayStoryFeature.update(host, frame());
    dayStoryFeature.update(host, frame());
    expect(dayEvents.add).toHaveBeenCalledTimes(1);
    expect(dayEvents.add.mock.calls[0][0]).toBe('seized');
  });
});

describe('the tools and kit', () => {
  it('moves the dipstick check on after the keys, and the girls\' checks among the faults (updateDip, updateOilChecks)', () => {
    const tools = { updateDip: vi.fn(), updateOilChecks: vi.fn() };
    run(dipFeature, { tools });
    run(oilChecksFeature, { tools }, frame({ dt: 0.2 }));
    expect(tools.updateDip).toHaveBeenCalledWith(0.1);
    expect(tools.updateOilChecks).toHaveBeenCalledWith(0.2);
  });

  it('moves the winch, the chain and the tow rope on, in that order (updateWinch, updateChain, updateTowRope)', () => {
    const order = [];
    const towing = { updateWinch: vi.fn(() => order.push('winch')), updateChain: () => order.push('chain'), updateTowRope: () => order.push('rope') };
    for (const f of [winchFeature, chainFeature, towRopeFeature]) run(f, { towing });
    expect(order).toEqual(['winch', 'chain', 'rope']);
    expect(towing.updateWinch).toHaveBeenCalledWith(0.1);
  });

  it('runs the charger and the generator (updateCharger, updateGenerator)', () => {
    const power = { updateCharger: vi.fn(), updateGenerator: vi.fn() };
    run(chargerFeature, { power });
    run(generatorFeature, { power });
    expect(power.updateCharger).toHaveBeenCalledWith(0.1);
    expect(power.updateGenerator).toHaveBeenCalledWith(0.1);
  });

  it('sends the seat\'s shake to the pad, with the bars only in the rider\'s seat, and keeps its tuning (updateRumble)', () => {
    const vibration = { intensity: 0.5, jolts: [], bars: { x: 0, y: 0 } };
    const game = standInGame(rumbleFeature, { player: { seat: 'pillion' }, boardUnit: { vibration } });
    const host = rumbleFeature.setup(game);
    expect(rumbleFeature.tuning(host).map((t) => t.name)).toEqual(['Gamepad rumble']);
    const update = vi.spyOn(host.rumble, 'update');
    rumbleFeature.update(host, frame());
    expect(update).toHaveBeenCalledWith(0.1, vibration, { rider: false });
  });

  it('lets rain into a can left out, not one in your hand or under cover (updateCanWater)', () => {
    const can = (held = false) => ({ model: { position: at(0) }, held, carried: null, water: 0 });
    const petrolCan = can();
    const premixCan = can(true);
    const dieselCan = can();
    dieselCan.model.position = at(50);
    const world = { covered: (x) => x > 10 };
    run(canWaterFeature, { petrolCan, premixCan, dieselCan, world, weather: { rain: 1 }, fuelWaterParams: DEFAULT_FUEL_WATER_PARAMS }, frame({ dt: 10 }));
    expect(petrolCan.water).toBeGreaterThan(0);
    expect(premixCan.water).toBe(0);
    expect(dieselCan.water).toBe(0);
  });

  describe('the hose (updateHose)', () => {
    const setUp = ({ riding = false, far = 1, eDown = true } = {}) => {
      const hose = { held: true, spraying: false, params: { reach: 10 }, putBack: vi.fn(function () { this.held = false; }), distanceFrom: () => far, update: vi.fn() };
      const amy = { voice: { head: at(0, -3), onWash: vi.fn() }, hosedNow: false };
      const camera = new THREE.PerspectiveCamera(); // at the origin, looking down -z, at her
      const values = {
        hose, player: { isRiding: riding, position: at(0) }, hud: { toast: vi.fn() }, menu: { isOpen: false }, input: { isDown: () => eDown },
        audioHub: { setSpraying: vi.fn() }, washing: null, companions: [amy], camera,
      };
      return { ...values, amy, ...run(hoseFeature, values) };
    };

    it('sprays with E held, and a girl close in front of you gets wet', () => {
      const { hose, amy, audioHub } = setUp();
      expect(hose.spraying).toBe(true);
      expect(hose.update).toHaveBeenCalledWith(0.1);
      expect(audioHub.setSpraying).toHaveBeenCalledWith(true, false);
      expect(amy.hosedNow).toBe(true);
      expect(amy.voice.onWash).toHaveBeenCalledWith('her');
    });

    it('comes out of your hand when you get on something, or past its reach, saying so', () => {
      expect(setUp({ riding: true }).hose.putBack).toHaveBeenCalled();
      const far = setUp({ far: 20 });
      expect(far.hose.putBack).toHaveBeenCalled();
      expect(far.hud.toast.mock.calls[0][0]).toMatch(/won't reach/);
    });
  });

  it('starts a barn find for the first time with smoke, a toast and the girls cheering (updateBarnFind)', () => {
    const find = {
      brakeSeized: false, kickSeized: false, startBlocked: false, tarpOff: true, ready: true, started: false, smokeLeft: 0, params: { smokeSeconds: 8 },
      setBattery: () => false, blockedReason: () => '',
    };
    const engine = { params: {}, battery: 1, startBlocked: true, state: 'running', isRunning: true };
    const unit = { barnFind: find, engine, quad: { parkBrake: false, kickLocked: false }, model: 'rusty', smoke: { burst: 0 } };
    const amy = { voice: { onBench: vi.fn() } };
    const hud = { toast: vi.fn() };
    const achievements = { note: vi.fn() };
    run(barnFindFeature, { rustyUnit: unit, ploverUnit: null, notebook: { note: vi.fn() }, hud, achievements, companions: [amy] });
    expect(find.started).toBe(true);
    expect(engine.runIn).toBe(1);
    expect(engine.startBlocked).toBe(false);
    expect(hud.toast.mock.calls[0][0]).toMatch(/It runs/);
    expect(achievements.note).toHaveBeenCalledWith('barnFind');
    expect(amy.voice.onBench).toHaveBeenCalledWith('runs');
    expect(unit.smoke.burst).toBe(1);
  });

  it('has the nearest girl say so when a kickstart kicks back on you, once a kick (updateKickBack)', () => {
    const quad = { engine: { params: { kickStart: true } }, kickBack: 1, position: at(0) };
    const near = { root: { position: at(4) }, voice: { say: vi.fn() } };
    const far = { root: { position: at(30) }, voice: { say: vi.fn() } };
    const game = standInGame(kickBackFeature, { units: [{ quad }], companions: [far, near] });
    const host = kickBackFeature.setup(game);
    kickBackFeature.update(host, frame());
    kickBackFeature.update(host, frame());
    expect(near.voice.say).toHaveBeenCalledTimes(1);
    expect(near.voice.say).toHaveBeenCalledWith('oldKick', { urgent: true });
    expect(far.voice.say).not.toHaveBeenCalled();
  });

  it('handles the work light\'s events and keeps the vehicle it lights (updateWorkLight)', () => {
    const red = { id: 'red' };
    const workLight = { update: vi.fn(() => [{ type: 'fetch' }]), job: { vehicle: 'red' } };
    const handleWorkLight = vi.fn();
    const { game } = run(workLightFeature, {
      companions: [{}], daylight: { darkness: 0.8 }, workLight, workLightContext: () => ({ near: true }), handleWorkLight, units: [red],
    });
    expect(workLight.update).toHaveBeenCalledWith(0.1, { dark: 0.8, near: true });
    expect(handleWorkLight).toHaveBeenCalledWith({ type: 'fetch' });
    expect(game.lightingUnit).toBe(red);
  });

  it('handles the trailer guide\'s events, from what you are riding (updateTrailerGuide)', () => {
    const riddenUnit = { id: 'red' };
    const trailerGuide = { update: vi.fn(() => [{ type: 'wave' }]) };
    const trailerGuideContext = vi.fn(() => ({ ctx: 1 }));
    const handleTrailerGuide = vi.fn();
    run(trailerGuideFeature, { companions: [{}], trailerGuide, trailerGuideContext, handleTrailerGuide, riddenUnit });
    expect(trailerGuideContext).toHaveBeenCalledWith(riddenUnit);
    expect(trailerGuide.update).toHaveBeenCalledWith(0.1, { ctx: 1 });
    expect(handleTrailerGuide).toHaveBeenCalledWith({ type: 'wave' });
  });

  it('hands back what a girl brings, and sinks a thing lying out in long grass a few times a second (updateLostThings)', () => {
    const item = { model: { position: { x: 100, y: 0, z: 0 }, rotation: { y: 0 }, visible: true } };
    const lost = { update: vi.fn(() => [{ kind: 'leads' }]), kept: {}, p: DEFAULT_LOST_PARAMS, sync: vi.fn() };
    const giveLostBack = vi.fn();
    const values = {
      lost, giveLostBack, lostItems: () => ({ leads: { item, home: { x: 0, z: 0 } } }), onTheGround: () => true, grassCoverAt: () => 1,
      player: { position: { x: 0, z: 0 } }, world: { heightAt: () => 2 },
    };
    const { host } = run(lostThingsFeature, values);
    expect(giveLostBack).toHaveBeenCalledWith('leads', null);
    expect(item.model.position.y).toBeLessThan(2);
    expect(lost.sync).toHaveBeenCalledWith([{ kind: 'leads', x: 100, z: 0, yaw: 0, out: true }]);
    lostThingsFeature.update(host, frame());
    expect(lost.sync).toHaveBeenCalledTimes(1); // the next look is 0.4 s on
    host.wait = 0; // the console's `lose` has it looked at at once
    lostThingsFeature.update(host, frame());
    expect(lost.sync).toHaveBeenCalledTimes(2);
  });
});

describe('the HUD (updateHud)', () => {
  const held = (on = false) => ({ held: on });
  const hitch = () => ({ canHitch: () => false, puller: null });
  const hudGame = (more = {}) => {
    const hud = { setCrosshairVisible: vi.fn(), setPrompt: vi.fn(), setStatus: vi.fn(), toast: vi.fn(), update: vi.fn() };
    return {
      interaction: { focused: null }, player: { isRiding: false, seat: null, position: at(0) }, menu: { isOpen: false },
      seatMoveHost: { prompt: () => null }, herOn: () => ({ name: 'Amy' }), boardUnit: null, riddenUnit: null, pitClimb: null,
      hillClimb: { active: false }, askNear: () => ({}), snowBladeHost: null, hud, input: { usingPad: false },
      bigs: { carriedChain: () => null, isTractor: () => false }, towRope: { state: 'stowed' }, winch: null, towing: { winchTreeLooked: () => null },
      hose: held(), leads: held(), power: { heldBattery: () => null }, heldWood: null, logStack: null, splitterParams: undefined, heldBrushwood: null,
      bonfire: { piled: 0 }, bonfireParams: { heapsNeeded: 3 }, coolantBottle: held(), antiGelBottle: held(), feedBucket: held(), oilBottle: held(),
      plugAdditive: held(), toolbox: held(), can: held(), trailer: { ...hitch(), load: null, rampWant: false, model: { position: at(50) } },
      sprayer: hitch(), spray: undefined, fieldWork: {}, harrows: hitch(), harrow: undefined, tipTrailer: hitch(),
      bench: { hand: { status: () => null } }, units: [], farmMap: { isOpen: false, draw: vi.fn() }, mapMarkers: () => ['you'],
      ...more,
    };
  };

  it('prompts for what you look at, says what you carry and draws the map when it is open', () => {
    const values = hudGame({ interaction: { focused: { prompt: () => 'Pick up' } }, hose: held(true) });
    values.farmMap.isOpen = true;
    run(hudFeature, values);
    expect(values.hud.setPrompt.mock.calls[0][0]).toBe('Pick up');
    expect(values.hud.setStatus).toHaveBeenCalledWith('Hose\nHold [E] to spray, [G] to put it back');
    expect(values.hud.setCrosshairVisible).toHaveBeenCalledWith(true);
    expect(values.hud.update).toHaveBeenCalledWith(0.1);
    expect(values.farmMap.draw).toHaveBeenCalledWith(['you']);
  });

  it('on the back, offers getting off and talking to her, with no crosshair', () => {
    const quad = { speed: 0, position: at(0), takeNote: () => null };
    const values = hudGame({ player: { isRiding: true, seat: 'pillion', position: at(0) }, boardUnit: { quad } });
    run(hudFeature, values);
    expect(values.hud.setCrosshairVisible).toHaveBeenCalledWith(false);
    expect(values.hud.setPrompt.mock.calls[0][0]).toBe('');
  });

  it('passes on a vehicle\'s note to you when you are by it, and the bench\'s guide when nothing else applies', () => {
    const quad = { speed: 0, position: at(3), takeNote: () => 'Clutch!' };
    const values = hudGame({ units: [{ quad }], bench: { hand: { status: () => 'Undo the bolts' } } });
    run(hudFeature, values);
    expect(values.hud.toast).toHaveBeenCalledWith('Clutch!', 2.2);
    expect(values.hud.setStatus).toHaveBeenCalledWith('Undo the bolts');
  });
});

describe('the mirrors (updateMirrors)', () => {
  const view = (count = 2) => ({ live: false, count, setLive: vi.fn(function (on) { this.live = on; }), moving: () => true, render: vi.fn() });

  it('draws one of the ridden vehicle\'s mirrors while you look ahead, and lets every other vehicle\'s go dull', () => {
    const model = new THREE.Object3D(); // facing +z
    const red = { quad: { model } };
    const green = { quad: { model: new THREE.Object3D() } };
    const redView = view();
    const greenView = { ...view(), live: true };
    const camera = new THREE.PerspectiveCamera();
    camera.lookAt(0, 0, 10); // looking the way the quad faces
    const values = {
      riddenUnit: red, mirrorParams: { ...DEFAULT_MIRROR_PARAMS, enabled: 1, budgetMs: 0 }, mirrorViews: new Map([[red, redView], [green, greenView]]),
      mirrorViewOf: () => redView, camera, renderer: {}, scene: {}, companions: [], units: [red, green], trafficHost: null,
    };
    run(mirrorsFeature, values);
    expect(greenView.live).toBe(false);
    expect(redView.live).toBe(true);
    expect(redView.render).toHaveBeenCalledTimes(1);
    expect(redView.render.mock.calls[0][2]).toBe(0);
  });

  it('draws nothing when you are not driving', () => {
    const v = { ...view(), live: true };
    const unit = { quad: { model: new THREE.Object3D() } };
    run(mirrorsFeature, {
      riddenUnit: null, mirrorParams: { ...DEFAULT_MIRROR_PARAMS }, mirrorViews: new Map([[unit, v]]), mirrorViewOf: () => v,
      camera: new THREE.PerspectiveCamera(), renderer: {}, scene: {}, companions: [], units: [unit], trafficHost: null,
    });
    expect(v.live).toBe(false);
    expect(v.render).not.toHaveBeenCalled();
  });
});
