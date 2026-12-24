import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { vehiclesFor } from './helpers/partReach.js';
import { playStandIn, playAtBench, playInYard, putAway } from './helpers/playByHand.js';
import { ScrapBin } from '../src/workshop/scrapBin.ts';
import { OldParts, DEFAULT_OLD_PART_PARAMS, OLD_PART_STUFF, MOST_SHOWN, clatterOf } from '../src/workshop/oldParts.ts';
import { PartShelf } from '../src/workshop/partModels.ts';
import { PART_READINGS } from '../src/workshop/heldPart.ts';
import { YARD_JOBS } from '../src/workshop/yardJobs.ts';
import { USE_CUES } from '../src/audio/useAudio.ts';
import { FarmKeeper } from '../src/farm/farmKeeper.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { BARN_NEW } from '../src/world/barnPlan.ts';
import { SCRAP_BIN, buildScrapBin } from '../src/workshop/scrapBinModel.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { BENCH_RAG, benchTopSpots } from '../src/workshop/benchTopModel.ts';
import { barnFrame } from '../src/world/barn.ts';
import { scrapBin as scrapBinScene } from '../src/debug/sceneSetups.ts';

// A scrap bin by the workbench to throw old parts in (#2190): the old part a job takes off and you look at lies on the bench until it is
// picked up again, goes in your pocket in the yard, and E on the bin throws in the one in your hands, or with them empty all you pocketed.

const plug = (kind = 'oily') => ({ part: 'plug', kind, gap: 0.7 });

/** The Farm 300 at the bench (or in the yard) in the play-by-hand stand-in game, with the scrap bin stood where the farm has it. */
function withBin(built, yard = false) {
  const s = playStandIn(built, { yard });
  s.game.world.floorTopAt = () => 0;
  s.bench.parts = new PartShelf();
  s.bench.scrap = new ScrapBin(s.game, s.bench, new THREE.MeshBasicMaterial({ visible: false }));
  const item = (name) => s.items.find((i) => i.target.name === name);
  return { ...s, scrap: s.bench.scrap, old: s.bench.old, bin: () => s.items.find((i) => i.target === s.bench.scrap.proxy), item };
}

describe('the scrap bin and the old parts in the stand-in game (#2190)', () => {
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
  let built;
  beforeAll(async () => {
    [built] = await vehiclesFor(['farm300']);
  });

  it('an old plug laid on the bench can be picked up and thrown in the bin, with the metal clatter, and the next job is done whether or not it is binned', () => {
    const s = withBin(built);
    expect(playAtBench(s, 'plug')).toEqual({ done: true });
    expect(s.old.onBench.map((r) => r.part), 'the old plug lies on the bench').toEqual(['plug']);
    expect(s.scrap.benchSlots[0].model.parent, 'drawn there as it was held up').toBe(s.game.scene);
    // Left on the bench, the next plug change is done all the same, and its old plug lies beside the first.
    expect(playAtBench(s, 'plug')).toEqual({ done: true });
    expect(s.old.onBench).toHaveLength(2);
    putAway(s); // the job's tool back on the board, so your hands are free
    const pick = s.item('oldPart0');
    expect(pick.isAvailable()).toBe(true);
    expect(pick.prompt()).toBe('Pick up the old plug');
    pick.interact();
    expect(s.old.inHand?.part).toBe('plug');
    expect(s.old.onBench).toHaveLength(1);
    expect(s.scrap.inHand.model.parent, 'in your hands, in view').toBe(s.game.camera);
    const bin = s.bin();
    expect(bin.isAvailable()).toBe(true);
    expect(bin.prompt()).toBe('Throw the old plug in the bin');
    s.game.audioHub.useCue.mockClear();
    bin.interact();
    expect(s.game.audioHub.useCue).toHaveBeenCalledWith('binMetal');
    expect(s.old.inHand).toBe(null);
    expect(s.old.inBin.map((r) => r.part)).toEqual(['plug']);
    expect(s.scrap.binParts.children, 'lying on the bin\'s scrap').toHaveLength(1);
    // And with one binned and one still on the bench, another job is done too.
    expect(playAtBench(s, 'plug')).toEqual({ done: true });
    expect(s.old.onBench).toHaveLength(2);
  });

  it('in the yard the old plug goes in your pocket, and E on the bin with empty hands throws in all you pocketed together', () => {
    const s = withBin(built, true);
    const service = YARD_JOBS.find((j) => j.id === 'plugChange');
    expect(playInYard(s, service)).toMatchObject({ done: true });
    expect(s.old.pocket.map((r) => r.part), 'pocketed, not on the bench').toEqual(['plug']);
    putAway(s);
    expect(s.old.onBench).toHaveLength(0);
    expect(playInYard(s, service), 'the next service is done with it still in your pocket').toEqual({ done: true });
    expect(s.old.pocket).toHaveLength(2);
    expect(s.bin().isAvailable(), 'not with the job\'s tool in your hands').toBe(false);
    putAway(s);
    const bin = s.bin();
    expect(bin.prompt()).toBe('Throw the 2 old parts from your pocket in the bin');
    bin.interact();
    expect(s.old.pocket).toHaveLength(0);
    expect(s.old.inBin).toHaveLength(2);
    expect(bin.isAvailable(), 'nothing left to throw in').toBe(false);
  });

  it('G puts the old part in your hands back on the bench by it, and in your pocket away from it', () => {
    const s = withBin(built);
    s.old.lay(plug());
    s.old.lay(plug('worn'));
    s.item('oldPart1').interact();
    s.game.input.wasPressed = (code) => code === 'KeyG';
    const b = s.game.world.layout.bench;
    s.game.player.position.set(b.x, 0, b.z + 1);
    s.scrap.update();
    expect(s.old.inHand).toBe(null);
    expect(s.old.onBench).toHaveLength(2);
    s.item('oldPart0').interact();
    s.game.player.position.set(b.x + 20, 0, b.z);
    s.scrap.update();
    expect(s.old.pocket).toHaveLength(1);
  });
});

describe('what the bin and the bench show (#2190)', () => {
  it('the bin shows the last few thrown in, newest first, and the older ones have sunk out of sight; the bench shows a few at once', () => {
    const old = new OldParts({ ...DEFAULT_OLD_PART_PARAMS });
    const kinds = PART_READINGS.plug;
    for (const kind of kinds) {
      old.lay(plug(kind));
      old.pickUp(old.onBench.length - 1);
      old.throwIn(false);
    }
    expect(kinds.length).toBeGreaterThan(DEFAULT_OLD_PART_PARAMS.binShown);
    expect(old.inBin.map((r) => r.kind)).toEqual(kinds.slice(-DEFAULT_OLD_PART_PARAMS.binShown).reverse());
    expect(old.binned).toBe(kinds.length);
    old.params.binShown = 1;
    expect(old.inBin.map((r) => r.kind)).toEqual([kinds.at(-1)]);
    for (const kind of kinds) old.lay(plug(kind));
    expect(old.onBench.map((r) => r.kind), 'a fourth laid takes the oldest one\'s place').toEqual(kinds.slice(-DEFAULT_OLD_PART_PARAMS.benchShown));
  });

  it('draws only as many in the bin as it shows, on top of its scrap and inside the drum', () => {
    const scene = new THREE.Scene();
    const game = {
      scene, camera: new THREE.Object3D(), interaction: { add: vi.fn() }, handsFull: false, player: { isRiding: false, position: new THREE.Vector3() },
      world: { layout: LAYOUT, heightAt: () => 0, floorTopAt: () => 0 }, input: null, audioHub: { useCue: vi.fn() },
    };
    const bench = { old: new OldParts({ ...DEFAULT_OLD_PART_PARAMS }), proxy: new THREE.Object3D(), parts: new PartShelf(), held: null, laid: null, clearPart() {} };
    const scrap = new ScrapBin(game, bench, new THREE.MeshBasicMaterial());
    for (const kind of PART_READINGS.plug) {
      bench.old.pocketIt(plug(kind));
      scrap.throwIn();
    }
    expect(scrap.binParts.children).toHaveLength(DEFAULT_OLD_PART_PARAMS.binShown);
    for (const m of scrap.binParts.children) {
      expect(Math.hypot(m.position.x, m.position.z)).toBeLessThan(SCRAP_BIN.r - 0.03);
      expect(m.position.y).toBeGreaterThan(SCRAP_BIN.bed);
      expect(m.position.y).toBeLessThan(SCRAP_BIN.h);
    }
    bench.old.params.binShown = 1;
    scrap.sync();
    expect(scrap.binParts.children).toHaveLength(1);
  });

  it('a metal part clatters into the bin and paper or rubber thuds, each a cue of the use sounds', () => {
    expect(USE_CUES).toEqual(expect.arrayContaining(['binMetal', 'binSoft']));
    expect(clatterOf('plug')).toBe('binMetal');
    expect(clatterOf('piston')).toBe('binMetal');
    expect(clatterOf('filter')).toBe('binSoft');
    expect(Object.keys(OLD_PART_STUFF).sort()).toEqual(Object.keys(PART_READINGS).sort());
    const old = new OldParts();
    old.pocketIt(plug());
    old.pocketIt({ part: 'filter', kind: 'caked', clog: 0.9 });
    expect(old.throwIn(true)).toEqual(['binMetal', 'binSoft']);
  });

  it('stands on the barn floor past the bench\'s back-wall end, clear of the wall, within two steps of where you stand at the bench', () => {
    const local = LAYOUT.barnLocal;
    const bin = local.scrapBin;
    const bench = local.bench;
    expect(bin.x).toBeLessThan(bench.x - bench.length / 2 - SCRAP_BIN.r); // past its end, not under it
    expect(bin.z - SCRAP_BIN.r).toBeGreaterThan(local.barn.z - (BARN_NEW.halfZ - BARN_NEW.wall)); // clear of the wall behind
    expect(bench.z - local.barn.z).toBeCloseTo(-12.3, 5); // (the bench against that wall, as the plan has it)
    const stand = { x: bench.x - bench.length / 4, z: local.barn.z - 11.4 }; // in front of the bench's left half, where you work a quad in the bay
    expect(Math.hypot(bin.x - stand.x, bin.z - stand.z)).toBeLessThan(1.6); // two steps of 0.8 m
    const model = buildScrapBin();
    const size = new THREE.Box3().setFromObject(model.getObjectByName('drum')).getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(0.45, 1);
    expect(size.x).toBeGreaterThan(0.29);
    expect(size.x).toBeLessThan(0.36);
  });

  it('has no two faces on one plane, which would flicker: the cut band carries on from the wall, and the rag lies off the steel', () => {
    const fights = coplanarOverlaps(buildScrapBin(), { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} ${'xyz'[f.axis]}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });
});

describe('the scrap bin\'s debug throw, the bench\'s slots and its scene (#2227)', () => {
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
  let built;
  beforeAll(async () => {
    [built] = await vehiclesFor(['farm300']);
  });

  it('costs no more draw calls or materials with the kits\' rag, plug and hose than it did built by hand (#2227: 36 and 15 before)', () => {
    const meshes = [];
    buildScrapBin().traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
    expect(meshes.length).toBeLessThanOrEqual(32);
    expect(new Set(meshes.map((m) => m.material)).size).toBeLessThanOrEqual(15);
  });

  it('the debug throw puts an old plug of its own in the bin and leaves the part in your hands alone (#2227)', () => {
    const s = withBin(built);
    s.old.lay(plug('worn'));
    s.old.pickUp(0);
    s.old.pocketIt(plug('rich'));
    s.scrap.sync();
    s.scrap.debugOld('bin');
    expect(s.old.pocket.map((r) => r.kind), 'and the one in your pocket still there').toEqual(['rich']);
    expect(s.old.inHand?.kind, 'the worn plug is still in your hands').toBe('worn');
    expect(s.scrap.inHand?.model.parent, 'and still in view').toBe(s.game.camera);
    expect(s.old.inBin, 'one of its own in the bin').toHaveLength(1);
    expect(s.old.binned).toBe(1);
  });

  it('lays no old part on the bench top\'s rag, however many lie there (#2227)', () => {
    const s = withBin(built);
    s.old.params.benchShown = MOST_SHOWN;
    const b = s.game.world.layout.bench;
    const yaw = b.yaw ?? 0;
    const at = benchTopSpots(b.length).rag;
    const mid = { x: b.x + Math.cos(yaw) * at.x + Math.sin(yaw) * at.z, z: b.z - Math.sin(yaw) * at.x + Math.cos(yaw) * at.z };
    const turn = yaw + at.ry;
    const inRag = [];
    for (const part of ['plug', 'piston']) {
      s.old.clear();
      for (let i = 0; i < MOST_SHOWN; i++) s.old.lay({ part, kind: PART_READINGS[part][i % PART_READINGS[part].length], gap: 0.7, scuff: 0.5 });
      s.scrap.sync();
      s.scrap.benchSlots.forEach((slot, i) => {
        slot.model.updateMatrixWorld(true);
        slot.model.traverseVisible((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const p = o.geometry.getAttribute('position');
          const v = new THREE.Vector3();
          for (let k = 0; k < p.count; k++) {
            v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld);
            const dx = v.x - mid.x;
            const dz = v.z - mid.z;
            const along = dx * Math.cos(turn) - dz * Math.sin(turn); // in the rag's own frame
            const across = dx * Math.sin(turn) + dz * Math.cos(turn);
            if (Math.abs(along) < BENCH_RAG.w / 2 && Math.abs(across) < BENCH_RAG.d / 2) {
              inRag.push(`${part} in slot ${i}`);
              return;
            }
          }
        });
      });
    }
    expect([...new Set(inRag)]).toEqual([]);
  });

  it('the scene stands you at the bench from its own stand, whichever way the barn is turned (#2227)', () => {
    const barn = { x: 10, z: 20, yaw: Math.PI / 2 };
    const local = { barn, bench: { x: 6.5, z: 7.7, yaw: 0, length: 4.2, height: 0.92 }, scrapBin: { x: 4.1, z: 8, yaw: 0 } };
    const f = barnFrame({ barn });
    const world = (p) => ({ ...p, ...f.toWorld(p.x, p.z), yaw: (p.yaw ?? 0) + barn.yaw });
    const layout = { barn, barnLocal: local, bench: world(local.bench), scrapBin: world(local.scrapBin) };
    const g = { bench: { scrap: { debugOld: () => '' } }, world: { layout }, player: { position: new THREE.Vector3(), yaw: 0 } };
    scrapBinScene(g, () => {});
    const stand = f.toWorld(local.bench.x - local.bench.length / 4, local.bench.z + 1.4); // the bench's stand, 1.4 m out, at its left half
    expect(g.player.position.x).toBeCloseTo(stand.x, 5);
    expect(g.player.position.z).toBeCloseTo(stand.z, 5);
    const bin = layout.scrapBin;
    const facing = new THREE.Vector3(-Math.sin(g.player.yaw), 0, -Math.cos(g.player.yaw));
    expect(facing.dot(new THREE.Vector3(bin.x - stand.x, 0, bin.z - stand.z).normalize()), 'facing the bin').toBeCloseTo(1, 5);
  });
});

describe('the farm\'s save with old parts in the bin (#2190)', () => {
  /** A thing the farm keeps: it writes its name. */
  const kept = (name) => ({ toJSON: () => name, restore: () => {} });

  it('is the same with parts on the bench, in your pocket and in the bin as without', () => {
    const store = {};
    const old = new OldParts();
    const g = {
      farm: { day: 3, seeded: false, save: null }, farmStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, farmParams: { saveEvery: 10 },
      paused: false, hud: { toast: vi.fn() },
      farmSeed: 9, fleetIds: ['farm300'], units: [], carsAway: [], bigs: { first: () => null }, podRack: { at: { analogue: 'toolbox' } },
      history: { settingsFor: () => null }, rackLoads: { rackSave: () => null }, cabCargoSave: () => null,
      world: { layout: { dealtFieldNames: ['Long Field'] }, wear: { toJSON: () => 'ruts' } },
      favour: { scores: {} }, fallingOut: { friction: 0 }, skills: { levels: {} }, romance: { girls: {} }, companions: [],
      market: kept('market'), shed: kept('shed'), achievements: kept('bucket'), discoveries: kept('learnt'), records: kept('records'),
      challenges: kept('challenges'), photos: { wall: kept('photos') }, showKeeper: kept('shows'),
      trafficHost: { road: kept('road'), postSave: () => 'post' }, villageHost: { mot: null }, notebook: { book: kept('logbook') }, stories: [],
      spares: kept('spares'), generator: kept('generator'), lost: kept('lost'), keyBoard: kept('keys'), toolBoard: kept('tools'),
      headgear: { capture: () => 'headgear' }, baleRig: { yard: kept('bales') }, logStack: null,
      boosterPack: { engine: { battery: 0.5 }, where: 'charger' }, batteries: new Map(),
      bench: { old },
    };
    const keeper = new FarmKeeper(g, () => 1234);
    const before = JSON.stringify(keeper.captureFarm());
    old.lay(plug());
    old.pocketIt(plug('worn'));
    old.pocketIt({ part: 'piston', kind: 'deep', scuff: 0.6 });
    old.throwIn(true);
    old.lay(plug('rich'));
    expect(old.inBin).toHaveLength(2);
    expect(JSON.stringify(keeper.captureFarm())).toBe(before);
  });
});
