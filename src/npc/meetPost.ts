// Jess and the post (#1557): when the van stops at the barn and she is free and near, she walks over to the barn door to meet Bev, as she would for a parcel
// of her own, and Bev looks for someone to have her word with all the while she stands there: Jess, then Amy, then you, whoever is there and free first, one
// word a call. Pure but for the girls it is handed: it chooses, holds and walks her, and says who Bev turns to; trafficHost.ts tells it where the call has
// got to and says the lines. Coming over is Jess's own choice, an offer weighed with the rest (npc/chooser.ts, `meetPost`).

import type { PostParams } from '../world/traffic.ts';

/** A point on the ground. */
interface Flat { x: number, z: number }

/** A girl as meeting the post reads her and moves her. */
export interface PostGirl {
  character: { id: string };
  root: { position: Flat };
  fsm: { is(...states: string[]): boolean, readonly data: unknown };
  availability(): { free: boolean, canRemark: boolean };
  hold(key: string, why: string): void;
  release(key: string): void;
  walkTo(to: Flat, facing: number): void;
}

/** What the word at the door is chosen from: the girls, you, and whether Jess is off fetching a jumper or a coat, which she comes back from by herself. */
export interface PostGame {
  girls: readonly PostGirl[];
  you: Flat;
  fetching(id: string): boolean;
  stay(): number; // s Bev stands at the door with nobody keeping her there
}

/** Where Jess stands to meet Bev, facing her. */
export interface MeetSpot extends Flat { facing: number }

export type WordWith = 'jess' | 'amy' | 'you';

type MeetParams = Pick<PostParams, 'chatRange' | 'greetRange' | 'meetWeight' | 'meetThere' | 'noticeSeconds' | 'fetchSeconds'>;

const HOLD = 'meetPost';
const JESS = 'jess';
const away = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);

export class MeetPost {
  declare p: MeetParams;
  declare about: PostGame;
  declare door: Flat | null;
  declare spot: MeetSpot | null;
  declare waited: number | null;
  declare word: boolean;
  declare coming: PostGirl | null;
  declare walk: unknown;
  declare fetched: boolean;

  constructor(p: MeetParams, game: PostGame) {
    this.p = p;
    this.about = game;
    this.door = null; // the barn door, while the van is stood by it and Bev has still to turn back to her cab
    this.spot = null; // where Jess stands to meet her there
    this.waited = null; // s Bev has stood at the door, null until she is at it
    this.word = false; // she has had her one word this call
    this.coming = null; // Jess, from choosing to come until the word is over or Bev goes: on her way, or stood there
    this.walk = null; // the walk that brings her: walking with another, she has been called somewhere else
    this.fetched = false; // Jess has been off for a jumper or a coat and isn't back stood about yet: it is on a second or two before she walks out with it
  }

  /** The van has stopped, by a barn door Jess would meet Bev at from `spot`. */
  start(door: Flat, spot: MeetSpot): void {
    this.end();
    this.door = door;
    this.spot = spot;
    this.waited = null;
    this.word = false;
    this.fetched = false;
  }

  /** Bev is at the door, the parcel put down. */
  reached(): void {
    this.waited = 0;
  }

  /** Bev has turned back to her cab, or gone: Jess has nobody to meet. */
  end(): void {
    this.door = null;
    this.waited = null;
  }

  /** Jess is coming, or there, for a word not had yet: Bev's wait stretches to cover her arriving (`chatHoldSeconds`, postRound.ts). */
  get holding(): boolean {
    return this.waited !== null && !this.word && !!this.coming;
  }

  /** Jess's offer to come over (npc/chooser.ts): free, near, and Bev's word not had yet. */
  offers(): { key: string, girl: string, weight: number }[] {
    const jess = this.girl(JESS);
    if (!this.door || this.word || this.coming || !jess?.availability().free || away(jess.root.position, this.door) >= this.p.chatRange) return [];
    return [{ key: 'meetPost', girl: JESS, weight: this.p.meetWeight }];
  }

  /** She's coming: held, so nothing else of her own takes her off before the word, and walking to her spot. */
  take(): boolean {
    const jess = this.girl(JESS);
    if (!jess || !this.spot) return false;
    this.coming = jess;
    jess.hold(HOLD, 'meeting the post');
    jess.walkTo({ x: this.spot.x, z: this.spot.z }, this.spot.facing);
    this.walk = jess.fsm.data;
    return true;
  }

  /** Has her come over now, for the panel and the console, and says how it went. */
  force(): string {
    if (!this.door || this.word) return 'the post is not at the barn with a word still to have (lane.postParked on brings it)';
    if (this.coming) return 'she is already coming';
    return this.take() ? 'she is coming over to meet the post' : 'she could not';
  }

  /** Each frame, `chatting` while a word is going on: who Bev has her word with, once, as soon as there is someone. */
  update(dt: number, chatting: boolean): WordWith | null {
    const jess = this.coming;
    // Let go once it is over, or if something you asked of her has taken her off it.
    const onIt = jess && (jess.fsm.is('walking') ? jess.fsm.data === this.walk : jess.fsm.is('idle') && this.there(jess));
    if (jess && ((!chatting && (!this.door || this.word)) || !onIt)) {
      jess.release(HOLD);
      this.coming = null;
    }
    this.fetched = this.about.fetching(JESS) || (this.fetched && !this.girl(JESS)?.availability().canRemark);
    if (this.waited === null || this.word) return null;
    this.waited += dt;
    const who = this.pick(this.waited);
    if (who) this.word = true;
    return who;
  }

  /** Who is there and free, Jess first; nobody yet while she is likely to come. */
  pick(waited: number): WordWith | null {
    if (!this.door) return null;
    const p = this.p;
    const near = (id: string): PostGirl | null => {
      const c = this.girl(id);
      return c && this.door && away(c.root.position, this.door) < p.chatRange ? c : null;
    };
    const jess = near(JESS);
    if (jess) {
      const { free, canRemark } = jess.availability();
      // Free and further off, she has a moment to choose to come; sat resting, or not coming after all, she has it from where she is.
      if (canRemark && (this.there(jess) || !free || waited >= p.noticeSeconds)) return 'jess';
      const stay = this.about.stay();
      if (canRemark || (this.coming === jess && waited < stay) || (this.fetched && waited < Math.min(p.fetchSeconds, stay / 2))) return null;
    }
    if (near('amy')?.availability().canRemark) return 'amy';
    return away(this.about.you, this.door) < p.greetRange ? 'you' : null;
  }

  there(c: PostGirl): boolean {
    return !!this.spot && away(c.root.position, this.spot) < this.p.meetThere;
  }

  girl(id: string): PostGirl | undefined {
    return this.about.girls.find((c) => c.character.id === id);
  }

  /** For the panel and the console. */
  describe(): string {
    if (this.coming) return this.coming.fsm.is('walking') ? 'Jess on her way to meet her' : 'Jess there to meet her';
    return this.word ? 'had her word' : 'nobody coming to meet her';
  }
}
