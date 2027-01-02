import { describe, it, expect, beforeAll, vi } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { BUILDERS, buildOne, fields, heights } from './helpers/pitHillWood.js';

// The pit's, the hill's, the wood's and the landmarks' fittings stand where they stood (#1229). Their four builders work their places out in pure
// modules, which the placement list reads, and each draws its random numbers in the order it did; these are the numbers main built before that move:
// every fixed box and every collider made in the physics world (a trunk, a cuboid, the hut steps' hull), every oak and bush handed to the scatter, every
// trunk the winch may hook, and every mesh's vertices, matrix and instances, built on the farm's ground from each builder's own stream as buildProps runs
// it. A change that moves anything of theirs, or draws one number more or less before something it places, changes a hash here.

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const fixed = (list, dp) => Array.from(list, (v) => (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toFixed(dp)).join(',');

/** What one builder stands: its colliders' count and hash (fixed boxes, then the physics world's), and a hash of everything it drew and scattered. */
function built(name, but = () => false, without = null, putBack = () => {}) {
  const { scene, boxes: every, made, oaks, bushes, anchors } = buildOne(name);
  putBack(made);
  const boxes = every.filter((b) => !but(b));
  for (const gone of without ? [without].flat() : []) {
    expect(scene.getObjectByName(gone), gone).toBeDefined();
    for (let o = scene.getObjectByName(gone); o; o = scene.getObjectByName(gone)) o.removeFromParent(); // (the river is drawn in stretches of one name)
  }
  scene.updateMatrixWorld(true);
  const drawn = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      drawn.push(`${o.name}|${fixed(o.matrixWorld.elements, 4)}|${fixed(o.geometry.getAttribute('position').array, 3)}`);
      if (o.isInstancedMesh) drawn.push(`${o.count}|${fixed(o.instanceMatrix.array.slice(0, o.count * 16), 4)}`);
    }
  });
  const matrices = (list) => list.map((m) => fixed(m.elements, 4)).join(';');
  drawn.push(...oaks.map((l, i) => `oaks ${i}:${matrices(l)}`), ...bushes.map((l, i) => `bushes ${i}:${matrices(l)}`));
  drawn.push(...anchors.map((a) => `anchor ${fixed([a.x, a.y, a.z, a.r], 4)}`));
  const colliders = [
    ...boxes.map((b) => `box|${fixed(b, 5)}`),
    ...made.map((d) => `${d.shape}|${fixed(d.args.flat(), 5)}|${fixed(d.at, 5)}|${d.turn ? fixed(d.turn, 5) : '-'}|${d.set.join(',')}`),
  ];
  return { colliders: colliders.length, colliderHash: hash(colliders.join(';')), drawnHash: hash(drawn.join(';')) };
}

/** Main's, before #1229. */
const BEFORE = {
  // #1422 grew its weeds from the nature kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned
  // drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
  // #1724 put the sedge's flower heads on their stems, in the kit: the quarry's and the hill's drawn re-recorded, with nothing else of either moved.
  // #1535 let the pit fence's struts into their posts and buried their feet: its drawn re-recorded, and with its two fences left out the rest hashes as main's.
  // #1567 built its buddleia again: its drawn re-recorded, its colliders main's, and with the old bush (helpers/oldBuddleia.js) stood in the drawn hashes as main's.
  // #1569 built its dead trees, hawthorns, birches, gorse and brambles again: its drawn re-recorded, its colliders main's. Every other mesh hashes as main's, and
  // each gorse and bramble batch has main's matrices; the hawthorns are dealt into more batches, as they come in three shapes.
  // #1570 fitted its far hawthorns' and birches' leaf cards to the near ones' box without shrinking them: its drawn re-recorded, its colliders main's, and with the
  // old fitting (`fitCards`) put back the drawn hashes as main's, so nothing else of it changed.
  // #1591 shaped the ground under the climb and ended the haul roads short of it: its drawn re-recorded, its colliders main's. The loose stones, scree, roots
  // and one far bush's height there follow the ground; nothing of it moved in x or z, and every other piece is main's.
  // #1592 built its excavator again and moved the weeds round its tracks out of the steel: its drawn re-recorded, its colliders main's. Of its 242 meshes only
  // the excavator's and the three the tracks' weeds are batched in (the grass, the nettles and the docks) differ from main's.
  // The pit's climb cleared (after #1591): the plant and its heap stood the excavator in the lead-in, so they, the cabin, the excavator and two big boulders were moved
  // (1 to 2.7 m) and the rolled tyre half a metre off one: both hashes re-recorded, the same count. Piece by piece against main, every other collider and mesh is the same but for what
  // follows them: three loose boulders, the growth on that heap and at the plant, the weeds round the excavator and a few stones of scree.
  // #1593 fitted its site cabin together again: its drawn re-recorded, its colliders main's. With main's cabin put back every other mesh is as it was.
  // #1594 put its screening plant together again and made the plant's two conveyors solid, and stood the cabin's pallet against its front: both re-recorded, with 24
  // boxes along the conveyors. Without those its colliders are main's still (the test below), and with main's plant and cabin put back every other mesh is as it was.
  // The pallet by the pond, dealt into a big boulder here, steps off it too, and the growth round its foot goes with it.
  // #1595 laid a layer of stones over its heaps and rolled a few to their feet: its drawn re-recorded, its colliders main's. Without those two meshes the drawn
  // hashes as main's, c51d450a (the test below).
  // #1596 built its shipping container's skin, doors, chain and paint again: its drawn re-recorded (and the test below's), its colliders and every other mesh main's.
  // It then seated the grass and seedlings on the heaps' sides, and the weeds round the drums there, in the ground: re-recorded for those.
  // #2463 grew its floor's oaks in the farm's own shapes: its drawn re-recorded, here and in the tests below, its colliders main's, and with those oaks left out every other
  // mesh is main's, 33b1a400 (the test below).
  buildQuarry: { colliders: 325, colliderHash: '0c586d58', drawnHash: 'c92c6465' },
  // #1492 took out the river gateway's old gate, as #1448's stands in the same gap (Jamie, 25 December 2026, asked whether to: "Yes"): its two posts' and
  // leaf's colliders and its four meshes are gone, and every other collider and drawn piece is main's.
  // #1724 took the brook down to its new arch under the lane, so the last five lengths of the brook's stock fence (368 to 380) stand back on the lip of the
  // cut, the reeds and sedges there sit on the lower bank and the brook's water runs on under the bridge in one ribbon. The other 544 colliders hash to
  // 6eef4b05 on main and here, and so are the same.
  // The brook's stock fence ends against the lane's bridge's pier now (#1534): its last stretch and post moved and that post's strut is cut to it, so both hashes were re-recorded.
  // #1535 built that fence again as a stock fence, its spans 3 m or less (97 colliders, from 87): both re-recorded, and with it left out all the rest
  // hashes as main's. Then the drifts of rushes and sedge on the brook's banks past the village and
  // the wet mud at its edge by the lane's bridge: drawn re-recorded again, for them and nothing else.
  // #1647 narrowed the electric fence's gap: its drawn re-recorded, its colliders main's, and with the fence left out every other mesh is as it was (the test below).
  // #1648 wore the ground round the moor gate: drawn re-recorded for the pasture's tussocks and bracken left out there, dealt all the same so every other one and every chance after is main's.
  // #1676 built the river crossing's eight posts again, #1677 its gravel and ruts and #1679 its stones, and #1678 the river's water and bars: drawn re-recorded, its
  // colliders main's, and with those left out every other mesh is main's (the test below).
  // #1675 ran the river's water on from the stream, and #1680 built the reeds, rushes and sedge again and stood every plant on the slope: the hill's, the wood's (its pond's
  // reeds) and the pit's (its pond's plants) drawn re-recorded, here and in the tests below, their colliders main's. With those left out all three are main's (the last test).
  // #564 grew its willows and pollards again: the hill's drawn re-recorded, here and in the tests below, its colliders main's, and with those left out every other mesh is main's (the last test).
  // #2300 gave the sedge's flower stems three sides: the hill's and the pit's drawn re-recorded, here and in the tests below, their colliders main's, and with the sedge left
  // out every other mesh is main's (the last test).
  // #563 laid its river's steep banks over with earth and turf: the hill's drawn re-recorded, here and in the tests below, its colliders main's, and with the strips left out
  // every other mesh is main's (the last test).
  // The stream's head drawn as a trickle rising from the Moor's spring (#1760's batch): its drawn re-recorded, here and in the tests below, its colliders main's, and with the
  // stream's water left out everything drawn is main's, ac7e434c (the test below).
  // #2138 left out the twelve gorse clumps dealt onto the footpath and the trough's place: both re-recorded, here and in the tests below, for those twelve and nothing
  // else. With them put back the whole hill is main's, 559 colliders, 785cfdb3 and eb323496 (the test below).
  // #1723 laid stones, gravel and two ruts through the brook's ford and #1686 built its cowpats again in three ages: the hill's drawn re-recorded, here and in the tests below, its
  // colliders main's, and with those left out every other mesh is main's with its cowpats left out (the last test).
  // #1686 then slumped the fresh cowpat and dried the old one to a crust: the hill's drawn re-recorded again, here and in the tests below, for the cowpats and nothing else.
  // #2210 grew its bracken as beds of fronds: the hill's drawn re-recorded, here and in the tests below, for the bracken's shape and nothing else. Its colliders are main's, every
  // patch stands where its old plant did (brackenBeds.test.js), and with the bracken left out everything drawn is main's (the last test).
  // Its flask rock and cairn, and the pit's boulders, stones and scree, then had their stone laid on a face at a time (#1686), which splits a corner between two sides
  // in two: both drawn re-recorded, here and in the tests below, for those corners alone. Their colliders are main's, with the corners left whole every hash here was
  // main's, and with the stones left out every other mesh is (the last test).
  // #2114 grew the hill's gorse again, leant to the ground it stands on: its drawn re-recorded, here and in the tests below, for the gorse alone.
  // Its colliders are main's, and with the gorse left out every other mesh is (the last tests).
  // Its gorse's colliders were then carried down to the turf on their downhill side (#1077's batch): its colliderHash re-recorded, here and in the tests below, for those 248 alone. Everything
  // drawn is main's, and with them cut off again at the height of the ground at their middles every collider is main's, affb3912 (the last test).
  buildHill: { colliders: 547, colliderHash: 'b9f91a43', drawnHash: '7a56765f' },
  // The wood's ashes, birches, hazels, hollies and dead oaks had their trunks' stretches run on into each other, so their bark has no line round it: the wood's drawn re-recorded, here and in the
  // test below, its colliders main's, and with those trees left out every other mesh is main's (the last test).
  buildWoods: { colliders: 559, colliderHash: '62990810', drawnHash: '912fcfc9' },
  // #1422, as buildQuarry's. #2299 moved the brook's five alders beside its stock fence 3 m back from it: re-recorded for them, the same count.
  // #1686 settled Far Field's pond in its bank and grew its lily pads and the grass of its margin: drawn re-recorded, its colliders main's, and with the pond left out the rest is main's (the last test).
  buildFieldLandmarks: { colliders: 19, colliderHash: 'ae919ec7', drawnHash: '339c9f35' },
};

describe("the pit's, the hill's, the wood's and the landmarks' fittings stand where they stood (#1229)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider and everything drawn as main built it', (name) => {
    const now = built(name);
    if (process.env.PIT_HILL_WOOD_HASHES) console.log(`${name}: ${JSON.stringify(now)}`);
    expect(now).toEqual(BEFORE[name]);
  });

  it('buildHill: stands and draws everything as it did before, once the gorse left off the footpath and the trough\'s place is put back (#2138)', () => {
    const all = vi.spyOn(fields.hill, 'gorseKeptOff').mockReturnValue(false);
    try {
      expect(built('buildHill')).toEqual({ colliders: 559, colliderHash: '7d4232a8', drawnHash: '72036f54' });
      expect(all).toHaveBeenCalledTimes(260);
    } finally {
      all.mockRestore();
    }
  });

  it("keeps every collider the pit had before the plant's conveyors were solid, in their order (#1594)", () => {
    const { colliders, colliderHash } = built('buildQuarry', (b) => b[5] === 0.52); // the conveyors' boxes are the only ones that wide
    expect({ colliders, colliderHash }).toEqual({ colliders: 301, colliderHash: '59ade0b0' });
  });

  it("draws everything else on the hill as it was before the electric fence's gap was narrowed (#1647)", () => {
    expect(built('buildHill', undefined, 'electric fence')).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: 'b5894f31' });
  });

  // Main's with the same left out of it, mesh by mesh.
  it('draws everything else on the hill as it was before the river crossing and the gravel bars were built again (#1676 to #1679)', () => {
    expect(built('buildHill', undefined, ['brook', 'riffles', 'crossingPosts', 'gravel', 'ruts', 'crossingStones', 'barTufts', 'riverBar', 'cutBank'])).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '1a2974ad' });
  });

  it("draws everything else in the pit as it was before its heaps' stones were laid over them (#1595)", () => {
    expect(built('buildQuarry', undefined, 'pitHeaps')).toEqual({ colliders: 325, colliderHash: '0c586d58', drawnHash: '9fb8e341' }); // c51d450a with the container and the heaps' growth as they were before #1596
  });

  // #1680 and #1675: main's hashes with the same left out of it, so nothing but the river's water, its plants and the ponds' reeds is drawn another way.
  it.each([
    ['buildHill', ['brook', 'riffles', 'stream', 'reeds', 'reeds-tall', 'reeds-mid', 'reeds-rush', 'rushes', 'brookRushes', 'sedge', 'brookSedge', 'meadowTussocks', 'barTufts', 'thistles', 'docks', 'cowpats', 'cutBank'], 'cf3e18d4'],
    ['buildWoods', ['reeds'], '15150599'],
    ['buildQuarry', ['pit-reeds', 'pit-rushes', 'pit-sedge'], 'bc0434e2'],
  ])("%s: draws everything else as it was before the river's plants were built again and seated (#1675, #1680)", (name, without, drawnHash) => {
    expect(built(name, undefined, without).drawnHash).toBe(drawnHash);
  });

  it("buildQuarry: draws everything else as it was before its floor's oaks were grown in the farm's own shapes, and places every oak as it was (#2463)", () => {
    const names = ['spreading', 'twisted', 'domed', 'open'].map((n) => `oak ${n}`);
    const { scene } = buildOne('buildQuarry');
    expect(built('buildQuarry', undefined, names.filter((n) => scene.getObjectByName(n)))).toEqual({ colliders: 325, colliderHash: '0c586d58', drawnHash: '33b1a400' });
  });

  it('buildHill: draws everything else as it was before the willows were grown again, and stands them in the same places (#564)', () => {
    expect(built('buildHill', undefined, ['willows', 'pollards'])).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '16b03c12' });
  });

  it.each([
    ['buildHill', ['sedge', 'brookSedge'], { colliders: 547, colliderHash: 'b9f91a43', drawnHash: 'cd6e31a2' }],
    ['buildQuarry', ['pit-sedge'], { colliders: 325, colliderHash: '0c586d58', drawnHash: '1b0c8c18' }],
  ])("%s: draws everything but the sedge as it was before its flower stems had three sides (#2300)", (name, without, main) => {
    expect(built(name, undefined, without)).toEqual(main);
  });

  it("buildHill: draws everything but the stream's water as it was before its head was narrowed to a trickle (#1760)", () => {
    expect(built('buildHill', undefined, 'stream')).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '3cc5b689' });
  });

  it("buildHill: draws everything but the river's steep banks as it was before they were laid (#563)", () => {
    expect(built('buildHill', undefined, 'cutBank')).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '4dedc8f0' });
  });

  it('buildWoods: draws everything else as it was before the bark ran on up its trunks', () => {
    expect(built('buildWoods', undefined, 'woodTrees')).toEqual({ colliders: 559, colliderHash: '62990810', drawnHash: '2ee79cf0' });
  });

  it("buildHill: draws everything else as it was before the brook's ford had stones and its cowpats came in three ages (#1723, #1686)", () => {
    expect(built('buildHill', undefined, ['cowpats', 'fordGravel', 'fordRuts', 'fordStones'])).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '9379d18a' });
  });

  it("buildFieldLandmarks: draws everything else as it was before Far Field's pond was settled in its bank (#1686)", () => {
    expect(built('buildFieldLandmarks', undefined, ['farPond', 'pondWater'])).toEqual({ colliders: 19, colliderHash: 'ae919ec7', drawnHash: 'b8135f1d' });
  });

  it('buildHill: draws everything but the bracken as it was before its beds were grown (#2210)', () => {
    expect(built('buildHill', undefined, 'bracken')).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '55902b9f' });
  });

  it('buildHill: draws everything but its gorse as it was before it was grown again (#2114)', () => {
    expect(built('buildHill', undefined, 'gorse')).toEqual({ colliders: 547, colliderHash: 'b9f91a43', drawnHash: '61b256e8' });
  });

  it.each([
    ['buildHill', ['flaskRock', 'drawbarStone'], { colliders: 547, colliderHash: 'b9f91a43', drawnHash: '1e95bb58' }],
    ['buildQuarry', ['quarryStones', 'quarryBoulders', 'pit-scree'], { colliders: 325, colliderHash: '0c586d58', drawnHash: '2f385704' }],
  ])('%s: draws everything but its stones as it was before their texture was laid a face at a time (#1686)', (name, stones, was) => {
    expect(built(name, undefined, stones)).toEqual(was);
  });

  it("buildHill: stands every collider but its gorse's where it was before those were carried down to the turf (#1077's batch)", () => {
    const cut = (made) => {
      const gorse = made.filter((d) => d.by.startsWith('buildGorse'));
      expect(gorse).toHaveLength(248);
      for (const d of gorse) {
        const ground = heights.heightAt(d.at[0], d.at[2]);
        const tall = d.at[1] + d.args[0] - ground; // its top is where it was
        d.args[0] = tall / 2;
        d.at[1] = ground + tall / 2;
      }
    };
    expect(built('buildHill', undefined, null, cut)).toEqual({ colliders: 547, colliderHash: 'affb3912', drawnHash: '7a56765f' });
  });
});
