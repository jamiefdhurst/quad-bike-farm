// The start screen over the game: the logo, Continue and New farm when there's a saved farm, a tip from the FAQ that changes every
// few seconds, and a link to the FAQ page in a new tab. Loaded on its own ahead of main.ts, so it shows while the game is still loading.

import '../debug/reportAddress.ts'; // first: a frame report's farm is in the address before anything reads it (#1780)
import './keyEditor.ts';
import { logoSvg } from './logo.ts';
import { currentBuild, newSince } from './sinceLast.ts';
import { browserStorage, continueInfo, wipeSave } from '../farm/farmSave.ts';
import { reportAsked } from '../debug/frameReport.ts';
import { pageElement } from '../core/pageElement.ts';
import type { Random } from '../core/saveData.ts';

/* global __GIT_LOG_HASHES__ */
const GIT_LOG = typeof __GIT_LOG_HASHES__ === 'string' ? __GIT_LOG_HASHES__ : '';
const BUILD_KEY = 'quadBikeFarmLastBuild';

const TIP_EVERY = 9; // seconds each tip stays up

pageElement('start-logo').innerHTML = logoSvg({ prefix: 'start' });

const tipEl = pageElement('start-tip');
/* global __FAQ_TIPS__ */
const tips = typeof __FAQ_TIPS__ === 'object' ? __FAQ_TIPS__ : []; // from vite.config.js
let order: number[] = []; // dealt by the game once it has its seed (dealTips), so no tip shows before
let at = 0;
function nextTip(): void {
  if (!order.length) return;
  tipEl.textContent = `Tip: ${tips[order[at % order.length]]}`;
  at++;
}
/** Shuffles the tips with the day's stream and shows the first (#1893): main.ts calls it as the game's load makes its seed. */
export function dealTips(random: Random): void {
  order = tips.map((t, i): [number, number] => [random(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  at = 0;
  nextTip();
}
setInterval(() => {
  if (!pageElement('overlay').classList.contains('hidden')) nextTip();
}, TIP_EVERY * 1000);

// Opening the FAQ mustn't count as clicking to play.
pageElement('start-faq').addEventListener('click', (e) => e.stopPropagation());

// The farm that remembers (farm/farmSave.ts). The game behind the card is already the saved farm's next day, so Continue just plays
// (its click reaches the card like any other); New farm forgets the save and loads the page again, which deals a new farm.
const storage = browserStorage();
const saved = continueInfo({ search: location.search, storage });
if (saved) {
  pageElement('start-farm').hidden = false;
  pageElement('start-continue').textContent = `Continue: day ${saved.day}`;
  pageElement('start-new').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!confirm('Start a new farm? The one you have now, and everything it remembers, is gone for good.')) return;
    wipeSave(storage);
    location.reload();
  });
} else if (reportAsked(location.search)) {
  // The frame report (#1780): a farm of its own, measured at every spot of the frame budget, a few minutes with nothing to do.
  pageElement('overlay-play').textContent = 'Click to start the frame report. It takes a few minutes: leave the mouse and keys alone.';
} else if (new URLSearchParams(location.search).has('seed')) {
  pageElement('overlay-play').textContent = 'Click to play. A seeded game: the farm is not saved.';
}

// Called it a day (farm/endOfDayHost.ts callItADay): the page has loaded again as the next day, so the card comes up out of the black the game left.
try {
  if (sessionStorage.getItem('quadBikeFarmNextDay')) {
    sessionStorage.removeItem('quadBikeFarmNextDay');
    pageElement('overlay').classList.add('daybreak');
  }
} catch {
  // no fade
}

// New since last time: what changed since the build you last played. The build counts as played once you click into the game (a click on
// the FAQ link or New farm stops before the card), so a load you only look at doesn't use it up.
const build = currentBuild(GIT_LOG);
let lastBuild: string | null = null;
try {
  lastBuild = localStorage.getItem(BUILD_KEY);
} catch {
  // no memory of it
}
const since = newSince(GIT_LOG, lastBuild);
const sinceEl = pageElement('start-since');
if (since) {
  const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  sinceEl.innerHTML = `<b>New since last time</b><ul>${since.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>${
    since.more ? `<a href="faq.html#changes" target="_blank" rel="noopener">and ${since.more} more</a>` : ''}`;
  sinceEl.hidden = false;
  sinceEl.querySelector('a')?.addEventListener('click', (e) => e.stopPropagation());
}
pageElement('overlay').addEventListener('click', () => {
  sinceEl.hidden = true;
  try {
    if (build && !reportAsked(location.search)) localStorage.setItem(BUILD_KEY, build); // a frame report is not a play of the build (#1780)
  } catch {
    // not remembered
  }
});
