// Height of the land at any (x, z). Pure function of the layout, used to build
// the physics heightfield, the visual mesh and to place props and the NPC.

import { DRIVE_RAMP, onDriveFill, outsideSlab, slabCrest, slabPlane } from './yardSlab.ts';

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Gentle rolling farmland. */
export function baseHeight(x: number, z: number): number {
  return (
    1.4 * Math.sin(x * 0.018 + 0.6) * Math.cos(z * 0.015 - 0.4) +
    0.8 * Math.sin((x + z) * 0.035 + 1.1) +
    0.35 * Math.sin(x * 0.09 + 2.0) * Math.sin(z * 0.075 + 0.7) +
    0.12 * Math.sin(x * 0.23 + z * 0.19)
  );
}

import { floorBlend } from './barn.ts';
import { createFieldShape } from './fields.ts';
import { createHill } from './hill.ts';
import { hutShape } from './hut.ts';
import { createWoods, type WoodsLayout } from './woods.ts';
import { createQuarry } from './quarry.ts';
import { createOutbuildings } from './outbuildings.ts';
import { createBrook } from './brook.ts';
import { villageShape, type VillageShapeLayout } from './village.ts';
import { roadNetwork } from './roads.ts';
import { createLaneGateways, gatewayWorn } from './laneGateways.ts';
import { createCattleGrid } from './cattleGrid.ts';
import { createLandform } from './landform.ts';
import { pondsOf, pondShape, pondSheetWater, type LandmarkPlace } from './fieldLandmarks.ts';
import { createMoor, laneEdgeAt, type MoorLayout } from './moor.ts';
import type { Track } from './track.ts';

/**
 * How far beyond its hedges the hill's ground fades into the land's lie, metres (#945). The first farm rose 22 m there, which held the hill's
 * edge (15.7 m above the lie) up and let 40 m do; the landform has no such rise, so the same fade was a 33 to 47 degree bank down to Back Lane.
 */
export const HILL_FADE_ON_LANDFORM = 160;
/** How far past a pond's own radius (in its radii) the ground is eased back to the lie, so the levelled bowl has a shoulder (#946). The ground there falls about 12 degrees, so a shorter one (1.7) made 25 degree banks (#1184). */
const PONDS_EASE_TO = 2.5;
/** m either side of a drive's middle that its ramp's fill can reach: its tarmac, its verge and a side of about 1 in 6.4 down 4 m of fill (yardSlab.ts). */
export const DRIVE_REACH = 35;

/** 0..1 how muddy the worn ground in Back Lane's gateways is at its barest, as the paddocks' gateways are (hill.ts `mudAt`). */
const GATEWAY_MUD = 0.6;

/** A bog in the layout: `track` of the way round the Home Loop, or where it is. */
type BogPlan = { track: number, radius: number } | { track?: undefined, x: number, z: number, radius: number };

/** What the ground reads of the layout: everything shaped into it, and its own yard, track, puddles and bogs. */
export type TerrainLayout = Parameters<typeof createFieldShape>[0] & Parameters<typeof createHill>[0] & WoodsLayout & Parameters<typeof createQuarry>[0]
  & Parameters<typeof createOutbuildings>[0] & Parameters<typeof createBrook>[0] & VillageShapeLayout & Parameters<typeof roadNetwork>[0]
  & Parameters<typeof hutShape>[0] & Parameters<typeof floorBlend>[0] & {
    yard: { x: number, z: number, radius: number },
    farmstead?: { slab?: { minX: number, maxX: number, minZ: number, maxZ: number } | null, yard?: { drain?: { x: number, z0: number, z1: number } } } | null,
    trackHalfWidth: number,
    trackDepth: number,
    puddleRadius: number,
    puddleDepth: number,
    puddles: number[],
    bogs?: BogPlan[] | null,
    bogDepth: number,
    landform?: number[][] | null,
    hill?: { stream?: { z: number, west?: { minX: number } | null } | null } | null,
    moor: MoorLayout,
    fieldLandmarks: LandmarkPlace[],
  };

/** What the ground reads of the Home Loop. */
export type TerrainTrack = Pick<Track, 'sample' | 'distanceTo'>;

/** The ground and what is shaped into it: see `createTerrainHeight`. */
export type TerrainHeight = ReturnType<typeof buildTerrainHeight>;

/** The ground at any (x, z), and the farm's shapes it was made from. `hillFade` is for a test to compare with the 40 m one (#1172). */
export function createTerrainHeight(layout: TerrainLayout, track: TerrainTrack, { hillFade }: { hillFade?: number | null } = {}): TerrainHeight {
  return buildTerrainHeight(layout, track, hillFade);
}

function buildTerrainHeight(layout: TerrainLayout, track: TerrainTrack, hillFade: number | null | undefined) {
  const { yard, trackHalfWidth, trackDepth, puddleRadius, puddleDepth } = layout;
  const fieldShape = createFieldShape(layout);
  const hill = createHill(layout);
  const woods = createWoods(layout);
  const quarry = createQuarry(layout);
  const outbuildings = createOutbuildings(layout);
  const brook = createBrook(layout);
  const village = villageShape(layout);
  const roads = roadNetwork(layout);
  const landform = layout.landform ? createLandform(layout.landform) : null; // the farm's lie (#813)
  /** The farm's rolling, on the land's lie where there is one: what a level piece (the yard, a road, a floor) is laid to. */
  const lie = landform ? (x: number, z: number): number => baseHeight(x, z) + landform(x) : baseHeight;
  const hut = hutShape(layout);
  // The Moor's outcrops and peat cuts (#713), clear of the lane and of the stream's line, which have their own shape.
  const stream = layout.hill?.stream;
  const backLane = layout.roads?.find((r) => r.id === 'backLane');
  const lanePts = backLane ? backLane.points.filter((p) => p[1] <= layout.moor.bounds.maxZ && p[1] >= layout.moor.bounds.minZ - 30) : [];
  const moor = createMoor(layout.moor, {
    laneEdge: (z: number): number => (lanePts.length > 1 ? laneEdgeAt(lanePts, z) : Infinity),
    keepClear: (x: number, z: number): boolean => !!roads.nearest(x, z, 9) || (!!stream && Math.abs(z - stream.z) < 12 && x > (stream.west?.minX ?? Infinity) - 10),
  });
  const ponds = pondsOf(layout).map((l) => pondShape(l)); // Far Field's pond dish (#815)
  let hutLevel: number | null = null; // the ground at the hut's middle as the land lies, found the first time it's needed
  let findingHutLevel = false;
  const yardHeight = lie(yard.x, yard.z);
  const puddles = layout.puddles.map((u) => track.sample(u));
  const bogs: Array<{ x: number, z: number, radius: number }> = (layout.bogs ?? []).map((b) => (b.track !== undefined ? { ...track.sample(b.track), radius: b.radius } : { ...b }));
  if (woods) bogs.push(...woods.bogs.map((b) => ({ ...b })));
  const trackReach = trackHalfWidth + 1.5;

  /** The ground as the land lies, before anything is built on it or cut into it. */
  function natural(x: number, z: number): number {
    let h = lie(x, z);

    // The green lane and the hill pasture have their own shape (world/hill.js), fading back into the lie beyond their hedges, and the wood its
    // own (world/woods.ts) in the same way. The gravel pit's is its own cut (quarry.groundAt, below).
    const fade = hillFade ?? (landform ? HILL_FADE_ON_LANDFORM : 40); // `hillFade` is for a test to compare with the 40 m one (#1172)
    const w = hill ? hill.weight(x, z, fade) : 0;
    const ww = woods ? woods.weight(x, z) : 0;
    // The land's lie (layout.landform) is already in `lie`, so there is no rise of its own beyond the hedges.
    if (hill && w > 0) h += w * hill.profile(x, z);
    if (hill && hill.westCut) h -= hill.westCut(x, z, fade); // the stream on west of the pasture's hedge to Back Lane's ford (#686)
    if (woods && ww > 0) h += ww * woods.profile(x, z);

    // The stubble fields' own lie: the north one's hollow, the south one's rise.
    h += fieldShape(x, z).lift;
    for (const pond of ponds) h -= pond.cut(x, z);
    if (moor) h += moor.reliefAt(x, z);
    return h;
  }

  // The river's surface only falls: it is cut deeper where the land along its line rises (brook.js).
  if (brook) brook.useGround((x: number): number => natural(x, brook.zAt(x)));

  // The farmstead's concrete slab (#1404), laid flat through the barn's floor at the yard's anchor with a fall along the drain to its gully, on a
  // shelf in the land with banks up and down to it (yardSlab.ts).
  const slabRect = layout.farmstead?.slab;
  const slab = slabRect ? slabPlane(slabRect, yard, yardHeight, layout.farmstead?.yard?.drain ?? { x: yard.x, z0: yard.z, z1: yard.z }) : null;
  // The drives: the levelled tarmac roads that start or end on it, each ramped down or up its bank at DRIVE_RAMP.
  const drives = slabRect ? (layout.roads ?? []).filter((r) => r.level && r.surface === 'tarmac' && r.points.some(([px, pz]) => outsideSlab(slabRect, px, pz) === 0)) : [];

  // The ground the gravel pit is cut into: the lie at its middle, the whole patch round it eased to it (quarry.groundAt).
  const quarryLevel = quarry ? natural(quarry.pit.x, quarry.pit.z) : 0;

  // The meadow's pond and the wood's, on the new farm's lie (#946): their water is a flat sheet at the ground's height at the middle, so each
  // bowl is dug into ground levelled to that, or the downhill shore drops away under the water and the uphill one stands over it.
  const pondBowls: Array<{ src: { pond: { x: number, z: number, rx: number, rz: number, depth: number }, pondCut: (x: number, z: number) => number }, level: number | null }> = [];
  if (landform) {
    if (hill?.pond) pondBowls.push({ src: { pond: hill.pond, pondCut: hill.pondCut }, level: null });
    if (woods?.pond) pondBowls.push({ src: { pond: woods.pond, pondCut: woods.pondCut }, level: null });
  }
  function pondLevelled(x: number, z: number, h: number): number {
    for (const b of pondBowls) {
      const { pond } = b.src;
      const r = Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
      if (r >= PONDS_EASE_TO) continue;
      b.level ??= natural(pond.x, pond.z) + pond.depth; // the ground at the middle as the land lies, before the bowl is cut
      const k = 1 - smoothstep(1, PONDS_EASE_TO, r);
      h += (b.level - (h + b.src.pondCut(x, z))) * k;
    }
    return h;
  }

  // The ground through Back Lane's gates (#1749), worked out from the land as it lies there with the lane laid across it and its ditch cut.
  const backLaneRoad = backLane ? roads.road('backLane') : null;
  const gateways = backLaneRoad ? createLaneGateways(backLaneRoad, (x, z) => {
    const h = natural(x, z);
    const laid = roads.levelAt(x, z, lie, natural);
    return (laid ? h + (laid.level - h) * laid.k : h) - roads.ditchAt(x, z);
  }) : null;
  const laneWorn = backLaneRoad ? gatewayWorn(backLaneRoad) : () => 0;
  const moorGate = roads.road('moorWay')?.samples[0]; // the gate in the pasture's wall, worn a little way either side (#1648)
  const wornAt = (x: number, z: number): number => Math.max(laneWorn(x, z), moorGate ? 1 - smoothstep(3, 6.5, Math.hypot(x - moorGate.x, z - moorGate.z)) : 0);

  function heightAt(x: number, z: number): number {
    let h = pondBowls.length ? pondLevelled(x, z, natural(x, z)) : natural(x, z);

    // The village's ground is laid to a plane along its road (world/village.ts), over the natural lie.
    if (village) {
      const w = village.areaWeight(x, z);
      if (w > 0) h += (village.planeAt(x, natural, z) - h) * w; // (z is read only on a farm whose village keeps the land's lie, where `w` is 0)
    }

    // Every levelled road is laid level across, following the lie of the land along its middle, with a shoulder each side (world/roads.ts): the
    // farm road, whose hardstanding at its end is flat.
    const laid = roads.levelAt(x, z, lie, natural);
    if (laid) h += (laid.level - h) * laid.k;
    h -= roads.ditchAt(x, z); // the ditch along the low side of Back Lane (#686)
    if (gateways?.near(x, z)) h = gateways.groundAt(x, z, h); // and the ground through each of its gates graded (#1749)

    // The yard: the farmstead's slab laid to its plane, its banks meeting the land beyond; on a farm with no slab, flattened round the barn.
    if (slab) {
      const before = h;
      h = slab.laid(x, z, h);
      // A levelled road up a bank (the drive) is laid level across again, at the bank's height along its middle, from the bank's crest out.
      if (h !== before) {
        const crest = slabCrest(slab.rect, x, z);
        const relaid = crest > 0 ? roads.levelAt(x, z, (cx: number, cz: number): number => slab.laid(cx, cz, lie(cx, cz)), (cx: number, cz: number): number => slab.laid(cx, cz, natural(cx, cz))) : null;
        if (relaid) h += (relaid.level - h) * relaid.k * crest;
      }
      // And a drive ramps down its bank gentler than the bank, on fill of its own that runs on down it until the ramp meets the land.
      if (drives.length && outsideSlab(slab.rect, x, z) > 0) {
        for (const d of drives) {
          const hit = roads.placeOn(d.id, x, z, DRIVE_REACH);
          if (!hit) continue;
          const g = lie(hit.at.x, hit.at.z);
          h = onDriveFill(slab.laid(hit.at.x, hit.at.z, g, DRIVE_RAMP), slab.laid(hit.at.x, hit.at.z, g), h, hit.d, d.halfWidth);
        }
      }
    }
    else {
      const yd = Math.hypot(x - yard.x, z - yard.z);
      h += (yardHeight - h) * (1 - smoothstep(yard.radius * 0.6, yard.radius, yd));
    }

    // And level under the barn, so its floor is flat.
    if (layout.barn) h += (yardHeight - h) * floorBlend(layout, x, z);

    // And under the Dutch barn and the field shed, to the lie of the land at their middles.
    const floor = outbuildings.floorAt(x, z, (fx: number, fz: number): number => lie(fx, fz) + fieldShape(fx, fz).lift);
    if (floor) h += (floor.level - h) * floor.k;

    // And under the village's buildings, its car park and the garage's forecourt.
    if (village) {
      const pad = village.floorAt(x, z, (fx: number, fz: number): number => village.planeAt(fx, natural, fz));
      if (pad) h += (pad.level - h) * pad.k;
      if (village.corner) h = village.corner.laid(x, z, h, (fx: number, fz: number): number => village.planeAt(fx, natural, fz)); // the garage and its forecourt, on a level of their own (#1520)
    }

    // And under the shepherd's hut on the hill, a terrace cut into the bank at the lie of the land at its middle.
    if (hut && !findingHutLevel) {
      const k = hut.levelK(x, z);
      if (k > 0) {
        if (hutLevel === null) {
          findingHutLevel = true;
          hutLevel = natural(hut.x, hut.z);
          findingHutLevel = false;
        }
        h += (hutLevel - h) * k;
      }
    }

    // The river's valley is level at the water's edge, to the ground at its middle, then the brook's channel is cut into it, and its banks get their hummocks (#999).
    if (brook) {
      const lk = brook.levelK(x, z);
      if (lk > 0) h += (natural(x, brook.zAt(x)) - h) * lk;
      h -= brook.cutAt(x, z);
      // The hummocks stay off a road or track: off what a road levelled, and off a track painted over the ground (the stone track to the farm bridge, the boundary track over the brook).
      const relief = brook.reliefAt(x, z);
      if (relief) h += relief * (laid ? 1 - laid.k : 1) * (1 - (roads.surfaceAt(x, z)?.t ?? 0));
    }

    // The gravel pit: its patch levelled, the bowl cut into it, the haul road down its wall, the pond and the heaps.
    if (quarry) h = quarry.groundAt(x, z, h, quarryLevel);

    // Dished dirt track with softened shoulders.
    const d = track.distanceTo(x, z, trackReach);
    if (d < trackReach) {
      const k = 1 - smoothstep(trackHalfWidth * 0.4, trackReach, d);
      h -= trackDepth * k;
    }

    // Bogs sit in a shallow dip.
    for (const b of bogs) {
      const bd = Math.hypot(x - b.x, z - b.z);
      if (bd < b.radius) h -= layout.bogDepth * (1 - smoothstep(b.radius * 0.3, b.radius, bd));
    }

    // Puddle hollows.
    for (const p of puddles) {
      const pd = Math.hypot(x - p.x, z - p.z);
      if (pd < puddleRadius) h -= puddleDepth * (1 - smoothstep(0, puddleRadius, pd)) ** 0.7;
    }
    return h;
  }

  /** 0..1, how deep a bog this is (1 in the middle of one). */
  function bogAt(x: number, z: number): number {
    let w = 0;
    for (const b of bogs) {
      const bd = Math.hypot(x - b.x, z - b.z);
      if (bd < b.radius) w = Math.max(w, 1 - smoothstep(b.radius * 0.35, b.radius * 0.9, bd));
    }
    return moor ? Math.max(w, moor.bogAt(x, z)) : w; // the Moor's wet flushes (#821)
  }

  /** 0..1, how muddy the surface is here (1 on the track centre, and in a bog). */
  function mudAt(x: number, z: number): number {
    const d = track.distanceTo(x, z, trackReach);
    return Math.max(1 - smoothstep(trackHalfWidth * 0.7, trackHalfWidth + 0.6, d), Math.min(1, bogAt(x, z) * 1.5), hill ? hill.mudAt(x, z) : 0, woods ? woods.mudAt(x, z) : 0, quarry ? quarry.mudAt(x, z) : 0, brook ? brook.mudAt(x, z) : 0, GATEWAY_MUD * wornAt(x, z));
  }

  const pondWaters = pondsOf(layout).map((l) => pondSheetWater(l, heightAt));

  /** The same for the water that is there whatever the weather: the river, the brook, the stream and the ponds. */
  function waterBodyAt(x: number, z: number): number {
    let w = Math.max(hill ? hill.waterAt(x, z) : 0, woods ? woods.waterAt(x, z) : 0, quarry ? quarry.waterAt(x, z) : 0, brook ? brook.waterAt(x, z) : 0);
    for (const waterAt of pondWaters) w = Math.max(w, waterAt(x, z)); // Far Field's pond is water too, as it is drawn (#248, #1686)
    return w;
  }

  /** 0..1, how much standing water there is here (1 in the middle of a puddle, or in the stream). */
  function puddleAt(x: number, z: number): number {
    let w = waterBodyAt(x, z);
    for (const p of puddles) {
      const pd = Math.hypot(x - p.x, z - p.z);
      if (pd < puddleRadius) w = Math.max(w, 1 - smoothstep(puddleRadius * 0.45, puddleRadius * 0.85, pd));
    }
    return w;
  }

  return { heightAt, naturalAt: natural, mudAt, gateWornAt: wornAt, puddleAt, waterBodyAt, bogAt, puddles, bogs, hill, woods, quarry, brook, moor, slab };
}

/**
 * The ground's holes (#1480): where none of the drawn ground is, as something is built down into it in its place (terrain.ts, and the tarmac layer
 * over the drive). Today, the drive's cattle grid's pit: its deck's rectangle and no more, the kerbs and sills standing over its edges and running down
 * to its floor (kits/ground.ts `cattleGridPieces`). `heightAt` is not cut there, so the heightfield, the wheels, the girls and anything stood on the
 * ground still find the deck's level over the pit, and nothing drops into it.
 */
export function groundHoles(layout: Parameters<typeof createCattleGrid>[0]): Array<{ minX: number, minZ: number, maxX: number, maxZ: number }> {
  const grid = createCattleGrid(layout);
  return grid ? [{ minX: grid.minX, minZ: grid.minZ, maxX: grid.maxX, maxZ: grid.maxZ }] : [];
}
