// Helmets and goggles (#1890, from game.ts): what headgear.js reads, the girls going to the hooks for theirs, each helmet put where headgear.js
// says it is (on her head, on a seat or on the ground), and yours on or off at the hooks. The game keeps a one-line method for each, as the
// helmets feature, the hooks' prompt, the panel and the console call them there. Tested on a stand-in game in tests/girlsActs.test.js.

import * as THREE from 'three';
import { girlOf, type ActGirl } from './actsGame.ts';
import type { DonParams, DonPose } from './helmetDon.ts';

/** A point on the ground. */
interface Flat { x: number, z: number }

/** A girl, as the helmets also reach her. */
export interface HelmetGirl extends ActGirl {
  helmetOnHead(worn: boolean, p: DonParams): DonPose | null;
  sneakTo(at: { x: number, z: number }, arrived: () => void, stay?: number, way?: { via?: Flat[], out?: Flat | null }): boolean;
}

/** Where headgear.js has one girl's helmet. */
interface HelmetPlace { place: string, riding?: boolean, vehicle?: string | null, x: number, z: number }

/** A helmet loose in the world: on the ground at x, z, or resting on a vehicle's seat. */
type Loose = { x: number, z: number } | { parent: THREE.Object3D, local: THREE.Vector3, yaw: number } | null;

/** What the helmet acts read of the game. */
export interface HelmetGame {
  companions: HelmetGirl[];
  units: { id: string, quad: { speed: number, position: THREE.Vector3, model: THREE.Object3D, riderAnchor?: THREE.Object3D | null } }[];
  player: { position: THREE.Vector3 };
  world: { layout: { helmetHooks: { stand: { x: number, z: number }, door: { in: Flat[], out: Flat } } } };
  headgear: {
    p: DonParams & { helmetFit: number, helmetLift: number };
    girl(id: string): HelmetPlace;
    put(id: string): void;
    leave(id: string, where: string): void;
    cancel(id: string): void;
    onHooks(): unknown;
    toggleHelmet(): boolean;
    toggleGoggles(): boolean;
  };
  helmetHooks: { show(on: unknown): void };
  helmetView: { setWorn(id: string, worn: boolean, goggles: boolean, fit: number, lift: number, don: DonPose | null): void, setLoose(id: string, where: Loose): void };
  helmetCarried?: { owner: string } | null;
  helmetSeen: Record<string, string | undefined>;
  hud: { toast(text: string, seconds?: number): void };
  girlRide(c: HelmetGirl): { id: string } | null;
}

/** What helmets need to know (npc/headgear.ts): the girls, what they're on and the vehicles' speeds. */
export function headgearContext(game: HelmetGame): object {
  const girls = game.companions.map((c) => {
    const ride = game.girlRide(c);
    const p = c.params;
    return {
      id: c.character.id, free: c.availability().free, riding: !!ride, vehicle: ride?.id ?? null, x: c.root.position.x, z: c.root.position.z,
      weight: p.helmetWeight, leave: p.helmetLeave, ground: p.helmetGround,
    };
  });
  const vehicles: Record<string, { speed: number, x: number, z: number }> = {};
  for (const u of game.units) vehicles[u.id] = { speed: u.quad.speed, x: u.quad.position.x, z: u.quad.position.z };
  return { girls, vehicles, hooks: game.world.layout.helmetHooks };
}

/** Acts on helmets (npc/headgear.ts): a girl going to the hooks to take hers down (a choice she made, or asked) or hang it back up, and a fall. */
export function handleHeadgearEvent(game: HelmetGame, e: { type: string, girl: string, place?: string, from?: string } | null): void {
  if (!e) return;
  const c = girlOf(game.companions, e.girl);
  if (!c) return;
  if (e.type === 'drop') return void c.voice.say('helmetFell', { chance: 0.7 });
  if (e.type === 'doff' && e.place === 'ground') return void c.voice.say('leaveItLying', { chance: 0.5 }); // Jess says so; Amy has no line for it
  if (e.type === 'don' && e.from === 'rack') return void game.helmetHooks.show(game.headgear.onHooks());
  if (e.type !== 'fetch' && e.type !== 'hang') return;
  const hooks = game.world.layout.helmetHooks;
  const act = e.type === 'fetch'
    ? (): void => {
        game.headgear.put(e.girl);
        c.voice.say('helmetOn', { urgent: true, chance: 0.9 });
        game.helmetHooks.show(game.headgear.onHooks());
      }
    : (): void => {
        game.headgear.leave(e.girl, 'rack');
        game.helmetHooks.show(game.headgear.onHooks());
      };
  if (!c.sneakTo(hooks.stand, act, 2.6, { via: hooks.door.in, out: hooks.door.out })) game.headgear.cancel(e.girl);
}

/** Puts each girl's helmet where headgear.js says it is: on her head, on a seat, on the ground, or not out. */
export function syncHelmets(game: HelmetGame): void {
  for (const c of game.companions) {
    const id = c.character.id;
    const g = game.headgear.girl(id);
    if (game.helmetCarried?.owner === id) continue; // in a girl's hand, on its way to the hooks (tidyUp)
    const p = game.headgear.p, on = c.helmetOnHead(g.place === 'head', p); // her ponytail under it, and seen putting it on (npc/helmetDon.ts, #196)
    game.helmetView.setWorn(id, g.place === 'head', id === 'jess' && !g.riding, p.helmetFit * c.params.helmetSize, p.helmetLift + c.params.helmetRaise, on);
    let where: Loose = null;
    let key = '';
    if (g.place === 'ground') {
      where = { x: g.x, z: g.z };
      key = `g${g.x.toFixed(1)},${g.z.toFixed(1)}`;
    } else if (g.place === 'seat') {
      const unit = game.units.find((u) => u.id === g.vehicle);
      const anchor = unit?.quad.riderAnchor;
      if (unit && anchor) {
        const local = unit.quad.model.worldToLocal(anchor.getWorldPosition(new THREE.Vector3()));
        where = { parent: unit.quad.model, local: local.add(new THREE.Vector3(0, 0.06, -0.3)), yaw: 0 };
        key = `s${g.vehicle}`;
      } else {
        g.place = 'ground'; // nowhere to rest it on that vehicle: it goes on the floor beside it
        g.x = unit?.quad.position.x ?? g.x;
        g.z = unit?.quad.position.z ?? g.z;
      }
    }
    if (game.helmetSeen[id] !== key) {
      game.helmetSeen[id] = key;
      game.helmetView.setLoose(id, where);
    }
  }
}

/** E at the hooks, and the debug panel and console: yours on or off. */
export function toggleYourGear(game: HelmetGame, what: string): boolean {
  const on = what === 'you' ? game.headgear.toggleHelmet() : game.headgear.toggleGoggles();
  game.helmetHooks.show(game.headgear.onHooks());
  const name = what === 'you' ? 'helmet' : 'goggles';
  game.hud.toast(on ? `Put your ${name} on` : `Hung your ${name} up`, 1.4);
  if (on && what === 'goggles') {
    const you = game.player.position;
    const c = game.companions.find((o) => Math.hypot(o.root.position.x - you.x, o.root.position.z - you.z) < 14 && o.availability().canRemark);
    c?.voice.say('gogglesOn', { chance: 0.7 });
  }
  return on;
}
