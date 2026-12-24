// The shape of the farm as questions the game asks of it: which field is this, how far to a hedge, what's ahead, the way round through the
// gateways. The fields are polygons with hedges along their edges (fieldPlan.js builds them from the layout); this is what each is, the hedges between them with
// their gateways, what the ground is (grass, stubble or tarmac) and a way round from one field to another through the gateways.
// The hill side (world/hill.js), Hollow Wood (world/woods.ts) and the Old Pit (world/quarry.ts) are fields too, reached by their gateways.
// Pure: built from the layout (layout.js), used by the terrain, the props, the tyres and the girls.

import { createHill } from './hill.ts';
import { createWoods } from './woods.ts';
import { createQuarry, type QuarryLayout } from './quarry.ts';
import { createOutbuildings, type OutbuildingsLayout } from './outbuildings.ts';
import { villageShape } from './village.ts';
import { roadNetwork, type RoadDef } from './roads.ts';
import { createBrook } from './brook.ts';
import { fieldPlan } from './fieldPlan.ts';
import { createFieldMap } from './fieldMap.ts';
import { clockwise, polygonBounds, polygonEdges, distanceToEdges } from './polygons.ts';
import type { Boundary, Edge, Gap, Gateway, PlanLayout, PlanPoint } from './fieldPlan.ts';
import type { FieldMap, Rect } from './fieldMap.ts';
import { slabAt } from './yardSlab.ts';
import type { Hill, HillData } from './hill.ts';
import type { Brook, BrookLayout } from './brook.ts';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** A stubble field's own settings (layout.stubbleFields): its crop, and the hollow North Field has. */
export interface StubbleField {
  crop?: string;
  hollow?: { x: number, z: number, rx: number, rz: number, depth: number } | null;
  rows?: string;
  tramlines?: number;
  ground?: string;
  density?: number; // how thick its stubble stands beside the others' (props.ts `buildStubble`)
  stalkHeight?: number[]; // m: the shortest and tallest stalk
  stalk?: number[][]; // the stalk's colour at its tip and at its foot, 0..1 each
  [k: string]: unknown;
}

/** What the fields read of the layout, and what they hand on to the hill, the brook and the rest. */
export type FieldsLayout = PlanLayout & BrookLayout & QuarryLayout & OutbuildingsLayout & {
  farmstead?: { slab?: Rect | null } | null,
  roads?: RoadDef[] | null,
  hill?: HillData | null,
  outline: PlanPoint[],
  road?: object | null,
  headlands: { width: number },
  stubbleFields?: Record<string, StubbleField> | null,
};

type At = (x: number, z: number) => number;

/** The shape of the farm as questions the game asks of it: see `createFields`. */
export interface Fields extends Pick<FieldMap, 'areas' | 'polygons' | 'kinds' | 'hedges' | 'areaOf' | 'hedgeDistance' | 'hedgeAhead' | 'hedgedAt' | 'route' | 'nextWaypoint' | 'inFarm' | 'clampToArea' | 'inGap'> {
  wearBounds: Rect;
  laneAt: At;
  farm: Rect;
  hill: Hill | null;
  brook: Brook | null;
  woods: ReturnType<typeof createWoods>;
  quarry: ReturnType<typeof createQuarry>;
  gates: Record<string, Gap>;
  outside: At;
  grass: Rect;
  boundaries: Boundary[];
  gateways: Gateway[];
  soakAt: At;
  stubbleField(area: string): StubbleField | null;
  stubbleFields: string[];
  tarmacAt: At;
  tarmacBoxes(): Rect[];
  stubbleAt: At;
  stoneAt: At;
  grassTrackAt: At;
  headlandAt(a: string, x: number, z: number): number;
  headlandWidth: number;
}

/**
 * The lie of the stubble fields: how far each lifts or drops the ground at (x, z), and how much of the wet it holds (0..1, 1 at the bottom of
 * a field's hollow, as North Field has).
 */
export function createFieldShape(layout: Pick<FieldsLayout, 'stubbleFields' | 'road'>): (x: number, z: number) => { lift: number, soak: number } {
  const sf = layout.stubbleFields;
  if (!sf || !layout.road) return () => ({ lift: 0, soak: 0 });
  const hollows = Object.values(sf).map((f) => f.hollow).filter((h) => !!h);
  return function shapeAt(x: number, z: number): { lift: number, soak: number } {
    let lift = 0;
    let soak = 0;
    for (const h of hollows) {
      const r = Math.hypot((x - h.x) / h.rx, (z - h.z) / h.rz);
      if (r < 1) {
        lift -= h.depth * (1 - smoothstep(0, 1, r));
        soak = Math.max(soak, 1 - smoothstep(0.3, 1, r));
      }
    }
    return { lift, soak };
  };
}

export function createFields(layout: FieldsLayout): Fields {
  // The farm's outer boundary, a polygon, whose bounding box is `farm` for what wants a box.
  const outline = clockwise(layout.outline);
  const farm = polygonBounds(outline);
  const road = layout.road;
  const hill = createHill(layout);
  const woods = createWoods(layout);
  const quarry = createQuarry(layout);
  const built = createOutbuildings(layout);
  const brook = createBrook(layout);
  const plan = fieldPlan(layout);
  const { gateways, gates } = plan;
  const roads = roadNetwork(layout);
  const { polygons, areas, kinds, hedges, areaOf, inGap, hedgeDistance, hedgedAt, hedgeAhead, route, nextWaypoint, inFarm, clampToArea, outsideFarm } = createFieldMap(plan, outline, { trackAt: roads.trackAt });
  const grass = areas.grass ?? farm;

  /**
   * 0..1 how much of (x, z) is tarmac or concrete: every road (world/roads.ts: the farm road and the hardstanding at its end, the public lane,
   * and the village's street with its pavements), the village's car park and forecourt, and the farmstead's concrete slab (#1404: tarmac's grip, no
   * wear and mud shed onto it as onto a road), with a soft edge a hand's width across.
   */
  const village = villageShape(layout);
  const slab = layout.farmstead?.slab ?? null;
  function tarmacAt(x: number, z: number): number {
    let t: number = roads.tarmacAt(x, z);
    if (village && t < 1) t = Math.max(t, village.tarmacAt(x, z));
    return slab && t < 1 ? Math.max(t, slabAt(slab, x, z)) : t;
  }

  /** Boxes that hold every place `tarmacAt` could be above 0: the roads' and the village's (roadWet.js builds the shine's mask only inside them). */
  const tarmacBoxes = (): Rect[] => [...roads.hardBoxes('tarmac'), ...(village ? village.tarmacBoxes() : []), ...(slab ? [{ minX: slab.minX - 0.1, maxX: slab.maxX + 0.1, minZ: slab.minZ - 0.1, maxZ: slab.maxZ + 0.1 }] : [])];

  // The headland (#689): a strip of grass this wide inside every arable field's own edge, where the crop never grows.
  const headlandWidth = layout.headlands.width;
  const arableEdges: Record<string, Edge[]> = {};
  /** 0..1 how much of (x, z) is headland of the arable field `a`: grass, with a soft inner edge a metre across. */
  function headlandAt(a: string, x: number, z: number): number {
    if (!headlandWidth) return 0;
    const edges = (arableEdges[a] ??= polygonEdges(polygons[a]));
    return 1 - smoothstep(headlandWidth - 0.5, headlandWidth + 0.5, distanceToEdges(edges, x, z));
  }

  /** 0..1 how much of (x, z) is stubble: every arable field (today's two either side of the road), up to the tarmac, the headland and the tracks, and not under the buildings out there. */
  function stubbleAt(x: number, z: number): number {
    if (!road) return 0;
    const a = areaOf(x, z);
    if (kinds[a] !== 'arable' || built.builtAt(x, z)) return 0;
    return (1 - tarmacAt(x, z)) * (1 - headlandAt(a, x, z)) * (1 - roads.trackAt(x, z));
  }

  /** 0..1 how loose the ground is here, as the gravel pit's is: the pit's own and the stone tracks', which are compacted, so less (`stoneLoose`, surfaces.ts). */
  const stoneAt = (x: number, z: number): number => (slab ? roads.stoneAt(x, z) * (1 - slabAt(slab, x, z)) : roads.stoneAt(x, z)); // a track run onto the slab is concrete there

  const shape = createFieldShape(layout);

  /** 0..1 how much of the wet the ground holds here (the north field's hollow), for the wear's bogs. */
  function soakAt(x: number, z: number): number {
    return shape(x, z).soak;
  }

  /** The stubble field's own settings (layout.stubbleFields) for a field ('north' or 'south' today), and the fields that have them, in order. */
  const stubbleField = (area: string): StubbleField | null => layout.stubbleFields?.[area] ?? null;
  const stubbleFields = Object.keys(layout.stubbleFields ?? {}).filter((k) => areas[k]);

  /** Metres (x, z) is outside the farm and the hill's hedges: how far into the neighbours' farmland (0 inside). */
  function outsideAll(x: number, z: number): number {
    let d = outsideFarm(x, z);
    if (hill) d = Math.min(d, hill.outside(x, z));
    if (woods) d = Math.min(d, woods.outside(x, z));
    if (quarry) d = Math.min(d, quarry.outside(x, z));
    return d;
  }

  // The ground tyres wear: the farm and, through the south gate, the lane, the fields beside it and the pasture.
  const wearBounds = hill
    ? { minX: Math.min(farm.minX, hill.pasture.minX, hill.west?.minX ?? Infinity), maxX: Math.max(farm.maxX, hill.pasture.maxX), minZ: farm.minZ, maxZ: Math.max(farm.maxZ, hill.pasture.maxZ) }
    : farm;
  /** 0..1 how much of the ground at (x, z) is the green lane's own, which ruts deeper and dries slower than a field (groundWear.js). */
  const laneAt = (x: number, z: number): number => {
    // The grass boundary track ruts like the green lane (#689): everyone rides the same two lines.
    const track = roads.grassTrackAt(x, z);
    if (!hill || z < hill.laneRect.minZ || z > hill.laneRect.maxZ) return track;
    return Math.max(track, 1 - smoothstep(hill.lane.halfWidth, hill.lane.halfWidth + 1.5, Math.abs(x - hill.lane.x)));
  };
  return { wearBounds, laneAt, farm, hill, brook, woods, quarry, gates, outside: outsideAll, grass, areas, polygons, kinds, boundaries: plan.boundaries, hedges, gateways, soakAt, stubbleField, stubbleFields, areaOf, hedgeDistance, hedgeAhead, hedgedAt, tarmacAt, tarmacBoxes, stubbleAt, stoneAt, grassTrackAt: roads.grassTrackAt, headlandAt, headlandWidth, route, nextWaypoint, inFarm, clampToArea, inGap };
}
