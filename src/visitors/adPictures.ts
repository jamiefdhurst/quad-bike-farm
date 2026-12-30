import { Studio } from '../effects/studioShot.ts';
import { vehicleStageSteps, VEHICLE_PICTURE_SIZE, type PictureLook, type PictureSpec } from '../vehicle/vehiclePictures.ts';

/**
 * The small ads' pictures (#1392), shot in the background and kept: one for each ad when it is dealt, kept for the day, and one for each of
 * your own vehicles on the Wanted page as it is now, shot again when its colour or wear has moved. A shot builds the vehicle's model, bakes its
 * wear and compiles its shaders, 200 to 450 ms on a fast Mac, so each is done a slice at a time in the browser's spare moments: the build, each
 * piece of the bake, the shaders compiled off the main thread where the browser can, then the shot. `onReady` is told after each picture so the
 * board and the card can show it. A browser where the shoot fails gets the ads as text alone. It shoots only while a card is up (the start card or the
 * pause card): a shoot builds the vehicle whole, and nothing is built in a frame of play (#1801). One wanted in play waits for the next card.
 */

const SLICE_MS = 6; // a slice works this long at least, and on into the browser's spare moment if it has more

/** What an ad's picture is kept by: the ad, in its colour and wear (a debug deal can reuse an ad's id for another vehicle). */
export const adKey = (ad: { id: string, colour?: unknown, wear?: unknown, reg?: string }): string => `ad:${ad.id}:${String(ad.colour)}:${String(ad.wear)}${ad.reg ? `:${ad.reg}` : ''}`;

/** What one of your vehicles' pictures is kept by: the vehicle, in its colour now and its wear to a hundredth. */
export const unitKey = (unitId: string, colour: unknown, wear: number): string => `unit:${unitId}:${String(colour)}:${Math.round(wear * 100)}`;

/** The keys of `kept` that `wanted` no longer names, of the same sort (`ad:` or `unit:`): the pictures to let go. */
export function staleKeys(kept: Iterable<string>, wanted: Iterable<string>, sort: string): string[] {
  const keep = new Set(wanted);
  return [...kept].filter((k) => k.startsWith(`${sort}:`) && !keep.has(k));
}

/** A picture kept: the canvas it was shot on and its data URL. */
export interface AdPicture { canvas: HTMLCanvasElement; url: string }

/** A picture wanted: what it is kept by, the vehicle, and its colour and wear. */
export interface AdJob { key: string; spec?: PictureSpec | null; look?: PictureLook }

/** A spare moment, as requestIdleCallback gives it (a stand-in may leave it out). */
type Deadline = { timeRemaining?: () => number } | undefined;
type Schedule = (fn: (deadline?: Deadline) => void) => void;
type Steps = Generator<unknown, AdPicture | null | undefined, unknown>;

/** What a shot yields while the shaders compile: something to wait on (read as the JavaScript did, by whether it has a `then`). */
function waitable(v: unknown): v is PromiseLike<unknown> {
  return v !== null && v !== undefined && !!Reflect.get(Object(v), 'then');
}

export class AdPictures {
  declare onReady: (key: string) => void;
  declare schedule: Schedule;
  declare canShoot: () => boolean;
  declare studio: Studio | null;
  declare steps: (spec: AdJob['spec'], look: AdJob['look']) => Steps;
  declare kept: Map<string, AdPicture | null>;
  declare queue: AdJob[];
  declare current: { job: AdJob, steps: Steps } | null;
  declare waiting: boolean;
  declare blocked: boolean;

  /**
   * `shoot(spec, look)` stands in for the real shoot in a test: it returns the picture at once. `schedule(fn)` calls `fn(deadline)` in a spare
   * moment (requestIdleCallback's, or a stand-in).
   */
  constructor({ onReady = () => {}, schedule = defaultSchedule, shoot = null, canShoot = () => true }: {
    onReady?: (key: string) => void, schedule?: Schedule, shoot?: ((spec: AdJob['spec'], look: AdJob['look']) => AdPicture | null | undefined) | null,
    canShoot?: () => boolean,
  } = {}) {
    this.onReady = onReady;
    this.schedule = schedule;
    this.canShoot = canShoot; // only behind a card: a shoot builds a whole vehicle, which is never done in a frame of play (#1801)
    this.studio = null;
    this.steps = shoot
      ? function* (spec, look): Steps {
          return shoot(spec, look);
        }
      : (spec, look) => this.shootSteps(spec, look);
    this.kept = new Map(); // key -> { canvas, url }, or null for one that failed
    this.queue = []; // [{ key, spec, look }] waiting to be shot
    this.current = null; // { job, steps } being shot
    this.waiting = false; // a slice is scheduled
    this.blocked = false; // the shaders are compiling
  }

  /** The picture kept for `key` ({ canvas, url }), or null if there is none yet. */
  get(key: string): AdPicture | null {
    return this.kept.get(key) ?? null;
  }

  /**
   * The pictures of one sort that should exist now: `jobs` is [{ key, spec, look: { colour, wear } }]. Any not kept or queued is queued, and
   * any of that sort no longer wanted is let go.
   */
  want(sort: string, jobs: AdJob[]): void {
    const wanted = (key: string): boolean => !key.startsWith(`${sort}:`) || jobs.some((j) => j.key === key);
    for (const k of staleKeys(this.kept.keys(), jobs.map((j) => j.key), sort)) this.kept.delete(k);
    this.queue = this.queue.filter((q) => wanted(q.key));
    if (this.current && !wanted(this.current.job.key) && !this.blocked) this.current = null;
    const pending = (key: string): boolean => this.kept.has(key) || this.current?.job.key === key || this.queue.some((q) => q.key === key);
    for (const job of jobs) if (job.spec && !pending(job.key)) this.queue.push(job);
    this.pump();
  }

  /** True while there is anything still to shoot. */
  get busy(): boolean {
    return !!(this.current || this.queue.length);
  }

  pump(): void {
    if (this.waiting || this.blocked || !this.busy) return;
    this.waiting = true;
    this.schedule((deadline) => {
      this.waiting = false;
      this.slice(deadline);
    });
  }

  /** Works through the queue until the spare moment is used up, a picture is waiting on its shaders, or there is nothing left. */
  slice(deadline?: Deadline): void {
    if (!this.canShoot()) return this.pump(); // asked again in the next spare moment, until a card is up
    const end = performance.now() + SLICE_MS;
    const timeLeft = (): boolean => performance.now() < end || (deadline?.timeRemaining?.() ?? 0) > 1;
    do {
      if (!this.current) {
        const job = this.queue.shift();
        if (!job) break;
        this.current = { job, steps: this.steps(job.spec, job.look) };
      }
      const { job, steps } = this.current;
      let r: IteratorResult<unknown, AdPicture | null | undefined>;
      try {
        r = steps.next();
      } catch (err) {
        this.finish(job, null, err);
        continue;
      }
      if (r.done) this.finish(job, r.value);
      else if (waitable(r.value)) {
        // The shaders compiling: come back when they have.
        this.blocked = true;
        r.value.then(
          () => {
            this.blocked = false;
            this.pump();
          },
          (err: unknown) => {
            this.blocked = false;
            this.finish(job, null, err);
            this.pump();
          },
        );
        return;
      }
    } while (timeLeft());
    this.pump();
  }

  finish(job: AdJob, picture: AdPicture | null | undefined, err: unknown = null): void {
    if (err) console.warn('Small ads picture failed', job.key, err);
    if (this.current?.job === job) this.current = null;
    this.kept.set(job.key, picture ?? null);
    this.onReady(job.key);
  }

  *shootSteps(spec: AdJob['spec'], look: AdJob['look']): Steps {
    const stage = yield* vehicleStageSteps(spec, look);
    this.studio ??= new Studio(VEHICLE_PICTURE_SIZE);
    yield this.studio.compile(stage); // (the stage isn't disposed: its kit materials may be shared with the yard's vehicles)
    const canvas = this.studio.shoot(stage);
    return { canvas, url: canvas.toDataURL('image/png') };
  }

  // The studio is kept for the session, not freed when the queue empties: a renderer leaves a listener on every material it drew, and the kit's
  // shared materials would keep each freed one alive, so a new one a day would pile up; and kept, its shaders stay compiled for the next shoot.
}

/** A spare moment: the browser's idle time where it has it (within a second whatever happens), or the next turn. */
function defaultSchedule(fn: (deadline?: Deadline) => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 1000 });
  else setTimeout(fn, 50);
}
