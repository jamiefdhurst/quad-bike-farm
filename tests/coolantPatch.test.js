import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { coolantLeakFeature } from '../src/vehicle/coolantLeakFeature.ts';
import { standInGame } from './helpers/standInGame.js';
import { CompanionVoice } from '../src/npc/companionVoice.ts';

// The coolant leak's feature on a stand-in game (#1890): just what it reads.
const host = (engine, at = { x: 12, z: -30 }) => coolantLeakFeature.setup(standInGame(coolantLeakFeature, {
  units: [{ id: 'adder', quad: { position: new THREE.Vector3(at.x, 0, at.z) }, engine: { params: { waterCooled: true }, isRunning: true, events: [], coolantPuddle: 0, ...engine } }],
  scene: { add: () => {} },
  world: { heightAt: () => 2 },
}));
const step = (h) => coolantLeakFeature.update(h, { dt: 0.1 });

describe('the damp patch from a boil-over (#1292)', () => {
  it('lands under a running vehicle that boils over, not at the origin', () => {
    const h = host({ coolantPuddle: 0.5, events: [{ type: 'boilOver' }] });
    step(h);
    const patch = h.patches.get('adder');
    expect(patch.position.x).toBe(12);
    expect(patch.position.z).toBe(-30);
    expect(patch.visible).toBe(true);
  });

  it('moves an old dried patch to where it boils over now', () => {
    const h = host({ coolantPuddle: 0.5 });
    step(h); // made where it stands
    const unit = h.game.units[0];
    unit.quad.position.set(40, 0, 5);
    unit.engine.coolantPuddle = 0.6;
    step(h);
    expect(h.patches.get('adder').position.x).toBe(12); // a grown patch stays put while it runs
    unit.engine.events = [{ type: 'boilOver' }];
    step(h);
    expect(h.patches.get('adder').position.x).toBe(40);
  });
});

describe('what Amy says about the patch', () => {
  // A stand-in voice: just what `watchCoolant` reads.
  const voice = () => ({
    companion: { params: { coolantJumpRange: 4, coolantSeeRange: 8, dripSmellChance: 1e6 }, isSeated: false, fsm: { is: () => false }, availability: () => ({ settled: true }) },
    head: new THREE.Vector3(1, 0, 0),
    chatter: { time: 0 },
    say: vi.fn(() => true),
  });
  const said = (leak) => {
    const v = voice();
    const unit = { id: 'adder', quad: { position: new THREE.Vector3() }, engine: { params: { waterCooled: true }, events: [], isRunning: false, steam: 0, coolantLeak: leak } };
    CompanionVoice.prototype.watchCoolant.call(v, 1, unit, {}, { coolantPatches: new Map([['adder', { visible: true }]]) });
    return v.say.mock.calls.map((c) => c[0]);
  };

  it('reads a leak from the patch, but not a boil-over\'s spill on a sound radiator', () => {
    expect(said(1)).toContain('coolantDamp');
    expect(said(0)).not.toContain('coolantDamp');
  });
});
