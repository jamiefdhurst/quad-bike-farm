import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { barnShape, barnLocal, placeInBarn } from '../src/world/barn.ts';
import { barnColumns, GABLE_WINDOWS, WINDOW_FRAME } from '../src/world/barnWide.ts';
import { HOOKS_PER_ROW } from '../src/workshop/keyBoardModel.ts';

// What hangs on the barn's inside walls (#1491): the weather station and the calendar hung behind the roof's columns and the clock ran into a window, as
// the columns and the windows came after the places. Every entry of `layout.barnLocal` that is against an inside wall is built as the game builds it and
// measured, so a thing hung there later is held to the same, and one with no model here fails.

const COLUMN_GAP = 0.3; // m clear along the wall of every column's side
const WINDOW_GAP = 0.15; // m clear of every window's frame, along the wall or up it
const AT_WALL = 0.2; // m from a wall's inside face: closer than this it hangs on the wall or has its back to it (the desk stands 0.35 off)

// The barn as it is before it is turned, so a box measured along the world's axes is measured along its walls.
const flat = { ...LAYOUT, ...barnLocal(LAYOUT), barnLocal: null };
const shape = barnShape(flat);
const { inner } = shape;
const world = { layout: flat, heightAt: () => 0 };

/** The wall `spot` is against, by its inside face, or null for one out in the room. */
function wallOf(spot) {
  if (typeof spot?.x !== 'number' || typeof spot?.z !== 'number') return null;
  if (spot.x - inner.minX < AT_WALL) return 'back';
  if (inner.maxX - spot.x < AT_WALL) return 'doors';
  if (spot.z - inner.minZ < AT_WALL) return 'bench';
  if (inner.maxZ - spot.z < AT_WALL) return 'far';
  return null;
}

const hung = Object.entries(barnLocal(LAYOUT)).map(([key, spot]) => ({ key, wall: wallOf(spot) })).filter((h) => h.wall);

/** How far the thing measured as `box` reaches along its wall and up it. */
const reach = (wall, box) => (wall === 'back' || wall === 'doors'
  ? { lo: box.min.z, hi: box.max.z, low: box.min.y, high: box.max.y }
  : { lo: box.min.x, hi: box.max.x, low: box.min.y, high: box.max.y });

/** m between two reaches along the wall or up it, whichever parts them more; under 0 they overlap. */
const gapOf = (a, b) => Math.max(a.lo - b.hi, b.lo - a.hi, a.low - b.high, b.low - a.high);

const columns = barnColumns(shape).map((c) => ({ wall: c.x < shape.x ? 'back' : 'doors', lo: c.z - c.hz, hi: c.z + c.hz, low: -1, high: shape.wallHeight }));
const windows = ['bench', 'far'].flatMap((wall) => GABLE_WINDOWS.map(([u, v]) => ({
  wall, lo: shape.x + u - WINDOW_FRAME.halfWidth, hi: shape.x + u + WINDOW_FRAME.halfWidth, low: v - WINDOW_FRAME.down, high: v + WINDOW_FRAME.up,
})));

/** Where the middle of `r` is along its wall from the wall's own middle, as barnPlan.ts writes it. */
const middle = ({ wall, lo, hi }) => (lo + hi) / 2 - (wall === 'back' || wall === 'doors' ? shape.z : shape.x);

/** Every thing of `list` nearer than `least` to one of `others` on its wall, in words. */
const tooClose = (list, others, least, what) => list.flatMap(({ key, wall, reach: r }) =>
  others.filter((o) => o.wall === wall && gapOf(r, o) < least).map((o) => `${key} is ${gapOf(r, o).toFixed(3)} m from the ${what} at ${middle(o).toFixed(2)}`));

const measured = [];

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { hangBarnBoards } = await import('../src/world/weatherStation.ts');
  const { buildKeyBoardModel } = await import('../src/workshop/keyBoardModel.ts');
  const { buildToolBoardModel } = await import('../src/workshop/toolBoardModel.ts');
  const { buildBottleShelfModel } = await import('../src/world/bottleShelfModel.ts');
  const { buildSparesModel } = await import('../src/workshop/sparesModel.ts');
  const { MoneyTinView } = await import('../src/world/moneyTinView.ts');
  const { HelmetHooks } = await import('../src/world/helmetHooks.ts');
  const { JobBoardView } = await import('../src/world/jobBoard.ts');
  const { WallCalendar } = await import('../src/world/wallCalendar.ts');
  const { TrophyShelf } = await import('../src/world/trophyShelf.ts');
  const { PhotoBoardView } = await import('../src/photos/photoBoard.ts');
  const { ClassifiedsView } = await import('../src/visitors/classifiedsView.ts');
  const { RoadSheet, sheetAnchor } = await import('../src/world/rollingRoadView.ts');
  const { BiscuitTinView } = await import('../src/world/biscuitTinView.ts');
  for (const View of [MoneyTinView, JobBoardView, PhotoBoardView, ClassifiedsView]) vi.spyOn(View.prototype, 'buildCard').mockImplementation(() => {}); // the close-up's page, not the thing on the wall
  vi.spyOn(MoneyTinView.prototype, 'refresh').mockImplementation(() => {});
  for (const View of [JobBoardView, PhotoBoardView, ClassifiedsView]) vi.spyOn(View.prototype, 'draw').mockImplementation(() => {});
  const game = { world, scene: new THREE.Scene(), player: {}, companions: [] };
  const stand = (key, model) => {
    model.rotation.y = flat[key].yaw ?? 0;
    return placeInBarn(flat, model, flat[key].x, 0, flat[key].z);
  };
  const { station, wallClock } = hangBarnBoards(game.scene, flat, 0);
  const jobs = new JobBoardView({ game, board: {}, records: {}, challenges: {} });
  const rosettes = new TrophyShelf({ game });
  rosettes.show(Array.from({ length: 8 }, () => ({ rosette: 0xb02020 }))); // as many as it ever shows
  const snacks = new THREE.Scene();
  new BiscuitTinView({ scene: snacks, world }).tin.setOpen(1); // the lid up, as it stands while a girl is at it
  const tin = new MoneyTinView({ game: { ...game, scene: new THREE.Scene() }, market: {} });
  tin.tin.setOpen?.(1);
  const models = {
    weatherStation: station.group,
    clock: wallClock.group,
    keyBoard: stand('keyBoard', buildKeyBoardModel(Array.from({ length: HOOKS_PER_ROW }, (_, i) => `Quad ${i}`), () => 0.5)), // a full row of hooks: the widest it grows
    toolBoard: stand('toolBoard', buildToolBoardModel()),
    bottleShelf: stand('bottleShelf', buildBottleShelfModel(() => 0.5)),
    sparesRack: stand('sparesRack', buildSparesModel()),
    moneyTin: tin.tin.group.parent,
    helmetHooks: new HelmetHooks(new THREE.Scene(), flat, () => 0).group,
    jobsBoard: jobs.jobs.group,
    recordsBoard: jobs.recordsBoard.group,
    calendar: new WallCalendar({ game, date: { weekday: 0, dom: 1, month: 0, monthName: 'January', year: 1 } }).group,
    trophyShelf: rosettes.group,
    photoBoard: new PhotoBoardView({ game, wall: { photos: [] } }).group,
    classifieds: new ClassifiedsView({ game, market: { ads: [] } }).group,
    roadSheet: new RoadSheet({ game, anchor: sheetAnchor(flat, 0) }).group,
    snackTin: snacks.getObjectByName('snackTin'),
  };
  for (const { key, wall } of hung) {
    if (!models[key]) continue;
    let root = models[key];
    while (root.parent) root = root.parent;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    models[key].traverse((o) => {
      if (o.isMesh && o.material.visible !== false) box.union(new THREE.Box3().setFromObject(o, true));
    });
    measured.push({ key, wall, reach: reach(wall, box) });
  }
});

describe('what hangs on the barn\'s walls', () => {
  it('is every entry of the barn\'s own against an inside wall, each measured from its own model', () => {
    expect(measured.map((m) => m.key).sort()).toEqual(hung.map((h) => h.key).sort());
    expect(measured.map((m) => m.key)).toEqual(expect.arrayContaining(['weatherStation', 'clock', 'keyBoard', 'toolBoard', 'calendar', 'jobsBoard', 'recordsBoard', 'photoBoard', 'classifieds', 'roadSheet']));
    for (const { key, reach: r } of measured) {
      expect(r.hi - r.lo, `${key} along the wall`).toBeGreaterThan(0.2);
      expect(r.high - r.low, `${key} up the wall`).toBeGreaterThan(0.1);
    }
  });

  it('is clear of every column by 0.3 m either side', () => {
    expect(columns.length).toBe(13);
    expect(tooClose(measured, columns, COLUMN_GAP, 'column')).toEqual([]);
  });

  it('is clear of every window\'s frame by 0.15 m', () => {
    expect(windows.length).toBe(4);
    expect(tooClose(measured, windows, WINDOW_GAP, 'window')).toEqual([]);
  });

  it('is clear of everything else on its wall', () => {
    const met = measured.flatMap((a, i) => measured.slice(i + 1).filter((b) => b.wall === a.wall && gapOf(a.reach, b.reach) <= 0).map((b) => `${a.key} runs into ${b.key}`));
    expect(met).toEqual([]);
  });

  it('is still where it is used: the weather by the doors, the clock and the tools over the bench, the rosettes under the calendar', () => {
    const at = Object.fromEntries(measured.map((m) => [m.key, m.reach]));
    expect(Math.min(Math.abs(at.weatherStation.lo - shape.door.minZ), Math.abs(at.weatherStation.hi - shape.door.minZ))).toBeLessThan(2); // two steps from the doorway
    const { bench } = flat;
    for (const key of ['clock', 'toolBoard']) {
      expect(at[key].lo, key).toBeGreaterThan(bench.x - bench.length / 2);
      expect(at[key].hi, key).toBeLessThan(bench.x + bench.length / 2);
    }
    expect(Math.abs((at.trophyShelf.lo + at.trophyShelf.hi) - (at.calendar.lo + at.calendar.hi)) / 2).toBeLessThan(0.05);
    expect(at.trophyShelf.high).toBeLessThan(at.calendar.low);
  });
});
