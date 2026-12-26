// The farm map on M, drawn on a canvas over the middle of the screen: the fixed ground (hud/farmMap.ts) once to an offscreen canvas,
// then you, the girls, the vehicles and the items on top of it each frame it's open. The game carries on underneath.

import { MAP_COLOURS as C, mapTransform, placeMarkers, mapAngle, countedName } from './farmMap.ts';
import { sprayRuns, SPRAY_CELL, DOUBLED } from '../world/spraying.ts';
import { harrowRuns, HARROW_CELL, COMBED_ALONG_X } from '../world/harrowing.ts';
import { placeOutline, type JobPlace } from '../world/jobFields.ts';
import type { DEFAULT_MAP_PARAMS, MapFeatures, MapLabel, MapTransform, Rect, XZ } from './farmMap.ts';

/** Something on the map that moves: you, a girl (`short` her initial, `help` stuck and calling), a vehicle (`big` for the big ones), a trailer or an item. */
export type MapMarker = MarkerAt & ({ kind: 'you', colour?: undefined } | { kind: 'girl' | 'vehicle' | 'trailer' | 'item', colour: string }); // you are the arrow
/** Where a marker is and what it says. */
interface MarkerAt {
  x: number;
  z: number;
  yaw?: number;
  label?: string;
  short?: string;
  help?: boolean;
  big?: boolean;
}
/** A marker where it is drawn, in pixels, and whether it is pinned to the edge. */
type Placed = MapMarker & { u: number, v: number, off: boolean };
/** A field job's lines (world/spraying.ts, world/harrowing.js), drawn while it is on. */
interface FieldJob { rect: JobPlace }

const ORDER = { trailer: 0, item: 1, vehicle: 2, girl: 3, you: 4 };

export class MapView {
  declare features: MapFeatures;
  declare params: typeof DEFAULT_MAP_PARAMS;
  declare canvas: HTMLCanvasElement;
  declare ctx: CanvasRenderingContext2D | null;
  declare ground: HTMLCanvasElement | null;
  declare groundKey: string;
  declare isOpen: boolean;
  declare counts: Record<string, () => number | undefined>;
  declare spray?: (FieldJob & Parameters<typeof sprayRuns>[0]) | null; // the field being sprayed, from fieldWorkHost.ts
  declare sprayWanted?: () => boolean;
  declare harrow?: (FieldJob & Parameters<typeof harrowRuns>[0]) | null;
  declare harrowWanted?: () => boolean;

  /** `features` from farmMapFeatures, `params` DEFAULT_MAP_PARAMS (tuned live), `counts` what to add to a name that carries a count, by the label's `id`. */
  constructor(root: HTMLElement | null, features: MapFeatures, params: typeof DEFAULT_MAP_PARAMS, counts: Record<string, () => number | undefined> = {}) {
    this.features = features;
    this.params = params;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'farm-map';
    this.canvas.style.display = 'none';
    if (!root) throw new TypeError('the farm map needs the HUD to go in');
    root.prepend(this.canvas); // under the prompt, the toasts and her captions, so you can still read what she says
    this.ctx = this.canvas.getContext('2d');
    this.ground = null; // the fixed layer, redrawn when the size changes
    this.groundKey = '';
    this.isOpen = false;
    this.counts = counts; // each () => a number or undefined (the woodpile's logs on the stack)
  }

  toggle(force?: boolean): void {
    this.isOpen = force ?? !this.isOpen;
    this.canvas.style.display = this.isOpen ? 'block' : 'none';
  }

  /** Redraw with `markers`: { kind: 'you'|'girl'|'vehicle'|'trailer'|'item', x, z, yaw?, colour, label, short?, help? (a girl stuck and calling) }. */
  draw(markers: MapMarker[]): void {
    if (!this.isOpen) return;
    const p = this.params;
    const dpr = window.devicePixelRatio || 1;
    const side = Math.round(Math.min(window.innerWidth, window.innerHeight) * p.size);
    const px = Math.round(side * dpr);
    if (this.canvas.width !== px) {
      this.canvas.width = this.canvas.height = px;
      this.canvas.style.width = this.canvas.style.height = `${side}px`;
    }
    this.canvas.style.opacity = String(p.opacity);
    const t = mapTransform(this.features.bounds, side, side);
    const key = `${px}:${dpr}`;
    if (this.groundKey !== key || !this.ground) {
      this.ground = this.drawGround(t, px, dpr);
      this.groundKey = key;
    }
    const ctx = this.ctx;
    if (!ctx) throw new TypeError('the farm map has no 2D canvas');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.ground, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSprayed(ctx, t);
    this.drawHarrowed(ctx, t);
    this.drawCounted(ctx, t);
    this.drawLegend(ctx, t, markers);
    const placed = placeMarkers([...markers].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]), t, 8);
    for (const m of placed) this.drawMarker(ctx, m, p.markerScale);
  }

  /** A job's place as a dashed line while the job is on: the cut field's own outline (world/jobFields.ts `placeOutline`), not its bounds. */
  outlinePlace(ctx: CanvasRenderingContext2D, t: MapTransform, place: JobPlace): void {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.ink;
    ctx.beginPath();
    placeOutline(place).forEach(([x, z]: number[], i: number) => {
      const [u, v] = t.toMap(x, z);
      if (i) ctx.lineTo(u, v);
      else ctx.moveTo(u, v);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  /** The lines you have sprayed (world/spraying.ts): a strip a pass, darker where two passes overlap, and the field's outline while the job is on. */
  drawSprayed(ctx: CanvasRenderingContext2D, t: MapTransform): void {
    const sp = this.spray;
    if (!sp) return;
    if (this.sprayWanted?.()) this.outlinePlace(ctx, t, sp.rect);
    for (const run of sprayRuns(sp)) {
      const [u0, v0] = t.toMap(run.x0, run.z);
      const [u1, v1] = t.toMap(run.x1, run.z + SPRAY_CELL);
      ctx.fillStyle = run.state === DOUBLED ? 'rgba(30, 90, 50, 0.7)' : 'rgba(60, 140, 80, 0.5)';
      ctx.fillRect(u0, v0, u1 - u0 + 0.5, v1 - v0 + 0.5);
    }
  }

  /** The lines you have harrowed (world/harrowing.js): a strip a pass, a little darker where the mat went across the first lines, and the field's outline while the job is on. */
  drawHarrowed(ctx: CanvasRenderingContext2D, t: MapTransform): void {
    const h = this.harrow;
    if (!h) return;
    if (this.harrowWanted?.()) this.outlinePlace(ctx, t, h.rect);
    for (const run of harrowRuns(h)) {
      const [u0, v0] = t.toMap(run.x0, run.z);
      const [u1, v1] = t.toMap(run.x1, run.z + HARROW_CELL);
      ctx.fillStyle = run.state === COMBED_ALONG_X ? 'rgba(120, 90, 40, 0.6)' : 'rgba(150, 120, 60, 0.5)';
      ctx.fillRect(u0, v0, u1 - u0 + 0.5, v1 - v0 + 0.5);
    }
  }

  /** The names that carry a count, `Woodpile (12)`: drawn each frame over the fixed layer, since the count changes. */
  drawCounted(ctx: CanvasRenderingContext2D, t: MapTransform): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of this.features.labels) {
      if (!l.dynamic) continue;
      const n = l.id === undefined ? undefined : this.counts[l.id]?.();
      this.drawName(ctx, countedName(l.text, n), l, t.toMap(l.x, l.z));
    }
  }

  drawName(ctx: CanvasRenderingContext2D, text: string, l: MapLabel, [u, v]: XZ): void {
    ctx.font = l.kind === 'field' ? 'italic 600 13px Georgia, serif' : '11px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(240, 236, 222, 0.75)';
    ctx.strokeText(text, u, v);
    ctx.fillStyle = C.label;
    ctx.fillText(text, u, v);
  }

  drawGround(t: MapTransform, px: number, dpr: number): HTMLCanvasElement {
    const f = this.features;
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) throw new TypeError('the farm map has no 2D canvas');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = t.scale;
    const P = (x: number, z: number): [number, number] => t.toMap(x, z);
    const rect = (r: Rect, fill: string): void => {
      const [u0, v0] = P(r.minX, r.minZ);
      const [u1, v1] = P(r.maxX, r.maxZ);
      ctx.fillStyle = fill;
      ctx.fillRect(u0, v0, u1 - u0, v1 - v0);
    };
    const poly = (pts: XZ[], fill: string, stroke?: string): void => {
      ctx.beginPath();
      pts.forEach(([x, z], i) => (i ? ctx.lineTo(...P(x, z)) : ctx.moveTo(...P(x, z))));
      ctx.closePath();
      if (fill) (ctx.fillStyle = fill), ctx.fill();
      if (stroke) (ctx.strokeStyle = stroke), ctx.stroke();
    };
    const line = (pts: XZ[], width: number, colour: string): void => {
      ctx.beginPath();
      pts.forEach(([x, z], i) => (i ? ctx.lineTo(...P(x, z)) : ctx.moveTo(...P(x, z))));
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.stroke();
    };
    const disc = (x: number, z: number, r: number, fill: string): void => {
      ctx.beginPath();
      ctx.arc(...P(x, z), r * s, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const W = t.width;

    // Paper, the neighbours' land, then each field.
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, W, W);
    rect(f.ground, C.outside); // the neighbours' land; the sheet below it is the key's strip
    for (const a of f.areas) poly(a.points, a.fill);
    if (f.wood) rect(f.wood, C.wood);
    // Each oak the wood dealt, a dot as big as the tree.
    for (const o of f.woodsOaks) disc(o.x, o.z, 1.1 * o.s, 'rgba(40, 70, 35, 0.35)');

    // The yard's hardstanding, the paddock, the drag strip's gravel.
    if (f.yard) disc(f.yard.x, f.yard.z, f.yard.r, C.gravel);
    // The farmstead's orchard and walled garden, grass in the yard's gravel.
    if (f.orchard) rect(f.orchard, C.grass);
    if (f.garden) {
      rect(f.garden, C.grass);
      const [u0, v0] = P(f.garden.minX, f.garden.minZ);
      const [u1, v1] = P(f.garden.maxX, f.garden.maxZ);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = C.wall;
      ctx.strokeRect(u0, v0, u1 - u0, v1 - v0);
    }
    if (f.neighbourYard) {
      // The neighbour's walled yard: gravel inside a wall.
      const y = f.neighbourYard;
      rect(y, C.gravel);
      const [u0, v0] = P(y.minX, y.minZ);
      const [u1, v1] = P(y.maxX, y.maxZ);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = C.fence;
      ctx.strokeRect(u0, v0, u1 - u0, v1 - v0);
    }

    // The stream, wider over the ford.
    if (f.stream.length) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < f.stream.length; i++) {
        const a = f.stream[i - 1];
        const b = f.stream[i];
        line([[a.x, a.z], [b.x, b.z]], Math.max(2, (a.half + b.half) * s), C.water);
      }
    }

    // The gravel pit: the walls, the floor, the haul road winding down, the heaps and the line up the climb wall.
    if (f.quarryPit) {
      const qp = f.quarryPit;
      const loop = (pts: XZ[], colour: string): void => {
        ctx.beginPath();
        pts.forEach(([x, z], i) => (i ? ctx.lineTo(...P(x, z)) : ctx.moveTo(...P(x, z))));
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
      };
      loop(qp.rim, C.pit);
      loop(qp.floor, C.pitFloor);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const road of qp.roads) line(road, Math.max(2, qp.roadHalf * 2 * s), C.pitFloor);
      for (const h of qp.heaps) disc(h.x, h.z, h.r, C.gravel);
      ctx.setLineDash([3, 3]);
      line(qp.climb.map(([x, z]): XZ => [x, z]), Math.max(1.5, 2 * s), C.ink);
      ctx.setLineDash([]);
    }

    // The ponds: the wet meadow's, the wood's and the pit's.
    for (const pd of [f.pond, f.woodsPond, f.quarryPit?.pond]) {
      if (!pd) continue;
      ctx.beginPath();
      ctx.ellipse(...P(pd.x, pd.z), pd.rx * s, pd.rz * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.water;
      ctx.fill();
    }

    // The track: a brown loop, its bogs darker.
    const tp = f.track.points;
    ctx.lineJoin = 'round';
    line([...tp, tp[0]], Math.max(3, f.track.half * 2 * s), C.track);
    for (const b of f.bogs) disc(b.x, b.z, b.r, C.bog);
    // The Hollow Run through the wood, narrower: its lead-in from the gate, then the loop.
    if (f.woodsTrack) {
      const wt = f.woodsTrack;
      line(wt.leadIn, Math.max(2, wt.half * 2 * s), C.track);
      line([...wt.points, wt.points[0]], Math.max(2, wt.half * 2 * s), C.track);
      for (const b of f.woodsBogs) disc(b.x, b.z, b.r, C.bog);
    }
    // The Fern Trail: a thin dashed path, paler than the tracks, since it's a footpath-wide thing for two wheels.
    if (f.woodsTrail) {
      ctx.setLineDash([4, 3]);
      line([...f.woodsTrail.points, f.woodsTrail.points[0]], Math.max(1.5, f.woodsTrail.half * s), C.trail);
      ctx.setLineDash([]);
    }

    // The roads and any hardstanding, edged, and cut where the ground stops, as one that carries on runs off it (#1539).
    ctx.save();
    ctx.beginPath();
    const [gu, gv] = P(f.ground.minX, f.ground.minZ);
    ctx.rect(gu, gv, (f.ground.maxX - f.ground.minX) * s, (f.ground.maxZ - f.ground.minZ) * s);
    ctx.clip();
    for (const r of f.roads) {
      ctx.lineCap = 'butt';
      line(r.drawn, r.half * 2 * s + 2, C.roadEdge);
      for (const q of r.pads) disc(q.x, q.z, q.r + 1 / s, C.roadEdge);
      line(r.drawn, r.half * 2 * s, C.road);
      for (const q of r.pads) disc(q.x, q.z, q.r, C.road);
    }
    ctx.restore();

    // Hedges, walls and fences, and the gates across their gaps (a shut one solid, the tied-open one dashed).
    ctx.lineCap = 'round';
    for (const h of f.hedges) line([[h.x1, h.z1], [h.x2, h.z2]], Math.max(h.fence ? 1.5 : 2.5, h.width * s), h.wall ? C.wall : h.fence ? C.fence : C.hedge);
    ctx.lineCap = 'butt';
    for (const g of f.gates) {
      ctx.setLineDash(g.shut ? [] : [3, 3]);
      line([[g.from.x, g.from.z], [g.to.x, g.to.z]], 2, C.gate);
    }
    ctx.setLineDash([]);

    // The paddock rail, the ramp, the heap, the buildings.
    if (f.paddock) {
      const [u0, v0] = P(f.paddock.minX, f.paddock.minZ);
      const [u1, v1] = P(f.paddock.maxX, f.paddock.maxZ);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = C.fence;
      ctx.strokeRect(u0, v0, u1 - u0, v1 - v0);
    }
    if (f.ramp) poly(f.ramp, C.fence);
    if (f.muckHeap) {
      ctx.beginPath();
      ctx.ellipse(...P(f.muckHeap.x, f.muckHeap.z), f.muckHeap.rx * s, f.muckHeap.rz * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.muck;
      ctx.fill();
    }
    for (const b of [...f.buildings, ...f.small]) rect(b.rect, b.fill);
    if (f.woodpile) {
      for (const r of f.woodpile.rounds) disc(r.x, r.z, r.r, C.fence);
      poly(f.woodpile.stack, C.fence, C.ink);
    }

    // The names.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of f.labels) if (!l.dynamic) this.drawName(ctx, l.text, l, P(l.x, l.z));

    // Starts and finishes: a green S or a blue F in a small square, so the letter says it as well as the colour.
    ctx.font = '700 10px system-ui, sans-serif';
    for (const m of f.marks ?? []) {
      const [u, v] = P(m.x, m.z);
      ctx.fillStyle = m.kind === 'start' ? C.start : C.finish;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(u - 6, v - 6, 12, 12);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(m.kind === 'start' ? 'S' : 'F', u, v + 0.5);
    }

    // The key's strip, ruled off from the ground: a north arrow and a 50 m scale bar at its right-hand end (the list is drawn each frame, by drawLegend).
    const rv = P(0, f.ground.maxZ)[1];
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.ink;
    ctx.beginPath();
    ctx.moveTo(1, rv);
    ctx.lineTo(W - 1, rv);
    ctx.stroke();
    const [, kv0] = P(0, f.key.minZ);
    const [, kv1] = P(0, f.key.maxZ);
    const nu = W - 30;
    const nv = (kv0 + kv1) / 2 - 4;
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.moveTo(nu, nv - 12);
    ctx.lineTo(nu + 6, nv + 6);
    ctx.lineTo(nu, nv + 2);
    ctx.lineTo(nu - 6, nv + 6);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('N', nu, nv - 20);
    const su = W - 12 - 50 * s;
    const sv = kv1 - 6;
    ctx.fillRect(su, sv, 50 * s, 3);
    ctx.fillRect(su, sv - 3, 1.5, 9);
    ctx.fillRect(su + 50 * s - 1.5, sv - 3, 1.5, 9);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('50 m', su + 25 * s, sv - 8);
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, W - 2);
    return c;
  }

  /**
   * The key, in its strip below the ground: a line for each person, vehicle and item on the map, in as many columns as fit across the sheet's
   * width (past the strip's ends, the north arrow and the scale bar keep the right-hand end), the rows drawn closer if they would not fit down it.
   */
  drawLegend(ctx: CanvasRenderingContext2D, t: MapTransform, markers: MapMarker[]): void {
    const k = this.features.key;
    const [, v0] = t.toMap(0, k.minZ);
    const [, v1] = t.toMap(0, k.maxZ);
    const u0 = 10;
    const u1 = t.width - 100; // the arrow and the scale bar
    const seen = new Set<string>();
    const rows = markers.filter((m): m is MapMarker & { label: string } => !!m.label && !seen.has(m.label) && !!seen.add(m.label));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '11px system-ui, sans-serif';
    const colWidth = Math.max(60, ...rows.map((m) => ctx.measureText(m.label).width)) + 26;
    const cols = Math.max(1, Math.min(rows.length, Math.floor((u1 - u0) / colWidth)));
    const perCol = Math.ceil(rows.length / cols);
    const row = Math.min(15, (v1 - v0 - 4) / Math.max(1, perCol));
    rows.forEach((m, i) => {
      const x = u0 + Math.floor(i / perCol) * colWidth;
      const y = v0 + 8 + (i % perCol) * row;
      this.drawMarker(ctx, { ...m, u: x + 6, v: y, yaw: Math.PI, off: false }, 0.85, true);
      ctx.fillStyle = C.ink;
      ctx.fillText(m.label, x + 16, y);
    });
  }

  drawMarker(ctx: CanvasRenderingContext2D, m: Placed, scale: number, inKey = false): void {
    ctx.save();
    ctx.translate(m.u, m.v);
    const k = scale;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = C.ink;
    if (m.kind === 'you') {
      ctx.rotate(mapAngle(m.yaw ?? 0));
      ctx.beginPath();
      ctx.moveTo(0, -9 * k);
      ctx.lineTo(6 * k, 6 * k);
      ctx.lineTo(0, 3 * k);
      ctx.lineTo(-6 * k, 6 * k);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    } else if (m.kind === 'girl') {
      if (m.help) {
        // Stuck and calling for you: a red ring round her.
        ctx.beginPath();
        ctx.arc(0, 0, 11 * k, 0, Math.PI * 2);
        ctx.strokeStyle = '#e03a2e';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 6 * k, 0, Math.PI * 2);
      ctx.fillStyle = m.colour;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.round(8 * k)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.short ?? '', 0, 0.5);
    } else if (m.kind === 'vehicle' || m.kind === 'trailer') {
      // A box along its heading, a notch at the front. The big ones are bigger.
      ctx.rotate(mapAngle(m.yaw ?? 0));
      const big = m.big ? 1.4 : 1;
      const w = (m.kind === 'trailer' ? 5 : 6) * k * big;
      const h = (m.kind === 'trailer' ? 7 : 9) * k * big;
      ctx.fillStyle = m.colour;
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.fill();
      ctx.stroke();
      if (m.kind === 'vehicle') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, Math.max(1.5, h * 0.18));
      }
    } else {
      // An item: a small diamond.
      const d = 4 * k;
      ctx.beginPath();
      ctx.moveTo(0, -d);
      ctx.lineTo(d, 0);
      ctx.lineTo(0, d);
      ctx.lineTo(-d, 0);
      ctx.closePath();
      ctx.fillStyle = m.colour;
      ctx.fill();
      ctx.stroke();
    }
    if (m.off && !inKey) {
      ctx.restore();
      ctx.save();
      ctx.translate(m.u, m.v);
      ctx.strokeStyle = C.ink;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(0, 0, 9 * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
