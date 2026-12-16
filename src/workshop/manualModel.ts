import * as THREE from 'three';
import { drawSpread } from './manualDrawing.ts';

// The workshop manual as it lies open on the bench (#221): a fat paperback opened flat in the middle, its two page blocks bowing up into
// the spine, card covers a few millimetres proud of the pages all round, the spine's half-round under the gutter, the page edges a stack of
// lines going grubby where fingers turn them. The open spread is printed from the page it is open at (manualDrawing.js), so you can see
// from the bench that Amy has turned it to the job. Origin on the bench top under the spine; the spine runs along z, the pages open to ±x.

export const BOOK = {
  page: 0.205, // m across one page (x)
  depth: 0.27, // m head to tail (z)
  block: 0.011, // m of pages under each side, open in the middle
  rise: 0.006, // m the pages bow up towards the spine
  board: 0.0018, // the card cover
  over: 0.004, // how far the cover stands proud of the pages
};

const SPREAD_W = 1024;
const SPREAD_H = Math.round((SPREAD_W * BOOK.depth) / (BOOK.page * 2));

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** A canvas's 2D context, which a browser always gives: a TypeError naming it if not. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the manual\'s canvas has no 2D context');
  return ctx;
}

/** The page edges: fine lines, off-white, going grey and grubby towards one end where the pages are turned. */
function edgesTexture() {
  const c = canvas(256, 32);
  const ctx = context2d(c);
  ctx.fillStyle = '#e6d6ad';
  ctx.fillRect(0, 0, 256, 32);
  for (let y = 0; y < 32; y += 2) {
    ctx.fillStyle = `rgba(110,95,70,${0.18 + ((y * 7) % 5) * 0.03})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(70,58,40,0)');
  g.addColorStop(0.6, 'rgba(70,58,40,0.08)');
  g.addColorStop(1, 'rgba(60,48,30,0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The card cover's edge and underside: a deep red, the gloss cracked white at the corners and along the edges. */
function coverTexture() {
  const c = canvas(128, 128);
  const ctx = context2d(c);
  ctx.fillStyle = '#9b2a1f';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = (i * 73) % 128;
    const y = (i * 151) % 128;
    const edge = Math.min(x, y, 127 - x, 127 - y);
    ctx.fillStyle = edge < 10 ? `rgba(235,225,205,${0.25 + (i % 4) * 0.1})` : `rgba(40,10,5,${0.06 + (i % 3) * 0.04})`;
    ctx.fillRect(x, y, 1 + (i % 3), 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * A page block: a box `BOOK.page` across, bent so its top rises towards the spine (at x = 0) and curls down into the gutter, with its
 * printed top on u from `u0` to `u0 + 0.5` of the spread. `side` is -1 for the left block, +1 for the right.
 */
function pageBlock(side: number, top: THREE.Material, edges: THREE.Material, paper: THREE.Material) {
  // Its foot goes down through the cover into the bench top, out of sight, so it has no underside lying on the cover's to fight it.
  const sunk = BOOK.board + 0.004;
  const geo = new THREE.BoxGeometry(BOOK.page, BOOK.block + sunk, BOOK.depth, 16, 1, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -page/2 .. page/2, the spine end is towards -side
    const t = 0.5 - (x * side) / BOOK.page; // 0 at the fore-edge, 1 at the spine
    const y = pos.getY(i);
    if (y > 0) pos.setY(i, y + BOOK.rise * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) - (t > 0.93 ? (t - 0.93) * 0.09 : 0));
  }
  // The top face (+y, the third group) is printed: its half of the spread, laid by where each corner is in the book, so the head of the
  // page (the top of the canvas) is at -z and the left page at -x: the right way up to someone stood at +z, the bench's front.
  const group = geo.groups[2];
  const index = geo.index;
  if (!index) throw new TypeError('the page block has no index'); // a BoxGeometry always has one
  for (let i = group.start; i < group.start + group.count; i++) {
    const v = index.getX(i);
    const bx = pos.getX(v) + (side * BOOK.page) / 2;
    uv.setXY(v, (bx + BOOK.page) / (BOOK.page * 2), 1 - (pos.getZ(v) + BOOK.depth / 2) / BOOK.depth);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, [edges, edges, top, paper, edges, edges]);
  m.position.set((side * BOOK.page) / 2, BOOK.board + (BOOK.block - sunk) / 2, 0);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function buildManualModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'workshopManual';
  const spread = canvas(SPREAD_W, SPREAD_H);
  const printed = new THREE.CanvasTexture(spread);
  printed.colorSpace = THREE.SRGBColorSpace;
  printed.anisotropy = 4;
  const top = new THREE.MeshStandardMaterial({ map: printed, roughness: 0.92 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe6d6ad, roughness: 0.92 });
  const edges = new THREE.MeshStandardMaterial({ map: edgesTexture(), roughness: 0.92 });
  const cover = new THREE.MeshStandardMaterial({ map: coverTexture(), roughness: 0.55 });
  // The cover, one card wrapped round the book and lying flat open under it, a few millimetres proud of the pages all round.
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(BOOK.page * 2 + BOOK.over * 2, BOOK.board, BOOK.depth + BOOK.over * 2), cover);
  wrap.position.y = BOOK.board / 2;
  wrap.castShadow = wrap.receiveShadow = true;
  g.add(wrap);
  for (const side of [-1, 1]) g.add(pageBlock(side, top, edges, paper));
  // Slips of paper marking the jobs done most, sticking out of the head at odd angles: a torn receipt, a parts list, a bit of card.
  const slipMat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
  const slips: [number, number, number, number, number][] = [
    [-0.12, 0.03, 0.05, 0.12, 0xf3eedc],
    [-0.035, 0.026, 0.04, -0.08, 0xd9c9a0],
    [0.085, 0.024, 0.045, 0.2, 0xe8e2cf],
  ];
  for (const [x, w, out, turn, color] of slips) {
    const geo = new THREE.PlaneGeometry(w, out + 0.06, 1, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.max(0, pos.getY(i) - 0.02) * 0.25); // curling up as it leaves the pages
    geo.computeVertexNormals();
    const slip = new THREE.Mesh(geo, slipMat(color));
    slip.rotation.set(-Math.PI / 2, 0, turn);
    slip.position.set(x, BOOK.board + BOOK.block * 0.55, -BOOK.depth / 2 - out / 2 + 0.03); // tucked in between the pages
    slip.castShadow = slip.receiveShadow = true;
    g.add(slip);
  }
  g.userData.paint = (chapter: Parameters<typeof drawSpread>[3], page: Parameters<typeof drawSpread>[4], folio: number) => {
    drawSpread(context2d(spread), SPREAD_W, SPREAD_H, chapter, page, folio);
    printed.needsUpdate = true;
  };
  return g;
}
