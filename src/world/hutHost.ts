// The shepherd's hut in the running game: the stove you light and keep going, the kettle you pour a mug of tea from, and the girls' stays in it.
// The behaviour is hut.js's `Stove` and npc/hutStay.ts's `HutStay`; the look is hutBuild.ts and hutView.ts. game.ts builds this and calls
// update() inside the frame guard. The debug panel and the console use the debug* methods.

import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { stream } from '../core/random.ts';
import { Stove, DEFAULT_HUT_PARAMS, HUT_PARAM_RANGES, HUT_INSIDE } from './hut.ts';
import { HutView } from './hutView.ts';
import { HutDoor, wantsShut } from './hutDoor.ts';
import { HutAudio } from '../audio/hutAudio.ts';
import { HutStay, HUT_STAY_PARAM_RANGES, coldness, type HutEvent } from '../npc/hutStay.ts';
import { seatFor } from '../npc/sitSpots.ts';
import { hasAll } from '../core/lateGame.ts';
import type { HutShape, HutParams } from './hut.ts';
import type { BuiltHut } from './hutBuild.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import type { HoldSound } from '../audio/holdSounds.ts';
import { needs } from '../core/needs.ts';

/** A girl, as the hut sees her. */
interface HutGirl {
  name: string;
  character: { id: string };
  root: { position: THREE.Vector3 };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean };
  isResting?: boolean;
  restPhase?: string | null;
  restSpot?: unknown;
  hold(why: string, what: string): void;
  release(why: string): void;
  goRest(spot: HutSpot, o: { stay: number }): boolean;
  leaveRest(): void;
}
/** A place on the bunk, a girl's rest spot: kept as one object, as her rest spot is compared by identity. */
interface HutSpot {
  id: string; kind: string; x: number; z: number; yaw: number; seat: ReturnType<typeof seatFor>; surface: string; stand: { x: number, z: number };
  via: HutShape['stepsWay']; climbSeconds: number;
}
/** Something you use in the hut (interaction/interaction.js). */
interface HutUse {
  target: THREE.Object3D; priority?: number; isAvailable: () => boolean; prompt: () => string | object; feedback: string | (() => string);
  interact: () => unknown; hold?: (dt: number) => boolean; holdSound?: HoldSound;
}
/** What the stay does next: she goes up, says a line, lights it, stokes it or gets up (npc/hutStay.ts). */
type StayEvent = HutEvent & { seat?: number, how?: string };

/** The game, as the hut reads it. */
interface HutGame {
  seed: number;
  world: { hutShape: HutShape | null, props: { hut?: BuiltHut | null }, heightAt(x: number, z: number): number, groundHeightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  audioHub: SoundHub;
  interaction: { add(o: HutUse): void };
  player: { isRiding: boolean, position: THREE.Vector3 };
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(id: string): void };
  favour: { add(id: string, n: number): void, mood(id: string): string };
  companions: HutGirl[];
  handsFull: boolean;
  weather: { rain: number, temperature: number };
  wind: { x: number, z: number };
  daylight?: { darkness: number } | null;
  mindsHost?: { waitingAtFoot(c: HutGirl): boolean } | null;
}
const isHutGame = (g: object): g is HutGame =>
  hasAll(g, ['world', 'scene', 'audioHub', 'interaction', 'player', 'hud', 'achievements', 'favour', 'companions', 'handsFull', 'weather', 'wind']);

const POUR_SOUND_EVERY = 0.4; // seconds between slices of the pouring sound

export class HutHost {
  declare g: HutGame;
  declare shape: HutShape | null;
  declare props: BuiltHut | null | undefined;
  declare active: boolean;
  declare params: HutParams;
  declare stove: Stove;
  declare stay: HutStay;
  declare door: HutDoor;
  declare shutWhenEmpty: boolean;
  declare spots: HutSpot[];
  declare pouring: boolean;
  declare pourSound: number;
  declare view: HutView;
  declare audio: HutAudio;
  declare stovePos: THREE.Vector3;

  constructor(game: object) {
    if (!isHutGame(game)) throw new Error('the hut needs the world, the girls and the interaction');
    this.g = game;
    this.shape = game.world.hutShape;
    this.props = game.world.props.hut;
    this.active = !!this.shape && !!this.props;
    this.params = { ...DEFAULT_HUT_PARAMS };
    this.stove = new Stove(this.params);
    this.stay = new HutStay();
    this.door = new HutDoor(this.params);
    this.shutWhenEmpty = false; // a girl has left: she shuts the door behind her once she is clear of it, if it is wet or dark
    this.spots = [];
    this.pouring = false; // E was held at the kettle this frame
    this.pourSound = 0;
    const shape = this.shape;
    const props = this.props;
    if (!shape || !props) return; // (`active` is false)
    const ground = props.parts.ground;
    this.view = new HutView({ scene: game.scene, shape, parts: props.parts, heightAt: (x: number, z: number) => game.world.heightAt(x, z), groundAt: (x: number, z: number) => game.world.groundHeightAt(x, z), params: this.params, random: stream(game.seed, 'hutSmoke') });
    this.audio = new HutAudio(game.audioHub, stream(game.seed, 'hutSound'));
    this.stovePos = new THREE.Vector3(shape.stove.x, ground + shape.floor + 0.5, shape.stove.z);
    // Rest spots for the bunk's two places: stable objects, since a girl's restSpot is compared by identity. She climbs the steps and goes in the
    // door by the `via` points (companionResting.js, npc/restPath.ts), and sits with her hips on the bunk's edge.
    this.spots = shape.seatPoints.map((s, i) => ({
      id: `hut${i}`,
      kind: 'hut',
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      seat: seatFor('bunk', shape.floor),
      surface: 'bunk',
      stand: { x: shape.footOfSteps.x, z: shape.footOfSteps.z },
      via: shape.stepsWay,
      climbSeconds: 6,
    }));
    this.addInteractions();
    this.applyDoor();
  }

  /** An invisible box at a point in the hut's frame, to look at. */
  proxy(lx: number, lz: number, y0: number, w: number, h: number, d: number): THREE.Mesh {
    const p = this.frame().toWorld(lx, lz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    m.position.set(p.x, this.built().parts.ground + y0 + h / 2, p.z);
    m.rotation.y = this.frame().yaw;
    this.g.scene.add(m);
    return m;
  }

  addInteractions(): void {
    const g = this.g;
    const shape = this.frame();
    const st = HUT_INSIDE.stove;
    g.interaction.add({
      target: this.proxy(st.x, st.z, shape.floor, 0.7, 0.9, 0.6),
      isAvailable: () => !g.player.isRiding && !!this.stove.action,
      prompt: () => (this.stove.action === 'light' ? 'Light the stove' : 'Put a log on the stove'),
      feedback: () => (this.stove.action === 'light' ? 'own' : 'putDown'), // lighting has its own whump and the glow in the door
      interact: () => (this.stove.action === 'light' ? this.light('you') : this.stoke()),
    });
    const k = HUT_INSIDE.kettle;
    g.interaction.add({
      target: this.proxy(k.x + 0.05, k.z + 0.03, shape.floor + 0.55, 0.42, 0.34, 0.42),
      isAvailable: () => !g.player.isRiding,
      prompt: () => this.kettlePrompt(),
      feedback: 'hold',
      interact: () => {},
      hold: (dt: number) => this.pour(dt),
      holdSound: 'own', // the kettle's own splash (audio/hutAudio.ts)
    });
    // The doorway: ask the nearest free girl up to sit with you, when the stove has nothing for you to do.
    g.interaction.add({
      target: this.proxy(0, shape.halfLength + 0.4, 0, 1.4, 2.2, 1.4),
      isAvailable: () => !g.player.isRiding && !!this.hutGirl(),
      prompt: () => `Sit in the hut with ${askable(this.hutGirl()).name}`,
      feedback: 'own', // she says yes and walks off
      interact: () => this.ask(this.hutGirl()),
    });
    // The door: the half-stable leaves swing and the doorway is blocked while it is shut. It wins over the doorway's ask below, which shares its space (added after it).
    g.interaction.add({
      target: this.proxy(0, shape.halfLength + 0.02, shape.floor, HUT_INSIDE.doorHalf * 2 + 0.1, 1.75, 0.3),
      priority: 1,
      isAvailable: () => !g.player.isRiding,
      prompt: () => (this.door.isOpen ? 'Shut the door' : 'Open the door'),
      feedback: 'latch',
      interact: () => this.operateDoor(!this.door.isOpen, 'you'),
    });
  }

  /** Opens or shuts the door with a click of the latch. Returns whether it moved. */
  operateDoor(open: boolean, by: string): boolean {
    if (!this.door.setOpen(open)) return false;
    if (by !== 'you') this.audio.latch(this.doorPos());
    if (by === 'her') this.shutWhenEmpty = false;
    return true;
  }

  doorPos(): { x: number, y: number, z: number } {
    const shape = this.frame();
    const p = shape.toWorld(0, shape.halfLength);
    return { x: p.x, y: this.built().parts.ground + shape.floor + 1, z: p.z };
  }

  /** Puts the leaves and the doorway's collider where the door is now. */
  applyDoor(): void {
    const parts = this.built().parts;
    if (parts.topLeaf?.rotation) parts.topLeaf.rotation.y = this.door.angle;
    if (parts.lowerLeaf?.rotation) parts.lowerLeaf.rotation.y = this.door.angle;
    parts.doorCollider?.setEnabled?.(this.door.blocking);
  }

  /** Whether anyone is in or at the hut's doorway, for a girl to shut it behind her. */
  doorwayBusy(): boolean {
    const d = this.doorPos();
    return this.g.companions.some((c) => this.inside(c.root.position.x, c.root.position.z) || Math.hypot(c.root.position.x - d.x, c.root.position.z - d.z) < 2.2);
  }

  kettlePrompt(): { text: string } | { action: string, hold: boolean } {
    const s = this.stove;
    if (!s.burning && !s.boiled) return { text: 'The kettle is cold: light the stove first' };
    if (!s.boiled) return { text: 'The kettle is coming up to the boil' };
    if (this.g.handsFull) return { text: 'Put down what you are holding to pour a mug of tea' };
    return { action: 'Pour a mug of tea', hold: true };
  }

  /** Holding E at the kettle. Returns whether something is happening. */
  pour(dt: number): boolean {
    if (this.g.handsFull) return false;
    const r = this.stove.pouring(dt);
    if (!r) return false;
    this.pouring = true;
    this.view.setPour(this.stove.pour / this.params.pourSeconds);
    this.pourSound -= dt;
    if (this.pourSound <= 0) {
      this.pourSound = POUR_SOUND_EVERY;
      this.audio.pour(this.stovePos);
    }
    if (r === 'done') {
      this.view.setPour(0);
      this.haveTea();
    }
    return true;
  }

  /** The mug is poured and drunk: a toast, the bucket list, and any girl sat in the hut asks whether there is one for her. */
  haveTea(): void {
    const g = this.g;
    g.hud.toast('A mug of tea: hot, sweet and stewed. Just the thing', 3);
    g.achievements.note('hutTea');
    this.stay.noteTea();
    const seated = g.companions.find((c) => c.isResting && c.restPhase === 'sat' && this.spots.some((s) => s === c.restSpot));
    seated?.voice.say('hutTea', { force: true });
  }

  light(by: string): boolean {
    if (!this.stove.light()) return false;
    this.audio.light(this.stovePos);
    // Yours needs no toast: the whump and the glow in the door show it caught. Hers may be out of sight.
    if (by === 'you') this.g.achievements.note('hutLit');
    else this.g.hud.toast('She lights the stove', 2.4);
    return true;
  }

  stoke(): boolean {
    return this.stove.stoke(); // the log going in has the put-down cue and the fire picking up: no toast
  }

  /** The girl you'd ask up: the nearest free one close enough, with a bunk place free. */
  hutGirl(): HutGirl | null {
    const g = this.g;
    if (!this.stay.seatsLeft(this.spots.length).length) return null;
    const near = g.companions
      .filter((c) => !this.stay.sessions.has(c.character.id) && c.root.position.distanceTo(g.player.position) <= this.stay.p.askRange)
      .filter((c) => c.availability({ asked: true }).free)
      .sort((a, b) => a.root.position.distanceTo(g.player.position) - b.root.position.distanceTo(g.player.position));
    return near[0] ?? null;
  }

  ask(girl: HutGirl | null = this.hutGirl()): boolean {
    if (!girl) return false;
    const e = this.stay.begin(girl.character.id, 'asked', this.stay.seatsLeft(this.spots.length));
    if (!e) return false;
    this.handleEvent(e);
    return true;
  }

  /** What the girls' stay needs to know to suggest it: the weather and how far each girl is from the hut. */
  stayContext(): Parameters<HutStay['offers']>[0] {
    const g = this.g;
    const s = this.frame();
    return {
      seats: this.stay.seatsLeft(this.spots.length).length,
      rain: g.weather.rain,
      cold: coldness(g.weather.temperature),
      darkness: g.daylight?.darkness ?? 0,
      stoveWarm: this.stove.warm,
      girls: g.companions.map((c) => ({ id: c.character.id, free: c.availability().free, distance: g.mindsHost?.waitingAtFoot(c) ? 0 : Math.hypot(c.root.position.x - s.x, c.root.position.z - s.z) })),
    };
  }

  /** Offers for the chooser (game.ts adds them to the girls' choices). */
  offers(): ReturnType<HutStay['offers']> {
    return this.active ? this.stay.offers(this.stayContext()) : [];
  }

  take(offer: { girl: string }): void {
    this.handleEvent(this.stay.take(offer, this.stay.seatsLeft(this.spots.length)));
  }

  /** Acts on the stay: she goes up the steps, speaks, lights the stove, puts a log on, gets up. */
  handleEvent(e: StayEvent | null): void {
    if (!e) return;
    const g = this.g;
    const c = g.companions.find((o) => o.character.id === e.girl);
    if (!c) return this.stay.cancel(e.girl);
    if (e.type === 'go') {
      this.operateDoor(true, 'her');
      c.hold('hut', "sitting in the shepherd's hut");
      c.voice.say(e.how === 'offer' ? 'hutOffer' : 'hutYes', { force: true });
      if (!c.goRest(needs(e.seat === undefined ? undefined : this.spots[e.seat], 'her seat in the hut'), { stay: Infinity })) { // a go always has one (npc/hutStay.ts begin)
        c.release('hut');
        this.stay.cancel(e.girl);
      }
    } else if (e.type === 'say' && e.line !== undefined) { // (a line always comes with its words)
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'light') {
      this.light('her');
    } else if (e.type === 'stoke') {
      this.stoke();
    } else if (e.type === 'end') {
      this.operateDoor(true, 'her'); // shut with her inside, she opens it to go out
      this.shutWhenEmpty = true;
      c.release('hut');
      if (c.isResting) c.leaveRest();
      if (e.why === 'done') {
        const p = this.stay.p;
        g.favour.add(e.girl, p.favour + (g.favour.mood(e.girl) === 'favoured' ? p.romanceFavour : 0) + (e.teaWith ? p.teaFavour : 0));
        g.achievements.note('hutSat');
      }
    }
  }

  /** Whether (x, z) is inside the hut's walls: out of the weather and in its warmth when the stove is going. */
  inside(x: number, z: number): boolean {
    return this.active && this.frame().inside(x, z, 0.05);
  }

  /** Whether a girl standing at (x, z) is warmed by the stove. */
  warmsAt(x: number, z: number): boolean {
    if (!this.active) return false;
    if (!this.door.isOpen && !this.inside(x, z)) return false; // the heat comes out of the open top of the door
    const stove = this.frame().stove;
    return this.stove.warms(this.inside(x, z), Math.hypot(x - stove.x, z - stove.z));
  }

  /** The hut, every frame: the stove burns and draws itself, you may let go of the kettle, and the girls' stays go on. */
  update(dt: number): void {
    if (!this.active) return;
    const g = this.g;
    const w = g.weather;
    const s = this.frame();
    if (!this.pouring) {
      this.stove.stopPouring();
      this.view.setPour(0);
    }
    this.pouring = false;
    for (const e of this.stove.update(dt)) {
      if (e.type === 'out' && Math.hypot(g.player.position.x - s.x, g.player.position.z - s.z) < 40) g.hud.toast('The stove has burnt out', 3);
    }
    if (this.shutWhenEmpty && !this.doorwayBusy()) {
      this.shutWhenEmpty = false;
      if (wantsShut({ rain: w.rain, darkness: g.daylight?.darkness ?? 0 }, this.params)) this.operateDoor(false, 'her');
    }
    this.door.update(dt);
    this.applyDoor();
    this.view.update(dt, this.stove, { wind: g.wind, darkness: g.daylight?.darkness ?? 0 });
    if (this.stove.glowing) this.audio.crackle(dt, this.stovePos, this.stove.heat);
    const girls: Parameters<HutStay['update']>[1]['girls'] = {};
    for (const c of g.companions) {
      const id = c.character.id;
      if (!this.stay.sessions.has(id)) continue;
      const seat = this.stay.seatOf(id);
      girls[id] = {
        free: c.availability({ asked: true, mine: 'hut' }).free,
        seated: !!c.isResting && c.restPhase === 'sat' && seat !== null && c.restSpot === this.spots[seat], // (a girl with a stay has a seat)
        youNear: Math.hypot(c.root.position.x - g.player.position.x, c.root.position.z - g.player.position.z) < this.stay.p.youRange,
        favoured: g.favour.mood(id) === 'favoured',
      };
    }
    const events = this.stay.update(dt, {
      rain: w.rain,
      cold: coldness(w.temperature),
      darkness: g.daylight?.darkness ?? 0,
      burning: this.stove.burning,
      fuel: this.stove.fuel,
      canStoke: this.stove.canStoke,
      girls,
    });
    for (const e of events) this.handleEvent(e);
  }

  debugLight(): void {
    if (!this.active) return;
    if (!this.stove.burning) this.stove.light();
    this.stove.heat = 1;
    this.stove.kettle = 1;
  }

  debugDoor(open: boolean): void {
    if (this.active) this.operateDoor(open, 'her');
  }

  debugPutOut(): void {
    this.stove.reset();
  }

  describe(): string {
    const s = this.stove;
    return `${s.burning ? `burning, ${Math.round(s.fuel)} s of fuel` : s.glowing ? 'glowing' : 'cold'}, ${Math.round(s.heat * 100)}% hot, kettle ${s.boiled ? 'boiled' : `${Math.round(s.kettle * 100)}%`}, door ${this.door.isOpen ? 'open' : 'shut'}`;
  }

  /** The hut's frame: only an active host is asked, so one with none throws, as reading it did. */
  frame(): HutShape {
    if (!this.shape) throw new TypeError('the farm has no shepherd\'s hut');
    return this.shape;
  }

  /** The hut as built, likewise. */
  built(): BuiltHut {
    if (!this.props) throw new TypeError('the shepherd\'s hut was not built');
    return this.props;
  }
}

/** The girl you'd ask up, there whenever the doorway's prompt is shown (its `isAvailable`); none throws, as reading her name did. */
function askable(girl: HutGirl | null): HutGirl {
  if (!girl) throw new TypeError('no girl to ask up to the hut');
  return girl;
}

// On the feature list (src/features.ts, #1885): the shepherd's hut on the hill, its stove, its kettle and the girls' stays.
export const hutFeature = defineFeature({
  name: 'updateHut',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  needs: [
    'achievements', 'audioHub', 'companions', 'daylight', 'favour', 'handsFull', 'hud', 'interaction', 'mindsHost', 'player', 'scene',
    'seed', 'weather', 'wind', 'world',
  ],
  field: 'hutHost',
  tuning: (host) => [tuningGroup(TUNE.world, 'Hut stove', host.params, HUT_PARAM_RANGES), tuningGroup(TUNE.girlsMoving, 'Staying in the hut', host.stay.p, HUT_STAY_PARAM_RANGES)],
  setup: (game: object): HutHost => new HutHost(game),
  update: (host, frame) => host.update(frame.dt),
});
