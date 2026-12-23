import { describe, it, expect, beforeAll, vi } from 'vitest';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildWoods } from '../src/world/woodsProps.ts';
import { farSwapsIn } from '../src/world/kits/inNumbers.ts';
import { woodsPlants, createWoods } from '../src/world/woods.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { LAYOUT } from '../src/world/layout.ts';

// Hollow Wood's new trees as built (#848): every kind placed in numbers through the kit with its far version, each trunk solid and one the winch can
// hook, as the oaks are.

// No beech: `layout.woods.mix.beech` is 0 until its crown passes the look (#848).
const KINDS = ['ash', 'birch', 'snag', 'hazel', 'holly'];

describe('the wood\'s new trees as built (#848)', () => {
  let c;
  let group;
  let anchorsBefore;
  const colliders = [];
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    c = headlessContext();
    anchorsBefore = c.anchors.length;
    const stub = c.physics;
    c.physics = { createCollider: (desc) => (colliders.push(desc), stub) };
    buildWoods(c);
    group = c.scene.getObjectByName('woodTrees');
  });

  it('places every kind through the kit, each with its far version for the far detail to swap in', () => {
    expect(group).toBeTruthy();
    const names = new Set();
    group.traverse((o) => names.add(o.name));
    for (const k of KINDS) expect([...names].some((n) => n.startsWith(`wood-${k}`)), k).toBe(true);
    expect(farSwapsIn(group).length).toBeGreaterThanOrEqual(KINDS.length);
  });

  it('gives each tree of the mix and each hazel and holly a trunk you can\'t ride through and one the winch can hook', () => {
    const woods = createWoods(LAYOUT);
    const { mix } = woodsPlants(woods, LAYOUT, streamFor('buildWoods'), streamFor('woodTrees'));
    const placed = mix.trees.length + mix.bushKinds.filter(Boolean).length;
    expect(colliders.length).toBeGreaterThanOrEqual(placed);
    expect(c.anchors.length - anchorsBefore).toBeGreaterThanOrEqual(placed);
  });
});
