import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { A_ROAD_PLAN, LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { directionSignsOf } from '../src/world/aRoadFittings.ts';

// The A-road's number is `A_ROAD_PLAN.number` and the same wherever it is shown (#1532): the signs and the game's map take it from there, and what is written
// out (the docs, the plan's map, the FAQ) is held to it here by reading every file, not a list of them.

const root = new URL('..', import.meta.url);
const NUMBER = A_ROAD_PLAN.number;
const TEXT = /\.(ts|js|css|html|md|svg|json)$/;

/** Every text file under `dir`, from the repo's root. The decisions tell how things came to be, so another number may be named there. */
function files(dir) {
  return readdirSync(new URL(`${dir}/`, root), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && TEXT.test(e.name))
    .map((e) => `${e.parentPath ?? e.path}/${e.name}`.replace(root.pathname, ''))
    .filter((f) => !f.startsWith('docs/decisions/'));
}
const read = (f) => readFileSync(new URL(f, root), 'utf8');
// (`#a1234f` is a colour and `A1234B` some other code: a road's number stands on its own.)
const numbers = (text) => [...text.matchAll(/(?<![\w#-])A\d{3,4}(?![\w-])/g)].map((m) => m[0]);

describe("the A-road's number", () => {
  it('is four figures in the zone the Dales are in', () => {
    expect(NUMBER).toMatch(/^A6\d{3}$/);
  });

  it('is the only road number written anywhere in the game, its pages and its docs', () => {
    const wrong = [];
    let seen = 0;
    for (const f of [...files('src'), ...files('docs'), 'index.html', 'faq.html']) {
      for (const n of numbers(read(f))) {
        seen++;
        if (n !== NUMBER) wrong.push(`${f}: ${n}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(5);
  });

  it.each(['docs/glossary.md', 'docs/farm-plan.md', 'docs/farm-plan-map.html', 'docs/farm-plan.svg', 'docs/game.md', 'src/faq/sections/riding.ts'])('is in %s', (f) => {
    expect(numbers(read(f))).toContain(NUMBER);
  });

  it('is on every sign the road has for its towns, and is its name on the game\'s map', () => {
    const net = roadNetwork(LAYOUT);
    const signs = directionSignsOf(net, LAYOUT);
    expect(signs).toHaveLength(3);
    for (const face of signs.flatMap((s) => s.faces)) expect(face.texts.map((t) => t.text), face.id).toContain(NUMBER);
    expect(net.road('aRoad').name).toBe(`the ${NUMBER}`);
  });
});
