import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { WeatherHost } from '../src/world/weatherHost.js';
import { WorldSnow } from '../src/world/snowCoatView.js';
import { DEFAULT_SNOW_COAT_PARAMS } from '../src/world/snowCoat.js';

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

describe("the snow's programs prepared on a day without snow (#1805)", () => {
  it('lays the coat while the programs are asked for, then takes it off the world and the vehicles', async () => {
    const { g, host, roof } = standIn();
    const keys = () => [roof.material.customProgramCacheKey()];
    const plain = keys();
    let during;
    const n = await host.prepareSnowShaders(async () => (during = keys()));
    expect(n).toBeGreaterThan(0);
    expect(during.every((k) => k.endsWith('|snowstandard'))).toBe(true);
    expect(keys()).toEqual(plain);
    expect(host.snowCoated).toBe(false);
    expect(g.units[0].snowUniforms).toBeUndefined();
    host.coatSnow(); // and the first snow in play lays it again, with the same keys as were prepared
    expect(keys()).toEqual(during);
  });

  it('keeps the coat if snow came while the programs were prepared, and does nothing on a day it is already laid', async () => {
    const { g, host, roof } = standIn();
    await host.prepareSnowShaders(async () => (g.weather.snow = 0.4));
    expect(host.snowCoated).toBe(true);
    expect(roof.material.customProgramCacheKey()).toMatch(/\|snowstandard$/);
    let asked = false;
    expect(await host.prepareSnowShaders(async () => (asked = true))).toBe(0);
    expect(asked).toBe(false);
  });
});
