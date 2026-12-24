// What holding E on a thing sounds like (#2230). Each interactable with a hold names its sound where it is added (`holdSound`,
// interaction/interaction.ts): one of the workshop's hold sounds (audio/workshopAudio.ts, #2191) with, for a pour, how full what it pours into
// is; 'own' where the act already makes its own sound (the kettle's splash, the pit cover's clacks, a job by hand); or 'none'. One place plays
// them (`HoldSounds`, run by audio/holdSoundFeature.ts): it starts the named sound when a hold works, feeds it the fill each frame so a pour's
// note rises as its vessel fills, and lets it go when the hold stops, so a pour drips. A hold that names nothing makes no sound, and
// tests/holdSounds.test.js fails until it names one. Before this, every hold played the jerry can's one glug.
// Jamie, 24 December 2026: "Yes any pour should be using the same sound if it's better. The current pit sound for everything was bad".

import { HOLD_SOUNDS, type HandSoundKind, type HoldReading } from './workshopAudio.ts';
import type { Where } from './soundHub.ts';

/** What a hold sounds like now: a hold sound by name, with how full (0 to 1) the thing poured into is where the game knows; 'own'; or 'none'. */
export type HoldSoundNow = 'none' | 'own' | HandSoundKind | { sound: HandSoundKind, full: number };
/** What an interactable with a hold says it sounds like: as it is, or a function asked each frame the hold works. */
export type HoldSound = HoldSoundNow | (() => HoldSoundNow);

/** A sound to play for a hold this frame. */
export interface HoldSoundPlay { sound: HandSoundKind; full: number }

/** The sound to play for a hold this frame, or null for none: its own, 'none', a name that is no hold's sound, or no name at all. */
export function holdSoundOf(item: { holdSound?: HoldSound }): HoldSoundPlay | null {
  const s = typeof item.holdSound === 'function' ? item.holdSound() : item.holdSound;
  if (!s || s === 'none' || s === 'own') return null;
  if (typeof s === 'string') return HOLD_SOUNDS.includes(s) ? { sound: s, full: 0 } : null;
  if (!HOLD_SOUNDS.includes(s.sound)) return null;
  return { sound: s.sound, full: Number.isFinite(s.full) ? Math.min(1, Math.max(0, s.full)) : 0 };
}

/** The workshop's sounds as a hold plays them (WorkshopAudio). */
export interface HoldVoices {
  held: HandSoundKind | null;
  attach(): boolean;
  hold(kind: HandSoundKind, reading: HoldReading, dt: number, at: Where | null): void;
  release(at: Where | null): void;
}

/** A thing E is held on, as its sound reads it: what it names and where it is. */
export interface HeldThing<V extends Where> {
  holdSound?: HoldSound;
  target: { getWorldPosition(v: V): V };
}

/** The holds' sounds in play: the one under way, started, fed and let go a frame at a time. */
export class HoldSounds<V extends Where> {
  declare at: V;
  declare reading: HoldReading;
  declare playing: HandSoundKind | null;

  constructor(at: V) {
    this.at = at; // where the thing held on is, kept for the drips once it is let go
    this.reading = { fill: 0, band: null, zone: null }; // the reading a pour's note follows: how full its vessel is
    this.playing = null;
  }

  /** A frame: `item` is what E was held on and worked this frame, or null when nothing was. */
  frame(voices: HoldVoices, item: HeldThing<V> | null, dt: number): void {
    const now = item ? holdSoundOf(item) : null;
    if (!item || !now) return this.stop(voices);
    item.target.getWorldPosition(this.at);
    voices.attach();
    this.reading.fill = now.full;
    voices.hold(now.sound, this.reading, dt, this.at);
    this.playing = now.sound;
  }

  /** Lets the sound under way go (a pour stops and drips), unless a job by hand has taken the voices over since. */
  stop(voices: HoldVoices): void {
    if (this.playing && voices.held === this.playing) voices.release(this.at);
    this.playing = null;
  }
}
