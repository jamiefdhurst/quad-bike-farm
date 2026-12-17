// Where Bev's satchel strap lies on her (#1503): over the top of her left shoulder, down her front to the bag at her right hip and down her back to it,
// from where the strap touches her measured on her body (postieView.js `fitStrap`). Pure: points in, points out.

/** How far the strap stands off what it lies on (m): its own thickness and a little more, so it never sinks into her clothes. */
export const STRAP_OFF = 0.009;

/**
 * Bridges the strap across hollows: a strap pulled tight runs straight over the gap between two rises (between her breasts, the small of her back)
 * instead of following the skin down into it. `depths` are how far out the surface stands at each point along the strap (bigger is further out from
 * her); returns the depths the strap lies at, never inside the surface and never dipping between two higher points. The ends stay where they are.
 */
export function bridge(depths: number[]): number[] {
  const out = depths.slice();
  // The upper hull of the points: from each point, the strap runs to whichever later point keeps every point between under the line.
  const hull = [0];
  for (let i = 1; i < out.length; i++) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      // b is under the line from a to i: drop it.
      if ((out[b] - out[a]) * (i - a) <= (out[i] - out[a]) * (b - a)) hull.pop();
      else break;
    }
    hull.push(i);
  }
  for (let h = 1; h < hull.length; h++) {
    const a = hull[h - 1];
    const b = hull[h];
    for (let i = a + 1; i < b; i++) out[i] = out[a] + ((out[b] - out[a]) * (i - a)) / (b - a);
  }
  return out;
}

/**
 * The strap's two halves as points [x, y, z] in her own frame (x her left, y up, z her front): `top` the point on her shoulder both start from,
 * `front` and `back` the points where it touches her on the way down (from the shoulder to just above the bag, each [x, y, z] on her surface), `bag` the
 * top of the bag they both end on. Each half lies `STRAP_OFF` out from her and bridges her hollows; both start at `top` and end at `bag`.
 */
export function strapHalves({ top, front, back, bag }: { top: number[]; front: number[][]; back: number[][]; bag: number[] }): { front: number[][]; back: number[][] } {
  const lay = (touch: number[][], out: number): number[][] => {
    const depth = bridge(touch.map((p) => out * p[2]));
    return [top, ...touch.map((p, i) => [p[0], p[1], out * depth[i] + out * STRAP_OFF]), bag];
  };
  return { front: lay(front, 1), back: lay(back, -1) };
}

/** `n` points evenly along a line through `stops` ([x, y] each), by length: where to measure her for the strap. */
export function along(stops: number[][], n: number): number[][] {
  const lens = [0];
  for (let i = 1; i < stops.length; i++) lens.push(lens[i - 1] + Math.hypot(stops[i][0] - stops[i - 1][0], stops[i][1] - stops[i - 1][1]));
  const total = lens[lens.length - 1];
  const out: number[][] = [];
  for (let k = 1; k <= n; k++) {
    const d = (total * k) / (n + 1);
    let i = 1;
    while (i < lens.length - 1 && lens[i] < d) i++;
    const t = (d - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
    out.push([stops[i - 1][0] + (stops[i][0] - stops[i - 1][0]) * t, stops[i - 1][1] + (stops[i][1] - stops[i - 1][1]) * t]);
  }
  return out;
}
