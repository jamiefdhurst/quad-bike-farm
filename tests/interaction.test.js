import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Interaction } from '../src/interaction/interaction.ts';

const box = (x, y, z, w, h, d) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, y, z);
  m.updateMatrixWorld(true);
  return m;
};
// Looking down -z from the origin.
const prompt = () => 'Use it';
const feedback = 'own';
const player = { getViewRay: (ray) => ray.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)) };

describe('what you are looking at', () => {
  it('prefers the nearer thing', () => {
    const i = new Interaction();
    const far = i.add({ target: box(0, 0, -4, 1, 1, 1), prompt, feedback });
    const near = i.add({ target: box(0, 0, -2, 1, 1, 1), prompt, feedback });
    expect(i.update(player, 6)).toBe(near);
    expect(far).not.toBe(near);
  });

  it('lets a higher priority hit win over a nearer one (the toolbox behind the bench box)', () => {
    const i = new Interaction();
    const bench = i.add({ target: box(0, 0, -2, 3, 1, 1), prompt, feedback });
    const toolbox = i.add({ target: box(0, 0, -3, 0.5, 0.4, 0.3), priority: 1, prompt, feedback });
    expect(i.update(player, 6)).toBe(toolbox);
    expect(bench).not.toBe(toolbox);
  });

  it('can look for a person only, past a nearer thing', () => {
    const i = new Interaction();
    i.add({ target: box(0, 0, -2, 1, 1, 1), prompt, feedback });
    const her = i.add({ target: box(0, 0, -4, 1, 1, 1), person: {}, prompt, feedback });
    expect(i.update(player, 6, (x) => x.person)).toBe(her);
    expect(i.update(player, 6, () => false)).toBe(null);
  });

  it('refuses a thing that gives nothing back, so nothing can be used in silence', () => {
    const i = new Interaction();
    expect(() => i.add({ target: box(0, 0, -2, 1, 1, 1), prompt })).toThrow(/feedback/);
  });

  it('refuses a thing with no prompt, so nothing can be used without saying so', () => {
    const i = new Interaction();
    expect(() => i.add({ target: box(0, 0, -2, 1, 1, 1) })).toThrow(/prompt/);
  });
});

describe('a near-miss cone of its own (#2118)', () => {
  // A small ball, a part on the vehicle, `degrees` to the right of the look at `far` m, just in front of the vehicle's box.
  const ball = (degrees, far = 1.5) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6));
    const a = (degrees * Math.PI) / 180;
    m.position.set(Math.sin(a) * far, 0, -Math.cos(a) * far);
    m.updateMatrixWorld(true);
    return m;
  };
  const vehicle = (i) => i.add({ target: box(0, 0, -2.1, 1.2, 1.2, 1.2), prompt: () => 'Ride the Farm 300', feedback }); // the look hits it

  it('a thing with a cone, 3 degrees off the look, wins over a direct hit on a thing of lower priority', () => {
    const i = new Interaction();
    vehicle(i);
    const part = i.add({ target: ball(3), priority: 2, cone: () => 6, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(part);
    expect(i.focusPoint, 'only come near, not met').toBeNull();
  });

  it('10 degrees off it does not: the direct hit wins as before', () => {
    const i = new Interaction();
    const v = vehicle(i);
    i.add({ target: ball(10), priority: 2, cone: () => 6, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(v);
    expect(i.focusPoint).not.toBeNull();
  });

  it('two things that name no cone are chosen as before: the direct hit, even over a higher priority thing just off the look', () => {
    const i = new Interaction();
    const v = vehicle(i);
    i.add({ target: ball(3), priority: 2, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(v);
    // And with nothing hit at all, the narrow cone's guess is the nearest to the look, as before.
    const j = new Interaction();
    const near = j.add({ target: ball(3), prompt, feedback });
    j.add({ target: ball(5), prompt, feedback });
    expect(j.update(player, 3.2)).toBe(near);
  });

  it('a cone loses to a direct hit of the same or higher priority, and only takes a part within its reach', () => {
    const i = new Interaction();
    const toolbox = i.add({ target: box(0, 0, -2.1, 1.2, 1.2, 1.2), priority: 2, prompt, feedback });
    i.add({ target: ball(3), priority: 2, cone: () => 6, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(toolbox);
    const j = new Interaction();
    const v = vehicle(j);
    j.add({ target: ball(3), priority: 2, cone: () => 6, range: () => 1, prompt, feedback }); // 1.5 m off, beyond its 1 m
    expect(j.update(player, 3.2)).toBe(v);
  });

  it('of two whose cones take the look, the nearer to it wins, and one saying coneFirst wins over both', () => {
    const i = new Interaction();
    vehicle(i);
    const near = i.add({ target: ball(2), priority: 2, cone: () => 6, prompt, feedback });
    const far = i.add({ target: ball(-4), priority: 2, cone: () => 6, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(near);
    far.coneFirst = () => true; // the step's part
    expect(i.update(player, 3.2)).toBe(far);
  });

  it('a cone of 0 takes only a direct hit, as one of the cones\', so a coneFirst thing near the look still wins over it', () => {
    const i = new Interaction();
    vehicle(i);
    const named = i.add({ target: box(0, 0, -1.4, 0.1, 0.1, 0.1), priority: 2, cone: () => 0, prompt, feedback }); // a part the job only names, hit dead on
    const step = i.add({ target: ball(3), priority: 2, cone: () => 6, prompt, feedback });
    expect(i.update(player, 3.2)).toBe(named); // dead on is the nearer to the look
    step.coneFirst = () => true;
    expect(i.update(player, 3.2)).toBe(step);
    const j = new Interaction();
    const v = vehicle(j);
    j.add({ target: ball(3), priority: 2, cone: () => 0, prompt, feedback }); // not hit, and no near miss
    expect(j.update(player, 3.2)).toBe(v);
  });
});
