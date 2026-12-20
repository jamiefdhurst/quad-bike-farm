// A girl's change of clothes fitted in a worker (#1641). Her body garments (her tops, collars, tie, dungarees and bottoms: the pure work of
// polo.js, collar.js, shorts.js, tie.js and garmentMesh.js) are fitted by fittingWorker.js on her body data, which it holds with the
// garments it has built, and it sends back each new mesh's arrays and what changed in the ones it kept. The page makes the meshes from them
// out of sight and, once every garment of the change is made, refits her in one go (outfit.js refitWithBody): what needs her posed body or
// her hair (her ponytail, hat, gloves, wellies and the rest, and the hood's head measure) is fitted then, on the page, as before. So she is
// never half dressed. A change asked for while one is in the worker replaces it: the newest is the one put on her.
// Where no worker can be had (a test, an old browser) or her hair changes (a fresh fitting), she is fitted on the page as before, and the
// worker is given her body again before the next change. docs/decisions/performance.md, "A change of clothes fitted in a worker (#1641)".
// In play the meshes are made, their shaders readied and the swap made as turns in one queue both girls share, run a few milliseconds a frame
// (swapQueue.js, #1642), so no change of clothes, nor both girls' at once, is one long frame.

import * as THREE from 'three';
import {
  refitOutfit,
  refitWithBody,
  wearFitted,
  wornGarments,
  adoptGarment,
  meshFromArrays,
  needsFreshFit,
  repaintBody,
  packedBodyData,
  unpackBodyData,
  fitBodyRecorded,
  hoodAhead,
  clothAhead,
  dropKeptOff,
  keptOffParts,
} from './outfit.ts';
import type { BodyRig, Fitting, HoodFor, Outfit, PackedBodies, SentMesh, Garment } from './outfit.ts';
import type { CharacterRig } from './characterRig.ts';
import type { SwapQueue } from './swapQueue.ts';

// ---- The worker's end ----

const STAND_IN_BODY = { isSkinnedMesh: true };
let builds = 0; // each garment the worker builds numbered, so the page can tell one build of it from another

/** What the page asks of the worker: her body to hold, or a change of clothes to fit on it. */
export type FittingMsg = { type: 'body', girl: string, body: PackedBodies | null } | { type: 'fit', girl: string, outfit: Outfit };

/** One garment of a fitting as sent: its name, the worker's build of it and its meshes by number. */
export interface SentEntry { name: string, gen: number, ids: number[] }

/** A new mesh as sent: its arrays (SentMesh) and its number, and the finishing steps the page runs on it. */
export interface SentWhole extends SentMesh { id: number, finish?: unknown }

/** What changed in a kept mesh since it was last sent. */
export interface SentUpdate { id: number, position?: THREE.TypedArray, index?: THREE.TypedArray | null, visible?: boolean, shellIndex?: number[] }

/** The worker's answer to a change of clothes (`described`), with how long it took. */
export interface FitReply {
  type: 'fit';
  girl: string;
  entries: SentEntry[];
  meshes: SentWhole[];
  updates: SentUpdate[];
  built: string[];
  kept: string[];
  hoodFor: HoodFor | null | undefined;
  ms: number;
  error?: undefined;
}

/** What comes back: a fitting, her body taken, or what went wrong. */
export type FittingReply = FitReply | { type: 'body', girl: string, error?: undefined } | { type?: string, girl?: string, error: string };

/** How the page talks to the worker: `post(msg)` answers with its reply. */
export interface FittingLink { post(msg: FittingMsg): Promise<FittingReply> }

/** A girl as the worker holds her: a stand-in rig with her body data, her bones by name and the garments last fitted on it. */
type StandIn = BodyRig & { bodyData: NonNullable<BodyRig['bodyData']> };

/** What an error says of itself: its stack where it has one. */
const stackOf = (err: unknown): unknown => (typeof err === 'object' && err !== null && 'stack' in err ? (err.stack ?? err) : err);

/** What the worker does with each message, keeping each girl's body data and garments between them. Called in a test's own thread too. */
export function makeFittingHandler(): (msg: FittingMsg) => FittingReply {
  const girls = new Map<string, StandIn>(); // girl -> a stand-in rig: her body data, her bones by name and the garments last fitted on it
  return (msg) => {
    try {
      if (msg.type === 'body') {
        if (!msg.body) throw new TypeError('no body was sent for her');
        girls.set(msg.girl, {
          bones: Object.fromEntries(msg.body.bones.map((b) => [b, true])),
          bodyData: { own: unpackBodyData(msg.body.own), cover: unpackBodyData(msg.body.cover) },
          model: { traverse: (fn) => fn(STAND_IN_BODY) },
          root: { updateMatrixWorld() {} },
          outfitParts: [], // (fitBodyRecorded starts her afresh)
          wardrobe: null,
        });
        return { type: 'body', girl: msg.girl };
      }
      const rig = girls.get(msg.girl);
      if (!rig) return { type: 'fit', girl: msg.girl, error: 'no body for her yet' };
      const t = performance.now();
      const job = fitBodyRecorded(rig, msg.outfit);
      return { type: 'fit', girl: msg.girl, ...described(job), ms: performance.now() - t };
    } catch (err) {
      return { type: msg.type, girl: msg.girl, error: String(stackOf(err)) };
    }
  };
}

/** A fitting as the page takes it: each garment in order with its meshes by number, each new mesh whole, and what changed in each kept one. */
function described(job: Fitting): Omit<FitReply, 'type' | 'girl' | 'ms'> {
  const entries: SentEntry[] = [];
  const meshes: SentWhole[] = [];
  const updates: SentUpdate[] = [];
  for (const [name, e] of job.next) {
    e.build ??= ++builds; // the same while it is kept: wear keeps the entry itself
    entries.push({ name, gen: e.build, ids: e.parts.map((p) => p.userData.fitId) });
    for (const p of e.parts) {
      const mesh = meshOf(p);
      const sent: SentState | undefined = mesh.userData.sent;
      if (!sent) meshes.push(wholeMesh(mesh));
      else {
        const u = changed(mesh, sent);
        if (u) updates.push(u);
      }
      mesh.userData.sent = stateOf(mesh);
    }
  }
  return { entries, meshes, updates, built: job.built, kept: job.kept, hoodFor: job.hoodFor };
}

/** A mesh as it was last sent: its points' version, its index, whether it showed and its whole index for the tests. */
interface SentState { pos: number, index: THREE.BufferAttribute | null, visible: boolean, shellIndex: number[] | undefined }

/** A garment's part as a mesh: every one the fitting makes is. */
function meshOf(p: THREE.Object3D): THREE.Mesh {
  if (!(p instanceof THREE.Mesh)) throw new TypeError(`${p.name || 'a garment\'s part'} is not a mesh`);
  return p;
}

/** One of a garment mesh's attributes as a plain array (skinnedFromArrays makes them so). */
function plainAttribute(geo: THREE.BufferGeometry, name: string): THREE.BufferAttribute {
  const a: unknown = geo.attributes[name];
  if (!(a instanceof THREE.BufferAttribute)) throw new TypeError(`a garment has no plain ${name}`);
  return a;
}

const stateOf = (p: THREE.Mesh): SentState => ({ pos: plainAttribute(p.geometry, 'position').version, index: p.geometry.index, visible: p.visible, shellIndex: p.userData.shellIndex });

function wholeMesh(p: THREE.Mesh): SentWhole {
  const attributes: Record<string, [THREE.TypedArray, number]> = {};
  for (const key of Object.keys(p.geometry.attributes)) {
    const a = plainAttribute(p.geometry, key);
    attributes[key] = [a.array.slice(), a.itemSize];
  }
  const { recipe, finish, fitId, sent: _sent, ...userData } = p.userData;
  return { id: fitId, name: p.name, attributes, index: p.geometry.index?.array.slice() ?? null, recipe, finish, userData: { ...userData, finish }, visible: p.visible };
}

function changed(p: THREE.Mesh, sent: SentState): SentUpdate | null {
  const now = stateOf(p);
  const u: SentUpdate = { id: p.userData.fitId };
  if (now.pos !== sent.pos) u.position = plainAttribute(p.geometry, 'position').array.slice();
  if (now.index !== sent.index) u.index = p.geometry.index?.array.slice() ?? null;
  if (now.visible !== sent.visible) u.visible = now.visible;
  if (now.shellIndex !== sent.shellIndex) u.shellIndex = now.shellIndex;
  return Object.keys(u).length > 1 ? u : null;
}

// ---- Links to it ----

/** The game's worker, one for both girls, as a link: `post(msg)` answers with the worker's reply. Null where workers can't run. */
let shared: FittingLink | null | undefined;
export function workerLink(): FittingLink | null {
  if (shared !== undefined) return shared;
  if (typeof Worker === 'undefined') return (shared = null);
  try {
    const worker = new Worker(new URL('./fittingWorker.ts', import.meta.url), { type: 'module' });
    const waiting = new Map<number, (reply: FittingReply) => void>();
    let n = 0;
    worker.onmessage = ({ data }) => {
      const reply: FittingReply & { n: number } = data;
      waiting.get(reply.n)?.(reply);
      waiting.delete(reply.n);
    };
    let dead: string | null = null;
    worker.onerror = (e) => {
      // Dead from now on: every girl's request answered with the error, so each fits on the page.
      dead = e?.message ?? 'the fitting worker failed';
      for (const done of waiting.values()) done({ error: dead });
      waiting.clear();
    };
    shared = {
      post: (msg) => (dead ? Promise.resolve({ error: dead }) : new Promise<FittingReply>((done) => (waiting.set(++n, done), worker.postMessage({ ...msg, n })))),
    };
  } catch {
    shared = null;
  }
  return shared;
}

/** The worker's handler run in this thread, its messages copied each way as a worker's are: for tests. */
export function inThreadLink(handler: (msg: FittingMsg) => FittingReply = makeFittingHandler()): FittingLink {
  return { post: (msg) => Promise.resolve().then(() => structuredClone(handler(structuredClone(msg)))) };
}

/** A reply as a fitting: one that is neither an error nor a body taken (the worker answers a fit with one). */
function fitOf(r: FittingReply): FitReply {
  if (!('entries' in r)) throw new TypeError('the worker answered a fitting with something else');
  return r;
}

// ---- The page's end ----

let girlIds = 0;

/**
 * Fits one girl's changes of clothes through the worker. `refit(outfit, { repaint })` asks for one and answers once it, or a change asked
 * for after it, is on her; `adopt(outfit)` after she is fitted on the page, so the worker has her body and what she has on.
 */
export class Fitter {
  declare rig: CharacterRig;
  declare link: FittingLink | null;
  declare queue: SwapQueue | null;
  declare girl: string;
  declare meshes: Map<number, THREE.Object3D>;
  declare pending: Map<number, SentUpdate>;
  declare wanted: Outfit | null;
  declare latest: Outfit | undefined;
  declare repaint: boolean;
  declare stale: boolean;
  declare dressedIn: Outfit | null;
  declare epoch: number;
  declare busy: Promise<void> | null;
  declare last: FitReply | null;

  /** `queue`: the SwapQueue her meshes are made and swapped in by, a turn at a time (null: all at once, as soon as the worker answers). */
  constructor(rig: CharacterRig, { link = workerLink(), queue = null }: { link?: FittingLink | null, queue?: SwapQueue | null } = {}) {
    this.rig = rig;
    this.link = link;
    this.queue = queue; // the game gives both girls' fitters its one queue
    this.girl = `girl${++girlIds}`;
    this.meshes = new Map(); // fitId -> her mesh made from the worker's arrays, on her or waiting to be
    this.pending = new Map(); // fitId -> what changed in it, put right when she is next refitted
    this.wanted = null; // the newest change asked for and not yet sent
    this.repaint = false; // her body painted again at the next swap (a restyle)
    this.stale = true; // the worker hasn't her body or what she has on as the page last fitted it
    this.dressedIn = null; // what she was last fitted in on the page
    this.epoch = 0; // moved on by a fitting on the page, so a reply asked for before it is dropped
    this.busy = null; // the pump's promise while it runs
    this.last = null; // the last reply from the worker, for the Girls tab
  }

  /** Whether changes go through the worker. */
  get working(): boolean {
    return !!this.link;
  }

  /** Her link to the worker, while she has one (a reply that comes after it failed finds none, and she is fitted on the page). */
  linked(): FittingLink {
    if (!this.link) throw new TypeError('her link to the fitting worker has gone');
    return this.link;
  }

  /** After a fitting on the page (her loading, her hair changed): the worker is given her body and what she has on before the next change. */
  adopt(outfit: Outfit): Promise<void> {
    this.epoch++;
    this.stale = true;
    this.dressedIn = outfit;
    if (!this.link) return Promise.resolve();
    return this.run();
  }

  /** Puts her in `outfit`, fitted in the worker and swapped in whole; on the page at once if it can't be. */
  refit(outfit: Outfit, { repaint = false }: { repaint?: boolean } = {}): Promise<void> {
    if (!this.link || needsFreshFit(this.rig, outfit)) {
      this.wanted = null;
      this.repaint = false;
      if (repaint) repaintBody(this.rig, outfit);
      refitOutfit(this.rig, outfit);
      return this.adopt(outfit);
    }
    this.wanted = this.latest = outfit;
    this.repaint ||= repaint;
    return this.run();
  }

  run(): Promise<void> {
    this.busy ??= this.pump()
      .catch((err: unknown) => {
        // Something on the page failed with a fitting from the worker: she is fitted there as she should be, from now on.
        this.giveUp(String(stackOf(err)));
        const outfit = this.wanted ?? this.latest;
        if (outfit) this.fitOnPage(outfit);
        this.wanted = null;
      })
      .finally(() => (this.busy = null));
    return this.busy;
  }

  async pump(): Promise<void> {
    while (this.stale || this.wanted) {
      if (!this.link) {
        // the worker failed: on the page from now on
        this.stale = false;
        if (this.wanted) this.fitOnPage(this.wanted);
        this.wanted = null;
        break;
      }
      const epoch = this.epoch;
      if (this.stale) {
        this.stale = false;
        if (!(await this.resync(epoch))) continue;
      }
      if (!this.wanted) continue;
      const outfit = this.wanted;
      this.wanted = null;
      const reply = await this.linked().post({ type: 'fit', girl: this.girl, outfit });
      if (epoch !== this.epoch) continue; // fitted on the page meanwhile: the worker is given her again
      if (reply.error) {
        this.giveUp(reply.error);
        this.fitOnPage(outfit);
        continue;
      }
      const r = fitOf(reply);
      await this.absorb(r);
      if (epoch !== this.epoch) continue; // fitted on the page while her meshes were being made
      if (this.wanted) continue; // a newer change was asked for while this one was building: that one goes on her
      // Only what is new: a layer put back on (#1835) was drawn before, and its buffers and programs are still there.
      const kept = keptOffParts(this.rig);
      await this.drawAhead([...this.meshes.values()].filter((m) => !m.parent && !kept.has(m)), epoch);
      if (epoch !== this.epoch || this.wanted) continue;
      if (r.hoodFor) {
        const hoodFor = r.hoodFor;
        await this.turn(() => (epoch === this.epoch ? hoodAhead(this.rig, hoodFor) : null), true); // the hood, first in its frame
        if (epoch !== this.epoch || this.wanted) continue;
        await Promise.all((this.rig.hoodAhead?.parts ?? []).map((m) => this.turn(() => this.ready(m)))); // and readied, a turn each
        await this.drawAhead(this.rig.hoodAhead?.parts ?? [], epoch); // and drawn ahead (#1832)
        if (epoch !== this.epoch || this.wanted) continue;
      }
      await this.turn(() => (epoch === this.epoch ? this.swapIn(outfit, r) : null), true);
    }
  }

  /** The worker given her body and fitting her as the page did, its meshes taken for hers (each the same, to the bit, tests/outfit.test.js). */
  async resync(epoch: number): Promise<boolean> {
    const outfit = this.dressedIn;
    if (!outfit) return false;
    const body = await this.linked().post({ type: 'body', girl: this.girl, body: packedBodyData(this.rig) });
    if (body.error) return this.giveUp(body.error);
    if (epoch !== this.epoch) return false;
    const reply = await this.linked().post({ type: 'fit', girl: this.girl, outfit });
    if (reply.error) return this.giveUp(reply.error);
    if (epoch !== this.epoch) return false;
    const r = fitOf(reply);
    this.offStage();
    dropKeptOff(this.rig); // kept by the worker's builds, which it has let go with her old body
    for (const m of this.meshes.values()) if (!m.parent) disposeMesh(m);
    this.meshes.clear();
    this.pending.clear();
    const worn: Map<string, Garment> = wornGarments(this.rig);
    const made = new Map(r.meshes.map((d) => [d.id, d]));
    for (const e of r.entries) {
      const page = worn.get(e.name);
      if (page && page.parts.length === e.ids.length) {
        e.ids.forEach((id, i) => this.meshes.set(id, page.parts[i]));
        adoptGarment(this.rig, e.name, e.gen);
      } else for (const id of e.ids) this.meshes.set(id, meshFromArrays(this.rig, sentOf(made, id)));
    }
    this.last = r;
    return true;
  }

  /** The worker failed her: said once, and every change after it fitted on the page as before. */
  giveUp(error: string): false {
    console.warn('Her clothes fitted on the page from now on:', error);
    this.link = null;
    // Nothing more is swapped in, so nothing made for a swap is kept: off the stage (#1832) and let go, as resync lets them go.
    this.offStage();
    dropKeptOff(this.rig); // kept as the worker's builds, which no fitting on the page will ask for
    for (const m of this.meshes.values()) if (!m.parent) disposeMesh(m);
    this.meshes.clear();
    this.pending.clear();
    return false;
  }

  /** A change fitted on the page. */
  fitOnPage(outfit: Outfit): void {
    if (this.repaint) repaintBody(this.rig, outfit);
    this.repaint = false;
    refitOutfit(this.rig, outfit);
    this.epoch++;
    this.stale = true;
    this.dressedIn = outfit;
  }

  /** `fn` run as a turn of the queue (a swap as the first of its frame), or now if there is none. */
  turn<T>(fn: () => T, first = false): Promise<T> | T {
    return this.queue ? this.queue.add(fn, { first }) : fn();
  }

  /**
   * A reply's new meshes made and readied, out of sight, a turn each, and what changed in kept ones held for the swap; meshes no fitting
   * wants any more let go.
   */
  async absorb(r: FitReply): Promise<void> {
    const make = (d: SentWhole): void => {
      const m = meshFromArrays(this.rig, d);
      this.meshes.set(d.id, m);
      // Readied out of sight in the same turn (#1642), not in the swap's frame: her mud (girlMud.js), then her shake's weights
      // (bodyShakeView.js). In that order, as the swap and the frame after it have always patched them: the other way round is another
      // shader, built in the frame she first shows in.
      this.ready(m);
    };
    const queue = this.queue;
    if (queue) await Promise.all(r.meshes.map((d) => queue.add(() => make(d))));
    else r.meshes.forEach(make);
    for (const u of r.updates) this.pending.set(u.id, { ...this.pending.get(u.id), ...u });
    const wanted = new Set(r.entries.flatMap((e) => e.ids));
    const kept = keptOffParts(this.rig);
    for (const [id, m] of this.meshes) {
      if (wanted.has(id) || kept.has(m) || (m.parent && !this.rig.drawAhead?.has(m))) continue; // one on her goes when she is refitted, one kept off her when it is let go
      this.rig.drawAhead?.take(m);
      disposeMesh(m);
      this.meshes.delete(id);
      this.pending.delete(id);
    }
    this.last = r;
  }

  /** A mesh readied before it goes on her, as `absorb` readies each (its cloth, her mud, her shake's weights, the wind, then its shaders). */
  ready(m: THREE.Object3D): void {
    clothAhead(this.rig, m); // first, as a pair of bottoms' cloth replaces what is there
    this.rig.mudAhead?.(m);
    this.rig.bodyShake?.weighAhead(m);
    this.rig.clothWind?.windAhead(m); // after her shake, as the frame after the swap patches them
    this.rig.shadersAhead?.([m]); // last, once nothing else will patch its shader: its programs asked for (outfit.js readyGarmentShaders, #1805)
  }

  /**
   * `parts` drawn once before the swap, so the frame she first shows in them neither sends their buffers nor first draws them (#1832): each
   * put on the stage as the first turn of a frame of its own, as its first draw costs that frame's drawing (about 6 ms for a polo's opening).
   */
  async drawAhead(parts: THREE.Object3D[], epoch: number): Promise<void> {
    const stage = this.rig.drawAhead;
    if (!stage) return;
    for (const p of parts) {
      await this.turn(() => (epoch === this.epoch && !p.parent ? stage.put(p) : null), true);
      if (epoch !== this.epoch || this.wanted) return;
    }
  }

  /** Everything put on the stage for her taken off, each setting as it was: before she is refitted, and before any of it is let go. */
  offStage(): void {
    const stage = this.rig.drawAhead;
    if (!stage) return;
    for (const m of this.meshes.values()) stage.take(m);
    for (const m of this.rig.hoodAhead?.parts ?? []) stage.take(m);
  }

  /** Refits her in one go: her body garments as the reply has them, with everything that needs her posed body or her hair fitted on the page. */
  swapIn(outfit: Outfit, r: FitReply): void {
    const { rig } = this;
    this.offStage();
    if (this.repaint) repaintBody(rig, outfit);
    this.repaint = false;
    for (const [id, u] of this.pending) {
      const m = this.meshes.get(id);
      if (m) applyUpdate(m, u);
    }
    this.pending.clear();
    refitWithBody(rig, outfit, () => {
      const fitting = fittingOf(rig);
      const { built, kept } = fitting;
      const [b, k] = [built.length, kept.length];
      for (const e of r.entries) wearFitted(rig, e.name, e.gen, e.ids.map((id) => partOf(this.meshes, id)));
      // What was built is what the worker built.
      built.splice(b, built.length - b, ...r.built);
      kept.splice(k, kept.length - k, ...r.kept);
      fitting.hoodFor = r.hoodFor;
    });
    if (rig.lastFitting) rig.lastFitting.workerMs = r.ms;
    const wanted = new Set(r.entries.flatMap((e) => e.ids));
    const kept = keptOffParts(rig); // a layer taken off and kept (#1835): its meshes kept too, to take the worker's updates when it goes back on
    for (const [id, m] of this.meshes) if (!wanted.has(id) && !kept.has(m)) this.meshes.delete(id); // taken off her (disposed by the refit)
  }
}

/** The fitting under way on her rig (refitWithBody has one). */
function fittingOf(rig: CharacterRig): Fitting {
  if (!rig.fitting) throw new TypeError('no fitting under way');
  return rig.fitting;
}

/** A new mesh the worker sent, by number (every number a garment names is among them). */
function sentOf(made: Map<number, SentWhole>, id: number): SentWhole {
  const d = made.get(id);
  if (!d) throw new TypeError(`the worker sent no mesh ${id}`);
  return d;
}

/** One of her meshes by number, as a garment the worker fitted names it. */
function partOf(meshes: Map<number, THREE.Object3D>, id: number): THREE.Object3D {
  const m = meshes.get(id);
  if (!m) throw new TypeError(`no mesh ${id} made for her`);
  return m;
}

/** An index of the same kind as the one it replaces, as the worker sent its numbers. */
function indexLike(old: THREE.BufferAttribute | null, array: THREE.TypedArray): THREE.BufferAttribute {
  if (!old) throw new TypeError('a garment with no index was sent one');
  if (old instanceof THREE.Uint32BufferAttribute) return new THREE.Uint32BufferAttribute(array, 1);
  if (old instanceof THREE.Uint16BufferAttribute) return new THREE.Uint16BufferAttribute(array, 1);
  return new THREE.BufferAttribute(array, 1);
}

function applyUpdate(part: THREE.Object3D, u: SentUpdate): void {
  if (u.position) {
    const geo = meshOf(part).geometry;
    const position = plainAttribute(geo, 'position');
    position.array.set(u.position);
    position.needsUpdate = true;
    geo.computeBoundingSphere();
  }
  if ('index' in u) {
    const geo = meshOf(part).geometry;
    geo.setIndex(u.index ? indexLike(geo.index, u.index) : null);
  }
  if ('visible' in u && u.visible !== undefined) part.visible = u.visible;
  if ('shellIndex' in u) part.userData.shellIndex = u.shellIndex;
}

function disposeMesh(m: THREE.Object3D): void {
  m.removeFromParent();
  const mesh = meshOf(m);
  mesh.geometry.dispose();
  if (Array.isArray(mesh.material)) throw new TypeError('a garment with more than one material');
  mesh.material.dispose();
}
