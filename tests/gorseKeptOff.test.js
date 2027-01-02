import { describe, it, expect } from 'vitest';
import { readSource } from '../tools/sourceFiles.mjs';
import { LAYOUT } from '../src/world/layout.ts';
import { ROUTE_HALF, SPOT_RADIUS, farmPlacements, toPlan } from '../src/world/farmPlacement.ts';
import { GORSE_KEPT_OFF, createHill } from '../src/world/hill.ts';
import { skipDraws } from '../src/world/lanePlaces.ts';
import { GORSE_GEOMETRY_DRAWS, gorseRadius, gorseSpots, hillWoodDeal } from '../src/world/hillPlaces.ts';
import { streamFor } from '../src/world/propStreams.ts';

// The hill's gorse keeps off the public footpath and the trough's place (#2138): a clump dealt there is left out after its draws, so the rest stand
// where they stood.

const { footpath, troughs } = LAYOUT.reserved;
const clumps = farmPlacements(LAYOUT, {}).filter((t) => t.name === 'a gorse clump on the hill');

/** m from (x, z) to the nearest of a line's stretches. */
const toLine = (pts, x, z) => Math.min(...pts.slice(1).map(([bx, bz], i) => {
  const [ax, az] = pts[i];
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - k * (bx - ax), z - az - k * (bz - az));
}));

/** A point every half metre along a line. */
const along = (pts) => pts.slice(1).flatMap(([bx, bz], i) => {
  const [ax, az] = pts[i];
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  return Array.from({ length: n + 1 }, (_, k) => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
});

/** The gorse as the hill's own stream deals it, for a hill with this said of what its clumps keep off. */
function dealt(hill) {
  const random = streamFor('buildHill');
  hillWoodDeal(LAYOUT.hill.wood, hill.pasture, LAYOUT.hill.hedgeOaks, random);
  const spots = gorseSpots(hill, skipDraws(random, GORSE_GEOMETRY_DRAWS));
  return { spots, next: random() };
}

describe("the hill's gorse keeps off the footpath and the trough's place (#2138)", () => {
  const hill = createHill(LAYOUT);
  const all = dealt({ ...hill, gorseKeptOff: () => false }); // as it was dealt before
  const kept = dealt(hill);

  it("has no clump's collider on either, with the margin to spare", () => {
    expect(clumps.length).toBe(kept.spots.length);
    const reach = [];
    for (const g of kept.spots) {
      const r = gorseRadius(g);
      if (footpath.some((line) => toLine(line, g.x, g.z) < r + ROUTE_HALF + GORSE_KEPT_OFF.margin)) reach.push(`the footpath at plan (${toPlan(g.x, g.z)})`);
      if (troughs.some((t) => Math.hypot(g.x - t.at[0], g.z - t.at[1]) < r + SPOT_RADIUS + GORSE_KEPT_OFF.margin)) reach.push(`the trough at plan (${toPlan(g.x, g.z)})`);
    }
    expect(reach).toEqual([]);
  });

  it('leaves no dark gorse ground painted on them either, and still paints it under the gorse elsewhere', () => {
    const paint = readSource('src/world/groundTexture.ts');
    expect(paint).toContain('hill.gorseGroundAt(x + 0.5, z + 0.5)');
    expect(paint).not.toContain('gorseAt(');
    const on = [];
    let was = 0;
    for (const line of footpath) for (const [ax, az] of along(line)) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (hill.gorseAt(ax + dx, az + dz) > 0.3) was++;
      if (hill.gorseGroundAt(ax + dx, az + dz)) on.push([ax + dx, az + dz]);
    }
    expect(was).toBeGreaterThan(0); // the path does cross where gorse grows
    expect(on).toEqual([]);
    expect(kept.spots.filter((g) => hill.gorseGroundAt(g.x, g.z)).length).toBeGreaterThan(180);
  });

  it('keeps the same widths clear as the placement rules do', () => {
    expect(GORSE_KEPT_OFF.route).toBe(ROUTE_HALF);
    expect(GORSE_KEPT_OFF.spot).toBe(SPOT_RADIUS);
  });

  it('leaves out the twelve that stood there and moves nothing else: the other 248 and the next number on the stream are as they were', () => {
    expect(all.spots).toHaveLength(260);
    expect(kept.spots).toHaveLength(248);
    const were = new Set(all.spots.map((g) => JSON.stringify(g)));
    expect(kept.spots.every((g) => were.has(JSON.stringify(g)))).toBe(true);
    expect(kept.next).toBe(all.next);
  });
});
