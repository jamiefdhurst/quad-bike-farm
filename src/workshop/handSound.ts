// Which sound each step of a job by hand makes (#2191): a screw ticking in, a spanner's quarter turns, the socket set's ratchet, a pour, a cap
// popping off, a part laid on the bench. Found from the step as the job spec gives it (what it is done with, the part, whether the part comes
// off or goes back), so a new job's steps sound with nothing added here. Pure: handJobHost.ts plays what it says through audio/workshopAudio.ts,
// and the two cues a turn step already had for a tyre (#2121), the foot pump's stroke and a thumb on the valve, stay the cues they were.
// Jamie, 24 December 2026: "Sounds for pouring, screwing things in, etc. could be better".

import type { HandSoundKind } from '../audio/workshopAudio.ts';

/** A step of a bench job as the sound reads it (jobShapes.ts StepDef). */
export interface SoundStep { id: string; text: string; kind: string }

/** A step's spec by hand as the sound reads it (handJob.ts HandStep). */
export interface SoundAct { with: string; on: string; off?: boolean; back?: boolean; auto?: boolean; opens?: boolean; fits?: boolean; pumped?: boolean; vented?: boolean }

/** What a step sounds like: a sound of the workshop's own, or one of the cues a tyre's turn step already had (useAudio.ts). */
export type StepSound = HandSoundKind | 'pump' | 'hiss';

/** Each tool by the sound it makes working a fixing; a spanner by its size (spanner10, spanner13) is a spanner. */
const TOOL_SOUNDS: Record<string, HandSoundKind | undefined> = {
  crossScrewdriver: 'screw', flatScrewdriver: 'screw',
  plugSpanner: 'spanner',
  socketSet: 'ratchet',
  footPump: 'footPump',
  hammer: 'hammer',
  tyreLevers: 'lever',
  feelerGauge: 'rasp', pointsFile: 'rasp', wireBrush: 'rasp',
  pliers: 'snip',
};

/** The tool's own sound, or null for a hand. */
export function toolSound(tool: string): HandSoundKind | null {
  if (tool === 'hand') return null;
  return TOOL_SOUNDS[tool] ?? (/^spanner\d+$/.test(tool) ? 'spanner' : null);
}

/** Caps that pull off and push or twist on: a filler, a tank's, a radiator's; the dipstick comes out of the oil filler cap. */
const CAPS = new Set(['tankCap', 'radiatorCap', 'expansionCap', 'oilFiller', 'dipstick', 'fuelFlap', 'tankFiller']);
/** Soft parts that come off with a rubbery squeak: the plug cap off its plug, a foam filter, a rubber boot. */
const RUBBERY = new Set(['plugCap', 'airFilter', 'intakeBoot']);

/** Parts of rubber, paper or cloth, which land on the bench with a dull thud; anything else is metal and knocks. */
const SOFT_PART = /tube|tyre|belt|filter|gasket|packing|rubber|strip|boot|bandage|tie|wiper|tarp/i;

/** How a part laid on the bench sounds, by what it is made of. */
export function laidSound(part: string): HandSoundKind {
  return SOFT_PART.test(part) ? 'laidSoft' : 'laidMetal';
}

/**
 * The sound step `step` makes, done as `act` says: a hold's sound that follows its window, a press's one-off, or a turn's click. A hold by
 * hand pours if its words say so (oil, or coolant), blows air at a tyre valve or the jets, swills at the parts washer, or is other work by
 * hand; a press by hand pulls a cap, a rubber part or anything else off, or pushes it back, or is a plain press.
 */
export function stepSound(step: SoundStep, act: SoundAct): StepSound {
  const tool = toolSound(act.with);
  if (step.kind === 'turn') {
    if (act.pumped) return 'pump';
    if (act.vented) return 'hiss';
    return /^valve/.test(act.on) && !tool ? 'air' : 'adjuster';
  }
  if (tool) return tool;
  if (step.kind === 'hold') {
    if (/^pour/i.test(step.text)) return /coolant/i.test(step.text) ? 'pourCoolant' : 'pourOil';
    if (/^valve/.test(act.on) || /^blow/i.test(step.text)) return 'air';
    if (act.on === 'washer') return 'wash';
    return 'handWork';
  }
  const rubbery = RUBBERY.has(act.on);
  const cap = CAPS.has(act.on);
  if (act.off || act.auto || act.opens === true) return rubbery ? 'rubberOff' : cap ? 'capOff' : 'partOff';
  if (act.back || act.fits || act.opens === false) return rubbery ? 'rubberOn' : cap ? 'capOn' : 'partOn';
  return 'press';
}
