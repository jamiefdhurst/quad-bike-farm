// Grooves between her fingers (#198, folded in from #176). Her model's hand is a mitten: a thumb and one block for the four fingers,
// skinned to one index chain of bones. Once her triangles are split (smoothBody.js) the block has points enough to cut three shallow
// grooves along its back and its palm, where the gaps between four fingers would be, so it reads as a hand with fingers. Only points
// skinned mostly to the finger chain move, and only across the block's thickness, so its outline is the same, and they stay skinned
// as they were, so the grooves bend with the chain when she closes her hand. Pure: plain arrays in, plain arrays out.
//
// Split once, the finger block had only about 165 triangles, too few for the grooves to show, so her hands are split once more first
// (`handTriangles` picks them for smoothBody.js's `only`, #1674).

export const FINGER_GROOVES = {
  depth: 0.45, // how far in a groove goes, as a fraction of the block's half-thickness at that point (0.32 was too faint, #1674)
  width: 0.07, // how wide a groove is (its spread), as a fraction of the block's width
  owned: 0.5, // the share of a point's skin on the finger chain for it to count as finger
};

/** A point or a direction, [x, y, z]. */
type V3 = number[];

/** A hand's frame (handFrameFrom). */
export interface HandFrame { origin: V3, along: V3, across: V3, through: V3 }

const sub = (a: V3, b: V3) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * A hand's frame from its bones' places (each [x, y, z], in the mesh's own space): the wrist, the first and last finger joints and the
 * thumb's root. `side` is 1 for her left hand, -1 for her right. Returns { origin, along, across, through }: along the fingers, across
 * them (towards the thumb's side or away, it doesn't matter which) and through the hand (out of the palm).
 */
export function handFrameFrom({ wrist, knuckle, tip, thumb }: { wrist: V3, knuckle: V3, tip: V3, thumb: V3 }, side: number): HandFrame {
  const along = unit(sub(tip, knuckle));
  const t = sub(thumb, wrist);
  const tt = unit(sub(t, along.map((v) => v * dot(t, along))));
  const through = unit(side > 0 ? cross(along, tt) : cross(tt, along));
  return { origin: knuckle, along, across: unit(cross(along, through)), through };
}

/**
 * Which triangles are her hands', to split again before the grooves are cut: those with a corner skinned at least `owned` to a bone
 * in `bones` (a Set of skin indices: every bone of both hands). `skinIndex` and `skinWeight` are four per corner, `index` the triangles.
 */
export function handTriangles(
  skinIndex: ArrayLike<number>,
  skinWeight: ArrayLike<number>,
  index: ArrayLike<number>,
  bones: ReadonlySet<number>,
  owned = FINGER_GROOVES.owned,
): Uint8Array {
  const hand = (c: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (bones.has(skinIndex[c * 4 + k])) w += skinWeight[c * 4 + k];
    return w >= owned;
  };
  return Uint8Array.from({ length: index.length / 3 }, (_, t) => (hand(index[t * 3]) || hand(index[t * 3 + 1]) || hand(index[t * 3 + 2]) ? 1 : 0));
}

/** How deep the grooves are at `u`, 0 to 1, from where the point is across the block (0 one edge, 1 the other). */
export function grooveAt(u: number, width = FINGER_GROOVES.width): number {
  let d = 0;
  for (const g of [0.25, 0.5, 0.75]) d = Math.max(d, Math.exp(-(((u - g) / width) ** 2)));
  return d;
}

/**
 * Cuts the grooves into `positions` (a Float32Array of xyz, changed in place) for each hand in `hands`: { bones (the finger chain's skin
 * indices, a Set), frame (handFrameFrom) }. `skinIndex` and `skinWeight` are four per point. Returns how many points moved.
 */
export function cutFingerGrooves(
  positions: { [i: number]: number, length: number },
  skinIndex: ArrayLike<number>,
  skinWeight: ArrayLike<number>,
  hands: Iterable<{ bones: ReadonlySet<number>, frame: HandFrame }>,
  p: typeof FINGER_GROOVES = FINGER_GROOVES,
): number {
  let moved = 0;
  const count = positions.length / 3;
  for (const { bones, frame } of hands) {
    const pts: { i: number, s: number, u: number, v: number }[] = [];
    for (let i = 0; i < count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (bones.has(skinIndex[i * 4 + k])) w += skinWeight[i * 4 + k];
      if (w < p.owned) continue;
      const d = sub([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], frame.origin);
      pts.push({ i, s: dot(d, frame.along), u: dot(d, frame.across), v: dot(d, frame.through) });
    }
    if (pts.length < 8) continue;
    // The block's width across, and its middle and half-thickness through, in slices along it (it tapers to the tips).
    let lo = Infinity;
    let hi = -Infinity;
    let s0 = Infinity;
    let s1 = -Infinity;
    for (const q of pts) {
      lo = Math.min(lo, q.u);
      hi = Math.max(hi, q.u);
      s0 = Math.min(s0, q.s);
      s1 = Math.max(s1, q.s);
    }
    const slices = 6;
    const span = Math.max(1e-6, s1 - s0);
    const slice = (s: number) => Math.min(slices - 1, Math.floor(((s - s0) / span) * slices));
    const vlo: number[] = new Array(slices).fill(Infinity);
    const vhi: number[] = new Array(slices).fill(-Infinity);
    for (const q of pts) {
      const k = slice(q.s);
      vlo[k] = Math.min(vlo[k], q.v);
      vhi[k] = Math.max(vhi[k], q.v);
    }
    const wide = Math.max(1e-6, hi - lo);
    for (const q of pts) {
      const k = slice(q.s);
      const mid = (vlo[k] + vhi[k]) / 2;
      const half = (vhi[k] - vlo[k]) / 2;
      if (half <= 1e-6) continue;
      // How much of a face (back or palm) the point is on, rather than an edge of the block, and how deep the groove is there.
      const face = Math.min(1, Math.abs(q.v - mid) / half);
      const cut = p.depth * grooveAt((q.u - lo) / wide, p.width) * face * face;
      if (cut < 1e-4) continue;
      const dv = -(q.v - mid) * cut;
      positions[q.i * 3] += frame.through[0] * dv;
      positions[q.i * 3 + 1] += frame.through[1] * dv;
      positions[q.i * 3 + 2] += frame.through[2] * dv;
      moved++;
    }
  }
  return moved;
}
