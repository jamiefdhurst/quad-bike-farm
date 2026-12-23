import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { join } from 'node:path';
import { ToolKit, TOOLS, TOOL_IDS, TOOL_BY_ID, PANEL_TOOLS, KIT_SLOTS, toolsFor, missingText, DEFAULT_TOOL_KIT_PARAMS, TOOL_KIT_PARAM_RANGES } from '../src/items/toolKit.ts';
import { JOBS } from '../src/workshop/benchJobs.ts';
import { stepTool, benchTools } from '../src/workshop/benchMenu.ts';
import { forLayout, validSave, writeSave, readSave } from '../src/farm/farmSave.ts';
import { Bench } from '../src/workshop/bench.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { ToolBoard } from '../src/workshop/toolBoard.ts';
import { OFFER_KINDS } from '../src/npc/chooser.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { readSource } from '../tools/sourceFiles.mjs';

// A real tool kit (#517): each tool lives in the toolbox or on the board over the bench, a job needs its tools to hand, out in the field
// only what is in the box you carried, a tool taken out and not put back is missing, and the farm keeps where every tool is.

const where = { x: 5, z: -3, yaw: 0.4 };

describe('the tool kit', () => {
  it('has every tool the issue names, each living in the box or on the board, with a range for every tunable', () => {
    const names = TOOLS.map((t) => t.name);
    for (const n of ['plug spanner', '10 mm spanner', '13 mm spanner', 'feeler gauge', 'pliers', 'tyre levers', 'foot pump', 'tyre gauge', 'socket set', 'flat screwdriver', 'cross-head screwdriver']) {
      expect(names).toContain(n);
    }
    for (const t of TOOLS) expect(['box', 'board']).toContain(t.home);
    expect(Object.keys(TOOL_KIT_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_TOOL_KIT_PARAMS).sort());
  });

  it('starts with every tool where it lives', () => {
    const kit = new ToolKit();
    for (const t of TOOLS) expect(kit.place(t.id)).toBe(t.home);
  });

  it('names a tool in the glossary for every tool, and every kit slot a panel job or bench step asks for is filled by a tool', () => {
    const glossary = fs.readFileSync(join(import.meta.dirname, '..', 'docs/glossary.md'), 'utf8');
    for (const t of TOOLS) expect(glossary, t.name).toContain(t.name);
    for (const slots of Object.values(PANEL_TOOLS)) for (const s of slots) expect(toolsFor(s), s).not.toBeNull();
    // The bench's slots the kit doesn't fill are its fixtures, always there.
    const fixtures = benchTools(JOBS).filter((s) => !KIT_SLOTS.includes(s));
    expect(fixtures.sort()).toEqual(['clamp', 'compressor', 'drill', 'hoist', 'jack', 'parts washer', 'valve core tool', 'vice'].sort());
  });

  it('wants a job\'s tools to hand: at the bench the box, the board and your hands', () => {
    const kit = new ToolKit();
    expect(kit.missing(['socket set', 'plug spanner'], true)).toBeNull(); // the socket set is on the board, the plug spanner in the box
    kit.put('plugSpanner', 'ground', where);
    expect(kit.missing(['plug spanner'], true)).toMatchObject({ slot: 'plug spanner', id: 'plugSpanner', place: 'ground' });
    expect(kit.takeOut('plugSpanner')).toBe(true); // picked up where it lay: in your hands, it is to hand
    expect(kit.missing(['plug spanner'], true)).toBeNull();
    // A slot several tools fill takes any of them.
    kit.put('spanner10', 'ground', where);
    expect(kit.missing(['spanner'], true)).toBeNull();
    kit.put('spanner13', 'jess');
    expect(kit.missing(['spanner'], true)).toMatchObject({ slot: 'spanner' });
    // A fixture (the jack, the vice) is always there.
    expect(kit.missing(['jack', 'vice', 'hoist'], true)).toBeNull();
  });

  it('out in the field, does a job only with what is in the box you carried there, so you go back for one on the board', () => {
    const kit = new ToolKit();
    expect(kit.missing(PANEL_TOOLS['act:service'], false)).toBeNull(); // the plug spanner and feeler gauge live in the box
    const m = kit.missing(PANEL_TOOLS['act:puncture'], false); // the socket set, tyre levers and pump live on the board
    expect(m).toMatchObject({ slot: 'socket set', place: 'board' });
    expect(missingText(m, false)).toBe("This wants the socket set, and it isn't in the toolbox: on the board over the bench");
    // Fetched from the board and put in the box, they go with it.
    for (const id of ['socketSet', 'tyreLevers', 'footPump']) {
      expect(kit.takeOut(id)).toBe(true);
      expect(kit.putInBox()).toBe(id);
    }
    expect(kit.missing(PANEL_TOOLS['act:puncture'], false)).toBeNull();
  });

  it('leaves a tool you take out and don\'t put back missing next time, lying where you put it down', () => {
    const kit = new ToolKit();
    expect(kit.takeOut('pliers')).toBe(true);
    expect(kit.takeOut('spanner10')).toBe(false); // one at a time
    kit.putDown({ x: 40, z: 12, yaw: 1 });
    expect(kit.at.pliers).toMatchObject({ place: 'ground', x: 40, z: 12 });
    expect(kit.inPlace('box')).not.toContain('pliers');
    expect(kit.whyNot(PANEL_TOOLS['act:cable'], false)).toBe("This wants the pliers, and it isn't in the toolbox: it was left lying somewhere");
    expect(kit.whyNot(PANEL_TOOLS['act:cable'], true)).toBe("This wants the pliers, and there's none to hand: it was left lying somewhere");
  });

  it('hangs back on its outline only a tool that lives on the board', () => {
    const kit = new ToolKit();
    kit.takeOut('pliers');
    expect(kit.hangUp()).toBeNull();
    expect(kit.held()).toBe('pliers');
    kit.putInBox();
    kit.takeOut('hammer');
    expect(kit.hangUp()).toBe('hammer');
    expect(kit.place('hammer')).toBe('board');
  });

  it('lets Jess borrow a tool off the board as an offer, keep it till asked, and give it back', () => {
    expect(OFFER_KINDS.borrowTool).toBeTruthy();
    const weight = (id) => CHARACTERS.find((c) => c.id === id).params.borrowToolWeight;
    expect(weight('jess')).toBeGreaterThan(0);
    expect(weight('amy')).toBe(0);
    const kit = new ToolKit();
    const girls = [{ id: 'jess', free: true, weight: 0.6, distance: 10 }, { id: 'amy', free: true, weight: 0, distance: 5 }];
    expect(kit.offers({ girls, pick: () => 0 })).toEqual([]); // not at the start of a game
    kit.update(DEFAULT_TOOL_KIT_PARAMS.borrowAfter + 1);
    const offers = kit.offers({ girls, pick: () => 0 });
    expect(offers).toEqual([{ key: 'borrowTool', girl: 'jess', tool: kit.borrowable()[0], weight: 0.6 }]);
    expect(kit.offers({ girls: [{ ...girls[0], distance: 500 }] })).toEqual([]); // too far from the board
    const e = kit.take(offers[0]);
    expect(e).toEqual({ type: 'borrow', girl: 'jess', tool: offers[0].tool });
    expect(kit.offers({ girls })).toEqual([]); // the cooldown
    expect(kit.update(0)).toEqual([]); // the module never starts it itself
    expect(kit.borrowed(e.tool)).toBe(true);
    expect(kit.keeping('jess')).toEqual([e.tool]);
    expect(kit.askFor(e.tool, where)).toBe(true);
    expect(kit.held()).toBe(e.tool);
    // Kept too long, she gives in: the game leaves it on the bench, not its outline.
    kit.putInBox();
    kit.put('hammer', 'board');
    kit.borrowed('hammer');
    expect(kit.update(DEFAULT_TOOL_KIT_PARAMS.keepFor + 1)).toEqual(['hammer']);
  });

  it('is kept by the farm save: every tool\'s place, one in your hands as at your feet and one Jess has as on the bench', () => {
    const kit = new ToolKit();
    kit.put('pliers', 'ground', { x: 40, z: 12, yaw: 1 });
    kit.put('socketSet', 'box');
    kit.takeOut('hammer');
    kit.borrowed('pointsFile');
    const data = JSON.parse(JSON.stringify(kit.toJSON({ x: 1, z: 2, yaw: 0 }, (id) => ({ x: id === 'pointsFile' ? 9 : 0, y: 1.8, z: 8, yaw: 0 }))));
    const back = new ToolKit();
    back.restore(data);
    expect(back.at.pliers).toEqual({ place: 'ground', x: 40, y: null, z: 12, yaw: 1 });
    expect(back.place('socketSet')).toBe('box');
    expect(back.at.hammer).toMatchObject({ place: 'ground', x: 1, z: 2 });
    expect(back.at.pointsFile).toMatchObject({ place: 'ground', x: 9, y: 1.8, z: 8 });
    for (const id of TOOL_IDS.filter((i) => !['pliers', 'socketSet', 'hammer', 'pointsFile'].includes(i))) expect(back.place(id)).toBe(TOOL_BY_ID[id].home);
    // Through the save itself, and a bad or old entry starts that tool at home.
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    writeSave(storage, { day: 2, farmSeed: 7, tools: { tools: { ...data.tools, wrench: { place: 'box' }, pliers: { place: 'moon' } } } });
    const read = readSave(storage);
    expect(validSave(read)).toBe(true);
    const fromSave = new ToolKit();
    fromSave.restore(read.tools);
    expect(fromSave.place('pliers')).toBe('box'); // a place it doesn't know: home
    expect(fromSave.place('socketSet')).toBe('box');
    expect(fromSave.at.hammer).toMatchObject({ place: 'ground', x: 1, z: 2 });
    // On a farm laid out afresh, a tool left lying goes back where it lives.
    const { save } = forLayout({ ...read, layoutVersion: 1 }, 99);
    expect(save.tools.tools.hammer).toEqual({ place: 'board' });
    expect(save.tools.tools.socketSet).toEqual({ place: 'box' });
  });

  it('is saved and loaded with the farm by the game', () => {
    const game = readSource('src/farm/farmKeeper.ts'); // the game's save (#1890), where the game is `g`
    expect(game).toMatch(/tools: g\.toolBoard\.toJSON\(\)/);
    expect(game).toMatch(/g\.toolBoard\.restore\(save\.tools\)/);
  });
});

describe('the bench and the toolbox panel ask for the tools', () => {
  const board = (kit) => Object.assign(Object.create(ToolBoard.prototype), { kit });

  it('the bench refuses a job whose tool is not to hand, naming it, and starts it once it is', () => {
    const kit = new ToolKit();
    const toasts = [];
    const bench = Object.assign(Object.create(Bench.prototype), { game: { toolBoard: board(kit), hud: { toast: (t) => toasts.push(t) } } });
    expect(bench.toolsWhyNot('plug')).toBeNull();
    kit.put('plugSpanner', 'ground', where);
    expect(bench.toolsWhyNot('plug')).toBe("This wants the plug spanner, and there's none to hand: it was left lying somewhere");
    expect(JOBS.plug.steps.map(stepTool)).toContain('plug spanner');
    // Seen to refuse: begin() goes no further than the toast.
    bench.canBegin = () => true;
    bench.render = () => {};
    bench.say = () => {};
    bench.params = {};
    bench.begin('plug');
    expect(toasts).toEqual(["This wants the plug spanner, and there's none to hand: it was left lying somewhere"]);
    expect(bench.job).toBeUndefined();
  });

  it('the toolbox panel refuses a job without its tools in the box, and does it once they are', () => {
    const kit = new ToolKit();
    const toasts = [];
    const panel = Object.assign(Object.create(Workshop.prototype), { game: { toolBoard: board(kit), hud: { toast: (t) => toasts.push(t) } } });
    expect(panel.lacks('act:puncture')).toBe(true);
    expect(toasts).toEqual(["This wants the socket set, and it isn't in the toolbox: on the board over the bench"]);
    expect(panel.lacks('act:service')).toBe(false);
    expect(panel.lacks('row:idle')).toBe(false); // either screwdriver will do
    kit.put('flatScrewdriver', 'board');
    expect(panel.lacks('row:idle')).toBe(true);
    expect(toasts.at(-1)).toBe("This wants a screwdriver, and it isn't in the toolbox: on the board over the bench");
  });
});

vi.restoreAllMocks();

describe('the tool board in a stand-in game', async () => {
  const THREE = await import('three');
  const { fakeCanvas } = await import('./helpers/vehicleModels.js');
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { LAYOUT } = await import('../src/world/layout.ts');
  const { Toolbox } = await import('../src/items/toolbox.ts');
  const { DEFAULT_LOST_PARAMS } = await import('../src/items/lostThings.ts');

  const standIn = () => {
    const acts = [];
    const scene = new THREE.Scene();
    const world = { layout: LAYOUT, heightAt: () => 0 };
    const game = {
      scene,
      world,
      camera: new THREE.Object3D(),
      player: { isRiding: false, position: new THREE.Vector3(0, 0, 0), yaw: 0 },
      interaction: { add: (a) => acts.push(a) },
      grassCoverAt: () => 0,
      lost: { p: { ...DEFAULT_LOST_PARAMS } },
      companions: [],
      hud: { toast: () => {} },
    };
    game.toolbox = new Toolbox({ scene, world, position: new THREE.Vector3(3, 0, 3) });
    Object.defineProperty(game, 'handsFull', { get: () => !!game.toolBoard?.held || game.toolbox.held });
    game.toolBoard = new ToolBoard(game);
    const prompts = () => acts.filter((a) => a.isAvailable()).map((a) => a.prompt());
    return { game, acts, prompts, board: game.toolBoard };
  };

  it('offers each tool on the board, hangs one back on its outline, and says a box tool lives in the toolbox', () => {
    const { prompts, acts, board } = standIn();
    expect(prompts()).toContain('Take the hammer down');
    acts.find((a) => a.isAvailable() && a.prompt() === 'Take the hammer down').interact();
    expect(board.kit.place('hammer')).toBe('held');
    expect(prompts()).toContainEqual({ action: 'Hang the hammer on its outline', keys: [['G', 'Put it down']] });
    expect(prompts()).toContainEqual({ action: 'Put the hammer in the toolbox', keys: [['G', 'Put it down']] });
    expect(prompts()).not.toContain('Take the socket set down'); // your hands are full
    acts.find((a) => a.isAvailable() && a.prompt()?.action === 'Hang the hammer on its outline').interact();
    expect(board.kit.place('hammer')).toBe('board');
    board.kit.takeOut('pliers');
    board.sync();
    expect(prompts()).toContainEqual({ info: 'Pliers live in the toolbox', keys: [['G', 'Put it down']] });
    expect(acts.every((a) => a.feedback)).toBe(true);
  });

  it('puts a tool down with G where you stand, where it is missing from the box and can be picked up again', () => {
    const { prompts, acts, board } = standIn();
    board.kit.takeOut('spanner13');
    board.putDown();
    expect(board.kit.at.spanner13).toMatchObject({ place: 'ground' });
    expect(board.panelWhyNot('act:tap')).toBeNull(); // the 10 mm spanner is still in the box, and either spanner does
    board.kit.takeOut('spanner10');
    board.putDown();
    expect(board.panelWhyNot('act:tap')).toBe("This wants a spanner, and it isn't in the toolbox: it was left lying somewhere");
    expect(prompts()).toContain('Pick up the 13 mm spanner');
    acts.find((a) => a.isAvailable() && a.prompt() === 'Pick up the 13 mm spanner').interact();
    expect(board.kit.held()).toBe('spanner13');
    acts.find((a) => a.isAvailable() && a.prompt()?.action === 'Put the 13 mm spanner in the toolbox').interact();
    expect(board.kit.place('spanner13')).toBe('box');
  });

  // A girl who walks straight there: sneakTo does what she went for at once.
  const girl = (id) => {
    const said = [];
    return { character: { id }, root: { position: new THREE.Vector3(1, 0, 1) }, said, voice: { say: (line) => said.push(line) }, sneakTo: (spot, act) => (act(), true), availability: () => ({ free: true }), params: { borrowToolWeight: id === 'jess' ? 0.6 : 0 } };
  };

  it('has Amy put a tool left lying back on its outline, or in the toolbox if it lives there', () => {
    const { board } = standIn();
    board.kit.put('hammer', 'ground', { x: 4, z: 4, yaw: 0 });
    board.kit.put('pliers', 'ground', { x: 5, z: 4, yaw: 0 });
    board.sync();
    expect(board.tidyThings().map((t) => t.id).sort()).toEqual(['tool:hammer', 'tool:pliers']);
    const done = [];
    board.tidy(girl('amy'), 'tool:hammer', (ok) => done.push(ok));
    board.tidy(girl('amy'), 'tool:pliers', (ok) => done.push(ok));
    expect(done).toEqual([true, true]);
    expect(board.kit.place('hammer')).toBe('board');
    expect(board.kit.place('pliers')).toBe('box');
    expect(board.tidyThings()).toEqual([]);
  });

  it('has Jess borrow a tool off the board, giggle, and hand it over when you ask on her wheel', () => {
    const { board } = standIn();
    const jess = girl('jess');
    board.handleBorrow({ girl: 'jess', tool: 'hammer' });
    expect(board.kit.place('hammer')).toBe('board'); // the handler needs her: with nobody there nothing happens
    board.game.companions = [jess];
    board.handleBorrow({ girl: 'jess', tool: 'hammer' });
    expect(board.kit.place('hammer')).toBe('jess');
    expect(jess.said).toEqual(['prankGiggle']);
    const [slice] = board.wheelOptions(jess);
    expect(slice.label).toBe('Give me the hammer back');
    slice.run();
    expect(board.kit.held()).toBe('hammer');
    // Kept too long instead, she leaves it on the bench, not its outline, and Amy can then put it back.
    board.kit.put('hammer', 'board');
    board.handleBorrow({ girl: 'jess', tool: 'hammer' });
    board.kit.at.hammer.until = 0;
    board.update(1);
    expect(board.kit.at.hammer).toMatchObject({ place: 'ground' });
    expect(board.tidyThings().map((t) => t.id)).toEqual(['tool:hammer']);
  });

  it('takes a board tool put in the box out of your hands, and hides one dropped with G in long grass', () => {
    const { game, acts, board } = standIn();
    acts.find((a) => a.isAvailable() && a.prompt() === 'Take the hammer down').interact();
    expect(board.models.hammer.parent).toBe(game.camera);
    acts.find((a) => a.isAvailable() && a.prompt()?.action === 'Put the hammer in the toolbox').interact();
    expect(board.kit.place('hammer')).toBe('box');
    expect(board.models.hammer.parent).toBeNull();
    game.grassCoverAt = () => 1;
    board.kit.takeOut('pliers');
    board.putDown();
    game.player.position.set(30, 0, 0);
    board.showLying();
    expect(board.models.pliers.visible).toBe(false);
  });

  it('plugs a puncture in the field with only the pump in the box, but wants the levers for a tube', () => {
    const kit = new ToolKit();
    kit.takeOut('footPump');
    kit.putInBox(); // the pump fetched; the levers still on the board
    const toasts = [];
    let plugged = 0;
    let strip = true;
    const unit = { quad: { faults: { started: { puncture: true }, caps: { puncture: 1 }, fix: () => true } } };
    const panel = Object.assign(Object.create(Workshop.prototype), {
      game: { toolBoard: Object.assign(Object.create(ToolBoard.prototype), { kit }), hud: { toast: (t) => toasts.push(t) }, spares: { has: () => strip }, companions: [] },
      unit,
      repairShown: () => true,
      patchByHand: (u, kind) => kind === 'plugTyre' && ++plugged,
    });
    panel.repair('puncture');
    expect(plugged).toBe(1);
    expect(toasts).toEqual([]);
    strip = false; // no tyre plug left: a tube, which wants the levers
    panel.repair('puncture');
    expect(plugged).toBe(1);
    expect(toasts).toEqual(["This wants the socket set, and it isn't in the toolbox: on the board over the bench"]);
  });

  it("the toolbox's chain, belt and cable bodges are the bench's jobs by hand where the vehicle stands, left rough (#1466)", () => {
    const kit = new ToolKit();
    const toasts = [];
    const started = [];
    const unit = { quad: { faults: { started: { chain: true, belt: true, cable: true }, caps: { chain: 1, belt: 1, cable: 1 }, fix: () => true } } };
    const panel = Object.assign(Object.create(Workshop.prototype), {
      game: { toolBoard: Object.assign(Object.create(ToolBoard.prototype), { kit }), hud: { toast: (t) => toasts.push(t) }, spares: { has: () => true }, companions: [] },
      unit,
      repairShown: () => true,
      patchByHand: (u, kind) => started.push(kind),
    });
    panel.repair('chain'); // the axle nuts want the socket set, which lives on the board
    expect(started).toEqual([]);
    expect(toasts).toEqual(["This wants the socket set, and it isn't in the toolbox: on the board over the bench"]);
    kit.takeOut('socketSet');
    kit.putInBox();
    for (const kind of ['chain', 'belt', 'cable']) panel.repair(kind);
    expect(started).toEqual(['chain', 'newBelt', 'cable']);
    expect(PANEL_TOOLS['act:chain']).toEqual(['spanner', 'socket set']);
    expect(PANEL_TOOLS['act:cable']).toEqual(['pliers', 'spanner']);
    // patchByHand itself: the job begins by hand in the yard, rough, with the spare belt taken from the shelf at its fit step.
    const begun = [];
    const yard = Object.assign(Object.create(Workshop.prototype), {
      game: { bench: { params: {}, hand: { specFor: () => ({}), start: (u, job, spec, o) => begun.push([job.kind, job.rough, o.yard]) }, say: () => {} }, spares: { count: () => 1, take: () => true } },
      close: () => {},
    });
    for (const kind of ['chain', 'newBelt', 'cable']) expect(yard.patchByHand(unit, kind)).toBe(true);
    expect(begun).toEqual([['chain', true, true], ['newBelt', true, true], ['cable', true, true]]);
  });

  it("the toolbox's battery out and back in is the bench's job by hand where the vehicle stands, the seat off as its first step (#1468)", () => {
    const toasts = [];
    const started = [];
    const near = { where: 'loose', worldPosition: () => ({ distanceTo: () => 0.5 }) };
    const unit = { id: 'q1', label: 'Farm 300', engine: { batteryOut: false, params: {} }, quad: { liftSeat: { isOff: false }, position: {} } };
    const panel = Object.assign(Object.create(Workshop.prototype), {
      game: {
        toolBoard: Object.assign(Object.create(ToolBoard.prototype), { kit: new ToolKit() }),
        hud: { toast: (t) => toasts.push(t) },
        bench: { hand: { specFor: (u, kind) => (kind ? {} : null) } },
        batteries: new Map([['q1', near]]),
        power: { heldBattery: () => null },
        charger: { params: { fitRange: 1.5 } },
        companions: [],
      },
      unit,
      repairShown: () => true,
      patchByHand: (u, kind) => started.push(kind),
    });
    panel.repair('battery'); // the seat still on: the job's first step takes it off, so no "take the seat off first"
    expect(started).toEqual(['chargeOn']);
    expect(toasts).toEqual([]);
    unit.engine.batteryOut = true;
    panel.repair('battery'); // lying by it: lowered in by hand
    expect(started).toEqual(['chargeOn', 'chargeOff']);
    near.worldPosition = () => ({ distanceTo: () => 9 });
    panel.repair('battery');
    expect(started).toEqual(['chargeOn', 'chargeOff']);
    expect(toasts).toEqual(['Bring the Farm 300 battery over to fit it']);
    expect(PANEL_TOOLS['act:battery']).toEqual(['spanner']);
  });

  it('wants only the pump to plug a tyre, but the socket set and the levers too for a tube', () => {
    expect(new ToolKit().whyNot(PANEL_TOOLS['act:plug'], false)).toBe("This wants the foot pump, and it isn't in the toolbox: on the board over the bench");
    expect(PANEL_TOOLS['act:puncture']).toEqual(['socket set', 'tyre levers', 'pump']);
  });

  it('takes a tool out of the open box\'s trays with E, and none from a shut one (#1616)', () => {
    const { game, acts, prompts, board } = standIn();
    expect(prompts()).not.toContain('Take the pliers out of the toolbox'); // shut, on the ground
    game.toolbox.open = 1; // stood open by a vehicle
    expect(prompts()).toContain('Take the pliers out of the toolbox');
    acts.find((a) => a.isAvailable() && a.prompt() === 'Take the pliers out of the toolbox').interact();
    expect(board.kit.held()).toBe('pliers');
    expect(prompts()).not.toContain('Take the 10 mm spanner out of the toolbox'); // your hands are full
    expect(acts.find((a) => a.isAvailable() && a.prompt()?.action === 'Put the pliers in the toolbox')).toBeTruthy();
  });

  it('takes a board tool put in the box out of its well, or offers a wheel of them when there are several (#1616)', () => {
    const { game, acts, prompts, board } = standIn();
    const wheels = [];
    game.openWheel = (title, options) => wheels.push({ title, options });
    game.toolbox.open = 1;
    board.kit.put('hammer', 'box');
    board.sync();
    acts.find((a) => a.isAvailable() && a.prompt() === 'Take the hammer out of the toolbox').interact();
    expect(board.kit.held()).toBe('hammer');
    board.kit.put('hammer', 'box');
    board.kit.put('socketSet', 'box');
    board.sync();
    acts.find((a) => a.isAvailable() && a.prompt() === 'Take a tool out of the toolbox').interact();
    expect(wheels[0].options.map((o) => o.label).sort()).toEqual(['The hammer', 'The socket set']);
    wheels[0].options.find((o) => o.label === 'The socket set').run();
    expect(board.kit.held()).toBe('socketSet');
  });

  it('gives a look at a spanner in the well the spanner, with a board tool lying in the well with it (#2125)', async () => {
    // The toolbox tells you to put a board tool in it for a job in the yard; the 13 mm, 10 mm and plug spanners lie in its well, and the
    // well's own target took every look at them, so its board tool came out and none of the spanners could be had.
    const { lookAt } = await import('../src/workshop/partReach.ts');
    const { game, acts, board } = standIn();
    game.toolbox.setOpen(true);
    game.toolbox.update(1);
    board.kit.put('socketSet', 'box');
    board.sync();
    game.scene.updateMatrixWorld(true);
    for (const id of ['spanner13', 'spanner10', 'plugSpanner']) {
      const words = `Take ${board.the(id)} out of the toolbox`;
      const spanner = acts.find((a) => a.isAvailable() && a.prompt() === words);
      const at = new THREE.Box3().setFromObject(spanner.target).getCenter(new THREE.Vector3());
      const eye = at.clone().add(new THREE.Vector3(0, 1.1, 0.6)); // stood over the box, looking down into it
      expect(lookAt(eye, at, { items: acts, range: 3.2 })?.prompt(), id).toBe(words);
    }
  });
});
