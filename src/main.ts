import './debug/reportAddress.ts'; // first, as in startScreen.ts: a frame report's farm in the address (#1780)
// The standard build, whose wasm is a file the browser fetches and caches (the -compat one carries it as base64 inside the bundle).
import * as RAPIER from '@dimforge/rapier3d';
import { Game } from './game.ts';
import { reportAsked } from './debug/frameReport.ts';
import { armFrameReport } from './debug/frameReportStart.ts';
import { pageElement } from './core/pageElement.ts';
import { stream } from './core/random.ts';
import { dealTips } from './start/startScreen.ts';

const status = pageElement('overlay-status');

try {
  const canvas = document.getElementById('game');
  if (!(canvas instanceof HTMLCanvasElement)) throw new TypeError('the page has no canvas #game');
  const game = new Game(RAPIER, canvas);
  if (reportAsked(location.search)) armFrameReport(game); // the frame report (#1780) takes the click past the card
  const loading = game.load((msg) => (status.textContent = msg));
  dealTips(stream(game.seed, 'startTips')); // the start screen's tips, in the day's order: the load makes the seed before it first waits
  await loading;
  // "Ready" waits for what is finished behind the card (start/startCardHost.ts, #1429), and the hint to click with it.
  const hint = document.getElementById('overlay-play');
  const say = (line: string): void => {
    status.textContent = line;
    if (hint) hint.style.visibility = line === 'Ready' ? '' : 'hidden';
  };
  game.card.onStatus = say;
  say(game.card.line);
  game.start();
  // Behind the start screen: the ground cover (world.ts buildLater, #1107), then every shader, its own among them, then the ground the first
  // view wants (#1817), whose few tiles' programs are prepared by then. The shaders first, as theirs is the longer hitch.
  game.world
    .buildLater()
    .then(() => (game.card.coverBuilt = true))
    .then(() => game.prepareShaders())
    .then(() => game.primeView())
    .catch((err) => console.error('Building behind the start screen failed', err));
} catch (err) {
  status.textContent = `Failed to start: ${err instanceof Error ? err.message : String(err)}`;
  throw err;
}
