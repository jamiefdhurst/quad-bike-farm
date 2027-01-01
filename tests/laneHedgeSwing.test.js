import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, bayWidening } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { laneHedgeRuns, laneGaps } from '../src/world/laneHedges.ts';
import { layLaneHedge } from '../src/world/hedgeLay.ts';
import { LANE_HEDGE_HEIGHT } from '../src/world/backLaneProps.ts';
import { HEDGE_SOLID_HALF } from '../src/world/hedgeSolid.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { hedgeReach, glbModel, outline } from './helpers/hedgeModels.js';

// The hedge that swings out round each of Back Lane's passing places, on the live layout (#1751): no gap in it, no step in its top, and solid where it is drawn.

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const points = net.pointsAlong('backLane', { step: 1 });
const AROUND = 12; // m either side of a bay's middle that is looked at, past where anything swings out

/** How far along the road (x, z) is, and how far out on `side`, by the sample's own way near `about` m along. */
function onRoad(x, z, side, about) {
  let best = null;
  for (let i = Math.max(0, Math.floor(about) - 30); i < Math.min(points.length - 1, about + 30); i++) {
    const [a, b] = [points[i], points[i + 1]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const t = Math.min(len, Math.max(0, (x - a.x) * ux + (z - a.z) * uz));
    const d = Math.hypot(x - a.x - ux * t, z - a.z - uz * t);
    if (!best || d < best.d) best = { d, s: a.s + ((b.s - a.s) * t) / len, off: side * ((x - a.x) * uz - (z - a.z) * ux) };
  }
  return best;
}

describe('the hedge round a passing place (#1751)', () => {
  const reach = hedgeReach();
  const model = glbModel('hedge');
  const corners = outline(model.verts);
  const random = streamFor('buildBackLaneProps');
  const runs = laneHedgeRuns(road, laneGaps(road)).map((run) => ({ run, lay: layLaneHedge(road, run, { T: LAYOUT.hedgeThickness, H: LANE_HEDGE_HEIGHT, heightAt: heights.heightAt, random, blockReach: reach.block }) }));
  // The stretch of hedge round each bay that has one: its run, and from where to where on it.
  const rounds = road.bays.flatMap((b) => runs.filter(({ run }) => run.side === b.side && run.from < b.s && run.to > b.s).map(({ run, lay }) => ({ b, lay, from: Math.max(run.from + 2, b.s - AROUND), to: Math.min(run.to - 2, b.s + AROUND) })));
  /** A block's leaves in plan, as the model's own outline turned and sized as it is drawn. */
  const leaves = (k) => corners.map((v) => {
    const [x, z] = [(v[0] / model.size.x) * k.width, (v[2] / model.size.z) * k.width];
    return [k.x + Math.cos(k.spin) * x + Math.sin(k.spin) * z, k.z - Math.sin(k.spin) * x + Math.cos(k.spin) * z];
  });
  const inside = (poly, x, z) => {
    let sign = 0;
    return poly.every(([ax, az], i) => {
      const [bx, bz] = poly[(i + 1) % poly.length];
      const c = Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
      if (c && !sign) sign = c;
      return !c || c === sign;
    });
  };
  const inBox = (k, x, z) => {
    const [dx, dz] = [x - k.x, z - k.z];
    return Math.abs(dx * Math.cos(k.turn) - dz * Math.sin(k.turn)) <= k.hx && Math.abs(dx * Math.sin(k.turn) + dz * Math.cos(k.turn)) <= k.hz;
  };

  it('is there round every bay but those on the common, which has no hedge', () => {
    expect(rounds.length).toBe(road.bays.length - 2);
  });

  it('has no two neighbouring blocks whose leaves are apart, and no way through it for a 10 cm probe, drawn or solid', () => {
    for (const { b, lay, from, to } of rounds) {
      const polys = lay.blocks.filter((k) => k.s > from - 3 && k.s < to + 3).map(leaves);
      for (let s = from; s <= to; s += 0.02) {
        const { x, z } = lay.at(s);
        const at = `the bay at ${b.s} m, ${(s - b.s).toFixed(2)} m from its middle`;
        expect(polys.some((p) => inside(p, x, z)), `${at}: no leaves`).toBe(true); // closer than the probe is wide, and than any two blocks' leaves could be apart unseen
        for (const d of [-0.05, 0.05]) {
          const q = lay.at(s + d);
          expect(lay.colliders.some((k) => inBox(k, q.x, q.z)), `${at}: nothing solid`).toBe(true);
        }
      }
    }
  });

  it('is no further from one block to the next along its own line than on a straight', () => {
    for (const { run, lay } of runs) {
      for (let i = 1; i < lay.blocks.length; i++) {
        const [a, b] = [lay.blocks[i - 1], lay.blocks[i]];
        if (b.s - a.s > 1.6) continue; // one between them left out at the run's end, where its leaves would hang into the gateway (#1122, #1748)
        let len = 0;
        for (let k = 0, p = lay.at(a.s); k < 8; k++) {
          const q = lay.at(a.s + ((b.s - a.s) * (k + 1)) / 8);
          len += Math.hypot(q.x - p.x, q.z - p.z);
          p = q;
        }
        expect(len, `${a.s.toFixed(1)} to ${b.s.toFixed(1)} m on side ${run.side}`).toBeLessThan(1.71);
      }
    }
  });

  it('is solid along its own line: each collider within a hand of it, none over the bay or the ground laid level for it', () => {
    for (const { b, lay, from, to } of rounds) {
      for (const k of lay.colliders.filter((c) => c.s1 > from && c.s0 < to)) {
        const [ux, uz] = [Math.cos(k.turn), -Math.sin(k.turn)];
        for (let i = 0; i <= 8; i++) {
          const p = lay.at(k.s0 + ((k.s1 - k.s0) * i) / 8);
          const off = Math.abs((p.x - k.x) * uz - (p.z - k.z) * ux);
          expect(off, `the collider from ${k.s0.toFixed(1)} m round the bay at ${b.s} m`).toBeLessThan(0.25);
        }
        for (let i = 0; i <= 20; i++) {
          for (const side of [-1, 1]) {
            const t = -k.hx + (2 * k.hx * i) / 20;
            const q = onRoad(k.x + ux * t - uz * side * HEDGE_SOLID_HALF, k.z + uz * t + ux * side * HEDGE_SOLID_HALF, b.side, b.s);
            expect(q.off, `${q.s.toFixed(1)} m`).toBeGreaterThan(road.halfWidth + bayWidening(road, q.s, b.side) + 0.9); // clear of the tarmac by most of the 1.3 m it is on a straight
          }
        }
      }
    }
  });

  it('stands on ground that climbs or falls by no more than 0.6 m a metre along it, so its top has no step', () => {
    for (const { b, lay, from, to } of rounds) {
      const near = lay.blocks.filter((k) => k.s >= from && k.s <= to);
      for (let s = from; s < to; s += 0.5) {
        const [p, q] = [lay.at(s), lay.at(s + 0.5)];
        const slope = Math.abs(heights.heightAt(p.x, p.z) - heights.heightAt(q.x, q.z)) / Math.hypot(p.x - q.x, p.z - q.z);
        expect(slope, `the bay at ${b.s} m, ${(s - b.s).toFixed(1)} m from its middle`).toBeLessThan(0.6);
      }
      for (let i = 1; i < near.length; i++) {
        const [k, l] = [near[i - 1], near[i]];
        expect(Math.abs(k.y - l.y), `the bay at ${b.s} m, ${(l.s - b.s).toFixed(1)} m from its middle`).toBeLessThan(0.15 + 0.6 * Math.hypot(k.x - l.x, k.z - l.z));
        // And its top as it is drawn, whose blocks are dealt 0.8 to 1.25 of the hedge's height on every stretch: no more between two than that and the slope.
        const top = (m) => m.y + LANE_HEDGE_HEIGHT * m.tall;
        expect(Math.abs(top(k) - top(l)), `the top by the bay at ${b.s} m, ${(l.s - b.s).toFixed(1)} m from its middle`).toBeLessThan(0.15 + LANE_HEDGE_HEIGHT * 0.45 + 0.6 * Math.hypot(k.x - l.x, k.z - l.z));
      }
    }
  });
});
