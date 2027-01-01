import { describe, it, expect, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { createRiver } from '../src/world/river.ts';
import { Track } from '../src/world/track.ts';
import { createHost } from '../src/console/gameHost.ts';
import { SCENES } from '../src/debug/scenes.ts';
import { SETUPS } from '../src/debug/sceneSetups.ts';
import { DEFAULT_RIVER_WATCH_PARAMS } from '../src/npc/riverWatch.ts';
import { pointInPolygon } from '../src/world/polygons.ts';

// The river's two scenes (#998): `river` at the crossing and `riverGate` by the water gate at Brook Meadow's east end, each in the console's
// `scene` list and each putting you on the new farm's river, worked out as the console works out `tp me to <place>`.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const brook = heights.brook;
const fields = createFields(LAYOUT);
const river = createRiver(LAYOUT, brook);

/** The console's places, from a stand-in game with the real layout's hill, the real brook and the real fields' outlines and gateways. */
function places() {
  const square = (x, z) => [[x, z], [x + 40, z], [x + 40, z + 40], [x, z + 40]];
  const fs = [{ name: 'top', kind: 'arable', points: square(0, -200) }];
  const layout = { spawn: { player: { x: 1, z: 2 } }, woods: { gate: { x: 10, z: 11 }, leadIn: [[0, 0], [0, 30]], circuit: { points: [[12, 13]] } }, fields: fs, fieldLandmarks: [], hill: LAYOUT.hill };
  const g = {
    units: [],
    companions: [],
    world: { heightAt: heights.heightAt, layout, heights: { brook }, fields: { polygons: { ...fields.polygons, top: fs[0].points }, gateways: fields.gateways } },
    trafficHost: { places: { rig: { stand: { x: 0, z: 0 } } } },
    villageHost: {},
  };
  return createHost(g).places();
}

const sceneTo = (id) => {
  const scene = SCENES.find((s) => s.id === id);
  const tp = scene?.lines.map((l) => /^tp me to (\w+)$/.exec(l)).find(Boolean);
  return { scene, place: tp?.[1] };
};

describe('the river\'s scenes', () => {
  it('has both in the scene list, each taking you to a place by name', () => {
    for (const id of ['river', 'riverGate']) {
      const { scene, place } = sceneTo(id);
      expect(scene, id).toBeTruthy();
      expect(place, `${id} takes you somewhere with tp me to`).toBeTruthy();
    }
  });

  it('puts you on the new farm\'s river, in Brook Meadow, beside the water and out of it', () => {
    const p = places();
    const meadow = LAYOUT.hill.riverside;
    for (const id of ['river', 'riverGate']) {
      const at = p[sceneTo(id).place];
      expect(at, id).toBeTruthy();
      expect(at.x, id).toBeGreaterThanOrEqual(meadow.minX);
      expect(at.x, id).toBeLessThanOrEqual(meadow.maxX);
      expect(Math.abs(at.z - brook.zAt(at.x)), `${id}: how far from the river's middle`).toBeLessThan(brook.halfAt(at.x) + 10);
      expect(brook.waterAt(at.x, at.z), `${id}: not in the water`).toBe(0);
    }
  });

  it('puts you 7 m upstream of the water gate at Brook Meadow\'s east end for `riverGate`, which `face me 90` looks at', () => {
    const at = places().rivergate;
    const gate = river.hurdles(fields.gateways).reduce((a, b) => (Math.abs(b.x - LAYOUT.hill.riverside.maxX) < Math.abs(a.x - LAYOUT.hill.riverside.maxX) ? b : a));
    expect(gate.x - at.x).toBeCloseTo(7, 5);
    expect(Math.abs(at.z - gate.z), 'level with the gate, on the bank by its south post').toBeLessThan(gate.half + 3);
    expect(sceneTo('riverGate').scene.lines).toContain('face me 90');
  });

  it('puts `tp me to rivergateway` 6 m into Brook Meadow through the gateway from Hay Meadow', () => {
    const at = places().rivergateway;
    const way = fields.gateways.find((w) => w.a === 'hay' && w.b === 'brook');
    expect(Math.hypot(at.x - (way.pa.x + way.pb.x) / 2, at.z - (way.pa.z + way.pb.z) / 2)).toBeCloseTo(6, 5);
    expect(pointInPolygon(fields.polygons.brook, at.x, at.z)).toBe(true);
  });
});

describe('the scene to ride down to the crossing with Amy (#1684)', () => {
  function standIn({ amyState = 'idle', rides = () => true, brookNow = brook } = {}) {
    const order = [];
    const unit = (model) => ({ id: model, model, label: model, quad: { rider: null, driver: null, parkBrake: false, manual: true, parkInNeutral: vi.fn() } });
    const units = ['hornet', 'farm300'].map(unit);
    const amy = {
      character: { id: 'amy' }, name: 'Amy', root: { position: { set: vi.fn() } }, fsm: { is: (...s) => s.includes(amyState) },
      canRidePillion: vi.fn(rides), requestMount: vi.fn(() => order.push('amy gets on')),
    };
    const player = {};
    const g = {
      companions: [amy], units, girlUnits: units, player, world: { heightAt: heights.heightAt, heights: { brook: brookNow } },
      settleGirl: vi.fn(), mount: (u) => { order.push(`you get on the ${u.id}`); u.quad.rider = player; }, riverRemarks: { clearWarning: vi.fn() },
    };
    return { g, amy, units, order, say: (line) => order.push(line) };
  }

  it('is in the scene list, by day, set up by riverWarn', () => {
    const scene = SCENES.find((s) => s.id === 'riverWarn');
    expect(scene.lines).toEqual(['weather.kind sunny', 'weather.time 11']);
    expect(SETUPS[scene.setup]).toBe(SETUPS.riverWarn);
  });

  it('puts you on the Farm 300 running with its brake on, 30 m up the south landing facing the water, Amy getting on the back and the warning cleared', () => {
    const { g, amy, units, order, say } = standIn();
    const out = SETUPS.riverWarn(g, say);
    const [, x, z, heading] = /^tp farm300 (\S+) (\S+) (\S+)$/.exec(order[0]).map(Number);
    const c = brook.crossing();
    expect(z - (c.z + c.half)).toBeCloseTo(30, 0);
    expect(x).toBeCloseTo(c.x, 0);
    expect(heading).toBe(180); // north, as the water is
    expect(pointInPolygon(fields.polygons.brook, x, z)).toBe(true);
    expect(z - c.z).toBeGreaterThan(DEFAULT_RIVER_WATCH_PARAMS.nearReach); // so you come within reach of it on the way down
    expect(order.slice(1)).toEqual(['start farm300', 'you get on the farm300', 'amy gets on']);
    expect(units[1].quad.parkBrake).toBe(true);
    expect(units[1].quad.parkInNeutral).toHaveBeenCalledTimes(1); // left in first by the last ride, it stalled before she was on
    expect(amy.requestMount).toHaveBeenCalledWith(units[1].quad, { seat: 'pillion' });
    expect(g.riverRemarks.clearWarning).toHaveBeenCalledTimes(1);
    expect(out[0]).toMatch(/river\.warn/);
  });

  it('gets Amy down when she is still on the back from the last ride, so running it again in a few seconds works', () => {
    const { g, amy, order, say } = standIn({ amyState: 'seated' });
    expect(SETUPS.riverWarn(g, say)[0]).toMatch(/Amy not on foot yet .*run it again in a few seconds/);
    expect(g.settleGirl).toHaveBeenCalledWith(amy);
    expect(order).toEqual([]);
  });

  it('takes another quad when somebody is on the Farm 300, and says why when it can\'t be set up, moving nothing', () => {
    const taken = standIn();
    taken.units[1].quad.driver = {};
    SETUPS.riverWarn(taken.g, taken.say);
    expect(taken.order[0]).toMatch(/^tp hornet /);
    for (const [how, why] of [[{ amyState: 'driving' }, /Amy not on foot yet/], [{ rides: () => false }, /no quad/], [{ brookNow: null }, /no river crossing/]]) {
      const { g, order, say } = standIn(how);
      expect(SETUPS.riverWarn(g, say)[0]).toMatch(why);
      expect(order).toEqual([]);
    }
  });
});
