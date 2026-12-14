import './debug/reportAddress.js'; // first, as in startScreen.js: a frame report's farm in the address (#1780)
// The standard build, whose wasm is a file the browser fetches and caches (the -compat one carries it as base64 inside the bundle).
import * as RAPIER from '@dimforge/rapier3d';
import { Game } from './game.js';
import { reportAsked } from './debug/frameReport.js';
import { armFrameReport } from './debug/frameReportStart.js';

const status = document.getElementById('overlay-status');

try {
  const game = new Game(RAPIER, document.getElementById('game'));
  if (reportAsked(location.search)) armFrameReport(game); // the frame report (#1780) takes the click past the card
  await game.load((msg) => (status.textContent = msg));
  // "Ready" waits for what is finished behind the card (start/startCardHost.js, #1429), and the hint to click with it.
  const hint = document.getElementById('overlay-play');
  const say = (line) => {
    status.textContent = line;
    if (hint) hint.style.visibility = line === 'Ready' ? '' : 'hidden';
  };
  game.card.onStatus = say;
  say(game.card.line);
  game.start();
  // Behind the start screen: the ground cover (world.js buildLater, #1107), then every shader, its own among them, then the ground the first
  // view wants (#1817), whose few tiles' programs are prepared by then. The shaders first, as theirs is the longer hitch.
  game.world
    .buildLater()
    .then(() => (game.card.coverBuilt = true))
    .then(() => game.prepareShaders())
    .then(() => game.primeView())
    .catch((err) => console.error('Building behind the start screen failed', err));
} catch (err) {
  status.textContent = `Failed to start: ${err.message}`;
  throw err;
}
