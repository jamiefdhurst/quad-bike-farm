import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';

// Everyone else on the girls' model dressed from her role (#867), in node: the lane kids each once by their place in the line, ahead; the
// neighbour calling at the farm in what she has on in her yard; the mover in hers. And what each has on comes from today's deal, not by hand.

let gltf;
let TrafficView;
let RolesToday;
let neighbourOutfit;
beforeAll(async () => {
  gltf = await loadCompanionGltf();
  ({ TrafficView } = await import('../src/visitors/trafficView.ts'));
  ({ RolesToday } = await import('../src/npc/roles.ts'));
  ({ neighbourOutfit } = await import('../src/world/neighbourLook.ts'));
}, 60000);

const partNames = (rig) => rig.outfitParts.map((p) => p.name).sort();

describe('the lane kids', () => {
  it('are each dressed once, from the kid role for her place in the line, and kept so', () => {
    const roles = new RolesToday(3, 2, () => ({ peak: 9, rain: 0 }));
    const view = new TrafficView(new THREE.Scene(), () => 0, gltf, null, () => 0, roles);
    for (let i = 0; i < 3; i++) {
      const k = view.kidRig(i);
      expect(k.wears, `kid ${i}`).toEqual(roles.dress('kid', { slot: i }).wears);
      expect(view.kidRig(i), `kid ${i}`).toBe(k);
      expect(partNames(k.rig), `kid ${i}`).toContain('polo');
      expect(k.sitHips, `kid ${i}`).toBeTruthy();
    }
  }, 60000);
});

describe('the visitors', () => {
  it('dress the neighbour who calls as she is in her yard, and the mover from her own role', () => {
    const roles = new RolesToday(8, 5, () => ({ peak: 6, rain: 0 }));
    const view = new TrafficView(new THREE.Scene(), () => 0, gltf, null, () => 0, roles);
    const visiting = view.rigFor('neighbour');
    expect(visiting.wears).toEqual(roles.dress('neighbour', { base: neighbourOutfit() }).wears);
    expect(visiting.wears.join()).toMatch(/jumper/); // 6 °C: her jumper on
    expect(partNames(visiting.rig)).toEqual(expect.arrayContaining(['polo', 'jumper']));
    const mover = view.rigFor('mover');
    expect(mover.wears).toEqual(roles.dress('mover').wears);
    expect(partNames(mover.rig)).toContain('polo');
  }, 60000);

  it('dress the neighbour in her yard from her role, as she is when she calls', async () => {
    const { NeighbourHost } = await import('../src/visitors/neighbourHost.ts');
    const { createNeighbourFarm } = await import('../src/world/neighbourFarm.ts');
    const { LAYOUT } = await import('../src/world/layout.ts');
    const roles = new RolesToday(8, 5, () => ({ peak: 6, rain: 0 }));
    const game = {
      seed: 7,
      world: { props: { neighbourFarm: { group: { visible: true }, setNight: () => {}, setAway: () => {} } }, outbuildings: { neighbour: createNeighbourFarm(LAYOUT) }, groundHeightAt: () => 0 },
      audioHub: {},
      models: { companion: gltf },
      scene: new THREE.Scene(),
      roles,
    };
    const host = new NeighbourHost(game);
    const rig = host.ensureRig();
    expect(partNames(rig)).toEqual(expect.arrayContaining(['polo', 'jumper'])); // 6 °C: her jumper on
    const visiting = new TrafficView(new THREE.Scene(), () => 0, gltf, null, () => 0, roles).rigFor('neighbour');
    expect(partNames(rig)).toEqual(partNames(visiting.rig));
    expect(host.describeWear()).toBe(roles.dress('neighbour', { base: neighbourOutfit() }).wears.join(', '));
  }, 60000);

  it('dress Bev and the tuner from theirs, for the weather they set out in', () => {
    const roles = new RolesToday(8, 5, () => ({ peak: 6, rain: 0 }));
    const view = new TrafficView(new THREE.Scene(), () => 0, gltf, null, () => 0, roles);
    view.dressPostie({ temperature: 20, rain: 0 });
    expect(view.rigs.post.figure.wears).toEqual(roles.dress('post', { weather: { temperature: 20, rain: 0 } }).wears);
    view.dressTuner({ temperature: 4, rain: 0 });
    expect(view.rigs.tuner.figure.wears).toEqual(expect.arrayContaining(['softshell']));
    expect(roles.wears('tuner')).toEqual(view.rigs.tuner.figure.wears);
  }, 60000);
});
