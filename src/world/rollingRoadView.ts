import './rollingRoad.css';
import * as THREE from 'three';
import { barnLocal, placeInBarn } from './barn.ts';
import { stockRpm, slipLines, type KeptRun, type RoadLog, type RunResult } from '../farm/rollingRoad.ts';
import { context2d } from '../core/pageElement.ts';
import type { BarnData, BarnLayout, WallSpot } from './barn.ts';

/** What the sheet reads of a quad's spec: its stock power and where its engine makes it (some vehicles have neither). */
export interface SheetSpec { stockBhp?: number; topRpmRange?: number[] }

/** A panel on the sheet: a quad's last run, its stock power and the run before. */
export interface SheetPanel { id: string; name: string; run: KeptRun | null; stock: number; fullRpm: number; prev: KeptRun | null; runs: number }

/** What the sheet reads of the game: the barn it hangs in and the scene. */
interface SheetGame { world: { layout: { barn?: Pick<BarnData, 'x' | 'z' | 'yaw'> | null } }; scene: THREE.Object3D }

// What the rolling road leaves behind: the slip she hands you after a run (a small card that fades by itself, because it is not a screen to
// work in) and the results sheet pinned to the barn's back wall, a graph for each quad that has had a run, to check back on later.

const SHEET_W = 0.66; // metres
const SHEET_H = 0.48;
const PX_W = 660;
const PX_H = 480;

/** The panels on the sheet: the four quads run most recently, latest first. Pure. */
export function sheetPanels(
  log: Pick<RoadLog, 'ids' | 'last' | 'before' | 'runs'>, nameOf: (id: string) => string, specOf: (id: string) => SheetSpec | null | undefined, count = 4,
): SheetPanel[] {
  return log
    .ids()
    .reverse()
    .slice(0, count)
    .map((id) => {
      const run = log.last(id);
      const spec = specOf(id);
      const prev = log.before(id);
      return { id, name: nameOf(id), run, stock: spec?.stockBhp ?? 0, fullRpm: spec ? stockRpm(spec) : 6200, prev, runs: log.runs[id].length };
    });
}

/** The results sheet on the barn wall. `anchor` is where its middle is: { x, y, z } on the west wall, facing out over the barn (+x). */
export class RoadSheet {
  declare game: SheetGame;
  declare canvas: HTMLCanvasElement;
  declare texture: THREE.CanvasTexture;
  declare group: THREE.Group;

  constructor({ game, anchor }: { game: SheetGame, anchor: { x: number, y: number, z: number } }) {
    this.game = game;
    const canvas = document.createElement('canvas');
    canvas.width = PX_W;
    canvas.height = PX_H;
    this.canvas = canvas;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const group = new THREE.Group();
    group.name = 'rolling-road-sheet';
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(SHEET_W, SHEET_H), new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.9 }));
    paper.rotation.y = Math.PI / 2; // faces +x, out over the barn
    group.add(paper);
    const tape = new THREE.MeshStandardMaterial({ color: 0xd8cfa6, roughness: 0.6, transparent: true, opacity: 0.85 });
    for (const [dz, dy] of [[-SHEET_W / 2 + 0.03, SHEET_H / 2 - 0.01], [SHEET_W / 2 - 0.03, SHEET_H / 2 - 0.01]] as const) { // a strip of masking tape at each top corner
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.035, 0.09), tape);
      strip.position.set(0.004, dy, dz);
      strip.rotation.x = dz < 0 ? 0.5 : -0.5;
      group.add(strip);
    }
    placeInBarn(game.world.layout, group, anchor.x, anchor.y, anchor.z); // `anchor` is in the barn's own frame
    group.visible = false;
    game.scene.add(group);
    this.group = group;
  }

  /** Redraws the sheet from the log and shows it once there is anything on it. */
  refresh(log: Pick<RoadLog, 'ids' | 'last' | 'before' | 'runs'>, nameOf: (id: string) => string, specOf: (id: string) => SheetSpec | null | undefined): void {
    const panels = sheetPanels(log, nameOf, specOf);
    this.group.visible = panels.length > 0;
    if (!panels.length) return;
    const g = context2d(this.canvas, 'the rolling road sheet');
    g.fillStyle = '#ece6d2';
    g.fillRect(0, 0, PX_W, PX_H);
    g.fillStyle = 'rgba(120,100,60,0.05)'; // the paper's grain
    for (let y = 0; y < PX_H; y += 3) g.fillRect(0, y, PX_W, 1);
    g.fillStyle = '#26333d';
    g.font = 'bold 26px Georgia, serif';
    g.textAlign = 'left';
    g.fillText('ROLLING ROAD RESULTS', 24, 40);
    g.font = '15px Georgia, serif';
    g.fillStyle = '#5a5648';
    g.fillText('Power at the rollers. Dashed line: stock.', 24, 62);
    const cols = 2;
    const cw = (PX_W - 24 * 2 - 18) / cols;
    const ch = 188;
    panels.forEach((p, i) => this.drawPanel(g, p, 24 + (i % cols) * (cw + 18), 80 + Math.floor(i / cols) * (ch + 14), cw, ch));
    this.texture.needsUpdate = true;
  }

  drawPanel(g: CanvasRenderingContext2D, p: SheetPanel, x: number, y: number, w: number, h: number): void {
    const run = p.run;
    if (!run) throw new TypeError(`no run of ${p.id} to draw`); // (a quad on the log has a run) reading it threw
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(38,51,61,0.35)';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w, h);
    g.fillStyle = '#26333d';
    g.font = 'bold 17px Georgia, serif';
    g.textAlign = 'left';
    g.fillText(p.name.replace(/^./, (c) => c.toUpperCase()), x + 8, y + 22);
    // The plot area.
    const px = x + 38;
    const py = y + 34;
    const pw = w - 52;
    const ph = h - 84;
    const top = Math.max(p.stock, run.bhp, ...run.curve.map((c) => c.bhp), 1) * 1.2;
    const maxRpm = p.fullRpm * 1.15;
    const X = (rpm: number): number => px + (Math.min(rpm, maxRpm) / maxRpm) * pw;
    const Y = (bhp: number): number => py + ph - (Math.max(0, bhp) / top) * ph;
    g.strokeStyle = 'rgba(38,51,61,0.18)';
    for (let k = 0; k <= 4; k++) {
      g.beginPath();
      g.moveTo(px, py + (ph * k) / 4);
      g.lineTo(px + pw, py + (ph * k) / 4);
      g.stroke();
    }
    g.strokeStyle = '#26333d';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px, py + ph);
    g.lineTo(px + pw, py + ph);
    g.stroke();
    g.font = '11px Arial, sans-serif';
    g.fillStyle = '#5a5648';
    g.textAlign = 'right';
    for (const k of [0, 2, 4]) g.fillText(String(Math.round((top * (4 - k)) / 4)), px - 4, py + (ph * k) / 4 + 4);
    g.textAlign = 'center';
    for (let r = 2000; r < maxRpm; r += 2000) g.fillText(`${r / 1000}k`, X(r), py + ph + 13);
    // The stock line, dashed.
    g.setLineDash([5, 4]);
    g.strokeStyle = '#a3231d';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px, Y(p.stock));
    g.lineTo(px + pw, Y(p.stock));
    g.stroke();
    g.setLineDash([]);
    // The curve of the latest run.
    const pts = run.curve.length ? run.curve : [{ rpm: run.rpm, bhp: run.bhp }];
    g.strokeStyle = '#1d4f8f';
    g.lineWidth = 2.5;
    g.beginPath();
    pts.forEach((c, i) => (i ? g.lineTo(X(c.rpm), Y(c.bhp)) : g.moveTo(X(c.rpm), Y(c.bhp))));
    g.stroke();
    g.fillStyle = '#1d4f8f';
    g.beginPath();
    g.arc(X(run.rpm), Y(run.bhp), 4, 0, Math.PI * 2);
    g.fill();
    // The figures.
    g.textAlign = 'left';
    g.font = 'bold 14px Georgia, serif';
    g.fillStyle = '#26333d';
    const diff = Number(run.diff); // (kept as the number the run gave)
    const sign = diff > 0 ? '+' : '';
    g.fillText(`${run.bhp.toFixed(1)} bhp at ${run.rpm.toLocaleString('en-GB')} rpm`, x + 8, y + h - 24);
    g.font = '13px Georgia, serif';
    g.fillStyle = diff > 0.5 ? '#2c6a2e' : diff < -0.5 ? '#a3231d' : '#5a5648';
    const last = p.prev ? ` (last time ${p.prev.bhp.toFixed(1)})` : '';
    g.fillText(`Stock ${p.stock}: ${sign}${diff.toFixed(1)}${last}`, x + 8, y + h - 8);
  }
}

/** The slip after a run: a card low on the screen that fades by itself. */
export class RoadSlip {
  declare el: HTMLDivElement;
  declare body: Element;
  declare left: number;

  constructor() {
    const el = document.createElement('div');
    el.className = 'road-slip';
    el.style.display = 'none';
    el.innerHTML = '<div class="rs-card"><div class="rs-title">Rolling road</div><div class="rs-body"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    const body = el.querySelector('.rs-body');
    if (!body) throw new TypeError('the rolling road slip has no body'); // (written just above) filling it threw
    this.body = body;
    this.left = 0;
  }

  get isShown(): boolean {
    return this.left > 0;
  }

  show(name: string, result: RunResult, previous: { bhp: number } | null, seconds = 14): void {
    const lines = slipLines(name, result, previous);
    this.body.replaceChildren(...lines.map((t, i) => Object.assign(document.createElement('div'), { textContent: t, className: i === 1 ? 'rs-big' : '' })));
    this.el.style.display = 'block';
    this.left = seconds;
  }

  hide(): void {
    this.left = 0;
    this.el.style.display = 'none';
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.hide();
  }
}

/**
 * Where the sheet hangs: on the barn's back wall (its own -x) just past the small ads (barnPlan.ts `roadSheet`), at eye height. The wall under
 * the boards is behind the bales, and the boards themselves are full.
 */
export function sheetAnchor(layout: BarnLayout & { roadSheet: WallSpot }, floorY: number): { x: number, y: number, z: number } {
  const at = barnLocal(layout).roadSheet;
  return { x: at.x, y: floorY + at.y, z: at.z };
}
