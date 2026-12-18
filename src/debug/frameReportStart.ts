// Starting the frame report (#1780), kept out of game.js: with `?report` in the address, main.js arms it before play. The click past the start
// card is taken here, first, so the card is put away without taking the mouse (the report moves you itself), and the report runs once.
// It is loaded only then (frameReportRun.ts is a chunk of its own), and the page gets `window.game`, which `measureInPage` drives as the tools do.

import { pageElement } from '../core/pageElement.ts';
import type { ReportGame } from './frameReportRun.ts';

declare global {
  interface Window { game?: unknown } // the game, for the report's measureInPage and the tools that drive the page
}

/** The game as arming the report reads it. */
export interface ArmGame extends ReportGame {
  card: ReportGame['card'] & { playable: boolean };
  audioHub: { unlock(): void };
  pauseFromPad: () => void;
}

/** Arms the report on the game `g`. */
export function armFrameReport(g: ArmGame): void {
  window.game = g;
  const overlay = pageElement('overlay');
  let started = false;
  overlay.addEventListener(
    'click',
    (e) => {
      e.stopImmediatePropagation(); // not game.js's own click, which takes the mouse
      if (!g.card.playable) return; // the card is still finishing: "Ready" says when it takes the click
      g.audioHub.unlock();
      overlay.classList.add('hidden'); // every time: a card brought back mid-report is put away again
      if (started) return;
      started = true;
      g.pauseFromPad = () => {}; // every frame is timed: a pad's Start would stand the farm still under it
      import('./frameReportRun.ts').then(({ runFrameReport }) => runFrameReport(g)).catch((err) => console.error('The frame report failed to start', err));
    },
    { capture: true },
  );
}
