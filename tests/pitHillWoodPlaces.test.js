import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { oldGorseGeometry } from './helpers/oldGorse.js';
import { GORSE_GEOMETRY_DRAWS, GORSE_HALF, gorseRadius, hillWoodDeal, gorseSpots } from '../src/world/hillPlaces.ts';
import { skipDraws } from '../src/world/lanePlaces.ts';
import { GATEPOST_HALF } from '../src/world/fieldLandmarks.ts';
import { GRITSTONE_POST } from '../src/world/kits/gates.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { hedgeReach } from './helpers/hedgeModels.js';
import { builtColliders, buildOne, heights, fields as helperFields } from './helpers/pitHillWood.js';
import { pitSiteDeal, PIT_DRAWS, RELIC_GROWTH_DRAWS, FENCE_STRANDS, EXCAVATOR_BOXES } from '../src/world/pitPlaces.ts';
import { OLD_VERGE_DRAWS } from '../src/world/laneVerge.ts';
import { skipDraws as skip } from '../src/world/propStreams.ts';
import { tussockModel, reedModel, rushModel, sedgeModel, birchModel } from '../src/world/kits/nature.ts';
import { timberTexture } from '../src/world/kits/timber.ts';
import { rustTexture } from '../src/world/quarryTextures.ts';
import { wireFenceMaterials, WIRE_FENCE } from '../src/world/kits/fencing.ts';
import { buildContainer, containerMaterials } from '../src/world/containerModel.ts';
import { plantMaterials } from '../src/world/screeningPlantModel.ts';
import { cabinMaterials } from '../src/world/siteCabinModel.ts';
import { buildExcavator, excavatorMaterials } from '../src/world/excavatorModel.ts';
import { debrisMaterials } from '../src/world/quarryDebris.ts';

// The pit's, the hill's, the wood's and the landmarks' places (#1229): pure, and dealt from each builder's stream as its builder deals them, so the
// placement list has the very things the builders stand, not ones like them.

const fields = createFields(LAYOUT);
const things = farmPlacements(LAYOUT, { reach: hedgeReach() });
const round = (list) => list.map((t) => [t.x, t.z].map((v) => v.toFixed(4)).join(','));
/** A stream that counts what it hands out. */
function counted(random) {
  const r = () => (r.n++, random());
  r.n = 0;
  return r;
}

describe("the pit's, the hill's, the wood's and the landmarks' places (#1229)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are worked out with no Three.js', () => {
    for (const f of ['src/world/hillPlaces.ts', 'src/world/woodPlaces.ts', 'src/world/fieldLandmarks.ts', 'src/world/climbCourse.ts', 'src/world/riverPlaces.ts', 'src/world/pitPlaces.ts']) {
      const imports = [...readSource(f).matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
      expect(imports.filter((p) => p === 'three' || p.startsWith('three/')), f).toEqual([]);
    }
  });

  it("deals the gorse after the GORSE_GEOMETRY_DRAWS numbers its clump's shape draws", () => {
    const r = counted(streamFor('gorse count'));
    oldGorseGeometry(r);
    expect(r.n).toBe(GORSE_GEOMETRY_DRAWS);
  });

  it("lists the hill wood's oaks and the gorse buildHill stands, each where its collider is, the gorse by the most it can reach", () => {
    const random = streamFor('buildHill');
    const wood = hillWoodDeal(LAYOUT.hill.wood, fields.hill.pasture, LAYOUT.hill.hedgeOaks, random);
    const gorse = gorseSpots(fields.hill, skipDraws(random, GORSE_GEOMETRY_DRAWS));
    const built = builtColliders('buildHill');
    const by = (f) => built.filter((k) => k.by === f);
    expect(round(wood.oaks)).toEqual(round(by('buildWood')));
    expect(round(gorse)).toEqual(round(by('buildGorse')));
    expect(gorse).toHaveLength(248); // 260 dealt, less the twelve on the footpath and the trough's place (#2138)
    for (const [g, k] of gorse.map((g, i) => [g, by('buildGorse')[i]])) {
      expect(gorseRadius(g) - k.r).toBeGreaterThanOrEqual(0);
      expect(gorseRadius(g) - k.r).toBeLessThan(2e-4);
    }
    expect(round(things.filter((t) => t.name === 'a gorse clump on the hill'))).toEqual(round(gorse));
  });

  it('carries every gorse collider down to the ground all round its rim, so nothing goes in under it on the downhill side, its top where it was', () => {
    const clumps = buildOne('buildHill').made.filter((d) => d.by.startsWith('buildGorse'));
    expect(clumps).toHaveLength(248);
    const over = []; // how far each one's foot is over the lowest ground at its rim
    for (const { args: [half, r], at: [x, y, z] } of clumps) {
      const rim = Array.from({ length: 72 }, (_, k) => heights.heightAt(x + Math.cos((k / 36) * Math.PI) * r, z + Math.sin((k / 36) * Math.PI) * r));
      over.push(y - half - Math.min(...rim, heights.heightAt(x, z)));
    }
    expect(Math.max(...over)).toBeLessThanOrEqual(0); // (0.27 to 1.64 m over it before, a median 0.84)
    expect(Math.min(...over)).toBeGreaterThan(-0.1); // and no deeper than it need be
  });

  it("holds GORSE_HALF to the clump's shape the hill's stream draws, rounded up a tenth of a millimetre", () => {
    const random = streamFor('buildHill');
    hillWoodDeal(LAYOUT.hill.wood, fields.hill.pasture, LAYOUT.hill.hedgeOaks, random);
    const geo = oldGorseGeometry(random);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    for (const [half, got] of [[GORSE_HALF.x, (max.x - min.x) / 2], [GORSE_HALF.z, (max.z - min.z) / 2]]) {
      expect(half - got).toBeGreaterThanOrEqual(0);
      expect(half - got).toBeLessThan(1e-4);
    }
  });

  it("counts the pit's stream up to buildSite's deal as PIT_DRAWS.beforeSite has it", () => {
    const random = streamFor('buildQuarry');
    let n = 0;
    let before = null;
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 60;
    try {
      buildOne('buildQuarry', () => {
        if (before === null && new Error().stack.includes('pitSiteDeal')) before = n;
        n++;
        return random();
      });
    } finally {
      Error.stackTraceLimit = limit;
    }
    expect(before, 'the old plant\'s, the scrub\'s and the boulders\' draws: PIT_DRAWS.beforeSite').toBe(PIT_DRAWS.beforeSite);
  });

  it('skips the draws each of buildSite\'s makings takes, by PIT_DRAWS', () => {
    const r = counted(skipDraws(streamFor('buildQuarry'), PIT_DRAWS.beforeSite));
    const wear = streamFor('pitRelicWear');
    const got = {};
    const count = (k, make) => {
      const n0 = r.n;
      const made = make();
      got[k] = r.n - n0;
      return made;
    };
    pitSiteDeal(helperFields.quarry, (x, z) => heights.heightAt(x, z), r, {
      site: () => count('site', () => [timberTexture(r, 'bare', [118, 98, 74]), rustTexture(r), rustTexture(r, '#5b3a2a'), wireFenceMaterials(r)]),
      container: () => {
        const m = count('container', () => containerMaterials(r, wear));
        const n0 = r.n;
        const { nearSide } = buildContainer(m, r);
        got.containerDents = r.n - n0 - 1;
        return nearSide;
      },
      plant: () => count('plant', () => plantMaterials(r, wear)),
      cabin: () => count('cabin', () => cabinMaterials(r, wear)),
      excavator: () => count('excavator', () => excavatorMaterials(r, wear)),
      debris: () => count('debris', () => debrisMaterials(r, wear)),
    });
    const { beforeSite, ...each } = PIT_DRAWS;
    expect(beforeSite).toBeGreaterThan(0);
    expect(got).toEqual(each);
  });

  it("skips the draws buildPitGrowth's plants take before the relics' weeds, by RELIC_GROWTH_DRAWS", () => {
    const grow = counted(streamFor('pitRelicGrowth'));
    skip(grow, OLD_VERGE_DRAWS); // the verge's plants' draws, still taken where the pit's weeds came from the kit (#1422)
    tussockModel(grow, { height: 0.42, blades: 26 });
    reedModel(grow, { height: 1.55, blades: 14, seeds: 0.5, dead: 2 });
    rushModel(grow);
    sedgeModel(grow);
    birchModel(grow, { height: 1, branches: 4 });
    expect(grow.n).toBe(RELIC_GROWTH_DRAWS);
  });

  it("lists the birch through the container's sleepers where buildPitGrowth stands it, so the relics' growth is dealt as it is drawn", () => {
    const birch = buildOne('buildQuarry').scene.getObjectByName('containerBirch');
    const listed = things.filter((t) => t.name === "the birch through the container's sleepers");
    expect(listed).toHaveLength(1);
    expect(round(listed)).toEqual(round([{ x: birch.position.x, z: birch.position.z }]));
  });

  it("holds the old gateposts' listed posts to the gritstone post's size", () => {
    expect(GATEPOST_HALF).toBe(GRITSTONE_POST.half);
  });

  it("holds the pit's fence strands and the excavator's colliders to the kit's and the model's", () => {
    expect(FENCE_STRANDS).toBe(WIRE_FENCE.strands.length);
    const r = streamFor('excavator boxes');
    const { boxes } = buildExcavator(excavatorMaterials(r, r));
    expect(boxes).toHaveLength(EXCAVATOR_BOXES.length);
    boxes.forEach(([x, , z, hx, , hz], i) => [x, z, hx, hz].forEach((v, k) => expect(EXCAVATOR_BOXES[i][k]).toBeCloseTo(v, 4)));
  });
});
