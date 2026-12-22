import { describe, it, expect } from 'vitest';
import { recordRowYs, jobRowYs } from '../src/world/jobBoard.ts';
import { tagText, tagLayout, BAYS } from '../src/workshop/tyreRackModel.ts';
import { HEADING as ADS_HEADING, slipRect } from '../src/visitors/classifiedsView.ts';
import { HEADING as PHOTOS_HEADING } from '../src/photos/photoBoard.ts';
import { PhotoWall } from '../src/photos/photos.ts';

// The barn's boards (#811): the records as a table with no lines overlapping, the tyre rack's tags with no number, a heading on each cork board and
// a slip's shadow where the slip is.
describe('the records table', () => {
  it('keeps every line at least a line of chalk apart, however many there are', () => {
    for (let n = 2; n <= 11; n++) {
      const ys = recordRowYs(n);
      for (let i = 1; i < n; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(28);
    }
  });

  it('stays on the board and leaves the heading clear', () => {
    const ys = recordRowYs(8);
    expect(ys[0]).toBeGreaterThan(100);
    expect(ys[ys.length - 1]).toBeLessThan(444 - 12);
  });
});

describe('today\'s jobs (#1346)', () => {
  it('keep the old spacing while they fit, and keep a wrapped second row on the board with five', () => {
    expect(jobRowYs(3)).toEqual([130, 220, 310]);
    for (let n = 1; n <= 6; n++) {
      const ys = jobRowYs(n);
      expect(ys[n - 1] + 34, `${n} jobs`).toBeLessThan(444 - 12); // the second row of a wrapped last job
      for (let i = 1; i < n; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThan(34); // a wrapped job's second row clears the next one
    }
  });
});

describe('the tyre rack tags', () => {
  it('say the size and nothing else: no number, and no NONE on an empty bay', () => {
    expect(tagText('QUAD')).toEqual({ label: 'QUAD' });
    for (const b of BAYS) expect(Object.values(tagText(b.label)).join(' '), b.label).not.toMatch(/\d|NONE/);
  });
});

describe('the cork boards', () => {
  it('each have a heading', () => {
    expect(ADS_HEADING).toBe('SMALL ADS');
    expect(PHOTOS_HEADING).toBe('PHOTOS');
  });

  it('pin slips below the heading, one under another, without touching', () => {
    for (let i = 0; i < 3; i++) {
      const r = slipRect(i);
      expect(r.y).toBeGreaterThan(62);
      if (i) expect(r.y).toBeGreaterThan(slipRect(i - 1).y + slipRect(i - 1).h);
    }
    expect(slipRect(2).y + slipRect(2).h).toBeLessThan(460);
  });

  it('deal photos below the heading', () => {
    const wall = new PhotoWall();
    let seed = 7;
    const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 40; i++) expect(wall.deal(random).y * 800 - 88 - 0.14 * 110).toBeGreaterThan(70);
  });
});

describe('the tyre rack tags (#939)', () => {
  // A deliberately wide stand-in for bold sans capitals (0.75 em a letter; Arial bold capitals average about 0.7), so the check holds on a wider font.
  const measure = (t, px) => t.length * px * 0.75;
  it('centres every label inside the card\'s margins, the longest shrunk to fit', () => {
    for (const b of BAYS) {
      const l = tagLayout(measure, b.label);
      expect(l.labelX, b.label).toBe(128); // the middle of the 256 px card
      expect(l.left, b.label).toBeGreaterThanOrEqual(14);
      expect(l.labelPx, b.label).toBeGreaterThanOrEqual(14);
    }
    expect(tagLayout(measure, 'CAR').labelPx).toBe(26);
  });
});
