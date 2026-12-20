// The girls tidying up after you, in the running game (#517 moved it out of game.ts): what is out of place and left, who is free to see to it, and
// walking her there to shut the gate, carry the can home, hang the helmet on its hooks or put a tool back (npc/tidyUp.ts decides; this does it).
// game.ts builds this as `this.tidyUpHost` and calls update() inside the frame guard.

import { defineFeature } from '../core/feature.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { isObjectLike } from '../core/saveData.ts';
import type { TidyGirl, TidyGo, TidyThing, TidyUp } from './tidyUp.ts';

interface Flat { x: number, z: number }

/** A girl, as tidying reads her. */
interface TidyUpGirl {
  character: { id: string };
  root: { position: Flat };
  params: { tidyUpWeight?: number };
  voice: { say(key: string, o?: object): unknown };
  availability(): { free: boolean };
  sneakTo(at: Flat, arrived: () => void, stay?: number, way?: { via: unknown, out: unknown }): boolean;
}

/** A gate on the farm, as she shuts it. */
interface TidyGate extends Flat {
  id: string;
  isOpen: boolean;
  set(open: boolean, blockers: Flat[]): { ok: boolean };
}

/** A jerry can, as the tidy-up finds it: the game keeps each on a field named by its key in `canHomes`. */
interface LooseCan {
  held?: unknown;
  carried?: unknown;
  model: { parent: unknown, position: Flat };
}

const isLooseCan = (v: unknown): v is LooseCan => isObjectLike(v) && isObjectLike(v.model);

/** What the tidy-up reads of the game. */
export interface TidyUpGame {
  canHomes: Record<string, Flat & { yaw: number }>;
  carryThing(girl: TidyUpGirl, thing: LooseCan, kind: string, home: Flat & { yaw: number }, done: () => void): boolean;
  companions: TidyUpGirl[];
  headgear: {
    girl(id: string): { place: string, x: number, z: number };
    leave(id: string, place: string, spot?: { x?: number, z?: number }): void;
    onHooks(): unknown;
  };
  helmetCarried: { owner: string, by: string } | null;
  helmetHooks: { show(on: unknown): void };
  helmetSeen: Record<string, unknown>;
  helmetView: { setLoose(id: string, where: null): void };
  rackLoads: { onRack(thing: LooseCan): boolean };
  scene: unknown;
  tidyUp: TidyUp;
  toolBoard: { carrying: unknown, tidyThings(): TidyThing[], dropCarried(): void, tidy(c: TidyUpGirl, thing: string, done: (ok: boolean) => void): void };
  trafficHost: {
    leftOpenGates(): TidyGate[];
    gate(id: string): TidyGate | undefined;
    blockers(): Flat[];
    gateStand: number;
    minder: { taken(): void };
  };
  world: { layout: { helmetHooks: { stand: Flat, door: { in: unknown, out: unknown } } } };
}

const NEEDS = [
  'canHomes', 'carryThing', 'companions', 'headgear', 'helmetCarried', 'helmetHooks', 'helmetSeen', 'helmetView', 'rackLoads', 'scene',
  'tidyUp', 'toolBoard', 'trafficHost', 'world',
] as const;

const isTidyUpGame = (g: object): g is TidyUpGame => hasAll(g, NEEDS);

export class TidyUpHost {
  declare late: LateGame<TidyUpGame>;

  /** Checked when first used: the racks and the tool board are made after the features are set up. */
  constructor(game: object) {
    this.late = new LateGame(game, isTidyUpGame, 'updateTidyUp needs the gates, the cans, the helmets, the tool board and the girls');
  }

  get g(): TidyUpGame {
    return this.late.get();
  }

  /** What is out of place and left (npc/tidyUp.ts): a gate open with nobody near, a can away from where it lives, a helmet on the ground. */
  things(): TidyThing[] {
    const out: TidyThing[] = this.g.trafficHost.leftOpenGates().map((gt) => ({ id: `gate:${gt.id}`, kind: 'gate', x: gt.x, z: gt.z }));
    for (const [key, home] of Object.entries(this.g.canHomes)) {
      const can: unknown = Reflect.get(this.g, key);
      if (!isLooseCan(can)) throw new TypeError(`TidyUpHost: no can at ${key}`); // as reading whether it was held would have thrown
      if (can.held || can.carried || can.model.parent !== this.g.scene || this.g.rackLoads.onRack(can)) continue;
      const at = can.model.position;
      if (this.g.tidyUp.canOutOfPlace(at, home)) out.push({ id: `can:${key}`, kind: 'can', x: at.x, z: at.z });
    }
    for (const c of this.g.companions) {
      const h = this.g.headgear.girl(c.character.id);
      if (h.place === 'ground') out.push({ id: `helmet:${c.character.id}`, kind: 'helmet', x: h.x, z: h.z });
    }
    out.push(...this.g.toolBoard.tidyThings()); // a tool left lying (#517)
    return out;
  }

  context(): { girls: TidyGirl[] } {
    return { girls: this.g.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, weight: c.params.tidyUpWeight ?? 0 })) };
  }

  update(dt: number): void {
    this.g.tidyUp.update(dt, this.things());
    if (this.g.helmetCarried && !this.g.tidyUp.job) this.dropHelmet(); // she was called away with it in her hand
    if (this.g.toolBoard.carrying && !this.g.tidyUp.job) this.g.toolBoard.dropCarried(); // and so with a tool
  }

  /** The helmet she picked up goes back down where she stands (she couldn't get it to the hooks). */
  dropHelmet(): void {
    const carried = this.g.helmetCarried;
    if (!carried) throw new TypeError('TidyUpHost.dropHelmet: no helmet in her hand'); // as taking its owner apart would have thrown
    const { owner, by } = carried;
    this.g.helmetCarried = null;
    const at = this.g.companions.find((o) => o.character.id === by)?.root.position;
    if (at) this.g.headgear.leave(owner, 'ground', { x: at.x, z: at.z });
    this.g.helmetSeen[owner] = undefined;
  }

  /** She goes and puts it right: shuts the gate, carries the can home, or takes the helmet to the hooks (a choice she made, or the debug panel's). */
  handle(e: TidyGo | null | undefined): void {
    if (!e) return;
    const c = this.g.companions.find((o) => o.character.id === e.girl);
    const m = this.g.tidyUp;
    const t = m.out.get(e.thing);
    if (!c || !t) return m.cancel();
    const here = c.root.position;
    // A tool whose spot is unknown is NaN away, as the sums on undefined gave.
    const tx = t.x ?? NaN;
    const tz = t.z ?? NaN;
    const d = Math.hypot(here.x - tx, here.z - tz) || 1;
    const stand = (gap: number) => ({ x: tx + ((here.x - tx) / d) * gap, z: tz + ((here.z - tz) / d) * gap });
    const lines: Record<string, string | undefined> = { gate: 'tidyGate', can: 'tidyCan', helmet: 'tidyHelmet' };
    const line = lines[e.kind]; // a tool she puts back without a word (#517)
    if (line) c.voice.say(line, { urgent: true, force: true });
    const sec = (s: number) => s * 1000;
    if (e.kind === 'gate') {
      const gate = this.g.trafficHost.gate(e.thing.slice(5));
      const act = () => {
        if (!gate) throw new TypeError(`TidyUpHost: no gate ${e.thing}`); // as reading whether it was open would have thrown
        if (gate.isOpen && gate.set(false, this.g.trafficHost.blockers().filter((b) => Math.hypot(b.x - c.root.position.x, b.z - c.root.position.z) > 0.01)).ok && gate.id === 'grid') {
          this.g.trafficHost.minder.taken();
        }
        setTimeout(() => m.finished(), sec(1.2));
      };
      if (!c.sneakTo(stand(this.g.trafficHost.gateStand), act, m.p.jobTimeout - 5)) m.cancel();
    } else if (e.kind === 'can') {
      const key = e.thing.slice(4);
      const can: unknown = Reflect.get(this.g, key);
      const home = this.g.canHomes[key];
      const act = () => {
        if (!isLooseCan(can)) throw new TypeError(`TidyUpHost: no can at ${key}`); // as reading whether it was held would have thrown
        if (can.held || can.carried || can.model.parent !== this.g.scene || !this.g.carryThing(c, can, 'can', { x: home.x, z: home.z, yaw: home.yaw }, () => m.finished())) m.cancel();
      };
      if (!c.sneakTo(stand(0.9), act, m.p.jobTimeout - 5)) m.cancel();
    } else if (e.kind === 'tool') {
      this.g.toolBoard.tidy(c, e.thing, (ok) => (ok ? m.finished() : m.cancel())); // back on its outline, or in the toolbox (workshop/toolBoard.ts)
    } else {
      const owner = e.thing.slice(7);
      const hooks = this.g.world.layout.helmetHooks;
      const toHooks = () => {
        const go = c.sneakTo(hooks.stand, () => {
          this.g.helmetCarried = null;
          this.g.headgear.leave(owner, 'rack');
          this.g.helmetSeen[owner] = undefined;
          this.g.helmetHooks.show(this.g.headgear.onHooks());
          m.finished();
        }, m.p.jobTimeout - 5, { via: hooks.door.in, out: hooks.door.out });
        if (!go) this.dropHelmet();
      };
      const act = () => {
        if (this.g.headgear.girl(owner).place !== 'ground') return m.cancel();
        this.g.helmetCarried = { owner, by: e.girl };
        this.g.helmetView.setLoose(owner, null);
        setTimeout(toHooks, sec(0.8));
      };
      if (!c.sneakTo(stand(0.7), act, m.p.jobTimeout - 5)) m.cancel();
    }
  }
}

// On the feature list (src/features.ts, #1885): Amy going to shut a gate, put a can back, hang up a helmet or put a tool back.
export const tidyUpFeature = defineFeature({
  name: 'updateTidyUp',
  stage: 'world, weather and effects: boards',
  tier: 'tenth',
  why: 'notices',
  needs: [...NEEDS],
  field: 'tidyUpHost',
  setup: (game) => new TidyUpHost(game),
  update: (host, frame) => host.update(frame.dt),
});
