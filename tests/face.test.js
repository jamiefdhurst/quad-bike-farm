import { describe, it, expect } from 'vitest';
import { browOf, browAt, mouthAt, heightField, frontmostZ, onSurface, headHold, holdToHead, FACE } from '../src/npc/faceShape.js';
import { Face, wantedFace, channelsFor, moodFace, FACE_POSES, FACE_CHANNELS, REACTION_FACES, FACE_PICKS, pickFace, DEFAULT_FACE_PARAMS } from '../src/npc/faceExpression.js';
import { REACTIONS } from '../src/npc/reactions.js';
import { MouthTalk, DEFAULT_MOUTH_TALK_PARAMS } from '../src/npc/mouthTalk.js';

// A face that is a gentle dome, highest in the middle, as hers is round the mouth.
const dome = (x, y) => 0.33 - 2 * x * x - 0.5 * (y - 0.16) ** 2;
// A painted brow on her left: an arch from x 0.08 (inner) to 0.22, highest at 0.13, 0.03 tall.
const browStroke = () => {
  const pts = [];
  for (let x = 0.08; x <= 0.2201; x += 0.01) {
    const y = 0.46 - 2 * (x - 0.13) ** 2;
    pts.push([x, y + 0.012, 0.2], [x, y - 0.012, 0.2]);
  }
  return pts;
};
const ys = (positions) => positions.map((p) => p[1]);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

describe('the face surface', () => {
  it('finds the frontmost triangle a ray along z hits, and none off the edge', () => {
    const near = [[-1, -1, 0.5], [1, -1, 0.5], [0, 1, 0.5]];
    const far = [[-1, -1, 0.1], [1, -1, 0.1], [0, 1, 0.1]];
    expect(frontmostZ([far, near], 0, 0)).toBeCloseTo(0.5);
    expect(frontmostZ([far, near], 5, 5)).toBeNull();
  });

  it('reads back a sampled height field between its samples, filling misses from along the row', () => {
    const f = heightField((x, y) => (x > 0.9 ? null : x + y), 0, 1, 0, 1, 10, 10);
    expect(f(0.35, 0.45)).toBeCloseTo(0.8, 5);
    expect(f(1, 0.5)).toBeCloseTo(0.9 + 0.5, 5);
  });

  it('lays a point off the surface along its normal', () => {
    const [x, y, z] = onSurface(() => 0.3, 0.1, 0.2, 0.01);
    expect([x, y, z]).toEqual([0.1, 0.2, expect.closeTo(0.31, 6)]);
  });
});

describe('brows', () => {
  it('follows the painted stroke, inner end towards her middle', () => {
    const b = browOf(browStroke());
    expect(b.side).toBe(1);
    expect(b.inner).toBeCloseTo(0.08, 2);
    expect(b.outer).toBeCloseTo(0.22, 2);
    expect(b.line(0.13)).toBeCloseTo(0.46, 2);
    expect(b.line(0.22)).toBeLessThan(b.line(0.13));
    const mirrored = browOf(browStroke().map(([x, y, z]) => [-x, y, z]));
    expect(mirrored.side).toBe(-1);
    expect(mirrored.inner).toBeCloseTo(-0.08, 2);
  });

  it('lies on the face, raised and lowered whole, and knitted down and in at the inner end', () => {
    const b = browOf(browStroke());
    const rest = browAt(b, {}, dome).positions;
    for (const [x, y, z] of rest) expect(z).toBeGreaterThan(dome(x, y));
    const up = browAt(b, { lift: 1 }, dome).positions;
    const down = browAt(b, { lift: -1 }, dome).positions;
    expect(mean(ys(up)) - mean(ys(rest))).toBeGreaterThan(FACE.browLift * 0.6);
    expect(mean(ys(down))).toBeLessThan(mean(ys(rest)));
    const knit = browAt(b, { knit: 1 }, dome).positions;
    const n = FACE.browColumns;
    // The inner end (column 0) comes down and towards her nose; the outer end hardly moves.
    expect(knit[0][1]).toBeLessThan(rest[0][1] - FACE.browKnit * 0.8);
    expect(knit[0][0]).toBeLessThan(rest[0][0]);
    expect(Math.abs(knit[n - 1][1] - rest[n - 1][1])).toBeLessThan(0.002);
  });
});

describe('the mouth', () => {
  const corners = (m) => [m.positions[0], m.positions[FACE.mouthColumns - 1]];
  const middle = (m, row) => m.positions[row * FACE.mouthColumns + (FACE.mouthColumns - 1) / 2];

  it('has the same vertices whatever the pose, lip coloured outside and the inside within', () => {
    const rest = mouthAt({}, dome);
    const laugh = mouthAt(FACE_POSES.laugh, dome);
    expect(laugh.positions.length).toBe(rest.positions.length);
    expect(laugh.index).toEqual(rest.index);
    expect(rest.part.filter((p) => p === 'lip').length).toBe(4 * FACE.mouthColumns);
    expect(Math.max(...rest.index)).toBeLessThan(rest.positions.length);
  });

  it('sits between her nose and her chin, closed at rest and on the face', () => {
    const rest = mouthAt({}, dome);
    expect(middle(rest, 1)[1]).toBeCloseTo(FACE.mouthY, 3);
    // Closed: the upper lip's line meets the lower lip's.
    expect(middle(rest, 1)[1]).toBeCloseTo(middle(rest, 5)[1], 5);
    for (const [x, y, z] of rest.positions) expect(z).toBeGreaterThan(dome(x, y) - 1e-9);
  });

  it('turns its corners up in a smile and down in a scowl, the middle staying put', () => {
    const rest = mouthAt({}, dome);
    const smile = mouthAt({ curve: 1 }, dome);
    const scowl = mouthAt({ curve: -1 }, dome);
    expect(corners(smile)[0][1]).toBeGreaterThan(corners(rest)[0][1] + FACE.mouthCurve * 0.8);
    expect(corners(scowl)[1][1]).toBeLessThan(corners(rest)[1][1] - FACE.mouthCurve * 0.8);
    expect(middle(smile, 1)[1]).toBeCloseTo(middle(rest, 1)[1], 5);
  });

  it('stretches wide in a grimace, opens for a laugh, and shows teeth under the upper lip', () => {
    const rest = mouthAt({}, dome);
    const wide = mouthAt({ wide: 1 }, dome);
    expect(corners(wide)[1][0] - corners(wide)[0][0]).toBeCloseTo(corners(rest)[1][0] - corners(rest)[0][0] + 2 * FACE.mouthWide, 2); // near enough: laid along the curve of her face, the corners shift a little
    const open = mouthAt({ open: 1, teeth: 1 }, dome);
    const gap = middle(open, 2)[1] - middle(open, 4)[1];
    expect(gap).toBeCloseTo(FACE.mouthOpen, 3);
    // The teeth band runs down from under the upper lip a share of the gap.
    expect(middle(open, 2)[1] - middle(open, 3)[1]).toBeCloseTo(gap * FACE.teeth, 3);
  });

  // Her face down its middle, measured from the model in her Head bone's space (#1632): [y up, z out] every 0.01, the bottom of her chin
  // at 0.035, the most of her chin 0.343 out at 0.09, the bottom of her nose 0.2 and its tip 0.386 out at 0.255.
  const PROFILE = [
    [0.035, 0.321], [0.05, 0.336], [0.06, 0.34], [0.07, 0.34], [0.08, 0.341], [0.09, 0.343], [0.1, 0.342], [0.11, 0.341], [0.12, 0.34],
    [0.13, 0.339], [0.14, 0.338], [0.15, 0.336], [0.16, 0.335], [0.17, 0.334], [0.18, 0.333], [0.19, 0.332], [0.2, 0.332], [0.21, 0.338],
    [0.22, 0.349], [0.23, 0.363], [0.24, 0.378], [0.25, 0.386], [0.255, 0.386], [0.26, 0.385], [0.27, 0.382], [0.28, 0.379], [0.29, 0.371],
  ];
  const NOSE = 0.2;
  const CHIN = 0.035;
  const profileZ = (y) => {
    const i = PROFILE.findIndex(([py]) => py >= y);
    if (i <= 0) return PROFILE[Math.max(0, i)][1];
    const [[y0, z0], [y1, z1]] = [PROFILE[i - 1], PROFILE[i]];
    return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
  };
  const herFace = (x, y) => profileZ(y) - 2 * x * x;
  // Seen from `degrees` above, the line from a point of her mouth up to your eye passes in front of her face above it, nose and all.
  const clearOfNose = ([x, y, z], degrees) => {
    const slope = 1 / Math.tan((degrees * Math.PI) / 180); // how far out the line comes for each unit it rises
    return PROFILE.every(([py]) => py <= y || herFace(x, py) < z + (py - y) * slope);
  };
  const talking = { open: DEFAULT_MOUTH_TALK_PARAMS.talkMost, teeth: DEFAULT_MOUTH_TALK_PARAMS.talkMost * DEFAULT_MOUTH_TALK_PARAMS.talkTeeth };

  it('shows whole below her nose and above her chin, laughing and talking, from in front and from well above (#1632)', () => {
    for (const [name, pose] of [['laugh', FACE_POSES.laugh], ['talking', talking], ['grimace', FACE_POSES.grimace], ['surprised', FACE_POSES.surprised]]) {
      const m = mouthAt(pose, herFace);
      for (const p of m.positions) {
        expect(p[1], name).toBeLessThan(NOSE - 0.01);
        expect(p[1], name).toBeGreaterThan(CHIN + 0.03);
        // Stood by her as she sits in the car, or with her on the back of a quad, you look down on her face at 30 to 55 degrees.
        expect(clearOfNose(p, 55), name).toBe(true);
      }
    }
    // Where it was, a laugh's upper lip went behind her nose from that high.
    expect(mouthAt(FACE_POSES.laugh, herFace, 0, { ...FACE, mouthY: 0.163 }).positions.every((p) => clearOfNose(p, 55))).toBe(false);
  });
});

describe('her face on her head', () => {
  it('has her face from her chin up follow her head alone, and leaves her neck under her jaw as it was', () => {
    // Every point of her mouth, laughing, and the skin under it.
    for (const p of mouthAt(FACE_POSES.laugh, dome).positions) expect(headHold(p[1], p[2] - FACE.out)).toBe(1);
    expect(headHold(0.25, 0.38)).toBe(1); // the tip of her nose
    expect(headHold(0, 0.25)).toBe(0); // under her chin
    expect(headHold(0.2, 0)).toBe(0); // the back of her head
    const between = headHold(0.05, 0.3);
    expect(between).toBeGreaterThan(0);
    expect(between).toBeLessThan(1);
  });

  it('moves that share of a vertex\'s weight to her head, the rest shrinking in proportion', () => {
    const half = holdToHead([4, 3, 0, 0], [0.6, 0.4, 0, 0], 4, 0.5);
    expect(half.index).toEqual([4, 3, 0, 0]);
    expect(half.weight[0]).toBeCloseTo(0.8);
    expect(half.weight[1]).toBeCloseTo(0.2);
    expect(half.weight.reduce((s, w) => s + w, 0)).toBeCloseTo(1);
    const full = holdToHead([3, 4, 0, 0], [0.5, 0.5, 0, 0], 4, 1);
    expect(full.weight).toEqual([0, 1, 0, 0]);
    // Not weighted to her head at all: it takes the slot of the smallest weight.
    const none = holdToHead([3, 2, 0, 0], [0.7, 0.3, 0, 0], 4, 1);
    expect(none.index[2]).toBe(4);
    expect(none.weight[2]).toBeCloseTo(1);
    expect(none.weight.reduce((s, w) => s + w, 0)).toBeCloseTo(1);
    holdToHead([4, 3, 0, 0], [0.6, 0.4, 0, 0], 4, 0).weight.forEach((w, i) => expect(w).toBeCloseTo([0.6, 0.4, 0, 0][i], 9));
  });
});

describe('her expression', () => {
  it('has a face for every reaction it names, and every pose uses only known channels', () => {
    for (const [reaction, pose] of Object.entries(REACTION_FACES)) {
      expect(REACTIONS[reaction], reaction).toBeTruthy();
      expect(FACE_POSES[pose], pose).toBeTruthy();
    }
    for (const pose of Object.values(FACE_POSES)) for (const ch of Object.keys(pose)) expect(FACE_CHANNELS).toContain(ch);
    expect(FACE_PICKS).toEqual(['auto', 'rest', 'smile', 'grimace', 'laugh', 'scowl', 'surprised']);
  });

  it('rests near her face as it is in an even mood, smiles in a high one and scowls in a low one', () => {
    expect(moodFace(0.1).weight).toBe(0);
    expect(moodFace(0.9)).toEqual({ pose: 'smile', weight: expect.any(Number) });
    expect(moodFace(0.9).weight).toBeGreaterThan(0.3);
    expect(moodFace(1).weight).toBeCloseTo(DEFAULT_FACE_PARAMS.faceMoodMost);
    expect(moodFace(-0.9).pose).toBe('scowl');
  });

  it('puts a picked face over a laugh, a laugh over a reaction, and a reaction over her mood', () => {
    const flinch = { type: 'flinch', weight: 1 };
    expect(wantedFace({ mood: 0.9, reaction: flinch }).over.pose).toBe('grimace');
    expect(wantedFace({ reaction: flinch, laughing: true }).over.pose).toBe('laugh');
    expect(wantedFace({ laughing: true, held: 'scowl' }).over.pose).toBe('scowl');
    expect(wantedFace({ reaction: { type: 'gasp', weight: 0.5 } }).over).toEqual({ pose: 'surprised', weight: 0.5 });
    // A reaction with no face of its own leaves her mood's.
    expect(wantedFace({ mood: 0.9, reaction: { type: 'nothing', weight: 1 } }).over).toBeNull();
  });

  it('lays a reaction over her resting face by its weight', () => {
    const ch = channelsFor({ pose: 'smile', weight: 1, over: { pose: 'scowl', weight: 0.5 } });
    expect(ch.curve).toBeCloseTo(0.5 * FACE_POSES.smile.curve + 0.5 * FACE_POSES.scowl.curve);
  });

  it('eases into a pose over about 0.2 s and back out', () => {
    const f = new Face();
    const step = (seconds, ctx) => {
      for (let t = 0; t < seconds - 1e-9; t += 0.01) f.update(0.01, ctx);
      return f.ch.curve;
    };
    expect(step(0.05, { laughing: true })).toBeLessThan(0.8 * FACE_POSES.laugh.curve);
    expect(step(0.15, { laughing: true })).toBeGreaterThan(0.9 * FACE_POSES.laugh.curve);
    expect(step(0.2, {})).toBeLessThan(0.1 * FACE_POSES.laugh.curve);
  });

  it('holds a face picked in the debug panel, and lets it go on auto', () => {
    const f = new Face();
    pickFace(f, 'grimace');
    for (let i = 0; i < 50; i++) f.update(0.02, { mood: 0.9 });
    expect(f.ch.teeth).toBeCloseTo(1, 2);
    expect(f.describe()).toBe('grimace, held');
    pickFace(f, 'auto');
    for (let i = 0; i < 50; i++) f.update(0.02, {});
    expect(f.describe()).toBe('at rest');
  });
});

describe('her face in play (Companion.updateFace)', () => {
  it('follows her mood, a reaction and a laugh, and lays it on her brows and mouth', async () => {
    const { Companion } = await import('../src/npc/companion.js');
    const make = (over = {}) => {
      const laid = [];
      const c = { mood: { value: 0 }, reaction: null, laughLeft: 0, expression: new Face(), talk: new MouthTalk(), faceNow: {}, rig: {}, faceParts: { setFace: (ch) => laid.push({ ...ch }) }, ...over };
      return { c, laid, step: (seconds) => { for (let t = 0; t < seconds; t += 0.05) Companion.prototype.updateFace.call(c, 0.05); } };
    };
    const happy = make({ mood: { value: 0.95 } });
    happy.step(1);
    expect(happy.laid.at(-1).curve).toBeGreaterThan(0.3);
    const flinching = make({ reaction: { type: 'flinch', t: 0.3 } });
    flinching.step(0.3);
    expect(flinching.c.expression.want.over.pose).toBe('grimace');
    expect(flinching.laid.at(-1).teeth).toBeGreaterThan(0.5);
    const laughing = make({ laughLeft: 2 });
    laughing.step(1);
    expect(laughing.laid.at(-1).open).toBeGreaterThan(0.9);
    expect(laughing.laid.at(-1).headBack).toBeGreaterThan(0.9);
    // Talking (#178): her lips part with her voice's loudness, shut again when it stops, and stay shut under a helmet.
    let level = 0.13;
    const voice = { loudness: () => level };
    const talking = make({ voice });
    talking.step(0.2);
    expect(talking.laid.at(-1).open).toBeGreaterThan(0.3);
    level = 0;
    talking.step(0.4);
    expect(talking.laid.at(-1).open).toBeLessThan(0.01);
    level = 0.2;
    const helmeted = make({ voice, rig: { underHelmet: true } });
    helmeted.step(0.5);
    expect(helmeted.laid.at(-1).open).toBe(0);
  });
});
