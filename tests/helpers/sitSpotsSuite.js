import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { oneGirl, dress, OUTFITS_TRIED } from './clothesThrough.js';
import { buildAllModels } from './vehicleModels.js';
import { legPieces, sitPose, solids, legsInto, bonesThrough } from './sitSpots.js';
import { sitOnTiedJumper } from '../../src/npc/outfit.ts';

// The girls' legs where they sit on something that isn't a seat (#611): every rest spot on the farm, the bonfire's logs and the hut's bunk,
// measured against their surfaces (src/npc/sitSpots.ts); and every vehicle's pillion (astride and side-saddle both ways), front rack and
// tractor mudguard, and the hay trailer's bales, against the vehicle's own meshes. Both girls, in every outfit the clothes test tries,
// split between files that run side by side (#2008): each dresses one girl in a group of the outfits, once each for both measures.

export const ALLOW = { thigh: 0.03, shin: 0.012 }; // metres: her thighs rest on it, a little into a pad; her shins and feet are clear of it

const { DEFAULT_COMPANION_PARAMS: P } = await import('../../src/npc/companionParams.ts');
const { DEFAULT_HAYSEAT_PARAMS: H } = await import('../../src/npc/companionHayRide.ts');
const { SIT_SURFACES, viewpointSpot, farmRestSpots, sitSurface, perchOf, depthIn, pillionOffset, seatFor, restFeet } = await import('../../src/npc/sitSpots.ts');
const { LAYOUT } = await import('../../src/world/layout.ts');
const { logSeats } = await import('../../src/world/bonfire.ts');
const { hutShape } = await import('../../src/world/hut.ts');
const { buildTrailerModel } = await import('../../src/vehicle/trailerModel.ts');
const { placeFeet, footMarksFor } = await import('../../src/npc/carFeet.ts');

/** Every rest spot she sits on, one of each place (the farm has many straw bales alike), as game.ts and the hosts make them. */
export function restSpots() {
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
export function vehicleSeats(models, bales = []) {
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
    const rider = model.getObjectByName('riderAnchor');
    if (id === 'farm300' || id === 'asp') { // driving it, her feet on its pegs (#2331, #2336)
      if (!footMarksFor(rider)) throw new Error(`${id} has no foot marks for its driver`);
      out.push({ name: `${id} driver`, model, anchor: rider, offset: (h) => back(h, P.driveSeatRaise - (rider.userData.perch?.drop ?? 0), P.driveSeatForward), spread: P.legSpread, allow: { ...ALLOW, thigh: id === 'asp' ? 0.155 : 0.125 } }); // (every quad's driver sits too low in its seat, and a grown one lower on the kids': #2360)
    }
    const rack = model.getObjectByName('rackAnchor');
    if (rack) out.push({ name: `${id} rack`, model, anchor: rack, offset: (h) => back(h, P.rackSeatRaise - (rack.userData.perch?.drop ?? 0), P.rackSeatForward), turn: 0, spread: P.legSpread * P.rackLegSpread });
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

/** The outfits she sits in (not her boiler suit, #185: she has it on only stood at the bench, and takes it off before she goes anywhere). */
const SAT_IN = Object.keys(OUTFITS_TRIED).filter((name) => !OUTFITS_TRIED[name][0].overalls);

/** The outfits of group `group` (from 1) of `of`, in the order the clothes test has them. */
export function sitGroup(group, of) {
  const size = Math.ceil(SAT_IN.length / of);
  return SAT_IN.slice((group - 1) * size, group * size);
}

/**
 * One girl in the outfits of a group, sat on every rest spot and every vehicle seat that isn't one in each, her legs measured where each
 * outfit adds a leg piece an earlier one of the group didn't have (her own legs, shorts and wellies come with the first).
 */
export function sitSuite(id, group, of) {
  describe(`${id}, outfits ${group} of ${of}`, () => {
    const outfits = sitGroup(group, of);
    const fails = { rest: [], ride: [] };
    let spots;
    beforeAll(async () => {
      const models = await buildAllModels(); // before her, as each stands in its own document and hers reads her texture's pixels
      const girl = await oneGirl(id);
      const hips = girl.rig.measureHips('SitIdle', 0);
      const trailer = buildTrailerModel();
      trailer.updateMatrixWorld(true);
      spots = restSpots();
      const seats = [...vehicleSeats(models), ...vehicleSeats([{ id: 'hay trailer', model: trailer }], ['seatLeft', 'seatRight'])];
      const seen = new Set();
      for (const outfit of outfits) {
        // Dungarees (#870) once, the first of them with a strap let down (it hangs behind her thigh): the rest add no leg piece of a new name,
        // and dressing her in each took the test past its time with other files running.
        if (OUTFITS_TRIED[outfit][1].dungarees && seen.has('dungarees')) continue;
        await dress(girl.rig, girl.base, outfit);
        sitOnTiedJumper(girl.rig, true); // sat, she is on the body of a jumper tied round her waist, as the companion has it (#186)
        const pieces = legPieces(girl.rig).filter((p) => !seen.has(p.mesh.name));
        for (const p of pieces) seen.add(p.mesh.name);
        if (!pieces.length) continue;
        for (const spot of spots) {
          const surface = sitSurface(spot);
          sitOnSpot(girl.rig, hips, spot);
          const allow = { ...ALLOW, thigh: ALLOW.thigh + (surface.give ?? 0) };
          for (const f of legsInto(pieces, (p) => ({ depth: depthIn(surface, p, spot.floor ?? 0), what: spot.surface }), allow)) fails.rest.push(`${spot.id} (${outfit}): ${f}`);
        }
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
          for (const f of legsInto(pieces, deeper, seat.allow ?? ALLOW)) fails.ride.push(`${seat.name} (${outfit}): ${f}`);
          if (outfit === 'polo') for (const f of bonesThrough(girl.rig, seat.solids)) fails.ride.push(`${seat.name}: ${f}`);
        }
        girl.rig.root.removeFromParent();
      }
    }, 240000);

    it(`keeps her legs out of every rest spot she sits on, in ${outfits.join(', ')}`, () => {
      expect([...new Set(spots.map((s) => s.surface))].sort()).toEqual(Object.keys(SIT_SURFACES).sort()); // every surface is sat on somewhere
      // Each sits her hips as far above what she's on as her seat hangs below them.
      for (const s of spots) expect(s.seat, s.id).toBeCloseTo(seatFor(s.surface, s.floor ?? 0), 3);
      expect(fails.rest, fails.rest.join('\n')).toEqual([]);
    });

    it(`keeps her legs out of every vehicle she rides on but not in a seat, in ${outfits.join(', ')}`, () => {
      expect(fails.ride, fails.ride.join('\n')).toEqual([]);
    });
  });
}
