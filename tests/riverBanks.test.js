import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, heights } from './helpers/pitHillWood.js';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { BANK_LINE, RIVER_BANKS, drawnShore, riverBankRuns } from '../src/world/riverBanks.ts';
import { drawnGround, drawnEdge, steepBank, STEEP, waterSections } from '../src/world/riverWater.ts';
import { fenceStretches, riversidePlaces } from '../src/world/riverPlaces.ts';

// The river's steep cut banks (#563): the ground there is 1 m triangles, which met the water in a saw's edge and stood over it as a folded sheet.

const brook = heights.brook;
const river = brook.river;
const surface = drawnGround((x, z) => heights.heightAt(x, z));
const levelAt = (x) => heights.heightAt(x, brook.zAt(x)) + brook.waterDepthAt(x);
const runs = riverBankRuns(brook, surface, levelAt);
const whole = (section) => section[0][3] > 0.99; // (its ends turn in with a landing's shore and go down into the ground)
const sideOf = (section) => Math.sign(section[BANK_LINE][2] - brook.zAt(section[BANK_LINE][0]));
const outAt = (section) => Math.abs(section[BANK_LINE][2] - brook.zAt(section[BANK_LINE][0]));
const shoreAt = (x, side) => drawnShore(brook, surface, x, side, levelAt(x));
const onBar = (x, side, much = 0.4) => brook.barAt(x, brook.zAt(x) + side * shoreAt(x, side)) > much;
/** How far a line of shores, one every half metre, bends out of straight at its worst: its teeth. */
const teeth = (line) => Math.max(...line.slice(1, -1).map((r, i) => Math.abs(line[i] + line[i + 2] - 2 * r)));

/** m the strips stand over the drawn ground at (x, z), or 0 where there is none. */
function over(x, z) {
  let top = 0;
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const [a, b] = [run[i - 1], run[i]];
    if (x < a[0][0] || x > b[0][0]) continue;
    const t = (x - a[0][0]) / (b[0][0] - a[0][0]);
    const s = a.map((p, k) => p.map((v, n) => v + (b[k][n] - v) * t));
    for (let k = BANK_LINE + 1; k < s.length; k++) {
      const u = (z - s[k - 1][2]) / (s[k][2] - s[k - 1][2]);
      if (u >= 0 && u <= 1) top = Math.max(top, s[k - 1][1] + (s[k][1] - s[k - 1][1]) * u - surface(x, z));
    }
  }
  return top;
}

describe('the river\'s steep banks (#563)', () => {
  it('meet the water along one smooth line, with no tooth of the drawn ground in front of it', () => {
    let worst = 0;
    for (const run of runs) {
      const side = sideOf(run[0]);
      const bare = run.filter((s) => !onBar(s[0][0], side)).map((s) => shoreAt(s[0][0], side));
      worst = Math.max(worst, teeth(bare));
      const middle = run.slice(run.findIndex(whole), run.length - [...run].reverse().findIndex(whole));
      expect(teeth(middle.map(outAt)), `a tooth from x ${run[0][0][0]} to ${run.at(-1)[0][0]}`).toBeLessThan(0.35);
      for (const section of run.filter(whole)) {
        const [x, y] = section[BANK_LINE];
        expect(Math.abs(y - levelAt(x)), 'the line at the water').toBeLessThan(0.02);
        expect(section[BANK_LINE - 1][1]).toBeLessThan(levelAt(x) - 0.1);
        for (const [, up] of section.slice(BANK_LINE + 1)) expect(up).toBeGreaterThan(levelAt(x) + 0.02);
      }
      for (let i = 1; i + 1 < run.length; i++) for (const dx of [-0.25, 0, 0.25]) {
        if (![run[i - 1], run[i], run[i + 1]].every(whole)) continue;
        const x = run[i][0][0] + dx;
        const line = dx ? (outAt(run[i]) + outAt(run[i + Math.sign(dx)])) / 2 : outAt(run[i]);
        if (!onBar(x, side)) expect(line, `a tooth in front at ${x}`).toBeLessThan(shoreAt(x, side) + 0.06); // (a gravel bar's own shore lies in front of the bank behind it)
      }
    }
    expect(worst, 'the teeth it covers').toBeGreaterThan(0.9);
  });

  it('let none of the ground through between their points', () => {
    for (const run of runs) for (let i = 1; i < run.length; i++) for (let k = BANK_LINE + 1; k < run[i].length; k++) {
      if (!whole(run[i - 1]) || !whole(run[i])) continue;
      const [a, b, c, d] = [run[i - 1][k - 1], run[i - 1][k], run[i][k - 1], run[i][k]];
      for (const [p, q, r] of [[a, b, c], [d, c, b]]) for (const [u, v] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2], [0.45, 0.1]]) {
        const [x, y, z] = [0, 1, 2].map((n) => p[n] * (1 - u - v) + q[n] * u + r[n] * v);
        if (y <= surface(x, z) && !onBar(x, sideOf(run[i]))) expect(y, `ground through it at ${x}, ${z}`).toBeGreaterThan(surface(x, z));
      }
    }
  });

  it('are on every steep bank between the farm bridge and the river\'s end, and never on the crossing, a landing or a gravel bar', () => {
    const on = (x, side) => runs.some((run) => sideOf(run[0]) === side && x >= run[0][0][0] && x <= run.at(-1)[0][0]);
    for (const side of [-1, 1]) for (let x = river.fromX + RIVER_BANKS.bridge + 2; x < river.toX - 2; x += 0.5) {
      const steep = [-1, -0.5, 0, 0.5, 1].map((dx) => steepBank(surface(x + dx, brook.zAt(x + dx) + side * (drawnShore(brook, surface, x + dx, side, levelAt(x + dx)) + STEEP.rise)) - levelAt(x + dx)));
      if (Math.min(...steep) > 0.9) expect(on(x, side), `bare at ${x}`).toBe(true);
    }
    for (const side of [-1, 1]) for (let x = river.crossing.x - 3; x <= river.crossing.x + 3; x += 0.5) expect(on(x, side), `over the landing at ${x}`).toBe(false);
    for (const run of runs) for (const section of run.filter(whole)) {
      const [x, side] = [section[0][0], sideOf(section)];
      if (onBar(x, side, 0.9)) expect(outAt(section), `out over the bar at ${x}`).toBeGreaterThan(shoreAt(x, side) - 0.45);
    }
  });

  it('go down into the bed close by their line, with no foot to show through the shallows', () => {
    for (const run of runs) for (const section of run) for (const [x, , z] of section.slice(0, BANK_LINE)) expect(Math.abs(z - section[BANK_LINE][2]), `a foot at ${x}`).toBeLessThan(0.25);
  });

  it('have the water whole up to them, and leave the brook past the river\'s end its own thin shore, as it has no strip there', () => {
    const plain = waterSections(Object.create(brook, { river: { value: { ...river, toX: river.toX - 100, rampOut: river.rampOut + 100 } } }), heights.heightAt).flat();
    const now = waterSections(brook, heights.heightAt).flat();
    const shore = (list, a, b) => list.filter((c) => c.x > a && c.x < b).map((c) => [c.x, c.n, c.s]);
    expect(shore(now, river.toX, Infinity)).toEqual(shore(plain, river.toX, Infinity));
    expect(shore(now, river.toX - 90, river.toX)).not.toEqual(shore(plain, river.toX - 90, river.toX));
  });

  it('bury no post of the crossing, hardly any of the stock fence, and few plants by more than their foot', () => {
    const places = riversidePlaces(LAYOUT, brook, { roads: roadNetwork(LAYOUT) });
    for (const p of places.stones) expect(over(p.x, p.z)).toBe(0);
    for (const [[ax, az], [bx, bz]] of fenceStretches(places.fence)) for (let i = 0; i <= 40; i++) expect(over(ax + ((bx - ax) * i) / 40, az + ((bz - az) * i) / 40)).toBeLessThan(0.3);
    const deep = [...places.rushes, ...places.sedge, ...places.brookReeds].map((p) => over(p.x, p.z));
    expect(deep.filter((d) => d > 0.35).length).toBeLessThan(deep.length * 0.03);
  });
});

describe('the river\'s steep banks as they are built', () => {
  let banks;
  let hill;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    hill = buildOne('buildHill').scene;
    banks = hill.getObjectByName('riverBanks');
  });

  it('are solid, in a few tiles the draw distance leaves out, facing up', () => {
    expect(banks.children.length).toBeGreaterThan(3);
    expect(banks.children.length).toBeLessThan(9);
    let triangles = 0;
    for (const mesh of banks.children) {
      expect(mesh.material.transparent).toBe(false); // nothing for the water to change places with
      const { tile } = mesh.userData;
      expect(tile.maxX - tile.minX).toBeLessThan(RIVER_BANKS.tile + 1);
      triangles += mesh.geometry.index.count / 3;
      const normal = mesh.geometry.getAttribute('normal');
      let up = 0;
      for (let i = 0; i < normal.count; i++) if (normal.getY(i) > 0) up++;
      expect(up / normal.count).toBeGreaterThan(0.97);
    }
    expect(triangles).toBeLessThan(12000);
  });

  it('stand in water that is whole right up to them, and inside its edge', () => {
    const sections = waterSections(brook, heights.heightAt);
    const edge = drawnEdge(sections);
    for (const run of runs) for (const section of run.slice(4, -4)) expect(outAt(section), `dry at ${section[0][0]}`).toBeLessThan(edge(section[0][0], sideOf(section)) + 0.01);
  });
});
