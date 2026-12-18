import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { holdOn, askOff, releaseCollected, dropCollected, stillHeld } from '../src/farm/collectionJoin.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';

/**
 * A stand-in game holding a sold Bruin (or a Hartley, `big`) in every list the real one does: units, the girls' list or `bigs`, its prompt and a prompt on one of
 * its parts, stocked, the pod rack with a pod on it, the last vehicle you rode, a girl's quad, a trailer on its hook, and a physics world with its body.
 */
function farm({ big = false } = {}) {
  const model = new THREE.Group();
  const wheel = new THREE.Group();
  model.add(wheel);
  const scene = new THREE.Scene();
  scene.add(model);
  const engine = { on: true, setIgnition(v) { this.on = v; } };
  const body = { handle: 11 };
  const id = big ? 'hartley' : 'bruin';
  const unit = { id, model: id, label: id, spec: { id }, quad: { model, engine, velocity: { x: 0, y: 0, z: 0 }, physics: { body }, pinned: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() } } };
  const other = { id: 'farm300', model: 'farm300', quad: { model: new THREE.Group() } };
  const bodies = new Map([[11, body], [12, {}]]);
  const removed = [];
  const hitch = { hitched: true, unhitch() { this.hitched = false; } };
  const unitPrompt = { unit, target: model, prompt: () => 'Get on' };
  const wheelPrompt = { target: wheel, prompt: () => 'Fit the chains' };
  const otherPrompt = { unit: other, target: other.quad.model, prompt: () => 'Get on' };
  const girl = { quad: unit.quad, quads: [other.quad, unit.quad], onHayRide: false, fsm: { is: () => false } };
  const bigs = new BigFleet();
  const g = {
    units: [other, unit],
    girlUnits: big ? [other] : [other, unit],
    bigs,
    stockedIds: ['farm300', id],
    interaction: { items: [otherPrompt, unitPrompt, wheelPrompt], focused: unitPrompt, clear() { this.focused = null; } },
    podRack: { quadIds: ['farm300', id], at: { analogue: id }, takeOff(q) { if (this.at.analogue === q) this.at.analogue = 'toolbox'; } },
    lastUnit: unit,
    homeUnit: other,
    companions: [girl],
    trailerOf: (q) => (q === unit.quad && hitch.hitched ? hitch : null),
    physics: { getRigidBody: (h) => bodies.get(h), removeRigidBody: (b) => (removed.push(b), bodies.delete(b.handle)) },
    player: { isRiding: false, vehicle: null },
  };
  if (big) bigs.push({ kind: 'tractor', spec: unit.spec, unit, chain: { stowed: false, stow() { this.stowed = true; } } });
  return { g, unit, other, scene, removed, hitch, girl, body };
}

describe('a sold vehicle taken away (#1348)', () => {
  it('leaves no list holding it, quad or tractor, and comes off the physics and the scene', () => {
    for (const big of [false, true]) {
      const { g, unit, other, scene, removed, hitch, girl, body } = farm({ big });
      expect(stillHeld(g, unit)).not.toBeNull();
      releaseCollected(g, unit);
      expect(stillHeld(g, unit)).toBeNull();
      expect(g.interaction.items.map((i) => i.prompt())).toEqual(['Get on']); // the other vehicle's prompt stays
      expect(g.interaction.focused).toBeNull();
      expect(g.girlUnits).toEqual([other]);
      expect(g.bigs.list).toEqual([]);
      expect(g.stockedIds).toEqual(['farm300']);
      expect(g.podRack.at.analogue).toBe('toolbox');
      expect(g.lastUnit).toBe(other);
      expect(girl.quad).toBe(other.quad);
      expect(girl.quads).toEqual([other.quad]); // not hers to choose any more
      expect(hitch.hitched).toBe(false);
      expect(unit.quad.engine.on).toBe(false);
      expect(unit.collecting).toBe(true);
      expect(g.units).toContain(unit); // still drawn on her trailer until she has gone
      dropCollected(g, unit);
      expect(g.units).toEqual([other]);
      expect(removed).toEqual([body]);
      expect(scene.children).not.toContain(unit.quad.model);
      expect(unit.quad.pinned).toBeNull();
      expect(unit.gone).toBe(true);
    }
  });

  it('is held up by you on it, a girl driving or sat on it, or one riding in its back, and asks a sat girl off', () => {
    const { g, unit, girl } = farm();
    expect(holdOn(g, unit)).toBeNull();
    g.player = { isRiding: true, vehicle: { unit } };
    expect(holdOn(g, unit)).toBe('you');
    g.player = { isRiding: false };
    girl.fsm.is = (...s) => s.includes('seated');
    let asked = null;
    girl.requestStandBeside = (q) => (asked = q);
    expect(holdOn(g, unit)).toBe('girl');
    askOff(g, unit);
    expect(asked).toBe(unit.quad);
    girl.fsm.is = (...s) => s.includes('driving');
    expect(holdOn(g, unit)).toBe('driving');
    girl.fsm.is = () => false;
    g.winch = { unit, state: 'stowed', target: null };
    expect(holdOn(g, unit)).toBeNull(); // its own winch stowed holds nothing
    g.winch = { unit: {}, state: 'hooked', target: unit.quad };
    expect(holdOn(g, unit)).toBe('loaded'); // another's winch hooked on it
    g.winch = { unit, state: 'carried', target: null };
    expect(holdOn(g, unit)).toBe('loaded'); // its own cable in your hand
    g.winch = null;
    g.towRope = { state: 'hooked', target: unit.quad, puller: {} };
    expect(holdOn(g, unit)).toBe('loaded'); // on a tow rope
    g.towRope = { state: 'hooked', target: {}, puller: unit.quad };
    expect(holdOn(g, unit)).toBe('loaded'); // towing another on one
    g.towRope = null;
    unit.quad.towed = true;
    expect(holdOn(g, unit)).toBe('loaded'); // on a tractor's chain
    unit.quad.towed = false;
    girl.fsm.is = (...s) => s.includes('cranking');
    expect(holdOn(g, unit)).toBe('driving'); // a girl starting it
    girl.fsm.is = () => false;
    const t = farm({ big: true });
    t.g.bigs.list[0].chain.state = 'hooked';
    expect(holdOn(t.g, t.unit)).toBe('loaded'); // the tractor's own chain on something
    t.g.bigs.list[0].chain.state = 'stowed';
    const mount = {};
    t.g.bigs.list[0].mount = mount;
    t.girl.quad = null;
    t.girl.onHayRide = true;
    t.girl.trailer = mount;
    expect(holdOn(t.g, t.unit)).toBe('girl');
  });
});
