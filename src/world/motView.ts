import './mot.css';
import { elementIn } from '../core/pageElement.ts';

// The MOT sheet the garage hands you after a test (farm/mot.ts `sheetLines`): a paper card low on the screen, like the rolling road's slip, that
// fades by itself. A fail is red and a pass green, and it is how you read what to put right at the bench.

/** The lines the sheet shows (farm/mot.ts `sheetLines`). */
export interface MotLines { title: string; rows: Array<{ name: string; pass: boolean; note: string }>; verdict: string; advice: string }

export class MotSheet {
  declare el: HTMLDivElement;
  declare title: HTMLElement;
  declare rows: HTMLElement;
  declare verdict: HTMLElement;
  declare advice: HTMLElement;
  declare left: number;

  constructor() {
    const el = document.createElement('div');
    el.className = 'mot-sheet';
    el.style.display = 'none';
    el.innerHTML = '<div class="ms-card"><div class="ms-title"></div><div class="ms-rows"></div><div class="ms-verdict"></div><div class="ms-advice"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.title = elementIn(el, '.ms-title');
    this.rows = elementIn(el, '.ms-rows');
    this.verdict = elementIn(el, '.ms-verdict');
    this.advice = elementIn(el, '.ms-advice');
    this.left = 0;
  }

  get isShown(): boolean {
    return this.left > 0;
  }

  show(lines: MotLines, passed: boolean, seconds = 30): void {
    this.title.textContent = lines.title;
    this.rows.replaceChildren(
      ...lines.rows.map((r) => {
        const row = Object.assign(document.createElement('div'), { className: `ms-row ${r.pass ? 'ms-pass' : 'ms-fail'}` });
        row.append(Object.assign(document.createElement('span'), { textContent: r.name }), Object.assign(document.createElement('span'), { textContent: r.pass ? 'pass' : r.note }));
        return row;
      }),
    );
    this.verdict.textContent = lines.verdict;
    this.verdict.className = `ms-verdict ${passed ? 'ms-pass' : 'ms-fail'}`;
    this.advice.textContent = lines.advice;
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
