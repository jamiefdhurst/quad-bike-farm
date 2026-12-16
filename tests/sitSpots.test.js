import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { oneGirl, dress, OUTFITS_TRIED } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, sitPose, solids, legsInto, bonesThrough } from './helpers/sitSpots.js';
import { sitOnTiedJumper } from '../src/npc/outfit.js';
import { isSource } from '../tools/sourceFiles.mjs';

// The girls' legs where they sit on something that isn't a seat (#611): every rest spot on the farm, the bonfire's logs and the hut's bunk,
// measured against their surfaces (src/npc/sitSpots.js); and every vehicle's pillion (astride and side-saddle both ways), front rack and
// tractor mudguard, and the hay trailer's bales, against the vehicle's own meshes. Both girls, in every outfit the clothes test tries.

const ALLOW = { thigh: 0.03, shin: 0.012 }; // metres: her thighs rest on it, a little into a pad; her shins and feet are clear of it

const { DEFAULT_COMPANION_PARAMS: P } = await import('../src/npc/companionParams.js');
const { DEFAULT_HAYSEAT_PARAMS: H } = await import('../src/npc/companionHayRide.js');
const { SIT_SURFACES, ROCK, viewpointSpot, farmRestSpots, sitSurface, perchOf, depthIn, pillionOffset, seatFor, restFeet } = await import('../src/npc/sitSpots.js');
const { LAYOUT } = await import('../src/world/layout.js');
const { logSeats } = await import('../src/world/bonfire.js');
const { hutShape } = await import('../src/world/hut.js');
const { buildTrailerModel } = await import('../src/vehicle/trailerModel.ts');
const { placeFeet, footMarksFor } = await import('../src/npc/carFeet.js');

/** Every rest spot she sits on, one of each place (the farm has many straw bales alike), as game.js and the hosts make them. */
function restSpots() {
  const hut = hutShape(LAYOUT);
  const all = [
    ...farmRestSpots(LAYOUT),
    viewpointSpot(LAYOUT),
    ...logSeats(LAYOUT.bonfire).map((s, i) => ({ id: `fire${i}`, kind: 'log', ...s, seat: seatFor('log'), surface: 'log' })),
    ...(hut ? hut.seatPoints.map((s, i) => ({ id: `hut${i}`, kind: 'hut', ...s, seat: seatFor('bunk', hut.floor), surface: 'bunk', floor: hut.floor })) : []),
  ].filter((s) => s?.seat !== undefined);
  const one = new Map();
  for (const s of all) {
    const key = `${s.kind} ${s.surface} ${s.seat} ${s.id.replace(/\d+[ns]?$/, '')}`;
    if (!one.has(key)) one.set(key, s);
  }
  return [...one.values()];
}

/** Her root sat on a rest spot, in the spot's own frame (the ground under its point, facing +z), as companionResting.js puts it. */
function sitOnSpot(rig, hips, spot) {
  rig.root.removeFromParent();
  const perch = perchOf(spot);
  rig.root.position.set(-hips.x, perch.up - hips.y, perch.forward - hips.z);
  rig.root.rotation.set(0, 0, 0);
  const feet = restFeet(spot);
  sitPose(rig, 0, () => feet && placeFeet(rig, { L: markAt(feet.L), R: markAt(feet.R) }));
}

/** A foot mark at a point, its top face up. */
function markAt([x, y, z]) {
  const m = new THREE.Object3D();
  m.position.set(x, y, z);
  m.updateMatrixWorld(true);
  return m;
}

/** Every vehicle seat that isn't one: { name, anchor, offset(hips), turn, spread }. */
function vehicleSeats(models, bales = []) {
  const out = [];
  const back = (hips, raise, forward = 0) => ({ x: -hips.x, y: -hips.y + raise, z: -hips.z + forward });
  for (const { id, model } of models) {
    const pillion = model.getObjectByName('pillionAnchor');
    if (pillion) {
      out.push({ name: `${id} pillion`, model, anchor: pillion, offset: (h) => pillionOffset(h, P, 0, pillion.userData.perch), spread: P.legSpread });
      for (const side of [1, -1]) {
        out.push({ name: `${id} side-saddle ${side > 0 ? 'left' : 'right'}`, model, anchor: pillion, offset: (h) => pillionOffset(h, P, side, pillion.userData.perch), spread: 0, side });
      }
    }
    const rack = model.getObjectByName('rackAnchor');
    if (rack) out.push({ name: `${id} rack`, model, anchor: rack, offset: (h) => back(h, P.rackSeatRaise, P.rackSeatForward), turn: 0, spread: P.legSpread * P.rackLegSpread });
    for (const name of ['mudguardLeft', 'mudguardRight', 'bedSeat', ...bales]) { // the tractor's arches, the Yak's bed
      const a = model.getObjectByName(name);
      const perch = a?.userData.perch ?? { forward: 0, drop: 0 };
      if (a) out.push({ name: `${id} ${name}`, model, anchor: a, offset: (h) => back(h, H.seatRaise - perch.drop, perch.forward), turn: 0, spread: 0 });
    }
  }
  return out;
}

/** Sits her on a vehicle seat as companion.js (seated) and companionHayRide.js do, her feet on the seat's marks if it has them. */
function sitOnVehicle(rig, hips, seat) {
  seat.anchor.add(rig.root);
  const o = seat.offset(hips);
  rig.root.position.set(o.x, o.y, o.z);
  rig.root.rotation.set(0, o.turn ?? 0, 0);
  sitPose(rig, seat.spread, () => {
    const marks = footMarksFor(seat.anchor, seat.side ? (seat.side > 0 ? 'sideL' : 'sideR') : '');
    if (marks) placeFeet(rig, marks);
  });
}

let models;
let trailer;
beforeAll(async () => {
  models = await buildAllModels();
  trailer = buildTrailerModel();
  trailer.updateMatrixWorld(true);
}, 120000);

describe('the places she sits', () => {
  // A new place to sit is caught here: a spot made with an id and a seat names the surface she sits on, so the test above can measure it.
  it('names a surface for every spot the game makes with a seat', async () => {
    const fs = await import('node:fs');
    const { execSync } = await import('node:child_process');
    const files = execSync('git ls-files src', { encoding: 'utf8' }).split('\n').filter(isSource);
    const bare = [];
    for (const f of files) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/\bid: /.test(line) && /\bkind: '/.test(line) && /\bseat: (?!\{)/.test(line) && !/\bsurface: /.test(line)) bare.push(`${f}:${i + 1}`);
      });
    }
    expect(bare).toEqual([]);
  });

  it("has the rock's surface as the hill's viewpoint is built", () => {
    expect(LAYOUT.hill.viewpoint.height).toBe(ROCK.ry);
  });
});

describe.each(['amy', 'jess'])('%s', (id) => {
  let girl;
  let hips;
  beforeAll(async () => {
    girl = await oneGirl(id);
    hips = girl.rig.measureHips('SitIdle', 0);
  }, 60000);

  /** For each outfit, the leg pieces it adds that an earlier one didn't have (her own legs, shorts and wellies come with the first). */
  async function eachOutfit(fn) {
    const seen = new Set();
    for (const name of Object.keys(OUTFITS_TRIED)) {
      // Not her boiler suit (#185): she has it on only stood at the bench, and takes it off before she goes anywhere.
      if (OUTFITS_TRIED[name][0].overalls) continue;
      // Dungarees (#870) once, the first of them with a strap let down (it hangs behind her thigh): the rest add no leg piece of a new name,
      // and dressing her in each took the test past its time with other files running.
      if (OUTFITS_TRIED[name][1].dungarees && seen.has('dungarees')) continue;
      await dress(girl.rig, girl.base, name);
      sitOnTiedJumper(girl.rig, true); // sat, she is on the body of a jumper tied round her waist, as the companion has it (#186)
      const pieces = legPieces(girl.rig).filter((p) => !seen.has(p.mesh.name));
      for (const p of pieces) seen.add(p.mesh.name);
      if (pieces.length) fn(name, pieces);
    }
  }

  it('keeps her legs out of every rest spot she sits on', async () => {
    const spots = restSpots();
    expect([...new Set(spots.map((s) => s.surface))].sort()).toEqual(Object.keys(SIT_SURFACES).sort()); // every surface is sat on somewhere
    // Each sits her hips as far above what she's on as her seat hangs below them.
    for (const s of spots) expect(s.seat, s.id).toBeCloseTo(seatFor(s.surface, s.floor ?? 0), 3);
    const fails = [];
    await eachOutfit((outfit, pieces) => {
      for (const spot of spots) {
        const surface = sitSurface(spot);
        sitOnSpot(girl.rig, hips, spot);
        const allow = { ...ALLOW, thigh: ALLOW.thigh + (surface.give ?? 0) };
        for (const f of legsInto(pieces, (p) => ({ depth: depthIn(surface, p, spot.floor ?? 0), what: spot.surface }), allow)) fails.push(`${spot.id} (${outfit}): ${f}`);
      }
    });
    expect(fails, fails.join('\n')).toEqual([]);
  }, 240000); // the first test to dress her in each outfit, dungarees among them (#870): 120 s ran out with every other file running

  it('keeps her legs out of every vehicle she rides on but not in a seat', async () => {
    const seats = [...vehicleSeats(models), ...vehicleSeats([{ id: 'hay trailer', model: trailer }], ['seatLeft', 'seatRight'])];
    const fails = [];
    await eachOutfit((outfit, pieces) => {
      for (const seat of seats) {
        sitOnVehicle(girl.rig, hips, seat);
        const mine = new Set();
        girl.rig.root.traverse((o) => mine.add(o));
        seat.solids ??= solids(seat.model, mine);
        const deeper = (p, bone) => {
          const a = seat.solids.depth(p);
          const b = seat.solids.through(p, bone);
          return a.depth >= b.depth ? a : b;
        };
        for (const f of legsInto(pieces, deeper, ALLOW)) fails.push(`${seat.name} (${outfit}): ${f}`);
        if (outfit === 'polo') for (const f of bonesThrough(girl.rig, seat.solids)) fails.push(`${seat.name}: ${f}`);
      }
    });
    girl.rig.root.removeFromParent();
    expect(fails, fails.join('\n')).toEqual([]);
  }, 600000);

  // The measure itself: a throwaway pose pushed into a bale, and a pillion's feet left where the sitting clip hangs them, both fail.
  it.runIf(id === 'amy')('fails her sat on a bale as she was before, on its crown and 9 cm lower', async () => {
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

  it.runIf(id === 'amy')("fails her pushed 8 cm down into the Farm 300's pillion", async () => {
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
