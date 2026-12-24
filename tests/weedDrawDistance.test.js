import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { buildYardFurniture } from '../src/world/yardKit.ts';
import { buildVerge } from '../src/world/laneVerge.ts';
import { heights } from './helpers/pitHillWood.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The weeds' places hand their groups to the ground cover's draw distance as the game does (#1422). Every frame it reads the bounds of each child
// of a group it was given, so a group of groups (the yard's weeds, one group a kind) threw on every frame of the game.

/** Builds `build` with a real draw distance and returns it, for what was handed to it. */
function withDrawDistance(build) {
  const drawDistance = new DrawDistance({ coverDistance: 40, roughDistance: 60 });
  build({ scene: new THREE.Scene(), heights, drawDistance });
  return drawDistance;
}

const PLACES = {
  yard: (c) => buildYardFurniture({ ...c, layout: LAYOUT, fixedBox: () => {}, random: streamFor('buildYardFurniture') }),
  verge: (c) => buildVerge({ ...c, random: streamFor('buildBackLaneProps') }, roadNetwork(LAYOUT).road('backLane')),
};

describe('the weeds under the draw distance (#1422)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(PLACES))('%s: every child of a group it hands over is a tile with bounds, so a frame draws it', (name) => {
    const drawDistance = withDrawDistance(PLACES[name]);
    expect(drawDistance.groups.length).toBeGreaterThan(0);
    for (const { group } of drawDistance.groups) {
      for (const child of group.children) expect(child.userData.tile, `${group.name}/${child.name}`).toEqual(expect.objectContaining({ minX: expect.any(Number) }));
    }
    expect(() => drawDistance.update({ x: 8, z: -32 })).not.toThrow();
  });
});
