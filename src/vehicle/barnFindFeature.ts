// The barn finds as a feature (#1890, from game.ts): the rusty quad and the old bike as you bring them back (vehicle/barnFind.ts). Their
// look follows the jobs, a seized brake or kickstart holds, cranking one before it is ready says why, and the first start smokes and the
// girls cheer. The logbook is built after the list is set up, so the game is checked on the first frame. Tested on a stand-in game in
// tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { startRunningIn } from '../engine/runningIn.ts';

interface FindEngine {
  params: { noStarter?: boolean };
  battery: number;
  batteryOut?: boolean;
  startBlocked: boolean;
  state: string;
  isRunning: boolean;
  runIn: number; // the first start sets it running in
}
interface BarnFind {
  brakeSeized: boolean;
  kickSeized: boolean;
  startBlocked: boolean;
  tarpOff: boolean;
  ready: boolean;
  started: boolean;
  smokeLeft: number;
  params: { smokeSeconds: number };
  setBattery(level: number, fitted: boolean): boolean;
  blockedReason(): string;
}
interface FindUnit {
  barnFind?: BarnFind | null;
  engine: FindEngine;
  rustyLook?: { sync(find: BarnFind): void, step(dt: number): void } | null;
  quad: { parkBrake: boolean, kickLocked: boolean };
  engineOut?: unknown;
  findWasCranking?: boolean;
  model: string;
  smoke: { burst: number };
}
interface BarnFindGame {
  rustyUnit: FindUnit | null;
  ploverUnit: FindUnit | null;
  notebook: { note(unit: FindUnit, entry: object, by: object): void };
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(what: string): void };
  companions: { voice: { onBench(what: string): void } }[];
}
const NEEDS = ['achievements', 'companions', 'hud', 'notebook', 'ploverUnit', 'rustyUnit'];
const isBarnFindGame = (g: object): g is BarnFindGame => hasAll(g, NEEDS);

/** One barn find, a frame on. */
function stepFind(g: BarnFindGame, unit: FindUnit, find: BarnFind, dt: number): void {
  const e = unit.engine;
  unit.rustyLook?.sync(find); // the tarp slides off when it is taken off, the tyres and the nest follow their jobs
  unit.rustyLook?.step(dt);
  if (find.brakeSeized) unit.quad.parkBrake = true;
  unit.quad.kickLocked = find.kickSeized;
  if (!e.params.noStarter && find.setBattery(e.battery, !e.batteryOut)) g.notebook.note(unit, { kind: 'job', job: 'battery' }, { by: 'you' });
  e.startBlocked = find.startBlocked || !!unit.engineOut; // (its engine is out on the floor, once pulled)
  // Cranking it before it's ready: it tells you why.
  const cranking = e.state === 'cranking';
  if (cranking && !unit.findWasCranking && find.startBlocked && find.tarpOff) g.hud.toast(find.blockedReason(), 3.2);
  else if (cranking && !unit.findWasCranking && unit.engineOut) g.hud.toast('There is no engine in it', 3.2);
  unit.findWasCranking = cranking;
  // The first start: smoke everywhere, and both girls cheer.
  if (e.isRunning && find.ready && !find.started) {
    find.started = true;
    startRunningIn(e); // not run for years, and now it wants running in
    find.smokeLeft = find.params.smokeSeconds;
    g.hud.toast(unit.model === 'plover' ? 'It runs! The old bike fires up for the first time in years' : 'It runs! The first start in years');
    g.achievements.note(unit.model === 'plover' ? 'oldBike' : 'barnFind');
    for (const c of g.companions) c.voice.onBench('runs');
  }
  if (find.smokeLeft > 0) {
    find.smokeLeft -= dt;
    unit.smoke.burst = 1;
  }
}

const barnFinds = (g: BarnFindGame, dt: number): void => {
  for (const unit of [g.rustyUnit, g.ploverUnit]) if (unit?.barnFind) stepFind(g, unit, unit.barnFind, dt);
};

// On the feature list (src/features.ts): every frame, after the generator.
export const barnFindFeature = defineFeature({
  name: 'updateBarnFind',
  stage: 'player and items: power',
  tier: 'every',
  why: 'moves',
  needs: NEEDS,
  setup: (game) => new LateGame(game, isBarnFindGame, 'updateBarnFind needs the barn finds, the logbook and the girls'),
  update: (late, frame) => barnFinds(late.get(), frame.dt),
});
