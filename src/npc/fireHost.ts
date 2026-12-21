// The bonfire's site, the brushwood carried to it and the girls' sit by it (#1890, from game.ts; world/bonfire.js, npc/fireSit.ts). Built
// in Game.load where setUpBonfire was, as `game.fireHost`; the fire, its view, its seats, the heaps and the sit stay on the game, where the
// fire's feature (npc/bonfireFeature.ts), the chooser, the HUD and the save read them. What it does each frame is the feature's. Tested on a
// stand-in game in tests/jobsLoadParts.test.js.

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { Bonfire, DEFAULT_BONFIRE_PARAMS, BONFIRE_PARAM_RANGES, logSeats } from '../world/bonfire.ts';
import { BonfireView } from '../world/bonfireView.ts';
import { BrushwoodHeap } from '../items/brushwood.ts';
import { FireSit, FIRE_SIT_PARAM_RANGES } from './fireSit.ts';
import { seatFor } from './sitSpots.ts';
import { hasAll, type FoodGirl, type Point } from './foodGame.ts';

/** A girl, as the fire sees her. */
interface FireGirl extends FoodGirl {
  name: string;
  hold(why: string, what: string): void;
  release(why: string): void;
  goRest(spot: object, o: { stay: number }): boolean;
  leaveRest(): void;
}

/** A bundle of hedge cuttings (items/brushwood.ts). */
interface Heap {
  proxy: object;
  held: boolean;
  used: boolean;
  pickUp(camera: object): void;
  putDown(at: THREE.Vector3, yaw: number): void;
  burn(): void;
  reset(): void;
}

/** The fire itself (world/bonfire.js). */
interface Fire {
  piled: number;
  built: boolean;
  blazing: boolean;
  state: string;
  canAdd(): boolean;
  addHeap(): boolean;
  canLight(rain: number): boolean;
  light(rain?: number): boolean;
  buildAll(): void;
  reset(): void;
}

interface FireSitRules {
  p: { askRange: number, favour: number, romanceFavour: number };
  sessions: Map<string, unknown>;
  seatsLeft(n: number): number[];
  begin(id: string, how: string, seats: number[]): object | null;
  cancel(id: string): void;
}

/** A fire sit's event (npc/fireSit.ts): she goes to her log, says a line, or gets up. */
interface SitEvent { type: string; girl: string; how?: string; seat: number; line: string; why?: string }
const isSitEvent = (e: object): e is SitEvent => 'type' in e && 'girl' in e;

interface Spot { x: number; z: number; yaw?: number }

/** The game, as the fire reads it. The fields it makes are optional, as they are not there until it has made them. */
interface FireGame {
  world: { layout: { bonfire: Spot & { seatRadius: number }, brushwood: [number, number, number][] }, heightAt(x: number, z: number): number, groundHeightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  seed: number;
  interaction: { add(o: object): void };
  player: { position: Point, yaw: number, isRiding: boolean };
  camera: object;
  hud: { toast(text: string, seconds?: number): void };
  handsFull: boolean;
  weather: { rain: number };
  daylight?: { darkness: number } | null;
  companions: FireGirl[];
  achievements: { note(id: string): void };
  favour: { add(id: string, n: number): void, mood(id: string): string };
  bonfireParams?: { heapsNeeded: number };
  bonfire?: Fire;
  fireSit?: FireSitRules;
  bonfireView?: object;
  fireSpots?: object[];
  brushwood?: Heap[];
}
const isFireGame = (g: object): g is FireGame =>
  hasAll(g, ['world', 'scene', 'seed', 'interaction', 'player', 'camera', 'hud', 'handsFull', 'weather', 'companions', 'achievements', 'favour']);

/** What E does at the ring of stones. */
export interface FireAction { prompt: string | { text: string }; run: () => void }

export class FireHost {
  game: FireGame;
  bonfire: Fire;
  params: { heapsNeeded: number };
  sit: FireSitRules;
  spots: object[];
  heaps: Heap[];
  /** whether you have been told where the brushwood goes */
  hinted = false;

  /** Makes the fire, its view, its log seats and the brushwood, puts them on the game, and adds E at each heap and at the ring. */
  constructor(game: object) {
    if (!isFireGame(game)) throw new Error('the bonfire needs the world, the girls and the interaction');
    const g = game;
    this.game = g;
    const L = g.world.layout;
    const params = { ...DEFAULT_BONFIRE_PARAMS };
    const bonfire: Fire = new Bonfire(params);
    const sit: FireSitRules = new FireSit();
    g.bonfireParams = this.params = params;
    g.bonfire = this.bonfire = bonfire;
    g.fireSit = this.sit = sit;
    registerTuning(TUNE.world, 'Bonfire', params, BONFIRE_PARAM_RANGES);
    registerTuning(TUNE.girlsMoving, 'Sitting by the bonfire', sit.p, FIRE_SIT_PARAM_RANGES);
    const site = L.bonfire;
    const seats: Array<Spot & { yaw: number }> = logSeats(site);
    g.bonfireView = new BonfireView({ scene: g.scene, site, seats, heightAt: (x: number, z: number) => g.world.heightAt(x, z), groundAt: (x: number, z: number) => g.world.groundHeightAt(x, z), params, random: stream(g.seed, 'bonfireSparks') });
    // Rest spots for the logs: stable objects, since a girl's restSpot is compared by identity.
    g.fireSpots = this.spots = seats.map((s, i) => ({ id: `fire${i}`, kind: 'log', x: s.x, z: s.z, yaw: s.yaw, seat: seatFor('log'), surface: 'log' }));
    const heaps: Heap[] = L.brushwood.map(([x, z, yaw], i) => new BrushwoodHeap({ scene: g.scene, world: g.world, x, z, yaw, random: stream(g.seed, 'brushwood', i) }));
    g.brushwood = this.heaps = heaps;
    for (const h of heaps) {
      g.interaction.add({
        target: h.proxy,
        isAvailable: () => !h.held && !h.used && !g.handsFull && !g.player.isRiding,
        prompt: () => `Pick up the brushwood (${bonfire.piled} of ${params.heapsNeeded} on the pile)`,
        feedback: 'pickUp',
        interact: () => {
          h.pickUp(g.camera);
          if (!this.hinted) {
            this.hinted = true;
            g.hud.toast('Carry it to the ring of stones on the south side of the field: three bundles make a fire', 4);
          }
        },
      });
    }
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(site.x, g.world.heightAt(site.x, site.z) + 0.5, site.z);
    g.scene.add(proxy);
    g.interaction.add({
      target: proxy,
      isAvailable: () => !g.player.isRiding && !!this.action(),
      prompt: () => this.action()?.prompt,
      feedback: () => (this.held() ? 'putDown' : 'latch'),
      interact: () => this.action()?.run(),
    });
  }

  /** The bundle in your hands, or null. */
  held(): Heap | null {
    return this.heaps.find((h) => h.held) ?? null;
  }

  /** What E does at the fire right now, or null for nothing. */
  action(): FireAction | null {
    const f = this.bonfire;
    const heap = this.held();
    if (heap) {
      if (!f.canAdd()) return null;
      return { prompt: `Put the brushwood on the pile (${f.piled + 1} of ${this.params.heapsNeeded})`, run: () => this.putOn(heap) };
    }
    if (this.game.handsFull) return null;
    if (f.state === 'built' && f.built) {
      if (!f.canLight(this.game.weather.rain)) return { prompt: { text: 'Too wet to light the fire' }, run: () => {} };
      return { prompt: 'Light the bonfire', run: () => this.light() };
    }
    const girl = this.girl();
    if (girl) return { prompt: `Sit down by the fire with ${girl.name}`, run: () => this.ask(girl) };
    return null;
  }

  putOn(heap: Heap): void {
    if (!this.bonfire.addHeap()) return;
    heap.burn();
    const f = this.bonfire;
    this.game.hud.toast(f.built ? 'The pile is made: [E] to light it' : `${f.piled} of ${this.params.heapsNeeded} on the pile`, 2.4);
  }

  /** G: the bundle in your hands goes down in front of you. */
  putDown(): void {
    const h = this.held();
    if (!h) return;
    const p = this.game.player.position;
    const yaw = this.game.player.yaw;
    h.putDown(new THREE.Vector3(p.x - Math.sin(yaw) * 0.9, 0, p.z - Math.cos(yaw) * 0.9), yaw + Math.PI / 2);
  }

  light(): boolean {
    if (!this.bonfire.light(this.game.weather.rain)) return false;
    this.game.achievements.note('bonfireLit');
    this.game.hud.toast('The fire catches', 2.4);
    this.say('fireLit');
    return true;
  }

  /** One of the girls nearest the fire says something about it (npc/fireLines.ts). */
  say(key: string): void {
    const s = this.game.world.layout.bonfire;
    const d = (girl: FireGirl): number => Math.hypot(girl.root.position.x - s.x, girl.root.position.z - s.z);
    const nearest = this.game.companions.filter((girl) => girl.availability().canRemark && d(girl) < 40).sort((a, b) => d(a) - d(b))[0];
    nearest?.voice.say(key);
  }

  /** The girl you'd sit by the fire with: the nearest free one close enough, with the fire blazing and a log free. */
  girl(): FireGirl | null {
    if (!this.bonfire.blazing || !this.sit.seatsLeft(this.spots.length).length) return null;
    const you = this.game.player.position;
    const near = this.game.companions
      .filter((c) => !this.sit.sessions.has(c.character.id) && c.root.position.distanceTo(you) <= this.sit.p.askRange)
      .filter((c) => c.availability({ asked: true }).free)
      .sort((a, b) => a.root.position.distanceTo(you) - b.root.position.distanceTo(you));
    return near[0] ?? null;
  }

  /** Asks her to sit by the fire with you (E at the ring, or the panel): whether she goes. */
  ask(girl: FireGirl | null | undefined = this.girl()): boolean {
    if (!girl || !this.bonfire.blazing) return false;
    const e = this.sit.begin(girl.character.id, 'asked', this.sit.seatsLeft(this.spots.length));
    if (!e) return false;
    this.handle(e);
    return true;
  }

  /** What the fire sit needs to know to suggest it: the fire, the weather and how far each girl is from the fire. */
  context(): object {
    const s = this.game.world.layout.bonfire;
    return {
      blazing: this.bonfire.blazing,
      seats: this.sit.seatsLeft(this.spots.length).length,
      rain: this.game.weather.rain,
      darkness: this.game.daylight?.darkness ?? 0,
      girls: this.game.companions.map((c) => ({ id: c.character.id, free: c.availability().free, distance: Math.hypot(c.root.position.x - s.x, c.root.position.z - s.z) })),
    };
  }

  /** Acts on the fire sit: she goes to her log, speaks, gets up. */
  handle(e: object): void {
    if (!isSitEvent(e)) return;
    const g = this.game;
    const c = g.companions.find((o) => o.character.id === e.girl);
    if (!c) return this.sit.cancel(e.girl);
    if (e.type === 'go') {
      c.hold('fire', 'sitting by the bonfire');
      c.voice.say(e.how === 'offer' ? 'fireOffer' : 'fireYes', { force: true });
      if (!c.goRest(this.spots[e.seat], { stay: Infinity })) {
        c.release('fire');
        this.sit.cancel(e.girl);
      }
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'end') {
      c.release('fire');
      if (c.isResting) c.leaveRest();
      if (e.why === 'done') {
        const p = this.sit.p;
        g.favour.add(e.girl, p.favour + (g.favour.mood(e.girl) === 'favoured' ? p.romanceFavour : 0));
        g.achievements.note('fireSat');
      }
    }
  }

  /** The panel and the console: the pile built and lit at once. */
  debugLight(): void {
    this.bonfire.buildAll();
    this.bonfire.light();
  }

  /** The panel: the fire cleared and the brushwood put back. */
  debugReset(): void {
    this.bonfire.reset();
    for (const h of this.heaps) h.reset();
  }
}
