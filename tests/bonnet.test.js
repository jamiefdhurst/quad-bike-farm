import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ToolsHost } from '../src/items/toolsHost.js';
import { FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC, TOR_SPEC, YAK_SPEC } from '../src/vehicle/quadSpecs.js';
import { UtvBed, DEFAULT_UTV_BED_PARAMS } from '../src/vehicle/utvBed.js';
import { ALL_SPECS } from './helpers/vehicleModels.js';
import { Seat, SEAT_ACTS, DEFAULT_SEAT_PARAMS, hasLiftSeat, atBack, seatAccess, seatRideBlock, seatPrompt, seatPress, captureSeat, restoreSeat } from '../src/vehicle/bonnet.js';
import { Bonnet, ENGINE_ACTS, BONNET_WORDS, bonnetPrompt, bonnetPress, hasBonnet, atFront, engineAccess, whoShouts, captureBonnet, restoreBonnet, DEFAULT_BONNET_PARAMS, bonnetActs, BED_ACTS, bedAccess } from '../src/vehicle/bonnet.js';

describe('the bonnet (#920)', () => {
  it('starts shut, lifts onto its stay over its seconds and drops again', () => {
    const b = new Bonnet();
    expect(b.open).toBe(false);
    expect(b.up).toBe(false);
    expect(b.toggle()).toBe('open');
    b.update(DEFAULT_BONNET_PARAMS.seconds / 2);
    expect(b.lift).toBeCloseTo(0.5);
    expect(b.up).toBe(false); // still going up
    b.update(DEFAULT_BONNET_PARAMS.seconds);
    expect(b.up).toBe(true);
    expect(b.toggle()).toBe('close');
    expect(b.up).toBe(false); // the moment it starts down, the engine is shut off from you
    b.update(5);
    expect(b.lift).toBe(0);
  });

  it('is on the Tor, the Crag and the cars (#921), and nothing else', () => {
    expect(hasBonnet({ landRover: true })).toBe(true);
    expect(hasBonnet({ landRover: true, crag: true })).toBe(true);
    for (const spec of [FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC]) expect(hasBonnet(spec), spec.id).toBe(true);
    expect(hasBonnet({})).toBe(false);
  });

  it('says which acts need it up', () => {
    expect(ENGINE_ACTS).toEqual(['dipstick', 'coolant', 'battery', 'toolbox']);
    const b = new Bonnet();
    for (const act of ENGINE_ACTS) expect(engineAccess(b, true, act)).toBe(BONNET_WORDS.shut);
    expect(engineAccess(b, true, 'fuel')).toBeNull(); // the tank is filled from the side, bonnet or no
    b.set(true);
    for (const act of ENGINE_ACTS) {
      expect(engineAccess(b, true, act)).toBeNull();
      expect(engineAccess(b, false, act)).toBe(BONNET_WORDS.side); // up, but you're round the side
    }
    expect(engineAccess(null, false, 'dipstick')).toBeNull(); // a quad has no bonnet in the way
  });

  it('says "Open the bonnet first" when shut', () => {
    expect(BONNET_WORDS.shut).toBe('Open the bonnet first');
  });

  it('knows when you are stood at the front', () => {
    const front = 1.7;
    expect(atFront({ x: 0, z: 2.4 }, front)).toBe(true);
    expect(atFront({ x: 0.8, z: 1.5 }, front)).toBe(true); // at the corner, leaning over the wing
    expect(atFront({ x: 1.4, z: 1.0 }, front)).toBe(false); // by the door
    expect(atFront({ x: 0, z: -2 }, front)).toBe(false); // at the back
    expect(atFront({ x: 0, z: 4 }, front)).toBe(false); // too far out in front to reach
  });

  it('has the nearest girl free to remark shout it', () => {
    const at = { x: 0, z: 0 };
    expect(whoShouts([{ id: 'amy', x: 5, z: 0, canRemark: true }, { id: 'jess', x: 3, z: 0, canRemark: true }], at)).toBe('jess');
    expect(whoShouts([{ id: 'amy', x: 5, z: 0, canRemark: true }, { id: 'jess', x: 3, z: 0, canRemark: false }], at)).toBe('amy');
    expect(whoShouts([{ id: 'amy', x: 50, z: 0, canRemark: true }], at)).toBeNull(); // too far off to see
  });

  it('keeps up or shut in the save', () => {
    const a = new Bonnet();
    a.set(true);
    const saved = JSON.parse(JSON.stringify({ bonnet: captureBonnet(a) }));
    const b = new Bonnet();
    restoreBonnet(b, saved.bonnet);
    expect(b.up).toBe(true);
    restoreBonnet(b, undefined); // an old save says nothing: it stays as it is
    expect(b.up).toBe(true);
    expect(captureBonnet(null)).toBeNull();
  });

  it('gives the prompt at the bonnet in the glossary\'s words', () => {
    const b = new Bonnet();
    expect(bonnetPrompt({ bonnet: null, front: true, held: null })).toBeNull(); // a quad: its usual prompt
    expect(bonnetPrompt({ bonnet: b, front: true, held: null })).toEqual({ action: 'Open the bonnet', keys: [] });
    expect(bonnetPrompt({ bonnet: b, front: false, held: null })).toBeNull(); // round the side: get in, as ever
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'coolant' })).toEqual({ info: 'Open the bonnet first', keys: [['G', 'Put the bottle down']] });
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'toolbox' })).toEqual({ info: 'Open the bonnet first', keys: [['G', 'Put the toolbox down']] });
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'battery' }).info).toBe('Open the bonnet first');
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'booster' }).info).toBe('Open the bonnet first');
    expect(bonnetPrompt({ bonnet: b, front: true, held: 'toolbox' })).toEqual({ action: 'Open the bonnet', keys: [['G', 'Put the toolbox down']] }); // E lifts it first
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'can' })).toBeNull(); // the tank is filled from the side
    b.set(true);
    expect(bonnetPrompt({ bonnet: b, front: true, held: null })).toEqual({ action: 'Close the bonnet', keys: [] });
    expect(bonnetPrompt({ bonnet: b, front: true, held: 'coolant' })).toBeNull(); // the bottle's own prompt: hold E to top it up
    expect(bonnetPrompt({ bonnet: b, front: false, held: 'coolant' })).toEqual({ info: 'Go round to the front, to the engine', keys: [['G', 'Put the bottle down']] });
  });

  it('lifts or drops it on a press of E at the front, and leaves E to the thing in your hands once it is up', () => {
    const b = new Bonnet();
    expect(bonnetPress({ bonnet: b, front: true, held: null })).toBe('toggle');
    expect(bonnetPress({ bonnet: b, front: false, held: null })).toBeNull();
    expect(bonnetPress({ bonnet: b, front: true, held: 'toolbox' })).toBe('toggle');
    expect(bonnetPress({ bonnet: null, front: true, held: null })).toBeNull();
    b.set(true);
    expect(bonnetPress({ bonnet: b, front: true, held: null })).toBe('toggle');
    expect(bonnetPress({ bonnet: b, front: true, held: 'toolbox' })).toBeNull(); // E opens the toolbox on it
    expect(bonnetPress({ bonnet: b, front: true, held: 'can' })).toBeNull();
  });
});

describe('the cars\' bonnets (#921)', () => {
  // A stand-in game round one car, you stood at `at` in its own frame (+z forward).
  const setUp = (spec, at, open = false) => {
    const bonnet = new Bonnet();
    bonnet.set(open);
    const unit = { spec, label: spec.id, quad: { bonnet, position: { x: 0, z: 0 }, model: { worldToLocal: (v) => v } } };
    const g = {
      player: { position: new THREE.Vector3(at.x, 0, at.z), isRiding: false },
      toolbox: { held: false }, coolantBottle: { held: false }, can: { held: false }, antiGelBottle: { held: false }, hose: { held: false }, leads: { held: false },
      power: { heldBattery: () => null },
      audioHub: { useCue: vi.fn() },
      hud: { toast: vi.fn() },
      companions: [],
      riddenUnit: null,
    };
    return { g, unit, bonnet, tools: new ToolsHost(g) };
  };

  it.each([['Finch', FINCH_SPEC, 1.8], ['Griffin', GRIFFIN_SPEC, 1.88], ['Vauclair', VAUCLAIR_SPEC, 1.95]])('keeps the %s\'s dipstick, coolant, battery and toolbox off its engine until the bonnet is up and you are at its nose', (_, spec, nose) => {
    const side = setUp(spec, { x: 1.4, z: 0.2 }); // by the driver's door
    for (const act of ENGINE_ACTS) expect(side.tools.engineBlocked(side.unit, act), act).toBe('Open the bonnet first');
    side.tools.dipstick(side.unit, { wasPressed: (k) => k === 'KeyY', isDown: () => false }, 0.1);
    expect(side.g.hud.toast).toHaveBeenCalledWith('Open the bonnet first');
    side.bonnet.set(true);
    for (const act of ENGINE_ACTS) expect(side.tools.engineBlocked(side.unit, act), act).toBe('Go round to the front, to the engine');
    const front = setUp(spec, { x: 0, z: nose + 0.6 });
    expect(front.tools.bonnetPrompt(front.unit)).toEqual({ action: 'Open the bonnet', keys: [] }); // the same words and key as the Tor's
    expect(front.tools.pressAtBonnet(front.unit)).toBe(true);
    expect(front.g.audioHub.useCue).toHaveBeenCalledWith('latch'); // and the same sound
    expect(front.bonnet.open).toBe(true);
    front.bonnet.set(true);
    for (const act of ENGINE_ACTS) expect(front.tools.engineBlocked(front.unit, act), act).toBeNull();
  });

  it('keeps a car\'s bonnet left up in the save, and an older save with none leaves it shut', () => {
    const a = new Bonnet();
    a.set(true);
    const saved = JSON.parse(JSON.stringify({ bonnet: captureBonnet(hasBonnet(FINCH_SPEC) ? a : null) }));
    expect(saved.bonnet).toBe(true);
    const b = new Bonnet();
    restoreBonnet(b, saved.bonnet);
    expect(b.up).toBe(true);
    const c = new Bonnet();
    restoreBonnet(c, null); // a save from before #921 kept null for a car
    expect(c.open).toBe(false);
  });

  it('finds the front at each car\'s own nose, not the Tor\'s', () => {
    const tor = setUp(TOR_SPEC, { x: 0, z: 1.95 + 1.5 }); // a step and a half out from the Vauclair's nose is too far from a Tor's wings
    const vauclair = setUp(VAUCLAIR_SPEC, { x: 0, z: 1.95 + 1.5 });
    expect(tor.tools.atBonnet(tor.unit).front).toBe(false);
    expect(vauclair.tools.atBonnet(vauclair.unit).front).toBe(true);
  });
});

describe('a quad\'s seat (#922)', () => {
  it('starts clipped on, lifts off over its seconds, and nobody rides until it is back on all the way', () => {
    const s = new Seat();
    expect(s.seated).toBe(true);
    expect(s.isOff).toBe(false);
    expect(s.toggle()).toBe('off');
    expect(s.seated).toBe(false); // the moment the catch is pulled
    s.update(DEFAULT_SEAT_PARAMS.seconds / 2);
    expect(s.lift).toBeCloseTo(0.5);
    expect(s.isOff).toBe(false); // still on its way down to the ground
    s.update(DEFAULT_SEAT_PARAMS.seconds);
    expect(s.isOff).toBe(true);
    expect(s.toggle()).toBe('on');
    expect(s.isOff).toBe(false);
    s.update(DEFAULT_SEAT_PARAMS.seconds / 2);
    expect(s.seated).toBe(false); // not clipped on yet
    s.update(DEFAULT_SEAT_PARAMS.seconds);
    expect(s.seated).toBe(true);
  });

  it('is on every four-wheeled quad and nothing else', () => {
    const lifts = ALL_SPECS.filter(hasLiftSeat).map((s) => s.id).sort();
    expect(lifts).toEqual(['adder', 'asp', 'bruin', 'farm300', 'hornet', 'rb300', 'ursa']);
    expect(hasLiftSeat(null)).toBe(false);
  });

  it('keeps the battery, its terminals and the air filter shut away until it is off', () => {
    const s = new Seat();
    for (const act of SEAT_ACTS) expect(seatAccess(s, act), act).toBe('Take the seat off first');
    expect(seatAccess(s, 'tyres')).toBeNull(); // the rest of the toolbox isn't under the seat
    expect(seatAccess(null, 'battery')).toBeNull(); // nor is anything on a vehicle without one
    s.toggle();
    expect(seatAccess(s, 'battery')).toBe('Take the seat off first'); // still coming off
    s.update(10);
    for (const act of SEAT_ACTS) expect(seatAccess(s, act), act).toBeNull();
  });

  it('stops anyone getting on while it is off, or not yet back on', () => {
    const s = new Seat();
    expect(seatRideBlock(s)).toBeNull();
    expect(seatRideBlock(null)).toBeNull();
    s.set(true);
    expect(seatRideBlock(s)).toBe('Put the seat back on first');
    s.toggle();
    s.update(0.1);
    expect(seatRideBlock(s)).toBe('Put the seat back on first');
  });

  it('counts you at the back only behind the quad\'s tail and within reach of it', () => {
    const tail = -1.1;
    expect(atBack({ x: 0, z: -1.6 }, tail)).toBe(true);
    expect(atBack({ x: 0.8, z: -1.0 }, tail)).toBe(true);
    expect(atBack({ x: 0, z: 0 }, tail)).toBe(false); // beside the footboard: that's for getting on
    expect(atBack({ x: 0, z: -3 }, tail)).toBe(false); // too far back
    expect(atBack({ x: 1.5, z: -1.4 }, tail)).toBe(false); // off to the side
  });

  it('takes the seat off or puts it back with E at the back, hands free', () => {
    const s = new Seat();
    expect(seatPrompt({ seat: s, back: true, held: null })).toEqual({ action: 'Take the seat off' });
    expect(seatPress({ seat: s, back: true, held: null })).toBe('toggle');
    expect(seatPress({ seat: s, back: false, held: null })).toBeNull();
    expect(seatPress({ seat: s, back: true, held: 'battery' })).toBeNull(); // E is for the battery in your hands
    expect(seatPrompt({ seat: s, back: false, held: null })).toBeNull(); // round the side: the quad's own prompt
    s.set(true);
    expect(seatPrompt({ seat: s, back: true, held: null })).toEqual({ action: 'Put the seat back' });
    expect(seatPrompt({ seat: null, back: true, held: null })).toBeNull();
  });

  it('says to take the seat off first with a battery or the pack in your hands', () => {
    const s = new Seat();
    expect(seatPrompt({ seat: s, back: false, held: 'battery' })).toEqual({ info: 'Take the seat off first', keys: [['G', 'Put the battery down']] });
    expect(seatPrompt({ seat: s, back: true, held: 'booster' })).toEqual({ info: 'Take the seat off first', keys: [['G', 'Put the pack down']] });
    s.set(true);
    expect(seatPrompt({ seat: s, back: false, held: 'battery' })).toBeNull(); // off: the battery's own prompt fits it
  });

  it('is kept in the save, off or on, and an older save leaves it on', () => {
    const s = new Seat();
    s.set(true);
    expect(captureSeat(s)).toBe(true);
    expect(captureSeat(null)).toBeNull();
    const back = new Seat();
    restoreSeat(back, captureSeat(s));
    expect(back.isOff).toBe(true);
    const old = new Seat();
    restoreSeat(old, undefined);
    expect(old.seated).toBe(true);
  });
});

describe('a quad\'s seat in play (#922)', () => {
  // A stand-in game round one quad, you stood at `at` in its own frame (+z forward), its tail at z -1.1.
  const setUp = (at, { off = false, held = null } = {}) => {
    const liftSeat = new Seat();
    liftSeat.set(off);
    const unit = { spec: { id: 'farm300' }, label: 'Farm 300', quad: { liftSeat, bonnet: null, position: { x: 0, z: 0 }, model: { worldToLocal: (v) => v, userData: { seatLift: { tail: -1.1 } } } } };
    const pack = held === 'battery' ? { unitId: 'farm300' } : held === 'booster' ? { unitId: 'booster' } : null;
    const g = {
      player: { position: new THREE.Vector3(at.x, 0, at.z), isRiding: false },
      toolbox: { held: held === 'toolbox' }, coolantBottle: { held: false }, can: { held: false }, antiGelBottle: { held: false }, hose: { held: false }, leads: { held: false },
      power: { heldBattery: () => pack },
      audioHub: { useCue: vi.fn() },
      hud: { toast: vi.fn() },
      companions: [],
      riddenUnit: null,
    };
    return { g, unit, liftSeat, tools: new ToolsHost(g) };
  };

  it('takes the seat off with E at the back, with the latch, and puts it back the same way', () => {
    const back = setUp({ x: 0, z: -1.5 });
    expect(back.tools.seatPrompt(back.unit)).toEqual({ action: 'Take the seat off' });
    expect(back.tools.pressAtSeat(back.unit)).toBe(true);
    expect(back.g.audioHub.useCue).toHaveBeenCalledWith('latch');
    expect(back.liftSeat.off).toBe(true);
    back.liftSeat.update(10);
    expect(back.tools.seatPrompt(back.unit)).toEqual({ action: 'Put the seat back' });
    expect(back.tools.pressAtSeat(back.unit)).toBe(true);
    expect(back.liftSeat.off).toBe(false);
  });

  it('leaves E beside the footboard for getting on', () => {
    const side = setUp({ x: 0.9, z: 0 });
    expect(side.tools.seatPrompt(side.unit)).toBeNull();
    expect(side.tools.pressAtSeat(side.unit)).toBe(false);
    expect(side.liftSeat.off).toBe(false);
  });

  it('keeps a battery in your hands, or the pack, off it until the seat is off, from anywhere round it', () => {
    for (const held of ['battery', 'booster']) {
      const s = setUp({ x: 0.9, z: 0 }, { held });
      expect(s.tools.seatPrompt(s.unit).info).toBe('Take the seat off first');
      expect(s.tools.pressAtSeat(s.unit), held).toBe(true); // E is spent on nothing: the prompt says why
      expect(s.tools.engineBlocked(s.unit, 'battery')).toBe('Take the seat off first');
      const off = setUp({ x: 0.9, z: 0 }, { held, off: true });
      expect(off.tools.seatPrompt(off.unit)).toBeNull(); // the battery's own prompt
      expect(off.tools.pressAtSeat(off.unit)).toBe(false);
      expect(off.tools.engineBlocked(off.unit, 'battery')).toBeNull();
    }
  });

  it('leaves the toolbox in your hands to its own prompt, and the dipstick and the coolant alone', () => {
    const s = setUp({ x: 0, z: -1.5 }, { held: 'toolbox' });
    expect(s.tools.seatPrompt(s.unit)).toBeNull();
    expect(s.tools.pressAtSeat(s.unit)).toBe(false);
    expect(s.tools.engineBlocked(s.unit, 'dipstick')).toBeNull();
    expect(s.tools.engineBlocked(s.unit, 'coolant')).toBeNull();
  });

  it('says to put the seat back on first where E would get you on, keeping the tank\'s key', () => {
    const s = setUp({ x: 0.9, z: 0 }, { off: true });
    s.tools.stickKey = () => 'Pull the dipstick';
    s.tools.tankKey = () => 'Look in the tank';
    expect(s.tools.seatOffPrompt(s.unit)).toEqual({ info: 'Put the seat back on first', keys: [['U', 'Look in the tank']] });
    s.unit.quad.sump = {};
    expect(s.tools.seatOffPrompt(s.unit).keys[0]).toEqual(['Y', 'Pull the dipstick']);
    const on = setUp({ x: 0.9, z: 0 });
    expect(on.tools.seatOffPrompt(on.unit)).toBeNull();
  });

  it('does nothing to the seat while you ride it or someone sits on it', () => {
    const s = setUp({ x: 0, z: -1.5 });
    s.unit.quad.passenger = {};
    expect(s.tools.seatPrompt(s.unit)).toBeNull();
    expect(s.tools.pressAtSeat(s.unit)).toBe(false);
  });
});

describe('the Yak: its engine under the bed, its bonnet over the cooling (#924)', () => {
  // A stand-in game round the Yak, you stood at `at` in its own frame (+z forward), the bed down unless `tipped`.
  const setUp = (at, { open = false, tipped = false, toolbox = false } = {}) => {
    const bonnet = new Bonnet(undefined, bonnetActs(YAK_SPEC));
    bonnet.set(open);
    const tipBed = new UtvBed({ ...DEFAULT_UTV_BED_PARAMS });
    tipBed.set(tipped);
    const unit = { spec: YAK_SPEC, label: 'Yak', quad: { bonnet, tipBed, position: { x: 0, z: 0 }, model: { worldToLocal: (v) => v } } };
    const g = {
      player: { position: new THREE.Vector3(at.x, 0, at.z), isRiding: false },
      toolbox: { held: toolbox }, coolantBottle: { held: false }, can: { held: false }, antiGelBottle: { held: false }, hose: { held: false }, leads: { held: false },
      power: { heldBattery: () => null },
      audioHub: { useCue: vi.fn() },
      hud: { toast: vi.fn() },
      companions: [],
      riddenUnit: null,
    };
    return { g, unit, bonnet, tipBed, tools: new ToolsHost(g) };
  };
  const side = { x: 1.2, z: -0.4 };
  const nose = { x: 0, z: 1.41 + 0.6 };

  it('gives the Yak a bonnet that covers only the coolant, and every other bonnet the whole engine', () => {
    expect(hasBonnet(YAK_SPEC)).toBe(true);
    expect(bonnetActs(YAK_SPEC)).toEqual(['coolant']);
    expect(bonnetActs(TOR_SPEC)).toEqual(ENGINE_ACTS);
    const b = new Bonnet(undefined, bonnetActs(YAK_SPEC));
    expect(engineAccess(b, true, 'coolant')).toBe('Open the bonnet first');
    for (const act of ['dipstick', 'battery', 'toolbox']) expect(engineAccess(b, true, act), act).toBeNull(); // not under it
  });

  it('needs the bed most of the way up for the dipstick, the toolbox and the air filter, and says so', () => {
    expect(BED_ACTS).toEqual(['dipstick', 'toolbox', 'filter']);
    const bed = new UtvBed({ ...DEFAULT_UTV_BED_PARAMS });
    for (const act of BED_ACTS) expect(bedAccess(bed, act), act).toBe('Tip the bed up first');
    expect(bedAccess(bed, 'coolant')).toBeNull(); // the bonnet's
    expect(bedAccess(null, 'dipstick')).toBeNull(); // nothing without a bed
    bed.toggle(0);
    bed.update(DEFAULT_UTV_BED_PARAMS.riseSeconds * 0.5, { speed: 0 });
    expect(bedAccess(bed, 'dipstick')).toBe('Tip the bed up first'); // half way: still on its way
    bed.update(DEFAULT_UTV_BED_PARAMS.riseSeconds, { speed: 0 });
    for (const act of BED_ACTS) expect(bedAccess(bed, act), act).toBeNull();
  });

  it('stops the dipstick and the toolbox at the Yak with the bed down, from anywhere round it, and lets them with it up', () => {
    const down = setUp(side);
    expect(down.tools.engineBlocked(down.unit, 'dipstick')).toBe('Tip the bed up first');
    expect(down.tools.stickKey(down.unit)).toBe('Tip the bed up first');
    down.tools.dipstick(down.unit, { wasPressed: (k) => k === 'KeyY', isDown: () => false }, 0.1);
    expect(down.g.hud.toast).toHaveBeenCalledWith('Tip the bed up first');
    const box = setUp(side, { toolbox: true });
    expect(box.tools.bedPrompt(box.unit)).toEqual({ info: 'Tip the bed up first', keys: [['G', 'Put the toolbox down']] });
    expect(box.tools.pressAtBed(box.unit)).toBe(true); // E is spent: the toolbox stays shut
    expect(box.tools.bonnetPrompt(box.unit)).toBeNull(); // the bonnet has nothing to do with the toolbox on the Yak
    const atNose = setUp(nose, { toolbox: true });
    expect(atNose.tools.bonnetPrompt(atNose.unit)).toBeNull(); // not "Open the bonnet" with the toolbox at its nose
    expect(atNose.tools.pressAtBonnet(atNose.unit)).toBe(false);
    expect(atNose.bonnet.open).toBe(false);
    const up = setUp(side, { tipped: true, toolbox: true });
    expect(up.tools.engineBlocked(up.unit, 'dipstick')).toBeNull();
    expect(up.tools.engineBlocked(up.unit, 'filter')).toBeNull();
    expect(up.tools.bedPrompt(up.unit)).toBeNull(); // the toolbox's own prompt stands
    expect(up.tools.pressAtBed(up.unit)).toBe(false); // and E opens it
  });

  it('keeps the coolant top-up waiting on the Yak\'s bonnet and you at its nose, with the same prompt and sound as the Tor\'s', () => {
    const s = setUp(side);
    expect(s.tools.engineBlocked(s.unit, 'coolant')).toBe('Open the bonnet first');
    const f = setUp(nose);
    expect(f.tools.bonnetPrompt(f.unit)).toEqual({ action: 'Open the bonnet', keys: [['Y', 'Tip the bed up first'], ['T', 'Tip the bed']] }); // the dipstick's key says where it is, and T is the way there
    expect(f.tools.pressAtBonnet(f.unit)).toBe(true);
    expect(f.g.audioHub.useCue).toHaveBeenCalledWith('latch');
    expect(f.bonnet.open).toBe(true);
    f.bonnet.set(true);
    expect(f.tools.engineBlocked(f.unit, 'coolant')).toBeNull();
    expect(f.tools.engineBlocked(f.unit, 'battery')).toBeNull(); // under the bench, as ever
  });

  it('keeps the Yak\'s bonnet left up in the save, as the Tor\'s', () => {
    const a = new Bonnet(undefined, bonnetActs(YAK_SPEC));
    a.set(true);
    const b = new Bonnet(undefined, bonnetActs(YAK_SPEC));
    restoreBonnet(b, JSON.parse(JSON.stringify(captureBonnet(a))));
    expect(b.up).toBe(true);
  });
});
