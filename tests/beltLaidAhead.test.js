import { describe, it, expect, beforeAll } from 'vitest';
import { cars, sit } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { SeatBelts } from '../src/vehicle/seatBelts.js';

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
    ({ fitBeltTo, fitGirlsBelts, layBeltsAhead } = await import('../src/npc/beltSurface.js'));
    ({ poseUtvBelts } = await import('../src/vehicle/utvModel.js'));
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

  it('takes much less than a whole lay in any frame of play, in real time', () => {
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
      times.push(performance.now() - a);
    }
    // The slices are small beside the budget; the margin is for a busy machine, and the whole for scale. One may be caught by a pause
    // that isn't the lay's (a clean-up, or the rest of the suite on a busy Mac): the counting clock above holds the budget itself.
    const big = times.filter((t) => t >= Math.max(10, whole / 2));
    expect(big.length).toBeLessThanOrEqual(1);
    expect(times.length).toBeGreaterThan(3);
  });
});
