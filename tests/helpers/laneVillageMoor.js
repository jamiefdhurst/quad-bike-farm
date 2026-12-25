import * as THREE from 'three';
import { LAYOUT } from '../../src/world/layout.ts';
import { createTerrainHeight } from '../../src/world/terrainHeight.ts';
import { createFields } from '../../src/world/fields.ts';
import { Track } from '../../src/world/track.ts';
import { streamFor } from '../../src/world/propStreams.ts';
import { boxCorners, circleCorners } from '../../src/world/farmPlacement.ts';
import { buildBackLaneProps } from '../../src/world/backLaneProps.ts';
import { buildARoadProps } from '../../src/world/aRoadProps.ts';
import { buildMoorProps } from '../../src/world/moorProps.ts';
import { buildLaneFittings } from '../../src/world/laneFittingsProps.ts';
import { buildVillage } from '../../src/world/villageProps.ts';
import { fakeCanvas } from './vehicleModels.js';
import { glbModel } from './hedgeModels.js';

// The lanes', the village's and the Moor's builders (#1228) built as buildProps runs them, on the farm's ground from each one's own stream and with the
// game's hedge model, keeping every collider they make: for the tests that hold the placement list to them (laneVillageMoorListed.test.js,
// lanePlaces.test.js). The document must be stubbed with a fake canvas first (`vi.stubGlobal('document', ...)`).

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const fields = createFields(LAYOUT);
export const BUILDERS = { buildBackLaneProps, buildARoadProps, buildMoorProps, buildLaneFittings, buildVillage };

/** The hedge model as the game loads it, from its .glb: the lanes' hedges lay their blocks by its reach. */
function hedgeModel() {
  const { verts } = glbModel('hedge');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3));
  return new THREE.Mesh(geo);
}
const stand = () => ({ scene: new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1)), scenes: [], animations: [] });

/**
 * Builds `name` and returns every collider it made, in order: a fixed box as { shape: 'box', x, z, hx, hz, turn, corners }, a trunk in the physics world as
 * { shape: 'trunk', x, z, r, corners }, each with its footprint's corners on the ground. `random` is the builder's stream (its own, as buildProps gives it).
 */
export function builtColliders(name, random = streamFor(name)) {
  const out = [];
  const RAPIER = { ColliderDesc: { cylinder: (_hh, r) => ({ setTranslation: (x, _y, z) => ({ r, x, z }) }) } };
  const hedge = hedgeModel();
  BUILDERS[name]({
    scene: new THREE.Scene(), layout: LAYOUT, heights, fields, track: new Track(LAYOUT.trackPoints),
    fixedBox: (x, _y, z, hx, _hy, hz, turn = 0) => void out.push({ shape: 'box', x, z, hx, hz, turn, corners: boxCorners(x, z, hx, hz, turn) }),
    random, streamFor, later: [], anchors: [], gateParams: {},
    physics: { createCollider: (d) => out.push({ shape: 'trunk', x: d.x, z: d.z, r: d.r, corners: circleCorners(d.x, d.z, d.r) }) }, RAPIER,
    drawDistance: { add: (o) => o },
    scatter: { oaks: () => {}, bushes: () => {} },
    models: new Proxy({}, { get: (_t, k) => (k === 'hedge' ? { scene: hedge, scenes: [], animations: [] } : stand()) }),
    laneTexture: () => fakeCanvas(),
  });
  return out;
}
