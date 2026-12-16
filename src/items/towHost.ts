// The winch, the tow rope and the tow chain in the running game: the debug buttons that hook them on, what takes them out of your hand,
// and the trunk you look at with the winch hook (items/winch.ts, towRope.ts, chain.ts, winchAnchor.ts). game.js builds this as `this.towing`,
// keeps the three items themselves on itself. updateWinch(), updateChain() and updateTowRope() are run each frame by their features
// (items/winchFeature.ts, chainFeature.ts, towRopeFeature.ts).

import * as THREE from 'three';
import { pickTree } from './winchAnchor.ts';
import type { Anchor } from './winchAnchor.ts';
import type { Winch, WinchQuad } from './winch.ts';
import type { TowRope } from './towRope.ts';
import type { Chain } from './chain.ts';

/** A vehicle, as the tow kit reads it: its name, what kind it is, and its quad (where the rope's mug anchor says a rack). */
export interface TowUnit {
  label: string;
  spec: { tractor?: unknown, landRover?: unknown, car?: unknown, utv?: unknown };
  quad: WinchQuad & { mugAnchor?: unknown };
}

/** A girl, as the tow rope's snatch reads her: driving a towed quad, and her drive's events. */
interface TowGirl {
  fsm: { is(state: string): boolean };
  quad: unknown;
  drive?: { towing?: boolean } | null;
  driveEvents: string[];
}

/** The game, as the tow host reads it. */
export interface TowGame {
  winch?: Winch | null;
  towRope: TowRope;
  bigs: { chains(): Pick<Chain, 'state' | 'params' | 'stow' | 'distanceFrom' | 'update'>[] };
  camera: THREE.Object3D;
  units: TowUnit[];
  player: { isRiding: boolean, position: THREE.Vector3 };
  hud: { toast(text: string): void };
  companions: TowGirl[];
  boardUnit: unknown;
  winchReel?: boolean;
  menu: { isOpen: boolean };
  input: { isDown(key: string): boolean };
}

export class TowHost {
  declare g: TowGame;

  constructor(game: TowGame) {
    this.g = game;
  }

  /** The debug panel's winch button: the green's winch onto this vehicle (or, on the green itself, onto the nearest tree), or off again. */
  debugWinch(unit: TowUnit): string {
    const w = this.g.winch;
    if (!w) return 'No winch in this game';
    const onIt = unit === w.unit ? !!w.anchor : w.target === unit.quad;
    if (w.state === 'hooked' && onIt) {
      w.stow();
      return 'Winch off';
    }
    w.stow();
    w.take(this.g.camera);
    if (unit !== w.unit) {
      w.hookOn(unit.quad);
      return `Winch hooked on the ${unit.label}${w.selfPull ? `: the ${w.unit.label} pulls itself up to it` : ''}`;
    }
    const at = w.quad.position;
    const tree: { a: Anchor, d: number } | undefined = w.anchors.map((a) => ({ a, d: Math.hypot(a.x - at.x, a.z - at.z) })).sort((p, q) => p.d - q.d)[0];
    if (!tree || tree.d > 30) {
      w.stow();
      return 'No tree within 30 m';
    }
    w.hookTree(tree.a);
    return `Winch hooked on a tree ${Math.round(tree.d)} m away`;
  }

  /** The debug panel's tow rope button: hook the rope from the nearest utility quad onto this vehicle, or take it off again. */
  debugTowRope(unit: TowUnit): string {
    const r = this.g.towRope;
    if (r.state === 'hooked' && r.target === unit.quad) {
      r.stow();
      return 'Tow rope off';
    }
    const near: { u: TowUnit, d: number } | undefined = this.g.units
      .filter((u) => u !== unit && this.ropeQuadFor(u))
      .map((u) => ({ u, d: u.quad.position.distanceTo(unit.quad.position) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 8) return 'No utility quad within 8 m to tow it with';
    r.stow();
    r.take(this.g.camera, near.u.quad);
    r.hookOn(unit.quad);
    return `Tow rope from the ${near.u.label} to the ${unit.label}`;
  }

  /** A quad that carries the tow rope on its rack: a utility quad, not the green (its X is the winch) and not the tractor or the Tor or Crag. */
  ropeQuadFor(unit: TowUnit | null | undefined): boolean {
    return !!unit && unit !== this.g.winch?.unit && !unit.spec.tractor && !unit.spec.landRover && !unit.spec.car && !unit.spec.utv && !!unit.quad.mugAnchor;
  }

  /** The tow rope: it comes out of your hand if you go further than it reaches, or when you get on something; a snatch makes her on the dead quad shout. */
  updateTowRope(): void {
    const r = this.g.towRope;
    if (r.state === 'carried' && this.g.player.isRiding) r.stow();
    if (r.state === 'carried' && r.distanceFrom(this.g.player.position) > r.params.reach) {
      r.stow();
      this.g.hud.toast('The rope won\'t reach any further: the hook pulled out of your hand');
    }
    r.update();
    for (const e of r.events.splice(0)) {
      const girl = this.g.companions.find((c) => c.fsm.is('driving') && c.quad === r.target && c.drive?.towing);
      if (girl && e === 'snatch') girl.driveEvents.push('snatch');
    }
  }

  /** Each tractor's tow chain: it comes out of your hand if you go further than it reaches, or when you get on something. */
  updateChain(): void {
    for (const c of this.g.bigs.chains()) {
      if (c.state === 'carried' && this.g.player.isRiding) c.stow();
      if (c.state === 'carried' && c.distanceFrom(this.g.player.position) > c.params.length) {
        c.stow();
        this.g.hud.toast('The chain won\'t reach any further: the hook pulled out of your hand');
      }
      c.update();
    }
  }

  /** The winch: the cable's reach, and winding in while X is held by the green (or on it). */
  updateWinch(dt = 0): void {
    const w = this.g.winch;
    if (!w) return;
    if (w.state === 'carried' && this.g.player.isRiding) w.stow();
    if (w.state === 'carried' && w.distanceFrom(this.g.player.position) > w.params.length) {
      w.stow();
      this.g.hud.toast('The winch cable won\'t reach any further: the hook pulled out of your hand');
    }
    const onIt = this.g.boardUnit === w.unit;
    const near = !this.g.player.isRiding && w.distanceFrom(this.g.player.position) < w.params.remoteReach;
    this.g.winchReel = w.state === 'hooked' && (onIt || near) && !this.g.menu.isOpen && this.g.input.isDown('KeyX');
    w.update(dt);
  }

  /** The trunk you are looking at while you hold the winch hook (or have it on a tree), if any. */
  winchTreeLooked(): Anchor | null {
    const w = this.g.winch;
    if (!w || this.g.player.isRiding || !(w.state === 'carried' || w.anchor)) return null;
    const origin = this.g.camera.getWorldPosition(new THREE.Vector3());
    const dir = this.g.camera.getWorldDirection(new THREE.Vector3());
    return pickTree(w.anchors, origin, dir, 6);
  }
}
