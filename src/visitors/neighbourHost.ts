// The neighbour in the running game: her rig stood in her yard (the girls' model, older and greyer, dressed each day from her role: npc/roles.ts), her own recorded voice,
// the house's windows glowing after dark, and what the girls make of her farm. The behaviour is world/neighbourFarm.ts's `Neighbour`;
// game.ts builds this and calls update() inside the frame guard. The debug panel and the console use the debug* methods.

import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { stream } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { Neighbour, DEFAULT_NEIGHBOUR_PARAMS, NEIGHBOUR_PARAM_RANGES, neighbourGate } from '../world/neighbourFarm.ts';
import { NEIGHBOUR_VOICE } from '../npc/neighbourLines.ts';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, isOutfit } from '../npc/outfit.ts';
import { neighbourOutfit, NEIGHBOUR_HEIGHT } from '../world/neighbourLook.ts';
import { CompanionSounds } from '../audio/companionAudio.ts';
import { DairyAudio } from '../audio/dairyAudio.ts';
import { DEFAULT_DAIRY_SOUND_PARAMS, DAIRY_SOUND_PARAM_RANGES, DAIRY_SOUNDS, DAIRY_SOUND_NAMES, dairySpots, dairyPlan, buildingAt, outsideYard, describeDairy } from '../world/dairySound.ts';
import type { DairyPlan, DairyShape, DairySoundParams, DairySpot } from '../world/dairySound.ts';
import type { NeighbourEvent, NeighbourFarmData, NeighbourTarget } from '../world/neighbourFarm.ts';
import type { VoiceHub } from '../audio/companionAudio.ts';

/** Her outfit as the roles dress her (npc/roles.ts): its colours and style, and what else the role keeps on it. */
type RoleOutfit = Record<string, unknown> & { colors?: Record<string, string | null>, style?: object };

/** What the roles hand back: her outfit and what she has on, in words. */
interface Dressed { outfit: RoleOutfit, wears: string[] }

type XZ = { x: number, z: number };

/** Her lines by kind, as `say` looks one up by name. */
const LINES: Partial<Record<string, { cooldown: number, lines: string[] }>> = NEIGHBOUR_VOICE.lines;
/** Her yard's sounds by name, as the console names one. */
const SOUNDS: Partial<Record<string, { kind: string }>> = DAIRY_SOUNDS;

/** Her yard's shape, as she and its sounds read it: where she stands, and its buildings. */
type NeighbourShape = DairyShape & { stand: XZ & { yaw: number } };

/** Her farm's set piece (neighbourFarmProps.ts), as she reads it: its group, the windows' glow and the vehicles parked in the yard. */
interface NeighbourProps {
  group: THREE.Object3D;
  setNight(darkness: number, indoors: boolean): void;
  setAway(kind: string, away: boolean): void;
}

/** The traffic's host, as she reads it: whether the visit at the farm is her, and the girls' remarks about her. */
interface NeighbourTraffic {
  traffic?: { visit?: { kind?: string } | null } | null;
  remark(kind: string, near: XZ, chance: number): void;
  later: Array<{ left: number, run: () => void }>;
}

/** The game, as the neighbour reads it. */
interface NeighbourGame {
  audioHub: VoiceHub & { listenerPosition?: XZ | null };
  camera: { position: XZ };
  companions: Array<{ root: THREE.Object3D }>;
  daylight: { darkness?: number, hour: number };
  hud: { caption(text: string, seconds: number): void };
  models: { companion?: CharacterModel | null };
  notice(kind: string, at: { x: number, y: number, z: number }, o: { key: string, strength?: number }): void;
  player: { position: XZ, isRiding: boolean, moveTo(at: { x: number, y: number, z: number }): void };
  roles: { dress(id: string, o: { base: RoleOutfit }): Dressed };
  scene: THREE.Object3D;
  seed: number;
  trafficHost: NeighbourTraffic;
  weather?: { rain?: number, wind?: number } | null;
  world: {
    props: { neighbourFarm?: NeighbourProps | null };
    outbuildings: { neighbour?: { shape: NeighbourShape, inYard(x: number, z: number, margin?: number): boolean } | null };
    groundHeightAt(x: number, z: number): number;
    layout: { neighbourFarm?: NeighbourFarmData | null };
  };
}
/** What she reads as she is made (the rest is read as she runs, and a test's stand-in game holds only what it tries). */
const isNeighbourGame = (g: object): g is NeighbourGame => ['audioHub', 'seed', 'world'].every((n) => n in g);

const WAVE_SECONDS = 2.4;
const FORCED_SECONDS = 60; // how long a sound started from the panel or the console keeps going whatever the hour

export class NeighbourHost {
  declare g: NeighbourGame;
  declare props: NeighbourProps;
  declare shape: NeighbourShape | null;
  declare params: typeof DEFAULT_NEIGHBOUR_PARAMS;
  declare active: boolean;
  declare random: () => number;
  declare neighbour: Neighbour;
  declare sounds: CompanionSounds;
  declare rig: CharacterRig | null;
  declare said: Map<string, number>;
  declare lastLine: Map<string, string | undefined>;
  declare wave: number;
  declare inYard: boolean;
  declare arrivedFor: number;
  declare lastEvent: string;
  declare pos: THREE.Vector3;
  declare groundY: number;
  declare dairyParams: DairySoundParams;
  declare dairySpots: Partial<Record<string, DairySpot>>;
  declare dairyGround: number;
  declare dairy: DairyAudio;
  declare dairyForced: Record<string, number>;
  declare dairyRandom: () => number;
  declare dairyPlan: DairyPlan | null;

  constructor(game: object) {
    if (!isNeighbourGame(game)) throw new TypeError('the neighbour needs the world, the sound and the seed');
    this.g = game;
    const props = game.world.props.neighbourFarm;
    if (props) this.props = props;
    this.shape = game.world.outbuildings.neighbour?.shape ?? null;
    this.params = { ...DEFAULT_NEIGHBOUR_PARAMS };
    this.active = !!this.shape && !!props;
    if (!this.shape || !props) return;
    this.random = stream(game.seed, 'neighbour');
    this.neighbour = new Neighbour(this.shape, this.params, this.random);
    this.sounds = new CompanionSounds(game.audioHub, { voiceBank: NEIGHBOUR_VOICE.voiceBank });
    this.rig = null;
    this.said = new Map(); // line kind -> seconds since it was said
    this.lastLine = new Map(); // line kind -> the text, so it is not repeated at once
    this.wave = 0; // s of waving left
    this.inYard = false;
    this.arrivedFor = 0;
    this.lastEvent = 'nothing yet';
    this.pos = new THREE.Vector3();
    this.groundY = game.world.groundHeightAt(this.neighbour.x, this.neighbour.z);
    // Her dairy yard's sounds (#965): the milking machine, the tank's compressor, the radio, the barn's sheeting, the herd, the dog, the trough, the tractor.
    this.dairyParams = { ...DEFAULT_DAIRY_SOUND_PARAMS };
    this.dairySpots = dairySpots(this.shape);
    this.dairyGround = game.world.groundHeightAt((this.shape.outline.minX + this.shape.outline.maxX) / 2, (this.shape.outline.minZ + this.shape.outline.maxZ) / 2);
    this.dairy = new DairyAudio(game.audioHub, stream(game.seed, 'dairySound'), this.dairyParams);
    this.dairyForced = {}; // sound name -> s it is kept going for (debugDairy)
    this.dairyRandom = stream(game.seed, 'dairy');
    this.dairyPlan = null;
  }

  /** Her rig, made on first use (the girls' model is shared, so it is built once the game has it). */
  ensureRig(): CharacterRig | null {
    if (this.rig || !this.g.models.companion) return this.rig;
    const rig = new CharacterRig(this.g.models.companion, NEIGHBOUR_HEIGHT);
    const outfit = this.outfit();
    if (!isOutfit(outfit)) throw new TypeError('Her outfit has a colour that is not one');
    applyOutfit(rig, outfit);
    rig.play('Idle', { fade: 0 });
    this.g.scene.add(rig.root);
    this.rig = rig;
    return rig;
  }

  /** What she has on today: her role's deal (npc/roles.ts), from its own stream of the farm seed, the same as when she calls at the farm. */
  outfit(): RoleOutfit {
    return this.g.roles.dress('neighbour', { base: neighbourOutfit() }).outfit;
  }

  /** What she has on today, in words. */
  describeWear(): string {
    return this.g.roles?.dress('neighbour', { base: neighbourOutfit() }).wears.join(', ') ?? 'not dressed yet';
  }

  /** The girls and you, as the behaviour sees them. */
  targets(): NeighbourTarget[] {
    const g = this.g;
    const out: NeighbourTarget[] = [{ kind: 'you', x: g.player.position.x, z: g.player.position.z, onFoot: !g.player.isRiding }];
    for (const c of g.companions) if (c.root.parent === g.scene) out.push({ kind: 'girl', x: c.root.position.x, z: c.root.position.z, onFoot: true });
    return out;
  }

  update(dt: number): void {
    if (!this.active) return;
    const g = this.g;
    const n = this.neighbour;
    const dark = g.daylight?.darkness ?? 0;
    for (const [k, t] of this.said) this.said.set(k, t + dt);
    this.syncAway();
    const events = n.update(dt, { targets: this.targets(), darkness: dark, rain: g.weather?.rain ?? 0 });
    for (const e of events) this.onEvent(e);
    this.props.setNight(dark, n.indoors);
    this.watchArrival(dt);
    this.sounds.ensure();
    this.show(dt);
    this.updateDairy(dt);
  }

  /** Her yard's sounds for this frame, from the hour, the wind and where you are (world/dairySound.js says what, audio/dairyAudio.ts makes it). */
  updateDairy(dt: number): void {
    const g = this.g;
    const shape = this.shape;
    if (!shape) throw new TypeError('Her dairy\'s sounds need her yard');
    const forced: Record<string, boolean> = {};
    for (const [name, left] of Object.entries(this.dairyForced)) {
      if (left - dt <= 0) delete this.dairyForced[name];
      else forced[name] = !!(this.dairyForced[name] = left - dt);
    }
    this.dairyPlan = dairyPlan(g.daylight.hour, { wind: g.weather?.wind ?? 0, away: this.neighbour.away, forced }, this.dairyParams);
    const l = g.audioHub.listenerPosition ?? g.camera.position;
    this.dairy.update(dt, { spots: this.dairySpots, plan: this.dairyPlan, listenerIn: buildingAt(shape, l.x, l.z), outside: outsideYard(shape, l.x, l.z), ground: this.dairyGround, random: this.dairyRandom });
  }

  /**
   * She is out while a neighbour is calling at the farm (the visit is her, driving her own Tor): she and the Tor parked in her yard are gone from
   * the start of the visit until it ends, then she is back at her door.
   */
  syncAway(): void {
    const away = this.g.trafficHost?.traffic?.visit?.kind === 'neighbour';
    if (away === this.neighbour.away) return;
    this.neighbour.setAway(away);
    this.props.setAway('tor', away);
    this.lastEvent = away ? 'went out to call at the farm' : 'came home';
  }

  watchArrival(dt: number): void {
    const p = this.g.player.position;
    const yard = this.g.world.outbuildings.neighbour;
    if (!yard) throw new TypeError('She needs her yard');
    const inside = yard.inYard(p.x, p.z, -1);
    if (inside && !this.inYard) this.arrivedFor = 2.5;
    this.inYard = inside;
    if (this.arrivedFor > 0 && (this.arrivedFor -= dt) <= 0 && !this.neighbour.indoors && !this.neighbour.away) this.g.trafficHost.remark('neighbourFarm', this.neighbour, 0.9);
  }

  onEvent(e: NeighbourEvent): void {
    const g = this.g;
    const n = this.neighbour;
    const at = { x: n.x, y: this.groundY + 1.5, z: n.z };
    if (e.type === 'greet') {
      this.lastEvent = `greeted ${e.who}`;
      this.wave = WAVE_SECONDS;
      this.say(e.key ?? '');
      g.notice('traffic', at, { key: 'neighbour', strength: 1 }); // the girls look and may wave back
      g.trafficHost.later.push({ left: 3, run: () => g.trafficHost.remark('neighbourWave', n, 0.5) });
    } else if (e.type === 'chat' || e.type === 'farewell') {
      this.lastEvent = e.type;
      this.say(e.key ?? '');
    } else if (e.type === 'indoors') {
      this.lastEvent = 'went indoors for the night';
    } else if (e.type === 'outdoors') {
      this.lastEvent = 'came out';
    }
  }

  /** She says a line of this kind (not the one she said last), in her recorded voice, with the words on screen. */
  say(kind: string): boolean {
    const set = LINES[kind];
    if (!set) return false;
    if ((this.said.get(kind) ?? Infinity) < set.cooldown) return false;
    const options = set.lines.filter((l) => l !== this.lastLine.get(kind));
    const text = options[Math.floor(this.random() * options.length)] ?? '';
    this.lastLine.set(kind, text);
    this.said.set(kind, 0);
    const n = this.neighbour;
    const seconds = this.sounds.say(text, { x: n.x, y: this.groundY + 1.6, z: n.z }, 1, { rolloff: 1 });
    // Not recorded yet: the words alone, so the game works before the bank is made.
    this.g.hud.caption(text, seconds || 3);
    return true;
  }

  show(dt: number): void {
    const rig = this.ensureRig();
    if (!rig) return;
    const n = this.neighbour;
    rig.root.visible = !n.indoors && !n.away && this.props.group.visible;
    if (!rig.root.visible) return;
    this.groundY = this.g.world.groundHeightAt(n.x, n.z);
    rig.root.position.set(n.x, this.groundY, n.z);
    rig.root.rotation.set(0, n.yaw, 0);
    if (this.wave > 0) {
      this.wave -= dt;
      const env = Math.min(1, this.wave / 0.4, (WAVE_SECONDS - this.wave) / 0.3);
      rig.offsets.rightArmOut = 1.9 * env;
      rig.offsets.rightElbow = 0.6 * env * Math.sin((WAVE_SECONDS - this.wave) * 9);
    } else {
      rig.offsets.rightArmOut = 0;
      rig.offsets.rightElbow = 0;
    }
    const w = n.watching;
    rig.lookWeight = w ? 1 : 0;
    if (w) rig.lookTarget.set(w.x, this.groundY + 1.5, w.z);
    rig.update(dt);
  }

  // Debug panel and console --------------------------------------------------

  /** Makes her greet now, whoever is near (or just wave and speak if no one is). */
  debugGreet(): boolean {
    if (!this.active || this.neighbour.indoors || this.neighbour.away) return false;
    this.onEvent({ type: 'greet', key: this.neighbour.metBefore ? 'greetAgain' : 'greet', who: 'you' });
    this.neighbour.metBefore = true;
    return true;
  }

  /** Puts you on foot at her gate (the console and the panel), to see the yard without riding there. False if you are on a vehicle. */
  debugGoTo(): boolean {
    const s = this.shape;
    if (!s || this.g.player.isRiding) return false;
    const at = neighbourGate(this.g.world.layout);
    if (!at) throw new TypeError('Her yard has no gate');
    this.g.player.moveTo({ x: at.x, y: this.g.world.groundHeightAt(at.x, at.z), z: at.z });
    return true;
  }

  /**
   * Starts one of her yard's sounds whatever the hour (`DAIRY_SOUND_NAMES`, or 'all'), kept going a minute: a one-shot plays at once too. False
   * for a name that isn't one, or one this yard has no place for.
   */
  debugDairy(name: string): boolean {
    if (!this.active) return false;
    const names = name === 'all' ? DAIRY_SOUND_NAMES.filter((n) => this.dairySpots[n]) : [name];
    if (!names.length || names.some((n) => !SOUNDS[n] || !this.dairySpots[n])) return false;
    for (const n of names) {
      this.dairyForced[n] = FORCED_SECONDS;
      if (SOUNDS[n]?.kind === 'once') this.dairy.next[n] = 0;
    }
    return true;
  }

  /** Where her milking is and which of the yard's sounds are going, and how many are made near you. */
  describeDairy(): string {
    if (!this.active || !this.dairyPlan) return 'no dairy on this farm';
    return `${describeDairy(this.dairyPlan)}; made near you: ${this.dairy.madeCount}`;
  }

  describe(): string {
    if (!this.active) return 'no neighbour on this farm';
    const n = this.neighbour;
    if (n.away) return `out, calling at the farm; last: ${this.lastEvent}`;
    return `${n.indoors ? 'indoors' : `in the yard, ${n.watching ? `watching ${n.watching.kind}` : 'looking about'}`}; last: ${this.lastEvent}`;
  }
}

// On the feature list (src/features.ts, #1885): the neighbour in her yard over the lane, and her dairy's sounds when her farm is there.
export const neighbourFeature = defineFeature({
  name: 'updateNeighbour',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: [
    'audioHub', 'camera', 'companions', 'daylight', 'hud', 'models', 'notice', 'player', 'roles', 'scene', 'seed', 'trafficHost', 'weather',
    'world',
  ],
  field: 'neighbourHost',
  setup: (game) => new NeighbourHost(game),
  tuning: (host) => [
    tuningGroup(TUNE.world, 'Neighbour', host.params, NEIGHBOUR_PARAM_RANGES),
    ...(host.active ? [tuningGroup(TUNE.world, 'Neighbour dairy', host.dairyParams, DAIRY_SOUND_PARAM_RANGES)] : []),
  ],
  update: (host, frame) => host.update(frame.dt),
});
