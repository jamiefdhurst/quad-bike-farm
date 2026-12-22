import * as THREE from 'three';
import { buildHelmet, buildGoggles, GOGGLE_LOOK } from '../npc/helmetModel.ts';
import { Parts } from './parts.ts';
import { addBolts } from './entranceKit.ts';
import { paintedBoardMaterial, workshopMaterial } from './kits/workshop.ts';

// The hooks by the barn's south wall (headgear.js): a board with four pegs, Amy's helmet, Jess's, yours, and your goggles hanging from the
// last. `show` says which helmets are hanging there (a girl who has hers, or you wearing yours, takes it off the peg).

const BOARD = { h: 0.16, d: 0.03 };
const BOARD_COLOUR = '#5b6e52'; // the barn's old green
// A hook: a 12 mm bar out from the board to `reach` (from the board's middle), bent up through `bend` and on up `tip` more.
const HOOK = { r: 0.006, reach: 0.11, bend: 0.022, tip: 0.018 };
const steel = workshopMaterial('steel', { oil: 0.1, dust: 0.2 });
const hookPaint = workshopMaterial('paint', { colour: '#2b2d2c', chips: 0.6, dust: 0.2 });

/** Pegs along the board, in x, for the items in order. */
export const HOOK_ITEMS = ['amy', 'jess', 'you', 'goggles'];

/** The hooks' board in the layout (`layout.helmetHooks`): where it is, how long, how high its pegs are and which way it faces. */
export interface HooksLayout { x: number; z: number; y: number; length: number; yaw?: number }

export class HelmetHooks {
  declare layout: HooksLayout;
  declare group: THREE.Group;
  declare items: Record<string, THREE.Group>;
  declare proxies: Record<string, THREE.Mesh>;

  constructor(scene: THREE.Object3D, layout: { helmetHooks: HooksLayout }, heightAt: (x: number, z: number) => number) {
    const h = layout.helmetHooks;
    this.layout = h;
    const floor = heightAt(h.x, h.z);
    this.group = new THREE.Group();
    this.group.name = 'helmetHooks';
    this.group.position.set(h.x, floor, h.z);
    this.group.rotation.y = Math.PI + (h.yaw ?? 0); // the board is on the wall at +z and its front faces -z, into the barn (turned with it)
    // The board (#738): a painted plank screwed to the wall at its ends, worn at its edges and darker where each helmet rubs, and on it a bent
    // steel hook for each thing, screwed on through a little plate, its end turned up so a strap stays on, worn back to the steel at the bend.
    const gap = h.length / HOOK_ITEMS.length;
    const parts = new Parts();
    parts.add(paintedBoardMaterial(BOARD_COLOUR, HOOK_ITEMS.map((_, i) => (i + 0.5) / HOOK_ITEMS.length), h.length, BOARD.h), new THREE.BoxGeometry(h.length, BOARD.h, BOARD.d), 0, h.y, 0);
    const face = BOARD.d / 2;
    const screws = [-1, 1].flatMap((s) => [-1, 1].map((t): [number, number, number] => [s * (h.length / 2 - 0.05), h.y + t * 0.05, face]));
    addBolts(parts, steel, screws, [0, 0, 1], 0.009, { washer: false, kind: 'dome' });
    HOOK_ITEMS.forEach((_, i) => {
      const x = -h.length / 2 + gap * (i + 0.5);
      parts.add(hookPaint, new THREE.BoxGeometry(0.03, 0.065, 0.004), x, h.y, face + 0.002);
      addBolts(parts, steel, [[x, h.y + 0.022, face + 0.004], [x, h.y - 0.022, face + 0.004]], [0, 0, 1], 0.007, { washer: false, kind: 'dome' });
      const out = face + 0.004;
      parts.rod(hookPaint, [x, h.y, out], [x, h.y, HOOK.reach - HOOK.bend], HOOK.r, HOOK.r, 8);
      const bend = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x, h.y, HOOK.reach - HOOK.bend), new THREE.Vector3(x, h.y, HOOK.reach), new THREE.Vector3(x, h.y + HOOK.bend, HOOK.reach),
      );
      parts.add(steel, new THREE.TubeGeometry(bend, 6, HOOK.r, 8)); // the paint worn through where the straps pull
      parts.rod(hookPaint, [x, h.y + HOOK.bend, HOOK.reach], [x, h.y + HOOK.bend + HOOK.tip, HOOK.reach], HOOK.r, HOOK.r, 8);
      parts.add(hookPaint, new THREE.SphereGeometry(HOOK.r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), x, h.y + HOOK.bend + HOOK.tip, HOOK.reach); // its rounded end
    });
    const fixed = parts.build();
    fixed.name = 'hooksBoard';
    this.group.add(fixed);
    this.items = {};
    this.proxies = {};
    HOOK_ITEMS.forEach((id, i) => {
      const x = -h.length / 2 + gap * (i + 0.5);
      const item = id === 'goggles' ? this.hangGoggles() : this.hangHelmet(id);
      item.position.set(x, id === 'goggles' ? h.y - 0.06 : h.y + 0.005, 0.12);
      this.group.add(item);
      this.items[id] = item;
      // What you look at to take it: a box round the peg and what hangs from it.
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(gap * 0.9, 0.34, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.set(x, h.y - 0.05, 0.12);
      this.group.add(proxy);
      this.proxies[id] = proxy;
    });
    scene.add(this.group);
    this.group.updateMatrixWorld(true);
  }

  /** A helmet hung by its strap: dome up on the peg, facing into the barn, tipped back a little against the board. */
  hangHelmet(who: string): THREE.Group {
    const g = new THREE.Group();
    const helmet = buildHelmet(who);
    helmet.rotation.set(-0.35, 0, 0);
    g.add(helmet);
    return g;
  }

  hangGoggles(): THREE.Group {
    const g = new THREE.Group();
    const gg = buildGoggles(GOGGLE_LOOK, 0.06);
    gg.rotation.x = -0.2;
    g.add(gg);
    return g;
  }

  /** Shows what is hanging there: `ids` among 'amy', 'jess', 'you' and 'goggles'. */
  show(ids: readonly string[]): void {
    for (const [id, item] of Object.entries(this.items)) item.visible = ids.includes(id);
  }
}
