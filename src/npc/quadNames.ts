// What the girls call the quads. Each game Jess gives the quads nicknames, one at a time, early on ("Grandad" for
// the RB300, "the wasp" for the Hornet), and from then on they turn up in what the girls say about a quad. Amy
// pretends not to use them, then slips. Lines are recorded, so a nickname can't be dropped into a sentence at
// runtime: every line that names a quad is written out once for the model's name and once for each possible nickname
// (`expandQuadLines`), and the game picks the version for this game's names. Pure logic.

import { thePhrase } from '../vehicle/names.ts';
import { modelOf } from '../vehicle/unitIds.ts';

// The quads that had their lines recorded first, and the ones added since: a new quad's lines are written out after all the others (`expandQuadLines`
// with `LATE_QUAD_IDS`) and merged last in voiceLines.js and jessLines.js, so the banks before them keep their packing.
export const EARLY_QUAD_IDS = ['farm300', 'bruin', 'hornet', 'rb300', 'adder', 'asp', 'ursa', 'tz65', 't185'];
export const LATE_QUAD_IDS = ['shepherd', 'clipper'];
export const QUAD_PHRASES = Object.fromEntries([...EARLY_QUAD_IDS, ...LATE_QUAD_IDS].map((id) => [id, thePhrase(id)]));

// Two to pick from for each, so a game gets one of them. Each reads in "That's ___" and "Come on, ___".
export const NICKNAMES: Record<string, string[]> = {
  farm300: ['Postie', 'the tomato'],
  bruin: ['Smurf', 'Bluebell'],
  hornet: ['the wasp', 'Custard'],
  rb300: ['Grandad', 'Kermit'],
  adder: ['the satsuma', 'Tango'],
  asp: ['Tiddler', 'the pram'],
  ursa: ['Lucky', 'the loaner'],
  tz65: ['Pogo', 'the bumblebee'],
  t185: ['the tripod', 'Wobbles'],
  shepherd: ['Dolly', 'the shepherd'],
  clipper: ['Daisy', 'the armchair'],
};

export const DEFAULT_NAME_PARAMS = {
  firstNameAfter: 25, // seconds into the game before Jess names the first quad
  nameEvery: 40, // seconds between her naming one and the next
  nameRange: 30, // metres: she names a quad while she's free and you're this close to her
  amyHolds: 4, // times Amy would have used a nickname and doesn't, before she slips
};

export const NAME_PARAM_RANGES = {
  firstNameAfter: [0, 300, 5],
  nameEvery: [5, 300, 5],
  nameRange: [5, 100, 1],
  amyHolds: [0, 12, 1],
};

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Key of the line for a situation about this quad, said with this nickname (or none: the model's name). */
// The lines are per model, so a unit's id (`bruin-2`) finds its model's (#1340).
export const quadKey = (kind: string, id: string, nick: string | null = null): string => (nick ? `${kind}:${modelOf(id)}:${nick}` : `${kind}:${modelOf(id)}`);

/**
 * Written-out situations for templates of lines about a quad. `templates` is { kind: { cooldown, lines } }; `{q}` in a
 * line is the quad ("the RB300", "Grandad"), `{Q}` the same with a capital. Each template is written out for
 * the colour and for every nickname, under `quadKey(kind, specId, nick)`, for the quads in `ids` (the early ones unless it is told otherwise).
 */
export function expandQuadLines(templates: Record<string, { cooldown: number, lines: string[] }>, ids: string[] = EARLY_QUAD_IDS): Record<string, { cooldown: number, lines: string[] }> {
  const out: Record<string, { cooldown: number, lines: string[] }> = {};
  for (const [kind, entry] of Object.entries(templates)) {
    for (const specId of ids) {
      for (const nick of [null, ...NICKNAMES[specId]]) {
        const q = nick ?? QUAD_PHRASES[specId];
        out[quadKey(kind, specId, nick)] = { cooldown: entry.cooldown, lines: entry.lines.map((l) => l.replaceAll('{Q}', capital(q)).replaceAll('{q}', q)) };
      }
    }
  }
  return out;
}

export interface Referred { nick: string | null, slip: boolean }

export class QuadNames {
  declare p: typeof DEFAULT_NAME_PARAMS;
  declare random: () => number;
  declare names: Record<string, string>;
  declare announced: Set<string>;
  declare clock: number;
  declare nextAt: number;
  declare amyHeld: number;
  declare amyCaved: boolean;

  /**
   * @param specIds  the quads in this game
   * @param opts { params, random }
   */
  constructor(specIds: string[], { params = { ...DEFAULT_NAME_PARAMS }, random = Math.random }: { params?: typeof DEFAULT_NAME_PARAMS, random?: () => number } = {}) {
    this.p = params;
    this.random = random;
    this.names = {};
    for (const id of specIds) {
      const pool = NICKNAMES[modelOf(id)]; // each unit gets its own, from its model's pool
      if (pool) this.names[id] = pool[Math.floor(random() * pool.length)];
    }
    this.announced = new Set(); // quads Jess has named out loud
    this.clock = 0;
    this.nextAt = params.firstNameAfter;
    this.amyHeld = 0; // times she's kept to the colour
    this.amyCaved = false;
  }

  /** Its nickname, once Jess has said it. */
  nameOf(specId: string): string | null {
    return this.announced.has(specId) ? this.names[specId] : null;
  }

  /**
   * One step. `ctx`: { jessFree, youNear, candidates: spec ids Jess could name now, nearest first }.
   * Returns { type: 'name', specId, nick } when Jess names one.
   */
  update(dt: number, ctx: { jessFree: unknown, youNear: unknown, candidates: string[] }): { type: 'name', specId: string, nick: string } | null {
    this.clock += dt;
    if (this.clock < this.nextAt || !ctx.jessFree || !ctx.youNear) return null;
    const specId = ctx.candidates.find((id) => this.names[id] && !this.announced.has(id));
    if (!specId) return null;
    this.announced.add(specId);
    this.nextAt = this.clock + this.p.nameEvery;
    return { type: 'name', specId, nick: this.names[specId] };
  }

  /**
   * What `girl` calls this quad when she mentions it: { nick, slip }. nick is its nickname or null for the colour. Amy
   * holds out for `amyHolds` mentions, then the next one slips (slip: true) and from then on she uses them.
   */
  refer(girl: string, specId: string): Referred {
    const nick = this.nameOf(specId);
    if (!nick || girl !== 'amy' || this.amyCaved) return { nick, slip: false };
    return this.amyHeld < this.p.amyHolds ? { nick: null, slip: false } : { nick, slip: true };
  }

  /** She did mention it, as `refer` said: that's what counts towards Amy holding out, or slipping. */
  mentioned(girl: string, specId: string, referred: Referred): void {
    if (girl !== 'amy' || this.amyCaved || !this.nameOf(specId)) return;
    if (referred.slip) this.amyCaved = true;
    else this.amyHeld++;
  }
}
