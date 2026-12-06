import { describe, it, expect } from 'vitest';
import { donPose, donLength, DON_STEPS, DON_LABELS } from '../src/npc/helmetDon.js';
import { DEFAULT_HEADGEAR_PARAMS } from '../src/npc/headgear.js';

const p = DEFAULT_HEADGEAR_PARAMS;

describe('putting a helmet on (helmetDon.js)', () => {
  it('takes a short sequence: lifted on, then the strap, then the goggles', () => {
    const len = donLength(p);
    expect(len).toBeGreaterThan(1.5);
    expect(len).toBeLessThan(4);
    const seen = [];
    for (let t = 0; t < len; t += 0.02) {
      const s = donPose(t, p).step;
      if (seen[seen.length - 1] !== s) seen.push(s);
    }
    expect(seen).toEqual(['lift', 'strap', 'goggles']);
    expect(DON_STEPS.every((s) => DON_LABELS[s])).toBe(true);
    expect(donPose(len + 0.01, p)).toMatchObject({ step: null, done: true, k: 0 });
  });

  it('lifts the helmet up over her head and down onto it, rather than it appearing there', () => {
    const start = donPose(0, p).helmet;
    expect(start.y).toBeLessThan(-0.3); // in front of her chest
    let highest = -Infinity;
    for (let t = 0; t < p.donLift; t += 0.02) highest = Math.max(highest, donPose(t, p).helmet.y);
    expect(highest).toBeGreaterThan(0.1); // up over her head
    expect(donPose(p.donLift - 0.001, p).helmet.y).toBeCloseTo(0, 2); // and down onto it
    expect(donPose(p.donLift + 0.1, p).helmet).toEqual({ y: 0, z: 0, tilt: 0 });
    // It moves smoothly: no jump of more than a few centimetres a frame.
    let last = donPose(0, p).helmet;
    for (let t = 1 / 60; t < donLength(p); t += 1 / 60) {
      const h = donPose(t, p).helmet;
      expect(Math.hypot(h.y - last.y, h.z - last.z)).toBeLessThan(0.05);
      last = h;
    }
  });

  it('has both hands on it the whole way, with the hands moving smoothly from the shell to the strap to the goggles', () => {
    let last = donPose(0, p).hand;
    for (let t = 1 / 60; t < donLength(p); t += 1 / 60) {
      const h = donPose(t, p).hand;
      expect(Math.hypot(h.x - last.x, h.y - last.y, h.z - last.z)).toBeLessThan(0.04);
      last = h;
    }
    expect(donPose(0.5, p).k).toBe(1);
    expect(donPose(p.donLift + p.donStrap / 2, p).hand.y).toBeLessThan(-0.12); // at her chin for the strap
  });

  it('pulls Amy\'s goggles down only after the strap, and leaves Jess\'s up on the shell', () => {
    expect(donPose(0.2, p, 'down').goggles).toBe(0);
    expect(donPose(p.donLift + p.donStrap - 0.01, p, 'down').goggles).toBe(0);
    expect(donPose(donLength(p) - 0.05, p, 'down').goggles).toBeGreaterThan(0.95);
    expect(donPose(donLength(p) + 1, p, 'down').goggles).toBe(1);
    for (let t = 0; t < donLength(p) + 1; t += 0.1) expect(donPose(t, p, 'up').goggles).toBe(0);
  });
});

describe('when she puts it on (companionDonning.helmetOnHead)', async () => {
  const { donningMethods } = await import('../src/npc/companionDonning.js');
  const girl = (id) => {
    const attended = [];
    const g = Object.assign(Object.create(donningMethods), {
      character: { id }, heading: 0, helmetWasOn: undefined, donning: null,
      root: { getWorldPosition: (v) => v.set(0, 0, 0) },
      attend: (at, o) => attended.push(o),
      setUnderHelmet(v) { this.under = v; },
    });
    g.attended = attended;
    return g;
  };

  it('starts as the helmet goes on her head, not on the first frame after a load when it was on already', () => {
    const amy = girl('amy');
    expect(amy.helmetOnHead(true, p)).toBeNull(); // loaded wearing it
    expect(amy.donning).toBeNull();
    amy.helmetOnHead(false, p);
    const pose = amy.helmetOnHead(true, p);
    expect(pose).toMatchObject({ step: 'lift' });
    expect(amy.donning.goggles).toBe('down');
    expect(amy.attended[0].seconds).toBeCloseTo(donLength(p));
    expect(amy.donText()).toBe(DON_LABELS.lift);
    expect(amy.under).toBe(true); // her ponytail out under it
    expect(girl('jess').helmetOnHead(false, p)).toBeNull();
  });

  it('stops if it comes off part way, and Jess keeps her goggles up', () => {
    const jess = girl('jess');
    jess.helmetOnHead(false, p);
    jess.helmetOnHead(true, p);
    expect(jess.donning.goggles).toBe('up');
    jess.helmetOnHead(false, p);
    expect(jess.donning).toBeNull();
    expect(jess.donText()).toBe('not putting it on');
  });
});
