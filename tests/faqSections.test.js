import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { FAQ_SECTIONS } from '../src/faq/faqContent.js';
import { readSource } from '../tools/sourceFiles.mjs';

// The FAQ's answers are in src/faq/sections/, a file for each section, and faqContent.js gathers them in the page's order (#1886).
const files = readdirSync('src/faq/sections').filter((f) => f.endsWith('.js'));
const gather = readSource('src/faq/faqContent.js');

describe('the FAQ, a file for each section', () => {
  it('gathers every section file once, and each file holds the section its name says', async () => {
    expect(FAQ_SECTIONS.length).toBe(files.length);
    for (const f of files) expect(gather.match(new RegExp(`from './sections/${f}'`, 'g')) ?? [], f).toHaveLength(1);
    for (const f of files) {
      const own = Object.values(await import(`../src/faq/sections/${f}`));
      expect(own, f).toHaveLength(1);
      expect(own[0].id, f).toBe(f.replace(/\.js$/, ''));
      expect(FAQ_SECTIONS, f).toContain(own[0]);
    }
  });

  it('keeps the page in the order it had when the answers were split out', () => {
    // A new section goes where it reads best; this holds the twelve that were there.
    const before = ['basics', 'starting', 'riding', 'fuel', 'mud', 'fixing', 'girls', 'farm', 'big', 'cars', 'secrets', 'tinkerers'];
    expect(FAQ_SECTIONS.map((s) => s.id).filter((id) => before.includes(id))).toEqual(before);
  });

  it('gives every section a title and its answers, and no id twice', () => {
    for (const s of FAQ_SECTIONS) {
      expect(s.title, s.id).toMatch(/\S/);
      expect(s.entries.length, s.id).toBeGreaterThan(0);
    }
    expect(new Set(FAQ_SECTIONS.map((s) => s.id)).size).toBe(FAQ_SECTIONS.length);
  });
});
