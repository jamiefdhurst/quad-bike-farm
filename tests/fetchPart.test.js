import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { HandJob, HAND, JOB_SPECS, jobSpec, shelfSteps } from '../src/workshop/handJob.ts';
import { HandJobHost } from '../src/workshop/handJobHost.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, JOBS, TYRES_PART } from '../src/workshop/benchJobs.ts';
import { Spares, DEFAULT_SPARES_PARAMS, ALL_PART_IDS, fetchText } from '../src/workshop/spares.ts';
import { NewParts } from '../src/workshop/newParts.ts';
import { buildSparesModel } from '../src/workshop/sparesModel.ts';
import { buildTyreRackModel } from '../src/workshop/tyreRackModel.ts';
import { MaterialPool } from '../src/core/materialPool.ts';
import { HELD, VIEW, framing, newPartHeight } from '../src/items/heldView.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// A new part is fetched from the spares shelf before it is fitted by hand (#2189): the step that fits it wants it in your hands.

const shelf = () => new Spares({ ...DEFAULT_SPARES_PARAMS }, () => 0.5);
const types = (events) => events.map((e) => e.type);

/** Holds E for `seconds` in frames of 1/60 s, then lets go. */
function hold(h, seconds) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  out.push(...h.release());
  return out;
}

describe('a new part from the spares shelf (#2189)', () => {
  it('a plug change by hand reaches its fit step with nothing taken off the shelf, and E there with empty hands is refused, saying to fetch one', () => {
    const sp = shelf();
    const h = new HandJob(new BenchJob('plug', DEFAULT_BENCH_PARAMS, sp), jobSpec('farm300', 'plug'));
    h.use(null, 'plugCap');
    h.use('plugSpanner', 'plug');
    hold(h, 1.2);
    expect(h.step.id).toBe('fit');
    expect(sp.count('plug')).toBe(3);
    const events = h.use(null, 'plug');
    expect(h.step.id, 'E with empty hands fits nothing').toBe('fit');
    expect(sp.count('plug'), 'and takes nothing off the shelf').toBe(3);
    const fetch = events.find((e) => e.type === 'fetch');
    expect(fetch?.part).toBe('plug');
    expect(fetchText(sp, 'plug', 1)).toBe('Fetch a new spark plug from the spares shelf');
  });

  // Every step found from the job specs as the game has them, not a list written here (shelfSteps).
  const ROWS = Object.keys(JOB_SPECS).flatMap((id) => shelfSteps(id).map((r) => ({ id, ...r })));

  it(`finds ${ROWS.length} steps on ${new Set(ROWS.map((r) => r.id)).size} vehicles that fit a part off the shelf, and none that fits a tyre plug`, () => {
    expect(new Set(ROWS.map((r) => r.id)).size).toBe(Object.values(JOB_SPECS).filter(Boolean).length);
    expect(ROWS.some((r) => r.part === 'strip')).toBe(false);
    expect(new Set(ROWS.map((r) => r.part))).toEqual(new Set(['plug', 'gasket', 'tube', TYRES_PART, 'core', 'bearing', 'belt', 'piston', 'jet']));
  });

  it('every step by hand that fits a part the shelf counts is refused with empty hands and done with that part held, on every vehicle with a job spec', () => {
    const missed = [];
    for (const { id, kind, step, part } of ROWS) {
      const sp = shelf();
      for (const p of ALL_PART_IDS) sp.counts[p] = 4;
      const tyres = part === TYRES_PART ? { part: 'tyreQuad', count: 2, axle: 'front' } : null;
      const job = new BenchJob(kind, DEFAULT_BENCH_PARAMS, sp, tyres);
      if (part === 'jet') job.turner = { takes: () => 'jet', click: () => 'moved' }; // the jet at stock: the next click takes one
      const h = new HandJob(job, jobSpec(id, kind));
      job.index = job.def.steps.findIndex((s) => s.id === step);
      const where = `${id} ${kind}.${step}`;
      const want = h.fits;
      const id2 = part === TYRES_PART ? 'tyreQuad' : part;
      if (!want || want.id !== id2) { missed.push(`${where}: wants ${JSON.stringify(want)}`); continue; }
      const act = h.act;
      const before = sp.count(id2);
      const refused = h.use(null, act.on);
      if (types(refused).join() !== 'fetch' || job.index !== job.def.steps.findIndex((s) => s.id === step) || sp.count(id2) !== before) {
        missed.push(`${where}: empty hands gave ${types(refused).join()}`);
        continue;
      }
      sp.toHand(want.id, want.n);
      expect(sp.count(id2), where).toBe(before - want.n); // off the count as it comes into your hands
      let events = h.use(null, act.on, sp.inHand);
      if (act.with !== HAND) {
        if (types(events).join() !== 'laid') { missed.push(`${where}: with it in your hands gave ${types(events).join()}`); continue; }
        sp.move(sp.inHand, 'job');
        events = h.use(act.with, act.on);
      }
      const doneIt = JOBS[kind].steps[job.def.steps.findIndex((s) => s.id === step)].kind === 'press' ? job.done || job.def.steps[job.index]?.id !== step : h.holding;
      if (!doneIt) missed.push(`${where}: with it ${act.with === HAND ? 'in your hands' : 'laid ready'}, E did ${types(events).join() || 'nothing'}`);
      if (job.def.steps.find((s) => s.id === step).kind === 'press') {
        expect(sp.fit(want.id, want.n, act.with === HAND ? 'hand' : 'job'), where).toBe(true);
        expect(sp.count(id2), `${where}: fitting it takes nothing more`).toBe(before - want.n);
      }
    }
    expect(missed).toEqual([]);
  });
});

describe('the shelf counts a new part once (#2189)', () => {
  it('taking one lowers the count, putting it back raises it, and fitting it changes nothing more', () => {
    const sp = shelf();
    expect(sp.toHand('plug', 1)).toBe(1);
    expect(sp.count('plug')).toBe(2);
    expect(sp.inHand).toMatchObject({ id: 'plug', n: 1 });
    expect(sp.putBack()).toBe(1);
    expect(sp.count('plug')).toBe(3);
    expect(sp.inHand).toBeNull();
    sp.toHand('plug', 1);
    expect(sp.fit('plug', 1)).toBe(true);
    expect(sp.count('plug')).toBe(2);
    expect(sp.out).toEqual([]);
  });

  it('never goes below nought, and makes no part from nothing', () => {
    const sp = shelf();
    sp.counts.piston = 0;
    expect(sp.toHand('piston', 1)).toBe(0);
    expect(sp.count('piston')).toBe(0);
    expect(sp.fit('piston', 1)).toBe(false); // nothing in your hands to fit
    expect(sp.putBack()).toBe(0);
    expect(sp.count('piston')).toBe(0);
    sp.counts.tyreQuad = 1;
    expect(sp.toHand('tyreQuad', 2)).toBe(1); // only what there is
    expect(sp.count('tyreQuad')).toBe(0);
    expect(sp.toHand('plug', 1)).toBe(0); // your hands already hold a part
  });

  it('a save puts back what is off the shelf, wherever it is, and loads with nothing out: nothing new in the save', () => {
    const sp = shelf();
    sp.toHand('plug', 1);
    sp.move(sp.inHand, 'ground', 1, { x: 1, z: 2, y: 0, yaw: 0 });
    sp.toHand('tube', 1);
    sp.move(sp.inHand, 'box');
    sp.toHand('belt', 1);
    sp.move(sp.inHand, 'job');
    sp.toHand('jet', 1);
    const saved = JSON.parse(JSON.stringify(sp.toJSON()));
    expect(Object.keys(saved).sort()).toEqual(['counts', 'engines', 'ordered', 'waiting']);
    for (const id of ['plug', 'tube', 'belt', 'jet']) expect(saved.counts[id], id).toBe(DEFAULT_SPARES_PARAMS[`start${id[0].toUpperCase()}${id.slice(1)}`]);
    const back = shelf();
    back.toHand('plug', 1); // whatever was out before a load
    back.restore(saved);
    expect(back.out).toEqual([]);
    expect(back.count('plug')).toBe(3);
  });

  it('a part laid ready at a job that stops goes back on the shelf; one in your hands stays there', () => {
    const sp = shelf();
    sp.toHand('tube', 1);
    sp.move(sp.inHand, 'job');
    sp.toHand('plug', 1);
    expect(sp.unlay()).toEqual({ tube: 1 });
    expect(sp.count('tube')).toBe(2);
    expect(sp.inHand).toMatchObject({ id: 'plug', n: 1 });
  });
});

/** A job by hand at the bench with the real host and shelf, on a model with nothing named: enough to start it, stop it and drive off. */
function hostAt(kind = 'plug') {
  const sp = shelf();
  const model = new THREE.Group();
  const unit = { id: 'farm300', label: 'Farm 300', model: 'farm300', spec: { id: 'farm300' }, engine: { isRunning: false, params: { strokes: 4 } }, quad: { model, speed: 0, faults: {}, position: new THREE.Vector3() } };
  const game = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), interaction: { add: (i) => i }, hud: { toast: vi.fn(), setMeter: vi.fn() },
    audioHub: { useCue: vi.fn() }, player: { isRiding: false, position: new THREE.Vector3() }, input: { isDown: () => false, wasPressed: () => false },
    spares: sp, units: [unit], toolBoard: null,
  };
  const bench = { held: null, params: DEFAULT_BENCH_PARAMS, asIfOpen: (u, j, run) => (run(), j), putPart: vi.fn(), clearPart: vi.fn(), say: vi.fn(), handle: vi.fn(), unitAtBench: () => unit, startByHand: vi.fn() };
  const host = new HandJobHost(game, bench);
  const job = new BenchJob(kind, DEFAULT_BENCH_PARAMS, sp);
  host.start(unit, job, jobSpec('farm300', kind));
  return { sp, host, unit, game };
}

describe('a new part when the job ends another way (#2189)', () => {
  it('a job stopped with the part in your hands leaves you holding it', () => {
    const { sp, host } = hostAt();
    sp.toHand('plug', 1);
    host.stop();
    expect(host.hand).toBeNull();
    expect(sp.inHand).toMatchObject({ id: 'plug', n: 1 });
    expect(sp.count('plug')).toBe(2);
  });

  it('driven off mid-job, the part in your hands stays there and one laid ready goes back on the shelf', () => {
    const { sp, host, unit, game } = hostAt('tyre');
    sp.toHand('tube', 1);
    sp.move(sp.inHand, 'job');
    sp.toHand('plug', 1);
    unit.quad.speed = 3;
    host.update(1 / 60);
    expect(host.hand).toBeNull();
    expect(game.hud.toast).toHaveBeenCalledWith('Bench work stopped');
    expect(sp.count('tube')).toBe(2);
    expect(sp.inHand).toMatchObject({ id: 'plug', n: 1 });
  });

  it('the step says to fetch the part, or that the shelf is bare and where to order one, in the words the job\'s start uses', () => {
    const sp = shelf();
    expect(fetchText(sp, 'tube', 1)).toBe('Fetch a new inner tube from the spares shelf');
    expect(fetchText(sp, 'tyreQuad', 2)).toBe('Fetch 2 new quad tyres from the tyre rack');
    sp.counts.plug = 0;
    expect(fetchText(sp, 'plug', 1)).toBe('No spark plug left on the shelf: order one from the parts rack');
    sp.counts.tyreQuad = 1;
    expect(fetchText(sp, 'tyreQuad', 2)).toBe('No quad tyres left on the shelf: order them from the tyre rack');
  });
});

describe('the menu\'s jobs and a girl\'s own still take their part off the shelf at the step (#2189)', () => {
  it('a plug job worked through as the menu and a girl at the bench work it (a BenchJob with the shelf) takes the plug at its fit step', () => {
    const sp = shelf();
    const job = new BenchJob('plug', DEFAULT_BENCH_PARAMS, sp);
    while (!job.done && job.step.id !== 'fit') job.advance([]);
    expect(sp.count('plug')).toBe(3);
    job.press();
    expect(sp.count('plug')).toBe(2);
    expect(sp.out).toEqual([]);
  });
});

/** The racks with the new parts on them, in a stand-in barn: the interaction's items, the toolbox stood open, and a job wanting `want`. */
function racks(want = null) {
  const had = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas() };
  const parts = buildSparesModel();
  const tyres = buildTyreRackModel();
  globalThis.document = had;
  tyres.position.set(3, 0, 0);
  const tyreTarget = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 1), new THREE.MeshBasicMaterial({ visible: false }));
  tyreTarget.position.set(3, 1.3, 0.4);
  const scene = new THREE.Scene();
  scene.add(parts, tyres, tyreTarget);
  for (const r of [parts, tyres, tyreTarget]) r.updateMatrixWorld(true);
  const items = [];
  const sp = shelf();
  const well = new THREE.Group();
  const boxModel = new THREE.Group();
  boxModel.userData.well = well;
  boxModel.add(well);
  const pressed = new Set();
  const pool = new MaterialPool([[THREE.MeshStandardMaterial, 48], [THREE.MeshBasicMaterial, 4]]);
  pool.top();
  const job = { stillWants: () => want };
  const game = {
    scene, camera: new THREE.PerspectiveCamera(), interaction: { add: (i) => (items.push(i), i) },
    get handsFull() { return !!sp.inHand; },
    player: { isRiding: false, position: new THREE.Vector3(0, 0, 2), yaw: 0 },
    world: { heightAt: () => 0, floorTopAt: () => 0.011 }, input: { wasPressed: (c) => pressed.has(c) }, audioHub: { useCue: vi.fn() },
    bench: { hand: { hand: job, materials: pool } },
    toolbox: { proxy: new THREE.Mesh(), model: boxModel, held: false, carried: false, open: 1 },
  };
  const np = new NewParts(game, { parts, tyres, tyreTarget, unseen: tyreTarget.material }, sp);
  const offering = (words) => items.find((i) => i.isAvailable() && String(typeof i.prompt() === 'string' ? i.prompt() : i.prompt()?.action).startsWith(words));
  return { np, sp, items, game, job, pressed, offering, parts };
}

describe('the new part on the racks, in your hands and in the toolbox (#2189)', () => {
  it('while a job wants a plug, the plug on the rack offers "Take a new spark plug", and E takes it into your hands, held in view as a tool is', () => {
    const t = racks({ id: 'plug', n: 1 });
    const take = t.offering('Take a new spark plug');
    expect(take).toBeTruthy();
    take.interact();
    expect(t.sp.count('plug')).toBe(2);
    expect(t.sp.inHand).toMatchObject({ id: 'plug', n: 1 });
    const held = t.np.models.plug.held;
    expect(held.parent).toBe(t.game.camera);
    expect(held.position.toArray()).toEqual(HELD[`newPart:${t.np.models.plug.size}`].at);
    // E there again puts it back, and the count goes back up.
    const back = t.offering('Put the new spark plug back on the shelf');
    expect(back).toBe(take);
    back.interact();
    expect(t.sp.count('plug')).toBe(3);
    expect(held.parent).toBeNull();
  });

  it('nothing on the rack offers a part no job wants, or one the shelf has none of', () => {
    expect(racks().offering('Take ')).toBeFalsy();
    const t = racks({ id: 'piston', n: 1 });
    t.sp.counts.piston = 0;
    expect(t.offering('Take ')).toBeFalsy();
  });

  it('a job\'s tyres come off the tyre rack, as many as the step fits', () => {
    const t = racks({ id: 'tyreQuad', n: 2 });
    t.offering('Take 2 new quad tyres').interact();
    expect(t.sp.count('tyreQuad')).toBe(DEFAULT_SPARES_PARAMS.startTyreQuad - 2);
    expect(t.sp.inHand).toMatchObject({ id: 'tyreQuad', n: 2 });
  });

  it('the part the job wants glows on the rack until it is in your hands, and nothing glows with no job wanting one', () => {
    const t = racks({ id: 'plug', n: 1 });
    t.np.update(1 / 60);
    expect(t.np.glow.lit).toBe(true);
    const plugMeshes = new Set(t.np.meshesOf('plug'));
    expect(t.np.glow.glowing.length).toBeGreaterThan(0);
    expect(t.np.glow.glowing.every((m) => plugMeshes.has(m))).toBe(true);
    t.offering('Take a new spark plug').interact();
    t.np.update(1 / 60);
    expect(t.np.glow.lit).toBe(false);
    const none = racks();
    none.np.update(1 / 60);
    expect(none.np.glow.lit).toBe(false);
  });

  it('carried out in the toolbox: put in it, then taken out of its well where it stands open', () => {
    const t = racks({ id: 'plug', n: 1 });
    t.offering('Take a new spark plug').interact();
    t.offering('Put the new spark plug in the toolbox').interact();
    expect(t.sp.inHand).toBeNull();
    expect(t.sp.out).toEqual([{ id: 'plug', n: 1, where: 'box' }]);
    t.game.toolbox.open = 0; // shut, or carried: nothing comes out
    expect(t.offering('Take the new spark plug out of the toolbox')).toBeFalsy();
    t.game.toolbox.open = 1;
    t.offering('Take the new spark plug out of the toolbox').interact();
    expect(t.sp.inHand).toMatchObject({ id: 'plug', n: 1 });
    expect(t.sp.count('plug')).toBe(2);
  });

  it('G puts it down at your feet, E picks it up again, and the count never moves', () => {
    const t = racks({ id: 'belt', n: 1 });
    t.offering('Take a new drive belt').interact();
    t.pressed.add('KeyG');
    t.np.update(1 / 60);
    t.pressed.clear();
    expect(t.sp.inHand).toBeNull();
    expect(t.np.models.belt.lying.parent).toBe(t.game.scene);
    t.offering('Pick up the new drive belt').interact();
    expect(t.sp.inHand).toMatchObject({ id: 'belt', n: 1 });
    expect(t.sp.count('belt')).toBe(1);
  });

  it('held and put down, a part is its own size, not the rack\'s bigger one: a plug lies on its side, and a tyre is held face on (#2220)', () => {
    const t = racks({ id: 'plug', n: 1 });
    expect(t.np.units.plug[0].scale.x).toBeGreaterThan(2); // the rack draws its plugs bigger, to be seen across the barn
    t.offering('Take a new spark plug').interact();
    expect(t.np.models.plug.held.children[0].scale.toArray()).toEqual([1, 1, 1]);
    t.np.putDown();
    const lying = new THREE.Box3().setFromObject(t.np.models.plug.lying).getSize(new THREE.Vector3());
    expect(Math.max(lying.x, lying.z)).toBeCloseTo(0.094, 2); // the plug's length, along the floor
    expect(lying.y).toBeLessThan(0.03);
    const tyre = t.np.models.tyreQuad.held.children[0];
    tyre.updateMatrix();
    const face = tyre.geometry.boundingBox.clone().applyMatrix4(tyre.matrix).getSize(new THREE.Vector3());
    expect(face.z).toBeLessThan(Math.min(face.x, face.y)); // its tread's width toward you, its round face to you
    expect(face.y).toBeGreaterThan(0.5);
  });

  it('the glowing plug is drawn toward the glow\'s colour by the tint, and a tint moved in the Tune tab shows at once (#2220)', () => {
    const t = racks({ id: 'plug', n: 1 });
    t.np.update(0.1);
    const mesh = t.np.glow.glowing[0];
    const own = t.np.glow.own.get(mesh);
    expect(mesh.material.color.equals(own.color)).toBe(false); // the copy, tinted; the plug's own material untouched
    t.np.params.glowTint = 0;
    t.np.update(0.1);
    expect(t.np.glow.glowing[0].material.color.equals(t.np.glow.own.get(t.np.glow.glowing[0]).color)).toBe(true);
  });

  it('a tyre is held by its own height, so a kid\'s shows as much as a quad\'s, each with its underside out of shot (#2220)', () => {
    const t = racks();
    const top = (id) => {
      t.sp.counts[id] = Math.max(1, t.sp.count(id));
      t.sp.toHand(id, 1);
      t.np.sync();
      const m = t.np.models[id];
      const y = m.held.position.y + m.h;
      t.sp.putBack();
      t.np.sync();
      return y;
    };
    expect(t.np.models.tyreKid.size).toBe(t.np.models.tyreQuad.size);
    expect(t.np.models.tyreKid.h).toBeLessThan(t.np.models.tyreQuad.h - 0.05);
    expect(top('tyreKid')).toBeCloseTo(top('tyreQuad'), 6);
    // Every tyre where it is really held: its underside, where your hands would be, out of shot and its top in view, from 4:3 to 21:9.
    for (const [id, m] of Object.entries(t.np.models)) {
      if (m.size !== 'large' && m.size !== 'huge') continue;
      const e = HELD[`newPart:${m.size}`];
      const child = m.held.children[0];
      child.updateMatrix();
      const b = child.geometry.boundingBox.clone().applyMatrix4(child.matrix); // its box as held, face on
      const corners = [b.min.x, b.max.x].flatMap((x) => [b.min.z, b.max.z].map((z) => [x, b.min.y, z]));
      const placed = { ...e, at: [e.at[0], newPartHeight(m.size, m.h), e.at[2]], grip: corners, show: [[0, m.h * 0.6, 0]] };
      for (const aspect of VIEW.aspects) {
        const { grip, show } = framing(placed, aspect);
        expect(grip, `${id}: its underside shows`).toBeLessThanOrEqual(-0.03);
        expect(show, `${id}: its top is out of view`).toBeGreaterThanOrEqual(0.05);
      }
    }
  });

  it('a part put down lies on the top of the floor, the barn slab, not on the ground under it (#2220)', () => {
    const t = racks({ id: 'gasket', n: 1 });
    t.offering('Take a new').interact();
    t.np.putDown();
    const lying = t.np.models.gasket.lying;
    expect(t.sp.out[0].y).toBe(0.011);
    expect(new THREE.Box3().setFromObject(lying).min.y).toBeCloseTo(0.011, 6);
  });
});
