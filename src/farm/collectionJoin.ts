// A sold vehicle leaving the farm in the day (#1348), the reverse of farm/deliveryJoin.ts: what holds the mover up, the vehicle taken off everything that
// lets you or the girls use it when she takes it, and taken off the physics and the scene when she has driven it away. visitors/collectionHost.ts calls these;
// tests/collectionJoin.test.js runs them over a stand-in game that holds the vehicle in every list the real one does.

import * as THREE from 'three';
import { collectHold, type CollectHold } from './collection.ts';

/** A scene object, as far as the collection walks up its parents. */
interface Node { parent: Node | null }
/** A vehicle's quad, as the collection reads and changes it. */
interface CollectQuad {
  /** The body's velocity, m/s; its up and down part left out of whether it is moving (#1911). */
  velocity?: { x: number, y: number, z: number };
  loadedOn?: unknown;
  towed?: unknown;
  parkBrake?: boolean;
  pinned?: unknown;
  engine?: { setIgnition?(on: boolean): void } | null;
  model: THREE.Object3D;
  physics?: { body?: { handle: number } | null, tail?: { body: { handle: number } } } | null;
}
/** A vehicle the mover collects. */
export interface CollectUnit { id: string, quad: CollectQuad, collecting?: boolean, delivering?: boolean, gone?: boolean, where?: string }
/** A girl, as the collection reads her: what she sits on or drives, and whether she is on a hay ride. */
interface CollectGirl {
  quad?: CollectQuad;
  quads?: CollectQuad[];
  fsm?: { is?(...states: string[]): boolean };
  onHayRide?: boolean;
  trailer?: unknown;
  requestStandBeside(quad: CollectQuad): void;
}
/** A big vehicle's entry in `bigs` (vehicle/bigFleet.ts). */
interface CollectBig {
  unit: CollectUnit;
  mount?: unknown;
  chain?: { state?: string, stow?(): void } | null;
  cargo?: { items?: unknown[], tipOut(dir: THREE.Vector3): void } | null;
}
/** A prompt on the interaction's list. */
interface Prompt { unit?: CollectUnit, target: Node | null }
/** What the collection reads and changes on the game. */
export interface CollectGame {
  companions?: CollectGirl[];
  bigs?: { of?(unit: CollectUnit): CollectBig | null | undefined, chainOn?(q: CollectQuad): unknown, list?: CollectBig[] };
  player?: { isRiding?: boolean, vehicle?: { unit?: CollectUnit } | null };
  winch?: { state?: string, unit?: CollectUnit, target?: CollectQuad } | null;
  leads?: { ends?: CollectQuad[] } | null;
  towRope?: { state?: string, target?: CollectQuad, puller?: CollectQuad } | null;
  girlUnits?: CollectUnit[];
  stockedIds?: string[];
  interaction?: { items: Prompt[], focused?: Prompt | null, clear(): void } | null;
  podRack?: { quadIds: string[], takeOff(id: string): unknown } | null;
  lastUnit?: CollectUnit | null;
  homeUnit?: CollectUnit | null;
  trailerOf?(q: CollectQuad): { unhitch(): void } | null | undefined;
  units: CollectUnit[];
  physics?: { getRigidBody?(handle: number): unknown, removeRigidBody(body: unknown): void } | null;
}

/** The girls and the big vehicles, as finding who is on one reads them. */
export interface GirlsOnGame {
  companions?: { quad?: unknown, fsm?: { is?(...names: string[]): boolean } | null, onHayRide?: unknown, trailer?: unknown }[] | null;
  bigs?: { of?(unit: unknown): { mount?: unknown } | null | undefined } | null;
}

/** The girl on `unit`, at its controls, sat on it, getting on or off it or in its other seat; none is undefined. */
export function girlOnIt(game: GirlsOnGame, unit: { quad: unknown }): NonNullable<GirlsOnGame['companions']>[number] | undefined {
  const girls = game.companions ?? [];
  const big = game.bigs?.of?.(unit);
  return girls.find((c) => c.quad === unit.quad && c.fsm?.is?.('mounting', 'seated', 'dismounting', 'driving', 'shuffling', 'starting', 'cranking', 'pushing'))
    ?? (big?.mount ? girls.find((c) => c.onHayRide && c.trailer === big.mount) : undefined);
}

/** Why the mover can't take `unit` yet, or null (farm/collection.ts collectHold), read off the game: you on it, a girl driving or sat on it, it rolling. */
export function holdOn(game: CollectGame, unit: CollectUnit): CollectHold | null {
  const q = unit.quad;
  const v = q.velocity;
  const her = girlOnIt(game, unit);
  return collectHold({
    youOn: game.player?.isRiding && game.player.vehicle?.unit === unit,
    girlDriving: her?.quad === q && !!her.fsm?.is?.('driving', 'starting', 'cranking', 'pushing'),
    girlOn: !!her,
    // Its speed across the ground: one settling on its springs, or let go a hand's breadth up and dropping onto them, is not rolling away (#1911).
    speed: v ? Math.hypot(v.x, v.z) : 0,
    loadedOn: !!q.loadedOn || winchOn(game.winch, unit) || !!game.leads?.ends?.includes(q) || roped(game, unit),
  });
}

/** Its winch's cable is out (in your hand or hooked on), or another's winch is hooked on it. A winch stowed on it holds nothing. */
function winchOn(winch: CollectGame['winch'], unit: CollectUnit): boolean {
  if (!winch || winch.state === 'stowed') return false;
  return winch.unit === unit || winch.target === unit.quad;
}

/** A tow rope or a tractor's chain on it, or its own rope or chain on another: towing or being towed (as game.ts loadBlock reads it), or the physics would pull at a body that has gone. */
function roped(game: CollectGame, unit: CollectUnit): boolean {
  const q = unit.quad;
  const rope = game.towRope;
  if (q.towed || (rope && rope.state === 'hooked' && (rope.target === q || rope.puller === q))) return true;
  if (game.bigs?.chainOn?.(q)) return true;
  return game.bigs?.of?.(unit)?.chain?.state === 'hooked';
}

/** Asks a girl sat on it to get off (she stands beside it, as when she gets bored of a seat); one driving it, or riding in its back, is waited for. */
export function askOff(game: CollectGame, unit: CollectUnit): void {
  for (const c of game.companions ?? []) {
    if (c.quad === unit.quad && c.fsm?.is?.('seated')) c.requestStandBeside(unit.quad);
  }
}

/** True if anything in the game still holds `unit` (a test's check, and the console's). Names the first list that does, or null. */
export function stillHeld(game: CollectGame, unit: CollectUnit): string | null {
  if (game.girlUnits?.includes(unit)) return 'girlUnits';
  if (game.bigs?.list?.some((b) => b.unit === unit)) return 'bigs';
  if (game.stockedIds?.includes(unit.id)) return 'stockedIds';
  if (game.interaction?.items?.some((i) => i.unit === unit || within(i.target, unit.quad.model))) return 'interaction';
  if (game.podRack?.quadIds?.includes(unit.id)) return 'podRack';
  if (game.companions?.some((c) => c.quad === unit.quad)) return 'a girl\'s quad';
  if (game.companions?.some((c) => c.quads?.includes(unit.quad))) return 'a girl\'s quads to choose from';
  if (game.lastUnit === unit) return 'lastUnit';
  if (game.homeUnit === unit) return 'homeUnit';
  if (game.trailerOf?.(unit.quad)) return 'a trailer on its hook';
  return null;
}

function within(target: Node | null | undefined, root: unknown): boolean {
  for (let o = target; o; o = o.parent) if (o === root) return true;
  return false;
}

/**
 * The mover has taken it (#1348): nobody can get on it or choose it from now, though it is still drawn and in `units` while she brings it to her trailer and
 * winches it up (held by `quad.pinned`, as a delivered one is). Its prompt and every prompt on it go, it leaves the girls' list or its `bigs` entry (anything
 * in its back is dropped out behind it, and returned for the host to finish), a trailer on its hook is unhitched, a pod on it goes back to the toolbox, it is
 * switched off, and it is no longer stocked.
 */
export function releaseCollected(game: CollectGame, unit: CollectUnit): { spilled: CollectBig['cargo'] } {
  const q = unit.quad;
  unit.collecting = true;
  unit.where = 'on the mover\'s trailer';
  game.trailerOf?.(q)?.unhitch();
  q.engine?.setIgnition?.(false);
  q.parkBrake = true;
  const interaction = game.interaction;
  if (interaction) {
    if (interaction.focused && (interaction.focused.unit === unit || within(interaction.focused.target, q.model))) interaction.clear();
    interaction.items = interaction.items.filter((i) => i.unit !== unit && !within(i.target, q.model));
  }
  const girlUnits = (game.girlUnits ?? []).filter((u) => u !== unit);
  game.girlUnits = girlUnits;
  const list = game.bigs?.list;
  const big = list?.find((b) => b.unit === unit) ?? null;
  let spilled: CollectBig['cargo'] = null;
  if (list && big) {
    list.splice(list.indexOf(big), 1);
    if (big.cargo?.items?.length) {
      big.cargo.tipOut(new THREE.Vector3(0, 0, -1).transformDirection(q.model.matrixWorld).setY(0).normalize());
      spilled = big.cargo;
    }
    big.chain?.stow?.();
  }
  const podRack = game.podRack;
  if (podRack) {
    podRack.takeOff(unit.id);
    podRack.quadIds = podRack.quadIds.filter((id) => id !== unit.id);
  }
  game.stockedIds = (game.stockedIds ?? []).filter((id) => id !== unit.id);
  const other = girlUnits[0] ?? game.units.find((u) => u !== unit && !u.collecting && !u.delivering) ?? null;
  for (const c of game.companions ?? []) {
    if (c.quad === q && other) c.quad = other.quad; // her quad to go back to is another now
    if (c.quads) c.quads = c.quads.filter((x) => x !== q); // and it is not hers to choose (game.ts gives each girl her own copy of the list)
  }
  if (game.lastUnit === unit) game.lastUnit = other;
  if (game.homeUnit === unit) game.homeUnit = other;
  return { spilled };
}

/** She has driven away with it: it leaves `units`, its body leaves the physics and its model the scene. */
export function dropCollected(game: CollectGame, unit: CollectUnit): void {
  const q = unit.quad;
  q.pinned = null;
  game.units = game.units.filter((u) => u !== unit);
  for (const body of [q.physics?.body, q.physics?.tail?.body]) if (body && game.physics?.getRigidBody?.(body.handle)) game.physics.removeRigidBody(body);
  q.model?.removeFromParent();
  unit.collecting = false;
  unit.gone = true;
}
