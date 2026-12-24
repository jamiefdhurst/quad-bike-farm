// The farmstead yard's concrete as it is painted into the ground (#817): bays with tarred expansion joints, patches and cracks, a central drain and its gully,
// the worn tyre paths, mud tracked in from the gateways, the scraped muck line at the foot of the barn's wall, standing puddles in the low spots and the
// stackyard's hardcore. Everything is a function of the cell or the item, never of the order painted in, so a window painted twice is the same.
// `c` is the paint context of `groundTexture.js` (`toPx`, `inWin`, `over`), `hash` its `hash01`.

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type Hash = (seed: number, a: number, b: number) => number;

/** What these painters read of groundTexture.ts's paint context (declared here, as it imports this file). */
export interface YardPaintContext { toPx(x: number, z: number): [number, number]; inWin(x: number, z: number, m?: number): boolean }

/** The yard's wear in the layout (`layout.farmstead.yard`): see `yardKitLayout` in layout.ts. */
export interface YardMarks {
  drain?: { x: number, z0: number, z1: number } | null;
  paths?: Array<{ points: number[][], width: number }> | null;
  mud?: Array<{ x: number, z: number, dx: number, dz: number, radius: number }> | null;
  muckLines?: Array<{ x0: number, z0: number, x1: number, z1: number }> | null;
  puddles?: Array<{ x: number, z: number, rx: number, rz: number }> | null;
  stackyardTrack?: Array<{ x: number, z: number, radius: number }> | null;
}

/** What the yard's painters read of the layout: the farmstead's slab, its stackyard and the yard's wear. */
export interface YardGroundLayout { farmstead?: { slab?: Rect | null, stackyard?: Rect | null, yard?: YardMarks | null } | null }

/** The farmstead's slab or its stackyard, which a layout with a yard to paint has. */
function placeOf(layout: YardGroundLayout, which: 'slab' | 'stackyard'): Rect {
  const r = layout.farmstead?.[which];
  if (!r) throw new TypeError(`the layout has no farmstead ${which}`); // reading its edges threw
  return r;
}

const BAY = 6; // m between the tarred joints, as the yard was laid in bays
const CELL = 2; // m of mottling

/** Where the yard's wear lies, in game metres from the layout (`layout.farmstead.yard`), or null on a layout with no yard to paint. */
export const yardMarks = (layout: YardGroundLayout): YardMarks | null => layout.farmstead?.yard ?? null;

/** The standing puddles' places and sizes: where the slab dips, by the drain and in the gateways' tracks (the same list the gloss discs are laid on). */
export const puddleSpots = (layout: YardGroundLayout): Array<{ x: number, z: number, rx: number, rz: number }> => yardMarks(layout)?.puddles ?? [];

const rect = (c: YardPaintContext, r: Rect): [number, number, number, number] => {
  const [a, b] = c.toPx(r.minX, r.minZ);
  const [d, e] = c.toPx(r.maxX, r.maxZ);
  return [a, b, d - a, e - b];
};

function stroke(c: YardPaintContext, ctx: Ctx, s: number, pts: number[][], style: string, widthM: number): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = Math.max(1, widthM * s);
  ctx.beginPath();
  pts.forEach(([x, z], i) => {
    const [px, pz] = c.toPx(x, z);
    if (i) ctx.lineTo(px, pz);
    else ctx.moveTo(px, pz);
  });
  ctx.stroke();
}

function blob(c: YardPaintContext, ctx: Ctx, s: number, x: number, z: number, rx: number, rz: number, color: string): void {
  if (!c.inWin(x, z, Math.max(rx, rz))) return;
  const [px, pz] = c.toPx(x, z);
  const g = ctx.createRadialGradient(px, pz, 0, px, pz, Math.max(rx, rz) * s);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(px, pz);
  ctx.scale(1, rz / rx);
  ctx.translate(-px, -pz);
  ctx.fillStyle = g;
  const r = Math.max(rx, rz) * s;
  ctx.fillRect(px - r, pz - r, r * 2, r * 2);
  ctx.restore();
}

/** Old yard concrete: pale grey bays mottled by cell, tarred joints with a pale lip, a few patched bays and hairline cracks, the central drain with its gully. */
export function paintYardConcrete(c: YardPaintContext, ctx: Ctx, s: number, layout: YardGroundLayout, hash: Hash): void {
  const r = placeOf(layout, 'slab');
  const marks = yardMarks(layout);
  const mid = [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
  if (!c.inWin(mid[0], mid[1], Math.max(r.maxX - r.minX, r.maxZ - r.minZ) / 2 + 1)) return;
  ctx.fillStyle = '#7d786d'; // weathered, warm grey: an old working yard's, not new pale concrete (#1404)
  ctx.fillRect(...rect(c, r));
  for (let x = r.minX; x < r.maxX; x += CELL) {
    for (let z = r.minZ; z < r.maxZ; z += CELL) {
      if (!c.inWin(x, z, CELL)) continue;
      const h = hash(64, Math.floor(x / CELL), Math.floor(z / CELL));
      const [qx, qz] = c.toPx(x, z);
      ctx.fillStyle = h < 0.5 ? `rgba(255,255,255,${0.03 + h * 0.08})` : h > 0.93 ? `rgba(40,34,26,${0.06 + (h - 0.93) * 1.5})` : `rgba(0,0,0,${0.02 + (h - 0.5) * 0.1})`;
      ctx.fillRect(qx, qz, CELL * s, CELL * s);
    }
  }
  // Patched bays: a bay cut out and relaid in newer, paler concrete, with its own joint round it.
  for (let x = Math.floor(r.minX / BAY) * BAY; x < r.maxX; x += BAY) {
    for (let z = Math.floor(r.minZ / BAY) * BAY; z < r.maxZ; z += BAY) {
      if (!c.inWin(x + BAY / 2, z + BAY / 2, BAY)) continue;
      const h = hash(71, x / BAY, z / BAY);
      if (h > 0.12) continue;
      const w = BAY * (0.4 + h * 3);
      const px = x + hash(72, x / BAY, z / BAY) * (BAY - w);
      const pz = z + hash(73, x / BAY, z / BAY) * (BAY - w);
      const [qx, qz] = c.toPx(px, pz);
      ctx.fillStyle = 'rgba(205,203,196,0.45)';
      ctx.fillRect(qx, qz, w * s, w * s);
      ctx.strokeStyle = 'rgba(40,38,35,0.25)'; // its saw-cut edge, faint here: the ground's paint is ten pixels a metre
    }
  }
  // The joints, the brushing and the hairline cracks are drawn sharp over this by the ground's shader from the concrete kit's bays (#1404), on the same 6 m lines.
  // Oil: a few bays where something stood and dripped, a dark ragged stain soaked into the concrete, never a circle (#1404).
  for (let x = Math.floor(r.minX / BAY) * BAY; x < r.maxX; x += BAY) {
    for (let z = Math.floor(r.minZ / BAY) * BAY; z < r.maxZ; z += BAY) {
      if (hash(90, x / BAY, z / BAY) > 0.09 || !c.inWin(x + BAY / 2, z + BAY / 2, BAY)) continue;
      const ox = x + 1 + hash(91, x / BAY, z / BAY) * (BAY - 2);
      const oz = z + 1 + hash(92, x / BAY, z / BAY) * (BAY - 2);
      blob(c, ctx, s, ox, oz, 1.1, 0.8, 'rgba(56,44,30,0.2)'); // the brown halo it has soaked out into
      for (let k = 0; k < 5; k++) {
        const a = hash(93 + k, x / BAY, z / BAY) * Math.PI * 2;
        const d = hash(98 + k, x / BAY, z / BAY) * 0.35;
        const rr = 0.18 + hash(103 + k, x / BAY, z / BAY) * 0.3;
        blob(c, ctx, s, ox + Math.cos(a) * d, oz + Math.sin(a) * d, rr, rr * (0.6 + hash(108 + k, x / BAY, z / BAY) * 0.4), 'rgba(34,28,22,0.3)');
      }
    }
  }
  if (!marks) return;
  // The central drain is its own dished gutter (yardGutter.ts, #1404): here only the damp either side of it, darkest round the gully where it all runs.
  if (marks.drain) {
    const d = marks.drain;
    stroke(c, ctx, s, [[d.x, d.z0], [d.x, d.z1]], 'rgba(62,60,55,0.22)', 1.3);
    blob(c, ctx, s, d.x, d.z1, 1.6, 1.4, 'rgba(30,29,27,0.4)');
  }
}

/** The tyre paths the vehicles take (polished darker, with an oily middle), and the mud tracked in from each way in. */
export function paintYardWear(c: YardPaintContext, ctx: Ctx, s: number, layout: YardGroundLayout): void {
  const marks = yardMarks(layout);
  if (!marks) return;
  for (const p of marks.paths ?? []) {
    stroke(c, ctx, s, p.points, 'rgba(46,43,38,0.22)', p.width);
    for (const side of [-1, 1]) { // the two wheel lines, polished darker still
      const pts = p.points.map(([x, z], i) => {
        const [x0, z0] = p.points[Math.max(0, i - 1)];
        const [x1, z1] = p.points[Math.min(p.points.length - 1, i + 1)];
        const len = Math.hypot(x1 - x0, z1 - z0) || 1;
        return [x - ((z1 - z0) / len) * side * p.width * 0.28, z + ((x1 - x0) / len) * side * p.width * 0.28];
      });
      stroke(c, ctx, s, pts, 'rgba(20,18,16,0.2)', p.width * 0.22);
    }
  }
  for (const m of marks.mud ?? []) {
    blob(c, ctx, s, m.x, m.z, m.radius, m.radius * 0.7, 'rgba(78,60,38,0.7)');
    blob(c, ctx, s, m.x + m.dx * m.radius * 0.5, m.z + m.dz * m.radius * 0.5, m.radius * 0.7, m.radius * 0.5, 'rgba(70,54,34,0.5)');
  }
  // The scraped muck line: a dark band of what the scraper left, 0.5 m out from the foot of each wall, broken and heavier at the corners.
  for (const w of marks.muckLines ?? []) {
    const n = Math.ceil(Math.hypot(w.x1 - w.x0, w.z1 - w.z0) / 1.5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = w.x0 + (w.x1 - w.x0) * t;
      const z = w.z0 + (w.z1 - w.z0) * t;
      if (!c.inWin(x, z, 1.5)) continue;
      const h = hash01local(i, w.x0 + w.z0);
      blob(c, ctx, s, x, z, 1 + h, 0.35 + h * 0.25, `rgba(52,40,26,${0.28 + h * 0.22})`);
    }
  }
  // Standing puddles: a dark damp patch with a paler rim where the water has dried back.
  for (const p of puddleSpots(layout)) {
    blob(c, ctx, s, p.x, p.z, p.rx * 1.35, p.rz * 1.35, 'rgba(60,56,50,0.5)');
    blob(c, ctx, s, p.x, p.z, p.rx, p.rz, 'rgba(36,38,40,0.85)');
  }
}

/** The stackyard's floor: crushed stone laid as hardcore, grey-brown, flecked pale, trodden to bare earth where the tractor turns. */
export function paintHardcore(c: YardPaintContext, ctx: Ctx, s: number, layout: YardGroundLayout, hash: Hash): void {
  const r = placeOf(layout, 'stackyard');
  const mid = [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
  if (!c.inWin(mid[0], mid[1], Math.max(r.maxX - r.minX, r.maxZ - r.minZ) / 2 + 1)) return;
  ctx.fillStyle = '#7d7568';
  ctx.fillRect(...rect(c, r));
  const cell = 0.4; // crushed stone is grainy: fine cells, each a stone or a shadow between stones
  for (let x = r.minX; x < r.maxX; x += cell) {
    for (let z = r.minZ; z < r.maxZ; z += cell) {
      if (!c.inWin(x, z, 1)) continue;
      const h = hash(85, Math.floor(x / cell), Math.floor(z / cell));
      const [qx, qz] = c.toPx(x, z);
      ctx.fillStyle = h < 0.3 ? `rgba(215,208,190,${0.05 + h * 0.2})` : h > 0.8 ? `rgba(55,46,34,${0.06 + (h - 0.8) * 0.6})` : `rgba(0,0,0,${h * 0.05})`;
      ctx.fillRect(qx, qz, cell * s, cell * s);
    }
  }
  for (const t of layout.farmstead?.yard?.stackyardTrack ?? []) blob(c, ctx, s, t.x, t.z, t.radius, t.radius * 0.8, 'rgba(70,56,38,0.6)');
}

const hash01local = (i: number, salt: number): number => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
