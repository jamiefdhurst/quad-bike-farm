import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { cars, sit } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { SeatBelts } from '../src/vehicle/seatBelts.ts';

// The girls' belts laid before play (#1818): a girl sat in the car when the morning starts is belted from the start, and her belt is laid
// over her behind the start card, a little a paused frame, so no frame of play lays one whole (it was 72 ms in one frame 2 s in). A belt
// laid later in play, as a girl buckles up, is laid a few milliseconds a frame, the belt stowed until it is done.

describe('the girls\' belts laid before play', () => {
  let model;
  let rig;
  let belt;
  let worn;
  let stowed;
  let fitBeltTo;
  let fitGirlsBelts;
  let layBeltsAhead;
  let layBelt;
  let followBelt;
  let poseUtvBelts;

  // A clock that moves on a millisecond every time it is read, so a lay's slices are counted the same on any machine.
  const ticking = () => {
    let t = 0;
    const now = () => t++;
    now.reads = () => t;
    return now;
  };
  const reset = () => {
    for (const k of ['fittedTo', 'follow', 'laying']) belt.userData[k] = null;
  };
  const positions = () => [...worn.geometry.attributes.position.array];

  beforeAll(async () => {
    [{ model }] = await cars();
    ({ fitBeltTo, fitGirlsBelts, layBeltsAhead, layBelt, followBelt } = await import('../src/npc/beltSurface.ts'));
    ({ poseUtvBelts } = await import('../src/vehicle/utvModel.ts'));
    [{ rig }] = await buildAllGirls({ paint: true, only: 'amy' });
    await sit(rig, model, 'left');
    poseUtvBelts(model, { left: false });
    belt = model.getObjectByName('belt_left');
    worn = belt.getObjectByName('beltWorn');
    ({ stowed } = model.userData.belts.left);
  }, 60000);

  it('has a girl sat in the car at the start belted at once, with no bong for it', () => {
    const belts = new SeatBelts();
    expect(belts.buckledIn('left')).toBe(true);
    expect(belts.buckledIn('bed')).toBe(false); // no belt there
    expect(belts.worn().left).toBe(true);
    expect(belts.update(1 / 60, { left: 'girl', driver: 'you' }, true)).toBe(false);
    expect(belts.worn().left).toBe(true); // still her, so still belted: not two seconds more
  });

  it('lays her belt behind the card, before the first frame of play, as a whole lay would', () => {
    reset();
    fitBeltTo(belt, rig, {});
    const whole = positions();
    reset();

    const belts = new SeatBelts();
    belts.buckledIn('left');
    const mount = {};
    const amy = { fsm: { is: (s) => s === 'onTrailer' }, trailer: mount, traSlot: { name: 'left' }, rig, outfit: {} };
    const cabs = [{ unit: { quad: { model, belts } }, mount }];
    const now = ticking();
    let frames = 0;
    while (layBeltsAhead(cabs, [amy], 12, now)) frames++;
    expect(frames).toBeGreaterThan(1); // over several paused frames, not one
    // Laid before any frame of play has run the cab, and drawn worn rather than stowed.
    expect(belt.userData.fittedTo.rig).toBe(rig);
    expect(belt.userData.laying).toBeNull();
    expect(worn.parent.visible && belt.getObjectByName('worn').visible).toBe(true);
    expect(stowed.visible).toBe(false);
    expect(positions()).toEqual(whole);
    // The first frame of play lays nothing more.
    expect(fitGirlsBelts({ model, belts }, { left: amy }, 3, now)).toBe(false);
  });

  it('lays a belt done up in play a few milliseconds a frame, stowed until it is laid', () => {
    reset();
    const belts = { p: { layMs: 3, followTolerance: 0.002 }, worn: () => ({ left: true }) };
    const now = ticking();
    const girlIn = { left: { rig, outfit: {} } };
    let frames = 0;
    let most = 0;
    while (true) {
      const from = now.reads();
      const laying = fitGirlsBelts({ model, belts }, girlIn, undefined, now);
      most = Math.max(most, now.reads() - from);
      if (!laying) break;
      frames++;
      expect(belt.getObjectByName('worn').visible).toBe(false); // stowed while it is laid: the seat's own shape would go through her
      expect(stowed.visible).toBe(true);
      poseUtvBelts(model, { left: true }); // the vehicle's poser agrees
      expect(belt.getObjectByName('worn').visible).toBe(false);
    }
    expect(frames).toBeGreaterThan(3);
    expect(most).toBeLessThanOrEqual(3 + 2); // its 3 ms, and the reads either side of the last slice
    expect(belt.userData.fittedTo.rig).toBe(rig);
    expect(belt.getObjectByName('worn').visible).toBe(true);
  });

  it('keeps her old belt drawn while one is laid again for a layer or her hood', () => {
    reset();
    fitBeltTo(belt, rig, {});
    const before = positions();
    const belts = { p: { layMs: 3, followTolerance: 0.002 }, worn: () => ({ left: true }) };
    const now = ticking();
    const girlIn = { left: { rig, outfit: {} } }; // a new outfit object: something put on or taken off
    expect(fitGirlsBelts({ model, belts }, girlIn, undefined, now)).toBe(true);
    expect(belt.getObjectByName('worn').visible).toBe(true);
    expect(positions()).toEqual(before);
    while (fitGirlsBelts({ model, belts }, girlIn, undefined, now));
    expect(belt.userData.fittedTo.outfit).toBe(girlIn.left.outfit);
  });

  // One lay in real time: each slice's time, and how many are big beside the whole lay's. `pauses` are the slices a stand-in pause of
  // 20 ms is put in, as a clean-up or the rest of the suite on a busy Mac would.
  const layTimed = (pauses = []) => {
    reset();
    const t0 = performance.now();
    fitBeltTo(belt, rig, {});
    const whole = performance.now() - t0;
    reset();
    const belts = { p: { layMs: 3, followTolerance: 0.002 }, worn: () => ({ left: true }) };
    const times = [];
    const girlIn = { left: { rig, outfit: {} } };
    for (let laying = true; laying; ) {
      const a = performance.now();
      laying = fitGirlsBelts({ model, belts }, girlIn);
      if (pauses.includes(times.length)) for (const p = performance.now(); performance.now() - p < 20; );
      times.push(performance.now() - a);
    }
    return { times, big: times.filter((t) => t >= Math.max(10, whole / 2)).length };
  };
  // Laid up to three times and judged on the lay with the fewest big slices (#2179): the slices are small beside the budget, the margin
  // is for a busy machine and the whole for scale. One may be caught by a pause that isn't the lay's, and on a busy Mac two pauses can
  // land in one lay of seven slices, but not in every lay of three. The counting clock above holds the budget itself.
  const bestOfThree = (pausesInFirst) => {
    let best = null;
    for (let n = 0; n < 3 && !(best && best.big <= 1); n++) {
      const lay = layTimed(n === 0 ? pausesInFirst : []);
      if (!best || lay.big < best.big) best = lay;
    }
    return best;
  };

  it('takes much less than a whole lay in any frame of play, in real time', () => {
    const { big, times } = bestOfThree();
    expect(big).toBeLessThanOrEqual(1);
    expect(times.length).toBeGreaterThan(3);
  });

  it('holds on a busy Mac, though two pauses that aren\'t the lay\'s land in one lay (#2179)', () => {
    const { big, times } = bestOfThree([1, 3]); // 20 ms each, in the first lay's second and fourth slices
    expect(big).toBeLessThanOrEqual(1);
    expect(times.length).toBeGreaterThan(3);
  });

  // A lay over many frames on a slow machine (#2052): her shape was gathered from her bones as they were when each slice reached them, so
  // a girl who moved between two slices gave triangles joining points from two poses, which the fit listed in every 3 cm cell between them
  // until a Map overflowed ("Map maximum size exceeded"). It is gathered from the pose the lay began on.
  const SLICES_BEFORE = 40; // calls of a step each before she moves: part way through gathering her shape (about 200 in all)
  const sliceAtATime = (outfit) => () => layBelt(belt, rig, outfit, () => true); // out of time at once: one step a call
  const layToEnd = (slice) => {
    let r = slice();
    for (let n = 0; r === 'laying' && n < 10000; n++) r = slice();
    return r;
  };
  // What a lay tied to her: each point of the webbing on her, the bone it moves with and where it is on it (and on her arm).
  const laid = () => belt.userData.follow.tied.map(([ties]) => ties.map((t) => t.bone && [
    t.bone.name, t.at.toArray(), t.face.toArray(), t.arm && [t.arm.bone.name, t.arm.share, t.arm.at.toArray(), t.arm.face.toArray()],
  ]));
  // The webbing as drawn, against the whole lay's: drawn again after she or the car moved back, it is the same to well under a millimetre.
  const furthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

  it('lays her belt as she sat when it began, though she moved a metre between two slices (#2052)', () => {
    reset();
    fitBeltTo(belt, rig, {});
    const whole = positions();
    const wholeLaid = laid();
    reset();
    const sat = rig.root.position.clone();
    const slice = sliceAtATime({});
    try {
      for (let n = 0; n < SLICES_BEFORE; n++) expect(slice()).toBe('laying');
      rig.root.position.add(new THREE.Vector3(0.6, 0.5, 0.62)); // a metre, up and across: getting out
      rig.root.updateMatrixWorld(true);
      expect(layToEnd(slice)).toBe('laid'); // it finishes, and doesn't throw
    } finally {
      rig.root.position.copy(sat);
      rig.root.updateMatrixWorld(true);
    }
    expect(laid()).toEqual(wholeLaid); // laid on the pose it began on: the whole lay's belt
    followBelt(belt); // drawn where she sits again
    expect(furthest(positions(), whole)).toBeLessThan(1e-4);
  });

  it('lays her belt as she sat, though the car was driven on 5 m with her in it between two slices (#2052)', () => {
    // Driven on 85 m, main's code ran the fit out of memory in node: the car's own move, read slice by slice, is the overflow the slowed
    // smoke load saw. 5 m shows it as a wrong lay without the wait.
    reset();
    fitBeltTo(belt, rig, {});
    const whole = positions();
    const wholeLaid = laid();
    reset();
    const parked = model.position.clone();
    const slice = sliceAtATime({});
    try {
      for (let n = 0; n < SLICES_BEFORE; n++) expect(slice()).toBe('laying');
      model.position.add(new THREE.Vector3(3, 0, 4));
      model.updateMatrixWorld(true);
      expect(layToEnd(slice)).toBe('laid');
    } finally {
      model.position.copy(parked);
      model.updateMatrixWorld(true);
    }
    expect(laid()).toEqual(wholeLaid);
    followBelt(belt);
    expect(furthest(positions(), whole)).toBeLessThan(1e-4);
  });

  it('lays her belt as she sat, though another car\'s belt was followed between two slices (#2052)', () => {
    reset();
    fitBeltTo(belt, rig, {});
    const whole = positions();
    reset();
    // Another car's belt, parked 5 m off, laid and sat still: following it works in its own frame. (Further off, a lay that took its frame
    // ran node out of memory rather than failing here.)
    const other = new THREE.Group();
    other.position.set(3, 0, -4);
    const otherWorn = new THREE.Mesh(new THREE.BufferGeometry());
    otherWorn.name = 'beltWorn';
    other.add(otherWorn);
    other.updateMatrixWorld(true);
    other.userData.follow = { tied: [], last: new Float32Array(0), written: true, geometry: otherWorn.geometry };
    const slice = sliceAtATime({});
    for (let n = 0; n < SLICES_BEFORE; n++) expect(slice()).toBe('laying');
    followBelt(other);
    expect(layToEnd(slice)).toBe('laid');
    expect(positions()).toEqual(whole);
  });

  it('begins a lay again after its steps threw, rather than asking the spent one for its value (#2052)', () => {
    reset();
    fitBeltTo(belt, rig, {});
    const whole = positions();
    reset();
    const outfit = {};
    const slice = sliceAtATime(outfit);
    const hips = rig.bones.Hips;
    delete rig.bones.Hips; // the lay's own steps throw (hipsIn finds no Hips), once
    try {
      expect(slice).toThrow(/Hips/);
    } finally {
      rig.bones.Hips = hips;
    }
    // The next call begins it again: on a spent lay it threw "Cannot destructure property 'runs'", and went on throwing every frame.
    expect(layToEnd(slice)).toBe('laid');
    expect(belt.userData.laying).toBeNull();
    expect(belt.userData.fittedTo.outfit).toBe(outfit);
    expect(positions()).toEqual(whole);
  });
});
