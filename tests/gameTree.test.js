import { describe, it, expect } from 'vitest';
import { buildGameTree } from '../src/console/gameTree.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { BodyAge } from '../src/vehicle/bodyAge.ts';
import { SnowBlade } from '../src/vehicle/snowBlade.ts';
import { SnowChains } from '../src/vehicle/snowChains.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { ManualDrivetrain, DEFAULT_GEARBOX_PARAMS as G } from '../src/vehicle/manualDrivetrain.ts';
import { DriveSwitch } from '../src/vehicle/driveMode.ts';
import { TOR_SPEC, QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { Drivetrain } from '../src/vehicle/drivetrain.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';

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

describe('the river\'s warning in the console tree and the panel (#1684)', () => {
  it('reads why a girl did or didn\'t warn you at river.warn', () => {
    const root = buildGameTree({ units: [], companions: [], weather: {}, riverRemarks: { describe: () => '3 s ago you came within reach: Amy said it.' } }, {}).children();
    expect(root.river.children().warn.get()).toBe('3 s ago you came within reach: Amy said it.');
  });

  it('shows the same beside the river in the panel, whose folder never builds in node, so its source is read', () => {
    expect(readSource('src/debug/girlsTab.ts')).toContain("show(out, 'the warning at the river\\'s crossing', () => g.riverRemarks.describe())");
  });
});

describe('a cracked plastic in the console tree (#144)', () => {
  it('cracks a piece, ties others and clears them at vehicle.<id>, only on the pieces the quad has', () => {
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const faults = new Faults();
    const unit = standIn({ id: 'farm300', name: 'Red quad', spec: { id: 'farm300' }, bodyAge: new BodyAge(0.5), barnFind: null, quad: standIn({ faults }) });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().farm300.children();
    v.plasticCrack.set('frontRight');
    expect([faults.has('plastic'), faults.plasticPiece, v.plasticCrack.get()]).toEqual([true, 1, 'frontRight']);
    v.plasticTied.children().front.set(true);
    expect([faults.isTied(4), v.plasticTied.children().front.get()]).toEqual([true, true]);
    v.plasticCrack.set('none');
    expect(faults.has('plastic')).toBe(false);
    faults.plasticPieces = [];
    const none = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().farm300.children();
    expect('plasticCrack' in none).toBe(false); // a vehicle with no plastics to crack
  });
});

describe('the snow blade in the console tree (#141)', () => {
  it('fits it, lets it down, angles it and loosens its pin at vehicle.rb300, as the snowblade scene does', () => {
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const blade = new SnowBlade(true);
    const unit = standIn({ id: 'rb300', name: 'RB300', spec: { id: 'rb300' }, bodyAge: new BodyAge(0.5), barnFind: null, quad: standIn({ snowBlade: blade }) });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().rb300.children();
    v.snowBladeDown.set(true);
    expect(blade.lowered).toBe(false); // not until it is fitted
    v.snowBlade.set(true);
    v.snowBladeDown.set(true);
    v.snowBladeAngle.set('right');
    v.snowBladeSloppy.set(true);
    expect(blade).toMatchObject({ fitted: true, lowered: true, angle: -1, sloppy: true });
    expect(v.snowBladeAngle.get()).toBe('right');
    v.snowBlade.set(false);
    expect(blade.fitted).toBe(false);
  });

  it('is not on a vehicle that cannot have one', () => {
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const unit = standIn({ id: 'farm300', name: 'Red quad', spec: { id: 'farm300' }, bodyAge: new BodyAge(0.5), barnFind: null, quad: standIn({ snowBlade: new SnowBlade(false) }) });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().farm300.children();
    expect(v.snowBlade).toBeUndefined();
  });
});

describe('the snow chains in the console tree (#142)', () => {
  it('puts all four on, says which are on and sets their wear at vehicle.tor, as the snowchains scene does', () => {
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const chains = new SnowChains(true);
    const unit = standIn({ id: 'tor', name: 'Tor', spec: { id: 'tor' }, bodyAge: new BodyAge(0.5), barnFind: null, quad: standIn({ snowChains: chains }) });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().tor.children();
    expect(v.snowChains.get()).toBe(false);
    chains.fit(1);
    expect(v.snowChainWheels.get()).toBe('front right');
    v.snowChains.set(true);
    expect(chains.fitted).toEqual([true, true, true, true]);
    expect(v.snowChainWheels.get()).toBe('all four');
    v.snowChainWear.set(0.7);
    expect(chains.wear).toEqual([0.7, 0.7, 0.7, 0.7]);
    v.snowChains.set(false);
    expect(chains.count).toBe(0);
  });

  it('is not on a vehicle that cannot have them', () => {
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const unit = standIn({ id: 'farm300', name: 'Red quad', spec: { id: 'farm300' }, bodyAge: new BodyAge(0.5), barnFind: null, quad: standIn({ snowChains: new SnowChains(false) }) });
    const v = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().farm300.children();
    expect(v.snowChains).toBeUndefined();
  });
});

describe('low range in the console tree (#918)', () => {
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
  const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
  const torNode = (gearbox, drive) => {
    const quad = standIn({ manual: true, gearbox, drivetrain: new ManualDrivetrain({}, gearbox), drive });
    const unit = standIn({ id: 'tor', name: 'Tor', spec: { id: 'tor' }, bodyAge: new BodyAge(0.5), barnFind: null, quad });
    const tree = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().tor;
    return [quad, findPath(tree, 'range'), findPath(tree, 'drive')];
  };
  // The range sits wherever the drive switch sits in a vehicle's node: find it by name.
  function findPath(node, name) {
    const kids = node.children?.();
    if (!kids) return null;
    if (kids[name]) return kids[name];
    for (const k of Object.values(kids)) {
      const f = findPath(k, name);
      if (f) return f;
    }
    return null;
  }

  it('watches and sets the Tor\'s range, low bringing 4WD, and keeps it out of 2WD while in low', () => {
    const [quad, range, drive] = torNode({ ...G, ...TOR_SPEC.gearbox }, new DriveSwitch({ lock: true }));
    expect(range.get()).toBe('high');
    range.set('low');
    expect([quad.drivetrain.range, quad.drive.mode]).toEqual(['low', '4wd']);
    drive.set('2wd');
    expect(quad.drive.mode).toBe('4wd');
    range.set('high');
    drive.set('2wd');
    expect(quad.drive.mode).toBe('2wd');
  });

  it('is not on a gearbox without low range', () => {
    const [, range] = torNode({ ...G }, new DriveSwitch({ lock: true }));
    expect(range).toBe(null);
  });

  it('watches and sets the Bruin\'s range too, on an automatic (#919)', () => {
    const params = { ...DEFAULT_VEHICLE_PARAMS, ...QUAD_SPECS.find((q) => q.id === 'bruin').vehicle };
    const quad = standIn({ manual: false, params, drivetrain: new Drivetrain(params), drive: new DriveSwitch({ lock: true }) });
    const unit = standIn({ id: 'bruin', name: 'Bruin', spec: { id: 'bruin' }, bodyAge: new BodyAge(0.5), barnFind: null, quad });
    const tree = buildGameTree(standIn({ units: [unit], companions: [], weather: {} }), {}).children().vehicle.children().bruin;
    const range = findPath(tree, 'range');
    expect(range.get()).toBe('high');
    range.set('low');
    expect([quad.drivetrain.range, quad.drive.mode]).toEqual(['low', '4wd']);
  });
});
