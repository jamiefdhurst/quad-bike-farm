// The inspection pit in the running game (#329): its colliders (pitBody.js), its roll-up cover (pitCover.js, drawn by buildPitCover) wound at
// its drum with hold E, working on the vehicle over it from down in it (the bench's menu, opened from there), the floor you and the girls stand
// on and the way they walk in and out by the steps (world.standAt, world.detour). ShedView builds it with the pit and shows it with it.

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { buildPitCover } from './shedModels.ts';
import { PitBody, type PitPhysics, type PitRapier } from './pitBody.ts';
import { PitCover, DEFAULT_PIT_COVER_PARAMS, PIT_COVER_PARAM_RANGES } from './pitCover.ts';
import { PIT_DRUM, pitDrop, pitLocal, pitWorld, pitWalk, openBox, coverLength, downInPit, inOpening, stepAt, vehicleDown, onCoverToOpen } from './pitShape.ts';
import type { Pit, FlatPoint } from './pitShape.ts';
import { inBay, type Bay } from './benchJobs.ts';
import { needs } from '../core/needs.ts';
import type { ItemInteraction, ItemPrompt } from '../items/itemShapes.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';

const OPEN_MARGIN = 0.3; // m the girls keep from the open part's edge when walking round it
const NEAR = 0.4; // m from a stop on the way in or out at which she makes for the next

/** A girl, as the pit sees her down in it or on its cover and sends her down its steps. */
export interface PitGirl {
  name: string;
  character: { id: string };
  root: { position: THREE.Vector3 };
  availability(how: { asked: boolean }): { free: boolean, why?: string };
  interrupt(): void;
  walkTo(at: THREE.Vector3, facing: number): void;
}

/** A vehicle, as the pit sees it over the opening or down in it. */
export type PitUnit = QuadUnit; // the real one the game hands in (#1891)

/** The game, as the pit reads it, and what it tells the world about the hole in the floor for the girls' walking. */
export interface PitGame {
  scene: THREE.Object3D;
  world: {
    heightAt(x: number, z: number): number;
    layout: { bay2: Bay };
    pitDrop: ((x: number, z: number) => number) | null;
    pitWay: ((from: FlatPoint, to: FlatPoint) => FlatPoint | null) | null;
    pitBox: ReturnType<typeof openBox>;
  };
  RAPIER?: PitRapier;
  physics?: PitPhysics;
  player: { position: THREE.Vector3 };
  companions: PitGirl[];
  units: PitUnit[];
  bench?: { params: { bayMargin: number }, isOpen: boolean, openFromPit(unit: PitUnit): void };
  herOn?(quad: object): object | null; // the girl on it, if any
  audioHub?: { useCue(name: string): void } | null;
  interaction?: ItemInteraction;
}

/**
 * Where a girl at `from` heads first for `to` when the pit is in the way of going straight: out by the steps when she is down in it (the foot of
 * them, then their head), in by the head of the steps when `to` is down in it, or null when neither (the open part is walked round as a building
 * is: npc/detour.ts). Pure.
 */
export function pitWay(pit: Pit, from: FlatPoint, to: FlatPoint, covered: number): FlatPoint | null {
  const fromIn = inOpening(pit, from.x, from.z, 0.05) && pitDrop(pit, from.x, from.z, covered) < 0;
  const toIn = inOpening(pit, to.x, to.z, -0.05) && pitDrop(pit, to.x, to.z, covered) < 0;
  if (fromIn === toIn) return null;
  const w = pitWalk(pit);
  const near = (p: FlatPoint): boolean => Math.hypot(p.x - from.x, p.z - from.z) < NEAR;
  if (fromIn) {
    const onSteps = stepAt(pit, pitLocal(pit, from.x, from.z).x) >= 0;
    return onSteps || near(w.foot) ? w.head : w.foot;
  }
  // On the way in: to the head of the steps, then straight down them once she is lined up between it and the opening.
  const l = pitLocal(pit, from.x, from.z);
  const lined = Math.abs(l.z) < pit.halfZ - 0.1 && l.x > pit.halfX - 0.05 && l.x < pitLocal(pit, w.head.x, w.head.z).x + NEAR;
  return near(w.head) || lined ? null : w.head;
}

export class PitHost {
  declare g: PitGame;
  declare view: unknown;
  declare pit: Pit;
  declare floorY: number;
  declare cover: PitCover;
  declare body: PitBody | null;
  declare model: ReturnType<typeof buildPitCover>;
  declare standing: boolean;
  declare drumProxy: THREE.Mesh;
  declare underProxy: THREE.Mesh;

  constructor(game: PitGame, view: unknown, pit: Pit) {
    this.g = game;
    this.view = view;
    this.pit = pit;
    const world = game.world;
    this.floorY = world.heightAt(pit.x, pit.z);
    this.cover = new PitCover(coverLength(pit), { ...DEFAULT_PIT_COVER_PARAMS });
    registerTuning(TUNE.items, 'Inspection pit cover', this.cover.p, PIT_COVER_PARAM_RANGES);
    this.body = game.RAPIER && game.physics?.createCollider ? new PitBody(game.physics, game.RAPIER, pit, this.floorY) : null;
    // The cover, its own object beside the pit's merged group, in the same frame.
    this.model = buildPitCover(pit);
    this.model.group.position.set(pit.x, this.floorY + 0.011, pit.z);
    this.model.group.rotation.y = pit.yaw ?? 0;
    game.scene.add(this.model.group);
    this.standing = false;
    this.addInteractables();
  }

  /** The pit is there (bought, or set from the panel) or filled in. Filled in, the cover's plate fills the whole opening. */
  setStanding(on: boolean): void {
    this.standing = on;
    this.model.group.visible = on;
    const w = this.g.world;
    w.pitDrop = on ? (x, z) => pitDrop(this.pit, x, z, this.cover.covered) : null;
    w.pitWay = on ? (from, to) => pitWay(this.pit, from, to, this.cover.covered) : null;
    this.refresh();
  }

  /** After the cover has moved: the slats drawn, the plate, and the open part the girls walk round. */
  refresh(): void {
    this.model.setCovered(this.cover.covered);
    this.body?.setCover(this.standing ? this.cover.covered : coverLength(this.pit));
    this.g.world.pitBox = this.standing ? openBox(this.pit, this.cover.covered, OPEN_MARGIN) : null;
  }

  /** Sets how much the cover covers at once (the console, a scene): metres from the -x end. */
  setCovered(metres: number): void {
    this.cover.set(metres);
    this.refresh();
  }

  /** Whether you are down in it. */
  youDown(): boolean {
    const p = this.g.player.position;
    return this.standing && downInPit(this.pit, p.x, p.z, p.y, this.floorY);
  }

  /** The girls down in it. */
  girlsDown(): PitGirl[] {
    return this.standing ? this.g.companions.filter((c) => downInPit(this.pit, c.root.position.x, c.root.position.z, c.root.position.y, this.floorY)) : [];
  }

  /** The vehicle standing over it (in the big bay and over the opening, nobody on it, not a barn find still to be got going), or null. */
  unitOver(): PitUnit | null {
    const g = this.g;
    const bay2 = g.world.layout.bay2;
    const margin = g.bench?.params.bayMargin ?? 0.4;
    const over = (p: FlatPoint): boolean => inBay(bay2, p.x, p.z, margin) && inOpening(this.pit, p.x, p.z, 0.5);
    return g.units.find((u) => u.quad && !(u.barnFind && !u.barnFind.ready) && !u.quad.driver && !u.quad.rider && !g.herOn?.(u.quad) && over(u.quad.position)) ?? null;
  }

  /** A vehicle gone down into it, or null. */
  unitDown(): PitUnit | null {
    return this.g.units.find((u) => u.quad && vehicleDown(this.pit, this.floorY, u.quad.physics?.wheelInfo ?? [], u.quad.position)) ?? null;
  }

  /**
   * Why the cover can't be wound that way now, or null. Over is refused while someone or something is down in it (the plate would lift a vehicle
   * out); back while a girl stands on the part it would open under her.
   */
  windWhyNot(way: number): string | null {
    if (way < 0) {
      const next = this.cover.covered - 0.3;
      const girl = this.g.companions.find((c) => onCoverToOpen(this.pit, c.root.position.x, c.root.position.z, c.root.position.y, this.floorY, this.cover.covered, next));
      return girl ? `${girl.name} is standing on the cover` : null;
    }
    const girl = this.girlsDown()[0];
    if (girl) return `${girl.name} is down in the pit`;
    const unit = this.unitDown();
    return unit ? `The ${unit.label} is down in the pit` : null;
  }

  /** The prompt at the drum: which way a hold winds it, or why it can't. */
  drumPrompt(now = performance.now() / 1000): ItemPrompt {
    const way = this.cover.wayAt(now);
    const why = this.windWhyNot(way);
    if (why) return { info: why };
    return { action: way > 0 ? 'Wind the pit cover over' : 'Wind the pit cover back', hold: true };
  }

  /** A frame of E held at the drum: winds it, a clack for each slat over the drum. True while it moves. */
  wind(dt: number, now = performance.now() / 1000): boolean {
    const r = this.cover.hold(dt, now, (way) => this.windWhyNot(way));
    for (let i = 0; i < Math.min(2, r.clacks); i++) this.g.audioHub?.useCue('tap');
    if (r.moved) this.refresh();
    return r.moved;
  }

  /** The prompt looking up from down in it: work on what is over it. */
  underPrompt(): ItemPrompt {
    const unit = this.unitOver();
    if (!unit) return { info: 'Nothing over the pit to work on' };
    if (unit.engine.isRunning || unit.engine.state === 'cranking') return { info: `Switch the ${unit.label} off first` };
    return `Work on the ${unit.label} from the pit`;
  }

  addInteractables(): void {
    const g = this.g;
    const pit = this.pit;
    const invisible = new THREE.MeshBasicMaterial({ visible: false });
    // The drum and its handle, hung in the -x end of the opening (#1423).
    const drumAt = pitWorld(pit, -pit.halfX + PIT_DRUM.inset, 0);
    this.drumProxy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, pit.halfZ * 2 + 0.7), invisible);
    this.drumProxy.position.set(drumAt.x, this.floorY - 0.05, drumAt.z); // round the drum under the floor and the slats coming off it
    this.drumProxy.rotation.y = pit.yaw ?? 0;
    g.scene.add(this.drumProxy);
    // The underside of whatever is over the opening, seen from down in it.
    this.underProxy = new THREE.Mesh(new THREE.BoxGeometry(pit.halfX * 2, 0.04, pit.halfZ * 2), invisible);
    this.underProxy.position.set(pit.x, this.floorY + 0.03, pit.z);
    this.underProxy.rotation.y = pit.yaw ?? 0;
    g.scene.add(this.underProxy);
    if (!g.interaction?.add) return;
    g.interaction.add({
      target: this.drumProxy,
      isAvailable: () => this.standing && !this.youDown(),
      prompt: () => this.drumPrompt(),
      feedback: 'hold', // the slats clack over the drum as it winds (wind)
      interact: () => {},
      hold: (dt) => this.wind(dt),
      holdSound: 'own', // the slats' clacks
    });
    g.interaction.add({
      target: this.underProxy,
      priority: 2, // whatever is over the pit has its own things to use, which you are under
      isAvailable: () => this.youDown() && !g.bench?.isOpen,
      prompt: () => this.underPrompt(),
      feedback: 'paper',
      interact: () => {
        const unit = this.unitOver();
        if (unit && typeof this.underPrompt() === 'string') needs(g.bench, 'the bench').openFromPit(unit);
      },
    });
  }

  /** A girl you asked gets down in it, by the steps (the panel's and the console's `pit`). Returns what happened, for a toast. */
  sendGirl(id: string): string {
    const c = this.g.companions.find((x) => x.character.id === id);
    if (!c) return 'no such girl';
    if (!this.standing) return 'there is no pit in the barn';
    const a = c.availability({ asked: true });
    if (!a.free) return `${c.name} is busy (${a.why})`;
    const w = pitWalk(this.pit);
    if (pitDrop(this.pit, w.spot.x, w.spot.z, this.cover.covered + OPEN_MARGIN) === 0) return 'the cover is over the pit: wind it back first';
    c.interrupt();
    c.walkTo(new THREE.Vector3(w.spot.x, this.floorY, w.spot.z), w.facing);
    return `${c.name} is getting down in the pit`;
  }

  /** For the panel and the console. */
  describe(): string {
    if (!this.standing) return 'no pit in the barn';
    const c = this.cover;
    const cover = c.shut ? 'the cover is right over' : c.open ? 'the cover is wound right back' : `the cover is over ${c.covered.toFixed(1)} of ${c.length.toFixed(1)} m`;
    const down = [...(this.youDown() ? ['you'] : []), ...this.girlsDown().map((x) => x.name)];
    const over = this.unitOver();
    return `${cover}; ${down.length ? `${down.join(' and ')} down in it` : 'nobody down in it'}; ${over ? `the ${over.label} over it` : 'nothing over it'}`;
  }
}
