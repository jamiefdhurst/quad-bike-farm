// The farm vehicles' keys (#210, was TODO 319). Each hangs on its hook on the board by the barn doors; you take it from there to switch
// a vehicle on, and get off near the barn with it switched off and you hang it back. Anywhere else it stays in the ignition, where it was
// left. Now and then Jess pockets one when she gets off, or whoever gets off out in long grass leaves it lying there, and then the spare on
// the spares hook does instead. The girls know who had each one last. Pure logic: the game says who got on or off what, where, and what
// is pressed at the board; this says where every key is.

export const DEFAULT_KEY_PARAMS = {
  hangRange: 30, // metres from the board within which a vehicle left switched off has its key hung back on the board
  pocketChance: 0.2, // the chance Jess pockets the key when she gets off a vehicle she drove
  grassChance: 0.06, // the chance the key is left in the grass when someone gets off a switched-off vehicle in long grass
  keepFor: 900, // seconds Jess keeps a key before she hangs it back herself
  dropSpread: 1.6, // metres from the vehicle a key left in the grass lies
  remarkRange: 25, // metres a girl can be from you to say where a missing key is
};

export const KEY_PARAM_RANGES = {
  hangRange: [5, 120, 1],
  pocketChance: [0, 1, 0.05],
  grassChance: [0, 1, 0.01],
  keepFor: [30, 3600, 30],
  dropSpread: [0.3, 5, 0.1],
  remarkRange: [5, 80, 1],
};

/** Where a key can be. The spare is only ever on its hook, in its vehicle or with you. */
export const KEY_PLACES = ['board', 'in', 'you', 'jess', 'grass'];
const SPARE_PLACES = ['board', 'in', 'you'];

/** How the board and the debug tools say where a key is. */
export function placeWords(at, who = null) {
  if (at === 'board') return 'on its hook';
  if (at === 'in') return 'in the ignition';
  if (at === 'you') return 'with you';
  if (at === 'jess') return 'Jess has it';
  if (at === 'grass') return who ? `left in the grass (${who === 'you' ? 'you' : who === 'amy' ? 'Amy' : 'Jess'} had it last)` : 'left in the grass';
  return at;
}

export class Keys {
  constructor(params = { ...DEFAULT_KEY_PARAMS }, random = Math.random) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.keys = {}; // vehicle id -> { at, x, z, last, until }: `last` who had it last ('you', 'amy', 'jess' or null), `until` when Jess gives in
    this.spares = {}; // vehicle id -> 'board' | 'in' | 'you'
  }

  /** Gives each of `ids` a key and a spare if it has none yet, at `at` (the board on the first day, the ignition for one bought later). */
  ensure(ids, at = 'board') {
    for (const id of ids) {
      if (!this.keys[id]) this.keys[id] = { at, last: null };
      if (!this.spares[id]) this.spares[id] = 'board';
    }
  }

  /** Whether the key or the spare is in the vehicle's ignition. */
  inIgnition(id) {
    return this.keys[id]?.at === 'in' || this.spares[id] === 'in';
  }

  /** A vehicle with no key here (a girl's own car) needs none. */
  needsKey(id) {
    return !!this.keys[id];
  }

  /**
   * You turn the key: the one in it, or the key or the spare you have, which goes in. Returns { ok } or { ok: false, at, last } saying where
   * the key is and who had it last.
   */
  switchOn(id) {
    const k = this.keys[id];
    if (!k || this.inIgnition(id)) return { ok: true };
    if (k.at === 'you') {
      k.at = 'in';
      k.last = 'you';
      return { ok: true };
    }
    if (this.spares[id] === 'you') {
      this.spares[id] = 'in';
      return { ok: true };
    }
    return { ok: false, at: k.at, last: k.last };
  }

  /**
   * Its ignition went on with no key of yours turned: a girl took it to drive (or the debug tools started it). She takes the key off the board
   * (or out of her own pocket), or the spare if the key is gone; nothing the girls do ever waits for a key.
   */
  started(id, who) {
    const k = this.keys[id];
    if (!k) return;
    if (k.at === 'in') {
      if (who) k.last = who;
      return;
    }
    if (this.spares[id] === 'in') return;
    if (k.at === 'board' || (who && k.at === who)) {
      k.at = 'in';
      k.last = who ?? k.last;
      delete k.until;
    } else if (this.spares[id] === 'board') {
      this.spares[id] = 'in';
    } // with the key and the spare both away (a push-start with neither), it runs without one, and K won't switch it on again
  }

  /** `who` has just got off it, running or not: Jess may pocket the key. Returns { type: 'pocket' } if she did, else null. */
  gotOff(id, who) {
    const k = this.keys[id];
    if (k?.at !== 'in' || who !== 'jess' || !(this.random() < this.p.pocketChance)) return null;
    Object.assign(k, { at: 'jess', last: 'jess', until: this.clock + this.p.keepFor });
    return { type: 'pocket', id, who };
  }

  /**
   * `who` got off it and it is switched off. `ctx`: { nearBoard, cover (0..1, long grass), x, z }. Near the board the key goes back on its
   * hook; out in long grass it may be left lying; otherwise it stays in the ignition. Returns what happened or null.
   */
  left(id, who, ctx) {
    const k = this.keys[id];
    if (!k) return null;
    const which = k.at === 'in' ? 'key' : this.spares[id] === 'in' ? 'spare' : null;
    if (!which) return null;
    if (which === 'key') k.last = who;
    if (ctx.nearBoard) {
      if (which === 'key') k.at = 'board';
      else this.spares[id] = 'board';
      return { type: 'hung', id, which };
    }
    if (which === 'key' && ctx.cover > 0.5 && this.random() < this.p.grassChance) {
      const a = this.random() * Math.PI * 2;
      const r = this.p.dropSpread * (0.4 + 0.6 * this.random());
      k.at = 'grass';
      k.x = ctx.x + Math.cos(a) * r;
      k.z = ctx.z + Math.sin(a) * r;
      return { type: 'grass', id, who, x: k.x, z: k.z };
    }
    return null;
  }

  /** What E does at the board on this vehicle's hook, in order: hang back what you have, or take the key, or the spare. */
  boardAct(id) {
    const k = this.keys[id];
    if (!k) return null;
    if (k.at === 'you') return 'hangKey';
    if (this.spares[id] === 'you') return 'hangSpare';
    if (k.at === 'board') return 'takeKey';
    if (this.spares[id] === 'board') return 'takeSpare';
    return null;
  }

  /** Does what `boardAct` says. Returns the act, or null if there was nothing on the hook to take and nothing to hang. */
  useBoard(id) {
    const act = this.boardAct(id);
    if (act === 'hangKey') this.keys[id].at = 'board';
    else if (act === 'hangSpare') this.spares[id] = 'board';
    else if (act === 'takeKey') Object.assign(this.keys[id], { at: 'you', last: 'you' });
    else if (act === 'takeSpare') this.spares[id] = 'you';
    return act;
  }

  /** You picked it up out of the grass. */
  pickUp(id) {
    const k = this.keys[id];
    if (k?.at !== 'grass') return false;
    k.at = 'you';
    k.last = 'you';
    delete k.x;
    delete k.z;
    return true;
  }

  /** You asked her for it and she hands it over. True if she had it. */
  askFor(id, girl) {
    const k = this.keys[id];
    if (!k || k.at !== girl) return false;
    k.at = 'you';
    k.last = 'you';
    delete k.until;
    return true;
  }

  /** The ids of the keys this girl has in her pocket. */
  keeping(girl) {
    return Object.entries(this.keys).filter(([, k]) => k.at === girl).map(([id]) => id);
  }

  /** The keys lying in the grass: [{ id, x, z }]. */
  lying() {
    return Object.entries(this.keys).filter(([, k]) => k.at === 'grass').map(([id, k]) => ({ id, x: k.x, z: k.z }));
  }

  /** One step. Returns the keys Jess has kept long enough and hung back herself: [{ type: 'giveIn', id }]. */
  update(dt) {
    this.clock += dt;
    const out = [];
    for (const [id, k] of Object.entries(this.keys)) {
      if (k.at !== 'jess' || !(this.clock > (k.until ?? Infinity))) continue;
      k.at = 'board';
      delete k.until;
      out.push({ type: 'giveIn', id });
    }
    return out;
  }

  /**
   * What a girl says when you can't find the key: where it is, from what she knows. `speaker` is 'amy' or 'jess'. Returns the line's key in
   * keyLines.js.
   */
  lineFor(id, speaker) {
    const k = this.keys[id];
    if (!k) return null;
    if (k.at === 'board') return 'keyOnBoard';
    if (k.at === 'jess') return 'keyPocketed'; // Jess owns up, or Amy knows her
    const last = k.last;
    if (!last) return 'keyNoIdea';
    if (last === speaker) return 'keyIHadIt';
    if (last === 'you') return 'keyYouHadIt';
    return 'keyFriendHadIt'; // the other girl
  }

  toJSON() {
    const keys = {};
    for (const [id, k] of Object.entries(this.keys)) keys[id] = { at: k.at, last: k.last, ...(k.at === 'grass' ? { x: k.x, z: k.z } : {}) };
    return { keys, spares: { ...this.spares } };
  }

  /** Back from a save: unknown places and bad numbers are dropped, so a hand-edited save loads. Jess's clock starts again. */
  restore(data) {
    this.keys = {};
    this.spares = {};
    for (const [id, k] of Object.entries(data?.keys ?? {})) {
      if (!KEY_PLACES.includes(k?.at)) continue;
      if (k.at === 'grass' && !(Number.isFinite(k.x) && Number.isFinite(k.z))) continue;
      const last = ['you', 'amy', 'jess'].includes(k.last) ? k.last : null;
      this.keys[id] = { at: k.at, last, ...(k.at === 'grass' ? { x: k.x, z: k.z } : {}), ...(k.at === 'jess' ? { until: this.clock + this.p.keepFor } : {}) };
    }
    for (const [id, at] of Object.entries(data?.spares ?? {})) if (SPARE_PLACES.includes(at)) this.spares[id] = at;
  }

  describe(name = (id) => id) {
    const rows = Object.entries(this.keys).map(([id, k]) => `${name(id)} ${placeWords(k.at, k.at === 'grass' ? k.last : null)}${this.spares[id] !== 'board' ? `, spare ${placeWords(this.spares[id])}` : ''}`);
    return rows.length ? rows.join('; ') : 'no keys yet';
  }
}
