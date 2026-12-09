// The wardrobe scene's line-up of everyone else (#867): one of each role (npc/roles.js) on the girls' model at her own height, dressed in what
// she is dealt today, stood in a row behind the girls facing you. Built the first time the scene asks and kept for the session, so running
// the scene again costs nothing; `scene end` takes them away. Only for looking at: nobody here moves, and the real ones are elsewhere.

import { CharacterRig } from '../npc/characterRig.js';
import { applyOutfit } from '../npc/outfit.js';
import { ROLES } from '../npc/roles.js';
import { neighbourOutfit } from '../world/neighbourLook.js';

/** Each figure in the row, left to right as you face them: every role once, and each lane kid by her place in the line. */
export function lineupOrder() {
  const out = [];
  for (const [id, role] of Object.entries(ROLES)) for (let slot = 0; slot < (role.slots ?? 1); slot++) out.push({ id, slot });
  return out;
}

const GAP = 1.15; // m between them

export class RoleLineup {
  constructor(g) {
    this.g = g;
    this.figures = [];
  }

  /** Stands them in a row `ahead` metres in front of `at` (you, facing +z), each facing back towards you. Returns a line saying who is where. */
  show(at, ahead = 6.5) {
    const g = this.g;
    if (!g.models?.companion || !g.roles) return ['the girls\' model is not loaded yet, so nobody else is lined up: run it again in a moment'];
    if (!this.figures.length) {
      for (const { id, slot } of lineupOrder()) {
        const rig = new CharacterRig(g.models.companion, ROLES[id].height);
        const { outfit, wears } = g.roles.dress(id, { slot, base: id === 'neighbour' ? neighbourOutfit() : {} });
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

  hide() {
    for (const f of this.figures) {
      f.rig.root.visible = false;
      f.rig.root.removeFromParent();
    }
  }
}
