// "This game", at the top of the panel whichever tab is open (#1893): the seeds it was dealt from, and a link that starts it again.
import type GUI from 'lil-gui';
import { seedLink, type SeededGame } from '../core/gameSeeds.ts';

export interface SeedsGame extends SeededGame {
  seed: number;
  farmSeed: number;
  farm: { day: number };
  hud: { toast(text: string, seconds?: number): void };
}

export function buildSeeds(gui: GUI, g: SeedsGame): GUI {
  const f = gui.addFolder('This game');
  const row = { day: String(g.seed), farm: String(g.farmSeed), number: String(g.farm.day) }; // as text, so a seed shows whole; none changes in a game
  f.add(row, 'day').name('Day\'s seed').disable();
  f.add(row, 'farm').name('Farm\'s seed').disable();
  f.add(row, 'number').name('Day').disable();
  const copy = (): void => {
    const link = seedLink(location.href, g);
    console.info(link);
    const failed = (): void => g.hud.toast('The browser would not copy it: the link is in its console');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(link).then(() => g.hud.toast('Link to this game copied'), failed);
  };
  f.add({ copy }, 'copy').name('Copy a link that starts this game again');
  return f;
}
