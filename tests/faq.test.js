import { describe, it, expect } from 'vitest';
import { FAQ_SECTIONS, VEHICLE_NOTES, GIRL_NOTES, faqTips } from '../src/faq/faqContent.ts';
import { ALL_VEHICLE_SPECS, vehicleFacts } from '../src/faq/facts.ts';
import { parseGitLog, longDate, isHousekeeping } from '../src/faq/changes.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { CONTROLS, controlsHtml } from '../src/hud/controls.ts';
import { logoSvg } from '../src/start/logo.ts';

const allProse = () => [
  ...FAQ_SECTIONS.flatMap((s) => [s.title, s.intro ?? '', ...s.entries.flatMap((e) => [e.q, e.a, e.tip ?? ''])]),
  ...Object.values(VEHICLE_NOTES).flatMap((n) => [n.blurb, ...(n.tips ?? [])]),
  ...Object.values(GIRL_NOTES).flatMap((n) => [n.blurb, ...(n.traits ?? [])]),
];

describe('FAQ content keeps up with the game', () => {
  it('has a note for every vehicle that can be on the farm, and none for one that is gone', () => {
    const ids = ALL_VEHICLE_SPECS.map((s) => s.id);
    for (const id of ids) expect(VEHICLE_NOTES[id]?.blurb, `VEHICLE_NOTES.${id} in src/faq/faqContent.ts`).toBeTruthy();
    for (const id of Object.keys(VEHICLE_NOTES)) expect(ids, `VEHICLE_NOTES.${id} has no spec`).toContain(id);
  });

  it('has a note for every girl, and none for one that is gone', () => {
    const ids = CHARACTERS.map((c) => c.id);
    for (const id of ids) expect(GIRL_NOTES[id]?.blurb, `GIRL_NOTES.${id} in src/faq/faqContent.ts`).toBeTruthy();
    for (const id of Object.keys(GIRL_NOTES)) expect(ids, `GIRL_NOTES.${id} has no character`).toContain(id);
  });

  it('gives every vehicle its engine, gearbox and tank from the spec', () => {
    for (const spec of ALL_VEHICLE_SPECS) {
      const labels = vehicleFacts(spec).map(([k]) => k);
      expect(labels, spec.id).toEqual(expect.arrayContaining(['Engine', 'Gearbox', 'Tank']));
    }
    const facts = (id) => Object.fromEntries(vehicleFacts(ALL_VEHICLE_SPECS.find((s) => s.id === id)));
    expect(facts('hornet').Engine).toMatch(/Two-stroke/);
    expect(facts('hartley').Engine).toMatch(/Diesel/);
    expect(facts('hartley').Gearbox).toMatch(/three gears/);
    expect(facts('bruin').Gearbox).toBe('Automatic');
  });
});

describe('FAQ sections', () => {
  it('have unique ids, a title and questions with answers', () => {
    const ids = FAQ_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of FAQ_SECTIONS) {
      expect(s.title).toBeTruthy();
      expect(s.entries.length, s.id).toBeGreaterThan(0);
      for (const e of s.entries) {
        expect(e.q, s.id).toBeTruthy();
        expect(e.a.trim().length, e.q).toBeGreaterThan(20);
      }
    }
  });

  it('have no two questions the same (each gets a link of its own)', () => {
    const qs = FAQ_SECTIONS.flatMap((s) => s.entries.map((e) => e.q.toLowerCase()));
    expect(new Set(qs).size).toBe(qs.length);
  });

  it('are written without em dashes', () => {
    for (const text of allProse()) expect(text, text.slice(0, 60)).not.toMatch(/—/);
  });

  it('call the player "you", never he or she', () => {
    for (const text of allProse()) expect(text, text.slice(0, 60)).not.toMatch(/\bthe player\b/i);
  });

  it('have plenty of short tips for the start screen, none of them spoilers', () => {
    const tips = faqTips();
    expect(tips.length).toBeGreaterThanOrEqual(15);
    for (const t of tips) expect(t.length, t).toBeLessThanOrEqual(140);
    const spoilers = FAQ_SECTIONS.flatMap((s) => s.entries).filter((e) => e.spoiler && e.tip);
    expect(spoilers).toEqual([]);
  });

  it('never say E gets you on or in a vehicle: that is Space (#2119)', () => {
    const E = String.raw`(?:\[E\]|\bE\b)`;
    const says = [
      // "press E to get in", "E at whatever: a quad to get on"; not "E asks a girl to sit", which is her getting on
      new RegExp(String.raw`${E}(?:(?!\bask)[^.;]){0,70}?\bto (?:get (?:on|in)|sit|ride)\b`, 'i'),
      new RegExp(String.raw`\b(?:get|gets|getting|sit|sits|ride)(?: you)? (?:on|in)\b[^.;]{0,50}\bwith ${E}`, 'i'), // "Get on with E"
      new RegExp(String.raw`${E}[^.;]{0,15}\b(?:at|on) (?:its|the) (?:back|passenger) seat`, 'i'), // "E at its back seat"
      new RegExp(String.raw`(?:back|passenger) seat[^.;]{0,25}\b(?:press|and) ${E}`, 'i'), // "its back seat and press E"
      new RegExp(String.raw`${E}[^.;]{0,30}\bsits you\b`, 'i'),
    ];
    const plain = (text) => text.replace(/<kbd>([^<]+)<\/kbd>/g, '[$1]').replace(/<[^>]+>/g, '').replace(/`([^`]+)`/g, '[$1]').replace(/\s+/g, ' ');
    const prose = [...allProse(), ...CONTROLS.flatMap((s) => s.lines)];
    const found = prose.map(plain).flatMap((text) => says.map((re) => re.exec(text)?.[0]).filter(Boolean));
    expect(found).toEqual([]);
  });

  it('tells you to sell a vehicle with the right arrow, not S (#940)', () => {
    const tip = FAQ_SECTIONS.flatMap((s) => s.entries).find((e) => e.q === 'How do I sell a vehicle?').tip;
    expect(tip).toMatch(/right arrow/);
    expect(tip).not.toMatch(/\bS\b/);
  });
});

describe('the controls list', () => {
  it('has sections with lines, rendered for the help panel', () => {
    expect(CONTROLS.length).toBeGreaterThan(5);
    const html = controlsHtml();
    for (const c of CONTROLS) {
      expect(c.lines.length, c.title).toBeGreaterThan(0);
      expect(html).toContain(`<h3>${c.title}</h3>`);
    }
  });
});

describe('recently changed', () => {
  const log = [
    '2026-10-09\tGive the UTV a Gator-style body',
    '2026-10-09\tAdd fourteen more TODO items: chains',
    '2026-10-08\tLet the girls share a quad',
    '2026-10-08\tDescribe the bell and mark it done',
    '2026-10-08\tWrite down the test of new models in DECISIONS.md',
    '2026-10-07\tPut a bell on a post by the barn doors',
    'not a log line',
  ].join('\n');

  it('groups by day, newest first, and leaves out housekeeping', () => {
    expect(parseGitLog(log)).toEqual([
      { date: '2026-10-09', items: ['Give the UTV a Gator-style body'] },
      { date: '2026-10-08', items: ['Let the girls share a quad'] },
      { date: '2026-10-07', items: ['Put a bell on a post by the barn doors'] },
    ]);
  });

  it('leaves out pull request merges and dependency updates', () => {
    for (const s of ['Merge pull request #12 from jamiefdhurst/issue-107-talk', 'chore(deps): bump vite from 8.3.2 to 8.4.0',
      'chore(deps-dev): bump the dev-dependencies group with 2 updates', 'Bump three from 0.186.1 to 0.187.0']) {
      expect(isHousekeeping(s)).toBe(true);
    }
    expect(isHousekeeping('Let the girls share a quad')).toBe(false);
    expect(isHousekeeping('Bump-start a quad down the hill')).toBe(false);
  });

  it('stops at the limit, and copes with no log', () => {
    expect(parseGitLog(log, { limit: 2 }).flatMap((d) => d.items)).toHaveLength(2);
    expect(parseGitLog('')).toEqual([]);
    expect(parseGitLog(undefined)).toEqual([]);
  });

  it('writes dates the British way', () => {
    expect(longDate('2026-10-08')).toBe('8 October 2026');
  });
});

describe('the logo', () => {
  it('is an SVG with the name and the byline', () => {
    const svg = logoSvg();
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox=');
    expect(svg).toContain('QUAD BIKE');
    expect(svg).toContain('FARM');
    expect(svg).toContain('by Jamie Hurst');
  });

  it('keeps its filter ids apart when two are on one page', () => {
    const a = logoSvg({ prefix: 'a' });
    const b = logoSvg({ prefix: 'b' });
    const ids = (s) => [...s.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    for (const id of ids(a)) expect(ids(b)).not.toContain(id);
  });
});

describe('new since last time', () => {
  const log = ['d4\tLet the girls wave', 'c3\tTick off TODO 85', 'b2\tMake the sheep bolder', 'a1\tAdd a barn cat'].join('\n');
  it('lists what came after the build you played, minus housekeeping', async () => {
    const { newSince } = await import('../src/start/sinceLast.ts');
    expect(newSince(log, 'b2')).toEqual({ items: ['Let the girls wave'], more: 0 });
    expect(newSince(log, 'a1').items).toEqual(['Let the girls wave', 'Make the sheep bolder']);
  });
  it('says nothing on a first visit, the same build or only housekeeping', async () => {
    const { newSince } = await import('../src/start/sinceLast.ts');
    expect(newSince(log, null)).toBeNull();
    expect(newSince(log, 'd4')).toBeNull();
    expect(newSince('c3\tTick off TODO 85\nb2\tx', 'b2')).toBeNull();
  });
  it('counts the lot as new when the remembered build has gone from the log, and caps it', async () => {
    const { newSince, currentBuild } = await import('../src/start/sinceLast.ts');
    expect(newSince(log, 'zzz', { limit: 2 })).toEqual({ items: ['Let the girls wave', 'Make the sheep bolder'], more: 1 });
    expect(currentBuild(log)).toBe('d4');
    expect(currentBuild('')).toBeNull();
  });
});

describe('the tuning answers say the engine can run (#2122)', () => {
  const entry = (q) => FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q === q);

  it('says the idle, the mixture, the throttle stop and the tyres are set with it running, and the rest want it off', () => {
    const e = entry('How do I change the idle, the mixture, the jet, the throttle stop, the rev limiter, the clutch springs or the tyre pressures?');
    expect(e.a).toMatch(/The idle, the mixture, the throttle stop and the tyres can be set with the engine running/);
    expect(e.a).toMatch(/hear the tickover/);
    expect(e.a).toMatch(/everything else wants it switched off first/);
    expect(entry('What can I tune with the toolbox?').a).toMatch(/with the engine running/);
  });
});

describe('the answers on tyre pressures and the compressor (#2121)', () => {
  const entry = (q) => FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q === q);

  it('says the foot pump sets a pressure anywhere and a thumb lets one down, with no compressor', () => {
    const e = entry("How do I set one tyre's pressure?");
    expect(e.a).toMatch(/^With the foot pump, anywhere/);
    expect(e.a).toMatch(/empty hands,\s+hold <kbd>E<\/kbd> on its valve/);
    expect(e.tip).toMatch(/^Foot pump in your hands, hold E on a tyre valve/);
    expect(e.a).not.toMatch(/the toolbox can't change a pressure/);
  });

  it('says the compressor is the quick way', () => {
    expect(entry("How do I set one tyre's pressure?").a).toMatch(/compressor .* does the same about four times quicker/s);
    expect(entry('What does each piece of the shed kit mend?').a).toMatch(/^The compressor sets tyre pressures \(about four times quicker than the foot pump\)/);
  });
});

describe('the answers on a brand-new vehicle say it runs sweetly (#2124)', () => {
  const entry = (q) => FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q === q);

  it('says it runs sweetly, keeps its beat, still wants its choke and roughens as it wears', () => {
    expect(entry('Do brand-new vehicles ever come up in the small ads?').a).toMatch(/and it runs sweetly/);
    const e = entry('Why does a brand-new one tick over so much smoother than ours?');
    expect(e.a).toMatch(/keeps its model's beat/);
    expect(e.a).toMatch(/loses the lumpiness and most\s+of the shake/);
    expect(e.a).toMatch(/still wants its choke/);
    expect(e.a).toMatch(/roughens as it wears, like any other/);
    expect(e.tip).toMatch(/^A brand-new vehicle runs sweetly/);
  });
});

describe('the answer on mending a puncture in the field (#1862)', () => {
  it('says where the foot pump lives, the tool board, before the steps', () => {
    const e = FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q === 'How do I mend a puncture in the field?');
    const board = e.a.indexOf('it lives on the tool board');
    expect(board).toBeGreaterThanOrEqual(0);
    expect(board).toBeLessThan(e.a.indexOf('Put the toolbox down by it'));
    expect(board).toBeLessThan(e.a.indexOf('runs a hand round the tread'));
    expect(e.tip).toMatch(/^Fetch the foot pump from the tool board/);
  });
});

describe('the answers on the toolbox\'s jobs say the parts glow (#1870)', () => {
  const entry = (q) => FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q === q);

  it('says every part the open toolbox has a job on glows, where it is, and when the glow goes', () => {
    expect(entry('How do I fix things?').a).toMatch(/while it stands open every part it has a job on glows softly/);
    const e = entry('How do I find the parts the toolbox has a job on?');
    expect(e.a).toMatch(/^Put the toolbox down open by the vehicle: every part it has a job on glows softly/);
    expect(e.a).toMatch(/never seen through the bodywork/);
    expect(e.a).toMatch(/goes as soon as you pick the box up or shut it, get on, open the bench or start a job/);
    expect(e.tip).toBe('Put the toolbox down open by a vehicle and every part it has a job on glows.');
  });
});

describe('the answer on how fast faults come (#1168)', () => {
  it('does not say the toolbox lists what is wrong: nothing gives a fault away', () => {
    const e = FAQ_SECTIONS.flatMap((s) => s.entries).find((x) => x.q.startsWith('How quickly does something go wrong'));
    expect(e).toBeTruthy();
    expect(e.a).not.toMatch(/problems list/i);
  });
});
