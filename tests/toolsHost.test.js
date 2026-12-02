import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ToolsHost } from '../src/items/toolsHost.js';
import { Bonnet } from '../src/vehicle/bonnet.js';

const host = () => ({
  player: { position: { x: 10, z: 20 }, yaw: 0 },
  can: { putDown: vi.fn() },
  toolbox: { putDown: vi.fn() },
});

describe('putting things down', () => {
  it('puts the toolbox just behind where you face, the way you face', () => {
    const g = host();
    new ToolsHost(g).putToolboxDown();
    const [spot, yaw] = g.toolbox.putDown.mock.calls[0];
    expect(spot.x).toBeCloseTo(10);
    expect(spot.z).toBeCloseTo(19.3);
    expect(yaw).toBe(0);
  });

  it('lays the jerry can across', () => {
    const g = host();
    new ToolsHost(g).putCanDown();
    expect(g.can.putDown.mock.calls[0][1]).toBeCloseTo(Math.PI / 2);
  });
});

describe('the Tor\'s and Crag\'s bonnet (#920)', () => {
  const setUp = ({ front = true, open = false } = {}) => {
    const bonnet = new Bonnet();
    bonnet.set(open);
    const unit = { spec: { landRover: true }, label: 'Tor', quad: { bonnet, position: { x: 0, z: 0 }, model: { worldToLocal: (v) => v } } };
    const say = vi.fn();
    const g = {
      player: { position: new THREE.Vector3(0, 0, front ? 2.4 : 0), isRiding: false },
      toolbox: { held: false }, coolantBottle: { held: false }, can: { held: false }, antiGelBottle: { held: false }, hose: { held: false }, leads: { held: false },
      power: { heldBattery: () => null },
      audioHub: { useCue: vi.fn() },
      hud: { toast: vi.fn() },
      companions: [{ character: { id: 'amy' }, root: { position: { x: 3, z: 0 } }, availability: () => ({ canRemark: true }), voice: { say } }],
      riddenUnit: null,
    };
    return { g, unit, bonnet, say, tools: new ToolsHost(g) };
  };

  it('lifts it with E at the front, with the latch, and leaves E to the toolbox once it is up', () => {
    const { g, unit, bonnet, tools } = setUp();
    expect(tools.pressAtBonnet(unit)).toBe(true);
    expect(bonnet.open).toBe(true);
    expect(g.audioHub.useCue).toHaveBeenCalledWith('latch');
    bonnet.set(true);
    g.toolbox.held = true;
    expect(tools.pressAtBonnet(unit)).toBe(false); // E opens the toolbox on it
    expect(bonnet.open).toBe(true);
  });

  it('spends E and does nothing round the side with something for the engine, the prompt saying why', () => {
    const { g, unit, bonnet, tools } = setUp({ front: false });
    g.toolbox.held = true;
    expect(tools.pressAtBonnet(unit)).toBe(true);
    expect(bonnet.open).toBe(false);
    expect(tools.bonnetPrompt(unit)).toEqual({ info: 'Open the bonnet first', keys: [['G', 'Put the toolbox down']] });
  });

  it('keeps the coolant and the battery off the engine until it is up and you are at the front', () => {
    const { unit, bonnet, tools } = setUp({ front: false });
    expect(tools.engineBlocked(unit, 'coolant')).toBe('Open the bonnet first');
    expect(tools.engineBlocked(unit, 'battery')).toBe('Open the bonnet first');
    bonnet.set(true);
    expect(tools.engineBlocked(unit, 'coolant')).toBe('Go round to the front, to the engine');
    const atFront = setUp({ open: true });
    expect(atFront.tools.engineBlocked(atFront.unit, 'coolant')).toBeNull();
  });

  it('won\'t pull the dipstick with it shut, and says so on Y and in the prompt', () => {
    const { g, unit, tools } = setUp();
    tools.dipstick(unit, { wasPressed: (k) => k === 'KeyY', isDown: () => false }, 0.1);
    expect(g.hud.toast).toHaveBeenCalledWith('Open the bonnet first');
    expect(tools.dip ?? null).toBeNull();
    expect(tools.stickKey(unit)).toBe('Open the bonnet first');
  });

  it('leaves a tipped one, or one someone is at the wheel of, to its usual prompt', () => {
    const { unit, tools } = setUp();
    unit.quad.isTipped = true;
    expect(tools.bonnetPrompt(unit)).toBeNull();
    unit.quad.isTipped = false;
    unit.quad.driver = {};
    expect(tools.pressAtBonnet(unit)).toBe(false);
  });

  it('has a girl shout once when you sit in at the wheel with it up, and not with it shut', () => {
    const { g, unit, say, tools } = setUp({ open: true });
    tools.watchBonnet();
    expect(say).not.toHaveBeenCalled(); // stood beside it
    g.player.isRiding = true;
    g.riddenUnit = unit;
    tools.watchBonnet();
    tools.watchBonnet();
    expect(say).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledWith('shoutBonnet', { urgent: true });
    const shut = setUp();
    shut.g.player.isRiding = true;
    shut.g.riddenUnit = shut.unit;
    shut.tools.watchBonnet();
    expect(shut.say).not.toHaveBeenCalled();
  });
});
