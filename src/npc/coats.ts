// Wax jackets from the barn. Two hang at the far end of the jumper rack, waxed cotton with corduroy collars, and when it has been
// raining on her for a while a girl stood about goes and puts one on, over her jumper if she has one. Once it has been dry for a
// good while she hangs it back up. The hood is up while it's really raining, and down behind the collar otherwise, under a
// helmet, or with a roof over her. It works as the jumpers do (jumpers.js); only the weather that calls for it differs.
//
// Left out (#186): after the dry spell, on a day that isn't cool, she slings it over the nearest quad's front rack or field gate (within
// `slingRange`) rather than walking it back to the barn. It stays there, carried on with the quad if it is driven off and kept by the
// save, until the rain comes back or the day cools, when she walks back to it and puts it on.

import { prop } from '../core/saveData.ts';
import { Jumpers, type RailWeather, type RailGirl, type RailNow, type RailEvent, type RailOffer, type RailSpot } from './jumpers.ts';

export const DEFAULT_COAT_PARAMS = {
  startAfter: 20, // seconds into the game before anyone thinks of a coat
  wetFor: 15, // seconds a girl has been rained on before she goes for one
  dryFor: 120, // seconds of dry weather before she hangs it up again (showers come back)
  weight: 1.2, // how much she cares for fetching a coat once she's been rained on (chooser.js weighs it)
  wetAbove: 0.2, // rain (0..1) above which she wants a coat
  hoodUpAbove: 0.3, // rain over which her hood goes up
  hoodDownBelow: 0.12, // and under which it goes down again (between the two it stays as it is)
  range: 160, // metres: how far she'll walk to the barn for one
  timeout: 60, // seconds she has to get to the rack before it's forgotten
  slingRange: 25, // metres: a quad's rack or a gate this near is where she leaves it, rather than walking it back (#186)
  coolBelow: 0.5, // weather warmth (0..1) under which it's cool: she keeps it for the barn's rack, and one she left out she goes back for
};

export const COAT_PARAM_RANGES = {
  startAfter: [0, 600, 10],
  wetFor: [0, 300, 5],
  dryFor: [0, 600, 5],
  weight: [0, 3, 0.05],
  wetAbove: [0, 1, 0.05],
  hoodUpAbove: [0, 1, 0.05],
  hoodDownBelow: [0, 1, 0.05],
  range: [10, 300, 5],
  timeout: [10, 180, 5],
  slingRange: [0, 100, 1],
  coolBelow: [0, 1, 0.05],
};

/** Where a coat can be left: over a quad's front rack or a field gate's top bar. */
export const LEFT_KINDS = ['quad', 'gate'];

/** The coats on the rack, by where they hang, and the colours they have unless the farm deals others (dealCoatColours). */
export const COATS = [
  { id: 'coatLeft', color: '#4b4a32' },
  { id: 'coatRight', color: '#5a4630' },
];

/** What the farm's wax jackets can be: the usual waxed cotton colours. */
export const COAT_PALETTE = [
  { name: 'olive', color: '#4b4a32' },
  { name: 'sage', color: '#6b6f52' },
  { name: 'navy', color: '#2b3141' },
  { name: 'rustic brown', color: '#5a4630' },
];

/** The corduroy of the collar, the same on every coat. */
export const COAT_COLLAR_COLOUR = '#5b3f28';

/** The farm's coats' colours, a different pair for each farm (from its own stream of the farm seed). */
export function dealCoatColours(random: () => number, count: number = COATS.length): string[] {
  const left = COAT_PALETTE.slice();
  const out: string[] = [];
  for (let i = 0; i < count && left.length; i++) out.push(left.splice(Math.floor(random() * left.length), 1)[0].color);
  return out;
}

type CoatParams = typeof DEFAULT_COAT_PARAMS;

/** Whether it's a day for a coat: raining. */
export function isCoatWeather(weather: { rain: number }, p: Pick<CoatParams, 'wetAbove'>): boolean {
  return weather.rain > p.wetAbove;
}

/**
 * Whether her hood is up: only with a coat on, never under a helmet or a roof, up in proper rain and down once it has nearly
 * stopped, staying as it was in between so it doesn't flap up and down as a shower comes and goes.
 */
export function hoodUp(
  was: boolean | null | undefined,
  { coat, helmet, covered, rain }: { coat: boolean, helmet?: boolean, covered?: boolean, rain: number },
  p: Pick<CoatParams, 'hoodUpAbove' | 'hoodDownBelow'>,
): boolean {
  if (!coat || helmet || covered) return false;
  if (rain > p.hoodUpAbove) return true;
  if (rain < p.hoodDownBelow) return false;
  return !!was;
}

export class Coats extends Jumpers {
  declare p: CoatParams;
  declare hoods: Record<string, boolean>;
  declare hoodHeld: Record<string, { up: boolean, until: number }>;

  constructor(params: CoatParams = { ...DEFAULT_COAT_PARAMS }, random: () => number = Math.random, colours: (string | null | undefined)[] | null = null) {
    super(params, random, colours, COATS);
    this.key = 'coat';
    this.hoods = {}; // girl id -> true while her hood is up
    this.hoodHeld = {}; // girl id -> { up, until }: the debug panel put it up or down, whatever the rain, for a while
  }

  /** The debug panel: her hood the other way for `secs` seconds, whatever the rain (she still needs a coat on). */
  toggleHood(girl: string, secs = 60): boolean {
    this.hoodHeld[girl] = { up: !this.hoods[girl], until: this.clock + secs };
    return this.hoodHeld[girl].up;
  }

  /** Whether she has a coat on and where her hood is, for the debug panel and console. */
  describe(girl: string): string {
    const coat = this.worn[girl];
    const job = this.pending[girl];
    if (job) return job.kind === 'fetch' ? 'on her way to the rack for a coat' : job.kind === 'sling' ? 'on her way to leave her coat' : 'on her way to hang her coat up';
    const left = this.leftBy(girl);
    if (!coat && left) return `left over a ${this.left[left].spot.kind === 'quad' ? "quad's rack" : 'gate'}`;
    if (!coat) return 'none';
    return `on, hood ${this.hoods[girl] ? 'up' : 'down'}`;
  }

  override wanted(weather: RailWeather): boolean {
    return isCoatWeather(weather, this.p);
  }

  /** Whether the day is cool enough for her to want a coat she left out back on (and to keep it for the barn's rack). */
  cool(weather: RailWeather): boolean {
    return weather.warmth < this.p.coolBelow;
  }

  /** A girl wants hers in the rain, or with one of hers left out, as the day cools. */
  override wantedBy(girl: string, weather: RailWeather): boolean {
    return this.wanted(weather) || (!!this.leftBy(girl) && this.cool(weather));
  }

  /** The coat `girl` left out, or null. */
  leftBy(girl: string): string | null {
    return Object.keys(this.left).find((id) => this.left[id].girl === girl) ?? null;
  }

  /** Where a coat was left ({ girl, spot: { kind, id } }), or null if it is on the rack or worn. */
  leftAt(coat: string): { girl: string, spot: { kind: string, id: string } } | null {
    return this.left[coat] ?? null;
  }

  /** The nearest of `spots` to her within `slingRange`, or null. */
  nearestSpot(g: { x: number, z: number }, spots: RailSpot[] = []): RailSpot | null {
    let best: RailSpot | null = null;
    let bestD = this.p.slingRange;
    for (const s of spots) {
      const d = Math.hypot(s.x - g.x, s.z - g.z);
      if (d <= bestD) [best, bestD] = [s, d];
    }
    return best;
  }

  /** After a dry spell: over the nearest quad's rack or gate on a day that isn't cool, else back to the barn's rack as always. */
  override takeOff(g: RailGirl, wearing: string, ctx?: RailNow): RailEvent {
    if (!ctx) throw new TypeError('Coats.takeOff: what is going on is needed, to find where to leave it'); // as reading its weather would have thrown
    const spot = this.cool(ctx.weather) ? null : this.nearestSpot(g, ctx.spots);
    if (!spot) return super.takeOff({ ...g, tieChance: 0 }, wearing, ctx); // a coat isn't tied round her waist: back to the rack
    this.pending[g.id] = { kind: 'sling', jumper: wearing, until: this.clock + this.p.timeout };
    return { type: 'sling', girl: g.id, jumper: wearing, spot: { kind: spot.kind, id: spot.id } };
  }

  /** She got there and slung it over the rack or the gate: off her, and left there (#186). */
  slung(girl: string, coat: string, spot: { kind: string, id: string }): void {
    delete this.pending[girl];
    if (this.worn[girl] === coat) delete this.worn[girl];
    this.left[coat] = { girl, spot: { kind: spot.kind, id: spot.id } };
    this.coldFor[girl] = 0;
    this.hoods[girl] = false;
  }

  /**
   * As the jumpers' (a coat from the rack in the rain), and before it a girl's own coat where she left it, once she has wanted it a
   * while: [{ key: 'coat', girl, jumper, from: { kind, id, x, z }, weight }]. Not while she is too far from it, nor if its quad has gone.
   * A girl with one left out doesn't fetch another from the rack on a cool dry day.
   */
  override offers(ctx: RailNow): RailOffer[] {
    const p = this.p;
    if (this.clock < p.startAfter) return [];
    const mine: RailOffer[] = [];
    for (const g of ctx.girls) {
      const coat = this.leftBy(g.id);
      if (!coat || !g.free || this.pending[g.id] || this.worn[g.id] || (this.coldFor[g.id] ?? 0) < this.onAfter) continue;
      const { spot } = this.left[coat];
      const at = (ctx.spots ?? []).find((s) => s.kind === spot.kind && s.id === spot.id);
      if (at && Math.hypot(at.x - g.x, at.z - g.z) <= p.range) mine.push({ key: this.key, girl: g.id, jumper: coat, from: { ...at }, weight: p.weight });
    }
    const wet = this.wanted(ctx.weather);
    const rack = super.offers(ctx).filter((o) => !mine.some((m) => m.girl === o.girl) && (wet || !this.leftBy(o.girl)));
    return [...mine, ...rack];
  }

  /** As the jumpers', or for her own coat left out: she walks to where it is, { type: 'fetch', girl, jumper, from }. */
  override take(offer: { girl: string, jumper: string, from?: RailSpot }): RailEvent | null {
    if (!offer.from) return super.take(offer);
    if (!this.left[offer.jumper]) return null;
    this.pending[offer.girl] = { kind: 'fetch', jumper: offer.jumper, until: this.clock + this.p.timeout };
    return { type: 'fetch', girl: offer.girl, jumper: offer.jumper, from: offer.from };
  }

  /**
   * Coats left on a quad or a gate that isn't there any more (`exists(spot)` says no: the quad sold and collected, or not in this
   * morning's fleet) go back on the barn's rack, so she isn't left without one. Returns whether any did.
   */
  pruneLeft(exists: (spot: { kind: string, id: string }) => boolean): boolean {
    let gone = false;
    for (const [coat, { spot }] of Object.entries(this.left)) {
      if (exists(spot)) continue;
      delete this.left[coat];
      gone = true;
    }
    return gone;
  }

  /** The coats left out, as plain data for the save: [{ coat, girl, spot: { kind, id } }]. */
  captureLeft(): { coat: string, girl: string, spot: { kind: string, id: string } }[] {
    return Object.entries(this.left).map(([coat, { girl, spot }]) => ({ coat, girl, spot: { ...spot } }));
  }

  /** Puts back the coats left out from a save (captureLeft); an old save without them changes nothing, and nonsense is dropped. */
  restoreLeft(list: unknown): void {
    if (!Array.isArray(list)) return;
    this.left = {};
    for (const e of list) {
      // Read as the JavaScript read it: a coat on this rack, a girl's name, and a spot of a kind she leaves one on.
      const coat = prop(e, 'coat');
      const girl = prop(e, 'girl');
      const spot = prop(e, 'spot');
      const kind = prop(spot, 'kind');
      if (!this.list.some((c) => c.id === coat) || typeof girl !== 'string' || typeof kind !== 'string' || !LEFT_KINDS.includes(kind)) continue;
      const id = prop(spot, 'id');
      if (typeof id !== 'string' || typeof coat !== 'string') continue; // a coat on the rack is named by a string
      this.left[coat] = { girl, spot: { kind, id } };
    }
  }

  override get onAfter(): number {
    return this.p.wetFor;
  }

  override get offAfter(): number {
    return this.p.dryFor;
  }

  /**
   * Hoods up or down. `girls`: [{ id, helmet, covered }] (helmet on her head; a roof over her). Returns the girls whose hood
   * changed, [{ girl, up }].
   */
  updateHoods(rain: number, girls: { id: string, helmet?: boolean, covered?: boolean }[]): { girl: string, up: boolean }[] {
    const out: { girl: string, up: boolean }[] = [];
    for (const g of girls) {
      const was = !!this.hoods[g.id];
      const held = this.hoodHeld[g.id];
      if (held && this.clock > held.until) delete this.hoodHeld[g.id];
      const up = this.hoodHeld[g.id] && this.worn[g.id] ? this.hoodHeld[g.id].up : hoodUp(was, { coat: !!this.worn[g.id], helmet: g.helmet, covered: g.covered, rain }, this.p);
      if (up !== was) {
        this.hoods[g.id] = up;
        out.push({ girl: g.id, up });
      }
    }
    return out;
  }
}
