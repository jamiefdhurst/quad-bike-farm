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
  dropKeptOff,
  keptOffParts,
} from './outfit.js';

// ---- The worker's end ----

const STAND_IN_BODY = { isSkinnedMesh: true };
let builds = 0; // each garment the worker builds numbered, so the page can tell one build of it from another

/** What the worker does with each message, keeping each girl's body data and garments between them. Called in a test's own thread too. */
export function makeFittingHandler() {
  const girls = new Map(); // girl -> a stand-in rig: her body data, her bones by name and the garments last fitted on it
  return (msg) => {
    try {
      if (msg.type === 'body') {
        girls.set(msg.girl, {
          bones: Object.fromEntries(msg.body.bones.map((b) => [b, true])),
          bodyData: { own: unpackBodyData(msg.body.own), cover: unpackBodyData(msg.body.cover) },
          model: { traverse: (fn) => fn(STAND_IN_BODY) },
          root: { updateMatrixWorld() {} },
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
      return { type: msg.type, girl: msg.girl, error: String(err?.stack ?? err) };
    }
  };
}

/** A fitting as the page takes it: each garment in order with its meshes by number, each new mesh whole, and what changed in each kept one. */
function described(job) {
  const entries = [];
  const meshes = [];
  const updates = [];
  for (const [name, e] of job.next) {
    e.build ??= ++builds; // the same while it is kept: wear keeps the entry itself
    entries.push({ name, gen: e.build, ids: e.parts.map((p) => p.userData.fitId) });
    for (const p of e.parts) {
      const sent = p.userData.sent;
      if (!sent) meshes.push(wholeMesh(p));
      else {
        const u = changed(p, sent);
        if (u) updates.push(u);
      }
      p.userData.sent = stateOf(p);
    }
  }
  return { entries, meshes, updates, built: job.built, kept: job.kept, hoodFor: job.hoodFor };
}

const stateOf = (p) => ({ pos: p.geometry.attributes.position.version, index: p.geometry.index, visible: p.visible, shellIndex: p.userData.shellIndex });

function wholeMesh(p) {
  const attributes = {};
  for (const [key, a] of Object.entries(p.geometry.attributes)) attributes[key] = [a.array.slice(), a.itemSize];
  const { recipe, finish, fitId, sent, ...userData } = p.userData;
  return { id: fitId, name: p.name, attributes, index: p.geometry.index?.array.slice() ?? null, recipe, finish, userData: { ...userData, finish }, visible: p.visible };
}

function changed(p, sent) {
  const now = stateOf(p);
  const u = { id: p.userData.fitId };
  if (now.pos !== sent.pos) u.position = p.geometry.attributes.position.array.slice();
  if (now.index !== sent.index) u.index = p.geometry.index?.array.slice() ?? null;
  if (now.visible !== sent.visible) u.visible = now.visible;
  if (now.shellIndex !== sent.shellIndex) u.shellIndex = now.shellIndex;
  return Object.keys(u).length > 1 ? u : null;
}

// ---- Links to it ----

/** The game's worker, one for both girls, as a link: `post(msg)` answers with the worker's reply. Null where workers can't run. */
let shared;
export function workerLink() {
  if (shared !== undefined) return shared;
  if (typeof Worker === 'undefined') return (shared = null);
  try {
    const worker = new Worker(new URL('./fittingWorker.js', import.meta.url), { type: 'module' });
    const waiting = new Map();
    let n = 0;
    worker.onmessage = ({ data }) => {
      waiting.get(data.n)?.(data);
      waiting.delete(data.n);
    };
    let dead = null;
    worker.onerror = (e) => {
      // Dead from now on: every girl's request answered with the error, so each fits on the page.
      dead = e?.message ?? 'the fitting worker failed';
      for (const done of waiting.values()) done({ error: dead });
      waiting.clear();
    };
    shared = { post: (msg) => (dead ? Promise.resolve({ error: dead }) : new Promise((done) => (waiting.set(++n, done), worker.postMessage({ ...msg, n })))) };
  } catch {
    shared = null;
  }
  return shared;
}

/** The worker's handler run in this thread, its messages copied each way as a worker's are: for tests. */
export function inThreadLink(handler = makeFittingHandler()) {
  return { post: (msg) => Promise.resolve().then(() => structuredClone(handler(structuredClone(msg)))) };
}

// ---- The page's end ----

let girlIds = 0;

/**
 * Fits one girl's changes of clothes through the worker. `refit(outfit, { repaint })` asks for one and answers once it, or a change asked
 * for after it, is on her; `adopt(outfit)` after she is fitted on the page, so the worker has her body and what she has on.
 */
export class Fitter {
  /** `queue`: the SwapQueue her meshes are made and swapped in by, a turn at a time (null: all at once, as soon as the worker answers). */
  constructor(rig, { link = workerLink(), queue = null } = {}) {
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
  get working() {
    return !!this.link;
  }

  /** After a fitting on the page (her loading, her hair changed): the worker is given her body and what she has on before the next change. */
  adopt(outfit) {
    this.epoch++;
    this.stale = true;
    this.dressedIn = outfit;
    if (!this.link) return Promise.resolve();
    return this.run();
  }

  /** Puts her in `outfit`, fitted in the worker and swapped in whole; on the page at once if it can't be. */
  refit(outfit, { repaint = false } = {}) {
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

  run() {
    this.busy ??= this.pump()
      .catch((err) => {
        // Something on the page failed with a fitting from the worker: she is fitted there as she should be, from now on.
        this.giveUp(String(err?.stack ?? err));
        const outfit = this.wanted ?? this.latest;
        if (outfit) this.fitOnPage(outfit);
        this.wanted = null;
      })
      .finally(() => (this.busy = null));
    return this.busy;
  }

  async pump() {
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
      const r = await this.link.post({ type: 'fit', girl: this.girl, outfit });
      if (epoch !== this.epoch) continue; // fitted on the page meanwhile: the worker is given her again
      if (r.error) {
        this.giveUp(r.error);
        this.fitOnPage(outfit);
        continue;
      }
      await this.absorb(r);
      if (epoch !== this.epoch) continue; // fitted on the page while her meshes were being made
      if (this.wanted) continue; // a newer change was asked for while this one was building: that one goes on her
      // Only what is new: a layer put back on (#1835) was drawn before, and its buffers and programs are still there.
      const kept = keptOffParts(this.rig);
      await this.drawAhead([...this.meshes.values()].filter((m) => !m.parent && !kept.has(m)), epoch);
      if (epoch !== this.epoch || this.wanted) continue;
      if (r.hoodFor) {
        await this.turn(() => (epoch === this.epoch ? hoodAhead(this.rig, r.hoodFor) : null), true); // the hood, first in its frame
        if (epoch !== this.epoch || this.wanted) continue;
        await Promise.all((this.rig.hoodAhead?.parts ?? []).map((m) => this.turn(() => this.ready(m)))); // and readied, a turn each
        await this.drawAhead(this.rig.hoodAhead?.parts ?? [], epoch); // and drawn ahead (#1832)
        if (epoch !== this.epoch || this.wanted) continue;
      }
      await this.turn(() => (epoch === this.epoch ? this.swapIn(outfit, r) : null), true);
    }
  }

  /** The worker given her body and fitting her as the page did, its meshes taken for hers (each the same, to the bit, tests/outfit.test.js). */
  async resync(epoch) {
    const outfit = this.dressedIn;
    if (!outfit) return false;
    const body = await this.link.post({ type: 'body', girl: this.girl, body: packedBodyData(this.rig) });
    if (body.error) return this.giveUp(body.error);
    if (epoch !== this.epoch) return false;
    const r = await this.link.post({ type: 'fit', girl: this.girl, outfit });
    if (r.error) return this.giveUp(r.error);
    if (epoch !== this.epoch) return false;
    this.offStage();
    dropKeptOff(this.rig); // kept by the worker's builds, which it has let go with her old body
    for (const m of this.meshes.values()) if (!m.parent) disposeMesh(m);
    this.meshes.clear();
    this.pending.clear();
    const worn = wornGarments(this.rig);
    const made = new Map(r.meshes.map((d) => [d.id, d]));
    for (const e of r.entries) {
      const page = worn.get(e.name);
      if (page && page.parts.length === e.ids.length) {
        e.ids.forEach((id, i) => this.meshes.set(id, page.parts[i]));
        adoptGarment(this.rig, e.name, e.gen);
      } else for (const id of e.ids) this.meshes.set(id, meshFromArrays(this.rig, made.get(id)));
    }
    this.last = r;
    return true;
  }

  /** The worker failed her: said once, and every change after it fitted on the page as before. */
  giveUp(error) {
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
  fitOnPage(outfit) {
    if (this.repaint) repaintBody(this.rig, outfit);
    this.repaint = false;
    refitOutfit(this.rig, outfit);
    this.epoch++;
    this.stale = true;
    this.dressedIn = outfit;
  }

  /** `fn` run as a turn of the queue (a swap as the first of its frame), or now if there is none. */
  turn(fn, first = false) {
    return this.queue ? this.queue.add(fn, { first }) : fn();
  }

  /**
   * A reply's new meshes made and readied, out of sight, a turn each, and what changed in kept ones held for the swap; meshes no fitting
   * wants any more let go.
   */
  async absorb(r) {
    const make = (d) => {
      const m = meshFromArrays(this.rig, d);
      this.meshes.set(d.id, m);
      // Readied out of sight in the same turn (#1642), not in the swap's frame: her mud (girlMud.js), then her shake's weights
      // (bodyShakeView.js). In that order, as the swap and the frame after it have always patched them: the other way round is another
      // shader, built in the frame she first shows in.
      this.ready(m);
    };
    if (this.queue) await Promise.all(r.meshes.map((d) => this.queue.add(() => make(d))));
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

  /** A mesh readied before it goes on her, as `absorb` readies each (her mud, then her shake's weights, then its shaders). */
  ready(m) {
    this.rig.mudAhead?.(m);
    this.rig.bodyShake?.weighAhead(m);
    this.rig.shadersAhead?.(m); // last, once nothing else will patch its shader: its programs asked for (outfit.js readyGarmentShaders, #1805)
  }

  /**
   * `parts` drawn once before the swap, so the frame she first shows in them neither sends their buffers nor first draws them (#1832): each
   * put on the stage as the first turn of a frame of its own, as its first draw costs that frame's drawing (about 6 ms for a polo's opening).
   */
  async drawAhead(parts, epoch) {
    const stage = this.rig.drawAhead;
    if (!stage) return;
    for (const p of parts) {
      await this.turn(() => (epoch === this.epoch && !p.parent ? stage.put(p) : null), true);
      if (epoch !== this.epoch || this.wanted) return;
    }
  }

  /** Everything put on the stage for her taken off, each setting as it was: before she is refitted, and before any of it is let go. */
  offStage() {
    const stage = this.rig.drawAhead;
    if (!stage) return;
    for (const m of this.meshes.values()) stage.take(m);
    for (const m of this.rig.hoodAhead?.parts ?? []) stage.take(m);
  }

  /** Refits her in one go: her body garments as the reply has them, with everything that needs her posed body or her hair fitted on the page. */
  swapIn(outfit, r) {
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
      const { built, kept } = rig.fitting;
      const [b, k] = [built.length, kept.length];
      for (const e of r.entries) wearFitted(rig, e.name, e.gen, e.ids.map((id) => this.meshes.get(id)));
      // What was built is what the worker built.
      built.splice(b, built.length - b, ...r.built);
      kept.splice(k, kept.length - k, ...r.kept);
      rig.fitting.hoodFor = r.hoodFor;
    });
    if (rig.lastFitting) rig.lastFitting.workerMs = r.ms;
    const wanted = new Set(r.entries.flatMap((e) => e.ids));
    const kept = keptOffParts(rig); // a layer taken off and kept (#1835): its meshes kept too, to take the worker's updates when it goes back on
    for (const [id, m] of this.meshes) if (!wanted.has(id) && !kept.has(m)) this.meshes.delete(id); // taken off her (disposed by the refit)
  }
}

function applyUpdate(mesh, u) {
  const geo = mesh.geometry;
  if (u.position) {
    geo.attributes.position.array.set(u.position);
    geo.attributes.position.needsUpdate = true;
    geo.computeBoundingSphere();
  }
  if ('index' in u) geo.setIndex(u.index ? new geo.index.constructor(u.index, 1) : null);
  if ('visible' in u) mesh.visible = u.visible;
  if ('shellIndex' in u) mesh.userData.shellIndex = u.shellIndex;
}

function disposeMesh(m) {
  m.removeFromParent();
  m.geometry.dispose();
  m.material.dispose();
}
