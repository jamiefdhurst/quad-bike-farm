// The sound hub as the sounds that play through it see it (engineAudio.ts's AudioHub): whether it is running, its context, the master
// volume to connect to and where you are listening from. Each sound takes only these, so a test's stand-in hub needs no more.

/** A point in the world. */
export interface Where { x: number; y: number; z: number }

/** The hub, as a sound placed in the world plays through it. */
export interface SoundHub {
  ready: boolean;
  paused?: boolean;
  ctx: AudioContext | null;
  master: AudioNode;
  listenerPosition?: Where | null;
}

/**
 * The hub's audio context, which a ready hub always has: a sound asks for it only once the hub says it is ready. JavaScript read
 * `hub.ctx.currentTime` and threw on a hub with none; this throws the same, naming it.
 */
export function liveContext(hub: { ctx: AudioContext | null }): AudioContext {
  if (!hub.ctx) throw new TypeError('the sound has no audio context yet (AudioHub.prepare)');
  return hub.ctx;
}

/**
 * A node or buffer a sound makes the first time it plays (its `attach`), asked for once that has run. JavaScript used it as it was and
 * threw on one not made; this throws the same, naming `what`.
 */
export function built<T>(made: T | null | undefined, what: string): T {
  if (made === null || made === undefined) throw new TypeError(`${what} is not made yet`);
  return made;
}
