import { describe, it, expect } from 'vitest';
import { PlayMinute, PlayRecord, PLAY_LOG_KEY, causeKind, lineToNote, makeNote, noteLine, noteToLine, parseNotes, placeNameAt, summarise, summaryText } from '../src/core/playLog.ts';

const META = { at: '2026-12-12T20:31', version: 'v2.87.18', served: 'build' };

/** Feeds `minute` with frames every `step` s from `from` for `seconds`, each `msOf(i)` long. Returns the parts of a finished minute, if any. */
function play(minute, { from = 0, seconds = 60, step = 1 / 60, msOf = () => 8, causeOf = () => null, where = null } = {}) {
  let done = null;
  const n = Math.round(seconds / step);
  for (let i = 0; i < n; i++) {
    const at = from + i * step;
    done = minute.frame(at, msOf(i), causeOf(i)) ?? done;
    if (where && i % 60 === 0) minute.where(...where(i));
  }
  return done;
}

describe('a minute of frames to a note', () => {
  it('counts the frames, the median, the 1%, the long ones and the freezes, and names the commonest place, mount and causes', () => {
    const m = new PlayMinute();
    const msOf = (i) => (i === 100 ? 140 : i % 500 === 1 ? 40 : i % 2 ? 10 : 6);
    const causeOf = (i) => (i === 100 ? 'drawing (140 ms)' : i % 500 === 1 ? 'memory clean-up' : null);
    play(m, { msOf, causeOf, where: (i) => [i < 2400 ? 'Hollow Wood' : 'Barn', i < 600 ? 'on foot' : 'red'] });
    const done = m.frame(60.01, 8); // the first frame of the next minute hands the last one over
    expect(done.n).toBe(3600);
    const note = makeNote(done, META);
    expect(note).toMatchObject({ at: META.at, v: 'v2.87.18', s: 'build', place: 'Hollow Wood', on: 'red', n: 3600, med: 10, o33: 9, o100: 1 });
    expect(note.p99).toBe(10);
    expect(note.why).toEqual({ 'memory clean-up': 8 }); // the commonest cause alone
    expect(noteLine(note)).toBe('20:31 Hollow Wood, red: 3600 frames, median 10 ms, 1% 10 ms, 9 over 33 ms, 1 over 100 ms (memory clean-up x8)');
  });

  it('leaves out a minute that was paused, hidden or had a debug screen open, and one with a gap in its frames', () => {
    const m = new PlayMinute();
    play(m, { seconds: 30 });
    m.spoil(); // the pause card came up
    expect(play(m, { from: 30, seconds: 59 })).toBe(null); // 59 s since the spoil: not a whole minute
    const g = new PlayMinute();
    play(g, { seconds: 30 });
    expect(play(g, { from: 32, seconds: 60 })).toBe(null); // the tab was hidden for 2 s: the minute starts again at 32
    expect(g.frame(92, 8).n).toBe(3600); // ... and is whole a minute after
  });

  it('names a long frame\'s cause without its own numbers, so the same cause counts together', () => {
    expect(causeKind('drawing (41 ms)')).toBe('drawing');
    expect(causeKind('a shader was prepared (3 new)')).toBe('a shader was prepared');
    expect(causeKind('world, weather and effects: updateWeather (36 ms)')).toBe('updateWeather');
    expect(causeKind('spread across the frame, no one part')).toBe('spread across the frame, no one part');
  });

  it('names where you are as the map does: a place close by, else the field, else the nearest name', () => {
    const names = { places: [{ text: 'Barn', x: 0, z: 0 }, { text: 'Jump', x: 500, z: 0 }], fieldAt: (x) => (x > 100 && x < 300 ? 'Long Meadow' : null) };
    expect(placeNameAt(30, 20, names)).toBe('Barn');
    expect(placeNameAt(200, 0, names)).toBe('Long Meadow');
    expect(placeNameAt(-400, 0, names)).toBe('Barn');
    expect(placeNameAt(0, 0, { places: [] })).toBe('off the map');
  });
});

/** A store like the browser's, which can be told to refuse. */
function store({ full = false, refused = false } = {}) {
  const items = new Map();
  return {
    items,
    getItem: (k) => { if (refused) throw new Error('SecurityError'); return items.get(k) ?? null; },
    setItem: (k, v) => { if (refused || full) throw new Error('QuotaExceededError'); items.set(k, v); },
    removeItem: (k) => { if (refused) throw new Error('SecurityError'); items.delete(k); },
  };
}
const note = (over = {}) => ({ at: '2026-12-12T20:31', v: 'v1.0.0', s: 'build', place: 'Barn', on: 'on foot', n: 3600, med: 8, p99: 20, o33: 1, o100: 0, why: {}, ...over });

describe('the record kept in the browser', () => {
  it('keeps notes under its own key, drops the oldest past the cap and reads them back', () => {
    const s = store();
    const r = new PlayRecord(s, 3);
    for (let i = 0; i < 5; i++) r.add(note({ n: i }));
    expect(r.notes.map((n) => n.n)).toEqual([2, 3, 4]);
    expect(s.items.get(PLAY_LOG_KEY).split('\n')).toHaveLength(3);
    expect(new PlayRecord(s, 3).notes.map((n) => n.n)).toEqual([2, 3, 4]);
    r.clear();
    expect(s.items.has(PLAY_LOG_KEY)).toBe(false);
  });

  it('never throws when the store is full or refused, and carries on in memory', () => {
    for (const s of [store({ full: true }), store({ refused: true }), null]) {
      const r = new PlayRecord(s);
      expect(() => r.add(note())).not.toThrow();
      expect(() => r.clear()).not.toThrow();
      r.add(note());
      expect(r.notes).toHaveLength(1);
    }
  });

  it('keeps 2,000 notes under the scale\'s 300 KB', () => {
    const r = new PlayRecord(store());
    const why = { 'spread across the frame, no one part': 3 }; // the longest cause there is
    for (let i = 0; i < 2100; i++) r.add(note({ place: 'Nether Thornby', on: 'farm300', n: 3598, o100: 1, med: 8.4, p99: 21.7, o33: 6, why, g: '987654321/123456789/100' }));
    expect(r.notes).toHaveLength(2000);
    expect(r.text().length).toBeLessThan(300 * 1024);
  });

  it('keeps a note as a short line and reads it back whole', () => {
    const n = note({ why: { 'memory clean-up': 3 } });
    expect(noteToLine(n)).toBe('["2026-12-12T20:31","v1.0.0","build","Barn","on foot",3600,8,20,1,0,"memory clean-up",3]');
    expect(lineToNote(noteToLine(n))).toEqual(n);
    expect(lineToNote(noteToLine(note()))).toEqual(note());
    for (const g of [note({ g: '123/456/3' }), { ...n, g: '123/456/3' }]) expect(lineToNote(noteToLine(g))).toEqual(g); // which game it was (#1893), with a cause and without
  });

  it('reads a pasted record with other lines round it', () => {
    expect(parseNotes(`> playlog copy\ncopied 2 minutes\n${noteToLine(note())}\nnot json [\n[1,2]\n${noteToLine(note({ place: 'Jump' }))}`).map((n) => n.place)).toEqual(['Barn', 'Jump']);
  });
});

describe('the summary by place and version', () => {
  const minutes = (count, over) => Array.from({ length: count }, (_, i) => note({ p99: 20 + (i % 3) * 0.5, o33: i % 2, ...over(i) }));

  it('marks a place that got worse between the last two versions, with the commonest cause there', () => {
    const notes = [
      ...minutes(6, () => ({ v: 'v1.0.0', place: 'Hollow Wood' })),
      ...minutes(6, () => ({ v: 'v1.0.0', place: 'Barn' })),
      ...minutes(6, (i) => ({ v: 'v1.1.0', place: 'Hollow Wood', p99: 28 + (i % 2), o33: 3, why: { 'memory clean-up': 2, drawing: i % 2 } })),
      ...minutes(6, () => ({ v: 'v1.1.0', place: 'Barn' })),
    ];
    const s = summarise(notes);
    expect(s.versions).toEqual(['v1.0.0', 'v1.1.0']);
    const wood = s.places.find((p) => p.place === 'Hollow Wood');
    expect(wood.worse).toMatchObject({ from: 'v1.0.0', to: 'v1.1.0', p99: true, long: true, cause: 'memory clean-up' });
    expect(wood.rows).toEqual([
      { version: 'v1.0.0', minutes: 6, p99: 20.5, longPerMinute: 0.5, freezes: 0 },
      { version: 'v1.1.0', minutes: 6, p99: 28.5, longPerMinute: 3, freezes: 0 },
    ]);
    expect(s.places.find((p) => p.place === 'Barn').worse).toBe(null);
    expect(s.places[0].place).toBe('Hollow Wood'); // a worse place first
    expect(summaryText(s)).toMatch(/^Hollow Wood {2}WORSE in v1\.1\.0 than v1\.0\.0 \(the slowest 1% and long frames\), commonest cause: memory clean-up$/m);
  });

  it('does not mark a rise inside the noise, or a place with too few minutes', () => {
    const noisy = (v, base) => Array.from({ length: 8 }, (_, i) => note({ v, p99: base + (i % 2 ? 12 : -12), o33: 0 }));
    expect(summarise([...noisy('v1', 20), ...noisy('v2', 23)]).places[0].worse).toBe(null);
    expect(summarise([...minutes(2, () => ({ v: 'v1' })), ...minutes(2, () => ({ v: 'v2', p99: 60 }))]).places[0].worse).toBe(null);
  });

  it('keeps a dev server\'s minutes apart from a build\'s of the same version', () => {
    expect(summarise([note(), note({ s: 'dev' })]).versions).toEqual(['v1.0.0', 'v1.0.0 (dev)']);
  });
});

describe('the page\'s watch, on a stand-in game', async () => {
  const { PlayLogWatch, localMinute } = await import('../src/core/playLogWatch.ts');
  const game = () => ({
    camera: { position: { x: 0, z: 0 } },
    player: { isRiding: true, vehicle: { unit: { id: 'farm300' } } },
    world: { layout: { fields: [{ name: 'north', label: 'Top Field' }] }, fields: { areaOf: () => 'north' } },
    farmMap: { features: { labels: [{ text: 'Barn', x: 500, z: 0, kind: 'place' }, { text: 'Top Field', x: 0, z: 0, kind: 'field' }] } },
    debugGui: { visible: false },
    console: { visible: false },
  });
  const minute = (w, from = 0) => { for (let i = 0; i <= 3600; i++) w.frame(from + i / 60, 8, null); };

  it('notes a whole minute played with where you were and on what, and leaves one out with the panel or console open or the card up', () => {
    const g = game();
    const w = new PlayLogWatch(g);
    minute(w);
    expect(w.record.notes).toHaveLength(1);
    expect(w.record.notes[0]).toMatchObject({ place: 'Top Field', on: 'farm300', n: 3600, s: 'dev' });
    g.debugGui.visible = true;
    minute(w, 100);
    g.debugGui.visible = false;
    g.console.visible = true;
    minute(w, 200);
    g.console.visible = false;
    for (let i = 0; i < 1800; i++) w.frame(300 + i / 60, 8, null);
    for (let i = 0; i < 1800; i++) w.frame(335 + i / 60, 8, null); // the card was up for 5 s half way: no played frames came
    expect(w.record.notes).toHaveLength(1);
  });

  it('dates a note by the local clock', () => {
    expect(localMinute(new Date(2026, 11, 2, 7, 5))).toBe('2026-12-02T07:05');
  });
});
