import './notebook.css';
import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { FINDING_OF_FAULT } from '../npc/wontRide.ts';
import { Logbook, DEFAULT_LOGBOOK_PARAMS, LOGBOOK_PARAM_RANGES, shortName, startingCandidates, startingEntries, type LogWhat, type LogbookParams } from './logbook.ts';
import { buildNotebookModel } from './notebookModel.ts';
import { stream } from '../core/random.ts';
import { barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import type { Input } from '../core/input.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import { needs } from '../core/needs.ts';
import { keysIn } from '../input/keysNow.ts';

const FINDING_OF: Record<string, string | undefined> = FINDING_OF_FAULT;
const FAULT_OF_FINDING: Record<string, string | undefined> = Object.fromEntries(Object.entries(FINDING_OF_FAULT).map(([fault, finding]) => [finding, fault]));

/** A girl, as the logbook reads her: who she is, what she knows, and where her head is from you. */
export interface NotebookGirl {
  character: { id: string };
  knows?: { learn(unitId: string, findings: (string | undefined)[]): void } | null;
  voice: { head: THREE.Vector3, listener: THREE.Vector3 };
}

/** A vehicle, as the logbook reads it: its name, its faults and quirks. */
export type NotebookUnit = QuadUnit; // the real one the game hands in (#1891)

/** The game, as the logbook reads it. */
export interface NotebookGame {
  farm?: { day?: number, continuing?: boolean, save: object | null } | null; // a continuing farm has its save
  companions: NotebookGirl[];
  units: NotebookUnit[];
  history: { quads: Record<string, Parameters<typeof startingCandidates>[0]['history']> };
  seed: number;
  world: { layout: { barn: BarnData, bench: { x: number, z: number, height: number, length: number } }, heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  player: { moveEnabled: boolean };
  hud: { toast(text: string): void };
}

/**
 * Amy's logbook: the notebook lying on the workbench, and the page you read when you look at it and press E. What goes in it is decided
 * in logbook.ts; this is the prop, the page, and the check that she was near enough to see what she writes up.
 */
export class Notebook {
  declare game: NotebookGame;
  declare params: LogbookParams;
  declare book: Logbook;
  declare told: boolean;
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;
  declare el: HTMLDivElement;
  declare bodyEl: HTMLElement;

  constructor(game: NotebookGame) {
    this.game = game;
    this.params = { ...DEFAULT_LOGBOOK_PARAMS };
    this.book = new Logbook(this.params);
    this.told = false; // the one-off toast saying where her notes go
    registerTuning(TUNE.items, 'Logbook', this.params, LOGBOOK_PARAM_RANGES);
    this.book.day = game.farm?.day ?? 1;
    const amy = game.companions.find((c) => c.character.id === 'amy');
    if (game.farm?.continuing) {
      // The farm remembers: her page from earlier days, and the faults on it that are still there she still knows about.
      const save = needs(game.farm.save, 'the save a continuing farm was opened from');
      this.book.restore('logbook' in save ? save.logbook : undefined); // undefined without one, as reading it gave
      for (const e of this.book.entries) {
        const fault = e.what?.kind === 'fault' ? e.what.fault : e.what?.kind === 'walk' ? FAULT_OF_FINDING[String(e.what.finding)] : null;
        const unit = fault && game.units.find((u) => shortName(u.name) === e.quad);
        if (fault && unit && unit.quad.faults.has(fault) && amy?.knows) amy.knows.learn(unit.id, [FINDING_OF[fault]]);
      }
    } else {
      // What she had already written down before the first day: some of what is true of the quads at the start, from the seed.
      const candidates = game.units.flatMap((u) => startingCandidates({ name: u.name, history: game.history.quads[u.id], quirks: u.quad.quirks.kinds }));
      const starting = startingEntries(candidates, stream(game.seed, 'notebook'), this.params);
      this.book.seed(starting);
      // Faults she wrote down are faults she knows about, so she won't ride those quads until they're put right (npc/wontRide.ts).
      for (const e of starting) {
        const unit = e.what.kind === 'fault' && game.units.find((u) => shortName(u.name) === e.quad);
        if (unit && amy?.knows) amy.knows.learn(unit.id, [FINDING_OF[String(e.what.fault)]]);
      }
    }
    const b = game.world.layout.bench;
    const top = game.world.heightAt(b.x, b.z) + b.height;
    this.model = buildNotebookModel();
    const own = barnLocal(game.world.layout).bench;
    this.model.rotation.y = 0.35;
    placeInBarn(game.world.layout, this.model, own.x + own.length / 2 - 0.7, top, own.z + 0.05); // by the east end, with the vice
    game.scene.add(this.model);
    // Something to look at: a box a little bigger than the notebook, so you don't have to aim at the cover.
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.45), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.copy(this.model.position);
    this.proxy.position.y += 0.05;
    game.scene.add(this.proxy);
    this.build();
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  prompt(): string {
    return "Read Amy's logbook";
  }

  open(): void {
    const keys = this.el.querySelector('.nb-keys');
    if (keys) keys.textContent = keysIn('[B] to put it down', 'notebook'); // the key that closes it now, or the pad's (#1898)
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('notebook-open');
    this.game.player.moveEnabled = false;
  }

  close(): void {
    this.el.style.display = 'none';
    document.body.classList.remove('notebook-open');
    this.game.player.moveEnabled = true;
  }

  handleInput(input: Pick<Input, 'takeWheelSteps' | 'wasPressed'>): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) this.close();
  }

  update(dt: number): void {
    this.book.update(dt);
  }

  /** Whether Amy is near enough to you to have seen what you were doing at the bench. */
  amySaw(): boolean {
    const amy = this.game.companions.find((c) => c.character.id === 'amy');
    return !!amy && amy.voice.head.distanceTo(amy.voice.listener) <= this.params.writeRange;
  }

  /**
   * Amy writes something about a quad. `saw` is true for what she did herself (her walk-round, topping up the oil); false for what you
   * did at the bench, which she only writes up if she was near enough to see it.
   * `unit` is the quad's unit; `what` is as entryText in logbook.ts reads it.
   */
  note(unit: { name: string }, what: LogWhat, { by = null, saw = false }: { by?: string | null, saw?: boolean } = {}): void {
    if (!saw && !this.amySaw()) return;
    const entry = this.book.write({ quad: shortName(unit.name), what, by });
    if (entry && !this.told) {
      this.told = true;
      this.game.hud.toast("Amy writes it in her logbook on the bench");
    }
  }

  /** Amy writes her ranking of the quads by their buzz (the girls comparing notes). */
  noteRanking(names: readonly string[]): void {
    const entry = this.book.writeRanking(names);
    if (entry && !this.told) {
      this.told = true;
      this.game.hud.toast('Amy writes it in her logbook on the bench');
    }
  }

  build(): void {
    const el = document.createElement('div');
    el.className = 'notebook';
    el.style.display = 'none';
    el.innerHTML = '<div class="nb-card"><div class="nb-title">Amy\'s logbook</div><div class="nb-body"></div><div class="nb-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    const body = el.querySelector<HTMLElement>('.nb-body');
    if (!body) throw new TypeError('the logbook\'s page has no body');
    this.bodyEl = body;
  }

  render(): void {
    const lines = this.book.lines();
    this.bodyEl.replaceChildren(...(lines.length ? lines : ['Nothing written yet.']).map((t) => Object.assign(document.createElement('div'), { textContent: t })));
    this.bodyEl.scrollTop = this.bodyEl.scrollHeight;
  }
}
