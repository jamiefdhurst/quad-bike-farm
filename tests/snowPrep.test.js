import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { WeatherHost } from '../src/world/weatherHost.ts';
import { WorldSnow } from '../src/world/snowCoatView.ts';
import { DEFAULT_SNOW_COAT_PARAMS } from '../src/world/snowCoat.ts';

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
    world: { covered: () => false },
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
