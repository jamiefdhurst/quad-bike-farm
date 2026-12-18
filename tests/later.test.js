import { describe, it, expect } from 'vitest';
import { Later } from '../src/core/later.ts';
import { readSource } from '../tools/sourceFiles.mjs';

describe('Later (#256)', () => {
  it('runs a job once its seconds of play have passed, and only once', () => {
    const l = new Later();
    let n = 0;
    l.add(2, () => n++);
    l.update(1.5);
    expect(n).toBe(0);
    l.update(0.6);
    expect(n).toBe(1);
    l.update(5);
    expect(n).toBe(1);
    expect(l.pending).toBe(0);
  });

  it("doesn't count paused time: nothing moves it on but update", () => {
    const l = new Later();
    let n = 0;
    l.add(1, () => n++);
    l.update(0.5); // then the pause card: the game stops calling update, however long the wall clock runs
    expect(n).toBe(0);
    l.update(0.4);
    expect(n).toBe(0);
    l.update(0.2);
    expect(n).toBe(1);
  });

  it('drops everything at clear (the end of the day)', () => {
    const l = new Later();
    let n = 0;
    l.add(1, () => n++);
    l.add(3, () => n++);
    l.clear();
    l.update(10);
    expect(n).toBe(0);
    expect(l.pending).toBe(0);
  });

  it('runs what is due in order, and a job added as one runs waits for its own time', () => {
    const l = new Later();
    const seen = [];
    l.add(2, () => seen.push('b'));
    l.add(1, () => {
      seen.push('a');
      l.add(1, () => seen.push('again'));
    });
    l.update(2.5);
    expect(seen).toEqual(['a', 'b']); // 'again' was added at 2.5, so is due at 3.5
    l.update(0.9);
    expect(seen).toEqual(['a', 'b']);
    l.update(0.2);
    expect(seen).toEqual(['a', 'b', 'again']);
  });

  it('one job throwing still runs the rest, then throws for the guard to count', () => {
    const l = new Later();
    let ran = false;
    l.add(1, () => {
      throw new Error('boom');
    });
    l.add(1, () => (ran = true));
    expect(() => l.update(1)).toThrow('boom');
    expect(ran).toBe(true);
    expect(l.pending).toBe(0);
  });
});

describe('game.ts waits on the game clock, not the browser timer', () => {
  it('has no setTimeout but the load-time ones', () => {
    // Waiting a frame while loading, and dressing the barn finds behind the start card, are load work, not something that happens a
    // moment later in play: anything else goes through this.later.add, so it waits through a pause and is dropped at the day's end.
    const loadTime = [/new Promise\(\((r|ok)\) => setTimeout\(\1, \d+\)\)/, /setTimeout\(\(\) => this\.dressFinds\(\), \d+\)/];
    const src = readSource('src/game.ts');
    const lines = src.split('\n').filter((l) => /\bsetTimeout\(/.test(l) && !loadTime.some((re) => re.test(l)));
    expect(lines.map((l) => l.trim()), 'use this.later.add(seconds, fn) (core/later.ts)').toEqual([]);
  });
});
