import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { doughnutsFeature } from '../src/npc/doughnutsFeature.ts';
import { jumpsFeature } from '../src/npc/jumpsFeature.ts';
import { raceYouFeature } from '../src/npc/raceYouFeature.ts';
import { convoyFeature } from '../src/npc/convoyFeature.ts';
import { raceFeature } from '../src/npc/raceFeature.ts';
import { dragFeature } from '../src/npc/dragFeature.ts';
import { climbFeature } from '../src/npc/climbFeature.ts';
import { pitClimbFeature } from '../src/world/pitClimbFeature.ts';
import { conesFeature } from '../src/npc/conesFeature.ts';
import { jumpRecordsFeature } from '../src/world/jumpRecordsFeature.ts';
import { challengesFeature } from '../src/world/challengesFeature.ts';
import { DEFAULT_RACE_PARAMS } from '../src/npc/race.ts';
import { DEFAULT_DRAG_PARAMS } from '../src/npc/drag.ts';
import { DEFAULT_RECORD_PARAMS } from '../src/world/records.ts';
import { layCone } from '../src/world/startLine.ts';

// The cones are laid on their models, which these stand-ins haven't got: the laying is startLine's own.
vi.mock('../src/world/startLine.ts', async (original) => ({ ...(await original()), layCone: vi.fn() }));

// The contests as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic each drives (when a race starts,
// how a run is timed) has its own tests; these check what the feature does with what that logic says.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as the contests see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state) },
    root: { position: at(x, z) },
    voice: { say: vi.fn(() => 'a line') },
    availability: () => ({ free: true, canRemark: true }),
    drive: null,
    quad: null,
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, auto = true) => ({ dt, ridden, input: {}, auto });
const quadAt = (x, z = 0, more = {}) => ({ position: at(x, z), forwardSpeed: 0, yaw: 0, engine: { isRunning: true }, ...more });
const hud = () => ({ toast: vi.fn() });
const toasts = (h) => h.toast.mock.calls.map((call) => call[0]);
/** game.later, run by hand */
const laterQueue = () => {
  const fns = [];
  return { add: (s, fn) => fns.push(fn), runAll: () => fns.splice(0).forEach((fn) => fn()) };
};

describe('doughnuts (updateDoughnuts)', () => {
  it('has the watcher say so, sends the one joining in on a free quad a moment later, and keeps torn ground marked', () => {
    const amy = girl('amy');
    const jess = girl('jess', { state: 'driving', drive: { doughnut: { spinning: true } }, ownsQuad: () => false });
    Object.assign(amy, { ownsQuad: () => false, doughnutPlan: () => ({ spins: 2 }), requestDrive: vi.fn() });
    const uniforms = { uGrassLife: { value: 40 }, uGrassAlpha: { value: 1 } };
    const unit = { quad: { churn: 1 }, mud: { ruts: { uniforms } } };
    const later = laterQueue();
    let seen = null;
    const doughnutWatch = { update: (dt, ctx) => ((seen = ctx), [{ type: 'watch', girl: 'amy' }, { type: 'join', girl: 'amy' }]) };
    const game = standInGame(doughnutsFeature, { companions: [amy, jess], doughnutWatch, girlUnits: [unit], later, freeToTake: () => true });
    const h = doughnutsFeature.setup(game);
    doughnutsFeature.update(h, frame());
    expect(seen.spinner).toBe('jess');
    expect(said(amy)).toEqual(['doughnutWatch', 'doughnutJoin']);
    expect(amy.requestDrive).not.toHaveBeenCalled();
    later.runAll();
    expect(amy.requestDrive).toHaveBeenCalledWith(unit.quad, { doughnut: { spins: 2 } });
    expect(uniforms.uGrassLife.value).toBe(240);
    expect(unit.torn).toBe(true);
  });
});

describe('the girls at the jump (updateJumps)', () => {
  it('has the jumper say each landing once, and sends the girl whose turn it is to the ramp', () => {
    const jess = girl('jess', { state: 'driving', drive: { jump: { run: { results: [{ rating: 'good' }] } } } });
    const amy = girl('amy');
    const jumpWatch = { landed: vi.fn(), update: vi.fn(() => [{ type: 'turn', girl: 'amy' }]) };
    const sendToRamp = vi.fn();
    const game = standInGame(jumpsFeature, { world: { layout: { jumpRamp: { x: 0, z: 0 } } }, companions: [jess, amy], jumpWatch, sendToRamp });
    const h = jumpsFeature.setup(game);
    jumpsFeature.update(h, frame());
    jumpsFeature.update(h, frame());
    expect(jumpWatch.landed).toHaveBeenCalledTimes(1);
    expect(said(jess)).toEqual(['jumpLand_good']);
    expect(sendToRamp).toHaveBeenCalledWith(amy, 'jumpTurn');
    expect(jumpWatch.update.mock.calls[0][1].jumper).toBe('jess');
  });
});

describe('your part in a race (updateRaceYou)', () => {
  const race = (more = {}) => ({
    active: true, forced: false, phase: 'gather', picks: { you: 'red', amy: 'blue' }, ready: new Set(), p: { ...DEFAULT_RACE_PARAMS },
    grid: vi.fn(), ungrid: vi.fn(), finish: vi.fn(), abort: vi.fn(), ...more,
  });
  const world = { track: { sample: () => ({ x: 0, z: 0, tx: 0, tz: 1 }) } };
  it('puts you on the grid when you sit still on the line, and runs only when follow the leader would', () => {
    const r = race();
    const h0 = hud();
    const game = standInGame(raceYouFeature, { race: r, world, raceStart: 0, hud: h0, convoy: { active: false, forced: false }, recalling: null });
    const h = raceYouFeature.setup(game);
    raceYouFeature.update(h, frame(0.1, { id: 'red', quad: quadAt(0.5) }));
    expect(r.grid).toHaveBeenCalledWith('you');
    expect(toasts(h0)).toEqual(['On the line. Waiting for the girls']);
    raceYouFeature.update(h, frame(0.1, { id: 'blue', quad: quadAt(0.5) })); // not the quad you were picked on
    expect(r.ungrid).toHaveBeenCalledWith('you');
    expect(raceYouFeature.when(game, frame(0.1, null, true))).toBe(true);
    expect(raceYouFeature.when(game, frame(0.1, null, false))).toBe(false);
    const rung = standInGame(raceYouFeature, { race: r, world, raceStart: 0, hud: h0, convoy: { active: true, forced: false }, recalling: { left: 10 } });
    expect(raceYouFeature.when(rung, frame())).toBe(false);
  });
});

describe('follow the leader (updateConvoy)', () => {
  it('ends it for both when one has finished driving, and hands the convoy its events to the game', () => {
    const stop = vi.fn();
    const amy = girl('amy', { state: 'driving', drive: { done: true } });
    const jess = girl('jess', { state: 'driving', drive: { done: false, stop } });
    const convoy = {
      active: true, forced: false, phase: 'running', picks: { amy: 'red', jess: 'blue' }, leader: 'amy', follower: 'jess', passing: false,
      stand: vi.fn(), ready: vi.fn(), passed: vi.fn(), passFailed: vi.fn(), update: vi.fn(() => [{ type: 'end' }]),
    };
    const handleConvoyEvent = vi.fn();
    const game = standInGame(convoyFeature, { companions: [amy, jess], convoy, convoyContext: () => ({}), handleConvoyEvent, recalling: null });
    const h = convoyFeature.setup(game);
    convoyFeature.update(h, frame());
    expect(convoy.stand).toHaveBeenCalled();
    expect(stop).toHaveBeenCalledWith('bored');
    expect(handleConvoyEvent).toHaveBeenCalledWith({ type: 'end' });
  });

  it('runs while the girls act on their own or a convoy is on or asked for, and never once the bell has been rung', () => {
    const convoy = { active: false, forced: false };
    const values = { companions: [], convoy, convoyContext: () => ({}), handleConvoyEvent: vi.fn(), recalling: null };
    const game = standInGame(convoyFeature, values);
    expect(convoyFeature.when(game, frame(0.1, null, true))).toBe(true);
    expect(convoyFeature.when(game, frame(0.1, null, false))).toBe(false);
    convoy.forced = true;
    expect(convoyFeature.when(game, frame(0.1, null, false))).toBe(true);
    convoy.forced = false;
    convoy.active = true;
    expect(convoyFeature.when(game, frame(0.1, null, false))).toBe(true);
    expect(convoyFeature.when(standInGame(convoyFeature, { ...values, recalling: { left: 10 } }), frame())).toBe(false);
  });

  it('swaps them round when the follower has got past, and says so for the girls\' lines', () => {
    const amy = girl('amy', { state: 'driving', quad: { rider: null } });
    const jess = girl('jess', { state: 'driving', quad: { rider: null } });
    amy.drive = { phase: 'drive', follow: null, pass: null, waypoints: [1] };
    jess.drive = { phase: 'drive', follow: () => amy.quad, pass: { phase: 'waiting' }, waypoints: [1] };
    const convoy = {
      active: true, forced: false, phase: 'running', picks: { amy: 'red', jess: 'blue' }, leader: 'amy', follower: 'jess', passing: true,
      stand: vi.fn(), ready: vi.fn(), passed: () => ({ leader: 'jess', follower: 'amy' }), passFailed: vi.fn(), update: () => [],
    };
    const game = standInGame(convoyFeature, { companions: [amy, jess], convoy, convoyContext: () => ({}), handleConvoyEvent: vi.fn(), recalling: null });
    convoyFeature.update(convoyFeature.setup(game), frame());
    expect(amy.drive.follow()).toBe(jess.quad);
    expect(jess.drive.follow).toBe(null);
    expect(jess.drive.driveFor).toBe(1e6);
    expect(game.convoySwapped).toEqual({ front: 'jess', back: 'amy' });
  });
});

describe('the race (updateRace)', () => {
  it('drops a racer who has done nothing about it for four seconds, and holds off while a drag race is on', () => {
    const amy = girl('amy');
    const r = { active: true, forced: false, phase: 'gather', picks: { amy: 'red', you: 'blue' }, abort: vi.fn(), update: vi.fn(() => [{ type: 'go' }]) };
    const handleRaceEvent = vi.fn();
    const drag = { active: false };
    const game = standInGame(raceFeature, { companions: [amy], race: r, drag, raceContext: () => ({}), handleRaceEvent, recalling: null });
    const h = raceFeature.setup(game);
    for (let i = 0; i < 5; i++) raceFeature.update(h, frame(1));
    expect(r.abort).toHaveBeenCalledWith('amy');
    expect(handleRaceEvent).toHaveBeenCalledWith({ type: 'go' });
    r.update.mockClear();
    r.active = false;
    drag.active = true;
    raceFeature.update(h, frame());
    expect(r.update).not.toHaveBeenCalled();
    expect(raceFeature.when(game, frame(0.1, null, false))).toBe(false);
    r.forced = true;
    expect(raceFeature.when(game, frame(0.1, null, false))).toBe(true);
  });
});

describe('the drag race (updateDrag)', () => {
  const strip = { x: 0, z: 0, yaw: 0, length: 120 };
  function dragGame(events, more = {}) {
    const jess = girl('jess');
    const drag = {
      active: true, forced: false, phase: 'gather', girl: 'jess', lane: 1, picks: { jess: 'blue', you: 'red' }, ready: new Set(), p: { ...DEFAULT_DRAG_PARAMS },
      grid: vi.fn(), ungrid: vi.fn(), go: vi.fn(), finish: vi.fn(), abort: vi.fn(), update: vi.fn(() => events),
    };
    const values = {
      companions: [jess], drag, race: { active: false, p: { keepRidingChance: 0.5 } }, world: { layout: { dragStrip: strip } },
      girlUnits: [{ id: 'blue', quad: quadAt(5) }], asking: null, ownership: { claims: {} }, hud: hud(), later: laterQueue(),
      achievements: { note: vi.fn() }, seed: 7, askedGirls: () => [], askedOptions: () => ({}), dragYou: () => ({}), dragRoute: () => [],
      dragApproach: vi.fn(), sendToDrive: vi.fn(), noteRecord: vi.fn(() => ({})), noteOutcome: vi.fn(), recalling: null, ...more,
    };
    return { jess, drag, values, game: standInGame(dragFeature, values) };
  }
  it('sends her to her lane on an invite, with a route and a seeded mind about riding on', () => {
    const { jess, values, game } = dragGame([{ type: 'invite', girl: 'jess', lane: 1, picks: { jess: 'blue' } }]);
    dragFeature.update(dragFeature.setup(game), frame());
    expect(said(jess)).toEqual(['dragAsked']);
    expect(toasts(values.hud)[0]).toMatch(/^Drag race: line up/);
    const [who, quad, { race }] = values.sendToDrive.mock.calls[0];
    expect(who).toBe(jess);
    expect(quad).toBe(values.girlUnits[0].quad);
    expect(typeof race.keepDriving).toBe('boolean');
  });
  it('puts your win on the board', () => {
    const { values, game } = dragGame([{ type: 'finish', id: 'you', place: 1, time: 9.2 }]);
    dragFeature.update(dragFeature.setup(game), frame(0.1, { id: 'red', quad: quadAt(40) }));
    expect(values.noteRecord).toHaveBeenCalledWith('drag', 'you', 9.2, 'red');
    expect(values.achievements.note.mock.calls.map((c) => c[0])).toEqual(['drags', 'dragWins']);
    expect(toasts(values.hud)).toContain('You won!');
    expect(values.noteOutcome).toHaveBeenCalledWith('you', 'dragWon');
  });
  it('says her blip once, and drops her after four seconds of doing nothing about it', () => {
    const { jess, drag, game } = dragGame([]);
    drag.phase = 'blip';
    const h = dragFeature.setup(game);
    for (let i = 0; i < 5; i++) dragFeature.update(h, frame(1));
    expect(said(jess)).toEqual(['dragBlip']);
    expect(drag.abort).toHaveBeenCalledWith('jess');
  });
  it('runs while the girls act on their own or a drag race is on or asked for, and never once the bell has been rung', () => {
    const { drag, values, game } = dragGame([]);
    drag.active = false;
    expect(dragFeature.when(game, frame(0.1, null, true))).toBe(true);
    expect(dragFeature.when(game, frame(0.1, null, false))).toBe(false);
    drag.forced = true;
    expect(dragFeature.when(game, frame(0.1, null, false))).toBe(true);
    drag.forced = false;
    drag.active = true;
    expect(dragFeature.when(game, frame(0.1, null, false))).toBe(true);
    expect(dragFeature.when(standInGame(dragFeature, { ...values, recalling: { left: 10 } }), frame())).toBe(false);
  });
});

describe('the hill climb (updateClimb)', () => {
  it('times your run to the board, and whoever is near the top says so', () => {
    const top = { x: 100, z: 0 };
    const amy = girl('amy', { x: 95 });
    const jess = girl('jess', { x: -200 });
    const hc = { active: false, girl: null, pick: null, runs: { you: {} }, abort: vi.fn(), update: vi.fn(() => [{ type: 'finish', id: 'you', time: 42 }]) };
    const values = {
      companions: [amy, jess], hillClimb: hc, girlUnits: [], player: { position: at(0) }, climbGates: [{ x: 0, z: 0 }, top],
      cleanWatch: { clean: true, reset: vi.fn() }, hud: hud(), later: laterQueue(), achievements: { note: vi.fn() },
      noteRecord: vi.fn(() => ({ record: false, quadBest: true })), noteOutcome: vi.fn(), noteChallenge: vi.fn(() => ({ best: true })),
    };
    const game = standInGame(climbFeature, values);
    climbFeature.update(climbFeature.setup(game), frame(0.1, { id: 'red', quad: quadAt(100) }));
    expect(values.noteRecord).toHaveBeenCalledWith('climb', 'you', 42, 'red');
    expect(values.noteChallenge).toHaveBeenCalledWith('cleanClimb', 42);
    expect(toasts(values.hud)[0]).toMatch(/^Hill climb: .*Your best on this quad\. A clean run, your best$/);
    expect(said(amy)).toEqual(['climbYou']);
    expect(said(jess)).toEqual([]);
    expect(hc.update.mock.calls[0][1].at.you).toEqual({ x: 100, z: 0, riding: true, running: true });
  });
  it('calls her out when her quad has gone', () => {
    const hc = { active: true, girl: 'jess', pick: 'gone', runs: {}, abort: vi.fn(), update: () => [] };
    const game = standInGame(climbFeature, {
      companions: [girl('jess')], hillClimb: hc, girlUnits: [], player: { position: at(0) }, climbGates: [], cleanWatch: {}, hud: hud(),
      later: laterQueue(), achievements: {}, noteRecord: vi.fn(), noteOutcome: vi.fn(), noteChallenge: vi.fn(),
    });
    climbFeature.update(climbFeature.setup(game), frame());
    expect(hc.abort).toHaveBeenCalledWith('jess');
  });
});

describe('the pit climb (updatePitClimb)', () => {
  it('does nothing on a farm with no gravel pit, and times your run to the board where there is one', () => {
    const none = standInGame(pitClimbFeature, { pitClimb: null, pitGates: null, player: { position: at(0) }, companions: [], hud: hud(), achievements: {}, noteRecord: vi.fn() });
    pitClimbFeature.update(pitClimbFeature.setup(none), frame());
    const amy = girl('amy', { x: 50 });
    const values = {
      pitClimb: { run: {}, update: vi.fn(() => [{ type: 'gate' }, { type: 'finish', time: 31 }]) }, pitGates: [{ x: 0, z: 0 }, { x: 50, z: 0 }],
      player: { position: at(0) }, companions: [amy], hud: hud(), achievements: { note: vi.fn() }, noteRecord: vi.fn(() => ({ record: true })),
    };
    pitClimbFeature.update(pitClimbFeature.setup(standInGame(pitClimbFeature, values)), frame(0.1, null));
    expect(values.pitClimb.update.mock.calls[0][1]).toEqual({ x: 0, z: 0, riding: false, running: false });
    expect(values.noteRecord).toHaveBeenCalledWith('pit', 'you', 31, undefined);
    expect(values.achievements.note).toHaveBeenCalledWith('pitClimbs');
    expect(toasts(values.hud)[0]).toBe('Gate. The finish cones are over the lip');
    expect(said(amy)).toEqual(['pitRecord']);
  });
});

describe('the cone course (updateCones)', () => {
  function coneGame(events, hits, tidied = false) {
    const amy = girl('amy');
    const you = { state: 'running', next: 1, gates: [{}, {}, {}, {}], missed: [] };
    const cc = { active: false, girl: null, pick: null, runs: { you }, abort: vi.fn(), hit: vi.fn(), update: vi.fn(() => events) };
    const coneField = { cones: [{ fall: 1, dx: 0, dz: 0 }], hit: vi.fn(() => hits), update: () => tidied, tidySoon: vi.fn() };
    const values = {
      companions: [amy], coneCourse: cc, coneField, coneView: { cones: ['cone'], markGates: vi.fn() }, coneKnocking: false, coneGates: [{ x: 0, z: 0 }, { x: 10, z: 0 }],
      girlUnits: [], player: { position: at(0) }, hud: hud(), later: laterQueue(), achievements: { note: vi.fn() },
      noteRecord: vi.fn(() => ({})), noteOutcome: vi.fn(),
    };
    return { amy, cc, values, game: standInGame(conesFeature, values) };
  }
  it('knocks a cone down under you, lays it over, and Amy says so when she stands them up', () => {
    const { amy, cc, values, game } = coneGame([], [{ id: 'you' }], true);
    conesFeature.update(conesFeature.setup(game), frame(0.1, { id: 'red', quad: quadAt(2) }));
    expect(cc.hit).toHaveBeenCalledWith('you');
    expect(toasts(values.hud)).toEqual(['Cone down']);
    expect(layCone).toHaveBeenCalledWith('cone', 1, 0, 0);
    expect(said(amy)).toEqual(['coneTidy']);
  });
  it('puts a clean round on the board', () => {
    const { amy, values, game } = coneGame([{ type: 'finish', id: 'you', time: 50, cones: 0, misses: 0 }], []);
    conesFeature.update(conesFeature.setup(game), frame(0.1, { id: 'red', quad: quadAt(10) }));
    expect(values.noteRecord).toHaveBeenCalledWith('cones', 'you', 50, 'red');
    expect(values.achievements.note.mock.calls.map((c) => c[0])).toEqual(['coneRuns', 'coneClean']);
    expect(toasts(values.hud)[0]).toMatch(/, a clean round$/);
    expect(values.coneField.tidySoon).toHaveBeenCalled();
    expect(said(amy)).toEqual(['coneYou']);
  });
  it('names a gate you skipped, once, and marks the next gate and the ones done on the cones (#831)', () => {
    const { cc, values, game } = coneGame([{ type: 'gate', id: 'you', gatesLeft: 2 }], []);
    const watch = conesFeature.setup(game);
    Object.assign(cc.runs.you, { next: 3, missed: [1] });
    conesFeature.update(watch, frame(0.1, { id: 'red', quad: quadAt(2) }));
    expect(toasts(values.hud)).toEqual(['Gate 1 missed']);
    expect(values.coneView.markGates).toHaveBeenLastCalledWith({ next: 3, done: [1, 2] });
    conesFeature.update(watch, frame(0.1, { id: 'red', quad: quadAt(2) })); // the next gate, cleanly through: no miss named again
    expect(toasts(values.hud)).toEqual(['Gate 1 missed', 'Gate']);
    cc.runs.you.state = 'finished';
    conesFeature.update(watch, frame(0.1, { id: 'red', quad: quadAt(2) }));
    expect(values.coneView.markGates).toHaveBeenLastCalledWith(null);
  });
});

describe('the longest jump (updateJumpRecords)', () => {
  it('measures your jump from take-off to landing and puts it on the board', () => {
    const q = quadAt(0, 0, { airborne: true });
    const ridden = { id: 'red', quad: q };
    const values = { girlUnits: [], companions: [], recordParams: { ...DEFAULT_RECORD_PARAMS }, hud: hud(), noteRecord: vi.fn() };
    const h = jumpRecordsFeature.setup(standInGame(jumpRecordsFeature, values));
    jumpRecordsFeature.update(h, frame(1, ridden));
    q.airborne = false;
    q.position.x = 20;
    jumpRecordsFeature.update(h, frame(0.1, ridden));
    expect(values.noteRecord).toHaveBeenCalledWith('jump', 'you', 20, 'red');
    expect(toasts(values.hud)).toEqual(['Jump: 20.0 m']);
  });
});

describe('the challenges on the chalkboard (updateChallenges)', () => {
  it('marks the quads that have run, finishes the cold start, and watches your climb for a clean one', () => {
    const coldRun = { active: true, time: 61, left: new Set(), update: vi.fn(() => 'done') };
    const values = {
      girlUnits: [{ id: 'red', engine: { isRunning: true } }, { id: 'blue', engine: { isRunning: false } }], ranToday: new Set(), coldRun,
      hillClimb: { runs: { you: { state: 'running' } } }, cleanWatch: { update: vi.fn() }, hud: hud(), finishChallenge: vi.fn(),
    };
    challengesFeature.update(challengesFeature.setup(standInGame(challengesFeature, values)), frame(0.1, { quad: { isTipped: true, engine: { isRunning: true } } }));
    expect([...values.ranToday]).toEqual(['red']);
    expect(coldRun.update).toHaveBeenCalledWith(0.1, ['red']);
    expect(values.finishChallenge).toHaveBeenCalledWith('coldStart', 61);
    expect(values.cleanWatch.update).toHaveBeenCalledWith({ running: true, tipped: true });
  });
});
