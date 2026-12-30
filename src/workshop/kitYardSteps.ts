// The toolbox's kit jobs as jobs by hand (#1615): the silencer taken off and put back, and an analogue or digital pod fitted to the bars
// or taken off. Each is a bench job (benchJobs.js JOBS takes them) with its steps done by hand on the vehicle (handJob.js withKitYard), from
// the bench menu or the toolbox where the vehicle stands. Kept apart from benchJobs.ts, which takes the definitions and what each leaves.

import type { Object3D } from 'three';
import type { FinishedJob, JobDef, JobTarget, StepDef } from './jobShapes.ts';

/** The jobs, in the order the bench menu lists them. */
export const KIT_YARD_KINDS = ['silencerOff', 'silencerOn', 'podAnalogue', 'podDigital', 'podOff'];

/** The pod each fitting job puts on. */
export const POD_OF_JOB: Record<string, string> = { podAnalogue: 'analogue', podDigital: 'digital' };

/** What the pods are called, for a player (the glossary's names). */
export const POD_NAMES: Record<string, string> = { analogue: 'analogue pod', digital: 'digital pod' };

/** The pod rack (vehicle/pods.ts), as a kit job asks it which pod is where. */
export interface PodRackLike {
  podOn(unitId: string): string | null | undefined;
  inToolbox(kind: string): boolean;
}

/** A vehicle, as a kit job asks whether it can be done on it. */
export interface KitUnit {
  id: string;
  engine: { params: { runsOnDiesel?: boolean }, silencerOff?: boolean };
  quad: { model?: Object3D | null };
}

const POD_STEPS: StepDef[] = [
  { id: 'on', text: 'Sit the pod on its mount on the bars', kind: 'press' },
  { id: 'clamp', text: 'Do its clamp up with the screwdriver: snug, not tight', kind: 'hold', need: 0.5, limit: 1.1, tool: 'screwdriver' },
];

/** The BenchJob definitions. */
export const KIT_YARD_JOBS: Record<string, JobDef> = {
  silencerOff: {
    name: 'Take the silencer off',
    steps: [
      { id: 'bolts', text: "Undo the silencer's bolts", kind: 'hold', need: 0.8, tool: 'spanner' },
      { id: 'off', text: 'Lift the silencer off', kind: 'press' },
    ],
  },
  silencerOn: {
    name: 'Put the silencer back on',
    steps: [
      { id: 'on', text: 'Offer the silencer up to its stay', kind: 'press' },
      { id: 'bolts', text: "Do the silencer's bolts up: snug, not tight", kind: 'hold', need: 0.6, limit: 1.3, tool: 'spanner' },
    ],
  },
  podAnalogue: { name: 'Fit the analogue pod', steps: POD_STEPS },
  podDigital: { name: 'Fit the digital pod', steps: POD_STEPS },
  podOff: {
    name: 'Take the pod off',
    steps: [
      { id: 'clamp', text: 'Undo its clamp with the screwdriver', kind: 'hold', need: 0.5, tool: 'screwdriver' },
      { id: 'off', text: 'Lift the pod off and put it in the toolbox', kind: 'press' },
    ],
  },
};

/** A vehicle's model as the silencer is found on it: a Three.js object, or a stand-in with the same calls (the save's own reads only its userData). */
export interface SilencerModel {
  userData: Record<string, unknown>;
  parent?: SilencerModel | null;
  getObjectByName?(name: string): Object3D | null | undefined;
  traverse?(f: (o: Object3D) => void): void;
}

/**
 * Shows or hides the silencer on a vehicle's model (#1615): it comes off in your hands, and stays off the model while it is off the
 * engine. Where the model only marks the place (a car's under its floor) there is nothing to hide. A parked vehicle's still parts are drawn
 * merged (world/staticMerge.ts), so `farDetail` is woken first to put them back, or the can would stay drawn until the next merge.
 */
export function showSilencer(model: SilencerModel | null | undefined, shown: boolean, farDetail: { wake?(root: SilencerModel): void } | null = null): void {
  const parts = silencerParts(model);
  if (!model || !parts.length || (parts[0].visible === shown && !parts[0].userData.takenOff === shown)) return;
  farDetail?.wake?.(mergeRoot(model));
  for (const o of parts) {
    o.visible = shown;
    o.userData.takenOff = !shown; // far detail hides small parts far away and shows them again near: not one taken off (world/farDetail.ts)
  }
}

/** The scene's child a model is merged under (world/staticMerge.ts merges by the scene's children): the model, or the group it stands in. */
function mergeRoot(model: SilencerModel): SilencerModel {
  let root = model;
  while (root.parent?.parent) root = root.parent;
  return root;
}

/** The silencer's pieces kept on a model's userData, found once. */
const keptParts = (v: unknown): v is Object3D[] => Array.isArray(v);

/**
 * The silencer and the pieces built on it, by name (#1615): the can (`silencer`, first) and its tip, baffle, bands, liner, lip and heat
 * shield (`silencerTip` and the like), which the models name so they are kept apart from the merged parts. Found once and kept.
 */
export function silencerParts(model: SilencerModel | null | undefined): Object3D[] {
  if (!model?.getObjectByName) return [];
  const kept: unknown = model.userData.silencerParts;
  if (kept && keptParts(kept)) return kept;
  const can = model.getObjectByName('silencer');
  const parts = can ? [can] : [];
  model.traverse?.((o) => {
    if (o !== can && /^silencer[A-Z]/.test(o.name)) parts.push(o);
  });
  model.userData.silencerParts = parts;
  return parts;
}

/** The exhaust jobs done on the silencer itself (#1463), which wait while it is off the vehicle (#1615): repacked, patched, its joint sealed. */
export const ON_THE_SILENCER = ['packing', 'exhaust', 'exhaustJoint'];
export const SILENCER_OFF_WHY = 'Put the silencer back on first';

/** Why job `kind` can't start on an engine whose silencer is off, or null. */
export function silencerOffWhy(kind: string, engine: { silencerOff?: boolean } | null | undefined): string | null {
  return engine?.silencerOff && ON_THE_SILENCER.includes(kind) ? SILENCER_OFF_WHY : null;
}

/** Whether `kind` is one of these jobs. */
export function isKitYardKind(kind: string): boolean {
  return KIT_YARD_KINDS.includes(kind);
}

/**
 * Why kit job `kind` can't start on vehicle `unit` ({ id, engine, quad }), or null. `rack` is the pod rack (vehicle/pods.ts): a pod goes on
 * from the toolbox onto a vehicle with none, and comes off one that has one. A diesel's silencer is part of its exhaust and stays on.
 */
export function kitWhyNot(kind: string, { id, engine, quad }: KitUnit, rack: PodRackLike | null | undefined): string | null {
  if (kind === 'silencerOff' || kind === 'silencerOn') {
    if (engine.params.runsOnDiesel) return "A diesel's silencer stays on";
    if (kind === 'silencerOff' && engine.silencerOff) return 'The silencer is already off';
    if (kind === 'silencerOn' && !engine.silencerOff) return 'The silencer is already on';
    return null;
  }
  if (!rack || !quad.model?.userData.podMount) return 'Nowhere to mount a pod on this one';
  const on = rack.podOn(id);
  if (kind === 'podOff') return on ? null : 'There is no pod on it';
  if (on) return `There's already the ${POD_NAMES[on]} on it`;
  return rack.inToolbox(POD_OF_JOB[kind]) ? null : `The ${POD_NAMES[POD_OF_JOB[kind]]} is on another vehicle`;
}

/**
 * What a finished job left (benchJobs.js finishJob), on `target` ({ engine, pod }), in words. `pod` fits a pod by kind or takes the one
 * on off (game.ts: the rack and the model). A silencer bolt stripped doing it up leaves it rattling, so it blows as a holed one does; a
 * pod's clamp cracked leaves it on, but turning on the bars.
 */
export function finishKitYardJob(job: FinishedJob, { engine, pod }: Partial<Pick<JobTarget, 'engine' | 'pod'>>, P: { silencerStrippedBlown: number }): string {
  const stripped = job.flaws.some((f) => f.how === 'stripped' || f.how === 'rounded');
  const forced = job.flaws.some((f) => f.how === 'over');
  if (job.kind === 'silencerOff') {
    if (engine) engine.silencerOff = true;
    return 'Took the silencer off: it will be a lot louder, and a bit stronger';
  }
  if (job.kind === 'silencerOn') {
    if (engine) {
      engine.silencerOff = false;
      if (stripped) engine.silencerBlown = Math.max(engine.silencerBlown ?? 0, P.silencerStrippedBlown);
    }
    return stripped ? 'Put the silencer back on, but a bolt has stripped: it rattles and blows' : 'Put the silencer back on';
  }
  if (job.kind in POD_OF_JOB) {
    const kind = POD_OF_JOB[job.kind];
    pod?.fit?.(kind);
    return forced ? `The ${POD_NAMES[kind]} is on, but its clamp has cracked: it turns on its mount` : `The ${POD_NAMES[kind]} is fitted`;
  }
  if (job.kind === 'podOff') {
    const kind = pod?.off?.();
    return kind ? `The ${POD_NAMES[kind]} is off and back in the toolbox` : 'The pod is off';
  }
  return job.def.name;
}
