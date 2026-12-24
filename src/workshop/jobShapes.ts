// The shapes the bench's jobs share (#1891): a job and its steps, how a step went wrong, what a step says happened, and what a finished
// job works on. Kept apart from benchJobs.ts, which takes in the job lists that use them (tuneSteps.ts, shedJobs.ts and the yard's), so
// no import goes round in a circle.

import type { TopEndEngine } from '../engine/topEnd.ts';
import type { BoreEngine } from '../engine/bigBore.ts';

/** How a step is done: a tap of E, E held (with a window if it has a `limit`), or E held while a setting clicks round (#1470). */
export type StepKind = 'press' | 'hold' | 'turn';

/** A step of a bench job. `need`: seconds to hold; `limit`: the end of its window; `inspect`: you look at the old part; `part`: one it uses up. */
export interface StepDef {
  id: string;
  text: string;
  kind: StepKind;
  need?: number;
  limit?: number;
  tool?: string;
  each?: number;
  inspect?: boolean;
  part?: string;
  /** A turn step that waits for you to say it is done (#2186): let go, the job stays on. */
  untilDone?: boolean;
  /** A turn step's words as its setting goes up, and down (#2186): the guide and the prompt say the way it is going now. */
  up?: string;
  down?: string;
}

/** A bench job: its name and its steps. A shed job names the `piece` of the shed kit it needs. */
export interface JobDef {
  name: string;
  steps: StepDef[];
  piece?: string;
  /** Can be done with the engine running (#2122): only an adjustment that opens nothing and touches no electrics. Read by withEngineRunning. */
  running?: boolean;
}

/** How a step went wrong: let go early, held too long, a thread stripped by hand, a hex rounded with the wrong spanner. */
export type FlawHow = 'short' | 'over' | 'stripped' | 'rounded';

/** A step that went wrong. */
export interface Flaw {
  step: string;
  how: FlawHow;
}

/** What a turn step's click did (#1470): moved the setting, came up against the end of its travel, or went as far as it goes. */
export type TurnClick = 'moved' | 'stop' | 'end';

/** What moves a setting as a turn step clicks round (#1470), what the guide reads out, and what it says once the job is done. */
export interface Turner {
  click(stepId: string, way?: number): TurnClick; // `way` +1 or -1: a tuning job's setting goes either way in one job (#2186)
  pace?(stepId: string): number; // how long a click takes, times the step's own: a car's tyre's smaller stroke comes quicker (#2183)
  reading?(stepId: string): string;
  travel?(stepId: string): TurnTravel | null; // where the setting is along its travel, for the meter by the prompt (#2187)
  done?(job: FinishedJob): string;
  takes?(stepId: string): string | null; // the shelf part the next click takes (a main jet off stock), so a job by hand wants it fetched first (#2189)
}

/** Where a turn step's setting is: the setting now, the ends of its travel, its stock, and whether held on at each end it is forced (#2187). */
export interface TurnTravel {
  at: number;
  lo: number;
  hi: number;
  stock: number;
  forcedLo: boolean;
  forcedHi: boolean;
}

/** Everything a step can say happened: the bench job's own, and a job by hand's (handJob.ts). */
export type JobEventType =
  | 'step' | 'flaw' | 'done' | 'noPart' | 'click' | 'against'
  | 'look' | 'round' | 'early' | 'slip' | 'needsTool' | 'wrongTool' | 'handsFull' | 'notHere' | 'cover' | 'rounded' | 'forced' | 'stripped'
  | 'fetch' | 'laid'; // a new part off the shelf (#2189): wanted in your hands, or laid ready by its part for a step done with a tool

/** What a step did, with what it is about: the step's id, the part, the tool, the words to say. */
export interface JobEvent {
  type: JobEventType;
  index?: number;
  step?: string;
  how?: FlawHow;
  part?: string;
  text?: string;
  tool?: string | null;
  wants?: string;
  open?: boolean;
  round?: number;
  n?: number; // how many new parts (#2189)
}

/** A finished job, as what it did is worked out (benchJobs.ts finishJob and the yard's). */
export interface FinishedJob {
  kind: string;
  def: JobDef;
  flaws: Flaw[];
  botched: boolean;
  rough?: boolean;
  turner: Turner | null;
  tyres: TyreJob | null;
  outcome(stepId: string): FlawHow | 'good';
}

/** What fitting new tyres takes: the rack's part, how many, and which axle. */
export interface TyreJob {
  part: string;
  count: number;
  axle: 'front' | 'rear'; // the worn end (tyreJobFor)
}

/** An engine's numbers a job reads (the plug's look, the service) and puts right. */
export interface JobEngineParams {
  strokes: number;
  wearMax: number;
  boreKit: number;
  baseRoughness: number;
  slapNewPistonWear?: number;
  runsOnDiesel?: boolean;
  compressionIgnition?: boolean;
  waterCooled?: boolean;
  noStarter?: boolean;
  injected?: boolean;
}

/** An engine, as the bench's jobs read and put it right. */
export interface JobEngine extends TopEndEngine, BoreEngine {
  params: JobEngineParams;
  fouling: number;
  mixture: number;
  rich: number;
  oilRich: number;
  silencerBlown: number;
  silencerOff?: boolean;
  coolant: number;
  coolantLeak: number;
  coolantPuddle: number;
  thermostat: number;
  battery: number;
  batteryOut?: boolean;
  dieselSoak?: number;
  freeSeized?(): boolean;
}

/** Which wheel is where, where the layout isn't a plain four-wheeler's. */
export interface WheelSide {
  front: boolean;
  side: number;
}

/** A vehicle's faults (vehicle/faults.ts), as the bench's jobs read and put them right. */
export interface JobFaults {
  started: Record<string, boolean>;
  levels: Record<string, number>;
  kept: { chainLube: number, valveTight: boolean };
  wheelOf: Record<string, number>;
  wheelSides: WheelSide[] | null;
  tyre: number;
  tyreWheels?: number[];
  steerWheels?: number[];
  rodWheel: number;
  rimWheel: number;
  plasticPiece: number;
  plasticPieces: number[];
  chainDryness: number;
  clutchWear: number;
  airLeak: number;
  exhaustBlow: number;
  valveTight: number;
  valveLoose: number;
  hasChain?: boolean;
  hasValves?: boolean;
  hasClutch?: boolean;
  fix(kind: string, how?: { rough?: boolean, plug?: boolean }): boolean;
  leave(kind: string, level: number): void;
  has(kind: string): boolean;
  canHave(kind: string): boolean;
  tiePlastic(): number;
}

/** A vehicle's tyres, as the bench's jobs pump, level and renew them. */
export interface JobTyres {
  psi: number[];
  tune: { stockPsi: number };
  wantsNew?: boolean;
  worstAxle: 'front' | 'rear'; // the more worn end (vehicle/tyres.ts)
  axleWheels(axle: string): { i: number }[]; // its wheels, each with its index
  topUp(wheel: number): void;
  level(psi: number): void; // on the quads' scale: 4 is every wheel at its own stock (vehicle/tyres.ts, #2183)
  replace(axle: 'front' | 'rear'): void;
}

/** A vehicle's fuel, as the bench's jobs drain it and mix its oil. */
export interface JobFuel {
  litres: number;
  oil: number;
  airLock: number;
  drain?(): number;
  drainSediment?(): number;
}

/** A vehicle's MOT wear (vehicle/motWear.js): the horn's is the one a job can leave. */
export interface JobMotWear {
  horn: number;
  renew(): void;
}

/** Something that bolts on (spotlamps, a snorkel, the snow blade): whether it can go on and whether it has. */
export interface FitKit {
  canFit?: boolean;
  fitted?: boolean;
}

/** A pod on the bars (#1615): fitted by kind, or the one on it taken off. */
export interface PodHands {
  fit(kind: string): unknown;
  off(): string | null;
}


/** What a finished job works on: the vehicle's engine, faults and parts, and what the game does for the jobs that move things about. */
export interface JobTarget {
  engine: JobEngine;
  faults: JobFaults;
  fuel?: JobFuel | null;
  tyres?: JobTyres | null;
  sump?: { level: number, fill?(): void } | null;
  filter?: { clog: number } | null;
  spotlamps?: FitKit & { fit(aim: number): void };
  snorkel?: FitKit & { fit(seal: number): void };
  snowBlade?: FitKit & { fit(sloppy: boolean): void, remove(): void };
  motWear?: JobMotWear | null;
  pullEngine?(): string;
  fitEngine?(fit: number): string;
  batteryOut?(): void;
  batteryIn?(): void;
  best?: number | null;
  tapStarter?(): boolean;
  pod?: PodHands;
}
