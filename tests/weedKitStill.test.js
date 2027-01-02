import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildYardFurniture } from '../src/world/yardKit.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { buildLineUpBays } from '../src/world/lineUpBays.ts';
import { buildVerge } from '../src/world/laneVerge.ts';
import { buildOne, heights } from './helpers/pitHillWood.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// Every weed stands where it stood when the places built their own (#1422). The weeds now come from the nature kit, so what they look like has
// changed, but not where each one stands, how big it is or which way it is turned, and each place still draws its random numbers in the order it did,
// so nothing it builds after its weeds moves. These are main's numbers from before the move: each place's weeds' instance matrices (sorted, as the
// kinds are drawn as separate meshes now), a hash of everything else it drew in the order it was made, and where its stream had got to.

// The pit's buddleia was built again in #1567. The bush it was stands in for it here, so the hashes go on holding everything else to where it was; that today's bush
// takes the same numbers from its place's stream is tests/buddleia.test.js's.
vi.mock('../src/world/entranceKit.ts', async (real) => {
  const { addOldBuddleia, oldBuddleiaMaterials } = await import('./helpers/oldBuddleia.js');
  return { ...(await real()), addBuddleia: addOldBuddleia, buddleiaMaterials: oldBuddleiaMaterials };
});

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const fixed = (list, dp) => Array.from(list, (v) => (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toFixed(dp)).join(',');

/** The groups a place's weeds are drawn in, by name. */
const WEEDS = /^(yardWeeds|pit-(nettle|dock|parsley)|pitEntrance-(nettle|dock|parsley)|gatepostNettles|rollerGrass|lineUpWeeds|lane-(nettle|dock|parsley))$/;
const isWeed = (o) => {
  for (let p = o; p; p = p.parent) if (WEEDS.test(p.name)) return true;
  return false;
};

/** `{ weeds, weedHash, restHash }` of what is in `scene`: how many weeds and a hash of their matrices, and a hash of everything else drawn. */
function read(scene) {
  scene.updateMatrixWorld(true);
  const weeds = [];
  const rest = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (isWeed(o)) {
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i++) weeds.push(fixed(o.instanceMatrix.array.slice(i * 16, i * 16 + 16), 4));
      return;
    }
    if ((o.material?.color?.getHex?.() === 0x5b7a34 && !o.material.map)) return; // the line-up's, merged into one mesh before
    rest.push(`${o.name}|${fixed(o.matrixWorld.elements, 4)}|${fixed(o.geometry.getAttribute('position').array, 3)}`);
    if (o.isInstancedMesh) rest.push(`${o.count}|${fixed(o.instanceMatrix.array.slice(0, o.count * 16), 4)}`);
  });
  return { weeds: weeds.length, weedHash: hash(weeds.sort().join(';')), restHash: hash(rest.join(';')) };
}

const PLACES = {
  yard: (ground = heights) => {
    const scene = new THREE.Scene();
    const random = streamFor('buildYardFurniture');
    buildYardFurniture({ scene, layout: LAYOUT, heights: ground, fixedBox: () => {}, random, drawDistance: null });
    return { ...read(scene), next: random().toFixed(8) };
  },
  lineUp: () => {
    const scene = new THREE.Scene();
    buildLineUpBays(scene, (x, z) => heights.heightAt(x, z), LAYOUT.lineUp);
    return { restHash: read(scene).restHash }; // main merged its weeds into one mesh, so only the sleepers are held here
  },
  verge: () => {
    const scene = new THREE.Scene();
    const random = streamFor('buildBackLaneProps');
    buildVerge({ scene, heights, random, drawDistance: { add: (o) => o } }, roadNetwork(LAYOUT).road('backLane'));
    return { ...read(scene), next: random().toFixed(8) };
  },
  quarry: () => ({ ...read(buildOne('buildQuarry').scene), next: '-' }),
  landmarks: () => ({ ...read(buildOne('buildFieldLandmarks').scene), next: '-' }),
};

/** Main's, before #1422. */
const BEFORE = {
  // #2195 laid the yard level past its gully: both re-recorded for what stands north of it and comes up with the concrete; on the old fall it is all main's (the last test).
  yard: { weeds: 76, weedHash: 'd4ce28d9', restHash: 'ed025118', next: '0.17010283' },
  lineUp: { restHash: 'a2783bce' },
  // #1751 swings Back Lane's hedge out over 5 m before each passing place, not 2 m into it, so the verge is wider there: 21 more of the plants dealt find room, and the next chance drawn is main's.
  // #1749 graded the ground through Back Lane's gates: re-recorded for the few beside them that follow it up or down, the same 3454 where they were in x and z.
  verge: { weeds: 3454, weedHash: '0dfd918c', restHash: '811c9dc5', next: '0.94924334' },
  // restHash re-recorded by #1724, which put the sedge's flower heads on their stems, and by #1535, which put the struts of the
  // pit's fence right (with that fence left out, the rest is as it was); the weeds are where they were.
  // #1569 built the pit's trees and scrub again: re-recorded for them, every other mesh as main's.
  // #1570 fitted its far hawthorns' and birches' leaf cards again: re-recorded for them (with the old fitting it is as main's), the weeds where they were.
  // #1591 shaped the ground under the pit's climb: re-recorded for the loose stones, scree, roots and one far bush that follow it up or down, the weeds where they were.
  // #1592 built the excavator again and moved the nettles and docks round its tracks out of its steel: re-recorded for them, every other weed and mesh as main's.
  // The pit's climb cleared (after #1591): the plant, its heap, the cabin, the excavator, two big boulders and the rolled tyre moved out of its way, and the weeds
  // at the plant's footings and round the excavator with them: both re-recorded for those, the same 55 weeds (tests/pitHillWoodStill.test.js says what else follows).
  // #1593 fitted the site cabin together again: re-recorded for it, the weeds and every other mesh as main's.
  // #1594 put the screening plant together again and moved the cabin's pallet: re-recorded for the two of them, the weeds and every other mesh as main's.
  // It then stepped the pallet by the pond off the boulder it was dealt into: the weeds at its foot went with it, the same 55 (weedHash was 6646609a without that).
  // #1595 laid a layer of stones over the heaps and a few at their feet: re-recorded for those two meshes (without them it is 107c9109 still), the weeds where they were.
  // #1596 built the shipping container again: re-recorded for it, the weeds and every other mesh as main's.
  // It then seated the grass and seedlings on the heaps, and the drums' weeds, in the slope: both re-recorded, the same 55 weeds where they were in x and z.
  // #1680 built the reeds, rushes and sedge of the pit's pond again: re-recorded for the three, the weeds and every other mesh as main's.
  // #2300 gave the sedge's flower stems three sides: re-recorded for the sedge, with everything else as main's (tests/pitHillWoodStill.test.js).
  // #2463 grew its floor's oaks in the farm's own shapes: re-recorded for them, with everything else as main's (tests/pitHillWoodStill.test.js).
  // #1686 laid the pit's stones' texture on a face at a time: re-recorded for their split corners (with them left whole it is main's), the weeds where they were.
  quarry: { weeds: 55, weedHash: 'cbb92aa6', restHash: 'adcc8f0b', next: '-' },
  landmarks: { weeds: 21, weedHash: '6ee9308f', restHash: '52ae4571', next: '-' }, // rest: the brook's alders moved back from its fence (#2299), no weed with them, then Far Field's pond settled in its bank (#1686), with everything else as main's (tests/pitHillWoodStill.test.js)
};

describe('every weed stands where it stood (#1422)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(PLACES))('%s: its weeds, everything else it drew and its stream as main had them', (name) => {
    const now = PLACES[name]();
    if (process.env.WEED_HASHES) console.log(`${name}: ${JSON.stringify(now)}`);
    expect(now).toEqual(BEFORE[name]);
  });

  it('yard: all of it as main had it, on the slab falling on past its gully as it did (#2195)', () => {
    const { farmstead } = LAYOUT;
    const { yard } = farmstead;
    // A drain that runs on out past the slab's north edge is the one plane it was.
    const was = createTerrainHeight({ ...LAYOUT, farmstead: { ...farmstead, yard: { ...yard, drain: { ...yard.drain, z1: farmstead.slab.minZ - 200 } } } }, new Track(LAYOUT.trackPoints));
    expect(was.heightAt(yard.drain.x, yard.drain.z1 - 4)).toBeCloseTo(heights.heightAt(yard.drain.x, yard.drain.z1) - 0.05, 6);
    expect(PLACES.yard(was)).toEqual({ weeds: 76, weedHash: '061f2b91', restHash: 'c6585a5c', next: '0.17010283' });
  });
});
