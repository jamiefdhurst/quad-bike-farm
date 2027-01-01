import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { measureSignBoard } from './helpers/signBoard.js';
import {
  WARNING_KINDS, warningSymbol, warningGround, warningPlate, SUMMIT_PLATE, CHEVRON_BOARD, chevronOutlines, SLOW_MARK,
} from '../src/world/warningFaces.ts';
import { wordsWide } from '../src/world/directionFaces.ts';

// The road signs as the Traffic Signs Regulations and General Directions 2016 have them (#1651): a warning is a red triangle on its own post with nothing
// behind it, a plate only where the regulations give it one, and the chevrons are white on black.

let signs;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  signs = await import('../src/world/roadSigns.ts');
});

const side = (a, b, [x, y]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
const meanX = (points) => points.reduce((t, [x]) => t + x, 0) / points.length;
const triangles = (o) => {
  let n = 0;
  o.traverse((m) => m.isMesh && (n += (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3));
  return n;
};

describe('what is on each warning triangle', () => {
  it.each(WARNING_KINDS)('%s keeps inside its white ground', (kind) => {
    const [a, b, top] = warningGround();
    const { outlines, words } = warningSymbol(kind);
    const boxes = words.flatMap((t) => {
      const wide = wordsWide(t.text) * t.sw;
      return [[t.x, t.y], [t.x + wide, t.y], [t.x, t.y + 4.6 * t.sw], [t.x + wide, t.y + 4.6 * t.sw]];
    });
    const points = [...outlines.flat(), ...boxes];
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) for (const [q, r] of [[a, b], [b, top], [top, a]]) expect(side(q, r, p), `${kind} ${p}`).toBeGreaterThan(0);
  });

  it('points a bend the way it turns, and a double bend\'s other way about is its mirror', () => {
    const top = (kind) => {
      const points = warningSymbol(kind).outlines[0];
      const high = Math.max(...points.map(([, y]) => y));
      return meanX(points.filter(([, y]) => y > high - 0.06));
    };
    const foot = (kind) => meanX(warningSymbol(kind).outlines[0].filter(([, y]) => y < 0.1));
    expect(top('bendLeft') - foot('bendLeft')).toBeLessThan(-0.05);
    expect(top('bendRight') - foot('bendRight')).toBeGreaterThan(0.05);
    expect(foot('doubleLeft')).toBeGreaterThan(0.05); // in from the right, across to the left
    expect(top('doubleLeft')).toBeLessThan(0);
    expect(foot('doubleRight')).toBeCloseTo(-foot('doubleLeft'), 6);
  });

  it('says "Ford" and "Cattle grid" in words, and only a blind summit has a plate', () => {
    expect(warningSymbol('ford').words.map((w) => w.text)).toEqual(['Ford']);
    expect(warningSymbol('cattleGrid').words.map((w) => w.text)).toEqual(['Cattle', 'grid']);
    expect(WARNING_KINDS.filter((k) => warningPlate(k))).toEqual(['summit']);
    expect(SUMMIT_PLATE.words).toBe('Blind summit');
  });
});

describe('each warning sign as it is built', () => {
  it.each(WARNING_KINDS)('%s is a triangle alone, point up, with no board or rim behind it', (kind) => {
    const sign = signs.buildWarningSign(kind);
    const plates = [];
    sign.traverse((o) => o.name === 'signPlate' && plates.push(o));
    expect(plates).toHaveLength(kind === 'summit' ? 1 : 0);
    for (const p of plates) {
      const box = new THREE.Box3().setFromObject(p); // its own plate, under the triangle and not behind it
      expect(box.max.y).toBeLessThan(1.4 + SUMMIT_PLATE.high + SUMMIT_PLATE.gap);
      p.removeFromParent();
    }
    const { board, outside, fill, below } = measureSignBoard(sign);
    expect(board).not.toBeNull();
    expect(outside).toBe(0);
    expect(fill).toBeGreaterThan(0.95);
    expect(below).toEqual(kind === 'summit' ? ['signChannel', 'signClip'] : []); // what holds its plate
  });

  it.each(WARNING_KINDS)('%s has no two faces in one plane, and is a light thing', (kind) => {
    const sign = signs.buildWarningSign(kind);
    const fights = coplanarOverlaps(sign, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
    expect(triangles(sign)).toBeLessThanOrEqual(400);
  });

  it('shares one printed face between every sign of a kind', () => {
    const face = (g) => {
      let found = null;
      g.traverse((o) => [o.material].flat().forEach((m) => m?.map && (found ??= m)));
      return found;
    };
    for (const kind of WARNING_KINDS) expect(face(signs.buildWarningSign(kind))).toBe(face(signs.buildWarningSign(kind)));
  });
});

describe('the chevron board', () => {
  it('is a row of white chevrons on black, each the same, pointing right, touching from edge to edge of the board', () => {
    const row = chevronOutlines();
    expect(row.length).toBeGreaterThanOrEqual(2); // the regulations' least
    for (const c of row) {
      const tip = Math.max(...c.map(([x]) => x));
      expect(c.filter(([x]) => x === tip).map(([, y]) => y)).toEqual([CHEVRON_BOARD.high / 2]); // one point, at its middle
      expect(Math.min(...c.map(([, y]) => y))).toBe(0);
      expect(Math.max(...c.map(([, y]) => y))).toBe(CHEVRON_BOARD.high);
    }
    expect(CHEVRON_BOARD.wide).toBeCloseTo(row.length * CHEVRON_BOARD.each, 9);
  });

  it('has a face each way, both pointing round the bend, 1 m up', async () => {
    const { paletteMaterial } = await import('../src/world/kits/palette.ts');
    for (const turn of [1, -1]) {
      const g = signs.buildChevronBoard(turn);
      g.updateMatrixWorld(true);
      const faces = [];
      g.traverse((o) => {
        const [map] = [o.material].flat().filter((m) => m?.map && m !== paletteMaterial('galvanised'));
        if (!o.isMesh || !map) return;
        const pos = o.geometry.getAttribute('position');
        const uv = o.geometry.getAttribute('uv');
        // Which way across the world the picture runs, and which way the face looks.
        let along = 0;
        const facing = o.geometry.getAttribute('normal');
        for (let i = 0; i < pos.count; i++) if (facing.getZ(i) > 0.5) along += pos.getX(i) * (uv.getX(i) - 0.5);
        const right = new THREE.Vector3(Math.sign(along), 0, 0).transformDirection(o.matrixWorld);
        faces.push({ points: Math.round(right.x), looks: Math.round(new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld).z) });
      });
      expect(faces.map((f) => f.looks).sort()).toEqual([-1, 1]);
      expect(faces.map((f) => f.points)).toEqual([turn, turn]);
      expect(triangles(g)).toBeLessThan(400);
      expect(coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true })).toEqual([]);
    }
  });
});

describe('the other faces', () => {
  it('have the passing place\'s plate white and square and the single track road\'s blue, in the words the regulations give, inside their edges', () => {
    const { PASSING_PLACE_FACE: pass, SINGLE_TRACK_FACE: single } = signs;
    expect(pass.w).toBe(pass.h);
    expect(pass.texts.map((t) => t.text)).toEqual(['PASSING', 'PLACE']);
    expect(single.texts.map((t) => t.text).join(' ')).toBe('Single track road with passing places');
    for (const f of [pass, single]) {
      for (const t of f.texts) {
        expect(t.x).toBeGreaterThan(f.line + 0.01);
        expect(t.x + wordsWide(t.text) * t.sw).toBeLessThan(f.w - f.line - 0.01);
      }
    }
  });

  it('has SLOW as long as the regulations give it where the limit is over 40 mph, and no wider than the lane', () => {
    expect(SLOW_MARK.long).toBe(2.8);
    expect(SLOW_MARK.wide).toBeLessThan(3.2);
  });
});

it.each(['buildPassingPlaceSign', 'buildSingleTrackSign', 'buildDepthGauge'])('%s has no two faces in one plane', (name) => {
  let n = 0;
  const g = signs[name](() => ((n = (n * 16807 + 11) % 2147483647), n / 2147483647));
  const fights = coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true });
  expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
});
