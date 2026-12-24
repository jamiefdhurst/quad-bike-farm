import { describe, it, expect } from 'vitest';
import { JOBS } from '../src/workshop/benchJobs.ts';
import { settingJob } from '../src/workshop/tuneSteps.ts';
import { QUAD_SPECS, EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { DRAWINGS, MANUAL_KINDS, ManualBook, SPECS_KIND, VEHICLE_BOOKS, bookChapters, factsOf, hasPage, manualPage, readGuide, whoTurnsTo, writeGuide } from '../src/workshop/manual.ts';
import { stream } from '../src/core/random.ts';

// The workshop manual (#221): a chapter per vehicle, a page per bench job with its tools, its steps in order and its figures.
const SPECS = [...QUAD_SPECS, ...EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC];
const chapters = bookChapters(SPECS, { ...QUAD_SPECS[0], id: 'rusty', name: 'Rusty quad' }); // with a rusty quad, whose chapter alone has the engine coming out
const of = (id) => chapters.find((c) => c.id === id);
const kinds = (id) => of(id).pages.map((p) => p.kind);

describe('the workshop manual', () => {
  it('has a book for every vehicle, and every vehicle has one', () => {
    expect(SPECS.map((s) => s.id).sort()).toEqual(Object.keys(VEHICLE_BOOKS).sort());
  });

  it('has a page for every bench job, in some vehicle\'s chapter', () => {
    // One page for each setting's job: its other way in ("Wind the idle down") is the same job and turns to it (#2186).
    expect(MANUAL_KINDS.sort()).toEqual(Object.keys(JOBS).filter((k) => settingJob(k) === k).sort());
    const paged = new Set(chapters.flatMap((c) => c.pages.map((p) => p.kind)));
    for (const kind of Object.keys(JOBS)) expect(paged.has(settingJob(kind)), kind).toBe(true);
  });

  it('gives every page its tools, the steps in the bench\'s own order, and its figures', () => {
    for (const c of chapters) {
      for (const p of c.pages.filter((q) => q.kind !== SPECS_KIND)) { // every job's page: the specifications page has no job (#2123, tested below)
        const where = `${c.id} ${p.kind}`;
        expect(p.tools.length, where).toBeGreaterThan(0);
        expect(p.steps, where).toEqual(JOBS[p.kind].steps.map((s) => s.text));
        expect(p.figures.length, where).toBeGreaterThan(0);
        for (const [what, value] of p.figures) expect(what && value, where).toBeTruthy();
        expect(DRAWINGS, where).toContain(p.drawing);
      }
    }
  });

  it('gives a torque for every step done up "snug, not tight", and a clearance for every gap that is set', () => {
    for (const c of chapters) {
      for (const p of c.pages) {
        const where = `${c.id} ${p.kind}`;
        if (p.steps.some((s) => /snug, not tight/.test(s))) expect(p.figures.some(([, v]) => / N m$/.test(v)), where).toBe(true);
        if (p.steps.some((s) => /feeler gauge|gap/.test(s))) expect(p.figures.some(([, v]) => / mm/.test(v)), where).toBe(true);
      }
    }
  });

  it('names the tools a step names: the plug spanner for the plug, the feeler gauge for the valves', () => {
    expect(manualPage('plug', factsOf(QUAD_SPECS[0])).tools).toEqual(['plug spanner']);
    expect(manualPage('valves', factsOf(QUAD_SPECS[0])).tools).toContain('feeler gauge');
    expect(manualPage('oil', factsOf(QUAD_SPECS[0])).tools).toEqual(['your hands']);
  });

  it('says the pressures page is the foot pump\'s, from the tool board, with the compressor the quick way (#2121)', () => {
    expect(manualPage('tyresUp', factsOf(QUAD_SPECS[0])).tools).toEqual(['the foot pump, from the tool board', 'or the compressor, about four times quicker']);
    expect(manualPage('tyresDown', factsOf(QUAD_SPECS[0])).tools).toEqual(['your thumb on the valve', 'or the compressor']);
  });

  it('says on the idle and mixture pages that they are set with the engine warm and running (#2122)', () => {
    for (const kind of ['idleUp', 'idleDown', 'leaner', 'richer']) expect(manualPage(kind, factsOf(QUAD_SPECS[0])).figures[0], kind).toEqual(['Engine', 'warm and running']);
    expect(manualPage('plug', factsOf(QUAD_SPECS[0])).figures.some(([what]) => what === 'Engine')).toBe(false);
  });

  it('says first on the puncture plug\'s page where the foot pump lives (#1862)', () => {
    expect(manualPage('plugTyre', factsOf(QUAD_SPECS[0])).tools[0]).toBe('the foot pump, from the tool board: it is not in the toolbox');
  });

  it("has only the jobs a vehicle has: a two-stroke's oil, a four-stroke's valves, no plug on a diesel", () => {
    expect(kinds('farm300')).toEqual(expect.arrayContaining(['plug', 'valves', 'sump', 'carb', 'clutch']));
    expect(kinds('farm300')).not.toContain('oil');
    expect(kinds('hornet')).toEqual(expect.arrayContaining(['oil', 'packing', 'chain', 'topEnd']));
    expect(kinds('hornet')).not.toContain('valves');
    expect(kinds('hartley')).not.toContain('plug');
    expect(kinds('hartley')).not.toContain('carb');
    expect(kinds('rb300')).toContain('snowBlade');
    expect(kinds('plover')).toEqual(expect.arrayContaining(['points', 'kick', 'tarp']));
    expect(hasPage('points', factsOf(QUAD_SPECS[0]))).toBe(false);
  });

  it("gives each vehicle's own figures: a two-stroke's plug gap, a car's wheel nuts", () => {
    const fig = (id, kind, what) => of(id).pages.find((p) => p.kind === kind).figures.find(([w]) => w === what)[1];
    expect(fig('hornet', 'plug', 'Plug gap')).toBe('0.6 mm');
    expect(fig('farm300', 'plug', 'Plug gap')).toBe('0.8 mm');
    expect(fig('griffin', 'tyre', 'Wheel nuts')).toBe('110 N m');
    expect(fig('farm300', 'tyre', 'Wheel nuts')).toBe('45 N m');
  });

  it('is an old copy for a vehicle built before 1990, stained and torn, and a clean one after', () => {
    expect(of('plover').older).toBe(true);
    expect(of('tor').older).toBe(true);
    expect(of('ursa').older).toBe(false);
    expect(of('crag').older).toBe(false);
  });
});

// The specifications page (#2123): first in every chapter, a row for each setting the vehicle has, each figure read from its spec.
describe('the specifications page', () => {
  const sheet = (id) => of(id).pages[0];
  const row = (id, key) => sheet(id).specs.find((r) => r.key === key);
  const keys = (id) => sheet(id).specs.map((r) => r.key);

  it('is the first page of the chapter for every vehicle with a book, first on its contents', () => {
    for (const id of Object.keys(VEHICLE_BOOKS)) {
      expect(sheet(id).kind, id).toBe(SPECS_KIND);
      expect(sheet(id).title, id).toBe('Specifications');
      expect(sheet(id).figures, id).toEqual(sheet(id).specs.map((r) => [r.what, r.factory, r.tolerance]));
      expect(kinds(id).filter((k) => k === SPECS_KIND), id).toHaveLength(1);
    }
    const b = new ManualBook(chapters);
    b.openAt('farm300', SPECS_KIND);
    expect(b.isAt('farm300', SPECS_KIND)).toBe(true);
  });

  it("gives the Farm 300's tickover as its spec's range, the factory figure its middle", () => {
    const spec = QUAD_SPECS.find((s) => s.id === 'farm300');
    expect(row('farm300', 'idle')).toMatchObject({ what: 'Tickover, warm', factory: '1,100 rpm', tolerance: '1,050 to 1,150 rpm', band: [...spec.idleRange], unit: 'rpm' });
    expect(row('farm300', 'revs')).toMatchObject({ factory: '6,200 rpm', tolerance: '5,950 to 6,450 rpm', band: [...spec.topRpmRange] });
    expect(row('farm300', 'tyres')).toMatchObject({ factory: '4 psi (0.28 bar)', tolerance: '3.5 to 4.5 psi' });
    expect(keys('farm300')).toEqual(['idle', 'mixture', 'limiter', 'revs', 'tyres', 'fuel']);
    expect(row('farm300', 'fuel')).toMatchObject({ factory: 'unleaded petrol', tolerance: 'no two-stroke oil' });
  });

  it("has the clutch's bite only where the clutch bites by itself: the automatics, not a gearbox's pedal", () => {
    for (const id of ['bruin', 'adder', 'asp', 'tz65', 'ursa', 'clipper', 'yak']) expect(keys(id), id).toContain('clutch');
    for (const id of ['farm300', 'hornet', 'rb300', 't185', 'shepherd', 'plover', 'hartley', 'tor', 'crag', 'finch', 'griffin', 'vauclair']) expect(keys(id), id).not.toContain('clutch');
    // Above the Bruin's tickover (1,400 to 1,550) by the margin applyIdle keeps, or its own 1,900, whichever is higher.
    expect(row('bruin', 'clutch')).toMatchObject({ what: 'Clutch bites at', factory: '1,930 rpm', tolerance: '1,900 to 1,950 rpm', band: [1900, 1950] });
  });

  it("has no plug gap or mixture row on a diesel, nor a rev limiter", () => {
    for (const id of ['hartley', 'crag']) {
      expect(keys(id), id).not.toContain('mixture');
      expect(keys(id), id).not.toContain('revs');
      expect(sheet(id).specs.some((r) => /plug/i.test(r.what)), id).toBe(false);
      expect(row(id, 'fuel'), id).toMatchObject({ factory: 'red diesel', tolerance: 'no petrol in it' });
    }
  });

  it("has the main jet and the pre-mix on a two-stroke, and neither on a four-stroke", () => {
    expect(row('hornet', 'jet')).toMatchObject({ what: 'Main jet', factory: 'stock, right at 12 °C', tolerance: 'stock suits 8 to 16 °C' });
    expect(row('hornet', 'fuel')).toMatchObject({ factory: 'petrol, pre-mix 50:1', tolerance: '50:1 to 25:1' });
    expect(keys('farm300')).not.toContain('jet');
  });

  it('has no mixture screw on an injected engine, which the toolbox offers none on either', () => {
    for (const id of ['ursa', 'griffin']) {
      expect(SPECS.find((s) => s.id === id).engine.injected, id).toBe(true);
      expect(keys(id), id).not.toContain('mixture');
      expect(keys(id), id).toContain('idle');
    }
    expect(keys('bruin')).toContain('mixture'); // a carb
  });

  it('prints no figure the game has none for: no plug gap and no valve clearances, on any vehicle', () => {
    for (const c of chapters) expect(c.pages[0].specs.map((r) => r.what).join(' '), c.id).not.toMatch(/plug gap|clearance/i);
  });

  it("gives a job page's tickover and tyre pressure as the specifications page does, for every vehicle", () => {
    for (const c of chapters) {
      const spec = Object.fromEntries(c.pages[0].specs.map((r) => [r.key, r]));
      for (const p of c.pages.slice(1)) {
        for (const [what, value] of p.figures) {
          if (what === 'Tickover, warm') expect(value, `${c.id} ${p.kind}`).toBe(spec.idle.tolerance);
          if (what === 'Tyre pressure') expect(value, `${c.id} ${p.kind}`).toBe(spec.tyres.factory);
        }
      }
    }
    expect(of('farm300').pages.find((p) => p.kind === 'idleUp').figures).toContainEqual(['Tickover, warm', '1,050 to 1,150 rpm']);
  });
});

describe('the book open on the bench', () => {
  const book = () => new ManualBook(chapters.slice(0, 3));

  it('opens at the first contents, and E on a contents row turns to that job', () => {
    const b = book();
    expect(b.page).toBeNull();
    b.pickRow(2);
    expect(b.pressRow()).toBe(true);
    expect(b.page).toBe(b.chapter.pages[2]);
  });

  it('turns a page at a time through a chapter, and a whole chapter at a time from its contents', () => {
    const b = book();
    expect(b.turn(-1)).toBe(false); // at the front already
    b.turn(1);
    expect(b.chapter).toBe(chapters[1]);
    expect(b.page).toBeNull();
    b.openAt(chapters[1].id, chapters[1].pages[0].kind);
    b.turn(1);
    expect(b.page).toBe(chapters[1].pages[1]);
    b.turn(-1);
    b.turn(-1);
    expect(b.page).toBeNull(); // back to the contents
    b.openAt(chapters[1].id, chapters[1].pages.at(-1).kind);
    b.turn(1);
    expect(b.chapter).toBe(chapters[2]); // on past the last page into the next chapter
  });

  it('opens at a job by its vehicle, and says when it is there', () => {
    const b = book();
    expect(b.openAt('farm300', 'plug')).toBe(true);
    expect(b.isAt('farm300', 'plug')).toBe(true);
    expect(b.openAt('farm300', 'points')).toBe(false); // the Farm 300 has no points
    expect(b.isAt('farm300', 'plug')).toBe(true);
  });
});

describe('who has the page open for you', () => {
  const params = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...CHARACTERS.find((c) => c.id === id).params });
  const girl = (id, over = {}) => ({ id, readsManual: params(id).readsManual, distance: 2, canRemark: true, ...over });
  const luck = stream(1, 'test'); // a stream of the test's own, the same every run

  it('is Amy, by the bench and free to look up', () => {
    expect(whoTurnsTo([girl('jess'), girl('amy')], luck)).toBe('amy');
  });

  it('is never Jess, wherever she is', () => {
    for (let i = 0; i < 50; i++) expect(whoTurnsTo([girl('jess', { distance: 0.5 })], luck)).toBeNull();
  });

  it('is nobody when Amy is across the farm or busy', () => {
    expect(whoTurnsTo([girl('amy', { distance: 40 })], luck)).toBeNull();
    expect(whoTurnsTo([girl('amy', { canRemark: false })], luck)).toBeNull();
  });
});

describe('the steps on the card', () => {
  const store = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  };

  it('are on until you turn them off, and stay off', () => {
    const s = store();
    expect(readGuide(s)).toBe(true);
    writeGuide(s, false);
    expect(readGuide(s)).toBe(false);
    writeGuide(s, true);
    expect(readGuide(s)).toBe(true);
  });

  it('are on with no storage at all, or storage that throws', () => {
    expect(readGuide(null)).toBe(true);
    expect(readGuide({ getItem: () => { throw new Error('blocked'); } })).toBe(true);
    expect(() => writeGuide({ setItem: () => { throw new Error('blocked'); } }, false)).not.toThrow();
  });
});

// Each kind of vehicle runs its own pressures (#2183): a car's job pages print its 28 psi front and 30 rear, and no other figure.
describe('a car\'s tyre pressures in the book (#2183)', () => {
  it('prints 28 psi front and 30 rear with their bar on every job page with a tyre pressure, and no other figure', () => {
    for (const spec of [TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC]) {
      const chapter = bookChapters([spec])[0];
      const pages = chapter.pages.slice(1).filter((p) => p.figures.some(([what]) => what === 'Tyre pressure'));
      expect(pages.length, spec.id).toBeGreaterThan(5);
      for (const p of pages) {
        expect(p.figures.find(([what]) => what === 'Tyre pressure')?.[1], `${spec.id} ${p.kind}`).toBe('28 psi (1.93 bar) front, 30 psi (2.07 bar) rear');
        // Any other figure in psi is the bead's seating pressure, which is not a pressure to run at.
        for (const [what, value] of p.figures) if (/\bpsi\b/.test(String(value)) && what !== 'Tyre pressure') expect(what, `${spec.id} ${p.kind}`).toBe('To seat the bead, most');
      }
    }
  });
});
