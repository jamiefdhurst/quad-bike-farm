import { describe, it, expect, beforeAll } from 'vitest';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, sitPose, solids, legsInto } from './helpers/sitSpots.js';
import { ALLOW, vehicleSeats } from './helpers/sitSpotsSuite.js';

// The girls' legs where they sit on something that isn't a seat (#611). Each girl in every outfit the clothes test tries is measured in
// sitSpots<Girl><group>.test.js, side by side (#2008): here, that the measure fails her where it should. That every spot names a surface to
// measure is tests/sitSurfaces.test.js, which dresses no one, as it reads all of src and a certified run leaves this file out (#2065).

const { SIT_SURFACES, ROCK, depthIn } = await import('../src/npc/sitSpots.ts');
const { LAYOUT } = await import('../src/world/layout.ts');
const { placeFeet, footMarksFor } = await import('../src/npc/carFeet.ts');

describe('the places she sits', () => {
  it("has the rock's surface as the hill's viewpoint is built", () => {
    expect(LAYOUT.hill.viewpoint.height).toBe(ROCK.ry);
  });
});

describe('amy', () => {
  let girl;
  let hips;
  let models;
  beforeAll(async () => {
    models = await buildAllModels(); // before her, as each stands in its own document and hers reads her texture's pixels
    girl = await oneGirl('amy');
    hips = girl.rig.measureHips('SitIdle', 0);
  }, 120000);

  // The measure itself: a throwaway pose pushed into a bale, and a pillion's feet left where the sitting clip hangs them, both fail.
  it('fails her sat on a bale as she was before, on its crown and 9 cm lower', async () => {
    await dress(girl.rig, girl.base, 'polo');
    const pieces = legPieces(girl.rig);
    girl.rig.root.removeFromParent();
    girl.rig.root.position.set(-hips.x, 1.52 - hips.y, -hips.z); // the old baleSeat, on the crown
    girl.rig.root.rotation.set(0, 0, 0);
    sitPose(girl.rig, 0);
    const fails = legsInto(pieces, (p) => ({ depth: depthIn(SIT_SURFACES.roundBale, p), what: 'roundBale' }), ALLOW);
    expect(fails.some((f) => /shin \d+ mm into roundBale/.test(f)), fails.join('\n')).toBe(true);
    expect(fails.some((f) => /thigh \d+ mm into roundBale/.test(f)), fails.join('\n')).toBe(true);
  }, 60000);

  it("fails her pushed 8 cm down into the Farm 300's pillion", async () => {
    await dress(girl.rig, girl.base, 'polo');
    const pieces = legPieces(girl.rig);
    const seat = vehicleSeats(models).find((s) => s.name === 'farm300 pillion');
    seat.anchor.add(girl.rig.root);
    const o = seat.offset(hips);
    girl.rig.root.position.set(o.x, o.y - 0.08, o.z);
    girl.rig.root.rotation.set(0, 0, 0);
    sitPose(girl.rig, seat.spread, () => placeFeet(girl.rig, footMarksFor(seat.anchor)));
    const mine = new Set();
    girl.rig.root.traverse((x) => mine.add(x));
    const v = solids(seat.model, mine);
    const fails = legsInto(pieces, (p, bone) => v.through(p, bone), ALLOW);
    girl.rig.root.removeFromParent();
    expect(fails.some((f) => /thigh \d+ mm into pillionSeat/.test(f)), fails.join('\n')).toBe(true);
  }, 60000);
});
