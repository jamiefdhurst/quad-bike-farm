// The traffic in the running game: owns the lane's simulation (traffic.ts), its view and sound, the gates' prompts (E opens or shuts
// them), and what the girls make of it all. game.ts builds it and calls update(); the debug panel and the console use the debug* methods.

import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { chances, stream } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { stripPoint } from '../world/layout.ts';
import { TurnRoundHost } from './turnRoundHost.ts';
import { Traffic, DEFAULT_TRAFFIC_PARAMS, TRAFFIC_PARAM_RANGES, visitPlaces, LANE_KINDS, VISITOR_KINDS } from '../world/traffic.ts';
import { Kids, DEFAULT_KIDS_PARAMS, KIDS_PARAM_RANGES, SHOWY_OFFERS } from '../world/kids.ts';
import { TrafficView } from './trafficView.ts';
import { SET_AHEAD } from './postieView.ts';
import { showHidden } from '../core/shaderPrep.ts';
import { GATE_PARAM_RANGES } from '../world/gates.ts';
import { GateMinder, DEFAULT_GATE_MIND_PARAMS, GATE_MIND_RANGES } from '../world/gateMinding.ts';
import { TrafficAudio } from '../audio/trafficAudio.ts';
import { RollingRoadHost } from './rollingRoadHost.ts';
import { DeliveryHost } from './deliveryHost.ts';
import { CollectionHost } from './collectionHost.ts';
import { LANE_TARMAC_LIFT } from '../world/props.ts';
import { DEFAULT_POST_PARAMS, POST_PARAM_RANGES, validJoke, tellJoke, meetSpot, POSTIE } from '../world/postRound.ts';
import { MeetPost, type PostGirl, type WordWith } from '../npc/meetPost.ts';
import { POSTIE_VOICE } from '../npc/postieLines.ts';
import { CompanionSounds } from '../audio/companionAudio.ts';
import { VanAudio, DEFAULT_VAN_SOUND, VAN_SOUND_RANGES } from '../audio/vanAudio.ts';
import { axlesCrossed } from '../world/vanEngine.ts';
import { VibrationModel } from '../vibration/vibrationModel.ts';
import { DEFAULT_VIBRATION_PARAMS } from '../vibration/vibrationParams.ts';
import { CRAG_SPEC } from '../vehicle/quadSpecs.ts';
import { createSurfaceSampler } from '../audio/rideEvents.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SurfaceWorld } from '../audio/rideEvents.ts';
import type { Gate, GateParams } from '../world/gates.ts';
import type { PostParams, TrafficCtx, TrafficEvent, TrafficParams, VisitLayout, VisitPlaces, Visit, Drive, Blocker, BodyAsk } from '../world/traffic.ts';
import type { KidsEvent, KidsParams } from '../world/kids.ts';
import type { GateMindParams } from '../world/gateMinding.ts';
import type { Joke } from '../world/postRound.ts';
import type { TrafficItem } from '../audio/trafficAudio.ts';
import type { MoverUnit } from './deliveryHost.ts';
import type { CollectorGame } from './collectionHost.ts';
import type { TurnRoundGame } from './turnRoundHost.ts';
import type { RoadGame, RoadGirl, RoadUnit, Later } from './rollingRoadHost.ts';

type XZ = { x: number, z: number };

/** A girl as the traffic reads her: the rolling road's, on a quad or not (the turn-round's), and coming to meet the post. */
export type TrafficGirl = RoadGirl & PostGirl & { quad: unknown };

/** The barn's rail as the post reads it: what each girl is off fetching from it (npc/jumpers.ts). */
interface Rail { pending: Record<string, { kind: string } | undefined> }

/** A farm vehicle as the traffic, the rolling road and the mover read it. */
export type TrafficUnit = MoverUnit & RoadUnit;

/** The drag strip on the drive, which holds the lane's traffic back while a race is on (#616). */
interface DriveStrip { x: number; z: number; yaw: number; onDrive?: boolean; length: number; runOff: number }

/** The game, as the traffic, its visitors and the turn-round read it. */
export interface TrafficGame {
  seed: number;
  farmSeed: number;
  audioHub: RoadGame['audioHub'];
  scene: THREE.Scene;
  camera: THREE.Camera;
  renderer: Pick<THREE.WebGLRenderer, 'compileAsync'>;
  models: { companion: GLTF | null };
  roles: ConstructorParameters<typeof TrafficView>[5];
  world: SurfaceWorld & RoadGame['world'] & TurnRoundGame['world'] & {
    layout: VisitLayout & { dragStrip?: DriveStrip | null };
    props: { gates: Gate[], gateParams: GateParams };
    roads: { onCarriageway(x: number, z: number): { draw?: string, lift?: number } | null };
  };
  player: TurnRoundGame['player'] & { position: THREE.Vector3, isRiding: boolean };
  units: TrafficUnit[];
  companions: TrafficGirl[];
  market: RoadGame['market'] & CollectorGame['market'];
  hud: { toast(text: string, seconds?: number): void, caption(text: string, seconds?: number): void, setFade(f: number): void };
  daylight?: { hour: number, darkness: number } | null;
  weather?: { temperature: number, rain: number, frost: number } | null;
  farm?: { day: number, save?: Record<string, unknown> | null } | null; // post, checked by restorePost
  drag?: { active: boolean } | null;
  jumpers?: Rail | null;
  coats?: Rail | null;
  interaction: RoadGame['interaction'];
  notice(kind: string, at: { x: number, y: number, z: number }, o: { key: string, strength: number }): void;
  spares: { deliver(): boolean };
  physics: RoadGame['physics'];
  RAPIER: RoadGame['RAPIER'];
  specsById?: CollectorGame['specsById'];
  looksAhead?: CollectorGame['looksAhead'];
  moverRig?: CollectorGame['moverRig'];
  refreshMarketViews?(): unknown;
  updateSmokeScale?(): void;
}

/** The running game has what the traffic reads (the feature list's `needs`); a sign of it is enough here. */
const isTrafficGame = (g: object): g is TrafficGame => ['world', 'audioHub', 'interaction', 'scene', 'companions', 'units'].every((n) => n in g);

const STOCK_PLAY_MS = 4; // ms a frame of play the stock may spend copying bodies ahead (#1783): never a whole one, which takes 20 to 50
const STOCK_PAUSED_MS = 12; // ms a paused frame spends on copies, after the one whole thing it builds
const STOCK_PLAY = { whole: false, budgetMs: STOCK_PLAY_MS }; // made once, as the stock is asked every frame
const STOCK_PAUSED = { whole: true, budgetMs: STOCK_PAUSED_MS };
const CLOSE = 40; // m: a girl within this of something that happens may remark on it

/** How far the tarmac of the road at (x, z) lies above the ground: its own lift, as roadMesh.ts draws it (the lane, Back Lane, the A-road); 0 off a road or on one that is the ground itself. */
export function tarmacLift(roads: { onCarriageway(x: number, z: number): { draw?: string, lift?: number } | null }, x: number, z: number): number {
  const r = roads.onCarriageway(x, z);
  return r && r.draw === 'mesh' ? (r.lift ?? LANE_TARMAC_LIFT) : 0;
}

export class TrafficHost {
  declare g: TrafficGame;
  declare gates: Gate[];
  declare params: TrafficParams;
  declare mindParams: GateMindParams;
  declare minder: GateMinder;
  declare places: VisitPlaces;
  declare postParams: PostParams;
  declare vanSoundParams: typeof DEFAULT_VAN_SOUND;
  declare traffic: Traffic;
  declare van: VanAudio;
  declare vanShake: VibrationModel;
  declare postSounds: CompanionSounds;
  declare surfaceAt: ReturnType<typeof createSurfaceSampler>;
  declare joke: Joke;
  declare chatting: boolean;
  declare meet: MeetPost;
  declare bevSaid: Map<string, number>;
  declare bevLast: Map<string, string>;
  declare bevLines: () => number;
  declare gridAlong: number | null;
  declare kidsParams: KidsParams;
  declare kids: Kids;
  declare view: TrafficView;
  declare audio: TrafficAudio;
  declare later: Later[];
  declare lastEvent: string;
  declare turnRound: TurnRoundHost;
  declare road: RollingRoadHost;
  declare mover: DeliveryHost;
  declare collector: CollectionHost;
  declare leftOpenBy?: boolean;
  declare lastBev?: string;

  constructor(game: TrafficGame) {
    this.g = game;
    const world = game.world;
    this.gates = world.props.gates;
    this.params = { ...DEFAULT_TRAFFIC_PARAMS };
    this.mindParams = { ...DEFAULT_GATE_MIND_PARAMS };
    this.minder = new GateMinder(this.mindParams);
    this.places = visitPlaces(world.layout);
    // The post (#122): Bev, her round and the van's sound, and the running joke with Jess the farm keeps (postRound.js).
    this.postParams = { ...DEFAULT_POST_PARAMS };
    this.vanSoundParams = { ...DEFAULT_VAN_SOUND };
    this.traffic = new Traffic({ places: this.places, params: this.params, random: stream(game.seed, 'traffic'), postParams: this.postParams });
    const luck = chances(game.seed, 'postVan');
    this.van = new VanAudio(game.audioHub, luck, this.vanSoundParams);
    this.vanShake = new VibrationModel({ ...DEFAULT_VIBRATION_PARAMS, ...CRAG_SPEC.vibration }, { random: luck('shake') }); // its body on its springs, as the farm's own Crag's (#1554)
    this.postSounds = new CompanionSounds(game.audioHub, { voiceBank: POSTIE_VOICE.voiceBank });
    this.surfaceAt = createSurfaceSampler(world);
    this.restorePost(game.farm?.save?.post); // where the joke had got to, kept by the farm (farm/farmSave.ts); a fresh one on a new farm
    this.chatting = false; // a word at the barn door is going on: she stays for it
    this.meet = new MeetPost(this.postParams, {
      get girls() { return game.companions; },
      get you() { return game.player.position; },
      fetching: (id) => [game.jumpers, game.coats].some((rail) => rail?.pending[id]?.kind === 'fetch'),
      stay: () => this.params.parcelSeconds,
    }); // Jess coming to the barn door for it, and who Bev has it with (#1557)
    this.bevSaid = new Map(); // line kind -> game seconds when she last said it
    this.bevLast = new Map(); // line kind -> the text, so it isn't said twice running
    this.bevLines = stream(game.seed, 'bevLines'); // which of a kind of line she says
    this.gridAlong = null; // the van's distance to the cattle grid last frame, for its axles' rattle
    this.kidsParams = { ...DEFAULT_KIDS_PARAMS };
    this.kids = new Kids({ places: this.places, params: this.kidsParams, random: stream(game.seed, 'kids') });
    this.view = new TrafficView(game.scene, (x, z) => world.groundHeightAt(x, z), game.models.companion, (object) => {
      const restore = showHidden(object); // three.js prepares only what it would draw
      try {
        return game.renderer.compileAsync(object, game.camera, game.scene);
      } finally {
        restore();
      }
    }, (x, z) => tarmacLift(world.roads, x, z), game.roles, this.params); // everyone else's clothes for the day (npc/roles.ts, #867); `spares` from the traffic's tuning (#1827)
    this.view.eye = game.camera;
    const ready = (need: BodyAsk | { model: string, colour: number, kid: number }): boolean => this.view.ready(need);
    this.traffic.ready = this.kids.ready = ready; // what it sets off itself waits until its body is built (#1783)
    this.audio = new TrafficAudio(game.audioHub);
    this.later = []; // [{ left, run }]: things the girls say a few seconds after
    this.lastEvent = 'nothing yet';
    this.addGatePrompts();
    this.turnRound = new TurnRoundHost(game); // the fade and the put-back at the A-road's junctions and the lane's southern line (#687)
    this.road = new RollingRoadHost(game, this); // the tuner's rolling road, which comes on certain days (rollingRoadHost.ts)
    this.mover = new DeliveryHost(game, this); // the vehicle mover, bringing what you bought (deliveryHost.ts, #1347)
    this.collector = new CollectionHost(game, this, { params: this.mover.params }); // ...and taking away what you sold (collectionHost.ts, #1348)
  }

  /**
   * Builds the lane's vehicles and riders ahead of their turn (trafficView.ts): behind a card one whole thing a frame and copies, in play only
   * copies, STOCK_PLAY_MS a frame. What is not built when you click through waits for the next card, and the traffic waits for it (`ready`).
   */
  stockUp(paused: boolean): void {
    this.view.stockUp(paused ? STOCK_PAUSED : STOCK_PLAY);
  }

  gate(id: string): Gate | undefined {
    return this.gates.find((g) => g.id === id);
  }

  /** Everything that would be in the way of a gate shutting or a vehicle driving: you, the quads and the girls on foot. */
  blockers({ withYou = true }: { withYou?: boolean } = {}): XZ[] {
    const g = this.g;
    const out: XZ[] = [];
    const p = g.player.position;
    if (withYou) out.push({ x: p.x, z: p.z });
    for (const u of g.units) out.push({ x: u.quad.position.x, z: u.quad.position.z });
    for (const c of g.companions) if (c.root.parent === g.scene) out.push({ x: c.root.position.x, z: c.root.position.z });
    return out;
  }

  /**
   * A drag race on the drive holds the lane's traffic back (#616): no visitor sets out while one is being set up or run (`holdVisits`), and a visitor
   * already on the drive stops at a held point short of each end of the run (14 m behind the line, which is behind the girls' staging point, and just
   * past the run-off) until it is over.
   */
  dragHold(): { holdVisits: true, blockers: Blocker[] } | null {
    const s = this.g.world.layout.dragStrip;
    if (!s?.onDrive || !this.g.drag?.active) return null;
    return { holdVisits: true as const, blockers: [-14, s.length + s.runOff + 2].map((at) => ({ ...stripPoint(s, at, 0), hold: true })) };
  }

  /** The gates left open with nobody near (the girls' own to shut do not count, nor the road gate, which the visitors use, nor one tied back open where it belongs). */
  leftOpenGates(): Gate[] {
    const near = this.blockers();
    const r = this.mindParams.shutRadius;
    return this.gates.filter((gt) => gt.isOpen && !gt.restsOpen && gt.id !== 'road' && !(gt.id === 'grid' && this.minder.byGirl) && !near.some((b) => Math.hypot(b.x - gt.x, b.z - gt.z) < r));
  }

  /** How far from a gate's middle a girl stands to shut it (just outside its clear radius, 3 m). */
  get gateStand(): number {
    return 3.4;
  }

  /** An E prompt on each gate: open it, or shut it. */
  addGatePrompts(): void {
    const g = this.g;
    for (const gate of this.gates) {
      const wide = gate.reach ?? (gate.id === 'south' || gate.id === 'north' || gate.id === 'quarry' ? { x: 4.8, z: 1.4 } : { x: 1.4, z: gate.id === 'grid' ? 9.4 : gate.id === 'bypass' ? 4.2 : 7.8 });
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(wide.x, 2.2, wide.z), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.set(gate.x, g.world.groundHeightAt(gate.x, gate.z) + 1.1, gate.z);
      g.scene.add(proxy);
      g.interaction.add({
        target: proxy,
        isAvailable: () => !g.player.isRiding,
        prompt: () => (gate.isOpen ? 'Shut the gate' : 'Open the gate'),
        feedback: 'latch',
        interact: () => this.toggle(gate, true),
      });
    }
  }

  /** You (or the debug panel) swing a gate. Shutting is refused with something in the way. */
  toggle(gate: Gate, byYou = false): boolean {
    const p = this.g.player.position;
    const r = byYou ? gate.set(!gate.isOpen, this.blockers({ withYou: false }), { x: p.x, z: p.z }) : gate.set(!gate.isOpen, this.blockers());
    if (gate.id === 'grid' && r.ok) this.minder.taken();
    if (!r.ok) {
      this.g.hud.toast('Something is in the way of the gate', 2);
      return false;
    }
    if (byYou && !gate.isOpen) this.afterYouShut(gate);
    return true;
  }

  /** If a visitor left the big gate open and you shut it, one of the girls is pleased. */
  afterYouShut(gate: Gate): void {
    if (gate.id === 'road' && this.leftOpenBy) {
      this.leftOpenBy = false;
      this.later.push({ left: 2, run: () => this.remark('gateShutting', gate, 0.6) });
    }
  }

  /** The nearest girl who is free to say something says `key`, if she is within earshot of `at`. */
  remark(key: string, at: { x?: number, z?: number } | undefined, chance = 0.8): void {
    const g = this.g;
    let best: TrafficGirl | null = null;
    let bd = CLOSE;
    for (const c of g.companions) {
      if (!at) throw new TypeError('a remark about nowhere'); // reading where threw (the road gate, on a farm without one)
      // (an event without a place is nowhere near anyone)
      const d = Math.hypot(c.root.position.x - (at.x ?? NaN), c.root.position.z - (at.z ?? NaN));
      if (d < bd && c.availability().canRemark) {
        best = c;
        bd = d;
      }
    }
    best?.voice.say(key, { chance });
  }

  update(dt: number): void {
    const g = this.g;
    for (const gate of this.gates) gate.update(dt);
    const dark = g.daylight?.darkness ?? 0;
    const road = this.gate('road'); // the new farm's drive has no big gate: visitors drive straight in over the grid
    const blockers = this.blockers();
    const drag = this.dragHold();
    const ctx: TrafficCtx = {
      darkness: dark,
      blockers: drag ? [...blockers, ...drag.blockers] : blockers,
      swingSeconds: (road ?? this.gates[0]).state.p.swingSeconds,
      holdVisits: !!drag,
      gate: road ? { get isOpen() { return road.isOpen; }, set: (open) => road.set(open, blockers).ok } : undefined,
      watchers: this.postWatchers(),
      holdAtDoor: this.chatting || this.meet.holding,
    };
    this.traffic.day = g.farm?.day ?? null;
    for (const e of this.traffic.update(dt, ctx)) this.onEvent(e);
    this.lookAtDoor(dt);
    this.road.update(dt, ctx);
    this.mover.update(dt, ctx);
    this.collector.update(dt, ctx);
    this.turnRound.update(dt);
    const w = g.weather;
    const watchers = this.watchers();
    for (const e of this.kids.update(dt, { darkness: dark, fine: !((w?.rain ?? 0) > 0.05 || (w?.frost ?? 0) > 0.2), watchers, blockers: [] })) this.onKidsEvent(e);
    this.view.update(dt, this.traffic, dark, this.kids, [this.road.visit, this.mover.visit ?? this.collector.visit]);
    for (let i = this.later.length - 1; i >= 0; i--) {
      this.later[i].left -= dt;
      if (this.later[i].left <= 0) this.later.splice(i, 1)[0].run();
    }
    this.sound(dt); // works her engine
    this.shakePost(dt, this.traffic.visit?.kind === 'post');
  }

  sound(dt: number): void {
    const g = this.g;
    const items: TrafficItem[] = [];
    const add = (id: string | number, kind: string, d: Pick<Drive, 'x' | 'z' | 'yaw' | 'speed'>, y: number): number => items.push({ id, kind, x: d.x, y, z: d.z, vx: Math.sin(d.yaw) * d.speed, vz: Math.cos(d.yaw) * d.speed, speed: d.speed });
    for (const v of this.traffic.vehicles) add(v.id, v.kind, v.drive, g.world.groundHeightAt(v.drive.x, v.drive.z) + 0.6);
    const visit = this.traffic.visit;
    if (visit && visit.kind !== 'post') add('visit', visit.kind, visit.drive, g.world.groundHeightAt(visit.drive.x, visit.drive.z) + 0.6);
    this.postSound(dt, visit?.kind === 'post' ? visit : null);
    // The tuner's Crag on its own engine and recordings, towing the trailer (#1507): no drone.
    this.vanSound(dt, this.road.van, this.road.visit, this.road.grid, true);
    const mover = this.mover.visit ?? this.collector.visit;
    if (mover && mover.drive.speed > 0.2) add('mover', 'mover', mover.drive, g.world.groundHeightAt(mover.drive.x, mover.drive.z) + 0.6);
    const cam = g.camera.position;
    this.audio.update(items, { x: cam.x, y: cam.y, z: cam.z, vx: 0, vz: 0 });
  }

  /** The post's Crag shaken on its springs by its own engine, while it is on the farm. */
  shakePost(dt: number, here: boolean): void {
    if (here) this.vanShake.update(dt, this.van.engine);
    this.view.postShake = here ? this.vanShake.body : null;
  }

  /** The post van's engine, tyres and the grid under it (audio/vanAudio.ts), in place of the lane's drone. */
  postSound(dt: number, visit: Visit | null): void {
    if (!visit) {
      this.gridAlong = null;
      return;
    }
    // Her recorded lines, loaded while she is on the farm: never loaded, she had captions and no voice (found testing #1204).
    this.postSounds.ensure();
    this.vanSound(dt, this.van, visit, this);
  }

  /**
   * A visitor's van on the real engine (audio/vanAudio.ts): `van` its VanAudio, `visit` the visit driving it (or none), `track` where its distance to the
   * cattle grid is kept between frames (`gridAlong`), `towing` with a trailer behind.
   */
  vanSound(dt: number, van: VanAudio | null, visit: Visit | null, track: { gridAlong: number | null }, towing = false): void {
    if (!van || !visit) {
      if (track) track.gridAlong = null;
      return;
    }
    const d = visit.drive;
    const g = this.g;
    const s = this.surfaceAt(d.x, d.z);
    const rough = Math.min(1, s.dirt + (s.concrete ?? 0) + (s.stone ?? 0));
    van.update(dt, d, { x: d.x, y: g.world.groundHeightAt(d.x, d.z) + 0.6, z: d.z }, rough, towing);
    // Each axle over the drive's cattle grid rattles its bars.
    const over = this.places.over;
    const along = (over.x - d.x) * Math.sin(d.yaw) + (over.z - d.z) * Math.cos(d.yaw);
    const near = Math.hypot(over.x - d.x, over.z - d.z) < 6;
    if (near && track.gridAlong != null && axlesCrossed(track.gridAlong, along) > 0) van.grid(d.speed);
    track.gridAlong = near ? along : null;
  }

  /** Who the post's driver might wave at as she drives by: you and the girls, by name. */
  postWatchers(): Array<XZ & { id: string }> {
    const g = this.g;
    const p = g.player.position;
    const out = [{ id: 'you', x: p.x, z: p.z }];
    for (const c of g.companions) out.push({ id: c.character.id, x: c.root.position.x, z: c.root.position.z });
    return out;
  }

  /** Bev says a line of this kind (not the one she said last), in her recorded voice from where she is, with the words on screen. Returns its seconds. */
  bevSay(kind: string): number {
    const lines: Record<string, { cooldown: number, lines: string[] } | undefined> = POSTIE_VOICE.lines;
    const set = lines[kind];
    const visit = this.traffic.visit;
    if (!set || visit?.kind !== 'post') return 0;
    const now = this.traffic.clock;
    if (now - (this.bevSaid.get(kind) ?? -Infinity) < set.cooldown) return 0;
    const options = set.lines.length > 1 ? set.lines.filter((l) => l !== this.bevLast.get(kind)) : set.lines;
    const text = options[Math.floor(this.bevLines() * options.length)];
    this.bevSaid.set(kind, now);
    this.bevLast.set(kind, text);
    const d = visit.driver;
    const seconds = this.postSounds.say(text, { x: d.x, y: this.g.world.groundHeightAt(d.x, d.z) + 1.55, z: d.z }, 1, { rolloff: 1 }) || 3; // not recorded yet: the words alone
    this.g.hud.caption(`${POSTIE.name}: ${text}`, seconds);
    this.lastBev = text;
    return seconds;
  }

  /** All the while Bev is at the barn door she looks for someone to have her word with (npc/meetPost.ts, #1557); once she has turned back to her cab, she doesn't. */
  lookAtDoor(dt: number): void {
    const visit = this.traffic.visit;
    if (this.meet.door && (visit?.kind !== 'post' || (this.meet.waited !== null && visit.current?.type !== 'wait'))) this.meet.end();
    const who = this.meet.update(dt, this.chatting);
    if (who) this.wordAtDoor(who, this.places.door);
  }

  /**
   * A word at the barn door with Jess (the running joke, a step a day), Amy or you, whichever `meet` says is there and free. She stays at the door while it
   * goes on (`holdAtDoor`).
   */
  wordAtDoor(who: WordWith, at: XZ): void {
    const g = this.g;
    const done = (after: number): number => this.later.push({ left: after, run: () => (this.chatting = false) });
    this.chatting = true;
    if (who !== 'jess') {
      done(this.bevSay(who === 'amy' ? 'greetAmy' : 'greetYou') + 0.5);
      return;
    }
    const jess = g.companions.find((c) => c.character.id === 'jess');
    if (!jess) throw new TypeError('Jess is not here'); // (she was picked)
    g.notice('traffic', { x: at.x, y: g.world.groundHeightAt(at.x, at.z) + 1.5, z: at.z }, { key: 'visitor', strength: 1 }); // she turns to look
    const { step, again } = tellJoke(this.joke, g.farm?.day ?? 0);
    this.lastEvent = again ? 'Bev had a word with Jess (no news since this morning)' : `Bev and Jess: the wellies, step ${step + 1}`;
    if (again) {
      done(this.bevSay('jokeAgain') + 0.5);
      return;
    }
    const said = jess.voice.say(`postJoke${step}`, { force: true });
    const first = said ? Math.max(1.5, jess.voice.lastSeconds || 2.5) : 0;
    this.later.push({ left: first + 0.4, run: () => done(this.bevSay(`joke${step}`) + 0.6) });
  }

  /** What the farm keeps of the post: the running joke with Jess (farm/farmSave.ts). */
  postSave(): { joke: Joke } {
    return { joke: { ...this.joke } };
  }

  restorePost(saved: unknown): void {
    this.joke = validJoke(saved && typeof saved === 'object' && 'joke' in saved ? saved.joke : undefined);
  }

  onEvent(e: TrafficEvent): void {
    const g = this.g;
    const places = this.places;
    const at = (x: number, z: number): { x: number, y: number, z: number } => ({ x, y: g.world.groundHeightAt(x, z) + 1, z });
    if (this.onPostEvent(e)) return;
    if (e.type === 'pass') {
      if (!('vehicle' in e)) throw new TypeError('a pass without its vehicle'); // reading its drive threw
      const d = e.vehicle.drive;
      this.lastEvent = `a ${e.vehicle.kind} went by`;
      g.notice('traffic', at(d.x, d.z), { key: 'lane', strength: 0.5 });
    } else if (e.type === 'visit') {
      if (!('visit' in e)) throw new TypeError('a visit without its visitor'); // reading its kind threw
      this.lastEvent = `${e.visit.kind} is coming`;
    } else if (e.type === 'arrived') {
      const v = this.traffic.visit;
      this.lastEvent = `${v?.kind} arrived at the barn`;
      if (v?.kind === 'post') this.meet.start(places.door, meetSpot(v.drive, places.door, this.postParams.meetAhead)); // Jess may come over (npc/meetPost.ts, #1557)
      // (an arrival always says where)
      g.notice('traffic', at(e.x ?? NaN, e.z ?? NaN), { key: 'visitor', strength: 1 });
      this.remark(v?.kind === 'post' ? 'postVan' : 'neighbourCalls', e, 0.9);
    } else if (e.type === 'parcel') {
      this.view.addParcel(places.parcel.x, places.parcel.z, 0.4);
      if (g.spares.deliver()) g.hud.toast('The post has left your parts at the barn door');
      this.lastEvent = 'the post left a parcel at the barn';
      this.later.push({ left: 7, run: () => this.remark('parcelLeft', e, 0.7) });
    } else if (e.type === 'chat') {
      this.lastEvent = 'a neighbour is stood about at the barn';
      g.notice('traffic', at(e.x ?? NaN, e.z ?? NaN), { key: 'visitor', strength: 1 });
    } else if (e.type === 'leftOpen') {
      this.leftOpenBy = true;
      this.lastEvent = 'the visitor left the big gate open';
      this.later.push({ left: 4, run: () => this.remark('gateLeftOpen', this.gate('road'), 0.8) });
    } else if (e.type === 'honk') {
      const p = g.player.position;
      if (Math.hypot(p.x - (e.x ?? NaN), p.z - (e.z ?? NaN)) < 25) g.hud.toast('Someone is waiting to get past', 2);
    } else if (e.type === 'visitEnded') {
      this.lastEvent = 'the visitor has gone';
    }
  }

  /** The post's own events (#122): its sounds, her wave and the word at the door. True if it was one of them. */
  onPostEvent(e: TrafficEvent): boolean {
    const visit = e.type === 'visit' || e.type === 'visitEnded' ? ('visit' in e ? e.visit : undefined) : this.traffic.visit;
    if (visit?.kind !== 'post') return false;
    const g = this.g;
    if (e.type === 'visit') {
      this.van.arrive();
      this.view.dressPostie({ temperature: g.weather?.temperature ?? 12, rain: g.weather?.rain ?? 0 });
      this.lastEvent = 'the post van is coming';
      return true;
    }
    if (e.type === 'arrived') {
      this.van.play('handbrakeOn'); // and the engine left running while she is at the door, as a postie does (found testing #1204)
      return false; // and the girls remark on it, as on any visitor's
    }
    if (e.type && ['doorOpen', 'doorShut', 'backOpen', 'backShut'].includes(e.type)) {
      this.van.play(e.type);
      return true;
    }
    if (e.type === 'parcel') {
      // Put down where her hands were: a little ahead of her at the barn door, square to her.
      const d = visit.driver;
      this.view.addParcel((e.x ?? NaN) + Math.sin(d.heading) * SET_AHEAD, (e.z ?? NaN) + Math.cos(d.heading) * SET_AHEAD, d.heading);
      if (g.spares.deliver()) g.hud.toast('The post has left your parts at the barn door');
      this.lastEvent = 'Bev left a parcel at the barn door';
      this.later.push({ left: 7, run: () => this.remark('parcelLeft', e, 0.7) });
      return true;
    }
    if (e.type === 'takeParcel') {
      this.lastEvent = 'Bev has the parcel out of the back';
      return true;
    }
    if (e.type === 'atDoor') {
      this.meet.reached();
      return true;
    }
    if (e.type === 'started') {
      this.later.push({ left: 0.8, run: () => this.van.play('handbrakeOff') }); // it was left running
      return true;
    }
    if (e.type === 'wave') {
      this.lastEvent = `Bev waved at ${e.at}`;
      const girl = g.companions.find((c) => 'at' in e && c.character.id === e.at);
      if (girl) this.later.push({ left: 0.6, run: () => girl.availability().canRemark && girl.voice.say('postWave', { chance: 0.8 }) });
      return true;
    }
    if (e.type === 'visitEnded') this.van.leave();
    return false;
  }

  /** Who the kids would stop for: you, and each girl wherever she is (on foot or on a quad). */
  watchers(): XZ[] {
    const g = this.g;
    const p = g.player.position;
    const out = [{ x: p.x, z: p.z }];
    const pos = new THREE.Vector3();
    for (const c of g.companions) {
      c.root.getWorldPosition(pos);
      out.push({ x: pos.x, z: pos.z });
    }
    return out;
  }

  /** The kids on the lane: the girls notice them, and a girl near enough says something. */
  onKidsEvent(e: KidsEvent): void {
    const g = this.g;
    const x = e.x ?? NaN; // (the kids' events say where)
    const z = e.z ?? NaN;
    const at = { x, y: g.world.groundHeightAt(x, z) + 1, z };
    if (e.type === 'kidsPass') {
      this.lastEvent = 'kids rode by on the lane';
      g.notice('kids', at, { key: 'kids', strength: 0.5 });
      this.remark('kidsPass', at, 0.5);
    } else if (e.type === 'kidsWatch') {
      this.lastEvent = 'kids stopped at the gate to watch';
      g.notice('kids', at, { key: 'kids', strength: 1 });
      this.remark('kidsWatch', at, 0.9);
    } else if (e.type === 'kidsLeave') {
      this.lastEvent = 'the kids rode on';
      this.later.push({ left: 3, run: () => this.remark('kidsLeave', at, 0.5) });
    }
  }

  /** Whether kids are stopped at the gate watching now (the girls are keener on showing off: npc/chooser weights in game.ts). */
  get kidsWatching(): boolean {
    return this.kids.watching;
  }

  /** A girl has just chosen `key`: if it shows off and kids are watching, she says so. */
  girlChose(girl: TrafficGirl, key: string): void {
    if (this.kids.watching && SHOWY_OFFERS.includes(key)) girl.voice.say('kidsShowOff', { chance: 0.7 });
  }

  // Debug panel and console --------------------------------------------------

  debugPass(kind?: string): boolean {
    this.traffic.spawnPass(kind);
    return true;
  }

  /** Sets a vehicle off round Back Lane (the new farm's), from either end; false on a farm without it. */
  debugBackLane(kind?: string, dir?: number): boolean {
    const v = this.traffic.spawnBackLane(kind, dir);
    if (v) this.lastEvent = `a ${v.kind} is on Back Lane`;
    return !!v;
  }

  /** Sets a vehicle off down the A-road (the new farm's), from either end; false on a farm without it. */
  debugARoad(kind?: string, dir?: number): boolean {
    const v = this.traffic.spawnARoad(kind, dir);
    if (v) this.lastEvent = `a ${v.kind} is on the A-road`;
    return !!v;
  }

  debugVisit(kind?: string, leaveOpen?: boolean, opts?: { parked?: boolean, waitReady?: boolean }): boolean {
    const v = this.traffic.startVisit(kind, leaveOpen, opts);
    if (v) {
      this.lastEvent = `${v.kind} is coming`;
      if (v.kind === 'post') this.onPostEvent({ type: 'visit', visit: v });
    }
    return !!v;
  }

  /** The post's driver and the joke, for the panel and the console. */
  describePost(): string {
    const v = this.traffic.visit;
    const doing = v?.kind === 'post' ? v.driver.action?.kind ?? (v.driver.walking ? 'walking' : v.current?.type ?? 'driving') : 'not here';
    const wears = this.view.rigs.post?.figure.wears?.join(', ') ?? 'not dressed yet';
    return `${POSTIE.name}: ${doing}; wears ${wears}; ${this.meet.describe()}; the wellies joke at step ${this.joke.step + 1} of 8, told ${this.joke.told} times${this.lastBev ? `; last said "${this.lastBev}"` : ''}`;
  }

  debugKids(count?: number): boolean {
    const k = this.kids.start(count);
    if (k) this.lastEvent = 'kids are on the lane';
    return !!k;
  }

  describe(): string {
    const t = this.traffic;
    const v = t.visit;
    const lane = t.vehicles.filter((x) => !x.backLane && !x.aRoad).map((x) => x.kind).join(', ') || 'empty';
    const back = [...t.vehicles.filter((x) => x.backLane).map((x) => x.kind), ...t.backHeld.map((x) => `${x.kind} waiting to come on`)];
    const backLane = t.backRoad ? `; Back Lane ${back.join(', ') || 'empty'}` : '';
    const aRoad = t.aRoad ? `; A-road ${t.vehicles.filter((x) => x.aRoad).length} vehicles` : '';
    const step = v?.current ? v.current.type : '';
    return `lane ${lane}${backLane}${aRoad}${this.kids.group ? `; kids ${this.kids.group.phase}` : ''}; ${v ? `${v.kind} visit (${step})` : 'no visitor'}; last: ${this.lastEvent}`;
  }
}

export { LANE_KINDS, VISITOR_KINDS };

// On the feature list (src/features.ts, #1885): the lane's traffic, the visitors and the two gates.
export const trafficFeature = defineFeature({
  name: 'updateTraffic',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: [
    'RAPIER', 'audioHub', 'camera', 'coats', 'companions', 'daylight', 'drag', 'farm', 'farmSeed', 'hud', 'interaction', 'jumpers', 'looksAhead', 'market',
    'models', 'notice', 'physics', 'player', 'refreshMarketViews', 'renderer', 'roles', 'scene', 'seed', 'spares', 'specsById', 'units',
    'updateSmokeScale', 'weather', 'world',
  ],
  field: 'trafficHost',
  tuning: (host) => [
    tuningGroup(TUNE.world, 'Traffic', host.params, TRAFFIC_PARAM_RANGES),
    tuningGroup(TUNE.world, 'Gates', host.g.world.props.gateParams, GATE_PARAM_RANGES),
    tuningGroup(TUNE.world, 'Girls and the grid gate', host.mindParams, GATE_MIND_RANGES),
    tuningGroup(TUNE.world, 'Post', host.postParams, POST_PARAM_RANGES),
    tuningGroup(TUNE.world, 'Van sound', host.vanSoundParams, VAN_SOUND_RANGES),
    tuningGroup(TUNE.world, 'Kids on the lane', host.kidsParams, KIDS_PARAM_RANGES),
  ],
  setup: (game: object): TrafficHost => {
    if (!isTrafficGame(game)) throw new Error('updateTraffic needs the world, the sound, the interactions, the scene, the girls and the vehicles');
    return new TrafficHost(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
