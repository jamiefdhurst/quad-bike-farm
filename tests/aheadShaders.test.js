import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { prepareAheadShaders, prepareGameShaders } from '../src/core/gameShaders.ts';

// Everyone the lane builds behind the start card has her programs prepared whenever she is built, not only if it was before the scene's own pass (#1950).

const person = (name) => {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name })));
  return { rig: { root } };
};

/** A game as far as prepareAheadShaders reads it, with every material it asks for kept: plain, and with the snow coat on. */
function standIn() {
  const plain = [];
  const coated = [];
  let coat = false;
  const scene = new THREE.Scene();
  const view = { masters: new Map(), rigs: {}, kidRigs: [] };
  const g = {
    scene,
    camera: new THREE.PerspectiveCamera(),
    renderer: {
      info: { programs: [] },
      shadowMap: {},
      render: () => {},
      compileAsync: async (root) => root.traverse((o) => o.material?.name && (coat ? coated : plain).push(o.material.name)), // named here: the rack straps it prepares too are not
    },
    companions: [],
    weatherHost: { standInCoat: () => ((coat = true), () => (coat = false)) },
    trafficHost: { road: { model: null }, view },
  };
  const build = (list, key, name) => scene.add((list[key] = person(name)).rig.root); // hidden in the scene, as trafficView.ts leaves her
  return { g, view, plain, coated, build };
}

describe("the lane's visitors and kids (#1950)", () => {
  it('are prepared with what is built ahead, with the snow coat and without', async () => {
    const { g, view, plain, coated, build } = standIn();
    build(view.rigs, 'post', 'red polo');
    build(view.kidRigs, 1, 'plaid'); // the second in the line first: the first has no rig yet
    await prepareAheadShaders(g);
    expect(plain.sort()).toEqual(['plaid', 'red polo']);
    expect(coated.sort()).toEqual(['plaid', 'red polo']);
  });

  it('are caught when built after an earlier batch was prepared, and each asked for once', async () => {
    const { g, view, plain, build } = standIn();
    build(view.rigs, 'mover', 'orange polo');
    await prepareAheadShaders(g);
    build(view.kidRigs, 0, 'plaid');
    await prepareAheadShaders(g);
    expect(plain).toEqual(['orange polo', 'plaid']);
    expect(prepareAheadShaders(g)).toBe(null);
  });
});

describe('the shader step behind the start card (#2034)', () => {
  it('says where its time went over its three passes and the shadows, and how often it gave the page back', async () => {
    const { g, plain, coated, build } = standIn();
    build({}, 'barn', 'barn wall');
    g.weatherHost.coatAhead = () => null;
    await prepareGameShaders(g);
    expect(plain).toEqual(['barn wall']);
    expect(coated).toEqual(['barn wall']);
    const { split, pauses, ms } = g.shaderPrep;
    expect(Object.keys(split).sort()).toEqual(['asking', 'driver', 'paused', 'shadows']);
    for (const v of [...Object.values(split), pauses]) expect(Number.isFinite(v) && v >= 0).toBe(true);
    expect(split.asking + split.paused + split.driver + split.shadows).toBeLessThanOrEqual(ms + 1); // parts of the whole, not more than it
  });
});
