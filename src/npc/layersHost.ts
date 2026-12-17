// The girls' layers in the game (moved out of game.js with #186): jumpers and wax jackets fetched from the barn's rack and hung back up
// (npc/jumpers.ts, npc/coats.ts), a jumper tied round her waist and put back on where she stands, her sleeves pushed or rolled up when
// she's working or hot (npc/sleeves.ts), and a coat slung over a quad's front rack or a gate and left there until she wants it again,
// drawn where it is (items/slungCoat.ts) and kept by the save (farm/farmState.ts captureGirls).

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { Sleeves, SLEEVE_PARAM_RANGES, isHot, isWorking, rollsUp } from './sleeves.ts';
import { buildSlungCoat } from '../items/slungCoat.ts';
import type { Jumpers, RailEvent, RailNow, RailSpot, RailWeather } from './jumpers.ts';
import type { Coats } from './coats.ts';

const _v = new THREE.Vector3();

/** A point on the ground. */
interface Spot { x: number, z: number }

/** A girl as her layers read her and change them. */
export interface LayersGirl {
  character: { id: string, jumperTieChance?: number };
  root: THREE.Object3D;
  quad?: unknown;
  fsm: { is(...states: string[]): boolean };
  coveredNow?: unknown;
  holds: Map<string, unknown>;
  carrying?: unknown;
  hayFell?: unknown;
  outfit: Parameters<typeof rollsUp>[0];
  voice: { say(line: string, opts?: { urgent?: boolean, chance?: number }): unknown };
  availability(): { free: boolean };
  sneakTo(spot: Spot, act: () => void, stay?: number, route?: { via?: Spot[], out?: Spot | null }): boolean;
  setJumperTied(colour: string | null): void;
  setJumper(colour: string | null): void;
  setCoat(colour: string | null): void;
  setHood(up: boolean): void;
  setSleevesUp(up: boolean): void;
}

/** A quad the girls know, as a coat left on its front rack reads it. */
interface LayersUnit { id: string, quad?: { model?: THREE.Object3D, isTipped?: boolean, rackRider?: unknown } | null }

/** A gate with a hook on its top bar, or none. */
interface LayersGate { id: string, hang?: THREE.Object3D | null }

/** The barn's rail: where it is, its bar's height and length and its turn, where she stands at it, and the way in and out through the big doors. */
interface JumperRailSpot extends Spot { y: number, length: number, yaw?: number, stand: Spot, door: { in: Spot[], out: Spot } }

/** What the girls' layers read of the game. */
export interface LayersGame {
  companions: LayersGirl[];
  units?: LayersUnit[] | null;
  world: { props?: { gates?: (LayersGate | null | undefined)[] } | null, layout: { jumperRail: JumperRailSpot } };
  weather: RailWeather & { temperature: number };
  jumpers: Jumpers;
  coats: Coats;
  jumperRail: { show(ids: string[]): void };
  headgear: { wearing(id: string): boolean };
  girlRide(c: LayersGirl): unknown;
}

/** A front rack's empty and a bodged light bar on a quad, found once. */
interface RackParts { top: THREE.Object3D | null, bar: THREE.Object3D | null }

/** A jumper or coat event with the one it is about (every one of them names it). */
type LayerEvent = RailEvent & { jumper: string };
function withJumper(e: RailEvent): LayerEvent {
  if (e.jumper === undefined) throw new TypeError(`a ${e.type} for ${e.girl} with no jumper or coat named`);
  return { ...e, jumper: e.jumper };
}

export class LayersHost {
  declare g: LayersGame;
  declare sleeves: Sleeves;
  declare slungModels: Record<string, { key: string | null, model: THREE.Object3D }>;
  declare rackTops: WeakMap<LayersUnit, RackParts>;

  constructor(game: LayersGame) {
    this.g = game;
    this.sleeves = new Sleeves();
    this.slungModels = {}; // coat id -> { key, model }: the coat drawn where it was left
    this.rackTops = new WeakMap(); // unit -> its front rack's empty (or null), found once rather than walking its model each frame
    registerTuning(TUNE.girlsMoving, 'Sleeves up', this.sleeves.p, SLEEVE_PARAM_RANGES);
  }

  girl(id: string): LayersGirl | undefined {
    return this.g.companions.find((c) => c.character.id === id);
  }

  /** A girl an event is about: there is always one. */
  girlOf(id: string): LayersGirl {
    const c = this.girl(id);
    if (!c) throw new TypeError(`no girl ${id}`);
    return c;
  }

  /** Where a coat can be left: each quad's front rack, and each gate with a hook on its top bar, where they are now. */
  spots(): RailSpot[] {
    const out: RailSpot[] = [];
    for (const u of this.g.units ?? []) {
      const top = this.rackTop(u);
      // Not a quad on its side, one with a girl sitting on its front rack, or one with a light bar bolted to that rack's front rail.
      if (!top || quadOf(u).isTipped || quadOf(u).rackRider || this.lightBar(u)) continue;
      top.getWorldPosition(_v);
      out.push({ kind: 'quad', id: u.id, x: _v.x, z: _v.z });
    }
    for (const gate of this.g.world.props?.gates ?? []) {
      if (!gate?.hang) continue;
      gate.hang.getWorldPosition(_v);
      out.push({ kind: 'gate', id: gate.id, x: _v.x, z: _v.z });
    }
    return out;
  }

  /** The unit's front rack's empty and its bodged light bar, if any, found once. */
  partsOf(unit: LayersUnit): RackParts {
    const known = this.rackTops.get(unit);
    if (known) return known;
    const model = unit.quad?.model;
    const parts = { top: model?.getObjectByName('frontRackTop') ?? null, bar: model?.getObjectByName('lightBar') ?? null };
    this.rackTops.set(unit, parts);
    return parts;
  }

  rackTop(unit: LayersUnit): THREE.Object3D | null {
    return this.partsOf(unit).top;
  }

  /** Whether a bodged light bar is on the quad's front rail (vehicle/bodgeModel.ts), where a coat would lie. */
  lightBar(unit: LayersUnit): boolean {
    return !!this.partsOf(unit).bar?.visible;
  }

  /** The empty a spot's coat hangs from: a quad's front rack, or a gate's hook. */
  anchorOf(spot: { kind: string, id: string }): THREE.Object3D | null {
    if (spot.kind === 'quad') {
      const u = this.g.units?.find((o) => o.id === spot.id);
      return u ? this.rackTop(u) : null;
    }
    return this.g.world.props?.gates?.find((o) => gateOf(o).id === spot.id)?.hang ?? null;
  }

  /** What jumpers and coats need to know: the weather, the girls (and how often each ties hers round her waist), the rail and the spots. */
  context(): RailNow {
    const g = this.g;
    const girls = g.companions.map((c) => ({ id: c.character.id, free: c.availability().free, x: c.root.position.x, z: c.root.position.z, tieChance: c.character.jumperTieChance ?? 0 }));
    return { weather: g.weather, girls, rail: g.world.layout.jumperRail, spots: this.spots() };
  }

  updateJumpers(dt: number): void {
    for (const e of this.g.jumpers.update(dt, this.context())) this.handleJumperEvent(e);
  }

  /** Acts on jumpers: fetching one (a choice she made, or asked), hanging it back up, tying it round her waist or untying it (#186). */
  handleJumperEvent(event: RailEvent | null | undefined): void {
    const g = this.g;
    if (!event) return;
    const e = withJumper(event);
    const c = this.girlOf(e.girl);
    const colour = g.jumpers.colourOf(e.jumper);
    if (e.type === 'tie' || e.type === 'untie') {
      // Where she stands: no walk to the rail.
      c.setJumperTied(e.type === 'tie' ? colour : null);
      if (e.type === 'untie') c.setJumper(colour);
      return;
    }
    const rail = g.world.layout.jumperRail;
    const act =
      e.type === 'fetch'
        ? () => {
            g.jumpers.dressed(e.girl, e.jumper);
            c.setJumper(colour);
            c.voice.say('jumperOn', { urgent: true, chance: 0.9 });
            this.showRack();
          }
        : () => {
            g.jumpers.hung(e.girl);
            c.setJumper(null);
            c.voice.say('jumperOff', { urgent: true, chance: 0.8 });
            this.showRack();
          };
    // In and out through the big doors: they're on the +x side, so go through the doorway first (and back out through it after).
    const door = rail.door;
    if (!c.sneakTo(rail.stand, act, 2.6, { via: door.in, out: door.out })) g.jumpers.cancel(e.girl);
  }

  /** Fetching and hanging up a coat (only while the girls are left to themselves), and her hood up or down with the rain. */
  updateCoats(dt: number, auto: boolean): void {
    const g = this.g;
    // A coat left on a quad that has gone (sold and collected, or not in this morning's fleet) is back on the barn's rack.
    if (g.coats.pruneLeft((s) => !!this.anchorOf(s))) this.showRack();
    if (auto) for (const e of g.coats.update(dt, this.context())) this.handleCoatEvent(e);
    else g.coats.clock += dt;
    const girls = g.companions.map((c) => {
      const id = c.character.id;
      const inClosed = !!c.quad && c.fsm.is('mounting', 'driving', 'seated', 'shuffling') && !g.girlRide(c);
      return { id, helmet: g.headgear.wearing(id), covered: !!c.coveredNow || inClosed };
    });
    for (const e of g.coats.updateHoods(g.weather.rain, girls)) {
      const c = this.girlOf(e.girl);
      c.setHood(e.up);
      if (e.up) c.voice.say('hoodUp', { chance: 0.5 });
    }
  }

  /**
   * Acts on coats: to the barn's rack through the big doors and on or off, or out to where she left hers and on, or to the nearest quad's
   * rack or gate to sling it there (#186).
   */
  handleCoatEvent(event: RailEvent | null | undefined): void {
    const g = this.g;
    if (!event) return;
    const e = withJumper(event);
    const c = this.girlOf(e.girl);
    const putOn = (): void => {
      g.coats.dressed(e.girl, e.jumper);
      // A jumper tied round her waist goes back on under it.
      if (g.jumpers.isTied(e.girl)) {
        g.jumpers.dressed(e.girl, g.jumpers.worn[e.girl]);
        c.setJumper(g.jumpers.colourOf(g.jumpers.worn[e.girl]));
      }
      c.setCoat(g.coats.colourOf(e.jumper));
      c.voice.say('coatOn', { urgent: true, chance: 0.9 });
      this.showRack();
    };
    const spot = e.type === 'sling' ? e.spot : e.from;
    if (spot) {
      // Out of doors, to the rack or the gate where it is now (a quad may have moved), stood just off it on her side.
      const at = this.spots().find((s) => s.kind === spot.kind && s.id === spot.id);
      if (!at) return g.coats.cancel(e.girl);
      const act =
        e.type === 'sling'
          ? () => {
              g.coats.slung(e.girl, e.jumper, spot);
              c.setCoat(null);
              this.showRack();
            }
          : putOn;
      const here = c.root.position;
      const d = Math.hypot(here.x - at.x, here.z - at.z) || 1;
      const stand = { x: at.x + ((here.x - at.x) / d) * 0.6, z: at.z + ((here.z - at.z) / d) * 0.6 };
      if (!c.sneakTo(stand, act, 2.6)) g.coats.cancel(e.girl);
      return;
    }
    const rail = g.world.layout.jumperRail;
    const act =
      e.type === 'fetch'
        ? putOn
        : () => {
            g.coats.hung(e.girl);
            c.setCoat(null);
            c.voice.say('coatOff', { urgent: true, chance: 0.8 });
            this.showRack();
          };
    const door = rail.door;
    if (!c.sneakTo(rail.stand, act, 2.6, { via: door.in, out: door.out })) g.coats.cancel(e.girl);
  }

  /** What hangs on the barn's rack (the jumpers and coats nobody has on or left out), and each coat left out drawn where it is. */
  showRack(): void {
    const g = this.g;
    g.jumperRail.show([...g.jumpers.onRail(), ...g.coats.onRail()].map((j) => j.id));
    this.showLeftCoats();
  }

  /** Each coat left out over its quad's front rack or its gate; one worn or on the barn's rack is taken away. */
  showLeftCoats(): void {
    const g = this.g;
    for (const coat of g.coats.list) {
      const left = g.coats.leftAt(coat.id);
      const anchor = left && this.anchorOf(left.spot);
      const had = this.slungModels[coat.id];
      const key = left ? `${left.spot.kind}:${left.spot.id}` : null;
      if (had && (had.key !== key || had.model.parent !== anchor)) {
        had.model.removeFromParent();
        delete this.slungModels[coat.id];
      }
      if (!left || !anchor || this.slungModels[coat.id]) continue;
      const model = buildSlungCoat(coat.color, this.drape(anchor, left.spot));
      model.name = left.spot.kind === 'quad' ? 'slungCoatRack' : 'slungCoatGate';
      model.userData.rider = true; // not the quad's or the gate's part: it comes off again (world.md, farDetail.ts eachOwnPart)
      anchor.add(model);
      this.slungModels[coat.id] = { key, model };
    }
  }

  /** How it lies there: across a quad's rack, its fronts folded back over the rack and its back down over the front rail; over a gate's bar. */
  drape(anchor: THREE.Object3D, spot: { kind: string }): { flat?: number, rise?: number, back?: number, fronts?: number } {
    if (spot.kind !== 'quad') return {};
    const { depth = 0.4, lip = 0 }: { depth?: number, lip?: number } = anchor.userData;
    return { flat: Math.min(0.3, depth - 0.08), rise: lip, back: 0.3, fronts: 0.34 }; // its back down the front of the rack to above the bumper
  }

  /** Her sleeves up when she's working or hot, down after a while of neither; only where she has a long sleeve to push up. */
  updateSleeves(dt: number): void {
    const g = this.g;
    const cold = g.jumpers.wanted(g.weather);
    const girls = g.companions.map((c) => ({
      id: c.character.id,
      working: isWorking([...c.holds.keys()], { carrying: c.carrying, hayFell: c.hayFell }),
      hot: isHot({ jumper: !!c.outfit.jumper, cold, temperature: g.weather.temperature }, this.sleeves.p),
    }));
    this.sleeves.update(dt, { girls });
    for (const c of g.companions) c.setSleevesUp(this.sleeves.up(c.character.id) && rollsUp(c.outfit));
  }

  /** The debug panel and console: her sleeves up or down now (the next stretch of work or warmth, or of neither, moves them again). */
  setSleeves(id: string, up: unknown, hold = 120): void {
    this.sleeves.set(id, up, hold);
    const c = this.girl(id);
    c?.setSleevesUp(!!up && rollsUp(c.outfit));
  }

  /** The debug panel: her jumper tied round her waist, or back on; or why not. */
  toggleTie(id: string): string {
    const j = this.g.jumpers;
    const jumper = j.worn[id];
    if (!jumper) return 'none';
    if (j.isTied(id)) {
      delete j.tied[id];
      this.handleJumperEvent({ type: 'untie', girl: id, jumper });
      return 'on';
    }
    j.tied[id] = true;
    this.handleJumperEvent({ type: 'tie', girl: id, jumper });
    return 'tied';
  }

  /** The debug panel: she takes her coat to the nearest quad's front rack or gate and leaves it there, however far. Returns where, or null. */
  leaveCoat(id: string): RailSpot | null {
    const coat = this.g.coats.worn[id];
    const c = this.girl(id);
    if (!coat || !c) return null;
    const here = c.root.position;
    const spot = this.spots().sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z))[0];
    if (!spot) return null;
    this.handleCoatEvent({ type: 'sling', girl: id, jumper: coat, spot: { kind: spot.kind, id: spot.id } });
    return spot;
  }

  /** What she has done with her jumper, for the panel and console. */
  describeJumper(id: string): string {
    const j = this.g.jumpers;
    if (j.pending[id]) return j.pending[id].kind === 'fetch' ? 'on her way to the rack for one' : 'on her way to hang it up';
    if (!j.worn[id]) return 'none';
    return j.isTied(id) ? 'tied round her waist' : 'on';
  }
}

/** A gate in the farm's list (each one there is a gate). */
function gateOf(o: LayersGate | null | undefined): LayersGate {
  if (!o) throw new TypeError('a gap in the farm\'s gates');
  return o;
}

/** A unit's quad: every unit the girls know has one. */
function quadOf(u: LayersUnit): NonNullable<LayersUnit['quad']> {
  if (!u.quad) throw new TypeError(`unit ${u.id} has no quad`);
  return u.quad;
}
