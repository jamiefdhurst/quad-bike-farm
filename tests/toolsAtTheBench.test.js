import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TOOLS, TOOL_BY_ID } from '../src/items/toolKit.ts';
import { TOOL_SHAPES } from '../src/items/toolShapes.ts';
import { lookAt, offAim } from '../src/workshop/partReach.ts';
import { SHUT_WORDS } from '../src/workshop/toolBoard.ts';
import { vehiclesFor } from './helpers/partReach.js';
import { benchKinds, frame, playStandIn, readyFor, settle } from './helpers/playByHand.js';

// At the bench the toolbox's tools hang on the board, and the toolbox is for the yard (#2188). Jamie, 24 December 2026: "Difficult to get
// things from the toolbox when it's on the bench". With the toolbox on the bench its tools hang each in a place of its own on the board over
// it, where a look a little off one still takes it; picked up, they go with it into its trays, and put back they hang again.

const BOX_TOOLS = TOOLS.filter((t) => t.home === 'box');
const EYE = 1.62; // your eye's height (player/playerParams.ts)

/** The words of a prompt, whichever shape it is in (interaction/prompt.ts). */
const words = (p) => (typeof p === 'string' ? p : p?.action ?? p?.info ?? p?.text ?? '');

/** Whether an act is offered now: one with no `isAvailable` always is. */
const avail = (a) => a.isAvailable?.() ?? true;

/** The act that takes `tool` into your hands now: off the board, or out of the toolbox's trays. */
function takerOf(s, tool) {
  const want = [`Take the ${tool.name} down`, `Take the ${tool.name} out of the toolbox`];
  return s.items.find((a) => avail(a) && want.includes(words(a.prompt()))) ?? null;
}

/** Where you'd stand at the bench to take a thing at `at`: square in front of it, as far out from the board as a girl stands to reach it. */
function standFor(s, at) {
  const b = s.board.board;
  b.updateMatrixWorld(true);
  const along = b.worldToLocal(at.clone()).x;
  const out = b.worldToLocal(new THREE.Vector3(s.board.stand.x, 0, s.board.stand.z)).z;
  const eye = b.localToWorld(new THREE.Vector3(along, 0, out));
  eye.y = s.game.world.heightAt(eye.x, eye.z) + EYE;
  return eye;
}

/** The middle of an act's target, in the world. */
const middle = (a) => new THREE.Box3().setFromObject(a.target).getCenter(new THREE.Vector3());

describe('the toolbox\'s tools at the bench (#2188)', () => {
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
  let built;
  beforeAll(async () => {
    [built] = await vehiclesFor(['farm300']);
  });

  /** The Farm 300 at the bench with a job by hand begun from the bench's menu, the toolbox on the bench beside it. */
  const atBenchWithJob = () => {
    const s = playStandIn(built);
    const kind = benchKinds(s).includes('plug') ? 'plug' : benchKinds(s)[0];
    readyFor(s, kind);
    s.bench.unit = s.unit;
    s.bench.job = null;
    s.bench.begin(kind);
    if (s.bench.unit) s.bench.close();
    settle(s, 0.6);
    expect(s.bench.hand?.active, 'a job by hand is on at the bench').toBe(true);
    return s;
  };

  it('takes each of the box\'s tools with a look 3 degrees off it, with the toolbox on the bench and a job by hand on', () => {
    const s = atBenchWithJob();
    const missed = [];
    for (const tool of BOX_TOOLS) {
      const taker = takerOf(s, tool);
      if (!taker) {
        missed.push(`${tool.name}: nothing offers it`);
        continue;
      }
      const at = middle(taker);
      const eye = standFor(s, at);
      for (let k = 0; k < 8; k++) {
        const got = lookAt(eye, offAim(eye, at, 3, k), { items: s.items, range: 3.2 }, s.game.interaction);
        if (got !== taker) missed.push(`${tool.name}, look ${k}: ${got ? words(got.prompt()) : 'nothing'}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('gives every tool whose home is the box its own place on the board, no two targets within a target\'s width', () => {
    const s = atBenchWithJob();
    const targets = BOX_TOOLS.map((tool) => ({ tool, taker: takerOf(s, tool) }));
    for (const { tool, taker } of targets) {
      expect(taker, tool.name).toBeTruthy();
      expect(words(taker.prompt()), tool.name).toBe(`Take the ${tool.name} down`);
      let o = taker.target;
      while (o && o !== s.board.board) o = o.parent;
      expect(o, `${tool.name} hangs on the board`).toBe(s.board.board);
    }
    // Every tool on the board, the board's own included: no two targets' middles closer than the wider of the two targets.
    const all = TOOLS.map((tool) => ({ tool, taker: takerOf(s, tool) })).filter((t) => t.taker);
    const close = [];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [a, b] = [all[i], all[j]];
        const size = (t) => new THREE.Box3().setFromObject(t.taker.target).getSize(new THREE.Vector3());
        const wide = Math.max(size(a).x, size(b).x);
        const d = middle(a.taker).distanceTo(middle(b.taker));
        if (d < wide) close.push(`${a.tool.name} and ${b.tool.name}: ${d.toFixed(3)} m apart, ${wide.toFixed(3)} m wide`);
      }
    }
    expect(close).toEqual([]);
  });

  it('stands the toolbox shut through the job, and its prompt says its tools are on the board', () => {
    const s = atBenchWithJob();
    expect(s.box.open).toBe(0);
    expect(s.board.shutForJob()).toBe(true); // the toolbox's own prompt reads it (workshop/benchHost.ts)
    expect(SHUT_WORDS).toBe('Its tools are on the board while you work at the bench');
    s.bench.hand.stop();
    expect(s.board.shutForJob(), "the job done, it can be picked up again").toBe(false);
  });

  it('hangs a box tool back on its own place with E on the board, and a board tool on its outline', () => {
    const s = atBenchWithJob();
    const take = (tool) => takerOf(s, TOOL_BY_ID[tool]).interact();
    take('pliers');
    expect(s.board.kit.held()).toBe('pliers');
    const hang = s.items.find((a) => avail(a) && a.target === s.board.boardProxy);
    expect(hang.prompt()).toEqual({ action: 'Hang the pliers on its outline', keys: [['G', 'Put it down']] });
    hang.interact();
    expect(s.board.kit.place('pliers')).toBe('box'); // with the box, hung on the board while the box is on the bench
    expect(s.board.models.pliers.parent).toBe(s.board.board);
    // Nothing offers to put it in the toolbox while the box is on the bench: its place is on the board.
    take('pliers');
    expect(s.items.find((a) => avail(a) && words(a.prompt()) === 'Put the pliers in the toolbox')).toBeUndefined();
    hang.interact();
    take('hammer');
    expect(hang.prompt()).toEqual({ action: 'Hang the hammer on its outline', keys: [['G', 'Put it down']] });
    hang.interact();
    expect(s.board.kit.place('hammer')).toBe('board');
  });

  it('takes its tools into its trays when the toolbox is picked up, and hangs them again when it goes back on the bench, leaving one held, one left on a vehicle and one Jess has', () => {
    const s = playStandIn(built);
    frame(s);
    const kit = s.board.kit;
    const onBoard = (id) => s.board.models[id].parent === s.board.board;
    const inTray = (id) => !!s.board.models[id].parent?.userData?.boxSlot;
    // One in your hands, one left lying on the vehicle's rack, one Jess has borrowed off the board.
    kit.takeOut('pliers');
    const rack = s.unit.quad.model.getWorldPosition(new THREE.Vector3());
    kit.put('wireBrush', 'ground', { x: rack.x, y: rack.y + 0.9, z: rack.z, yaw: 0 });
    expect(s.board.forceBorrow('jess', 'flatScrewdriver')).toMatch(/off to borrow/);
    kit.put('flatScrewdriver', 'jess'); // she has it (the walk to the board is the girls' own)
    s.board.sync();
    const rest = BOX_TOOLS.map((t) => t.id).filter((id) => !['pliers', 'wireBrush', 'flatScrewdriver'].includes(id));
    for (const id of rest) expect(onBoard(id), `${id} on the board with the box on the bench`).toBe(true);
    s.box.pickUp(s.game.camera);
    frame(s);
    for (const id of rest) {
      expect(inTray(id), `${id} in the box's trays or well once it is picked up`).toBe(true);
      expect(kit.place(id)).toBe('box');
    }
    expect([kit.place('pliers'), kit.place('wireBrush'), kit.place('flatScrewdriver')]).toEqual(['held', 'ground', 'jess']);
    s.game.tools = { ...s.game.tools };
    s.box.putDown(new THREE.Vector3(s.game.world.layout.toolbox.x, 0, s.game.world.layout.toolbox.z), 0);
    frame(s);
    for (const id of rest) expect(onBoard(id), `${id} hung again`).toBe(true);
    expect([kit.place('pliers'), kit.place('wireBrush'), kit.place('flatScrewdriver')]).toEqual(['held', 'ground', 'jess']);
    expect(s.board.models.pliers.parent).toBe(s.game.camera);
    // Never in two places: each model has one parent, and the kit one place.
    for (const t of TOOLS) expect(s.board.models[t.id].parent === s.board.board && kit.place(t.id) === 'ground').toBe(false);
  });

  it('packs a board tool put in the toolbox at the bench out of sight in it, and hangs it on its outline when the box comes back to the bench', () => {
    const s = playStandIn(built);
    frame(s);
    const kit = s.board.kit;
    takerOf(s, TOOL_BY_ID.footPump).interact();
    const put = s.items.find((a) => avail(a) && words(a.prompt()) === 'Put the foot pump in the toolbox');
    expect(put).toBeTruthy();
    put.interact();
    frame(s);
    expect(kit.place('footPump')).toBe('box');
    expect(s.board.models.footPump.parent).toBeNull(); // in the shut box
    s.box.pickUp(s.game.camera);
    frame(s);
    expect(kit.place('footPump')).toBe('box'); // it goes with the box
    s.box.putDown(new THREE.Vector3(s.game.world.layout.toolbox.x, 0, s.game.world.layout.toolbox.z), 0);
    frame(s);
    expect(kit.place('footPump')).toBe('board'); // unpacked onto its outline
    expect(s.board.models.footPump.parent).toBe(s.board.board);
  });

  it('hangs a board tool packed in the toolbox on its outline when the farm loads with the box on the bench', () => {
    const s = playStandIn(built);
    frame(s);
    const kit = s.board.kit;
    const saved = kit.toJSON();
    saved.tools.footPump = { ...saved.tools.footPump, place: 'box' }; // as main's code saved a farm with the pump packed and the box on the bench
    s.board.hanging = false; // as the board is built before the bench in the game
    s.board.restore(saved);
    frame(s);
    frame(s);
    expect(kit.place('footPump')).toBe('board');
    expect(s.board.models.footPump.parent).toBe(s.board.board);
  });

  it('leaves the yard as it was: the box open by a vehicle lays its tools in its trays and takes them from there', () => {
    const s = playStandIn(built, { yard: true });
    frame(s);
    expect(s.box.open).toBe(1);
    for (const t of BOX_TOOLS) {
      expect(s.board.models[t.id].parent?.userData?.boxSlot, t.id).toBe(t.id);
      expect(words(takerOf(s, t)?.prompt()), t.name).toBe(`Take the ${t.name} out of the toolbox`);
    }
  });

  it('has Jess borrow a box tool hanging on the board, and Amy put one left lying back on its place on the board', () => {
    const s = playStandIn(built);
    frame(s);
    const kit = s.board.kit;
    const walks = [];
    const girl = (id) => ({
      character: { id }, root: { position: new THREE.Vector3(s.board.stand.x, 0, s.board.stand.z + 3) }, params: { borrowToolWeight: 1 },
      availability: () => ({ free: true }), voice: { say: vi.fn() }, chance: () => () => 0,
      sneakTo: (at, then) => (walks.push(at), then(), true),
    });
    expect(kit.borrowable(true)).toContain('pliers'); // a box tool hanging on the board, with the box on the bench
    expect(kit.borrowable(false)).not.toContain('pliers'); // in the box anywhere else
    s.game.companions.push(girl('jess'));
    s.board.handleBorrow({ girl: 'jess', tool: 'pliers' });
    expect(walks.at(-1)).toEqual(s.board.stand);
    expect(kit.place('pliers')).toBe('jess');
    kit.put('pliers', 'ground', { x: s.board.stand.x + 2, z: s.board.stand.z + 2, yaw: 0 });
    s.board.sync();
    s.board.tidy(girl('amy'), 'tool:pliers', () => {});
    expect(walks.at(-1)).toEqual(s.board.stand); // to the board, where it hangs while the box is on the bench
    expect(kit.place('pliers')).toBe('box');
    expect(s.board.models.pliers.parent).toBe(s.board.board);
    expect(TOOL_SHAPES.pliers).toBeTruthy();
  });
});
