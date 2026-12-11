// The standard build, whose wasm is a file the browser fetches and caches (the -compat one carries it as base64 inside the bundle).
import * as RAPIER from '@dimforge/rapier3d';
import { Game } from './game.js';

const status = document.getElementById('overlay-status');

try {
  const game = new Game(RAPIER, document.getElementById('game'));
  await game.load((msg) => (status.textContent = msg));
  status.textContent = 'Ready';
  game.start();
  // Behind the start screen, and nothing waits for them: the ground cover (world.js buildLater, #1107), then every shader, its own among them,
  // then the ground the first view wants (#1817), whose few tiles' programs are prepared by then. The shaders first, as theirs is the longer hitch.
  game.world.buildLater().then(() => game.prepareShaders()).then(() => game.primeView());
} catch (err) {
  status.textContent = `Failed to start: ${err.message}`;
  throw err;
}
