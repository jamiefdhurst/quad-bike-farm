// The rolling road in the running game (farm/rollingRoad.ts has the rules): the tuner turns up on her day as a visit of her own (traffic.ts, a
// `stay` step), her Crag towing the trailer (rollingRoadModel.ts), and sets up in front of the barn. You ride a quad onto the rollers, get off, look
// at the screen on its post and press E: it takes the money from the tin, straps the quad down, holds its engine at a sweeping throttle against the rollers
// (`quad.pto`, as the tractor's log splitter does) and writes down what the real engine model makes. The slip is handed over, the girls have their say, and
// the results go up on the barn wall. TrafficHost builds it and calls update(); the debug panel and the console use the debug* methods.

import * as THREE from 'three';
import { chances, stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { Visit, VISITOR_KINDS } from '../world/traffic.ts';
import { rigSite, RIG, toWorld, onDeck } from '../world/rollingRoadSite.ts';
import { buildRollingRoadModel, poseRamp, spinRollers, setRunning, packPost } from './rollingRoadModel.ts';
import { RoadSheet, RoadSlip, sheetAnchor } from '../world/rollingRoadView.ts';
import { barnShape } from '../world/barn.ts';
import { sayName, thePhrase } from '../vehicle/names.ts';
import { VanAudio, type DEFAULT_VAN_SOUND } from '../audio/vanAudio.ts';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS, SMOKE_PARAM_RANGES } from '../effects/exhaustSmoke.ts';
import { DEFAULT_ROAD_PARAMS, ROAD_PARAM_RANGES, RollingRun, RoadLog, canRun, daysToRoadDay, isRoadDay, onRollers, roadOpen, whyNotRun,
  type RoadParams, type RoadSpec, type RunResult, type RoadEvent,
} from '../farm/rollingRoad.ts';
import type * as R from '@dimforge/rapier3d';
import type { RigSite } from '../world/rollingRoadSite.ts';
import type { SheetSpec } from '../world/rollingRoadView.ts';
import type { BarnLayout, BarnData, WallSpot } from '../world/barn.ts';
import type { TrafficCtx, TrafficParams, VisitPlaces, Drive, VisitEvent } from '../world/traffic.ts';
import type { TrafficView } from './trafficView.ts';
import type { PostParams } from '../world/traffic.ts';
import type { AudioHub } from '../audio/engineAudio.ts';
import type { SmokeParams } from '../effects/exhaustSmoke.ts';
import { keysIn } from '../input/keysNow.ts';

type XZ = { x: number, z: number };

/** A quad as the rolling road reads it: where it is and how still, its engine and gearbox, and the throttle and load the rollers hold it at. */
export interface RoadQuad {
  position: THREE.Vector3; yaw: number; speed: number; manual?: boolean; drivetrain: { gear: number };
  engine: { isRunning: boolean, rpm: number, power: number }; pto: { throttle: number, load: number }; parkBrake: boolean;
}

/** A farm vehicle that may go on the rollers. */
export interface RoadUnit { id: string; model: string; spec?: SheetSpec | null; quad: RoadQuad }

/** A girl near the rolling road: where she is, whether she is free to talk, and her voice. */
export interface RoadGirl {
  root: THREE.Object3D;
  availability(): { canRemark: boolean };
  react?(kind: string, o: { from: XZ, strength: number }): unknown;
  voice: { say(key: string, o?: { chance?: number, force?: boolean, urgent?: boolean }): unknown, lastSeconds?: number };
  character: { id: string };
}

/** Something to do a few seconds from now (a girl's word after an event). */
export interface Later { left: number; run(): unknown }

/** The game, as the rolling road reads it. */
export interface RoadGame {
  seed: number;
  farmSeed: number;
  audioHub: AudioHub;
  scene: THREE.Object3D;
  world: { layout: BarnLayout & { barn?: Pick<BarnData, 'x' | 'z' | 'yaw'> | null, roadSheet: WallSpot }, heightAt(x: number, z: number): number, groundHeightAt(x: number, z: number): number };
  interaction: { add(o: object): void };
  player: { isRiding: boolean, position: THREE.Vector3 };
  farm?: { day: number } | null;
  units: RoadUnit[];
  market: { purse: number, spend(amount: number): boolean };
  daylight?: { hour: number, darkness: number } | null;
  weather?: { temperature: number, rain: number } | null;
  physics: { createCollider(desc: R.ColliderDesc): R.Collider, removeCollider(c: R.Collider, wake: boolean): void };
  RAPIER: { ColliderDesc: typeof R.ColliderDesc };
  hud: { toast(text: string, seconds?: number): void };
  companions: RoadGirl[];
  updateSmokeScale?(): void;
}

/** The traffic's host, as the rolling road reads it: the lane's places and params, the view that draws her Crag, and the girls' remarks. */
export interface RoadTraffic {
  view: Pick<TrafficView, 'shown' | 'dressTuner' | 'ready' | 'rigs'>;
  places: VisitPlaces;
  params: TrafficParams;
  postParams: PostParams;
  vanSoundParams: typeof DEFAULT_VAN_SOUND;
  lastEvent: string;
  later: Later[];
  remark(key: string, at: { x?: number, z?: number }, chance?: number): void;
}

/** A spec the rollers can run: one with its stock power (`canRun`). */
const isRoadSpec = (s: SheetSpec | null | undefined): s is RoadSpec => !!s && typeof s.stockBhp === 'number';

const RAMP_SECONDS = 2.5; // the ramp takes this long to come down or go up
const FIRST_DELAY = 20; // seconds into a game before she turns up on a road day that is already under way

/** Her Crag's exhaust (#1507): a diesel's, thicker the more throttle she gives it, which is most pulling the trailer away (vanEngine.ts `towThrottle`). */
export const TUNER_SMOKE = { ...DEFAULT_SMOKE_PARAMS, warmDensity: 0.2, throttleDensity: 0.7, throttleBlack: 0.35, throttleBurst: 1.1, tint: '#e8eaec' };

export class RollingRoadHost {
  declare g: RoadGame;
  declare t: RoadTraffic;
  declare params: RoadParams;
  declare log: RoadLog;
  declare random: () => number;
  declare visit: Visit | null;
  declare van: VanAudio;
  declare grid: { gridAlong: number | null };
  declare smokeParams: SmokeParams;
  declare smoke: ExhaustSmoke | null;
  declare tailVel: THREE.Vector3;
  declare state: 'away' | 'coming' | 'set' | 'closing' | 'leaving';
  declare site: RigSite | null;
  declare model: THREE.Group | null;
  declare rampK: number;
  declare colliders: R.Collider[];
  declare run: RollingRun | null;
  declare unit: RoadUnit | null;
  declare wasPark: boolean;
  declare rollerAngle: number;
  declare fanAngle: number;
  declare sendHome: boolean;
  declare paid: number;
  declare cameToday: boolean;
  declare clock: number;
  declare slip: RoadSlip;
  declare sheet: RoadSheet;
  declare proxy: THREE.Mesh;
  declare baseY: number; // set by setUp, before buildColliders reads it
  declare footY: number; // and this
  declare rampDrop?: number;
  declare lastShown?: RunResult;

  constructor(game: RoadGame, traffic: RoadTraffic) {
    this.g = game;
    this.t = traffic;
    this.params = { ...DEFAULT_ROAD_PARAMS };
    registerTuning(TUNE.world, 'Rolling road', this.params, ROAD_PARAM_RANGES);
    this.log = new RoadLog(this.params);
    this.random = stream(game.seed, 'rollingRoad');
    this.visit = null;
    // Her Crag on its own engine and recordings, its doors, handbrake, tyres and the grid (audio/vanAudio.ts, #1507), sounded by the traffic host
    // (trafficHost.ts `vanSound`), and its exhaust smoke, made the first time she comes.
    this.van = new VanAudio(game.audioHub, chances(game.seed, 'rollingRoadVan'), traffic.vanSoundParams);
    this.grid = { gridAlong: null };
    this.smokeParams = { ...TUNER_SMOKE };
    registerTuning(TUNE.world, 'Tuner smoke', this.smokeParams, SMOKE_PARAM_RANGES);
    this.smoke = null;
    this.tailVel = new THREE.Vector3();
    this.state = 'away'; // away, coming, set, closing, leaving
    this.site = null; // rigSite() of where she stopped
    this.model = null;
    this.rampK = 0;
    this.colliders = [];
    this.run = null;
    this.unit = null; // the unit on the rollers in a run
    this.wasPark = false;
    this.rollerAngle = 0;
    this.fanAngle = 0;
    this.sendHome = false;
    this.paid = 0;
    this.cameToday = false; // she has already come on this load
    this.clock = 0;
    this.slip = new RoadSlip();
    const L = game.world.layout;
    this.sheet = new RoadSheet({ game, anchor: sheetAnchor(L, game.world.heightAt(barnShape(L).x, barnShape(L).z)) });
    // The screen on the post: look at it and press E.
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.set(0, -100, 0); // parked out of sight until she sets up
    game.scene.add(this.proxy);
    game.interaction.add({
      target: this.proxy,
      isAvailable: () => this.state === 'set' && !game.player.isRiding,
      prompt: () => this.prompt(),
      feedback: 'latch', // the strap's ratchet clicks; the rollers, fan and beacon show it, and the engine's own revs are heard
      interact: () => this.start(),
    });
  }

  // The day --------------------------------------------------------------

  /** Whether today is a rolling road day on this farm. */
  get isToday(): boolean {
    return isRoadDay(this.g.farm?.day ?? 1, this.g.farmSeed, this.params);
  }

  /** The names of the quads that can have a run, for the sheet. */
  nameOf(id: string): string {
    return thePhrase(id);
  }

  specOf(id: string): SheetSpec | null {
    return this.g.units.find((u) => u.id === id)?.spec ?? null;
  }

  refreshSheet(): void {
    this.sheet.refresh(this.log, (id) => this.nameOf(id), (id) => this.specOf(id));
  }

  /** What the farm remembers. */
  toJSON(): ReturnType<RoadLog['toJSON']> {
    return this.log.toJSON();
  }

  restore(saved: unknown): void {
    this.log.restore(saved);
    this.refreshSheet();
  }

  // Prompt and start ------------------------------------------------------

  /** The unit sat on the rollers now: a quad that is over them, still and square on. */
  onTheRollers(): RoadUnit | null {
    if (!this.site) return null;
    for (const u of this.g.units) {
      if (!canRun(u.spec)) continue;
      const q = u.quad;
      const r = onRollers({ x: q.position.x, z: q.position.z, yaw: q.yaw, speed: q.speed }, this.site.cradle);
      if (r.in && r.still && r.square) return u;
    }
    return null;
  }

  why(unit: RoadUnit | null = this.onTheRollers(), purse: number = this.g.market.purse): string | null {
    const q = unit?.quad;
    if (unit && q && q.manual && q.drivetrain.gear !== 0 && q.engine.isRunning) return 'Put it in neutral first';
    return whyNotRun({ spec: unit?.spec, onCradle: !!unit, running: !!q?.engine.isRunning, purse, busy: !!this.run?.active }, this.params);
  }

  prompt(): { info: string } | { action: string } {
    const why = this.why();
    if (why) return { info: why };
    const unit = this.onTheRollers();
    if (!unit) throw new TypeError('nothing on the rollers to run'); // (no reason not to means one is on) reading its model threw
    return { action: `Run ${thePhrase(unit.model)} on the rolling road for £${this.params.price}` };
  }

  /** Pays for a run and starts it on the quad on the rollers. True if it began. */
  start({ free = false }: { free?: boolean } = {}): boolean {
    const unit = this.onTheRollers();
    if (this.why(unit, free ? Infinity : this.g.market.purse)) return false;
    // (no reason not to means a quad with its stock power is on the rollers) reading it threw
    if (!unit || !isRoadSpec(unit.spec)) throw new TypeError('no quad on the rollers to run');
    const spec = unit.spec;
    if (!free && !this.g.market.spend(this.params.price)) return false;
    this.unit = unit;
    this.paid = free ? 0 : this.params.price;
    const q = unit.quad;
    this.wasPark = q.parkBrake;
    q.parkBrake = true; // strapped down and chocked: the throttle only revs it against the rollers
    this.run = new RollingRun({ spec, params: this.params });
    this.slip.hide();
    setRunning(this.rig, true);
    return true;
  }

  stopRun(refund: boolean): void {
    const q = this.unit?.quad;
    if (q) {
      q.pto.throttle = 0;
      q.pto.load = 0;
      q.parkBrake = this.wasPark;
    }
    if (refund && this.paid) this.g.market.purse += this.paid;
    this.run = null;
    this.unit = null;
    if (this.model) setRunning(this.model, false);
  }

  // Each frame -------------------------------------------------------------

  /** The rolling road's model, which is built before she first comes (`buildAhead`). */
  get rig(): THREE.Group {
    if (!this.model) throw new TypeError('the rolling road has not been built'); // posing it threw
    return this.model;
  }

  update(dt: number, ctx: TrafficCtx): void {
    const g = this.g;
    this.clock += dt;
    this.slip.update(dt);
    const hour = g.daylight?.hour ?? 12;
    if (this.state === 'away' && !this.cameToday && this.clock > FIRST_DELAY && this.isToday && roadOpen(hour, this.params) && !ctx.holdVisits && this.built) this.call(); // (not while a drag race is on the drive, #616)
    if (this.visit) {
      this.checkLeaving(hour, g.daylight?.darkness ?? 0);
      const events = this.visit.update(dt, { ...ctx, stayOver: this.state === 'leaving' });
      for (const e of events) this.onEvent(e);
    }
    this.animate(dt);
    this.updateSmoke(dt);
    this.updateRun(dt);
  }

  /** Her Crag's exhaust: puffs from its tailpipe while its engine runs, and the last of them drifting off after it has gone. */
  updateSmoke(dt: number): void {
    if (!this.smoke) return;
    // Nothing at all while her engine is off (or she has gone) and its last puffs are gone, which is the whole time she is set up and a quad is
    // on the rollers: it was 19 MB a second, each puff asking the ground worked out afresh, and a walk of her Crag for its tip every frame (#1782).
    const engine = this.van.engine;
    if ((!this.van.on || (engine.state === 'off' && !engine.events.length)) && !this.smoke.awake) return;
    const visit = this.visit;
    const body = visit && this.t.view.shown.get(visit);
    const tip = body?.object.getObjectByName('exhaustTip');
    if (!tip || !this.van.on || !visit) return this.smoke.simulate(dt); // (a tip is on her body, so she is here)
    const d = visit.drive;
    this.tailVel.set(Math.sin(d.yaw) * d.speed, 0, Math.cos(d.yaw) * d.speed);
    tip.updateWorldMatrix(true, false);
    this.smoke.update(dt, this.van.engine, tip, this.tailVel);
  }

  /** Whether her Crag and she herself, in both her uniforms, are built, so that nothing is built as she sets off (trafficView.ts `ready`, #1557). */
  get built(): boolean {
    const { model, colour, regs } = VISITOR_KINDS.tuner;
    return this.t.view.ready({ model, colour, reg: regs[0], visitor: 'tuner' });
  }

  /** The Tor or Crag is on its way in (the schedule, or the console). */
  call(): boolean {
    if (this.visit) return false;
    this.cameToday = true;
    this.sendHome = false;
    const spec = VISITOR_KINDS.tuner;
    const from = this.random() < 0.5 ? 1 : -1;
    const to = this.random() < 0.5 ? 1 : -1;
    this.visit = new Visit({ kind: 'tuner', places: this.t.places, from, to, leaveOpen: false, params: this.t.params, colour: spec.colour, reg: spec.regs[0], postParams: this.t.postParams });
    this.state = 'coming';
    const w = this.g.weather;
    this.t.view.dressTuner({ temperature: w?.temperature ?? 12, rain: w?.rain ?? 0 }); // in the softshell if it is cold or wet (tunerLook.ts)
    this.van.arrive();
    this.ensureModel();
    this.t.lastEvent = 'the tuner is coming with the rolling road';
    return true;
  }

  /** Starts packing up once it is late (or she is sent home) and nothing is on the rollers or running: the ramp comes up first. */
  checkLeaving(hour: number, darkness: number): void {
    if (this.state !== 'set') return;
    const late = this.sendHome || hour >= this.params.leaveHour || darkness > 0.6;
    if (late && !this.run?.active && !this.anythingOnDeck()) this.state = 'closing';
  }

  anythingOnDeck(): boolean {
    if (!this.site) return false;
    const margin = 0.3;
    for (const u of this.g.units) {
      const p = u.quad.position;
      if (onDeck(this.site, p.x, p.z, margin)) return true;
    }
    const p = this.g.player.position;
    return onDeck(this.site, p.x, p.z, margin);
  }

  /**
   * The rolling road and her Crag's smoke, built behind the start card (start/buildAhead.ts) so the day she comes builds nothing in play (#1801); here as
   * well for a game that built nothing ahead (a test's stand-in). Does nothing once built.
   */
  buildAhead(): void {
    if (!this.smoke) {
      this.smoke = new ExhaustSmoke(this.g.scene, (x, z) => this.g.world.groundHeightAt(x, z), this.smokeParams, stream(this.g.seed, 'rollingRoadSmoke'));
      this.smoke.points.visible = false; // not drawn until she first comes
      this.g.updateSmokeScale?.(); // its puffs sized for the screen, as every other smoke's
    }
    if (!this.model) {
      this.model = buildRollingRoadModel(stream(this.g.farmSeed, 'rollingRoadWear')); // kept out of the scene until she brings it, and kept for her next visit
      // It is towed in and set up wherever she stops, so far detail measures it from where it stands at each look, not from where it was first seen (#823).
      this.model.userData.moves = true;
    }
  }

  /** The rolling road in the scene, out of sight until the first frame of the tow places it. */
  ensureModel(): void {
    this.buildAhead();
    if (!this.smoke) throw new TypeError('her smoke has not been built'); // (just built) showing it threw
    this.smoke.points.visible = true;
    const model = this.rig;
    if (model.parent) return;
    model.position.set(0, -100, 0);
    this.g.scene.add(model); // whether it is drawn is far detail's call by distance (world/farDetail.ts SET_PIECE_NAMES), so `visible` is never touched here
  }

  onEvent(e: VisitEvent): void {
    if (e.type === 'arrived') {
      this.t.lastEvent = 'the tuner has arrived';
      this.setUp();
      this.t.remark('roadComing', e, 0.95);
      // The handbrake on and the engine off: she is here for the day.
      this.van.play('handbrakeOn');
      this.van.ignition(false);
    } else if (e.type === 'doorOpen' || e.type === 'doorShut') {
      this.van.play(e.type);
    } else if (e.type === 'started') {
      this.van.ignition(true); // the key, and the starter until it catches
      this.t.later.push({ left: 1.2, run: () => this.van.play('handbrakeOff') });
    } else if (e.type === 'setUp') {
      this.t.lastEvent = 'the rolling road is set up';
    } else if (e.type === 'packUp') {
      if (this.model) packPost(this.model, true);
      this.state = 'leaving';
    } else if (e.type === 'done') {
      this.van.leave();
      this.tearDown();
      this.visit = null;
      this.state = 'away';
      this.t.lastEvent = 'the tuner has gone';
    } else if (e.type === 'gate') {
      this.t.lastEvent = `the tuner ${e.open ? 'opened' : 'shut'} a gate`;
    }
  }

  /** The Tor or Crag has stopped: the trailer stays where it is, the ramp comes down and the deck becomes solid. */
  setUp(): void {
    if (!this.visit) throw new TypeError('nobody here to set up'); // (she has just arrived) reading where threw
    const d = this.visit.drive;
    const site = rigSite({ x: d.x, z: d.z, yaw: d.yaw });
    this.site = site;
    this.state = 'set';
    const t = site.trailer;
    this.baseY = this.g.world.groundHeightAt(t.x, t.z);
    this.footY = this.g.world.groundHeightAt(site.rampFoot.x, site.rampFoot.z);
    const model = this.rig;
    model.position.set(t.x, this.baseY, t.z);
    model.rotation.set(0, t.yaw, 0);
    packPost(model, false); // off the deck onto the ground beside it, as the ramp comes down
    this.proxy.position.set(site.post.x, this.baseY + 0.9, site.post.z);
    this.proxy.updateMatrixWorld(true);
    this.buildColliders();
  }

  tearDown(): void {
    this.dropColliders();
    this.stopRun(true);
    this.proxy.position.set(0, -100, 0);
    if (this.model) this.g.scene.remove(this.model); // kept for her next visit, packed as she left
    this.site = null;
    this.rampK = 0;
  }

  buildColliders(): void {
    this.dropColliders();
    const { physics, RAPIER } = this.g;
    const s = this.site;
    if (!s) throw new TypeError('nowhere set up to build on'); // reading its corners threw
    const base = this.baseY;
    const top = base + RIG.deckHeight;
    const hull = (pts: { x: number, y: number, z: number }[]): R.Collider | null => {
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])));
      return desc ? physics.createCollider(desc.setFriction(1)) : null;
    };
    const deck: { x: number, y: number, z: number }[] = [];
    for (const c of s.corners) deck.push({ x: c.x, y: top, z: c.z }, { x: c.x, y: base - 0.2, z: c.z });
    // The ramp: from the deck's rear edge to the ground at its foot, as long as the model's lowered ramp reaches.
    const drop = top - this.footY;
    const span = Math.sqrt(Math.max(0.01, RIG.rampLength ** 2 - drop ** 2));
    const rampPts: { x: number, y: number, z: number }[] = [];
    for (const sx of [-1, 1]) {
      const a = toWorld(s.trailer, sx * RIG.rampHalfWide, -RIG.deckHalf);
      const b = toWorld(s.trailer, sx * RIG.rampHalfWide, -RIG.deckHalf - span);
      rampPts.push({ x: a.x, y: top, z: a.z }, { x: a.x, y: base - 0.2, z: a.z }, { x: b.x, y: this.footY + 0.01, z: b.z }, { x: b.x, y: this.footY - 0.25, z: b.z });
    }
    // The fan, tool chest and reel at the deck's front, as one block, so a quad rolls onto the rollers and stops short of them.
    const block: { x: number, y: number, z: number }[] = [];
    for (const sx of [-1, 1]) for (const lz of [RIG.frontBlock, RIG.deckHalf]) {
      const c = toWorld(s.trailer, sx * RIG.deckHalfWide, lz);
      block.push({ x: c.x, y: top, z: c.z }, { x: c.x, y: top + RIG.frontBlockHeight, z: c.z });
    }
    this.colliders = [hull(deck), hull(rampPts), hull(block)].filter((c): c is R.Collider => !!c);
    this.rampDrop = drop;
  }

  dropColliders(): void {
    for (const c of this.colliders) this.g.physics.removeCollider(c, true);
    this.colliders = [];
  }

  animate(dt: number): void {
    const m = this.model;
    if (!m || !this.visit) return;
    const body = this.t.view.shown.get(this.visit);
    if (this.state === 'coming' || this.state === 'leaving') {
      if (this.state === 'leaving') this.rampK = Math.max(0, this.rampK - dt / RAMP_SECONDS);
      if (body) this.followTow(this.visit.drive);
    } else if (this.state === 'set') {
      this.rampK = Math.min(1, this.rampK + dt / RAMP_SECONDS);
    } else if (this.state === 'closing') {
      this.rampK = Math.max(0, this.rampK - dt / RAMP_SECONDS);
      if (this.rampK <= 0) {
        this.dropColliders(); // the ramp is up: nothing to ride onto
        packPost(m, true); // and the post back on the deck to travel
        this.state = 'leaving';
        this.proxy.position.set(0, -100, 0);
      }
    }
    const drop = this.state === 'coming' || this.state === 'leaving' ? RIG.deckHeight : this.rampDrop ?? RIG.deckHeight;
    poseRamp(m, this.rampK, drop);
    const spinning = this.run?.active && this.run.phase !== 'done';
    const rpm = this.unit?.quad.engine.rpm ?? 0;
    this.rollerAngle += spinning ? Math.min(25, (rpm / 60) * Math.PI * 2 * 0.12) * dt : 0;
    this.fanAngle += spinning ? dt * 40 : 0;
    spinRollers(m, this.rollerAngle, this.fanAngle);
    this.screen();
  }

  /** The trailer behind the Tor or Crag as it drives: the same heading, a hitch's length back, on the ground there. */
  followTow(d: Pick<Drive, 'x' | 'z' | 'yaw'>): void {
    const m = this.rig;
    const x = d.x - Math.sin(d.yaw) * RIG.hitch;
    const z = d.z - Math.cos(d.yaw) * RIG.hitch;
    const front = this.g.world.groundHeightAt(x + Math.sin(d.yaw) * 2, z + Math.cos(d.yaw) * 2);
    const back = this.g.world.groundHeightAt(x - Math.sin(d.yaw) * 2, z - Math.cos(d.yaw) * 2);
    m.position.set(x, (front + back) / 2, z);
    m.rotation.set(-Math.atan2(front - back, 4), d.yaw, 0, 'YXZ');
  }

  /** What the screen on the post says. */
  screen(): void {
    const s = this.rig.userData.screen;
    const price = `£${this.params.price} a run`;
    const run = this.run;
    if (run?.active) {
      if (!this.unit) throw new TypeError('a run with nothing on the rollers'); // reading its engine threw
      const q = this.unit.quad;
      const label = run.phase === 'settle' ? 'HOLDING' : run.phase === 'sweep' ? 'SWEEPING' : 'COOLING';
      const bhp = run.points.length ? run.points[run.points.length - 1].bhp : 0;
      s.show([{ text: 'ROLLING ROAD', size: 22, bold: true }, { text: label, size: 20 }, { text: `${Math.round(q.engine.rpm).toString().padStart(5)} rpm`, size: 24 }, { text: `${bhp.toFixed(1).padStart(5)} bhp`, size: 24 }], run.progress);
      return;
    }
    const last = this.unit ? null : this.lastShown;
    if (last && this.slip.isShown) {
      s.show([{ text: 'LAST RUN', size: 20, bold: true }, { text: `${last.bhp.toFixed(1)} bhp`, size: 30 }, { text: `at ${last.rpm} rpm`, size: 18 }, { text: `stock ${last.stock}`, size: 18, colour: last.verdict === 'down' ? '#e0675a' : '#9ad08a' }]);
      return;
    }
    const on = this.onTheRollers();
    s.show([{ text: 'ROLLING ROAD', size: 22, bold: true }, { text: price, size: 20 }, { text: on ? keysIn('READY: press [E]') : 'Ride a quad on', size: 18, colour: on ? '#9ad08a' : '#f2b134' }, { text: 'Engine running,', size: 15 }, { text: 'out of gear.', size: 15 }]);
  }

  updateRun(dt: number): void {
    const run = this.run;
    if (!run) return;
    const unit = this.unit;
    if (!unit) throw new TypeError('a run with nothing on the rollers'); // reading its quad threw
    const q = unit.quad;
    const inPlace = this.onTheRollersFor(unit);
    if (!inPlace) {
      this.stopRun(true);
      this.g.hud.toast('The run stopped: the quad left the rollers. Your money is back in the tin', 3);
      return;
    }
    const events = run.update(dt, { rpm: q.engine.rpm, power: q.engine.power, running: q.engine.isRunning });
    q.pto.throttle = run.throttle;
    q.pto.load = run.load;
    for (const e of events satisfies RoadEvent[]) {
      if (e.type === 'stalled') {
        this.stopRun(true);
        this.g.hud.toast('It cut out on the rollers. Your money is back in the tin', 3);
        this.speakFor('roadBroke', unit);
      } else if (e.type === 'done') this.finish(unit, e.result);
    }
  }

  /** Whether this particular unit is still where it was strapped down (looser than sitting down to a fresh one). */
  onTheRollersFor(unit: RoadUnit): boolean {
    const q = unit.quad;
    if (!this.site) throw new TypeError('no rollers set up'); // reading where they are threw
    return onRollers({ x: q.position.x, z: q.position.z, yaw: q.yaw, speed: 0 }, this.site.cradle).in;
  }

  finish(unit: RoadUnit, result: RunResult | null): void {
    if (!result) throw new TypeError('a run done without its result'); // reading its power threw
    const prev = this.log.last(unit.id);
    const others = this.log.ids().filter((id) => id !== unit.id);
    const strongest = others.every((id) => {
      const last = this.log.last(id);
      if (!last) throw new TypeError(`${id} is on the sheet without a run`); // reading its power threw
      return last.bhp < result.bhp;
    });
    this.log.add(unit.id, this.g.farm?.day ?? 1, result);
    this.stopRun(false);
    this.lastShown = result;
    this.slip.show(thePhrase(unit.model), result, prev);
    this.refreshSheet();
    this.t.lastEvent = `${sayName(unit.model)}: ${result.bhp} bhp (stock ${result.stock})`;
    const key = result.verdict === 'up' ? 'roadUp' : result.verdict === 'down' ? 'roadDown' : 'roadStock';
    this.t.later.push({ left: 1.5, run: () => this.speakFor(key, unit) });
    if (result.verdict === 'up') this.t.later.push({ left: 2, run: () => this.cheer() });
    if (strongest && others.length) {
      this.t.later.push({ left: 6, run: () => this.argue() });
    }
  }

  /** The nearest girl who is free says `key`, if she is near the rolling road. */
  speakFor(key: string, unit: RoadUnit): void {
    const at = this.site ? this.site.cradle : unit.quad.position;
    this.t.remark(key, at, 0.9);
  }

  /** A girl near enough cheers the figure. */
  cheer(): void {
    const at = this.site?.cradle;
    if (!at) return;
    let best: RoadGirl | null = null;
    let bd = 25;
    for (const c of this.g.companions) {
      const d = Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z);
      if (d < bd && c.availability().canRemark) {
        best = c;
        bd = d;
      }
    }
    best?.react?.('cheer', { from: at, strength: 1 });
  }

  /** The strongest quad on the sheet is the one just run: one girl brags, the other answers. */
  argue(): void {
    const at = this.site?.cradle ?? this.g.player.position;
    const near = [...this.g.companions]
      .map((c) => ({ c, d: Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z) }))
      .filter((x) => x.d < 40 && x.c.availability().canRemark)
      .sort((a, b) => a.d - b.d);
    if (!near.length) return;
    near[0].c.voice.say('roadBrag', { chance: 1 });
    const other = near[1]?.c;
    if (other) this.t.later.push({ left: 4, run: () => other.availability().canRemark && other.voice.say('roadReply', { chance: 1 }) });
  }

  // Debug panel and console ------------------------------------------------

  debugCall(): boolean {
    return this.call();
  }

  /** Brings her in already stood at the barn, as if just arrived: to watch her step out of her Crag and set up, and to look at her (`scene tuner`). */
  debugPark(): boolean {
    if (!this.visit && !this.call()) return false;
    if (this.state !== 'coming' || !this.visit) return false; // (coming, she has a visit)
    return this.visit.parkAtBarn();
  }

  debugSendHome(): boolean {
    if (this.state === 'set') {
      this.sendHome = true;
      return true;
    }
    return false;
  }

  debugRun(): boolean {
    return this.start({ free: true });
  }

  debugClearSheet(): void {
    this.log.restore(null);
    this.refreshSheet();
  }

  /** The tuner herself, for the console and the panel: what she has on and what she is doing. */
  describeTuner(): string {
    const v = this.visit;
    const doing = v ? v.driver.action?.kind ?? (v.driver.walking ? 'walking' : v.current?.type ?? 'driving') : 'not here';
    const wears = this.t.view.rigs.tuner?.figure.wears?.join(', ') ?? 'not dressed yet';
    const engine = v ? (this.van.engine.isRunning ? 'engine running' : 'engine off') : 'no engine';
    return `${doing}; wearing ${wears}; ${engine}`;
  }

  describe(): string {
    const next = daysToRoadDay(this.g.farm?.day ?? 1, this.g.farmSeed, this.params);
    const day = next === 0 ? 'today is a rolling road day' : next == null ? 'no rolling road days' : `next rolling road day in ${next} day${next === 1 ? '' : 's'}`;
    const runs = this.log.ids().length;
    return `${day}; ${this.state}${this.run?.active ? ` (${this.run.phase})` : ''}; ${runs} quad${runs === 1 ? '' : 's'} on the sheet`;
  }
}
