import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { LAYOUT } from '../src/world/layout.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { buildNeighbourFarm } from '../src/world/neighbourFarmProps.ts';
import { NeighbourHost } from '../src/visitors/neighbourHost.ts';
import { createNeighbourFarm, neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { neighbourOutfit, NEIGHBOUR_HEIGHT } from '../src/world/neighbourLook.ts';

// The neighbour in the running game while she is out calling at the farm (#908): a stand-in game, since game.ts is never built in tests.

function standIn(visit) {
  const props = { group: { visible: true }, setNight: () => {}, setAway: vi.fn() };
  const game = {
    seed: 7,
    world: { props: { neighbourFarm: props }, outbuildings: { neighbour: createNeighbourFarm(LAYOUT) }, groundHeightAt: () => 0 },
    audioHub: {},
    trafficHost: { traffic: { visit } },
    models: {},
    companions: [],
    player: { position: { x: 0, z: 0 }, isRiding: true },
    hud: { caption: () => {} },
  };
  return { host: new NeighbourHost(game), game, props };
}

describe('the neighbour while she is calling at the farm', () => {
  it('goes out when a neighbour\'s visit starts, taking her Tor, and is home when it has ended', () => {
    const { host, game, props } = standIn(null);
    host.rig = { root: { visible: true, position: { set: () => {} }, rotation: { set: () => {} } }, offsets: {}, lookTarget: { set: () => {} }, update: () => {} };
    host.syncAway();
    host.show(0.1);
    expect(host.rig.root.visible).toBe(true);
    expect(host.neighbour.away).toBe(false);
    expect(props.setAway).not.toHaveBeenCalled();

    game.trafficHost.traffic.visit = { kind: 'neighbour' };
    host.syncAway();
    expect(host.neighbour.away).toBe(true);
    expect(props.setAway).toHaveBeenLastCalledWith('tor', true);
    expect(host.describe()).toMatch(/out, calling at the farm/);
    expect(host.debugGreet()).toBe(false);
    host.show(0.1);
    expect(host.rig.root.visible).toBe(false);

    game.trafficHost.traffic.visit = null;
    host.syncAway();
    host.show(0.1);
    expect(host.rig.root.visible).toBe(true);
    expect(host.neighbour.away).toBe(false);
    expect(props.setAway).toHaveBeenLastCalledWith('tor', false);
    expect(host.describe()).not.toMatch(/calling at the farm/);
  });

  it('stays in her yard for the post van, which is somebody else', () => {
    const { host, props } = standIn({ kind: 'post' });
    host.syncAway();
    expect(host.neighbour.away).toBe(false);
    expect(props.setAway).not.toHaveBeenCalled();
  });
});

describe('her Tor in the yard', () => {
  let built;
  let scene;
  const colliders = [];
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const c = headlessContext();
    c.fixedBox = () => {
      const col = { enabled: true, setEnabled(v) { this.enabled = v; } };
      colliders.push(col);
      return col;
    };
    scene = c.scene;
    built = buildNeighbourFarm(c);
  });

  it('lights her yard from the parlour\'s floodlights after dark, off by day (#1482)', () => {
    const S = neighbourFarmShape(LAYOUT);
    const p = S.parlour.outer;
    const spots = scene.children.filter((o) => o.isSpotLight && o.position.x > p.minX - 1 && o.position.x < p.maxX + 1 && o.position.z > p.minZ - 1 && o.position.z < p.maxZ + 1);
    expect(spots).toHaveLength(2);
    for (const l of spots) {
      const t = l.target.position;
      expect(t.x > S.yard.minX && t.x < S.yard.maxX && t.z > S.yard.minZ && t.z < S.yard.maxZ, 'aimed into her yard').toBe(true);
      expect(t.x > p.minX && t.x < p.maxX && t.z > p.minZ && t.z < p.maxZ, 'not at the parlour itself').toBe(false);
      expect(l.position.y - t.y).toBeGreaterThan(2.5); // high on the wall, tipped down
    }
    built.setNight(0);
    for (const l of spots) expect(l.intensity).toBe(0);
    built.setNight(1);
    for (const l of spots) expect(l.intensity).toBeGreaterThan(50);
    built.setNight(0);
  });

  it('lays the slab in four meshes of four different 16 m tiles (#1146)', () => {
    const slabs = [];
    // The only 1024 px square maps are the slab's 16 m tiles: the slurry store's concrete and the weeds' page round it (#1489) are half as tall.
    built.group.traverse((o) => o.isMesh && o.material.map?.image?.width === 1024 && o.material.map.image.height === 1024 && slabs.push(o));
    expect(slabs).toHaveLength(4);
    expect(new Set(slabs.map((m) => m.material.map)).size).toBe(4);
  });

  it('is taken out of the yard with its collider while she is away, and nothing else is', () => {
    const tor = built.vehicles.find((v) => v.kind === 'tor');
    const others = built.vehicles.filter((v) => v.kind !== 'tor');
    built.setAway('tor', true);
    expect(tor.object.visible).toBe(false);
    expect(tor.collider.enabled).toBe(false);
    for (const v of others) {
      expect(v.object.visible).toBe(true);
      expect(v.collider.enabled).toBe(true);
    }
    built.setAway('tor', false);
    expect(tor.object.visible).toBe(true);
    expect(tor.collider.enabled).toBe(true);
  });
});

describe('one woman, in her yard and at the farm', () => {
  it('is dressed from one outfit and stands one height', () => {
    expect(neighbourOutfit()).toEqual(neighbourOutfit());
    expect(NEIGHBOUR_HEIGHT).toBeGreaterThan(1.5);
    // Both rigs are made where the game has the model, so the check is that each takes its outfit and height from neighbourLook.js and not its own.
    for (const file of ['src/visitors/neighbourHost.ts', 'src/visitors/trafficView.ts']) {
      const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect(src, file).toMatch(/neighbourOutfit\(\)/);
      expect(src, file).toMatch(/NEIGHBOUR_HEIGHT/);
    }
  });
});

describe('her yard\'s sounds in the host (#965)', () => {
  const dairyGame = () => {
    const { host, game } = standIn(null);
    game.daylight = { hour: 3 };
    game.weather = { wind: 0.6 };
    game.camera = { position: { x: 0, y: 0, z: 0 } };
    return { host, game };
  };

  it('starts a sound for a minute whatever the hour, then lets it go', () => {
    const { host } = dairyGame();
    host.updateDairy(0.1);
    expect(host.dairyPlan.loops.pulse).toBe(0);
    expect(host.debugDairy('pulse')).toBe(true);
    host.updateDairy(0.1);
    expect(host.dairyPlan.loops.pulse).toBe(1);
    for (let t = 0; t < 59; t += 1) host.updateDairy(1);
    expect(host.dairyPlan.loops.pulse).toBe(1);
    host.updateDairy(1.5);
    expect(host.dairyPlan.loops.pulse).toBe(0);
    expect(host.describeDairy()).toMatch(/^no milking now; going: nothing; made near you: 0$/);
  });

  it('starts every sound this yard has a place for with all, and refuses a name that is none', () => {
    const { host } = dairyGame();
    expect(host.debugDairy('goat')).toBe(false);
    expect(host.debugDairy('all')).toBe(true);
    expect(Object.keys(host.dairyForced).sort()).toEqual(Object.keys(host.dairySpots).sort());
    host.dairySpots = { ...host.dairySpots };
    delete host.dairySpots.radio;
    expect(host.debugDairy('radio')).toBe(false); // a yard with no parlour has nowhere for it
  });
});

