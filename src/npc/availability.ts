// Whether a girl is free, and if not, what has her: one answer every feature asks (companion.availability()), instead of each one
// checking her state and its own list of flags (docs/decisions/girls.md, "Whether a girl is free"). Pure: the companion hands it a
// snapshot of herself.
//
// The pattern (.claude/rules/girls-minds.md): ask availability(), never fsm.is('idle') plus flags, to decide whether she can be
// given something to do. A new state gets a STATE_WHY entry (a test checks); a new thing she does that should keep other features off
// her is a JOBS entry (a flag on her), or, for a feature that takes her for a while, companion.hold(key, why) and release(key).

/** What each state means she's busy with, said for a person (the debug panel shows it). */
export const STATE_WHY: Record<string, string | null> = {
  idle: null,
  walking: 'walking somewhere',
  pranking: 'up to something',
  starting: 'starting a quad',
  mounting: 'getting on',
  seated: 'sitting on a vehicle',
  dismounting: 'getting off',
  driving: 'driving',
  cranking: 'swinging the starting handle',
  pushing: 'pushing a vehicle',
  shuffling: 'changing seats',
  boarding: 'getting on the trailer',
  onTrailer: 'riding the trailer',
  sliding: 'coming off the trailer',
  thrown: 'thrown off the mini moto',
  resting: 'sitting down',
};

/**
 * The things she does while stood about (each a flag on her, true or an object while it lasts) that keep other features off her:
 * [flag, what it is, soft]. Soft ones give way when you ask her to do something; the rest she finishes first.
 */
export const JOBS: [string, string, boolean][] = [
  ['nickJob', 'off with your quad', false],
  ['hayFell', 'catching up the hay trailer', false],
  ['carrying', 'carrying something', false],
  ['pendingSpot', 'going to sit somewhere', false],
  ['lineUpJob', 'tidying the quads', true],
  ['numbPlan', 'walking off a numb bum', true],
  ['warmingAt', 'warming her hands', true],
  ['throwing', 'throwing a conker at you', true],
];

/**
 * The states a request can break into: she is on her way somewhere, sat on a quad or resting, or driving, and asking her for a race, a
 * drag run or the climb takes her out of it (Companion.requestDrive stops the drive, gets her off, or has her get up first). The
 * transient ones (changing seats, getting off) are left to finish.
 */
export const PULL_STATES = ['walking', 'seated', 'mounting', 'driving', 'resting'];

/**
 * `s`: { state, restingSat (sat down where she rests, not on her way), jobs: { flag: value }, holds: [[key, why]] (features that have her),
 * held: why or null (something on the farm holding both girls, like a menu open) }. `asked`: you're asking her, so the farm's holds
 * and the soft jobs don't count. `mine`: the asking feature's own job (a JOBS flag or a hold key), which doesn't count against her.
 * Returns { free, why, settled, held, canRemark }: free to start something new; what has her ('free' if nothing); settled (stood
 * about or sat resting, free or not); the farm's hold, if any; canRemark (settled and not held: she can notice and remark on things).
 * `pull`: you're asking for something big enough to take her out of PULL_STATES too (she counts as stood about for the rest of the test).
 */
/** A girl as availability sees her: see availabilityOf. */
export interface AvailabilitySnapshot {
  state: string,
  restingSat?: unknown,
  jobs?: Record<string, unknown>,
  holds?: [string, string][],
  held?: string | null,
}

/** How availability is asked: by you, by a feature minding its own job, or for something big enough to pull her out of what she's at. */
export interface AvailabilityAsk { asked?: boolean, mine?: string | null, pull?: boolean }

/** The answer: see availabilityOf. */
export interface Availability { free: boolean, why: string, settled: boolean, held: string | null, canRemark: boolean }

export function availabilityOf(s: AvailabilitySnapshot, { asked = false, mine = null, pull = false }: AvailabilityAsk = {}): Availability {
  const settled = s.state === 'idle' || (s.state === 'resting' && !!s.restingSat);
  const held = s.held ?? null;
  const out = (why: string | null): Availability => ({ free: why === null, why: why ?? 'free', settled, held, canRemark: settled && !held });
  if (s.state !== 'idle' && !(pull && PULL_STATES.includes(s.state))) return out(STATE_WHY[s.state] ?? s.state);
  for (const [flag, why, soft] of JOBS) if (flag !== mine && s.jobs?.[flag] && !(soft && asked)) return out(why);
  const holds = (s.holds ?? []).filter(([key]) => key !== mine);
  if (holds.length) return out(holds[0][1]);
  if (held && !asked) return out(held);
  return out(null);
}
