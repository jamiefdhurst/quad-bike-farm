import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { WeatherHost } from '../src/world/weatherHost.ts';
import { WorldSnow } from '../src/world/snowCoatView.ts';
import { DEFAULT_SNOW_COAT_PARAMS } from '../src/world/snowCoat.ts';
import { prepareGameShaders } from '../src/core/gameShaders.ts';

// The snow's programs prepared behind the start card on a day without snow (#1805): the coat laid, every program asked for, the coat taken off.

function standIn(weather = { cover: 0, snow: 0 }) {
  const scene = new THREE.Scene();
  const roof = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const quadModel = new THREE.Group();
  const tank = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  quadModel.add(tank);
  scene.add(roof, quadModel);
  const g = {
    scene,
    weather,
    snowCoatParams: { ...DEFAULT_SNOW_COAT_PARAMS },
    world: { covered: () => false, snowCovered: () => false },
    units: [{ quad: { model: quadModel, position: { x: 0, z: 0 } } }],
  };
  g.worldSnow = new WorldSnow(g.snowCoatParams);
  const host = new WeatherHost(g); // with no ground of its own, so no snow-clearing grid
  g.world.terrain = { mesh: { userData: {} } };
  return { g, host, roof };
}

describe("the snow's programs prepared on stand-ins of the materials (#1805)", () => {
  it("swaps coated copies onto the meshes and puts the game's own back, leaving those exactly as they were", () => {
    const { g, host, roof } = standIn();
    const mine = roof.material;
    const key = mine.customProgramCacheKey();
    const back = host.standInCoat(g.scene);
    expect(roof.material).not.toBe(mine);
    expect(roof.material.customProgramCacheKey()).toBe(`${key}|snowstandard`);
    back();
    expect(roof.material).toBe(mine);
    expect(mine.customProgramCacheKey()).toBe(key);
    expect(Object.hasOwn(mine, 'onBeforeCompile') || Object.hasOwn(mine, 'customProgramCacheKey')).toBe(false); // its shape untouched
    expect(mine.userData.snowCoat).toBeUndefined();
    host.coatSnow(); // and the first snow in play gives the material the key its stand-in was prepared with
    expect(mine.customProgramCacheKey()).toBe(`${key}|snowstandard`);
  });

  it("carries a material's own patch and key over to its stand-in, and leaves the vehicles and the ground out as coatSnow does", () => {
    const { g, host, roof } = standIn();
    roof.material.onBeforeCompile = () => {};
    roof.material.customProgramCacheKey = () => 'mud';
    const tank = g.units[0].quad.model.children[0];
    const back = host.standInCoat(g.scene);
    expect(roof.material.customProgramCacheKey()).toBe('mud|snowstandard');
    expect(tank.material.customProgramCacheKey()).not.toMatch(/snow/);
    back();
    expect(g.units[0].quad.model.userData.snowOwn).toBeUndefined(); // its mark put back
  });

  it('does nothing while it is snowing, as nothing made since is coated', () => {
    const { g, host } = standIn();
    host.coatSnow();
    expect(host.standInCoat(g.scene)).toBe(null);
  });
});

describe('the coat asked for behind the card wherever a thing stands then (#2128)', () => {
  // A program as three tells one from another here: the kind of material, flat-shaded or not, and its key (the coat adds "|snowstandard").
  const program = (m) => `${m.type}${m.flatShading ? ' flat' : ''} ${m.customProgramCacheKey()}`;

  it("asks for the coat on what is indoors at load, as the first snow coats it if it has been carried out of doors by then", async () => {
    const { g, host, roof } = standIn();
    // The oil bottle's cap, ribbed so flat-shaded, on the barn's shelf behind the card: the barn covers everything past x 10.
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02), new THREE.MeshStandardMaterial({ flatShading: true }));
    cap.position.set(20, 1, 0);
    roof.position.set(0, 1, 0);
    g.scene.add(cap);
    g.world.covered = (x) => x > 10;
    const asked = new Set();
    Object.assign(g, {
      camera: new THREE.PerspectiveCamera(),
      companions: [],
      weatherHost: host,
      renderer: { info: { programs: [] }, shadowMap: {}, render: () => {}, compileAsync: async (root) => root.traverseVisible((o) => o.material && asked.add(program(o.material))) },
    });
    await prepareGameShaders(g);
    cap.position.set(0, 1, 0); // carried to the bench end, out of doors, before the first snow
    host.coatSnow();
    expect(program(cap.material)).toMatch(/flat .*\|snowstandard$/); // the snow did coat it
    expect(asked).toContain(program(cap.material)); // and its program was asked for behind the card, so the first look at it links nothing
    expect(asked).toContain(program(roof.material));
  });
});
