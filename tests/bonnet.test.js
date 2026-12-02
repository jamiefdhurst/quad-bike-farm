import { describe, it, expect } from 'vitest';
import { Bonnet, ENGINE_ACTS, BONNET_WORDS, bonnetPrompt, bonnetPress, hasBonnet, atFront, engineAccess, whoShouts, captureBonnet, restoreBonnet, DEFAULT_BONNET_PARAMS } from '../src/vehicle/bonnet.js';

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

  it('is on the Tor and the Crag only', () => {
    expect(hasBonnet({ landRover: true })).toBe(true);
    expect(hasBonnet({ landRover: true, crag: true })).toBe(true);
    expect(hasBonnet({ car: true })).toBe(false);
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
