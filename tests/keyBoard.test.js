import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';

// The key board's side of the game (workshop/keyBoard.ts, #210) in a stand-in game: what you are told when K is refused, the board's
// prompt and close-up, taking and hanging keys with E, getting off near the barn or out in a field, and asking Jess for one she pocketed.

const div = () => {
  const el = { style: {}, innerHTML: '', textContent: '', children: [], classList: { add() {}, remove() {} } };
  el.querySelector = () => div();
  return el;
};

let KeyBoard;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : div()), body: { appendChild() {}, classList: { add() {}, remove() {} } } });
  ({ KeyBoard } = await import('../src/workshop/keyBoard.ts'));
});

function vehicle(id, label, spec = {}) {
  return { id, label, spec, quad: { engine: { ignitionOn: false, isRunning: false, setIgnition(on) { this.ignitionOn = on; } }, position: new THREE.Vector3(), rider: null, driver: null, lastLeft: null } };
}

function standIn() {
  const toasts = [];
  const items = [];
  const said = [];
  const girl = (id) => ({ character: { id }, name: id === 'amy' ? 'Amy' : 'Jess', root: { position: new THREE.Vector3(2, 0, 0) }, drive: {}, availability: () => ({ canRemark: true }), voice: { say: (line) => said.push(`${id}:${line}`) } });
  const g = {
    farmSeed: 7,
    world: { layout: LAYOUT, heightAt: () => 0 },
    scene: new THREE.Scene(),
    interaction: { add: (item) => items.push(item) },
    units: [vehicle('farm300', 'the Farm 300'), vehicle('bruin', 'the Bruin'), vehicle('finch', 'the Finch', { car: 'finch', owner: 'amy' })],
    player: { isRiding: false, position: new THREE.Vector3(), yaw: 0, moveEnabled: true },
    hud: { toast: (t) => toasts.push(t) },
    companions: [girl('amy'), girl('jess')],
    grassCoverAt: () => 1,
    lost: { p: { clearSight: 45, grassSight: 2.5, stubbleCover: 0.35 } },
    audioHub: { useCue() {} },
  };
  const board = new KeyBoard(g);
  board.update(0.5); // the first frame: everything there is has its key on its hook
  return { g, board, toasts, items, said };
}

const press = (...codes) => ({ wasPressed: (c) => codes.includes(c), takeWheelSteps() {} });

describe('the key board in the game (#210)', () => {
  it('has a hook for each farm vehicle and none for a girl\'s own car', () => {
    const { board } = standIn();
    expect(board.ids).toEqual(['farm300', 'bruin']);
    expect(board.keys.needsKey('finch')).toBe(false);
  });

  it('refuses K with no key in it, says so, and has a girl say where it is', () => {
    const { g, toasts, said } = standIn();
    expect(g.units[0].quad.keyCheck()).toBe(false);
    expect(toasts).toEqual(['No key in the Farm 300']);
    expect(said).toEqual(['amy:keyOnBoard']);
    expect(g.units[2].quad.keyCheck).toBeUndefined(); // Amy's car starts as it always has
  });

  it('offers the board with E, and its close-up takes the key, which K then puts in', () => {
    const { g, board, items } = standIn();
    const item = items.find((i) => i.target === board.proxy);
    expect(item.prompt()).toBe('Look at the key board');
    expect(item.feedback).toBe('paper');
    item.interact();
    expect(board.isOpen).toBe(true);
    expect(board.rowText('farm300')).toBe('Farm 300: on its hook <em>(E take it)</em>');
    board.handleInput(press('KeyE'));
    expect(board.keys.keys.farm300.at).toBe('you');
    expect(board.rowText('farm300')).toBe('Farm 300: with you <em>(E hang it back)</em>');
    board.handleInput(press('KeyS'));
    expect(board.picked).toBe(1);
    board.handleInput(press('KeyB'));
    expect(board.isOpen).toBe(false);
    expect(g.units[0].quad.keyCheck()).toBe(true);
    expect(board.keys.keys.farm300.at).toBe('in');
  });

  it('says there is nothing to take on a hook with its key and spare both gone', () => {
    const { board, toasts } = standIn();
    board.keys.keys.bruin.at = 'jess';
    board.keys.spares.bruin = 'in';
    expect(board.useHook('bruin')).toBe(null);
    expect(toasts).toEqual(['Nothing on the hook for the Bruin']);
  });

  it('hangs the key back when you get off switched off near the barn, and leaves it in out in a field', () => {
    const { g, board } = standIn();
    board.params.grassChance = 0;
    const [farm300, bruin] = g.units;
    for (const u of [farm300, bruin]) {
      board.keys.useBoard(u.id);
      u.quad.keyCheck();
      u.quad.rider = g.player;
    }
    bruin.quad.position.set(board.model.position.x + 300, 0, board.model.position.z);
    farm300.quad.position.copy(board.model.position);
    board.update(0.5); // on them
    for (const u of [farm300, bruin]) u.quad.rider = null;
    board.update(0.5); // got off
    expect(board.keys.keys.farm300.at).toBe('board');
    expect(board.keys.keys.bruin.at).toBe('in');
  });

  it('lets a girl drive off with the key from the board, and gets it back from Jess on her wheel when she pockets it', () => {
    const { g, board } = standIn();
    board.params.pocketChance = 1;
    const jess = g.companions[1];
    const u = g.units[0];
    g.companions[0].quad = u.quad; // Amy on the back
    u.quad.driver = jess.drive;
    u.quad.engine.ignitionOn = true;
    board.update(0.5);
    expect(board.keys.keys.farm300).toMatchObject({ at: 'in', last: 'jess' });
    // She gets off and leaves it running, as she nearly always does, while its `lastLeft` still names whoever was on it before (her own is set
    // only once she is off), and Amy rode it earlier, so her `quad` is still this one.
    g.companions[0].quad = u.quad;
    u.quad.lastLeft = { who: 'you' };
    u.quad.engine.isRunning = true;
    u.quad.driver = null;
    u.quad.position.set(board.model.position.x + 300, 0, board.model.position.z);
    board.update(0.5);
    expect(board.keys.keys.farm300.at).toBe('jess');
    expect(u.quad.engine.ignitionOn).toBe(false); // she took the key
    board.update(0.5);
    expect(board.keys.keys.farm300.at).toBe('jess'); // and it running on doesn't put it back
    const options = board.wheelOptions(jess);
    expect(options.map((o) => o.label)).toEqual(['Give me the Farm 300 key back']);
    expect(board.wheelOptions(g.companions[0])).toEqual([]);
    options[0].run();
    expect(board.keys.keys.farm300.at).toBe('you');
  });

  it('shows a key left in the grass close to, offers to pick it up, and hides it from further off', () => {
    const { g, board, items } = standIn();
    board.debugPut('farm300', 'grass');
    const lying = board.lyingModels.farm300;
    expect(lying.model.visible).toBe(true); // 2 m ahead of you
    const pick = items.find((i) => i.target === lying.proxy);
    expect(pick.prompt()).toBe('Pick up the Farm 300 key');
    expect(pick.isAvailable()).toBe(true);
    g.player.position.set(30, 0, 0);
    board.update(0.5);
    expect(lying.model.visible).toBe(false);
    g.player.position.set(0, 0, 0);
    board.update(0.5);
    pick.interact();
    expect(board.keys.keys.farm300.at).toBe('you');
  });

  // #1861: finish a job on a vehicle whose key was in it, and the key is still in it, not across the barn on its hook.
  const rideInAndGetOff = (g, board, u, at) => {
    board.params.grassChance = 0;
    board.keys.useBoard(u.id); // the key off its hook, and turned
    u.quad.keyCheck();
    u.quad.engine.ignitionOn = true;
    u.quad.rider = g.player;
    u.quad.position.set(at.x, 0, at.z);
    board.update(0.5); // ridden in
    expect(board.keys.keys[u.id].at, 'ridden in').toBe('in');
    u.quad.engine.ignitionOn = false;
    board.update(0.5); // switched off on the seat
    expect(board.keys.keys[u.id].at, 'switched off').toBe('in');
    u.quad.rider = null;
    board.update(0.5); // and got off
  };

  it('keeps the key in a vehicle got off in the bench\'s bay, through a bench job and after it', () => {
    const { g, board } = standIn();
    const u = g.units[0];
    const bay = LAYOUT.bay;
    expect(Math.hypot(bay.x - board.model.position.x, bay.z - board.model.position.z), 'the bay is in reach of the board').toBeLessThan(board.params.hangRange);
    rideInAndGetOff(g, board, u, bay);
    expect(board.keys.keys.farm300.at, 'got off in the bay').toBe('in');
    g.bench = { hand: { unit: u } }; // a job by hand on it (it never touches the ignition: workshop/bench.ts, handJobHost.ts)
    board.update(0.5);
    expect(board.keys.keys.farm300.at, 'the job on').toBe('in');
    g.bench.hand.unit = null; // finished
    for (let i = 0; i < 5; i++) board.update(0.5);
    expect(board.keys.keys.farm300.at, 'the job done').toBe('in');
    expect(u.quad.keyCheck()).toBe(true);
  });

  it('keeps it in the big bay too, while it stands there', () => {
    const { g, board } = standIn();
    const u = g.units[1];
    rideInAndGetOff(g, board, u, LAYOUT.bay2);
    expect(board.keys.keys.bruin.at).toBe('in');
  });

  it('puts the key back in a vehicle in the yard near the board once the toolbox stands open by it, and leaves it in after', () => {
    const { g, board } = standIn();
    const u = g.units[0];
    const b = board.model.position;
    const yard = { x: b.x + 12, z: b.z + 12 }; // in the yard, near the board and in neither bay
    rideInAndGetOff(g, board, u, yard);
    expect(board.keys.keys.farm300.at, 'getting off with no work on hangs it back as before').toBe('board');
    g.toolBoard = { standingOpen: true };
    g.workshop = { putBy: u }; // the toolbox put down open by it (workshop/workshop.ts putDownBy)
    board.update(0.5);
    expect(board.keys.keys.farm300.at, 'the toolbox job on').toBe('in');
    g.toolBoard.standingOpen = false; // the job done and the box picked up
    for (let i = 0; i < 5; i++) board.update(0.5);
    expect(board.keys.keys.farm300.at, 'the toolbox job done').toBe('in');
    expect(u.quad.keyCheck()).toBe(true);
  });

  it('puts the spare back in a vehicle that ran on it, once the toolbox stands open by it in the yard', () => {
    const { g, board } = standIn();
    const u = g.units[0];
    board.params.grassChance = 0;
    board.keys.keys.farm300.at = 'jess'; // the key gone: you take the spare
    board.useHook('farm300');
    expect(board.keys.spares.farm300).toBe('you');
    u.quad.keyCheck();
    expect(board.keys.spares.farm300).toBe('in');
    const b = board.model.position;
    u.quad.rider = g.player;
    u.quad.position.set(b.x + 12, 0, b.z + 12);
    board.update(0.5);
    u.quad.rider = null;
    board.update(0.5);
    expect(board.keys.spares.farm300, 'hung back as you got off').toBe('board');
    g.toolBoard = { standingOpen: true };
    g.workshop = { putBy: u };
    board.update(0.5);
    expect(board.keys.spares.farm300).toBe('in');
    expect(board.keys.keys.farm300.at).toBe('jess');
  });

  it('hangs the key back when you get off by the board with no work on, even with the toolbox open by another vehicle', () => {
    const { g, board } = standIn();
    const [farm300, bruin] = g.units;
    g.toolBoard = { standingOpen: true };
    g.workshop = { putBy: bruin };
    g.bench = { hand: { unit: bruin } };
    const b = board.model.position;
    rideInAndGetOff(g, board, farm300, { x: b.x, z: b.z });
    expect(board.keys.keys.farm300.at).toBe('board');
    board.update(0.5);
    expect(board.keys.keys.farm300.at).toBe('board');
  });

  it('leaves a key on its hook once you have taken it and hung it back yourself, whatever work comes after', () => {
    const { g, board } = standIn();
    const u = g.units[0];
    const b = board.model.position;
    rideInAndGetOff(g, board, u, { x: b.x + 12, z: b.z + 12 });
    board.useHook('farm300'); // taken off the hook
    board.useHook('farm300'); // and hung back by hand
    g.toolBoard = { standingOpen: true };
    g.workshop = { putBy: u };
    board.update(0.5);
    expect(board.keys.keys.farm300.at).toBe('board');
  });

  it('keeps where the keys are through the save', () => {
    const { board } = standIn();
    board.debugPut('bruin', 'jess');
    const saved = JSON.parse(JSON.stringify(board.toJSON()));
    const { board: next } = standIn();
    next.restore(saved);
    expect(next.keys.keys.bruin.at).toBe('jess');
    expect(next.keys.keys.farm300.at).toBe('board');
  });
});
