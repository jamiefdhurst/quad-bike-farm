import type * as THREE from 'three';
import { trimMaterial } from '../vehicle/detail/trim.ts';
// Jumpers from the barn. There are two on a rail in the barn, grey and beige, oversized and dull, and neither girl likes
// them. When the day has been cold or wet for a while a girl stood about goes and puts one on; once it has been warm and
// dry for a while she goes back and hangs it up, or (as people really do, #186) ties it round her waist by its sleeves where
// she stands, puts it back on there as it cools, and hangs it up when she is next by the rail. How often she ties it rather than
// walking it back is hers (`jumperTieChance` in characters.js: Amy, who is tidy, half the time). Pure logic: the game says
// what the weather and the girls are doing, does the walking and the dressing this module asks for, and tells it back what happened.

export const DEFAULT_JUMPER_PARAMS = {
  startAfter: 40, // seconds into the game before anyone feels the cold
  coldFor: 25, // seconds a girl has felt cold (or wet) before she goes for one
  warmFor: 60, // seconds of warm, dry weather before she takes it off again
  weight: 1, // how much she cares for fetching a jumper once she's cold enough to want one (chooser.js weighs it)
  coldBelow: 0.5, // weather warmth (0..1) under which it's cold (overcast, drizzle, rain, fog)
  wetAbove: 0.25, // rain (0..1) above which she's wet
  range: 140, // metres: how far she'll walk to the barn for it
  timeout: 60, // seconds she has to get to the rail before it's forgotten
  hangNear: 15, // metres from the rail within which a girl free with one tied round her waist goes and hangs it up (#186)
};

export const JUMPER_PARAM_RANGES = {
  startAfter: [0, 600, 10],
  coldFor: [0, 300, 5],
  warmFor: [0, 600, 5],
  weight: [0, 3, 0.05],
  coldBelow: [0, 1, 0.05],
  wetAbove: [0, 1, 0.05],
  range: [10, 300, 5],
  timeout: [10, 180, 5],
  hangNear: [0, 60, 1],
};

/** The jumpers on the rail, by where they hang, and the colours they have unless the farm deals others (dealJumperColours). */
export const JUMPERS = [
  { id: 'left', color: '#7b7d80' },
  { id: 'right', color: '#b7a98c' },
];

/** What the farm's jumpers can be knitted in: dull, practical colours, grey and beige among them. */
export const JUMPER_PALETTE = [
  { name: 'grey', color: '#7b7d80' },
  { name: 'beige', color: '#b7a98c' },
  { name: 'navy', color: '#3d4a62' },
  { name: 'bottle green', color: '#3f5a46' },
  { name: 'burgundy', color: '#6c3439' },
  { name: 'mustard', color: '#b08b42' },
  { name: 'oatmeal', color: '#cfc4a8' },
  { name: 'charcoal', color: '#4b4c50' },
  { name: 'heather blue', color: '#6b7c93' },
  { name: 'rust', color: '#8d5337' },
  { name: 'moss', color: '#6d7442' },
];

/** The farm's jumpers' colours, a different pair for each farm (from its own stream of the farm seed, so it's the same every day). */
export function dealJumperColours(random: () => number, count: number = JUMPERS.length): string[] {
  const left = JUMPER_PALETTE.slice();
  const out: string[] = [];
  for (let i = 0; i < count && left.length; i++) out.push(left.splice(Math.floor(random() * left.length), 1)[0].color);
  return out;
}

/** The weather as the rail reads it: how warm (0..1) and how hard it rains (0..1). */
export interface RailWeather { warmth: number, rain: number }

/**
 * What the rail's params have in common, the jumpers' and the coats'. The jumpers' own (the cold that calls for one, and how long) a coat
 * hasn't: Coats reads its own weather and times in their place.
 */
export interface RailParams { startAfter: number, weight: number, wetAbove: number, range: number, timeout: number, hangNear?: number, coldBelow?: number, coldFor?: number, warmFor?: number }

/** A girl as the rail reads her: free is stood about with nothing on; tieChance how often she ties it round her waist. */
export interface RailGirl { id: string, free: boolean, x: number, z: number, tieChance?: number }

/** Where a coat can be left (Coats): a quad's rack or a gate. */
export interface RailSpot { kind: string, id: string, x: number, z: number }

/** What the game tells the rail each step (see update). */
export interface RailNow { weather: RailWeather, girls: RailGirl[], rail: { x: number, z: number }, spots?: RailSpot[] }

/** What a girl is to do: fetch one, hang it up, tie it round her waist or put it back on, or (a coat) leave it somewhere. */
export interface RailEvent { type: string, girl: string, jumper?: string, spot?: { kind: string, id: string }, from?: RailSpot }

/** A fetch she could choose: from the rail, or (a coat) from where she left it. */
export interface RailOffer { key: string, girl: string, jumper: string, from?: RailSpot, weight: number }

/** Whether it's a day for a jumper: cold or wet. */
export function isJumperWeather(weather: RailWeather, p: { coldBelow?: number, wetAbove: number }): boolean {
  return weather.warmth < (p.coldBelow ?? NaN) || weather.rain > p.wetAbove; // NaN, as undefined compares
}

export class Jumpers {
  declare p: RailParams;
  declare key: string;
  declare list: { id: string, color: string }[];
  declare random: () => number;
  declare clock: number;
  declare worn: Record<string, string>;
  declare pending: Record<string, { kind: string, jumper: string, until: number }>;
  declare coldFor: Record<string, number>;
  declare warmFor: Record<string, number>;
  declare forced: boolean;
  declare asked: Record<string, string>;
  declare manual: Set<string>;
  declare tied: Record<string, boolean>;
  declare left: Record<string, { girl: string, spot: { kind: string, id: string } }>;

  constructor(params: RailParams = { ...DEFAULT_JUMPER_PARAMS }, random: () => number, colours: (string | null | undefined)[] | null = null, list: { id: string, color: string }[] = JUMPERS) {
    this.p = params;
    this.key = 'jumper'; // the offer's kind (chooser.js)
    // The jumpers on this farm's rail: the same places, in the colours it dealt.
    this.list = list.map((j, i) => ({ ...j, color: colours?.[i] ?? j.color }));
    this.random = random;
    this.clock = 0;
    this.worn = {}; // girl id -> jumper id she has on
    this.pending = {}; // girl id -> { kind: 'fetch' | 'hang', jumper, until }
    this.coldFor = {}; // girl id -> seconds she has been cold
    this.warmFor = {}; // girl id -> seconds she has been warm while wearing one
    this.forced = false; // fetch one at the first chance (the debug panel)
    this.asked = {}; // girl id -> 'fetch' | 'hang': the debug panel wants her to, whatever the weather
    this.manual = new Set(); // girls whose jumper was asked for, who keep it on until asked to take it off
    this.tied = {}; // girl id -> true while hers is tied round her waist rather than on (#186); `worn` still says which
    this.left = {}; // jumper or coat id -> { girl, spot }: left somewhere other than the rail (Coats: over a quad's rack or a gate, #186)
  }

  /** Whether the weather calls for one (Coats has its own). */
  wanted(weather: RailWeather): boolean {
    return isJumperWeather(weather, this.p);
  }

  /** Whether `girl` wants hers now: the weather, and for a coat she left out, the day cooling too (Coats). */
  wantedBy(_girl: string, weather: RailWeather): boolean {
    return this.wanted(weather);
  }

  /** Whether hers is tied round her waist (#186). */
  isTied(girl: string): boolean {
    return !!this.tied[girl];
  }

  /**
   * What she does with it after a warm spell, where she stands (`g` from the update's girls): ties it round her waist (by her own
   * `tieChance`, #186), else walks it back to the rail as she always did. Returns the event; Coats has its own, which reads `ctx`.
   */
  takeOff(g: RailGirl, wearing: string, _ctx?: RailNow): RailEvent {
    const tie = g.tieChance ?? NaN; // a girl without one never ties it, as undefined compared
    if (tie > 0 && this.random() < tie) {
      this.tied[g.id] = true;
      this.coldFor[g.id] = 0;
      return { type: 'tie', girl: g.id, jumper: wearing };
    }
    this.pending[g.id] = { kind: 'hang', jumper: wearing, until: this.clock + this.p.timeout };
    return { type: 'hang', girl: g.id, jumper: wearing };
  }

  /** Seconds of that weather before she goes for one, and of the other kind before she hangs it up (Coats has its own). */
  get onAfter(): number {
    return this.p.coldFor ?? NaN; // the jumpers' params always have it; NaN compares as undefined did
  }

  get offAfter(): number {
    return this.p.warmFor ?? NaN;
  }

  /** Jumpers on the rail, not on a girl and not about to be. */
  free(): { id: string, color: string }[] {
    const taken = new Set([...Object.values(this.worn), ...Object.keys(this.left), ...Object.values(this.pending).filter((j) => j.kind === 'fetch').map((j) => j.jumper)]);
    return this.list.filter((j) => !taken.has(j.id));
  }

  /** Jumpers on the rail for drawing: not worn or left elsewhere, though one being fetched still hangs there until she lifts it. */
  onRail(): { id: string, color: string }[] {
    const worn = new Set([...Object.values(this.worn), ...Object.keys(this.left)]);
    return this.list.filter((j) => !worn.has(j.id));
  }

  /** The colour a jumper is knitted in. */
  colourOf(id: string): string | null {
    return this.list.find((j) => j.id === id)?.color ?? null;
  }

  /** The debug panel: send her for a jumper if she has none, or to hang hers up if she has. Returns which. */
  toggle(girl: string): string {
    this.asked[girl] = this.worn[girl] ? 'hang' : 'fetch';
    return this.asked[girl];
  }

  /** She got there and put it on. */
  dressed(girl: string, jumper: string): void {
    delete this.pending[girl];
    delete this.tied[girl];
    delete this.left[jumper]; // from where she left it, if she did
    this.worn[girl] = jumper;
    this.warmFor[girl] = 0;
  }

  /** She got there and hung it up. */
  hung(girl: string): void {
    this.manual.delete(girl);
    delete this.pending[girl];
    delete this.worn[girl];
    delete this.tied[girl];
    this.coldFor[girl] = 0;
  }

  /** She couldn't get there (something else came up): forget it. */
  cancel(girl: string): void {
    delete this.pending[girl];
  }

  /**
   * One step. `ctx`:
   *   weather: { warmth, rain }
   *   girls: [{ id, free, x, z, tieChance }]   free: stood about with nothing on; tieChance: how often she ties it round her waist
   *   rail: { x, z }                  where the jumpers hang
   *   spots: [{ kind, id, x, z }]     where a coat can be left (Coats)
   * Returns events: { type: 'fetch', girl, jumper } and { type: 'hang', girl, jumper }: she is to go to the rail and do it;
   * { type: 'tie' | 'untie', girl, jumper }: she ties hers round her waist, or puts it back on, where she stands (#186).
   */
  update(dt: number, ctx: RailNow): RailEvent[] {
    const p = this.p;
    const events: RailEvent[] = [];
    this.clock += dt;
    const cold = this.wanted(ctx.weather);
    for (const [girl, job] of Object.entries(this.pending)) if (this.clock > job.until) delete this.pending[girl];
    for (const g of ctx.girls) {
      const wearing = this.worn[g.id];
      const tied = this.isTied(g.id);
      if (wearing && !tied) {
        this.warmFor[g.id] = cold ? 0 : (this.warmFor[g.id] ?? 0) + dt;
      } else {
        this.coldFor[g.id] = this.wantedBy(g.id, ctx.weather) ? (this.coldFor[g.id] ?? 0) + dt : 0;
      }
      if (!g.free || this.pending[g.id]) continue;
      const asked = this.asked[g.id];
      if (asked === 'hang' && wearing) {
        delete this.asked[g.id];
        this.manual.delete(g.id);
        this.pending[g.id] = { kind: 'hang', jumper: wearing, until: this.clock + p.timeout };
        events.push({ type: 'hang', girl: g.id, jumper: wearing });
        continue;
      }
      if (asked === 'fetch' && !wearing && this.free().length) {
        delete this.asked[g.id];
        this.manual.add(g.id);
        const jumper = this.free()[0];
        this.pending[g.id] = { kind: 'fetch', jumper: jumper.id, until: this.clock + p.timeout };
        events.push({ type: 'fetch', girl: g.id, jumper: jumper.id });
        continue;
      }
      if (tied) {
        // Round her waist: back on where she stands once she has been cold a while, or hung up if she is free by the rail.
        if ((this.coldFor[g.id] ?? 0) >= this.onAfter) {
          delete this.tied[g.id];
          this.warmFor[g.id] = 0;
          this.coldFor[g.id] = 0;
          events.push({ type: 'untie', girl: g.id, jumper: wearing });
        } else if (Math.hypot(ctx.rail.x - g.x, ctx.rail.z - g.z) <= (p.hangNear ?? 0)) {
          this.pending[g.id] = { kind: 'hang', jumper: wearing, until: this.clock + p.timeout };
          events.push({ type: 'hang', girl: g.id, jumper: wearing });
        }
        continue;
      }
      if (wearing) {
        if (this.manual.has(g.id)) continue;
        if (this.warmFor[g.id] >= this.offAfter) events.push(this.takeOff(g, wearing, ctx));
        continue;
      }
      // Fetching one is an offer (offers, take); only the debug panel's forced one starts here.
      if (!this.forced || Math.hypot(ctx.rail.x - g.x, ctx.rail.z - g.z) > p.range || !this.free()[0]) continue;
      this.forced = false;
      const fetch = this.take({ girl: g.id, jumper: this.free()[0].id }); // never null: there is one free
      if (fetch) events.push(fetch);
    }
    return events;
  }

  /**
   * A jumper for each free girl who has been cold a while and has none on (the same `ctx` as update): [{ key: 'jumper', girl, jumper,
   * weight }] for the chooser. Not before the start, nor for a girl too far from the rail or one on her way already.
   */
  offers(ctx: RailNow): RailOffer[] {
    const p = this.p;
    if (this.clock < p.startAfter || !this.free()[0]) return [];
    return ctx.girls
      .filter((g) => g.free && !this.pending[g.id] && !this.worn[g.id] && (this.coldFor[g.id] ?? 0) >= this.onAfter && Math.hypot(ctx.rail.x - g.x, ctx.rail.z - g.z) <= p.range)
      .map((g) => ({ key: this.key, girl: g.id, jumper: this.free()[0].id, weight: p.weight }));
  }

  /** She chose to fetch one: books it and returns the event the game acts on, { type: 'fetch', girl, jumper }. */
  take(offer: { girl: string, jumper: string, from?: RailSpot }): RailEvent | null {
    const jumper = this.free().find((j) => j.id === offer.jumper) ?? this.free()[0];
    if (!jumper) return null;
    this.pending[offer.girl] = { kind: 'fetch', jumper: jumper.id, until: this.clock + this.p.timeout };
    return { type: 'fetch', girl: offer.girl, jumper: jumper.id };
  }
}

/**
 * The cloth a jumper or coat hanging on the barn's peg stand is drawn in (#1411, world/jumperRail.ts): the trim kit's stocking stitch for a jumper's
 * wool, its creased waxed cotton with a sheen for a wax jacket's, and the kit's pile for a coat's corduroy collar, each in the garment's own colour.
 */
export function garmentCloth(kind: 'knit' | 'wax' | 'cord', colour: THREE.ColorRepresentation): THREE.Material {
  const key = `${kind} ${String(colour)}`;
  const made = cloths.get(key) ?? (kind === 'cord' ? doubleSided(trimMaterial('carpet', colour)) : (kind === 'wax' ? trimMaterial('wax', colour, { roughness: 0.55 }) : trimMaterial('knit', colour, { roughness: 1 })));
  cloths.set(key, made);
  return made;
}
/** The collar is an open band, seen from inside as well as out. */
function doubleSided(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.side = 2; // THREE.DoubleSide, without importing three's values here
  return m;
}
const cloths = new Map<string, THREE.Material>(); // one for each kind and colour, so both coats' collars share theirs
