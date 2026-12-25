import { describe, it, expect, vi } from 'vitest';
import { createRandom } from '../src/core/random.ts';
import { dangerSignTexture, layLettering, DANGER_SIGN_KINDS, TRIANGLE_PANEL } from '../src/world/kits/safetySigns.ts';

// The safety signs kit (#1489): lettering that stays inside its board, as the slurry store's old one didn't.

/** Each line's box from its middle, at `wide` of its size a letter. */
const boxOf = (r, wide) => ({ x0: r.x - (r.text.length * r.size * wide) / 2, x1: r.x + (r.text.length * r.size * wide) / 2, y0: r.y - r.size / 2, y1: r.y + r.size / 2 });
const inside = (b, p) => b.x0 >= p.x && b.x1 <= p.x + p.w && b.y0 >= p.y && b.y1 <= p.y + p.h;

describe('a danger sign\'s lettering', () => {
  const rows = [{ text: 'DANGER: SLURRY', size: 66 }, { text: 'Risk of drowning', size: 50 }, { text: 'and toxic gas', size: 50 }, { text: 'KEEP OUT', size: 62 }];

  it('is made smaller until every line is inside the panel, none over another, however wide the letters', () => {
    for (const wide of [0.4, 0.6, 0.75, 1.2]) for (const panel of [TRIANGLE_PANEL, { x: 0, y: 10, w: 200, h: 60 }]) {
      const laid = layLettering(rows, panel, (text, size) => text.length * size * wide);
      laid.forEach((r, i) => {
        expect(inside(boxOf(r, wide), panel), `${r.text} at ${wide}`).toBe(true);
        if (i) expect(boxOf(r, wide).y0).toBeGreaterThan(boxOf(laid[i - 1], wide).y1);
      });
    }
  });

  it('is drawn inside the triangle sign\'s yellow panel', () => {
    const drawn = [];
    const ctx = new Proxy({}, {
      get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s) => ({ width: s.length * parseFloat(/(\d+(\.\d+)?)px/.exec(t.font)[1]) * 0.6 })
        : (...a) => { if (k === 'fillText') drawn.push({ text: a[0], x: a[1], y: a[2], size: parseFloat(/(\d+(\.\d+)?)px/.exec(t.font)[1]) }); return { addColorStop() {} }; }),
      set: (t, k, v) => { t[k] = v; return true; },
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    dangerSignTexture(createRandom(1), 'triangle', 'DANGER: SLURRY', ['Risk of drowning', 'and toxic gas', 'KEEP OUT']);
    vi.unstubAllGlobals();
    expect(drawn.map((d) => d.text)).toEqual(['DANGER: SLURRY', 'Risk of drowning', 'and toxic gas', 'KEEP OUT']);
    for (const d of drawn) expect(inside(boxOf(d, 0.6), TRIANGLE_PANEL), d.text).toBe(true);
  });

  it('comes in the kinds it names, and refuses one it hasn\'t', () => {
    expect(DANGER_SIGN_KINDS).toEqual(['board', 'triangle']);
    expect(() => dangerSignTexture(() => 0.5, 'round', 'DANGER', [])).toThrow(/round/);
  });
});
