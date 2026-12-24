// The old parts a job takes off, once you have looked at them (#2190). Laid on the bench, each lies there until it is picked up again; out in
// the yard it goes in your pocket; and the scrap bin by the bench takes the one in your hands, or with empty hands everything in your pocket.
// The bin keeps the last few thrown in on top of its scrap, the older ones sunk out of sight. Nothing here is saved, and nothing a job does
// waits on it: a part left on the bench or in your pocket costs nothing. Pure, no Three.js: workshop/scrapBin.ts draws it and wires the keys.

import type { PartReading } from './heldPart.ts';

/** How many old parts the bench and the bin show (the Tune tab's "Old parts", and `farm barn scrap` in the console). */
export const DEFAULT_OLD_PART_PARAMS = {
  benchShown: 3, // old parts lying on the bench at once: a fourth laid there takes the oldest one's place, and that one is gone
  binShown: 3, // the last ones thrown in that lie on top of the bin's scrap; older ones have sunk out of sight
};
export type OldPartParams = typeof DEFAULT_OLD_PART_PARAMS;
export const OLD_PART_PARAM_RANGES = { benchShown: [1, 6, 1], binShown: [1, 6, 1] } as const;

/** The most of either that can show, the top of their ranges: the scrap bin makes this many places for each. */
export const MOST_SHOWN = 6;

/** What each old part is made of, which says how it sounds going in the bin: metal clatters, paper and rubber thud. */
export const OLD_PART_STUFF: Record<string, 'metal' | 'paper' | 'rubber' | undefined> = { plug: 'metal', piston: 'metal', chain: 'metal', filter: 'paper' };

/** The sound of `part` going in the bin: a cue of audio/useAudio.ts. */
export function clatterOf(part: string): 'binMetal' | 'binSoft' {
  return (OLD_PART_STUFF[part] ?? 'metal') === 'metal' ? 'binMetal' : 'binSoft';
}

/** What you call each old part in a prompt. */
export const OLD_NAMES: Record<string, string | undefined> = { plug: 'old plug', piston: 'old piston', filter: 'old air filter', chain: 'old chain' };

export const oldName = (part: string): string => OLD_NAMES[part] ?? `old ${part}`;

export class OldParts {
  declare params: OldPartParams;
  declare bench: PartReading[];
  declare pocket: PartReading[];
  declare bin: PartReading[];
  declare inHand: PartReading | null;
  declare binned: number;
  declare version: number;

  constructor(params: OldPartParams = { ...DEFAULT_OLD_PART_PARAMS }) {
    this.params = params;
    this.bench = []; // oldest first
    this.pocket = [];
    this.bin = []; // the last MOST_SHOWN thrown in, oldest first
    this.inHand = null; // one picked up again off the bench
    this.binned = 0; // how many have gone in, all told, this game
    this.version = 0; // goes up with every change, so what draws them knows to look again
  }

  /** Laid on the bench as a job carries on: past `benchShown` the oldest lying there is gone, as every old part was before the bin. */
  lay(reading: PartReading): void {
    this.bench.push(reading);
    while (this.bench.length > this.params.benchShown) this.bench.shift();
    this.version++;
  }

  /** Every old part gone: off the bench, out of your hands and pocket, and the bin down to its own scrap (the panel's). */
  clear(): void {
    this.bench = [];
    this.pocket = [];
    this.bin = [];
    this.inHand = null;
    this.version++;
  }

  /** In the yard, where there is no bench: in your pocket. */
  pocketIt(reading: PartReading): void {
    this.pocket.push(reading);
    this.version++;
  }

  /** The old parts lying on the bench now, oldest first: as many as `benchShown` lets lie there. */
  get onBench(): PartReading[] {
    return this.bench.slice(-this.params.benchShown);
  }

  /** The last few thrown in, newest first, that lie on top of the scrap. */
  get inBin(): PartReading[] {
    return this.bin.slice(-this.params.binShown).reverse();
  }

  /** E on the `i`th part on the bench (as `onBench` lists them): into your hands. Null if your hands hold one already or there is none. */
  pickUp(i: number): PartReading | null {
    const shown = this.onBench;
    const r = shown[i];
    if (this.inHand || !r) return null;
    this.bench.splice(this.bench.indexOf(r), 1);
    this.inHand = r;
    this.version++;
    return r;
  }

  /** The one in your hands back on the bench. */
  layBack(): boolean {
    const r = this.inHand;
    if (!r) return false;
    this.inHand = null;
    this.lay(r);
    return true;
  }

  /** The one in your hands into your pocket. */
  pocketHeld(): boolean {
    const r = this.inHand;
    if (!r) return false;
    this.inHand = null;
    this.pocketIt(r);
    return true;
  }

  /** What E on the bin would throw in: the one in your hands, or with them empty everything in your pocket. */
  throwing(handsEmpty: boolean): PartReading[] {
    if (this.inHand) return [this.inHand];
    return handsEmpty ? [...this.pocket] : [];
  }

  /** What looking at the bin offers, or null for nothing. */
  binPrompt(handsEmpty: boolean): string | null {
    const going = this.throwing(handsEmpty);
    if (!going.length) return null;
    if (this.inHand) return `Throw the ${oldName(this.inHand.part)} in the bin`;
    if (going.length === 1) return `Throw the ${oldName(going[0].part)} from your pocket in the bin`;
    return `Throw the ${going.length} old parts from your pocket in the bin`;
  }

  /** E on the bin: in they go. Returns the sound each makes going in (`clatterOf`), one for each part, in the order thrown. */
  throwIn(handsEmpty: boolean): string[] {
    const going = this.throwing(handsEmpty);
    if (!going.length) return [];
    if (this.inHand) this.inHand = null;
    else this.pocket = [];
    this.bin.push(...going);
    this.bin.splice(0, Math.max(0, this.bin.length - MOST_SHOWN));
    this.binned += going.length;
    this.version++;
    return going.map((r) => clatterOf(r.part));
  }

  /** One old part straight into the bin, leaving your hands and pocket as they are (the panel's and the console's throw, #2227). */
  throwOne(reading: PartReading): string {
    this.bin.push(reading);
    this.bin.splice(0, Math.max(0, this.bin.length - MOST_SHOWN));
    this.binned++;
    this.version++;
    return clatterOf(reading.part);
  }

  /** For the panel and the console. */
  describe(): string {
    const list = (rs: PartReading[]): string => (rs.length ? rs.map((r) => `${oldName(r.part)} (${r.kind})`).join(', ') : 'none');
    return `on the bench: ${list(this.onBench)}; in your hands: ${this.inHand ? list([this.inHand]) : 'none'}; in your pocket: ${list(this.pocket)}; showing in the bin: ${list(this.inBin)}; ${this.binned} thrown in`;
  }
}
