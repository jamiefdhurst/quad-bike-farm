import { describe, expect, it } from 'vitest';
import { BUDGET_FARM, MEASURE_ARGS, SPOTS, VIEW_SPOTS } from '../tools/frameBudget.mjs';
import { REPORT_TITLE, browserName, parseReport, reportArgs, reportAsked, reportSearch, reportText, viewCount } from '../src/debug/frameReport.ts';
import { fromReport, pastedReport } from '../tools/perfReport.mjs';
import { openFarm } from '../src/farm/farmSave.ts';

const machine = {
  graphics: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  cores: 8,
  screen: { width: 1920, height: 1080, ratio: 1.25 },
  drawn: { width: 2400, height: 1350 },
  browser: 'Chrome 143',
  readyS: 21.43,
};
const spots = Object.fromEntries(SPOTS.map((s, i) => [s, { ms: 20 + i, worstMs: 60 + i, p99Ms: 30 + i, longFrames: i, calls: 300 + i, triangles: 1.5e6 + i, causes: i ? [`${40 + i} ms, a shader was prepared (1 new)`] : [] }]));
const text = reportText({ version: 'v1.52.0', date: '2026-12-12', machine, spots });

describe('the frame report (#1780)', () => {
  it('stands at the frame budget\'s own spots, headings, far views and view distances, so a spot added there is in the report', () => {
    const a = reportArgs();
    expect(a.spots).toBe(MEASURE_ARGS.spots);
    expect(a.headings).toBe(MEASURE_ARGS.headings);
    expect(a.views).toBe(MEASURE_ARGS.views);
    expect(a.viewDistances).toBe(MEASURE_ARGS.viewDistances);
    expect(a.spots).toEqual(SPOTS);
    expect(Object.keys(a.views)).toEqual(Object.keys(VIEW_SPOTS));
    // About two seconds a view, everything moving as in play, and judged by the machine's own window.
    expect(a).toMatchObject({ dwell: 2, movers: false, viewHeight: 0 });
    expect(viewCount(a)).toBe(1 + 4 * (SPOTS.length - 1 - Object.keys(VIEW_SPOTS).length) + 2 * Object.keys(VIEW_SPOTS).length);
  });

  it('asks for the budget\'s farm, which is seeded and so never loads or writes the save', () => {
    expect(reportAsked('?report')).toBe(true);
    expect(reportAsked('?seed=3')).toBe(false);
    expect(reportSearch('?seed=3')).toBe(null);
    const s = reportSearch('?report');
    expect(s).toBe(`?report&${BUDGET_FARM}`);
    expect(openFarm({ search: s, storage: { getItem: () => { throw new Error('read the save'); } } })).toMatchObject({ seeded: true, save: null });
    // What the address already says is kept.
    expect(reportSearch('?report&weather=rain')).toBe('?report&weather=rain&seed=3&time=15.5');
    expect(reportSearch(`?report&${BUDGET_FARM}`)).toBe(null);
  });

  it('starts with a line no other paste does, with the version and the date', () => {
    expect(text.split('\n')[0]).toBe(`${REPORT_TITLE}, v1.52.0, 2026-12-12`);
    expect(parseReport('Hello, here are my numbers\nms a frame 20')).toBe(null);
  });

  it('has the machine\'s lines and every spot', () => {
    expect(text).toContain('Graphics: ANGLE (Intel, Intel(R) UHD Graphics 620');
    expect(text).toContain('Cores: 8');
    expect(text).toContain('Screen: 1920 by 1080 points, 1.25 pixels a point');
    expect(text).toContain('Drawn at: 2400 by 1350 pixels');
    expect(text).toContain('Browser: Chrome 143');
    expect(text).toContain('Ready: 21.4 s from opening the page');
    for (const s of SPOTS) expect(text).toMatch(new RegExp(`^${s} \\| `, 'm'));
  });

  it('says so when the browser gives no graphics card or cores', () => {
    const t = reportText({ version: 'v1', date: '2026-12-12', machine: { ...machine, graphics: '', cores: undefined }, spots });
    expect(t).toContain('Graphics: not given by the browser');
    expect(t).toContain('Cores: not given by the browser');
  });

  it('reads back as it was written, from a paste with lines round it and a paste\'s line endings', () => {
    const r = parseReport(`Here it is:\r\n\r\n${text.replace(/\n/g, '\r\n')}\r\n\r\nThanks`);
    expect(r.version).toBe('v1.52.0');
    expect(r.date).toBe('2026-12-12');
    expect(r.machine).toEqual({ ...machine, readyS: 21.4 });
    expect(Object.keys(r.spots)).toEqual(SPOTS);
    expect(r.spots.yard).toEqual({ ms: 21, worstMs: 61, p99Ms: 31, longFrames: 1, calls: 301, triangles: 1500001, causes: ['41 ms, a shader was prepared (1 new)'] });
    expect(r.spots.spawn).toEqual({ ms: 20, worstMs: 60, p99Ms: 30, longFrames: 0, calls: 300, triangles: 1500000, causes: [] }); // a row ending in a bare bar
  });

  it('reads a report from a version with fewer columns, by its header', () => {
    const old = `${text.split('\n').slice(0, 9).join('\n')}\n\nspot | ms a frame | slowest frame ms | frames over 33 ms | draw calls | triangles | what made the long frames long\nspawn | 8.0 | 10.9 | 0 | 305 | 1575094 | `;
    expect(parseReport(old).spots).toEqual({ spawn: { ms: 8, worstMs: 10.9, longFrames: 0, calls: 305, triangles: 1575094, causes: [] } });
  });

  it('says which game it was measured on, and reads it back (#1893)', () => {
    const game = "day's seed 3, farm's seed 3, day 1";
    const t = reportText({ version: 'v1', date: '2026-12-12', game, machine, spots });
    expect(t).toContain(`\nGame: ${game}\n`);
    expect(parseReport(t).game).toBe(game);
    expect(parseReport(text)).not.toHaveProperty('game');
  });

  it('keeps a cause with a bar in it from breaking its row', () => {
    const t = reportText({ version: 'v1', date: '2026-12-12', machine, spots: { spawn: { ms: 9, worstMs: 40, longFrames: 1, calls: 1, triangles: 1, causes: ['40 ms, a | b'] } } });
    expect(parseReport(t).spots.spawn.causes).toEqual(['40 ms, a / b']);
  });

  it('names the browser', () => {
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36')).toBe('Chrome 143');
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0')).toBe('Edge 143');
    expect(browserName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15')).toBe('Safari 18.2');
    expect(browserName('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Firefox 133');
  });

  it('prints as tools/perf.mjs\'s table, held to the laptop\'s frame', () => {
    const out = pastedReport(`Some chat\n${text}`);
    expect(out).toContain('Frame report from ANGLE (Intel, Intel(R) UHD Graphics 620');
    expect(out).toContain('| Spot | Draw calls | Triangles | ms a frame | Worst frame ms | 1% low ms | Frames over 33 ms |');
    for (const s of SPOTS) expect(out).toContain(`| ${s} | `);
    expect(out).not.toContain('NaN');
    expect(out).toContain('Ready in 21.4 s');
    expect(out).toContain('Over budget: ');
    expect(out).toContain(`${SPOTS[14]}: 34.0 ms a frame on the laptop > 33`); // and not 33.0, at the line
    expect(out).not.toContain('worst frame on the laptop'); // the worst here is 74 ms, under the laptop's 100
    expect(out).not.toContain('to Ready >');
    expect(fromReport(parseReport(text))).toMatchObject({ laptop: true, screen: { width: 1920, height: 1080, deviceScaleFactor: 1.25 } });
    expect(pastedReport('not a report')).toBe(null);
  });
});
