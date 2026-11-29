import { describe, it, expect } from 'vitest';
import { buildGameTree } from '../src/console/gameTree.js';
import { BodyAge } from '../src/vehicle/bodyAge.js';

// The tree is built from thunks, so a bare stand-in game is enough to see where each path lives.
const rootOf = () => buildGameTree({ units: [], companions: [], weather: { snow: 0.2, cover: 0.4 } }, {}).children();

describe('the console tree', () => {
  it('has the snow settings under weather, where the docs and testing issues say they are', () => {
    const weather = rootOf().weather.children();
    expect(weather.snow.get()).toBe(0.2);
    expect(weather.snowCover.get()).toBe(0.4);
  });
});

describe('a vehicle in the console tree', () => {
  it('watches and sets its body wear at vehicle.<id>.bodyWear (#123)', () => {
    // Everything else a vehicle's node reads comes back as a harmless stand-in.
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const unit = standIn({ id: 'farm300', name: 'Red quad', spec: { id: 'farm300' }, bodyAge: new BodyAge(0.5), barnFind: null });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().farm300.children();
    expect(v.bodyWear.get()).toBe(0.5);
    v.bodyWear.set(0.8);
    expect(unit.bodyAge.wear).toBe(0.8);
  });
});
