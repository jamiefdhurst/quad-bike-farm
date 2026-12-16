import * as THREE from 'three';
import { grime, seeded } from '../items/toolModels.ts';
import { TOOL_SHAPES } from '../items/toolShapes.ts';

// The tool board over the bench (#517): a sheet of perforated hardboard on battens off the wall, framed round with lath, a steel hook for each tool
// that lives on it and the tool's shape painted on the board behind it, so one taken down leaves its outline bare. Grimy round the hooks
// where hands have been. Origin on the floor under the middle of the board, its back against the wall, facing +z, as the key board is.

export const BOARD = { width: 1.1, height: 0.5, y: 1.5, depth: 0.006, batten: 0.02 };
const PX = 800; // texture pixels a metre
const HOLE = 0.025; // the hardboard's hole pitch

/** Where each tool hangs, by the origin of its own frame (its handle's end), across the board and up from its middle. */
export const BOARD_SLOTS: Record<string, { x: number, y: number }> = { // (a tool hung tip down, toolShapes.ts `flip`, hangs from here downwards)
  socketSet: { x: -0.33, y: -0.2 },
  footPump: { x: -0.09, y: -0.2 },
  hammer: { x: 0.11, y: -0.21 },
  tyreLevers: { x: 0.26, y: 0.1 },
  crossScrewdriver: { x: 0.385, y: 0.07 },
  pointsFile: { x: 0.475, y: 0.02 },
};

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });

/** A canvas's 2D context, which a browser always gives: a TypeError naming it if not. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the tool board\'s canvas has no 2D context');
  return ctx;
}

/** The height of a tool hung tip down's first peg, which every such tool has: a TypeError naming the tool if not, as reading it threw. */
function firstPegY(id: string): number {
  const peg = TOOL_SHAPES[id].pegs?.[0];
  if (!peg) throw new TypeError(`the ${id} hangs tip down with no peg`);
  return peg[1];
}

/** The board's face: brown hardboard, its holes in rows, each tool's shape painted on in white edged black, and grime where hands go. */
function boardTexture(random: () => number) {
  const w = Math.round(BOARD.width * PX);
  const h = Math.round(BOARD.height * PX);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = context2d(c);
  ctx.fillStyle = '#7d5d3e';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,235,205' : '50,32,18'},${0.03 + random() * 0.05})`;
    ctx.fillRect(random() * w, random() * h, 2 + random() * 30, 1 + random() * 2); // hardboard's fleck
  }
  const at = (x: number, y: number) => [(x + BOARD.width / 2) * PX, (BOARD.height / 2 - y) * PX];
  // The painted outlines, under the holes: each piece of the tool's shape padded round, in white, then the same in black a little bigger
  // underneath, so it reads as an edge.
  for (const [pad, colour] of [[0.009, '#141414'], [0.005, '#e9e4d6']] as const) {
    ctx.fillStyle = colour;
    for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
      const k = TOOL_SHAPES[id].flip ? -1 : 1; // a tool hung tip down has its outline turned half round with it
      for (const piece of TOOL_SHAPES[id].outline) {
        if (piece.length === 3) {
          const [cx, cy] = at(slot.x + k * piece[0], slot.y + k * piece[1]);
          ctx.beginPath();
          ctx.arc(cx, cy, (piece[2] + pad) * PX, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const [cx, cy] = at(slot.x + k * piece[0], slot.y + k * piece[1]);
          const rw = (piece[2] + pad * 2) * PX;
          const rh = (piece[3] + pad * 2) * PX;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-(piece[4] ?? 0));
          ctx.beginPath();
          ctx.roundRect(-rw / 2, -rh / 2, rw, rh, Math.min(rw, rh) * 0.25);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }
  // The holes, through the paint as well.
  ctx.fillStyle = 'rgba(18,12,8,0.85)';
  for (let y = HOLE / 2; y < BOARD.height; y += HOLE) {
    for (let x = HOLE / 2; x < BOARD.width; x += HOLE) {
      ctx.beginPath();
      ctx.arc(x * PX, y * PX, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Grime: heaviest round each hook, where the tools are lifted off, and fingerprints there.
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    const [cx, cy] = at(slot.x, slot.y + (TOOL_SHAPES[id].flip ? firstPegY(id) : TOOL_SHAPES[id].hang));
    ctx.save();
    ctx.translate(cx - 60, cy - 30);
    grime(ctx, 120, 90, random, 5);
    ctx.restore();
  }
  grime(ctx, w, h, random, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A batten's or the frame's timber: sawn softwood gone grey-brown. */
function timberTexture(random: () => number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = context2d(c);
  ctx.fillStyle = '#9b7b55';
  ctx.fillRect(0, 0, 256, 32);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,240,210' : '60,40,20'},${0.06 + random() * 0.1})`;
    ctx.fillRect(0, random() * 32, 256, 1); // the grain along the lath
  }
  grime(ctx, 256, 32, random, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A board hook: one steel rod out of its hole in the board, bent up at its end so a tool can't slide off. */
function hook(steel: THREE.Material) {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.002),
    new THREE.Vector3(0, 0, 0.044),
    new THREE.Vector3(0, 0.004, 0.052),
    new THREE.Vector3(0, 0.016, 0.054),
  ]);
  const rod = new THREE.Mesh(new THREE.TubeGeometry(path, 12, 0.0025, 8, false), steel);
  rod.name = 'board-hook';
  const g = new THREE.Group();
  g.add(rod);
  return g;
}

/** The board, its frame, its battens and its hooks. `userData.hang(model, id)` hangs a tool's model on its hook. */
export function buildToolBoardModel(random: () => number = seeded(1517)): THREE.Group {
  const g = new THREE.Group();
  g.name = 'toolBoard';
  const { width, height, y, depth, batten } = BOARD;
  const steel = mat(0x9a9d9f, { roughness: 0.4, metalness: 0.75 });
  const timber = mat(0xffffff, { map: timberTexture(random) });
  // Two battens screwed to the wall hold the board off it, so the hooks go through.
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.04, batten), timber);
    b.position.set(0, y + s * (height / 2 - 0.05), batten / 2);
    b.name = 'board-batten';
    g.add(b);
  }
  const edge = mat(0x6e5236);
  const face = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [edge, edge, edge, edge, mat(0xffffff, { map: boardTexture(random) }), mat(0x5c4430)]);
  face.position.set(0, y, batten + depth / 2);
  face.name = 'board-face';
  g.add(face);
  // A lath frame round the edge, pinned over the board's face.
  const front = batten + depth;
  const lath = (w: number, h: number, x: number, yy: number, name: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), timber);
    m.position.set(x, yy, front + 0.006 - 0.001);
    m.name = name;
    g.add(m);
  };
  lath(width + 0.03, 0.03, 0, y + height / 2, 'board-frame-top');
  lath(width + 0.03, 0.03, 0, y - height / 2, 'board-frame-bottom');
  lath(0.03, height - 0.03 - 0.002, -width / 2, y, 'board-frame-side');
  lath(0.03, height - 0.03 - 0.002, width / 2, y, 'board-frame-side');
  // The screws through the frame into the battens.
  for (const x of [-width / 2, width / 2]) {
    for (const s of [-1, 1]) {
      const screw = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 6), steel); // a round head, proud of the lath
      screw.scale.z = 0.4;
      screw.position.set(x, y + s * (height / 2 - 0.05), front + 0.011);
      screw.name = 'board-screw';
      g.add(screw);
    }
  }
  const hooks: Record<string, THREE.Group> = {};
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    const shape = TOOL_SHAPES[id];
    const h = new THREE.Group();
    h.name = 'board-hooks';
    for (const [px, py] of shape.pegs ?? [[0, shape.hang - 0.0025]]) {
      const peg = hook(steel);
      peg.position.set(slot.x + px, y + slot.y + py, front);
      h.add(peg);
    }
    g.add(h);
    hooks[id] = h;
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  g.userData.hooks = hooks;
  g.userData.hang = (model: THREE.Object3D, id: string) => hangTool(g, model, id);
  return g;
}

/** Hangs a tool's model on its hook: its back to the board, resting on the hook at its `hang` height. */
export function hangTool(board: THREE.Object3D, model: THREE.Object3D, id: string): void {
  const slot = BOARD_SLOTS[id];
  const shape = TOOL_SHAPES[id];
  model.rotation.set(0, 0, shape.flip ? Math.PI : 0); // tip down, its handle on top
  model.position.set(slot.x, BOARD.y + slot.y, BOARD.batten + BOARD.depth + shape.thick + 0.002);
  model.visible = true;
  board.add(model);
}
