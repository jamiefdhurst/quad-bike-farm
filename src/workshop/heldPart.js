// What you take off, held up to look at (#223, was TODO 332). The look step of four bench jobs hands you the old part: the plug, the air
// filter, the piston and the chain. It is held up in front of you (items/heldView.ts, your hand out of shot) showing its state, instead of a toast
// saying what it is like, and you put it down on the bench (the job carries on with the new part) or back in (the job stops there and the
// old part goes back as it was). Pure, no Three.js: partModels.js draws it from the reading, bench.js wires it, tests/heldPart.test.js checks it.

import { DEFAULT_BENCH_PARAMS, PLUG_KINDS, readPlug } from './benchJobs.js';
import { readScoring } from '../engine/topEnd.ts';

/** The bench job whose look step hands you each part. */
export const PART_OF_JOB = { plug: 'plug', yardService: 'plug', filter: 'filter', topEnd: 'piston', chain: 'chain' }; // the toolbox's service by hand looks at the old plug too (#1614)

/** Every reading each part can give. */
export const PART_READINGS = {
  plug: PLUG_KINDS,
  filter: ['clean', 'dusty', 'caked'],
  piston: ['light', 'deep', 'seized'],
  chain: ['snug', 'loose', 'slack', 'drooping'],
};

/** What you call each part, for the rows and the panel. */
export const PART_NAMES = { plug: 'old plug', filter: 'air filter', piston: 'piston', chain: 'chain' };

/** How clogged an air filter has to be to read dusty or caked (0 clean, 1 choked: vehicle/airFilter.js). */
export const FILTER_DUSTY = 0.15;
export const FILTER_CAKED = 0.5;

/** How far the chain hangs below your hands at each reading, in metres, held up by its ends a hand's width apart (partModels.js draws it). */
export const CHAIN_HANG = { snug: 0.12, loose: 0.17, slack: 0.23, drooping: 0.3 };

/** The plug's gap at each reading, in millimetres: a worn electrode is rounded and the gap opened up (partModels.js draws the gauge in it). */
export const PLUG_GAP = { healthy: 0.7, rich: 0.7, lean: 0.75, oily: 0.7, worn: 1.1 };

/**
 * What the look step of this job hands you, from the vehicle as it is: { part, kind, ...what the model needs }, or null when the job
 * hands you nothing to hold (every other job's look keeps its toast). `vehicle` is { engine, faults, filter }.
 */
export function partReading(jobKind, { engine, faults, filter }, P = DEFAULT_BENCH_PARAMS) {
  const part = PART_OF_JOB[jobKind];
  if (part === 'plug') {
    const { kind } = readPlug(engine, P);
    return { part, kind, gap: PLUG_GAP[kind] };
  }
  if (part === 'filter') {
    const clog = filter?.clog ?? 0;
    return { part, kind: clog >= FILTER_CAKED ? 'caked' : clog >= FILTER_DUSTY ? 'dusty' : 'clean', clog };
  }
  if (part === 'piston') return { part, kind: readScoring(engine, P).kind, scuff: engine.scuff ?? 0 };
  if (part === 'chain') {
    const level = faults?.started?.chain ? faults.levels.chain : 0;
    const kind = level < 0.2 ? 'snug' : level < 0.5 ? 'loose' : level < 0.8 ? 'slack' : 'drooping';
    return { part, kind, hang: CHAIN_HANG[kind], dry: (faults?.chainDryness ?? 0) > 0.6 };
  }
  return null;
}

/** The line a girl says about a reading: 'plugRich', 'filterCaked', 'chainSlack' (benchLines.js). */
export const partLine = (part, kind) => `${part}${kind[0].toUpperCase()}${kind.slice(1)}`;

/** A girl's reading of a part: right with probability `accuracy`, otherwise some other reading of the same part. */
export function guessPart(part, truth, accuracy, random = Math.random) {
  if (random() < accuracy) return truth;
  const wrong = PART_READINGS[part].filter((k) => k !== truth);
  return wrong[Math.floor(random() * wrong.length)];
}

/** The two things you can do with a part in your hands, in the order the rows show them. */
export const PUT_CHOICES = ['bench', 'back'];

/** How far away a girl can see a part you hold up to say what she makes of it, in metres (the 'part' notice's range in npc/attention.js). */
export const PART_SEEN = 6;

/**
 * Where each part goes when the job carries on: the plug and the piston are replaced, so the old one lies on the bench; the filter lies
 * there while you knock it out and goes back in at its `refit` step; the chain goes straight back on the sprocket to be adjusted.
 */
export const CARRY_ON = { plug: { bench: true }, piston: { bench: true }, filter: { bench: true, refit: 'in' }, chain: { bench: false } };

/** The row for each choice. */
export function putText(choice, part) {
  const name = PART_NAMES[part];
  if (part === 'chain') return choice === 'bench' ? 'Put the chain back on the sprocket and adjust it' : 'Put the chain back on and leave the job';
  return choice === 'bench' ? `Put the ${name} down on the bench and carry on` : `Put the ${name} back in and leave the job`;
}

/**
 * Turning the part slowly to the light while you hold it: its angle about its own axis after `t` seconds, swinging `swing` radians either
 * side over `period` seconds, so every side of it comes round.
 */
export function turnToLight(t, swing = 0.9, period = 5) {
  return swing * Math.sin((t / period) * Math.PI * 2);
}

/**
 * The part in your hands, as the bench keeps it between the look step and your choice: `put(choice)` says what happens to the job,
 * { carryOn: true } for the bench (the job goes on to its next step) or { carryOn: false } for back in (the job stops, nothing used).
 */
export class HeldPart {
  constructor(reading) {
    this.reading = reading;
    this.t = 0;
    this.where = 'hand'; // 'hand', then 'bench' or 'back'
  }

  get part() {
    return this.reading.part;
  }

  update(dt) {
    this.t += dt;
  }

  /** The angle it is turned to now (turnToLight). */
  get turn() {
    return turnToLight(this.t);
  }

  put(choice) {
    if (this.where !== 'hand' || !PUT_CHOICES.includes(choice)) return null;
    this.where = choice;
    return { carryOn: choice === 'bench' };
  }
}
