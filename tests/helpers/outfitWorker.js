import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { workerKit, part, snapshot, same, workerDay, dungareesLayers, buttonDay, changesInWorker } from './outfitCheck.js';

// A change of clothes fitted in a worker (#1641), the worker's handler run in the test's own thread with its messages copied each way as a
// worker's are, and no page to make anything with while it runs (no `document`): one Amy fitted through it, one on the page to hold it to.
// Split between files that run side by side (#2008): `want` names the tests a file runs, and the part of a run of changes it takes.

/** The worker's tests named in `want`: each by its key, a run of changes by the steps it goes from and to. */
export function workerSuite(want) {
  describe('a change of clothes fitted in a worker', () => {
    let kit;
    let amy;
    let ref;
    let lib;
    let fit;
    let base;
    let pageless;
    let fitterFor;
    beforeAll(async () => {
      kit = await workerKit();
      ({ amy, ref, lib, fit, base, pageless, fitterFor } = kit);
    }, 120000);

    if (want.jumper) it("puts a jumper on over her polo keeping the polo's mesh, and nothing new shows until the swap", async () => {
      const outfit = base('polo');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(outfit);
      const polo = part(amy.rig, 'polo');
      const was = snapshot(amy.rig);
      const asked = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
      same(snapshot(amy.rig), was, 'as it is asked for');
      await asked;
      const [swap] = fitter.swaps;
      same(swap.before, was, 'just before the swap'); // the jumper made, and the polo's tuck under it held back
      expect(swap.waiting.map((m) => m.name).sort()).toEqual(['jumper', 'poloCollar']); // made, not on her
      expect(part(amy.rig, 'polo')).toBe(polo);
      expect(part(amy.rig, 'jumper').parent).toBe(polo.parent);
      expect(amy.rig.lastFitting.built).toEqual(['jumper', 'poloCollar']);
      expect(amy.rig.lastFitting.kept).toEqual(['ponytail', 'polo', 'shorts', 'wellies']);
      expect(fitter.pending.size).toBe(0);
      lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'after');
    }, 60000);

    if (want.garments) it('fits only her body garments in the worker: her hair, what is on her head and hands, her feet and the hood stay on the page', async () => {
      const day = base('polo', { ponytail: true, band: '#151515', hat: '#7a2e2e', gloves: '#3a3a3a' });
      const outfit = { ...lib.withCoat(day, '#4b4a32'), jumperTied: '#3b5a7a' };
      lib.refitOutfit(amy.rig, day, { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(day);
      let ahead;
      const swapIn = fitter.swapIn.bind(fitter);
      fitter.swapIn = (o, r) => ((ahead = amy.rig.hoodAhead?.hood), swapIn(o, r)); // as the swap finds it, built ahead (#1642)
      await fitter.refit(outfit);
      expect(ahead?.up).toBeTruthy();
      expect(amy.rig.hood).toBe(ahead); // built before the swap (#1642), and the very one she has on
      expect(ahead.up.parent).toBeTruthy();
      const names = fitter.last.entries.map((e) => e.name);
      expect(names).toEqual(expect.arrayContaining(['polo', 'coat', 'coatCollar', 'shorts']));
      for (const own of ['ponytail', 'hat', 'sunglasses', 'hairBand', 'gloves', 'tiedJumper', 'wellies', 'trainers', 'boots', 'kneePockets', 'rulePocket', 'hood']) expect(names).not.toContain(own);
      expect(amy.rig.hood?.up).toBeTruthy(); // made on the page, with her head as measured there
      lib.refitOutfit(ref.rig, outfit, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
    }, 60000);

    if (want.newest) it('puts on only the newest of changes asked for while one is building', async () => {
      const outfit = base('polo');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(outfit);
      const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
      const second = fitter.refit(lib.withCoat(outfit, '#4b4a32')); // asked for while the jumper is in the worker
      await Promise.all([first, second]);
      expect(fitter.swaps).toHaveLength(1);
      expect(part(amy.rig, 'jumper')).toBeUndefined();
      expect(part(amy.rig, 'coat')).toBeTruthy();
      expect([...fitter.meshes.values()].every((m) => m.parent)).toBe(true); // the jumper made for the first, never on her, let go
      lib.refitOutfit(ref.rig, lib.withCoat(outfit, '#4b4a32'), { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
    }, 60000);

    if (want.page) it('fits her on the page when what the worker sent cannot be made, rather than losing the change', async () => {
      const outfit = base('polo');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const link = pageless();
      // A reply whose new mesh names a material there is no recipe for: making it on the page throws.
      const spoilt = { post: (msg) => link.post(msg).then((r) => (msg.type === 'fit' && r.meshes?.length ? { ...r, meshes: r.meshes.map((d) => ({ ...d, recipe: ['nonsense'] })) } : r)) };
      const fitter = new fit.Fitter(amy.rig, { link: spoilt });
      await fitter.adopt(outfit);
      const warn = console.warn;
      console.warn = () => {};
      try {
        await fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
      } finally {
        console.warn = warn;
      }
      expect(fitter.working).toBe(false);
      lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'jumper on, fitted on the page');
    }, 60000);

    if (want.day) {
      const [from, to] = want.day;
      it(`leaves her exactly as a fresh fitting on the page would, through a day of changes (steps ${from} to ${to})`, async () => {
        const steps = workerDay(base, lib);
        amy.rig.hoodIsUp = ref.rig.hoodIsUp = true;
        const fitter = await changesInWorker(kit, steps, [from, to]);
        expect(fitter.swaps).toHaveLength(to); // one for each change, the run so far's included
        amy.rig.hoodIsUp = ref.rig.hoodIsUp = false;
      }, 240000);
    }

    if (want.layers) {
      const [from, to] = want.layers;
      it(`leaves her exactly as a fresh fitting would, through layers on and off over dungarees (steps ${from} to ${to})`, async () => {
        await changesInWorker(kit, dungareesLayers(base, lib), [from, to]);
      }, 240000);
    }

    // One test for each top and part of its buttons, so each has its own time: the three in one ran past 240 s on a CI runner (#1883).
    if (want.buttons) {
      const [kind, from, to] = want.buttons;
      it(`keeps her dungarees through a button done and undone, as a fresh fitting would have her (${kind}, steps ${from} to ${to})`, async () => {
        await changesInWorker(kit, buttonDay(base, kind), [from, to], (outfit) => expect(amy.rig.lastFitting.kept, `${kind} ${outfit.poloOpen}`).toContain('dungarees'));
      }, 240000);
    }

    // A layer taken off kept built (#1835): the same jumper put back on is the same build, its mesh and all, and she is still exactly as a
    // fresh fitting would have her; a different jumper lets the kept one go, and is kept in its place when it comes off.
    if (want.kept) it('puts a jumper back on as it was kept, and lets it go for a different one', async () => {
      const day = base('polo', { bottoms: 'jeans', dungarees: true });
      const [blue, green] = [lib.withJumper(day, '#3b5a7a'), lib.withJumper(day, '#3f5a2e')];
      lib.refitOutfit(amy.rig, day, { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(day);
      const check = (outfit, label) => {
        lib.refitOutfit(ref.rig, outfit, { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), label);
      };
      await fitter.refit(blue);
      const first = part(amy.rig, 'jumper');
      await fitter.refit(day);
      expect(first.parent, 'off her').toBeNull();
      expect(amy.rig.keptOff.get('jumper').parts).toEqual([first]);
      check(day, 'taken off');
      await fitter.refit(blue);
      expect(part(amy.rig, 'jumper'), 'the same mesh').toBe(first);
      expect(amy.rig.lastFitting.kept).toContain('jumper');
      expect(amy.rig.lastFitting.built).not.toContain('jumper');
      expect(amy.rig.keptOff.has('jumper')).toBe(false);
      expect(fitter.last.meshes.map((d) => d.name), 'no new mesh sent for it').not.toContain('jumper');
      check(blue, 'put back on');
      await fitter.refit(day);
      let gone = 0;
      first.geometry.addEventListener('dispose', () => gone++);
      await fitter.refit(green);
      const second = part(amy.rig, 'jumper');
      expect(second).not.toBe(first);
      expect(amy.rig.lastFitting.built).toContain('jumper');
      expect(gone, 'the kept one let go').toBe(1);
      expect(amy.rig.keptOff.has('jumper')).toBe(false);
      expect([...fitter.meshes.values()]).not.toContain(first);
      check(green, 'a different one');
      await fitter.refit(day);
      expect(amy.rig.keptOff.get('jumper').parts).toEqual([second]);
      check(day, 'that one off');
    }, 240000);

    // The hood kept through a change under the coat (#1642): sized to her own head and hair, so a button or a jumper under the coat leaves it
    // as it is, and she is still exactly as a fresh fitting would have her.
    if (want.hood) it('keeps her hood through a button and a jumper under her coat', async () => {
      const outfit = lib.withCoat(base('polo', { ponytail: true, band: '#151515' }), '#4b4a32');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(outfit);
      const hood = amy.rig.hood;
      expect(hood?.up).toBeTruthy();
      for (const next of [{ ...outfit, poloOpen: 3 }, lib.withJumper({ ...outfit, poloOpen: 3 }, '#3b5a7a')]) {
        await fitter.refit(next);
        expect(amy.rig.lastFitting.kept).toContain('hood');
        expect(amy.rig.hood).toBe(hood);
        lib.refitOutfit(ref.rig, next, { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), JSON.stringify(next.poloOpen) + (next.jumper ?? ''));
      }
    }, 120000);

    // A garment readied before the swap (#1642): its mud and its shake's weights on it out of sight, and its shader the very one it would
    // have had put on her at the swap (another one is built in the frame she first shows in it).
    if (want.readies) it('readies a new garment before the swap with the same shader it would have had', async () => {
      const { GirlMud } = await import('../../src/effects/girlMud.ts');
      const { BodyShake } = await import('../../src/npc/bodyShakeView.ts');
      const outfit = base('polo');
      const keys = {};
      for (const [g, ahead] of [[amy, true], [ref, false]]) {
        new GirlMud(g.rig);
        g.rig.bodyShake = new BodyShake(g.rig, { figure: () => ({ bust: 1 }) });
        lib.refitOutfit(g.rig, outfit, { fresh: true });
        g.rig.bodyShake.update(1 / 60);
        if (ahead) {
          const fitter = new fit.Fitter(g.rig, { link: pageless() });
          await fitter.adopt(outfit);
          const made = [];
          const swapIn = fitter.swapIn.bind(fitter);
          fitter.swapIn = (o, r) => (made.push(...[...fitter.meshes.values()].filter((m) => !m.parent)), swapIn(o, r));
          await fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
          expect(made.map((m) => m.name)).toContain('jumper');
          for (const m of made) expect(m.geometry.attributes.shakeA, m.name).toBeTruthy(); // weighed before she wore it
        } else lib.refitOutfit(g.rig, lib.withJumper(outfit, '#3b5a7a'));
        g.rig.bodyShake.update(1 / 60);
        keys[ahead] = Object.fromEntries(g.rig.outfitParts.map((m) => [m.name, m.material.customProgramCacheKey()]));
        g.rig.onDressed = g.rig.mudAhead = g.rig.bodyShake = null;
      }
      expect(keys.true).toEqual(keys.false);
    }, 120000);

    // Her new meshes drawn ahead out of sight (#1832): each put on the stage as the first turn of a frame of its own, writing no colour or
    // depth and casting no shadow until the swap puts it on her, as a fresh fitting has her, and nothing left on the stage.
    if (want.ahead) it('draws a change ahead a mesh a frame, writing nothing and casting no shadow, until the swap puts it on her', async () => {
      const { DrawAhead } = await import('../../src/npc/drawAhead.ts');
      const { SwapQueue } = await import('../../src/npc/swapQueue.ts');
      const outfit = base('polo');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const stage = new THREE.Group();
      amy.rig.drawAhead = new DrawAhead(stage);
      const queue = new SwapQueue({ params: { budgetMs: 100 } }); // a budget nothing fills, so only the frames' first turns part them
      try {
        const fitter = new fit.Fitter(amy.rig, { link: pageless(), queue });
        await fitter.adopt(outfit);
        let done = false;
        const asked = fitter.refit(lib.withJumper(outfit, '#3b5a7a')).then(() => (done = true));
        const frames = [];
        let staged = [];
        while (!done && frames.length < 500) {
          await new Promise((r) => setTimeout(r, 0));
          const was = stage.children.length;
          const wasOn = amy.rig.lastFitting;
          if (!queue.run()) continue;
          const swapped = amy.rig.lastFitting !== wasOn;
          if (!swapped) staged = stage.children.map((m) => ({ m, writes: [m.material.colorWrite, m.material.depthWrite, m.castShadow] }));
          frames.push({ put: stage.children.length - was, swapped });
        }
        await asked;
        expect(staged.map((x) => x.m.name)).toEqual(expect.arrayContaining(['jumper']));
        for (const { m, writes } of staged) expect(writes, m.name).toEqual([false, false, false]);
        const putting = frames.filter((f) => f.put > 0);
        expect(putting.length).toBe(staged.length); // a frame each: the jumper and its collar
        for (const f of putting) expect(f.put).toBe(1);
        expect(frames.findIndex((f) => f.swapped)).toBeGreaterThan(frames.findLastIndex((f) => f.put > 0)); // after each had a frame drawn
        expect(stage.children).toHaveLength(0);
        for (const { m } of staged) {
          expect(amy.rig.outfitParts, m.name).toContain(m);
          expect([m.material.colorWrite, m.material.depthWrite, m.castShadow], m.name).toEqual([true, true, true]);
        }
        lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), 'in her jumper');
      } finally {
        amy.rig.drawAhead = null;
      }
    }, 120000);

    // What is on the stage is always taken off (#1832), however the change ends: a newer change asked for mid-way, a fitting on the page,
    // a hood waiting on the stage when she is fitted on the page, or the worker failing. Nothing is left on it drawn every frame, and
    // nothing goes on her still writing nothing.
    if (want.aheadEnds) describe('a change drawn ahead, however it ends (#1832)', () => {
      let DrawAhead;
      let SwapQueue;
      beforeAll(async () => {
        ({ DrawAhead } = await import('../../src/npc/drawAhead.ts'));
        ({ SwapQueue } = await import('../../src/npc/swapQueue.ts'));
      });
      // Amy in her polo with a stage and a queue, and a way to run frames until something holds.
      const staged = (link = pageless()) => {
        const outfit = base('polo');
        lib.refitOutfit(amy.rig, outfit, { fresh: true });
        const stage = new THREE.Group();
        amy.rig.drawAhead = new DrawAhead(stage);
        const queue = new SwapQueue({ params: { budgetMs: 100 } });
        const fitter = new fit.Fitter(amy.rig, { link, queue });
        const until = async (done, most = 500) => {
          for (let i = 0; i < most && !done(); i++) {
            await new Promise((r) => setTimeout(r, 0));
            queue.run();
          }
          expect(done()).toBe(true);
        };
        return { outfit, stage, fitter, until };
      };
      // Every mesh she wears draws as it should: none still writing nothing or casting no shadow from the stage.
      const drawsAll = (rig) => {
        const off = [];
        for (const p of rig.outfitParts)
          p.traverse((o) => o.isMesh && (!o.material.colorWrite || !o.material.depthWrite) && off.push(o.name));
        return off;
      };
      afterEach(() => (amy.rig.drawAhead = null));

      it('takes off what a newer change no longer wants, and puts the coat and its hood on her drawing', async () => {
        const { outfit, stage, fitter, until } = staged();
        await fitter.adopt(outfit);
        const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
        await until(() => stage.children.length > 0); // the jumper on the stage
        const dropped = [...stage.children];
        const letGo = new Set();
        for (const m of dropped) m.geometry.addEventListener('dispose', () => letGo.add(m));
        const second = fitter.refit(lib.withCoat(outfit, '#4b4a32'));
        let done = false;
        const both = Promise.all([first, second]).then(() => (done = true));
        let hoodStaged = false;
        await until(() => ((hoodStaged ||= (amy.rig.hoodAhead?.parts ?? []).some((p) => amy.rig.drawAhead.has(p))), done));
        await both;
        expect(hoodStaged).toBe(true); // the coat's hood was drawn ahead too
        expect(stage.children).toHaveLength(0);
        expect(part(amy.rig, 'jumper')).toBeUndefined();
        expect(dropped.filter((m) => !letGo.has(m)).map((m) => m.name)).toEqual([]); // the jumper's pieces let go, not left for good
        expect(drawsAll(amy.rig)).toEqual([]);
        lib.refitOutfit(ref.rig, lib.withCoat(outfit, '#4b4a32'), { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
      }, 120000);

      it('takes everything off when she is fitted on the page mid-way, a hood waiting on the stage included', async () => {
        const { outfit, stage, fitter, until } = staged();
        await fitter.adopt(outfit);
        const coat = lib.withCoat(outfit, '#4b4a32');
        const asked = fitter.refit(coat);
        await until(() => (amy.rig.hoodAhead?.parts ?? []).some((p) => amy.rig.drawAhead.has(p)));
        lib.refitOutfit(amy.rig, coat); // fitted on the page while the hood is on the stage (a figure or hair change): it is the hood she gets
        let done = false;
        const both = Promise.all([asked, fitter.adopt(coat)]).then(() => (done = true));
        await until(() => done);
        await both;
        expect(stage.children).toHaveLength(0);
        expect(amy.rig.drawAhead.on.size).toBe(0);
        expect(drawsAll(amy.rig)).toEqual([]);
        const hood = amy.rig.outfitParts.filter((p) => /hood/i.test(p.name));
        expect(hood.length).toBeGreaterThan(0);
        for (const p of hood) p.traverse((o) => o.isMesh && expect(o.castShadow, o.name).toBe(true));
        lib.refitOutfit(ref.rig, coat, { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), 'coat on, fitted on the page');
      }, 120000);

      it('takes everything off when the worker fails mid-way, and fits her on the page', async () => {
        const link = pageless();
        let fits = 0;
        // The second change's fitting fails in the worker.
        const failing = { post: (msg) => (msg.type === 'fit' && ++fits === 3 ? Promise.resolve({ type: 'fit', error: 'gone' }) : link.post(msg)) };
        const { outfit, stage, fitter, until } = staged(failing);
        await fitter.adopt(outfit);
        const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
        await until(() => stage.children.length > 0);
        const warn = console.warn;
        console.warn = () => {};
        try {
          const second = fitter.refit(lib.withCoat(outfit, '#4b4a32'));
          await until(() => !fitter.working);
          await Promise.all([first, second]);
        } finally {
          console.warn = warn;
        }
        expect(fitter.link).toBe(null);
        expect(stage.children).toHaveLength(0);
        expect(amy.rig.drawAhead.on.size).toBe(0);
        expect(fitter.meshes.size).toBe(0);
        expect(drawsAll(amy.rig)).toEqual([]);
      }, 120000);
    });

    // Both girls putting jumpers on in the same second (#1642): one queue, its turns run a frame at a time on a clock each turn moves.
    if (want.budget) it("shares one frame's budget between two girls' changes, a few meshes a frame and never both swaps in one frame", async () => {
      const { SwapQueue } = await import('../../src/npc/swapQueue.ts');
      const outfit = base('polo');
      let t = 0;
      const queue = new SwapQueue({ params: { budgetMs: 2.5 }, now: () => t });
      const log = [];
      // Each girl's turns through the one queue, named, a mesh taking 1 ms of the clock and a swap 3.
      const theirs = (who) => ({
        add: (turn, o) =>
          queue.add(() => {
            const r = turn();
            t += o?.first ? 3 : 1;
            log.push(`${who} ${o?.first ? 'swap' : 'mesh'}`);
            return r;
          }, o),
      });
      const fitters = [amy, ref].map((g, i) => {
        lib.refitOutfit(g.rig, outfit, { fresh: true });
        return new fit.Fitter(g.rig, { link: pageless(), queue: theirs(['amy', 'jess'][i]) });
      });
      await Promise.all(fitters.map((f) => f.adopt(outfit)));
      let done = false;
      const asked = Promise.all(fitters.map((f) => f.refit(lib.withJumper(outfit, '#3b5a7a')))).then(() => (done = true));
      const frames = [];
      while (!done && frames.length < 500) {
        await new Promise((r) => setTimeout(r, 0)); // the worker's answers come in between frames
        const from = log.length;
        queue.run();
        if (log.length > from) frames.push(log.slice(from));
      }
      await asked;
      expect(log.filter((x) => x.endsWith('mesh')).sort()).toEqual(['amy mesh', 'amy mesh', 'jess mesh', 'jess mesh']); // the jumper and its collar each
      expect(frames.every((f) => f.length <= 3)).toBe(true); // the budget and one turn over it at most
      const swaps = frames.map((f, i) => [f, i]).filter(([f]) => f.some((x) => x.endsWith('swap')));
      expect(swaps).toHaveLength(2); // in two frames, not one
      for (const [f] of swaps) expect(f[0]).toMatch(/swap$/); // each the first of its frame
      for (const g of [amy, ref]) expect(part(g.rig, 'jumper')?.parent).toBeTruthy();
      same(snapshot(amy.rig), snapshot(ref.rig), 'both in their jumpers');
    }, 120000);
  });
}
