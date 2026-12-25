import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildFiveBarGate, buildFieldGates, bypassGate, buildYardLeaves } from '../src/world/props.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { buildRiverside } from '../src/world/riverProps.ts';
import { riverGatewayPlan } from '../src/world/riverPlaces.ts';
import { buildLandGate } from '../src/world/landDressing.ts';
import { buildLaneFieldGate } from '../src/world/neighbourLandProps.ts';
import { buildBridleGate, gateCatchPieces, gateLeafPieces } from '../src/world/kits/gates.ts';
import { DEFAULT_GATE_PARAMS } from '../src/world/gates.ts';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';

// Every single-leaf field gate meets its shutting post and is latched to it (#1492), measured from the meshes as they are built, over every place that hangs
// a leaf outside the kit (the issue's `Every:` line). Left out, with why:
//   - the pit's lane gate (quarryProps.ts), the neighbour's yard gate (neighbourFarmProps.ts) and the village's closed road (villageProps.ts): two leaves
//     that meet in the middle, so neither has a shutting post. The steel pairs (props.ts) do too, but the issue names the one by the grid: held below.
//   - her garden gate (neighbourFarmProps.ts): a metre-wide path's, hung open for good, and no field gate.
// Back Lane's and the river gateway (riverProps.ts) hang open for good: they are turned shut here to be measured.

const NEAR = 0.02 + 1e-6; // m
const NONE = { fixedBox: () => undefined, gateParams: { ...DEFAULT_GATE_PARAMS } };

/** Every vertex of the meshes under `root` that `keep` takes, in `frame`'s own axes. */
function points(root, frame, keep = () => true) {
  root.updateWorldMatrix(true, true);
  const into = frame.clone().invert();
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh || !keep(o)) return;
    const p = o.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(into));
  });
  return out;
}
const isIron = (o) => o.material.userData.palette === 'castIron' || (o.material.metalness > 0.3 && !o.material.map);
const range = (ps, k) => [Math.min(...ps.map((p) => p[k])), Math.max(...ps.map((p) => p[k]))];

/**
 * What stands at a shut gate's closing end. `frame` has the leaf's hinge at its origin and the leaf running along +x to a post `post` m from it to its
 * near face. The timber's end from that face, the furthest the timber or iron runs, and the ironwork across the gap.
 */
function closing({ leaf, posts, frame }) {
  const wood = points(leaf, frame, (o) => !isIron(o));
  const bolt = points(leaf, frame, isIron);
  const end = range(wood, 'x')[1];
  // The post's face, found by looking along the gate from inside the leaf's closing stile, up its height and across its thickness.
  const [low, high] = range(wood.filter((p) => p.x > end - 0.03), 'y');
  const timber = [];
  posts.updateWorldMatrix(true, true);
  posts.traverse((o) => { if (o.isMesh && !isIron(o)) timber.push(o); });
  const along = new THREE.Vector3(1, 0, 0).transformDirection(frame);
  const seen = [0.1, 0.5, 0.9].flatMap((t) => [-0.04, 0, 0.04].map((z) => {
    const from = new THREE.Vector3(end - 0.05, low + (high - low) * t, z).applyMatrix4(frame);
    return new THREE.Raycaster(from, along, 0, 1).intersectObjects(timber, false)[0]?.distance ?? Infinity;
  }));
  const face = end - 0.05 + Math.min(...seen);
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.003); // square to the leaf, and there at every height
  return { gap: face - end, wood, face, end, bolt, caught: points(posts, frame, isIron).filter((p) => p.x > end && p.x < face + 0.3) };
}

/** Each gate, shut: { name, leaf, posts, frame }. */
const gates = [];
let c;
const frameOf = (o, turn = 0) => {
  o.updateWorldMatrix(true, true);
  const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const e = new THREE.Vector3(1, 0, 0).transformDirection(o.matrixWorld);
  e.y = 0;
  return new THREE.Matrix4().makeRotationY(Math.atan2(-e.z, e.x) + turn).setPosition(at);
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  c = { ...headlessContext(), ...NONE };
  const add = (name, leaf, posts, turn = 0, pose = undefined) => gates.push({ name, leaf, posts, pose, frame: frameOf(leaf, turn) });
  const Z = -Math.PI / 2; // a five-bar leaf runs along its own z

  const hers = new THREE.Group();
  const { pose: swing } = buildLaneFieldGate({ ...c, id: 'laneField', at: c.layout.laneFittings.gateways[0], group: hers });
  add('her lane gate', hers.getObjectByName('gateLeaf'), hers.getObjectByName('gatePosts'), Z, swing);

  for (const gate of buildFieldGates({ ...c, scene: new THREE.Scene() })) {
    gate.pose(0);
    const leaf = gate.hang.parent;
    add(gate.id, leaf, leaf.parent.getObjectByName('gatePosts'), 0, gate.pose);
  }
  const scene = new THREE.Scene();
  const south = buildFiveBarGate({ ...c, scene, heights: { heightAt: () => 0 } }, { id: 'south', gate: { x: 0, width: 4 }, z: 0, dir: 1, gap: {} });
  add('the south gate', scene.getObjectByName('gateLeaf'), scene.getObjectByName('gatePosts'), 0, south.pose);

  const lanes = new THREE.Group().add(...buildBackLaneProps({ ...c, scene: new THREE.Scene() }).groups);
  const swung = [];
  lanes.traverse((o) => { if (o.name === 'gateLeaf') swung.push(o); });
  for (const [i, leaf] of swung.entries()) {
    const hung = leaf.parent, open = hung.rotation.y;
    hung.rotation.y = 0;
    // Its posts and its catch stand loose in their stretch of road's group: taken out on their own, clear of the leaf.
    const at = frameOf(leaf, Z), posts = new THREE.Group();
    for (const o of leaf.parent.parent.parent.children) {
      if (o.name === 'gatepost' || o.name === 'gateCatch') posts.add(o.clone());
    }
    gates.push({ name: `Back Lane's gate ${i}`, leaf, posts, frame: at, pose: (a) => { hung.rotation.y = a * open; } });
  }

  // The river gateway, from the riverside as the game builds it, its leaf turned about its hinge to the other post.
  const meadow = new THREE.Scene();
  buildRiverside({ ...c, scene: meadow });
  const river = meadow.getObjectByName('riverGatewayLeaf');
  const { x, y, z, yaw } = river.userData.hinge;
  const { posts: stood } = riverGatewayPlan(c.fields.gateways.find((w) => w.a === 'hay' && w.b === 'brook'));
  const far = stood.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) > Math.hypot(b.x - x, b.z - z) ? a : b));
  const turn = Math.atan2(far.x - x, far.z - z) - yaw, hung = new THREE.Group();
  hung.position.set(x, y, z);
  river.parent.add(hung);
  hung.attach(river);
  hung.rotation.y = turn;
  gates.push({ name: 'the river gateway', leaf: river, posts: meadow.getObjectByName('riverGatewayPosts'), pose: (a) => { hung.rotation.y = (1 - a) * turn; },
    frame: new THREE.Matrix4().makeRotationY(yaw + turn + Z).setPosition(x, y, z) });
}, 60000);

describe('a field gate shut', () => {
  it('is one of every kind the farm hangs from one post: hers, the nine field gates, the south gate, Back Lane\'s five and the river gateway', () => {
    expect(gates.map((g) => g.name).length).toBe(1 + 9 + 1 + 5 + 1);
  });

  it('has its leaf\'s end within 2 cm of its shutting post\'s face and not in it, all the way up', () => {
    for (const g of gates) {
      const { gap, wood, end } = closing(g);
      expect(gap, g.name).toBeLessThanOrEqual(NEAR);
      expect(gap, g.name).toBeGreaterThan(0.005);
      // The stile upright: its end as near the post at the bottom as at the top.
      const stile = wood.filter((p) => p.x > end - 0.03);
      const [low, high] = range(stile, 'y');
      const at = (y) => Math.max(...stile.filter((p) => Math.abs(p.y - y) < 0.15).map((p) => p.x));
      expect(high - low, g.name).toBeGreaterThan(1);
      expect(Math.abs(at(low) - at(high)), `${g.name}: plumb`).toBeLessThan(0.006); // (a five-bar leaf's stiles stop 5 mm short of its rails)
    }
  });

  it('is latched: its bolt stands across the gap into the catch on the post, a lip either side of it', () => {
    for (const g of gates) {
      const { bolt, caught, end, face } = closing(g);
      const nose = bolt.filter((p) => p.x > end + 0.002);
      expect(nose.length, `${g.name}: a bolt past the leaf's end`).toBeGreaterThan(0);
      expect(range(nose, 'x')[1], `${g.name}: and not into the post`).toBeLessThan(face);
      const lips = caught.filter((p) => p.x < face - 0.004 && Math.abs(p.y - nose[0].y) < 0.3); // (not the post's cap, over it)
      expect(lips.length, `${g.name}: a catch`).toBeGreaterThan(0);
      expect(range(lips, 'x')[0], `${g.name}: reaching past the bolt's nose`).toBeLessThan(range(nose, 'x')[1]);
      const [n0, n1] = range(nose, 'z');
      expect(lips.some((p) => p.z < n0) && lips.some((p) => p.z > n1), `${g.name}: a lip either side`).toBe(true);
      const [y0, y1] = range(nose, 'y');
      expect(range(lips, 'y')[0], g.name).toBeLessThan(y0);
      expect(range(lips, 'y')[1], g.name).toBeGreaterThan(y1);
    }
  });

  it('swings by the post without touching it: nothing on the leaf reaches the post\'s face at any angle', () => {
    for (const g of gates) {
      const { wood, bolt, face } = closing(g);
      expect(Math.max(...[...wood, ...bolt].map((p) => Math.hypot(p.x, p.z))), g.name).toBeLessThan(face - 0.002);
    }
  });

  it('swings right open without its hinge end running into the post it hangs from', () => {
    for (const g of gates) {
      const post = points(g.posts, g.frame, (o) => !isIron(o)).filter((p) => Math.abs(p.x) < 0.45 && Math.abs(p.z) < 0.3 && p.y < 1.5); // (not a cap, over the leaf)
      const [x, z] = [range(post, 'x'), range(post, 'z')];
      expect(x[1], `${g.name}: a post behind its hinge line`).toBeLessThan(0);
      for (const a of [0, 0.5, 1]) {
        g.pose(a);
        const into = points(g.leaf, g.frame).filter((p) => p.x > x[0] && p.x < x[1] - 0.001 && p.z > z[0] && p.z < z[1]);
        expect(into, `${g.name}, ${a} open`).toEqual([]);
      }
      g.pose(0);
    }
  });

  it('leaves nothing but the catch at the post when it is open: every bit of the latch goes with the leaf', () => {
    for (const g of gates) {
      const { face } = closing(g);
      g.pose(1);
      const left = [...points(g.posts, g.frame, isIron), ...points(g.leaf, g.frame, isIron).filter((p) => p.x > face - 0.5)];
      expect(left.filter((p) => p.x > 0.05 && p.x < face - 0.02 && p.y < 1.55 && Math.abs(p.z) < 0.5), g.name).toEqual([]); // between the hooks and the catch's lips, under the posts' caps
      g.pose(0);
    }
  });
});

describe('a field gate far off', () => {
  it('is drawn without its latch, catch and hinges past the ground cover\'s distance, and with them near', () => {
    const drawDistance = new DrawDistance({ coverDistance: 60 });
    const scene = new THREE.Scene();
    buildFiveBarGate({ ...c, scene, drawDistance, heights: { heightAt: () => 0 } }, { id: 'south', gate: { x: 0, width: 4 }, z: 0, dir: 1, gap: {} });
    const drawn = () => {
      const out = { iron: 0, wood: 0 };
      scene.traverseVisible((o) => { if (o.isMesh) out[isIron(o) ? 'iron' : 'wood']++; });
      return out;
    };
    drawDistance.update({ x: 0, z: 59 });
    const near = drawn();
    expect(near.iron).toBe(2); // the leaf's and the posts'
    drawDistance.update({ x: 0, z: 61 });
    expect(drawn()).toEqual({ iron: 0, wood: near.wood });
  });
});

describe('the other gates', () => {
  it('chains her far field gates within 2 cm of their posts, the chain round the stile and the post together', () => {
    const g = buildLandGate(5, false);
    const iron = points(g, new THREE.Matrix4(), isIron).filter((p) => p.x > 1);
    const wood = points(g, new THREE.Matrix4(), (o) => o.material.name === 'timber silvered leaf');
    const posts = points(g, new THREE.Matrix4(), (o) => o.material.name === 'timber silvered post').filter((p) => p.x > 0);
    expect(range(posts, 'x')[0] - range(wood, 'x')[1]).toBeLessThanOrEqual(NEAR);
    expect(range(iron, 'x')[0]).toBeLessThan(range(wood, 'x')[1] - 0.12); // behind the stile
    expect(range(iron, 'x')[1]).toBeGreaterThan(range(posts, 'x')[1]); // and round the post
  });

  it('meets the steel pairs in the middle, 2 cm apart, their chain round both closing stiles: the one by the grid, and the yard\'s', () => {
    const scene = new THREE.Scene();
    bypassGate({ ...c, scene });
    const yard = new THREE.Scene();
    const yardGates = buildYardLeaves({ ...c, scene: yard });
    yardGates.forEach((g) => g.pose(0));
    for (const g of [scene.getObjectByName('gate:bypass'), ...yardGates.map((y) => yard.getObjectByName(`gate:${y.id}`))]) {
      g.updateWorldMatrix(true, true);
      const leaves = g.children.filter((o) => o.name === 'gateLeaf').map((l) => points(l, g.matrixWorld)).sort((a, b) => range(a, 'x')[0] - range(b, 'x')[0]);
      expect(leaves).toHaveLength(2);
      const a = range(leaves[0], 'x')[1], b = range(leaves[1], 'x')[0];
      expect(b - a, g.name).toBeLessThanOrEqual(NEAR);
      expect(b - a, g.name).toBeGreaterThan(0.005);
      const chain = points(g.getObjectByName('chain'), g.matrixWorld);
      expect(range(chain, 'x')[0], g.name).toBeLessThan(a - 0.052); // the closing stile's far side
      expect(range(chain, 'x')[1], g.name).toBeGreaterThan(b + 0.052);
      for (const [k, i] of [[0, 0], [1, 1]]) {
        const stile = leaves[k].filter((p) => Math.abs(p.x - (k ? b : a)) < 0.056);
        expect(range(chain, 'y')[i ? 1 : 0], g.name).toBeGreaterThan(range(stile, 'y')[0]);
        expect(range(chain, 'y')[i ? 1 : 0], g.name).toBeLessThan(range(stile, 'y')[1]);
      }
    }
  });

  it('latches the Moor\'s bridle gate, 1.5 cm off its post', () => {
    const g = buildBridleGate(() => 0.5);
    g.updateMatrixWorld(true);
    const leaf = g.children.find((o) => o.isGroup && o.name !== 'gatepost');
    const wood = points(leaf, new THREE.Matrix4(), (o) => !isIron(o));
    expect(0.7 - range(wood, 'z')[1]).toBeLessThanOrEqual(NEAR); // its posts' faces are 1.4 m apart
    expect(0.7 - range(wood, 'z')[1]).toBeGreaterThan(0.005);
    expect(0.7 + range(wood, 'z')[0]).toBeLessThan(0.06); // hung on its hooks, which reach from the post to its straps
  });

  it('has no two faces of a latch or a catch fighting, and refuses a latch on a leaf that takes none', () => {
    for (const kind of ['five-bar', 'field']) {
      const g = new THREE.Group();
      for (const p of [...gateLeafPieces(kind, 3, { latch: 1 })]) g.add(Object.assign(new THREE.Mesh(p.geo, new THREE.MeshStandardMaterial()), { name: p.name ?? '' }));
      expect(coplanarOverlaps(g, { textured: true }).filter((f) => f.a.includes('latch') || f.b.includes('latch')), kind).toEqual([]); // (the timber's own ends share a plane, all one wood)
      const post = new THREE.Group();
      for (const p of gateCatchPieces(kind, { side: -1 })) post.add(new THREE.Mesh(p.geo, new THREE.MeshStandardMaterial()));
      expect(coplanarOverlaps(post, { textured: true }), `${kind}'s catch`).toEqual([]);
    }
    expect(() => gateLeafPieces('steel', 2, { latch: 1 })).toThrow(/steel/);
    expect(() => gateCatchPieces('yard')).toThrow(/yard/);
  });
});
