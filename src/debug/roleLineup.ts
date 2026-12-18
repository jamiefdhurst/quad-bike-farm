// The wardrobe scene's line-up of everyone else (#867): one of each role (npc/roles.ts) on the girls' model at her own height, dressed in what
// she is dealt today, stood in a row behind the girls facing you. Built the first time the scene asks and kept for the session, so running
// the scene again costs nothing; `scene end` takes them away. Only for looking at: nobody here moves, and the real ones are elsewhere.

import type * as THREE from 'three';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, isOutfit } from '../npc/outfit.ts';
import { ROLES, type RolesToday } from '../npc/roles.ts';
import { neighbourOutfit } from '../world/neighbourLook.ts';

/** Each figure in the row, left to right as you face them: every role once, and each lane kid by her place in the line. */
/** The game as the line-up reads it. */
export interface LineupGame {
  models?: { companion?: CharacterModel | null } | null;
  roles?: Pick<RolesToday, 'dress'> | null;
  world: { heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
}

/** One figure in the row. */
interface Figure { id: string, slot: number, rig: CharacterRig, wears: string[] }

export function lineupOrder(): { id: string, slot: number }[] {
  const out: { id: string, slot: number }[] = [];
  for (const [id, role] of Object.entries(ROLES)) for (let slot = 0; slot < (role.slots ?? 1); slot++) out.push({ id, slot });
  return out;
}

const GAP = 1.15; // m between them

export class RoleLineup {
  declare g: LineupGame;
  declare figures: Figure[];

  constructor(g: LineupGame) {
    this.g = g;
    this.figures = [];
  }

  /** Stands them in a row `ahead` metres in front of `at` (you, facing +z), each facing back towards you. Returns a line saying who is where. */
  show(at: { x: number, z: number }, ahead = 6.5): string[] {
    const g = this.g;
    const model = g.models?.companion;
    const roles = g.roles;
    if (!model || !roles) return ['the girls\' model is not loaded yet, so nobody else is lined up: run it again in a moment'];
    if (!this.figures.length) {
      for (const { id, slot } of lineupOrder()) {
        const rig = new CharacterRig(model, ROLES[id].height);
        const { outfit, wears } = roles.dress(id, { slot, base: id === 'neighbour' ? neighbourOutfit() : {} });
        if (!isOutfit(outfit)) throw new TypeError(`${ROLES[id].label}'s outfit has a colour that is not one`);
        applyOutfit(rig, outfit);
        rig.play('Idle', { fade: 0 });
        this.figures.push({ id, slot, rig, wears });
      }
    }
    const n = this.figures.length;
    this.figures.forEach((f, i) => {
      const x = at.x + (i - (n - 1) / 2) * GAP;
      const z = at.z + ahead;
      f.rig.root.position.set(x, g.world.heightAt(x, z), z);
      f.rig.root.rotation.set(0, Math.atan2(at.x - x, at.z - z), 0);
      f.rig.root.visible = true;
      g.scene.add(f.rig.root);
      f.rig.update(1 / 60); // posed once from her idle: they stand still to be looked at
    });
    return [`behind them, left to right: ${this.figures.map((f) => (ROLES[f.id].slots ? `${ROLES[f.id].label} ${f.slot + 1}` : ROLES[f.id].label)).join(', ')}`];
  }

  hide(): void {
    for (const f of this.figures) {
      f.rig.root.visible = false;
      f.rig.root.removeFromParent();
    }
  }
}
