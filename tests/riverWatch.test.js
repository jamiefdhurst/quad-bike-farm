import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RiverWatch, DEFAULT_RIVER_WATCH_PARAMS as P, canWarnAtRiver, riverListeners } from '../src/npc/riverWatch.ts';
import { Chatter } from '../src/npc/chatter.ts';
import { CompanionVoice } from '../src/npc/companionVoice.ts';
import { AMY_RIVER_LINES, JESS_RIVER_LINES } from '../src/npc/riverLines.ts';

const girls = (over = {}) => [
  { id: 'amy', free: true, x: 10, z: 0, ...over.amy },
  { id: 'jess', free: true, x: 12, z: 0, ...over.jess },
];
const crossing = { x: 0, z: 0 };
const ctx = (over = {}) => ({ you: { x: 40, z: 0 }, crossing, drowned: false, girls: girls(), ...over });
// In the deep water well out from the crossing's middle, with both girls in earshot.
const deep = { you: { x: 30, z: 0 }, drowned: true, girls: girls({ amy: { x: 25 }, jess: { x: 27 } }) };
const out = { you: { x: 30, z: 0 }, girls: deep.girls };
const make = (random = () => 0) => new RiverWatch({ ...P }, random);

describe('coming to the crossing', () => {
  it('is remarked on once, as you come within reach of it', () => {
    const w = make();
    expect(w.update(0.1, ctx())).toEqual([]);
    expect(w.update(0.1, ctx({ you: { x: P.nearReach - 1, z: 0 } })).map((e) => e.type)).toEqual(['near']);
    expect(w.update(0.1, ctx({ you: { x: 2, z: 0 } }))).toEqual([]);
  });

  it('is not said again on the way back until the cooldown is up', () => {
    const w = make();
    w.update(0.1, ctx({ you: { x: 3, z: 0 } }));
    w.update(0.1, ctx());
    expect(w.update(0.1, ctx({ you: { x: 3, z: 0 } }))).toEqual([]);
    w.update(P.nearCooldown, ctx());
    expect(w.update(0.1, ctx({ you: { x: 3, z: 0 } })).map((e) => e.type)).toEqual(['near']);
  });

  it('is said by the girl the Jess chance picks, or by whoever is near and free if only one is', () => {
    const near = { you: { x: 3, z: 0 } };
    expect(make(() => 0.1).update(0.1, ctx(near))[0].girl).toBe('jess');
    expect(make(() => 0.9).update(0.1, ctx(near))[0].girl).toBe('amy');
    expect(make(() => 0.9).update(0.1, ctx({ ...near, girls: girls({ amy: { free: false } }) }))[0].girl).toBe('jess');
    expect(make().update(0.1, ctx({ ...near, girls: girls({ amy: { x: 300 }, jess: { free: false } }) }))).toEqual([]);
  });
});

describe('who can warn you', () => {
  it('is a girl stood about, or one riding with you or driving beside you, but not one busy on foot', () => {
    expect(canWarnAtRiver('idle', true)).toBe(true);
    expect(canWarnAtRiver('seated', false)).toBe(true); // on the back of your quad, or sat on her own
    expect(canWarnAtRiver('driving', false)).toBe(true);
    expect(canWarnAtRiver('walking', false)).toBe(false);
    expect(canWarnAtRiver('pushing', false)).toBe(false);
  });
});

describe('a girl on the back of your quad', () => {
  it('is where the quad is, not where her seat sits on it, and can warn you', () => {
    const quad = new THREE.Group();
    quad.position.set(120, 0, -40);
    const root = new THREE.Group();
    root.position.set(0, 0.9, -0.4); // her seat on the quad
    quad.add(root);
    quad.updateMatrixWorld(true);
    const amy = { character: { id: 'amy' }, root, tmpV: new THREE.Vector3(), state: 'seated', availability: () => ({ canRemark: false }) };
    const [g] = riverListeners([amy]);
    expect(g.free).toBe(true);
    expect(g.x).toBeCloseTo(120);
    expect(g.z).toBeCloseTo(-40.4);
    // and so she is near enough to warn you as you ride her down to the crossing
    const w = make();
    expect(w.update(0.1, { you: { x: 120, z: -40 }, crossing: { x: 125, z: -40 }, drowned: false, girls: [g] }).map((e) => e.girl)).toEqual(['amy']);
  });
});

describe('a warning she could not get said', () => {
  it('is tried again on the next step while you are still at the crossing, and not spent on the cooldown', () => {
    const w = make();
    const near = ctx({ you: { x: 3, z: 0 } });
    expect(w.update(0.1, near).map((e) => e.type)).toEqual(['near']);
    w.missed('near');
    expect(w.update(0.1, near).map((e) => e.type)).toEqual(['near']);
    expect(w.update(0.1, near)).toEqual([]); // said this time
  });

  it('is tried again for a drowned engine too', () => {
    const w = make();
    expect(w.update(0.1, ctx(deep)).map((e) => e.type)).toEqual(['stall']);
    w.missed('stall');
    expect(w.update(0.1, ctx(deep)).map((e) => e.type)).toEqual(['stall']);
  });
});

describe('why she did or didn\'t warn you, in words (#1684)', () => {
  const said = (state, over = {}) => ({ free: true, state, ...over });
  const pair = (amy, jess) => girls({ amy, jess });
  /** You ride in from 40 m off to 15 m from the crossing's middle. */
  const arrive = (w, gs) => {
    w.update(0.1, ctx({ girls: gs }));
    return w.update(0.1, ctx({ you: { x: 15, z: 0 }, girls: gs }));
  };
  const both = pair(said('seated', { x: 15 }), said('idle', { x: 325 }));

  it('says so when you have not come within reach of it yet', () => {
    const w = make();
    expect(w.describe()).toBe('you have not come within reach of the crossing yet');
    w.update(0.1, ctx());
    expect(w.describe()).toBe('you have not come within reach of the crossing yet');
  });

  it('says she said it, how long ago you came within reach, and how far off each girl was, in whole metres, and what she was at', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    expect(w.describe()).toBe('0 s ago you came within reach: Amy said it. Amy 0 m, seated, could warn; Jess 310 m, idle, out of hearing');
    w.update(12, ctx({ girls: both }));
    expect(w.describe()).toMatch(/^12 s ago you came within reach: Amy said it\./);
  });

  it('says out of hearing, and that nobody could, when each is too far off', () => {
    const w = make();
    expect(arrive(w, pair(said('seated', { x: 325 }), said('idle', { x: 415.4 })))).toEqual([]);
    expect(w.describe()).toBe('0 s ago you came within reach: nobody could warn you. Amy 310 m, seated, out of hearing; Jess 400 m, idle, out of hearing');
  });

  it('says not free when she is near but busy, and both when she is busy and far off', () => {
    const w = make();
    expect(arrive(w, pair(said('walking', { x: 11, free: false }), said('pushing', { x: 215, free: false })))).toEqual([]);
    expect(w.describe()).toBe('0 s ago you came within reach: nobody could warn you. Amy 4 m, walking, not free; Jess 200 m, pushing, not free, out of hearing');
  });

  it('says it is cooling down, and the seconds left when you came within reach', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    w.update(P.nearCooldown - 220.1, ctx({ girls: both }));
    expect(w.update(0.1, ctx({ you: { x: 15, z: 0 }, girls: both }))).toEqual([]);
    expect(w.describe()).toBe('0 s ago you came within reach: cooling down, 220 s left. Amy 0 m, seated, could warn; Jess 310 m, idle, out of hearing');
  });

  it('says she was mid-line while it is tried again, from when you came within reach, and then that she said it', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    w.missed('near');
    expect(w.describe()).toMatch(/^0 s ago you came within reach: Amy mid-line, to be tried again\./);
    const there = ctx({ you: { x: 15, z: 0 }, girls: both });
    for (let i = 0; i < 3; i++) {
      w.update(1, there);
      w.missed('near');
    }
    expect(w.describe()).toMatch(/^3 s ago you came within reach: Amy mid-line, to be tried again\./);
    w.update(1, there);
    expect(w.describe()).toMatch(/^4 s ago you came within reach: Amy said it\./);
  });

  it('says what else kept her quiet, when the game knows: asleep, her talk turned off, or that line of hers said too lately', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    w.missed('near');
    const after = (why, left) => (w.heldBack({ why, left }), /reach: (.*?)\. /.exec(w.describe())[1]);
    expect(after('asleep', 0)).toBe('Amy asleep, to be tried again');
    expect(after('off', 0)).toBe('Amy\'s talk is turned off, to be tried again');
    expect(after('cooling', 89.6)).toBe('Amy\'s own line cooling down, 90 s left, to be tried again');
    expect(after('mid-line', 0)).toBe('Amy mid-line, to be tried again');
  });

  it('starts afresh when you ride off after a warning she never got said, and come back', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    w.missed('near');
    w.update(30, ctx({ girls: both }));
    expect(w.describe()).toMatch(/^30 s ago you came within reach: Amy mid-line\./); // no longer tried: you have gone
    arrive(w, both);
    expect(w.describe()).toMatch(/^0 s ago you came within reach: Amy said it\./);
  });

  it('keeps the warning\'s words when it is the drowned engine she could not speak of', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    const before = w.describe();
    w.update(0, ctx({ ...deep, you: { x: 15, z: 0 } }));
    w.missed('stall');
    expect(w.describe()).toBe(before);
  });

  it('draws from the chance once a pick and never to word it', () => {
    let draws = 0;
    const w = make(() => (draws++, 0.9));
    arrive(w, both);
    w.describe();
    w.update(0.1, ctx({ girls: both }));
    w.update(0.1, ctx({ you: { x: 15, z: 0 }, girls: both })); // cooling down: nobody is picked
    w.describe();
    expect(draws).toBe(1);
  });

  it('clears the cooldown and what it last decided, for the scene that rides down again', () => {
    const w = make(() => 0.9);
    arrive(w, both);
    w.update(0.1, ctx({ girls: both }));
    w.clearWarning();
    expect(w.describe()).toBe('you have not come within reach of the crossing yet');
    expect(arrive(w, both)).toEqual([{ type: 'near', girl: 'amy' }]);
  });
});

describe('what her voice says kept her quiet (#1684)', () => {
  /** Her voice's own `say` and `whyQuiet`, with only what they read before a line is spoken. */
  function voice({ banter = null, asleep = false } = {}) {
    const chatter = new Chatter({ riverNear: { cooldown: 240, lines: ['a', 'b'] } }, { random: () => 0 });
    const her = { floor: { left: 5, banter }, companion: { nap: { asleep } }, chatter, speak: () => 2 };
    return { chatter, say: () => CompanionVoice.prototype.say.call(her, 'riverNear', { urgent: true }), why: () => CompanionVoice.prototype.whyQuiet.call(her, 'riverNear') };
  }

  it('gives the reason `say` refused the warning: the two bickering, asleep, a line still playing, this one said too lately, or her talk turned off', () => {
    const refused = (v, held) => (expect(v.say()).toBeNull(), expect(v.why()).toEqual(held));
    refused(voice({ banter: {} }), { why: 'mid-line', left: 0 });
    refused(voice({ asleep: true }), { why: 'asleep', left: 0 });
    const v = voice();
    v.chatter.holdFor(4);
    refused(v, { why: 'mid-line', left: 4 });
    v.chatter.update(5);
    expect(v.say()).toBe('a');
    v.chatter.update(40);
    refused(v, { why: 'cooling', left: 200 });
    v.chatter.chattiness = 0;
    refused(v, { why: 'off', left: 0 });
  });
});

describe('drowning it in the deep water', () => {
  it('is said once when it drowns, and again only after the cooldown', () => {
    const w = make();
    expect(w.update(0.1, ctx(deep)).map((e) => e.type)).toEqual(['stall']);
    expect(w.update(0.1, ctx(deep))).toEqual([]);
    w.update(0.1, ctx(out));
    expect(w.update(0.1, ctx(deep))).toEqual([]); // inside the cooldown
    w.update(P.stallCooldown, ctx(out));
    expect(w.update(0.1, ctx(deep)).map((e) => e.type)).toEqual(['stall']);
  });

  it('is said by nobody if nobody is near enough to hear', () => {
    const w = make();
    expect(w.update(0.1, ctx({ ...deep, girls: girls({ amy: { x: 200 }, jess: { x: 200 } }) }))).toEqual([]);
  });
});

describe('what they say', () => {
  it('has lines for both events for both girls, and never calls you he, she or they', () => {
    for (const key of ['riverNear', 'riverStall']) {
      expect(AMY_RIVER_LINES[key].lines.length).toBeGreaterThan(1);
      expect(JESS_RIVER_LINES[key].length).toBeGreaterThan(1);
      for (const l of [...AMY_RIVER_LINES[key].lines, ...JESS_RIVER_LINES[key]]) {
        expect(l).not.toMatch(/\b(he|she|they)\b/i);
        expect(l).not.toContain('—');
      }
    }
  });
});
