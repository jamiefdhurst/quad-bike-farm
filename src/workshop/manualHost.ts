import './manual.css';
import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import { QUAD_SPECS, EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../vehicle/quadSpecs.ts';
import { DEFAULT_MANUAL_PARAMS, MANUAL_PARAM_RANGES, ManualBook, SPECS_HEADS, SPECS_SUB, bookChapters, readGuide, specsNotes, whoTurnsTo, writeGuide, yearsText } from './manual.ts';
import type { ManualParams, ManualSpec, ManualChapter, ManualPage } from './manual.ts';
import { drawSketch, drawStains, keepUnits } from './manualDrawing.ts';
import { buildManualModel } from './manualModel.ts';
import { needs } from '../core/needs.ts';
import { stream } from '../core/random.ts';
import { elementIn } from '../core/pageElement.ts';
import type { Input } from '../core/input.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import { keysIn } from '../input/keysNow.ts';

const SPECS = [...QUAD_SPECS, ...EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC];

/** The browser's localStorage, or null where it can't be had (a private window, blocked site data, tests). */
function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const ESCAPES: Record<string, string | undefined> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

/** A vehicle, as the manual finds its chapter: by its model. */
interface ManualUnit {
  model: string;
}

/** A girl, as the manual has her turn to a job's page and look down at it. */
interface ManualGirl {
  character: { id: string };
  params: { readsManual?: number };
  root: { position: THREE.Vector3 };
  availability(): { canRemark: boolean };
  attend?: (at: THREE.Vector3, how: { weight: number, seconds: number }) => void;
}

/** The game, as the workshop manual reads it. */
export interface ManualGame {
  seed: number;
  rustyUnit?: { spec: ManualSpec } | null;
  world: { layout: { barn: BarnData, bench: { x: number, z: number, height: number, length: number } }, heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  interaction?: ItemInteraction;
  companions: ManualGirl[];
  audioHub?: { useCue?: (name: string) => void } | null;
  player: { moveEnabled: boolean };
  bench?: {
    isOpen: boolean;
    unitAtBench(): ManualUnit | null;
    hand?: { active: boolean, unit: ManualUnit | null, hand: { job: { kind: string } } | null } | null;
  } | null;
}

/**
 * The workshop manual in the running game (#221): the book lying open on the bench, its close-up (E on it), the page beside the bench's
 * card while a job is under way (bench.js), and the one at the side of the screen on a job by hand when the book is open at it. Amy has
 * it open at the job the moment you start one if she is by the bench; Jess never reads it (manual.js whoTurnsTo). The bench builds this
 * as `manual`, and owns the steps-on-the-card switch it keeps here (`guide`).
 */
export class WorkshopManual {
  declare game: ManualGame;
  declare params: ManualParams;
  declare guide: boolean;
  declare book: ManualBook;
  declare turnedBy: string | null;
  declare open_: boolean;
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;
  declare el: HTMLElement;
  declare leftEl: HTMLElement;
  declare rightEl: HTMLElement;
  declare stainsEl: HTMLCanvasElement | null;
  declare keysEl: HTMLElement;
  declare sideEl: HTMLElement;
  declare sideShown: boolean;
  declare turnTo: () => number;

  constructor(game: ManualGame) {
    this.game = game;
    this.turnTo = stream(game.seed, 'manualTurn'); // whether a girl near the bench turns to the page for you
    this.params = { ...DEFAULT_MANUAL_PARAMS };
    registerTuning(TUNE.items, 'Workshop manual', this.params, MANUAL_PARAM_RANGES);
    this.guide = readGuide(storage()); // the steps on the bench's card and in a job by hand's guide; off, the manual is the only place they are
    this.book = new ManualBook(bookChapters(SPECS, game.rustyUnit?.spec ?? null, this.params)); // the rusty quad's chapter first, when there is one
    this.turnedBy = null; // who last turned it to a job: 'amy', or null when you did
    this.open_ = false;
    const L = game.world.layout;
    const own = barnLocal(L).bench;
    const top = game.world.heightAt(L.bench.x, L.bench.z) + L.bench.height;
    this.model = buildManualModel();
    this.model.rotation.y = 0.06; // its head to the wall, so it reads the right way up from in front of the bench
    placeInBarn(L, this.model, own.x - own.length / 2 + 0.88, top, own.z - 0.155); // at the bench's far end from the vice, between the charger and the leads
    game.scene.add(this.model);
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.32), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.copy(this.model.position);
    this.proxy.position.y += 0.04;
    this.proxy.rotation.y = this.model.rotation.y;
    game.scene.add(this.proxy);
    game.interaction?.add({
      target: this.proxy,
      priority: 1, // it lies on the bench, whose box would otherwise be hit first
      prompt: () => 'Read the workshop manual', // with something in your hands too: reading it takes none, and a job by hand is when you come to look
      feedback: 'paper',
      interact: () => this.open(),
    });
    this.build();
    this.paint();
  }

  get isOpen(): boolean {
    return this.open_;
  }

  /** The chapter it lies open at: the book always has one. */
  get chapter(): ManualChapter {
    return needs(this.book.chapter, 'the chapter the manual is open at');
  }

  // The steps on the card ------------------------------------------------------------------------------------------------------

  /** Turns the steps on the bench's card (and the guide on a job by hand) on or off, and keeps it for next time. */
  setGuide(on: boolean): void {
    this.guide = !!on;
    writeGuide(storage(), this.guide);
  }

  // A job starting -------------------------------------------------------------------------------------------------------------

  /** A job `kind` is starting on `unit`: a girl who reads the manual and is by the bench has it open at the page already. Returns her id. */
  jobStarted(unit: ManualUnit, kind: string): string | null {
    const at = this.model.position;
    const girls = this.game.companions.map((c) => ({
      id: c.character.id,
      readsManual: c.params.readsManual ?? 0,
      distance: Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z),
      canRemark: c.availability().canRemark,
      c,
    }));
    const who = whoTurnsTo(girls, this.turnTo, this.params);
    if (!who || !this.book.openAt(unit.model, kind)) return null;
    this.turnedBy = who;
    needs(girls.find((g) => g.id === who), 'the girl who turned to it').c.attend?.(at.clone().setY(at.y + 0.05), { weight: 0.8, seconds: 2 }); // she looks down at the page she has found
    this.paint();
    return who;
  }

  /** Whether the book lies open at `unit`'s page for `kind`. */
  openAtJob(unit: ManualUnit | null | undefined, kind: string): boolean {
    return !!unit && this.book.isAt(unit.model, kind);
  }

  /** You turn it a page (the arrows, in its close-up or beside the bench's card). */
  turn(step: number): boolean {
    if (!this.book.turn(step)) return false;
    this.turnedBy = null;
    this.game.audioHub?.useCue?.('paper');
    this.paint();
    return true;
  }

  // The close-up -----------------------------------------------------------------------------------------------------------------

  open(): void {
    this.open_ = true;
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('manual-open');
    this.game.player.moveEnabled = false;
  }

  close(): void {
    this.open_ = false;
    this.el.style.display = 'none';
    document.body.classList.remove('manual-open');
    this.game.player.moveEnabled = true;
  }

  /** Keys in the close-up: the arrows turn a page, W and S pick a job on a contents page and E turns to it, B and Esc put it down. */
  handleInput(input: Pick<Input, 'takeWheelSteps' | 'wasPressed'>): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) return this.close();
    const across = (input.wasPressed('ArrowRight') ? 1 : 0) - (input.wasPressed('ArrowLeft') ? 1 : 0);
    if (across && this.turn(across)) this.render();
    const down = (input.wasPressed('KeyS') || input.wasPressed('ArrowDown') ? 1 : 0) - (input.wasPressed('KeyW') || input.wasPressed('ArrowUp') ? 1 : 0);
    if (down) {
      this.book.pickRow(down);
      this.render();
    }
    if (input.wasPressed('KeyE') && this.book.pressRow()) {
      this.turnedBy = null;
      this.game.audioHub?.useCue?.('paper');
      this.paint();
      this.render();
    }
  }

  /** While a job by hand is under way, the page at the side of the screen when the book is open at it. */
  update(): void {
    const hand = this.game.bench?.hand;
    const show = !!hand?.active && this.openAtJob(hand.unit, needs(hand.hand, 'the job by hand').job.kind) && !this.game.bench?.isOpen;
    if (show !== this.sideShown) {
      this.sideShown = show;
      this.sideEl.style.display = show ? 'block' : 'none';
      if (show) this.fillPage(this.sideEl, false);
    }
  }

  // Drawing -----------------------------------------------------------------------------------------------------------------------

  /** Prints the open spread on the book on the bench. */
  paint(): void {
    this.model.userData.paint(this.book.chapter, this.book.page, this.book.folio);
    if (this.sideShown) this.fillPage(this.sideEl, false);
  }

  build(): void {
    const el = document.createElement('div');
    el.className = 'manual';
    el.style.display = 'none';
    el.innerHTML = '<div class="mn-spread"><div class="mn-page mn-left"></div><div class="mn-page mn-right"></div><canvas class="mn-stains"></canvas></div><div class="mn-keys"></div>';
    document.body.appendChild(el);
    this.el = el;
    this.leftEl = elementIn(el, '.mn-left');
    this.rightEl = elementIn(el, '.mn-right');
    this.stainsEl = el.querySelector<HTMLCanvasElement>('.mn-stains'); // drawn on only where it can be (stain)
    this.keysEl = elementIn(el, '.mn-keys');
    const side = document.createElement('div');
    side.className = 'manual-side';
    side.style.display = 'none';
    document.body.appendChild(side);
    this.sideEl = side;
    this.sideShown = false;
  }

  /** The running head: the chapter's vehicle and its years. */
  head(text: string): string {
    const c = this.chapter;
    return `<div class="mn-head"><span>${esc(c.name)}  ${yearsText(c.years)}</span><span>${esc(text)}</span></div>`;
  }

  /** The close-up's spread: a contents page with its jobs as rows, or a job's tools and steps on the left and its drawing and figures on the right. */
  render(): void {
    const c = this.chapter;
    const page = this.book.page;
    const folio = this.book.folio;
    this.el.classList.toggle('older', !!c.older);
    if (!page) {
      const half = Math.ceil(c.pages.length / 2);
      const rows = (from: number, to: number): string => c.pages.slice(from, to).map((p, i) => `<div class="mn-row${this.book.row === from + i ? ' picked' : ''}">${from + i + 1}  ${esc(p.title)}</div>`).join('');
      this.leftEl.innerHTML = `${this.head('Contents')}<div class="mn-chapter">${esc(c.name)}</div><div class="mn-sub">Workshop manual  ·  ${yearsText(c.years)}</div>${rows(0, half)}<div class="mn-folio">${folio}</div>`;
      this.rightEl.innerHTML = `${this.head('Contents')}${rows(half, c.pages.length)}<div class="mn-folio">${folio + 1}</div>`;
      this.keysEl.textContent = keysIn('← → another vehicle   ·   [W] [S] pick a job   ·   [E] turn to it   ·   [B] put it down', 'notebook');
    } else if (page.specs) {
      // The specifications (#2123): the table on the left, the drawing and how they are read on the right.
      this.fillPage(this.leftEl, true);
      const notes = specsNotes(page).map((n) => `<p>${esc(n)}</p>`).join('');
      this.rightEl.innerHTML = `${this.head(page.title)}<canvas class="mn-drawing" width="360" height="300"></canvas><div class="mn-label">Notes</div><div class="mn-notes">${notes}</div><div class="mn-folio">${folio + 1}</div>`;
      this.sketch(this.rightEl.querySelector<HTMLCanvasElement>('.mn-drawing'), page.drawing);
      this.keysEl.textContent = keysIn('← → turn the page   ·   [B] put it down', 'notebook');
    } else {
      this.fillPage(this.leftEl, true);
      const fig = page.figures.map(([what, value]) => `<tr><td>${esc(what)}</td><td>${esc(value)}</td></tr>`).join('');
      this.rightEl.innerHTML = `${this.head(page.title)}<canvas class="mn-drawing" width="360" height="300"></canvas><div class="mn-label">Figures</div><table class="mn-figures">${fig}</table><div class="mn-folio">${folio + 1}</div>`;
      this.sketch(this.rightEl.querySelector<HTMLCanvasElement>('.mn-drawing'), page.drawing);
      this.keysEl.textContent = keysIn('← → turn the page   ·   [B] put it down', 'notebook');
    }
    this.stain(this.stainsEl, c.older, folio, !!page?.specs);
  }

  /** The specifications table (#2123): what, as it left the factory, and its tolerance, a row each. */
  specsTable(page: ManualPage): string {
    const head = `<tr>${SPECS_HEADS.map((t) => `<th>${esc(t)}</th>`).join('')}</tr>`;
    // The page breaks a line after a hyphen too: the pre-mix and its ratio are kept on one line as the canvas keeps them.
    const cell = (t: string): string => `<td>${esc(keepUnits(t)).replace(/pre-mix\u00a0[\d:]+/g, (m) => `<span class="mn-nowrap">${m}</span>`)}</td>`;
    const rows = (page.specs ?? []).map((r) => `<tr>${cell(r.what)}${cell(r.factory)}${cell(r.tolerance)}</tr>`).join('');
    return `<table class="mn-specs">${head}${rows}</table>`;
  }

  /** A job's page of words (tools and steps) into `el`; `spread` for the close-up's left page, otherwise the single page shown while you work. */
  fillPage(el: HTMLElement, spread: boolean): void {
    const c = this.chapter;
    const page = this.book.page;
    el.classList.toggle('older', !!c.older);
    if (!page) {
      el.innerHTML = `${this.head('Contents')}<div class="mn-chapter">${esc(c.name)}</div><div class="mn-hint">Open at the contents: turn it to the job with ← →</div>`;
      return;
    }
    if (page.specs) {
      el.innerHTML = `${this.head(page.title)}<div class="mn-title">${esc(page.title)}</div><div class="mn-sub">${esc(SPECS_SUB)}</div>${this.specsTable(page)}${spread ? `<div class="mn-folio">${this.book.folio}</div>` : ''}`;
      return;
    }
    const steps = page.steps.map((s) => `<li>${esc(s)}</li>`).join('');
    const fig = spread ? '' : `<div class="mn-label">Figures</div><table class="mn-figures">${page.figures.map(([w, v]) => `<tr><td>${esc(w)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;
    el.innerHTML = `${this.head(page.title)}<div class="mn-title">${esc(page.title)}</div><div class="mn-label">Tools</div><div class="mn-tools">${esc(page.tools.join(', '))}</div><div class="mn-label">Order of work</div><ol class="mn-steps">${steps}</ol>${fig}${spread ? `<div class="mn-folio">${this.book.folio}</div>` : ''}`;
  }

  sketch(canvas: HTMLCanvasElement | null, kind: string): void {
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSketch(ctx, kind, 10, 10, canvas.width - 20, canvas.height - 20);
  }

  /** An old copy's stains over the spread; on the specifications only over the right page, beside the table and never on a figure. */
  stain(canvas: HTMLCanvasElement | null, older: boolean | undefined, folio: number, besideTable = false): void {
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return;
    canvas.width = 800;
    canvas.height = 520;
    ctx.clearRect(0, 0, 800, 520);
    if (!older) return;
    const seed = folio * 977 + this.chapter.id.length * 131;
    if (!besideTable) return void drawStains(ctx, 800, 520, seed);
    ctx.save();
    ctx.translate(400, 0);
    drawStains(ctx, 400, 520, seed);
    ctx.restore();
  }

  /** The page beside the bench's card while a job is under way there (bench.ts): the book as it lies, whatever page that is. */
  benchPage(el: HTMLElement): void {
    this.fillPage(el, false);
  }

  // The debug panel and the console ----------------------------------------------------------------------------------------------

  describe(): string {
    const c = this.chapter;
    return `open at ${c.name}, ${this.book.page ? this.book.page.title : 'contents'}${this.turnedBy ? ` (${this.turnedBy} turned it there)` : ''}; steps on the card ${this.guide ? 'on' : 'off'}`;
  }

  /**
   * Turns it to job `kind` in vehicle `id`'s chapter (by its model: farm300, plover, tor ...), or the vehicle at the bench's when `id` is
   * 'bench'; 'amy' as `by` turns it as she does when a job starts, so she looks down at it. `read` opens the close-up on it.
   */
  debugOpen(id = 'bench', kind = 'plug', { by = null, read = false }: { by?: string | null, read?: boolean } = {}): string {
    const unit = id === 'bench' ? needs(this.game.bench, 'the bench').unitAtBench() : null;
    const vid = unit ? unit.model : id;
    if (!vid || vid === 'bench') return 'no vehicle at the bench';
    if (kind === 'contents') {
      const ci = this.book.chapters.findIndex((c) => c.id === vid);
      if (ci < 0) return `there is no chapter for ${vid}`;
      this.book.at = { chapter: ci, page: -1 };
    } else if (!this.book.openAt(vid, kind)) return `the ${vid} chapter has no page for ${kind}`;
    this.turnedBy = by;
    if (by) this.game.companions.find((c) => c.character.id === by)?.attend?.(this.model.position.clone(), { weight: 0.8, seconds: 2 });
    this.paint();
    if (read) this.open();
    return `the workshop manual is open at ${this.chapter.name}, ${this.book.page?.title ?? 'contents'}`;
  }
}
