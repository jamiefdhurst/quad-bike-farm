import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KINDS, KNOWN_MAKERS, LINEUP_FILE, SPAWN_FILE, builtSummary, checkBuilt, installBuildCounter, programWords, readBuilt, seedRandom } from '../tools/builtInPlay.mjs';

const rec = (maker, kind = 'geometry', frame = 1, doing = '') => ({ maker, kind, frame, doing });

describe('what is built in a frame of play (#1787)', () => {
  it('fails a maker not on the list, naming it and what the run was doing', () => {
    const r = checkBuilt({ records: [rec('fitBelts src/npc/belts.js', 'geometry', 1, 'riding farm300'), rec('fitBelts src/npc/belts.js', 'geometry', 2, 'riding farm300')], frames: 10 }, {});
    expect(r.failures).toEqual(['built in play: fitBelts src/npc/belts.js made 2 geometries in 2 frames, while riding farm300']);
    expect(r.total).toBe(2);
  });

  it('passes any maker in a file on the list', () => {
    const known = { 'src/npc/belts.js': { makes: 'a belt every frame', issue: 1781 } };
    const r = checkBuilt({ records: [rec('fitBelts src/npc/belts.js')] }, known);
    expect(r.failures).toEqual([]);
    expect(r.stale).toEqual([]);
  });

  it('leaves out what the console\'s spawn builds on purpose, and still fails the same maker built by anything else (#2006)', () => {
    const spawned = { ...rec('QuadUnit src/vehicle/quadUnit.ts', 'geometry', 1, 'spawning'), spawn: true };
    const r = checkBuilt({ records: [spawned, spawned, rec('QuadUnit src/vehicle/quadUnit.ts', 'material', 2, 'delivering')], frames: 10 }, {});
    expect(r.failures).toEqual(['built in play: QuadUnit src/vehicle/quadUnit.ts made 1 material in 1 frames, while delivering']);
    expect(r.total).toBe(1);
    expect(r.spawned).toBe(2);
    expect(builtSummary(r, {})).toContain('2 more built by `spawn` or the kit line-up on purpose, not counted (#2006, #1895).');
    expect(checkBuilt({ records: [spawned] }, {}).failures).toEqual([]);
  });

  it('fails the lines of an issue none of whose files built anything, so the list only shrinks', () => {
    const known = {
      'src/npc/belts.js': { makes: 'a belt every frame', issue: 1781 },
      'src/vehicle/finchModel.js': { makes: 'a Finch, when a visitor brings one', issue: 1801 },
      'src/vehicle/bruinDetail.js': { makes: 'a Bruin, when a visitor brings one', issue: 1801 },
    };
    // A run that built a Bruin and no Finch: the Finch's line holds, as another run may build one.
    expect(checkBuilt({ records: [rec('fitBelts src/npc/belts.js'), rec('addBruinFront src/vehicle/bruinDetail.js')] }, known).stale).toEqual([]);
    const r = checkBuilt({ records: [rec('addBruinFront src/vehicle/bruinDetail.js')] }, known);
    expect(r.stale).toEqual(['built in play: src/npc/belts.js is in KNOWN_MAKERS (tools/builtInPlay.mjs) under #1781, and nothing under #1781 built anything: take its lines out']);
  });

  it('names what each maker on the list makes and the issue that will take it off', () => {
    for (const [maker, v] of Object.entries(KNOWN_MAKERS)) {
      expect(maker, maker).toMatch(/^(\S+ )?src\/\S+\.(js|ts)$/); // a file, or a function in game.ts
      expect(typeof v.makes, maker).toBe('string');
      expect(v.makes.length, maker).toBeGreaterThan(5);
      expect(Number.isInteger(v.issue), maker).toBe(true);
    }
  });

  it('lists no helmet: each girl\'s worn and loose helmets are made at load (#1831)', () => {
    expect(Object.keys(KNOWN_MAKERS)).not.toContain('src/npc/helmetModel.ts');
  });

  it('holds game.ts to the functions on the list, not the whole file', () => {
    const known = { 'Game.frame src/game.ts': { makes: 'programs as it draws', issue: 1805 } };
    const r = checkBuilt({ records: [rec('Game.frame src/game.ts', 'program'), rec('Game.updateThing src/game.ts')] }, known);
    expect(r.failures).toEqual(['built in play: Game.updateThing src/game.ts made 1 geometry in 1 frames, while between the steps']);
    expect(r.makers.find((m) => m.maker === 'Game.frame src/game.ts').issue).toBe(1805);
  });

  it('fails a build with no game function on its stack', () => {
    const r = checkBuilt({ records: [rec('(not the game)', 'texture')] }, { 'src/a.js': { makes: 'things', issue: 1 } });
    expect(r.failures).toEqual(['built in play: (not the game) made 1 texture in 1 frames, while between the steps']);
  });

  it('says what each program it fails on is: its material, what is drawn with it and how it differs (#1950)', () => {
    const program = { ...rec('Game.frame src/game.ts', 'program', 1, 'scene tankDipDark'), program: 7, material: 'MeshBasicMaterial', on: 'Mesh < fuel < tank-neck', differs: { more: [], less: ['#define OPAQUE'] } };
    const r = checkBuilt({ records: [program] }, {});
    expect(r.failures).toEqual([
      'built in play: Game.frame src/game.ts made 1 program in 1 frames, while scene tankDipDark\n      program: MeshBasicMaterial on Mesh < fuel < tank-neck; the nearest has and it has not: #define OPAQUE (scene tankDipDark)',
    ]);
    expect(programWords({ material: 'MeshDepthMaterial', differs: { more: ['a', 'b', 'c'], less: [] } }, 2)).toBe(
      "MeshDepthMaterial on nothing in the scene (a shadow's own, or gone by the next frame); it has and the nearest before it has not: a | b and 1 more",
    );
  });

  it('sums it up for the job summary', () => {
    const known = { 'src/a.js': { makes: 'things', issue: 1 } };
    const r = checkBuilt({ records: [rec('a src/a.js'), rec('a src/a.js', 'material', 2), rec('b src/b.js', 'program', 3)], frames: 40 }, known);
    const s = builtSummary(r, known);
    expect(s).toContain('3 things built in 40 frames of play; 1 known makers left in `KNOWN_MAKERS` (tools/builtInPlay.mjs), under 1 issues; the list only shrinks.');
    expect(s).toContain('| `a src/a.js` | 1 geometry, 1 material | 2 | #1 |');
    expect(s).toContain('| `b src/b.js` | 1 program | 1 | **new** |');
  });

  it('seeds the page\'s Math.random, the same each time', () => {
    const was = Math.random;
    try {
      seedRandom(1787);
      const a = [Math.random(), Math.random(), Math.random()];
      seedRandom(1787);
      expect([Math.random(), Math.random(), Math.random()]).toEqual(a);
      expect(a.every((x) => x >= 0 && x < 1)).toBe(true);
    } finally {
      Math.random = was;
    }
  });

  describe('the counter in the page', () => {
    const saved = {};
    const nextFrame = [];
    // A context as far as the counter reads it: a program is its shaders' sources.
    class GL {
      getAttachedShaders(p) { return p.shaders; }
      getShaderSource(shader) { return shader; }
      linkProgram(p) { p.linked = true; }
    }
    beforeAll(() => {
      for (const k of ['window', 'requestAnimationFrame', 'game', 'WebGL2RenderingContext']) saved[k] = globalThis[k];
      globalThis.window = globalThis;
      globalThis.requestAnimationFrame = (fn) => nextFrame.push(fn);
      globalThis.WebGL2RenderingContext = GL;
      installBuildCounter(KINDS);
    });
    afterAll(() => {
      for (const flag of Object.keys(KINDS)) delete Object.prototype[flag];
      for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
    });
    // As three.js marks what it makes, in its constructors.
    class Geometry { constructor() { this.isBufferGeometry = true; } }
    class Material { constructor() { this.isMaterial = true; } }

    it('counts nothing until it is turned on, and nothing while the game is paused', () => {
      new Geometry();
      expect(window.__built.records).toEqual([]);
      window.__built.on = true;
      globalThis.game = { isPaused: () => true };
      new Geometry();
      expect(window.__built.records).toEqual([]);
      expect(window.__built.paused).toBe(1);
      globalThis.game = { isPaused: () => false };
      window.smokeDoing = 'scene barnlights';
      const m = new Material();
      expect(window.__built.records.map((r) => [r.kind, r.doing])).toEqual([['material', 'scene barnlights']]);
      expect(m.isMaterial).toBe(true); // reads as before
      expect({}.isMaterial).toBe(undefined); // and on anything else, as before
      window.__built.on = false;
    });

    it('names a program linked in play by its material, what draws with it and how it differs from the nearest before it (#1950)', () => {
      const gl = new GL();
      const standard = '#define STANDARD\n#define OPAQUE\nvoid main() {}';
      gl.linkProgram({ shaders: ['#define BASIC\nvoid main() {}'] }); // behind the card: compared with, never recorded
      gl.linkProgram({ shaders: [standard] });
      const was = window.__built.records.length;
      window.__built.on = true;
      const p = { shaders: [`${standard.replace('#define OPAQUE\n', '')}\nfloat late;\n#define USE_EMISSIVEMAP`] };
      const neck = { name: 'tank-neck', type: 'Group' };
      const material = { type: 'MeshStandardMaterial', name: '' };
      const fuel = { name: 'fuel', type: 'Mesh', material, parent: neck };
      globalThis.game = {
        isPaused: () => false,
        renderer: { info: { programs: [{ program: p, name: 'MeshStandardMaterial' }] }, properties: { get: (m) => (m === material ? { programs: new Map([['key', { program: p }]]) } : {}) } },
        scene: { traverse: (fn) => [neck, fuel].forEach(fn) },
      };
      gl.linkProgram(p);
      expect(p.linked).toBe(true);
      for (const fn of nextFrame.splice(0)) fn();
      const [r, ...rest] = readBuilt().records.slice(was);
      expect(rest).toEqual([]);
      expect(r).toMatchObject({ kind: 'program', material: 'MeshStandardMaterial', on: 'fuel < tank-neck', differs: { more: ['#define USE_EMISSIVEMAP', 'float late;'], less: ['#define OPAQUE'] } });
    });

    it('names the first of the game\'s own functions on the stack, without its line', () => {
      const stack = [
        'Error',
        '    at note (http://localhost:5180/tools/builtInPlay.mjs:40:19)',
        '    at new BufferGeometry (http://localhost:5180/node_modules/.vite/deps/three.module.js?v=1:4000:5)',
        '    at ribbonGeometry (http://localhost:5180/src/vehicle/detail/belts.js?t=17:27:10)',
        '    at http://localhost:5180/src/game.ts:11370:4',
      ].join('\n');
      expect(window.__built.makerOf(stack)).toBe('ribbonGeometry src/vehicle/detail/belts.js');
      expect(window.__built.makerOf('Error\n    at http://localhost:5180/src/game.ts:11370:4')).toBe('(anon) src/game.ts');
      // An aliased method, a getter and a constructor are named too, not passed over for a caller further up.
      expect(window.__built.makerOf('Error\n    at Foo.bar [as baz] (http://localhost:5180/src/world/a.js:1:1)')).toBe('Foo.bar [as baz] src/world/a.js');
      expect(window.__built.makerOf('Error\n    at get mesh (http://localhost:5180/src/world/b.js?t=1:2:3)')).toBe('get mesh src/world/b.js');
      expect(window.__built.makerOf('Error\n    at new Foo (http://localhost:5180/src/world/c.js:3:4)')).toBe('Foo src/world/c.js');
      expect(window.__built.makerOf('Error\n    at x (http://localhost:5180/node_modules/three.js:1:1)')).toBe('(not the game)');
      // The spawn's own (#2006): its file anywhere on the stack, however deep the vehicle's builders are below it; nothing else.
      expect(window.__built.spawnOf(`Error\n    at new QuadUnit (http://localhost:5180/src/vehicle/quadUnit.ts:1:1)\n    at spawnVehicle (http://localhost:5180${SPAWN_FILE}?t=3:9:9)`)).toBe(true);
      expect(window.__built.spawnOf('Error\n    at new QuadUnit (http://localhost:5180/src/vehicle/quadUnit.ts:1:1)\n    at buildDelivery (http://localhost:5180/src/farm/deliveryJoin.ts:9:9)')).toBe(false);
      // The kit line-up (#1895) builds every kit piece on purpose; the same kit builder called from anywhere else is counted.
      expect(window.__built.spawnOf(`Error\n    at buildLamp (http://localhost:5180/src/vehicle/detail/lamps.ts:1:1)\n    at KitLineup.show (http://localhost:5180${LINEUP_FILE}:9:9)`)).toBe(true);
      expect(window.__built.spawnOf('Error\n    at buildLamp (http://localhost:5180/src/vehicle/detail/lamps.ts:1:1)\n    at buildCrag (http://localhost:5180/src/vehicle/cragModel.ts:9:9)')).toBe(false);
    });
  });
});
