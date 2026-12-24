// A new part fetched off the spares shelf before a job by hand fits it (#2189). While a job by hand still has a part to fit, that part
// glows on the parts rack (or its size's stack on the tyre rack) and E on it takes what the job wants into your hands, off the shelf's count
// there and then; E there again with it in your hands puts it back. It is held in view as a tool is, goes down at your feet with G, and can be
// put in the toolbox to carry out to the yard and taken out of its well by the vehicle. Whatever is off the shelf and not fitted goes back
// on it in a save (spares.ts toJSON), so nothing new is saved. The parts' models are the racks' own units, cloned at load, so nothing is
// built in play; the glow borrows the job by hand's material pool, as the open toolbox's does (yardGlow.ts).

import * as THREE from 'three';
import { holdInView, newPartHeight, newPartSize } from '../items/heldView.ts';
import { YardGlow } from './yardGlow.ts';
import { ON_SHELF, PARTS, PART_IDS, TYRE_IDS, newParts, type PartLot, type Spares } from './spares.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import type { MaterialPool } from '../core/materialPool.ts';

/** The job by hand, as the shelf asks what it still has to fit. */
interface WantingJob {
  stillWants(): { id: string, n: number } | null;
}

/** The game, as the new parts off the shelf read it. */
export interface NewPartsGame {
  scene: THREE.Object3D;
  camera: THREE.Object3D;
  interaction: ItemInteraction;
  handsFull: boolean;
  player: { isRiding: boolean, position: THREE.Vector3, yaw: number };
  world: { floorTopAt(x: number, z: number): number }; // the barn slab's top inside the barn, the ground outside
  input?: { wasPressed(code: string): boolean } | null;
  audioHub?: { useCue?(name: string): void } | null;
  bench?: { hand?: { hand: WantingJob | null, materials: MaterialPool } | null } | null;
  toolbox?: { proxy: THREE.Object3D, model: THREE.Object3D, held: boolean, carried?: boolean, open: number } | null;
}

/** The glow on the rack (#2220): by day the job's emissive on a white plug only whitened it, so a glowing part is drawn toward the glow's colour too. */
export const DEFAULT_NEW_PART_PARAMS = {
  glowStrength: 0.5, // the rack's pulse, times a job by hand's step part's (at 1 a tyre stack's top was a flat orange block with no tread)
  glowTint: 0.6, // how far a glowing part's own colour is drawn toward the glow's: lit, so a tyre keeps its tread, and steady, so by day it isn't lost at the pulse's foot
};
export type NewPartParams = typeof DEFAULT_NEW_PART_PARAMS;
export const NEW_PART_PARAM_RANGES = { glowStrength: [0, 2, 0.05], glowTint: [0, 1, 0.05] } as const;

/** How a part's copy is turned: held with a flat face to you, or lying on its broadest face. */
type Face = 'held' | 'lying';

/**
 * A model at its own size (the rack draws some bigger, a plug 2.2 times, to be seen across the barn), centred on its own middle, so the held
 * pose's `r` is how far it reaches from there (#2220). Held, a flat thing (a tyre, a tube, a boxed gasket) turns its broad face to you; lying,
 * anything lies on its broadest face (a plug on its side, a belt flat), as it would put down.
 */
function centred(model: THREE.Object3D, face: Face): { group: THREE.Group, r: number, h: number } {
  const group = new THREE.Group();
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.traverse((o) => (o.visible = true));
  model.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const dims = [s.x, s.y, s.z];
  const thin = dims.indexOf(Math.min(...dims));
  const flat = Math.min(...dims) < 0.5 * [...dims].sort((a, b) => a - b)[1];
  if (face === 'lying' && thin === 0) model.rotation.z = Math.PI / 2;
  if (face === 'lying' && thin === 2) model.rotation.x = Math.PI / 2;
  if (face === 'held' && flat && thin === 0) model.rotation.y = Math.PI / 2;
  if (face === 'held' && flat && thin === 1) model.rotation.x = Math.PI / 2;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const mid = box.getCenter(new THREE.Vector3());
  model.position.sub(mid);
  group.add(model);
  const size = box.getSize(new THREE.Vector3());
  return { group, r: size.length() / 2, h: size.y / 2 };
}

/** The racks, as built and placed in the barn: the parts rack's units by part and the tyre rack's stacks by size, and the tyre rack's target. */
export interface Racks {
  parts: THREE.Object3D;
  tyres: THREE.Object3D;
  tyreTarget: THREE.Object3D;
  unseen: THREE.Material; // the racks' own targets' unseen look, which ours share
}

export class NewParts {
  declare game: NewPartsGame;
  declare spares: Spares;
  declare unseen: THREE.Material;
  declare units: Record<string, THREE.Object3D[]>;
  declare models: Record<string, { held: THREE.Group, lying: THREE.Group, size: string, h: number }>;
  declare lyingProxies: Record<string, THREE.Mesh>;
  declare wellProxy: THREE.Mesh | null;
  declare glow: YardGlow;
  declare glowing: string;
  declare seen: string;
  declare params: NewPartParams;

  constructor(game: NewPartsGame, racks: Racks, spares: Spares) {
    this.game = game;
    this.params = { ...DEFAULT_NEW_PART_PARAMS };
    this.spares = spares;
    this.unseen = racks.unseen;
    const shown: Record<string, THREE.Object3D[]> = racks.parts.userData.shown ?? {};
    const stacks: Record<string, THREE.Mesh> = racks.tyres.userData.stacks ?? {};
    this.units = { ...shown, ...Object.fromEntries(Object.entries(stacks).map(([id, m]) => [id, [m]])) };
    this.models = {};
    this.lyingProxies = {};
    for (const id of ON_SHELF) {
      const unit = this.units[id]?.at(-1); // the last: a gasket's and a bearing's are boxed, where the first stands open in its tray
      if (!unit) continue;
      // A tyre is one of its stack's: the stack's own geometry and material, lying axle up as it does on the rack.
      const copy = (): THREE.Object3D => (unit instanceof THREE.InstancedMesh ? new THREE.Mesh(unit.geometry, unit.material) : unit.clone());
      const held = centred(copy(), 'held');
      const lying = centred(copy(), 'lying');
      this.models[id] = { held: held.group, lying: lying.group, size: newPartSize(held.r), h: held.h };
      held.group.name = `new-${id}`;
      lying.group.name = `new-${id}-lying`;
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), this.unseen);
      proxy.visible = false;
      game.scene.add(proxy);
      this.lyingProxies[id] = proxy;
      game.interaction.add({
        target: proxy,
        priority: 1,
        isAvailable: () => !game.player.isRiding && !game.handsFull && !!this.lying(id),
        prompt: () => `Pick up ${this.words(this.lying(id))}`,
        feedback: 'pickUp',
        interact: () => this.pickUp(id),
      });
    }
    racks.parts.updateMatrixWorld(true);
    racks.tyres.updateMatrixWorld(true);
    for (const id of PART_IDS) this.addRackAct(id, this.targetOver(this.units[id] ?? []), [id]);
    this.addRackAct('tyres', racks.tyreTarget, TYRE_IDS);
    this.wellProxy = null;
    this.addBoxActs();
    this.glow = new YardGlow();
    this.glowing = '';
    this.seen = '';
    this.sync();
  }

  /** What the job by hand on now still has to fit and how many, less what is already off the shelf for it; null with none. */
  wanted(): { id: string, n: number } | null {
    const w = this.game.bench?.hand?.hand?.stillWants() ?? null;
    if (!w) return null;
    const n = w.n - this.spares.outOf(w.id);
    return n > 0 ? { id: w.id, n } : null;
  }

  /** "the new spark plug", "the 2 new quad tyres". */
  words(lot: PartLot | null): string {
    if (!lot) return 'the new part';
    return lot.n === 1 ? `the new ${PARTS[lot.id].one}` : `the ${lot.n} new ${PARTS[lot.id].many}`;
  }

  /** The lot of `id` lying on the ground, or null. */
  lying(id: string): PartLot | null {
    return this.spares.out.find((l) => l.where === 'ground' && l.id === id) ?? null;
  }

  /** An unseen box over a part's units on the rack, to look at it by. */
  targetOver(units: THREE.Object3D[]): THREE.Mesh {
    const box = new THREE.Box3();
    for (const u of units) box.union(new THREE.Box3().setFromObject(u));
    const size = box.isEmpty() ? new THREE.Vector3(0.1, 0.1, 0.1) : box.getSize(new THREE.Vector3());
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.04, size.y + 0.04, size.z + 0.04), this.unseen);
    box.getCenter(proxy.position);
    this.game.scene.add(proxy);
    return proxy;
  }

  /** E on a part on the rack (or the tyre rack, for any size): take what the job wants, or put back what is in your hands. */
  addRackAct(name: string, target: THREE.Object3D, ids: string[]): void {
    const g = this.game;
    const mine = (id: string | undefined): boolean => !!id && ids.includes(id);
    const taking = (): { id: string, n: number } | null => {
      const w = this.wanted();
      return w && mine(w.id) && !g.handsFull && this.spares.has(w.id) ? w : null;
    };
    g.interaction.add({
      target,
      priority: 2, // over looking at the rack, which opens its order card
      isAvailable: () => !g.player.isRiding && (mine(this.spares.inHand?.id) || !!taking()),
      prompt: () => {
        const held = this.spares.inHand;
        if (held && mine(held.id)) return `Put ${this.words(held)} back on the ${PARTS[held.id].tyre ? 'tyre rack' : 'shelf'}`;
        const w = taking();
        return w ? `Take ${newParts(w.id, Math.min(w.n, this.spares.count(w.id)))}` : null;
      },
      feedback: () => (this.spares.inHand ? 'putDown' : 'pickUp'),
      interact: () => {
        if (this.spares.inHand) this.spares.putBack();
        else {
          const w = taking();
          if (w) this.spares.toHand(w.id, w.n);
        }
        this.sync();
      },
    });
    target.name ||= `newParts:${name}`;
  }

  /** The toolbox: a new part in your hands goes in it, to carry out to the yard, and comes out of its well where it stands open. */
  addBoxActs(): void {
    const g = this.game;
    const box = g.toolbox;
    if (!box) return;
    g.interaction.add({
      target: box.proxy,
      priority: 2,
      isAvailable: () => !g.player.isRiding && !!this.spares.inHand && !box.held && !box.carried,
      prompt: () => ({ action: `Put ${this.words(this.spares.inHand)} in the toolbox`, keys: [['G', 'Put it down']] }),
      feedback: 'putDown',
      interact: () => {
        const lot = this.spares.inHand;
        if (lot) this.spares.move(lot, 'box');
        this.sync();
      },
    });
    const well = box.model.userData.well;
    if (!(well instanceof THREE.Object3D)) return;
    this.wellProxy = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.1), this.unseen);
    this.wellProxy.position.set(0.1, 0.03, 0); // at the well's end, beside where a board tool put in it lies
    well.add(this.wellProxy);
    const inBox = (): PartLot | null => this.spares.out.find((l) => l.where === 'box') ?? null;
    g.interaction.add({
      target: this.wellProxy,
      priority: 2,
      isAvailable: () => !g.player.isRiding && !g.handsFull && box.open > 0.5 && !box.held && !box.carried && !!inBox(),
      prompt: () => `Take ${this.words(inBox())} out of the toolbox`,
      feedback: 'pickUp',
      interact: () => {
        const lot = inBox();
        if (lot) this.spares.move(lot, 'hand');
        this.sync();
      },
    });
  }

  /** E on a part lying where it was put down: back into your hands. */
  pickUp(id: string): void {
    const lot = this.lying(id);
    if (lot) this.spares.move(lot, 'hand');
    this.sync();
  }

  /** G: the new part in your hands goes down at your feet on the floor's top (the barn slab stands 11 mm proud of the ground, #2220), beside one of the same already lying there, which joins it. */
  putDown(): void {
    const lot = this.spares.inHand;
    if (!lot) return;
    const p = this.game.player.position;
    const yaw = this.game.player.yaw;
    const x = p.x - Math.sin(yaw) * 0.6;
    const z = p.z - Math.cos(yaw) * 0.6;
    const old = this.lying(lot.id);
    if (old) this.spares.move(old, 'hand', old.n); // the one already lying comes with it, so the two lie together where this one goes
    const all = this.spares.inHand;
    if (all) this.spares.move(all, 'ground', all.n, { x, z, yaw, y: this.game.world.floorTopAt(x, z) });
    this.game.audioHub?.useCue?.('putDown');
    this.sync();
  }

  /** Each part's model where its lot is: held in view, lying at your feet, or out of sight (on the shelf, in the toolbox, fitted). */
  sync(): void {
    const g = this.game;
    this.seen = this.spares.out.map((l) => `${l.id}${l.n}${l.where}`).join();
    for (const [id, m] of Object.entries(this.models)) {
      const held = this.spares.inHand?.id === id;
      if (held && m.held.parent !== g.camera) {
        g.camera.add(m.held);
        holdInView(m.held, `newPart:${m.size}`);
        m.held.position.y = newPartHeight(m.size, m.h); // by its own height, so the smaller ones of a size don't sink (#2220)
      } else if (!held) m.held.removeFromParent();
      const lot = this.lying(id);
      const proxy = this.lyingProxies[id];
      proxy.visible = !!lot;
      if (!lot) {
        m.lying.removeFromParent();
        continue;
      }
      const y = (lot.y ?? 0) + new THREE.Box3().setFromObject(m.lying.children[0]).getSize(new THREE.Vector3()).y / 2;
      if (m.lying.parent !== g.scene) g.scene.add(m.lying);
      m.lying.position.set(lot.x ?? 0, y, lot.z ?? 0);
      m.lying.rotation.set(0, lot.yaw ?? 0, 0);
      proxy.position.set(lot.x ?? 0, (lot.y ?? 0) + 0.08, lot.z ?? 0);
    }
  }

  /** Each frame: G puts a held part down, and the part the job wants glows on the rack until it is in your hands. */
  update(dt: number): void {
    if (this.spares.inHand && !this.game.player.isRiding && this.game.input?.wasPressed('KeyG')) this.putDown();
    const lots = this.spares.out.map((l) => `${l.id}${l.n}${l.where}`).join();
    if (lots !== this.seen) this.sync(); // moved by something else: a job fitting it, a farm loaded with it back on the shelf
    const pool = this.game.bench?.hand?.materials;
    const w = this.wanted();
    // The tint in the key too, so moving it in the Tune tab shows the glow again with it (it goes on as the glow is shown, #2220).
    const want = w && !this.spares.inHand && pool ? `${w.id}:${this.spares.count(w.id)}:${this.params.glowTint}` : '';
    if (want !== this.glowing) {
      this.glowing = want;
      this.glow.clear();
      if (want && w && pool) this.glow.show(this.meshesOf(w.id), pool, this.params.glowTint);
    }
    if (this.glow.lit) this.glow.tick(dt, this.params.glowStrength);
  }

  /** The meshes of a part's units on the rack that are there to see (as many as the shelf has), or its size's stack of tyres. */
  meshesOf(id: string): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const u of this.units[id] ?? []) {
      if (!u.visible) continue;
      u.traverseVisible((o) => {
        if (o instanceof THREE.Mesh && !Array.isArray(o.material) && 'emissive' in o.material) out.push(o);
      });
    }
    return out;
  }

  /** For the panel and the console: what is off the shelf and where. */
  describe(): string {
    const lots = this.spares.out.map((l) => `${l.n} ${l.n === 1 ? PARTS[l.id].one : PARTS[l.id].many} ${l.where === 'hand' ? 'in your hands' : l.where === 'job' ? 'laid at the job' : l.where === 'box' ? 'in the toolbox' : 'put down'}`);
    return lots.length ? lots.join(', ') : 'nothing off the shelf';
  }
}
