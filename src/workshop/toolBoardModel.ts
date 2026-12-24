import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildToolModels, grime, hangPose, seeded } from '../items/toolModels.ts';
import { TOOL_SHAPES } from '../items/toolShapes.ts';

// The tool board over the bench (#517): a sheet of perforated hardboard on battens off the wall, framed round with lath, a steel hook for each tool
// that lives on it and the tool's shape painted on the board behind it, so one taken down leaves its outline bare. Grimy round the hooks
// where hands have been. Origin on the floor under the middle of the board, its back against the wall, facing +z, as the key board is.

export const BOARD = { width: 1.8, x: 0.35, height: 0.5, y: 1.5, depth: 0.006, batten: 0.02 }; // `x`: its middle, right of the origin (#2188)
const PX = 800; // texture pixels a metre
const HOLE = 0.025; // the hardboard's hole pitch

/**
 * Where a tool hangs on the board: its own frame's origin (its handle's end) across the board and up from its middle, and how it hangs
 * where that isn't the tool's own shape's way (toolShapes.ts): tip down (`flip`), on `pegs` given as points on the board from the origin, in
 * a spring clip `clip` up it, opened over its peg or folded (`items/toolModels.ts` hangPose), a painted `outline` of its own for that, and
 * a strip of masking tape under it with `tape` written on it.
 */
export interface BoardSlot {
  x: number;
  y: number;
  flip?: boolean;
  pegs?: [number, number][];
  clip?: number;
  outline?: number[][];
  tape?: string;
}

/** Where each tool hangs, by the origin of its own frame (its handle's end), across the board and up from its middle. */
export const BOARD_SLOTS: Record<string, BoardSlot> = { // (a tool hung tip down hangs from here downwards)
  socketSet: { x: -0.33, y: -0.2 },
  footPump: { x: -0.09, y: -0.2 },
  hammer: { x: 0.11, y: -0.21 },
  tyreLevers: { x: 0.26, y: 0.1 },
  crossScrewdriver: { x: 0.385, y: 0.07 },
  pointsFile: { x: 0.475, y: 0.02 },
  // The toolbox's, on the board carried on to the right over where the box stands on the bench (#2188): hung while the box is there, each
  // far enough from the next that a look a little off it is still on it. Spanners by size, smallest on the left, ring end up on two pegs.
  spanner10: { x: 0.64, y: 0.19, flip: true, pegs: [[-0.013, -0.0305], [0.013, -0.0305]], tape: '10', outline: [[0, 0.075, 0.016, 0.1], [0, 0.017, 0.019], [0, 0.123, 0.018]] },
  spanner13: { x: 0.8, y: 0.19, flip: true, pegs: [[-0.015, -0.0357], [0.015, -0.0357]], tape: '13', outline: [[0, 0.09, 0.019, 0.12], [0, 0.02, 0.022], [0, 0.15, 0.021]] },
  plugSpanner: { x: 0.96, y: 0.05, clip: 0.075 },
  pliers: { x: 1.12, y: 0.0, pegs: [[0, 0.106]], outline: [[0, 0.165, 0.024, 0.06], [0, 0.137, 0.013], [-0.024, 0.065, 0.016, 0.135, -0.28], [0.024, 0.065, 0.016, 0.135, 0.28]] },
  feelerGauge: { x: 0.64, y: -0.045, flip: true, pegs: [[0, 0.0145]], outline: [[0, 0.04, 0.016, 0.082], [0, -0.006, 0.0135]] },
  tyreGauge: { x: 0.8, y: -0.215 },
  flatScrewdriver: { x: 0.96, y: -0.02, flip: true, pegs: [[-0.0065, -0.1125], [0.0065, -0.1125]] },
  wireBrush: { x: 1.12, y: -0.02, flip: true, pegs: [[0, -0.012]] },
};

/** Whether a tool hangs tip down where it hangs on the board. */
export const hungFlipped = (id: string): boolean => BOARD_SLOTS[id].flip ?? !!TOOL_SHAPES[id].flip;

/** The points its pegs come out of the board at, from where its origin hangs: one hook at its `hang` height unless it says. */
function pegsOf(id: string): [number, number][] {
  if (BOARD_SLOTS[id].clip !== undefined) return [];
  return BOARD_SLOTS[id].pegs ?? TOOL_SHAPES[id].pegs ?? [[0, TOOL_SHAPES[id].hang - 0.0025]];
}

/** The middle of a tool's target on the board, up from the board's middle: halfway down a tool hung tip down, halfway up the rest. */
export function hungMiddle(id: string): { x: number, y: number } {
  const len = TOOL_SHAPES[id].len;
  return { x: BOARD_SLOTS[id].x, y: BOARD_SLOTS[id].y + (hungFlipped(id) ? -1 : 1) * (len / 2) };
}

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });

/** A canvas's 2D context, which a browser always gives: a TypeError naming it if not. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the tool board\'s canvas has no 2D context');
  return ctx;
}

/** The height of a tool hung tip down's first peg, which every such tool has: a TypeError naming the tool if not, as reading it threw. */
function firstPegY(id: string): number {
  const peg = pegsOf(id)[0];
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
  const at = (x: number, y: number) => [(x - BOARD.x + BOARD.width / 2) * PX, (BOARD.height / 2 - y) * PX];
  // The painted outlines, under the holes: each piece of the tool's shape padded round, a shade darker than the board, and a darker edge
  // under it a little bigger, so it reads as a shadow board's painted shape (#2188: every place on the board, the old ones' white too).
  for (const [pad, colour] of [[0.007, '#3a2a1b'], [0.004, '#5a4129']] as const) {
    ctx.fillStyle = colour;
    for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
      const k = hungFlipped(id) ? -1 : 1; // a tool hung tip down has its outline turned half round with it
      for (const piece of slot.outline ?? TOOL_SHAPES[id].outline) {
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
  // Scuffs where each tool rubs as it is taken down and hung back: bright where the paint is worn through to the hardboard, along its sides
  // and at its foot, where it swings against the board.
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    const k = hungFlipped(id) ? -1 : 1;
    const len = TOOL_SHAPES[id].len;
    for (let i = 0; i < 7; i++) {
      const along = random() * len;
      const side = (random() < 0.5 ? -1 : 1) * (0.012 + random() * 0.02);
      const [sx, sy] = at(slot.x + side, slot.y + k * (i < 3 ? len * (0.85 + random() * 0.2) : along));
      ctx.strokeStyle = `rgba(${random() < 0.6 ? '196,160,118' : '230,205,170'},${0.25 + random() * 0.3})`;
      ctx.lineWidth = 0.8 + random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (random() - 0.5) * 18, sy + (random() - 0.5) * 6);
      ctx.stroke();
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
    const [cx, cy] = at(slot.x, slot.y + (slot.clip ?? (hungFlipped(id) ? firstPegY(id) : TOOL_SHAPES[id].hang)));
    ctx.save();
    ctx.translate(cx - 60, cy - 30);
    grime(ctx, 120, 90, random, 5);
    ctx.restore();
  }
  // A small shadow under each peg and the clip, where the steel stands off the board in the light from above.
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    const under = slot.clip === undefined ? pegsOf(id) : [[0, slot.clip]];
    for (const [px, py] of under) {
      const [cx, cy] = at(slot.x + px, slot.y + py - 0.006);
      const sh = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9);
      sh.addColorStop(0, 'rgba(14,9,5,0.55)');
      sh.addColorStop(1, 'rgba(14,9,5,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // A strip of masking tape under each spanner with its size written on in marker, a little crooked and grubby at the ends.
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    if (!slot.tape) continue;
    const foot = slot.y - TOOL_SHAPES[id].len - 0.016;
    const [cx, cy] = at(slot.x, foot);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((random() - 0.5) * 0.08);
    ctx.fillStyle = '#d8cca3';
    ctx.fillRect(-18, -7, 36, 14);
    ctx.fillStyle = 'rgba(120,96,60,0.35)';
    ctx.fillRect(-18, -7, 3, 14);
    ctx.fillRect(15, -7, 3, 14);
    ctx.fillStyle = '#1b1b22';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(slot.tape, 0, 0.5);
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

/** A board hook's rod: one steel rod out of its hole in the board, bent up at its end so a tool can't slide off, at `x`, `y`, `z`. */
function hookGeometry(x: number, y: number, z: number): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.002),
    new THREE.Vector3(0, 0, 0.044),
    new THREE.Vector3(0, 0.004, 0.052),
    new THREE.Vector3(0, 0.016, 0.054),
  ]);
  return new THREE.TubeGeometry(path, 12, 0.0025, 8, false).translate(x, y, z);
}

/**
 * A spring clip for a tool to stand upright in (#2188): a strip of spring steel screwed flat to the board, a neck standing off it and a
 * C of it round the tool, open at the front so the tool pushes in. `r` is the tool's radius there; centred on its axis at `z` off the board.
 */
function clipGeometry(x: number, y: number, front: number, z: number, r: number): THREE.BufferGeometry[] {
  const plate = new THREE.BoxGeometry(0.014, 0.024, 0.0016).translate(x, y, front + 0.0006);
  const neck = new THREE.BoxGeometry(0.01, 0.008, z - r - 0.0008).translate(x, y, front + (z - r) / 2);
  const c = new THREE.TorusGeometry(r + 0.0012, 0.0012, 6, 20, Math.PI * 1.45);
  c.rotateX(Math.PI / 2); // flat, round the upright tool
  c.rotateY(Math.PI / 2 + Math.PI * 0.275); // its gap to the front
  return [plate, neck, c.translate(x, y, front + z)];
}

/** The board, its frame, its battens and its pegs. `userData.hang(model, id)` hangs a tool's model on its pegs. */
export function buildToolBoardModel(random: () => number = seeded(1517)): THREE.Group {
  const g = new THREE.Group();
  g.name = 'toolBoard';
  const { width, height, y, depth, batten, x: mid } = BOARD;
  const steel = mat(0x9a9d9f, { roughness: 0.4, metalness: 0.75 });
  const timber = mat(0xffffff, { map: timberTexture(random) });
  // Two battens screwed to the wall hold the board off it, so the hooks go through.
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.04, batten), timber);
    b.position.set(mid, y + s * (height / 2 - 0.05), batten / 2);
    b.name = 'board-batten';
    g.add(b);
  }
  const edge = mat(0x6e5236);
  const face = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [edge, edge, edge, edge, mat(0xffffff, { map: boardTexture(random) }), mat(0x5c4430)]);
  face.position.set(mid, y, batten + depth / 2);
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
  lath(width + 0.03, 0.03, mid, y + height / 2, 'board-frame-top');
  lath(width + 0.03, 0.03, mid, y - height / 2, 'board-frame-bottom');
  lath(0.03, height - 0.03 - 0.002, mid - width / 2, y, 'board-frame-side');
  lath(0.03, height - 0.03 - 0.002, mid + width / 2, y, 'board-frame-side');
  // The screws through the frame into the battens.
  for (const x of [mid - width / 2, mid + width / 2]) {
    for (const s of [-1, 1]) {
      const screw = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 6), steel); // a round head, proud of the lath
      screw.scale.z = 0.4;
      screw.position.set(x, y + s * (height / 2 - 0.05), front + 0.011);
      screw.name = 'board-screw';
      g.add(screw);
    }
  }
  // Every peg and the clip, one mesh of plain steel (one draw call however many places the board has).
  const steelParts: THREE.BufferGeometry[] = [];
  for (const [id, slot] of Object.entries(BOARD_SLOTS)) {
    for (const [px, py] of pegsOf(id)) steelParts.push(hookGeometry(slot.x + px, y + slot.y + py, front));
    if (slot.clip !== undefined) steelParts.push(...clipGeometry(slot.x, y + slot.y + slot.clip, front, TOOL_SHAPES[id].thick + 0.002, 0.0105));
  }
  const pegs = new THREE.Mesh(mergeGeometries(steelParts.map((p) => p.toNonIndexed())) ?? steelParts[0], steel);
  pegs.name = 'board-hooks';
  g.add(pegs);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  g.userData.hang = (model: THREE.Object3D, id: string) => hangTool(g, model, id);
  return g;
}

/** Hangs a tool's model on its pegs: its back to the board, resting on them (or upright in its clip), opened or folded as it hangs. */
export function hangTool(board: THREE.Object3D, model: THREE.Object3D, id: string): void {
  const slot = BOARD_SLOTS[id];
  const shape = TOOL_SHAPES[id];
  model.rotation.set(0, 0, hungFlipped(id) ? Math.PI : 0); // tip down, its handle on top
  model.position.set(slot.x, BOARD.y + slot.y, BOARD.batten + BOARD.depth + shape.thick + 0.002);
  model.visible = true;
  hangPose(model, id, true);
  board.add(model);
}

/** The look bench's poses (tools/bench.mjs `--pose`): `hung`, every tool of the kit on its place, as with the toolbox on the bench (#2188). */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  {
    name: 'hung',
    pose(model: THREE.Object3D): void {
      for (const [id, m] of Object.entries(buildToolModels())) hangTool(model, m, id);
    },
  },
];
