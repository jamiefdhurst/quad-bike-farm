// The kit line-up (#1895, `scene kits`): every piece of every kit (debug/kitList.ts), one of each kind, stood in rows by kit ahead of you with its
// name on a board in front of it, so a piece is judged by eye once and a session can see what there is. A kit's row starts with a board giving
// the kit's name; small pieces stand on a plinth at hand height. Built the first time the scene asks and kept for the session, so running it again
// costs nothing; `scene end` takes it away. Only for looking at: nothing here is part of the farm.
//
// It builds in play on purpose, as the wardrobe's line-up does (Jamie, 21 December 2026): tools/builtInPlay.mjs leaves out anything made with this
// file on its stack (LINEUP_FILE), and a kit piece built in play from anywhere else still fails.

import * as THREE from 'three';
import { KITS } from './kitList.ts';

/** The game as the line-up reads it. */
export interface KitLineupGame {
  world: { heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  renderer?: Pick<THREE.WebGLRenderer, 'compile'> | null;
  camera?: THREE.Camera | null;
}

/** One thing in the line-up before it is placed: its footprint (m across in x and deep in z) and whether it is small enough for a plinth. */
export interface LineupItem { w: number, d: number, small: boolean }

/** Where each item stands, in the line-up's own frame: x across, z away from you. */
export interface LineupSpot { x: number, z: number }

export const LINEUP = {
  gap: 0.8, // m between pieces in a row
  rowGap: 2.5, // m between one kit's row and the next
  rowWidth: 40, // m a row runs before it carries on in a row behind
  plinth: 0.8, // m high, the stand under a small piece
  small: 0.4, // m: a piece no bigger than this every way stands on a plinth
  board: 1.6, // m from the row's start to its first piece, for the kit's board
  depth: 90, // m deep at most: the next kit starts a column of its own to the right
  columnGap: 6, // m between columns
};

/**
 * Where every item stands: each kit starts a new row, its items left to right `gap` apart after the kit's board, carrying on in a row behind
 * when it would pass `rowWidth`; rows are `rowGap` apart, each as deep as its deepest item, and once a column is `depth` deep the next kit starts
 * a column to its right. Pure, so it is tested.
 */
export function lineupLayout(kits: readonly (readonly LineupItem[])[], p = LINEUP): { spots: LineupSpot[][], rows: LineupSpot[] } {
  const spots: LineupSpot[][] = [];
  const rows: LineupSpot[] = []; // where each kit's first row starts, for its board
  let z = 0;
  let left = 0; // the x of the column's left edge
  for (const items of kits) {
    if (z > 0 && z > p.depth) {
      left += p.rowWidth + p.columnGap;
      z = 0;
    }
    rows.push({ x: left, z });
    let x = p.board;
    let deep = 0;
    const mine: LineupSpot[] = [];
    for (const it of items) {
      if (x > p.board && x + it.w > p.rowWidth) {
        z += deep + p.rowGap;
        x = p.board;
        deep = 0;
      }
      mine.push({ x: left + x + it.w / 2, z: z + it.d / 2 });
      x += it.w + p.gap;
      deep = Math.max(deep, it.d);
    }
    spots.push(mine);
    z += Math.max(deep, 0.5) + p.rowGap;
  }
  return { spots, rows };
}

/** A board with `text` on it, `w` m wide, standing on two legs, its face towards -z (towards you). */
function board(text: string, w: number, h = 0.22, raised = 0.35): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f2efe4';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1d1d1b';
    let size = Math.round(c.height * 0.6);
    ctx.font = `${size}px sans-serif`;
    while (size > 8 && ctx.measureText(text).width > c.width * 0.94) {
      size -= 2;
      ctx.font = `${size}px sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  face.rotation.set(0.35, Math.PI, 0); // leant back a little, its face tipped up towards you, to be read from standing
  face.position.y = raised + h / 2;
  g.add(face);
  const leg = new THREE.BoxGeometry(0.03, raised + h / 2, 0.03).translate(0, (raised + h / 2) / 2, 0.02);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(leg, legMat);
    m.position.x = sx * (w / 2 - 0.05);
    g.add(m);
  }
  return g;
}

/** One built piece: what to stand and the name on its board. */
interface Built { object: THREE.Object3D, label: string, box: THREE.Box3 }

export class KitLineup {
  declare g: KitLineupGame;
  declare root: THREE.Group | null;
  declare count: number;

  constructor(g: KitLineupGame) {
    this.g = g;
    this.root = null;
    this.count = 0;
  }

  /** Every kit's pieces as built, by kit, each kind once. */
  build(): Built[][] {
    return KITS.map(({ kit }) => kit.pieces.flatMap((p) => (p.kinds ?? [undefined]).map((kind) => {
      const object = p.sample(kind);
      object.rotation.y += Math.PI; // a piece's front faces +z (a lamp, a texture's panel), and you look at the line-up along +z
      object.updateMatrixWorld(true);
      return { object, label: kind === undefined ? p.name : `${p.name} ${kind}`, box: new THREE.Box3().setFromObject(object) };
    })));
  }

  /** Stands the line-up ahead of `at` (you, facing +z), the first kit's row 4 m in front. Returns lines saying what is where. */
  show(at: { x: number, z: number }): string[] {
    const g = this.g;
    if (!this.root) {
      const built = this.build();
      const items = built.map((row) => row.map(({ box }) => {
        const w = box.isEmpty() ? 0.3 : box.max.x - box.min.x;
        const d = box.isEmpty() ? 0.3 : box.max.z - box.min.z;
        const h = box.isEmpty() ? 0.3 : box.max.y - box.min.y;
        return { w: Math.max(w, 0.5), d: Math.max(d, 0.3) + 0.6, small: Math.max(w, d, h) <= LINEUP.small };
      }));
      const { spots, rows } = lineupLayout(items);
      const root = new THREE.Group();
      root.name = 'kitLineup';
      const plinthGeo = new THREE.BoxGeometry(0.5, LINEUP.plinth, 0.5).translate(0, LINEUP.plinth / 2, 0);
      const plinthMat = new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.85 });
      const columns = Math.max(...rows.map((r) => r.x)) + LINEUP.rowWidth;
      const x0 = at.x + columns / 2; // looking along +z, +x is to your left: the line-up's x runs the other way, so it reads left to right
      const z0 = at.z + 4;
      built.forEach((row, k) => {
        const kitBoard = board(KITS[k].kit.name, 1.3, 0.3, 0.6);
        const bx = x0 - rows[k].x - 0.6;
        const bz = z0 + rows[k].z + 0.3;
        kitBoard.position.set(bx, g.world.heightAt(bx, bz), bz);
        root.add(kitBoard);
        row.forEach(({ object, label, box }, i) => {
          const s = spots[k][i];
          const x = x0 - s.x;
          const z = z0 + s.z + 0.3; // the board stands in the front 0.6 m of the spot
          const ground = g.world.heightAt(x, z);
          const small = items[k][i].small;
          const lift = small ? LINEUP.plinth : 0;
          if (small) {
            const plinth = new THREE.Mesh(plinthGeo, plinthMat);
            plinth.position.set(x, ground, z);
            root.add(plinth);
          }
          const cx = box.isEmpty() ? 0 : (box.min.x + box.max.x) / 2;
          const cz = box.isEmpty() ? 0 : (box.min.z + box.max.z) / 2;
          object.position.set(object.position.x + x - cx, object.position.y + ground + lift - (box.isEmpty() ? 0 : box.min.y), object.position.z + z - cz);
          root.add(object);
          const b = board(label, Math.min(Math.max(items[k][i].w, 0.6), 1.2), 0.12, 0.25);
          const fz = z - items[k][i].d / 2 + 0.25;
          b.position.set(x, g.world.heightAt(x, fz), fz);
          root.add(b);
          this.count++;
        });
      });
      // Nothing in it casts a shadow: the shadow pass would make a depth material for some pieces' materials in the render, after this file has
      // left the stack, where the built-in-play check counts it (tools/builtInPlay.mjs). It is for looking at, and still takes the farm's shadows.
      root.traverse((o) => { o.castShadow = false; });
      this.root = root;
    }
    this.root.visible = true;
    g.scene.add(this.root);
    // Its shader programs now, with this file on the stack, as `spawn` does: left to the next frame they are linked in the render, where the
    // built-in-play check (tools/builtInPlay.mjs, LINEUP_FILE) counts them against the game.
    if (g.renderer && g.camera && g.scene instanceof THREE.Scene) g.renderer.compile(this.root, g.camera, g.scene);
    const kits = KITS.length;
    return [`${this.count} pieces of ${kits} kits stand in rows ahead of you, a kit to a row, each named on its board; docs/kits.md lists them`];
  }

  hide(): void {
    if (!this.root) return;
    this.root.visible = false;
    this.root.removeFromParent();
  }
}
