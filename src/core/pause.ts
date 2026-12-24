// When the farm stands still: while the start or pause card covers the game (before the first click, or after Esc lets the mouse go).
// Not while the overlay is only the small hint left by the tuning panel or the console, which you use to watch the game live, nor
// while the bench menu has it out of the way. Pure.

const RUNS_UNDER = ['hidden', 'tuning', 'bench'];

/** `classes`: the overlay's class list (any iterable of names); `display`: its inline style's display, if set. */
export function overlayPauses(classes: Iterable<string>, display = ''): boolean {
  if (display === 'none') return false;
  const list = [...classes];
  return !RUNS_UNDER.some((c) => list.includes(c));
}

/** The pointer taken or let go (game.ts): playing, the card is put away; let go, it comes up, unless the bench or the tuning panel keeps it away. */
export function cardOnLock(classes: { toggle(name: string, on: boolean): unknown }, locked: boolean): void {
  classes.toggle('hidden', locked);
}
