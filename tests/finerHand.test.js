import { describe, it, expect, beforeAll } from 'vitest';
import { splitBody } from '../src/npc/smoothBody.js';
import { handTriangles } from '../src/npc/fingerGrooves.js';
import { grooveHands } from '../src/npc/figure.js';

// A finer hand (#1674): her hands split once more before the grooves are cut, the seam at her wrist shared with the coarser arm.

/** A closed tube down -y, flat shaded (each triangle its own corners): forearm (bone 1) above y -0.1, hand (5), then fingers (7). */
function arm() {
  const sides = 8;
  const ys = [0, -0.05, -0.1, -0.15, -0.2, -0.25, -0.3];
  const bone = (y) => (y > -0.1 + 1e-9 ? 1 : y > -0.15 + 1e-9 ? 5 : 7);
  const ring = (y) => Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * Math.PI * 2) * 0.04, y, Math.sin((i / sides) * Math.PI * 2) * 0.02]);
  const tris = [];
  for (let r = 0; r < ys.length - 1; r++) {
    const a = ring(ys[r]);
    const b = ring(ys[r + 1]);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      tris.push([a[i], a[j], b[i]], [a[j], b[j], b[i]]);
    }
  }
  const top = ring(ys[0]);
  const end = ring(ys[ys.length - 1]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tris.push([[0, ys[0], 0], top[j], top[i]], [[0, ys[ys.length - 1], 0], end[i], end[j]]);
  }
  const corners = tris.flat();
  const skinIndex = new Uint16Array(corners.length * 4);
  const skinWeight = new Float32Array(corners.length * 4);
  corners.forEach((p, i) => {
    skinIndex[i * 4] = bone(p[1]);
    skinWeight[i * 4] = 1;
  });
  return {
    positions: Float32Array.from(corners.flat()),
    uvs: new Float32Array(corners.length * 2),
    skinIndex,
    skinWeight,
    index: corners.map((_, i) => i),
    smooth: Float32Array.from(corners, (p) => (p[1] > -0.05 ? 1 : 0)),
  };
}

/** How many triangles have every corner on the finger bone. */
const fingerTris = (m) => {
  let n = 0;
  for (let t = 0; t < m.index.length / 3; t++) if ([0, 1, 2].every((j) => m.skinIndex[m.index[t * 3 + j] * 4] === 7 && m.skinWeight[m.index[t * 3 + j] * 4] > 0.99)) n++;
  return n;
};

/** Each edge between welded points, with how many triangles use it. A closed mesh with no crack uses every edge exactly twice. */
function edgeUses(m) {
  const key = (i) => [0, 1, 2].map((k) => Math.round(m.positions[i * 3 + k] * 1e5)).join(',');
  const uses = new Map();
  for (let t = 0; t < m.index.length / 3; t++) {
    for (let j = 0; j < 3; j++) {
      const a = key(m.index[t * 3 + j]);
      const b = key(m.index[t * 3 + ((j + 1) % 3)]);
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      uses.set(k, (uses.get(k) ?? 0) + 1);
    }
  }
  return uses;
}

describe('a finer hand', () => {
  const once = splitBody(arm());
  const hands = handTriangles(once.skinIndex, once.skinWeight, once.index, new Set([5, 7]));
  const twice = splitBody(once, { only: (t) => hands[t] === 1 });

  it('picks the hand and finger triangles, not the forearm', () => {
    const picked = [...hands].filter(Boolean).length;
    expect(picked).toBeGreaterThan(0);
    expect(picked).toBeLessThan(hands.length);
    for (let t = 0; t < hands.length; t++) {
      const up = [0, 1, 2].every((j) => once.positions[once.index[t * 3 + j] * 3 + 1] > -0.075);
      if (up) expect(hands[t], `triangle ${t}`).toBe(0);
    }
  });

  it('gives the finger block at least four times the triangles it had', () => {
    expect(fingerTris(once)).toBeGreaterThan(0);
    expect(fingerTris(twice)).toBeGreaterThanOrEqual(fingerTris(once) * 4);
  });

  it('leaves the forearm away from the wrist as it was', () => {
    const top = (m) => Array.from({ length: m.index.length / 3 }, (_, t) => t).filter((t) => [0, 1, 2].every((j) => m.positions[m.index[t * 3 + j] * 3 + 1] > -0.03)).length;
    expect(top(twice)).toBe(top(once));
  });

  it('shares every point on the wrist seam, so nothing cracks', () => {
    for (const m of [once, twice]) for (const [k, n] of edgeUses(m)) expect(n, k).toBe(2);
  });

  it('carries each corner\'s shading smoothness along', () => {
    expect(twice.smooth).toHaveLength(twice.index.length);
    expect([...twice.smooth].every((s) => s >= 0 && s <= 1)).toBe(true);
  });
});

describe('a finer hand on her model', () => {
  let girl;
  beforeAll(async () => {
    const { buildAllGirls } = await import('./helpers/girlModels.js');
    [girl] = await buildAllGirls({ only: 'amy' });
  }, 60000);

  const body = () => {
    let mesh;
    girl.rig.root.traverse((o) => {
      if (o.isSkinnedMesh && o.geometry.userData.coarse) mesh = o;
    });
    return mesh;
  };
  /** Triangles with every corner skinned at least half to her left or right finger chain. */
  const fingerBlock = (skinIndex, skinWeight, index, bones) => {
    const owned = (c) => [0, 1, 2, 3].reduce((w, k) => w + (bones.has(skinIndex[c * 4 + k]) ? skinWeight[c * 4 + k] : 0), 0) >= 0.5;
    let n = 0;
    for (let t = 0; t < index.length / 3; t++) if (owned(index[t * 3]) && owned(index[t * 3 + 1]) && owned(index[t * 3 + 2])) n++;
    return n;
  };

  it('has at least four times the triangles in each finger block that one split gave it', () => {
    const mesh = body();
    const geo = mesh.geometry;
    const once = splitBody(geo.userData.coarse, { rounded: (t) => geo.userData.coarse.rounded[t] === 1 });
    for (const side of ['Left', 'Right']) {
      const bones = new Set(mesh.skeleton.bones.map((b, i) => (b.name.startsWith(`${side}HandIndex`) ? i : -1)).filter((i) => i >= 0));
      const was = fingerBlock(once.skinIndex, once.skinWeight, once.index, bones);
      const now = fingerBlock(geo.attributes.skinIndex.array, geo.attributes.skinWeight.array, geo.index.array, bones);
      expect(was, side).toBeGreaterThan(50);
      expect(now, side).toBeGreaterThanOrEqual(was * 4);
    }
  });

  it('has no open edge on her hands or where they meet her wrists', () => {
    const mesh = body();
    const geo = mesh.geometry;
    const hand = new Set(mesh.skeleton.bones.map((b, i) => (/^(Left|Right)Hand/.test(b.name) ? i : -1)).filter((i) => i >= 0));
    const near = (c) => [0, 1, 2, 3].some((k) => hand.has(geo.attributes.skinIndex.array[c * 4 + k]) && geo.attributes.skinWeight.array[c * 4 + k] > 0);
    const m = { positions: geo.attributes.position.array, index: geo.index.array };
    const open = [];
    const keyOf = (c) => [0, 1, 2].map((k) => Math.round(m.positions[c * 3 + k] * 1e7)).join(',');
    const uses = new Map();
    for (let t = 0; t < m.index.length / 3; t++) {
      for (let j = 0; j < 3; j++) {
        const a = m.index[t * 3 + j];
        const b = m.index[t * 3 + ((j + 1) % 3)];
        const [ka, kb] = [keyOf(a), keyOf(b)];
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const u = uses.get(k) ?? { n: 0, hand: false };
        u.n++;
        u.hand ||= near(a) || near(b);
        uses.set(k, u);
      }
    }
    for (const [k, u] of uses) if (u.hand && u.n !== 2) open.push(k);
    expect(open).toEqual([]);
  });

  it('cuts the grooves in a frame on her fingers, in the same space as her points', () => {
    const mesh = body();
    const pos = mesh.geometry.attributes.position.array;
    const hands = grooveHands(mesh);
    expect(hands).toHaveLength(2);
    for (const { bones, frame } of hands) {
      // Every point of the finger block lies within a hand's length of the knuckle the frame starts at, along the fingers rather
      // than through them (#198's frame was read through bindMatrixInverse, a thirtieth the size and a quarter turn out).
      const si = mesh.geometry.attributes.skinIndex.array;
      let far = 0;
      let along = 0;
      let through = 0;
      for (let i = 0; i < pos.length / 3; i++) {
        if (!bones.has(si[i * 4])) continue;
        const d = [0, 1, 2].map((k) => pos[i * 3 + k] - frame.origin[k]);
        far = Math.max(far, Math.hypot(...d));
        along = Math.max(along, Math.abs(d[0] * frame.along[0] + d[1] * frame.along[1] + d[2] * frame.along[2]));
        through = Math.max(through, Math.abs(d[0] * frame.through[0] + d[1] * frame.through[1] + d[2] * frame.through[2]));
      }
      expect(far).toBeLessThan(0.01);
      expect(along).toBeGreaterThan(through * 2);
    }
  });
});
