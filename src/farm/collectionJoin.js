// A sold vehicle leaving the farm in the day (#1348), the reverse of farm/deliveryJoin.js: what holds the mover up, the vehicle taken off everything that
// lets you or the girls use it when she takes it, and taken off the physics and the scene when she has driven it away. world/collectionHost.js calls these;
// tests/collectionJoin.test.js runs them over a stand-in game that holds the vehicle in every list the real one does.

import * as THREE from 'three';
import { collectHold } from './collection.js';

/** Why the mover can't take `unit` yet, or null (farm/collection.js collectHold), read off the game: you on it, a girl driving or sat on it, it rolling. */
export function holdOn(game, unit) {
  const q = unit.quad;
  const girls = game.companions ?? [];
  const her = girls.find((c) => c.quad === q && c.fsm?.is?.('mounting', 'seated', 'dismounting', 'driving', 'shuffling', 'starting', 'cranking', 'pushing'));
  const big = game.bigs?.of?.(unit);
  const inIt = big?.mount ? girls.find((c) => c.onHayRide && c.trailer === big.mount) : null;
  return collectHold({
    youOn: game.player?.isRiding && game.player.vehicle?.unit === unit,
    girlDriving: !!her?.fsm.is('driving', 'starting', 'cranking', 'pushing'),
    girlOn: !!(her || inIt),
    speed: q.speed ?? 0,
    loadedOn: !!q.loadedOn || winchOn(game.winch, unit) || !!game.leads?.ends?.includes(q) || roped(game, unit),
  });
}

/** Its winch's cable is out (in your hand or hooked on), or another's winch is hooked on it. A winch stowed on it holds nothing. */
function winchOn(winch, unit) {
  if (!winch || winch.state === 'stowed') return false;
  return winch.unit === unit || winch.target === unit.quad;
}

/** A tow rope or a tractor's chain on it, or its own rope or chain on another: towing or being towed (as game.js loadBlock reads it), or the physics would pull at a body that has gone. */
function roped(game, unit) {
  const q = unit.quad;
  const rope = game.towRope;
  if (q.towed || (rope && rope.state === 'hooked' && (rope.target === q || rope.puller === q))) return true;
  if (game.bigs?.chainOn?.(q)) return true;
  return game.bigs?.of?.(unit)?.chain?.state === 'hooked';
}

/** Asks a girl sat on it to get off (she stands beside it, as when she gets bored of a seat); one driving it, or riding in its back, is waited for. */
export function askOff(game, unit) {
  for (const c of game.companions ?? []) {
    if (c.quad === unit.quad && c.fsm?.is?.('seated')) c.requestStandBeside(unit.quad);
  }
}

/** True if anything in the game still holds `unit` (a test's check, and the console's). Names the first list that does, or null. */
export function stillHeld(game, unit) {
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

function within(target, root) {
  for (let o = target; o; o = o.parent) if (o === root) return true;
  return false;
}

/**
 * The mover has taken it (#1348): nobody can get on it or choose it from now, though it is still drawn and in `units` while she brings it to her trailer and
 * winches it up (held by `quad.pinned`, as a delivered one is). Its prompt and every prompt on it go, it leaves the girls' list or its `bigs` entry (anything
 * in its back is dropped out behind it, and returned for the host to finish), a trailer on its hook is unhitched, a pod on it goes back to the toolbox, it is
 * switched off, and it is no longer stocked.
 */
export function releaseCollected(game, unit) {
  const q = unit.quad;
  unit.collecting = true;
  unit.where = 'on the mover\'s trailer';
  game.trailerOf?.(q)?.unhitch();
  q.engine?.setIgnition?.(false);
  q.parkBrake = true;
  if (game.interaction) {
    if (game.interaction.focused && (game.interaction.focused.unit === unit || within(game.interaction.focused.target, q.model))) game.interaction.clear();
    game.interaction.items = game.interaction.items.filter((i) => i.unit !== unit && !within(i.target, q.model));
  }
  game.girlUnits = (game.girlUnits ?? []).filter((u) => u !== unit);
  const big = game.bigs?.list?.find((b) => b.unit === unit) ?? null;
  let spilled = null;
  if (big) {
    game.bigs.list.splice(game.bigs.list.indexOf(big), 1);
    if (big.cargo?.items?.length) {
      big.cargo.tipOut(new THREE.Vector3(0, 0, -1).transformDirection(q.model.matrixWorld).setY(0).normalize());
      spilled = big.cargo;
    }
    big.chain?.stow?.();
  }
  if (game.podRack) {
    game.podRack.takeOff(unit.id);
    game.podRack.quadIds = game.podRack.quadIds.filter((id) => id !== unit.id);
  }
  game.stockedIds = (game.stockedIds ?? []).filter((id) => id !== unit.id);
  const other = game.girlUnits[0] ?? game.units.find((u) => u !== unit && !u.collecting && !u.delivering) ?? null;
  for (const c of game.companions ?? []) {
    if (c.quad === q && other) c.quad = other.quad; // her quad to go back to is another now
    if (c.quads) c.quads = c.quads.filter((x) => x !== q); // and it is not hers to choose (game.js gives each girl her own copy of the list)
  }
  if (game.lastUnit === unit) game.lastUnit = other;
  if (game.homeUnit === unit) game.homeUnit = other;
  return { spilled };
}

/** She has driven away with it: it leaves `units`, its body leaves the physics and its model the scene. */
export function dropCollected(game, unit) {
  const q = unit.quad;
  q.pinned = null;
  game.units = game.units.filter((u) => u !== unit);
  const body = q.physics?.body;
  if (body && game.physics?.getRigidBody?.(body.handle)) game.physics.removeRigidBody(body);
  q.model?.removeFromParent();
  unit.collecting = false;
  unit.gone = true;
}
