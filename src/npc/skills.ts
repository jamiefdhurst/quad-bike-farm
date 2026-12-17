// What each girl is good at. Six things she can get better at, each 0 (hopeless)
// to 1 (has it down): starting, choke, cornering, mud, and bumpStart and doubleDeclutch, which you teach by showing her. A level of 0.5 behaves as
// she always did; below it she makes more mistakes, above it fewer. You teach her
// from the back while she drives, by coaching at the right moment; she also picks
// it up, slowly, from doing it right. Pure logic; HerDrive reads the levels and
// the game feeds in coaching and practice. Nothing persists between games.

export const SKILLS = ['starting', 'choke', 'cornering', 'mud', 'bumpStart', 'doubleDeclutch'];

/** The four she learns while driving (coaching, practice); how good a driver she is overall is the mean of these. */
export const DRIVING_SKILLS = ['starting', 'choke', 'cornering', 'mud'];

/** The two you teach by doing them while she watches (npc/watching.ts). */
export const SHOWN_SKILLS = ['bumpStart', 'doubleDeclutch'];

export const DEFAULT_SKILL_PARAMS = {
  coachGain: 0.12, // skill she gains from advice at the right moment
  watchGain: 0.25, // skill she gains from watching you do it, if she was looking
  practiceGain: 0.01, // skill she gains from getting it right by herself
  practiceGap: 30, // seconds before getting the same thing right counts as practice again
  nagGap: 25, // seconds before advice on the same thing counts again; sooner is nagging
  nagFavour: -0.5, // favour score for nagging her
  taughtFavour: 0.5, // favour score for teaching her something
  momentWindow: 5, // seconds an event (a wobble, a stall) stays a good moment to coach about it
  novice: 0.35, // below this she says she's no good at it
  learned: 0.8, // above this she's got it
};

export const SKILL_PARAM_RANGES = {
  coachGain: [0, 0.5, 0.01],
  watchGain: [0, 0.6, 0.01],
  practiceGain: [0, 0.1, 0.005],
  practiceGap: [0, 120, 1],
  nagGap: [0, 120, 1],
  nagFavour: [-5, 0, 0.1],
  taughtFavour: [0, 5, 0.1],
  momentWindow: [1, 20, 0.5],
  novice: [0, 0.6, 0.01],
  learned: [0.5, 1, 0.01],
};

/** Where each girl starts, by character id (anyone else starts at 0.5 across the board). */
export const STARTING_SKILLS: Record<string, Record<string, number>> = {
  // The last two start where she is now: Amy already double-declutches (so hers is nearly learnt), nobody can push-start well.
  amy: { starting: 0.5, choke: 0.3, cornering: 0.6, mud: 0.35, bumpStart: 0, doubleDeclutch: 0.95 },
  jess: { starting: 0.45, choke: 0.3, cornering: 0.4, mud: 0.65, bumpStart: 0, doubleDeclutch: 0 },
};

/** What you can tell her, and which skill it teaches. */
export const COACHING: Record<string, { skill: string, label: string }> = {
  chokeOff: { skill: 'choke', label: 'Choke off now' },
  crankLess: { skill: 'starting', label: 'Short bursts on the starter' },
  easyCorner: { skill: 'cornering', label: 'Ease off into the corners' },
  keepGoing: { skill: 'mud', label: 'Keep it going through the mud' },
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** How much of her usual mistake she makes at this level: 0 at 1, 1 at 0.5, 2 at 0. */
export const mistake = (level: number): number => clamp(2 * (1 - level), 0, 2);

/** A chance of something going wrong, scaled by skill (never above 1). */
export const mistakeChance = (base: number, level: number): number => clamp(base * mistake(level), 0, 1);

/** A chance of something going right, scaled by skill: the miss chance (1 - base) moves with her level. */
export const successChance = (base: number, level: number): number => 1 - mistakeChance(1 - base, level);

/** Band for what she says: 'novice', 'learning' or 'learned'. */
export function band(level: number, p: Pick<typeof DEFAULT_SKILL_PARAMS, 'novice' | 'learned'> = DEFAULT_SKILL_PARAMS): 'novice' | 'learning' | 'learned' {
  return level < p.novice ? 'novice' : level >= p.learned ? 'learned' : 'learning';
}

export class Skills {
  declare p: typeof DEFAULT_SKILL_PARAMS;
  declare ids: string[];
  declare now: number;
  declare levels: Record<string, Record<string, number>>;
  declare lastCoached: Record<string, number>;

  /**
   * @param ids  The girls, by character id.
   * @param start  Starting levels by id, each { skill: level }.
   */
  constructor(ids: string[], start: Record<string, Record<string, number> | undefined> = STARTING_SKILLS,
    params: typeof DEFAULT_SKILL_PARAMS = { ...DEFAULT_SKILL_PARAMS }) {
    this.p = params;
    this.ids = ids;
    this.now = 0;
    /** Live levels by id; HerDrive holds on to the object, so change it in place. */
    this.levels = Object.fromEntries(ids.map((id) => [id, Object.fromEntries(SKILLS.map((s) => [s, start[id]?.[s] ?? 0.5]))]));
    this.lastCoached = {}; // `${id}:${skill}` -> time
  }

  update(dt: number): void {
    this.now += dt;
  }

  level(id: string, skill: string): number {
    return this.levels[id]?.[skill] ?? 0.5;
  }

  set(id: string, skill: string, level: number): void {
    if (this.levels[id]) this.levels[id][skill] = clamp(level, 0, 1);
  }

  /** She did it right by herself (`scale`: how much it counts for, 1 for an ordinary bit of practice). */
  practice(id: string, skill: string, scale = 1): void {
    const key = `${id}:${skill}:practice`;
    if (this.now - (this.lastCoached[key] ?? -Infinity) < this.p.practiceGap) return;
    this.lastCoached[key] = this.now;
    this.set(id, skill, this.level(id, skill) + this.p.practiceGain * scale);
  }

  /**
   * You coach her. `fitting` is whether the moment was right (HerDrive says so).
   * Returns 'taught' (she gains), 'wrongTime' (nothing, she's puzzled) or 'nagged'
   * (the same advice again too soon: nothing, and she's short with you).
   */
  coach(id: string, skill: string, fitting: unknown): 'taught' | 'wrongTime' | 'nagged' {
    const key = `${id}:${skill}`;
    const last = this.lastCoached[key];
    this.lastCoached[key] = this.now;
    if (last !== undefined && this.now - last < this.p.nagGap) return 'nagged';
    if (!fitting) return 'wrongTime';
    this.set(id, skill, this.level(id, skill) + this.p.coachGain);
    return 'taught';
  }

  /**
   * She watched you do it (`saw`: she was looking, see watching.js). Returns 'learnt' (she gains) or 'missed' (nothing: she was
   * looking elsewhere). Watching isn't nagging, so there's no gap between times.
   */
  watch(id: string, skill: string, saw: unknown): 'learnt' | 'missed' {
    if (!saw) return 'missed';
    this.set(id, skill, this.level(id, skill) + this.p.watchGain);
    return 'learnt';
  }

  band(id: string, skill: string): 'novice' | 'learning' | 'learned' {
    return band(this.level(id, skill), this.p);
  }
}
