import '../world/classifieds.css';
import type { Story } from './dayStory.ts';
import { keysIn } from '../input/keysNow.ts';

/** What the card reads of the game: you, held still while it is up, and the kept stories. */
interface StoriesGame { player: { moveEnabled: boolean }, stories?: Story[] }

/**
 * The last few days' stories (farm/dayStory.ts), read from the wall calendar by day. A close-up card like the tin's: `B` or `Esc` closes it.
 * It is up while the calendar can't yet be used to call it a day, so the calendar does one thing at a time.
 */
export class StoriesView {
  declare game: StoriesGame;
  declare el: HTMLDivElement;
  declare bodyEl: Element | null;

  constructor({ game }: { game: StoriesGame }) {
    this.game = game;
    const el = document.createElement('div');
    el.className = 'classifieds day-stories';
    el.style.display = 'none';
    el.innerHTML = '<div class="cl-card"><div class="cl-title">The last few days</div><div class="cl-body"></div><div class="cl-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.bodyEl = el.querySelector('.cl-body');
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  open(): void {
    const keys = this.el.querySelector('.cl-keys');
    if (keys) keys.textContent = keysIn('[B] to close', 'notebook'); // the key that closes it now, or the pad's (#1898)
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('classifieds-open');
    this.game.player.moveEnabled = false;
  }

  close(): void {
    this.el.style.display = 'none';
    document.body.classList.remove('classifieds-open');
    this.game.player.moveEnabled = true;
  }

  handleInput(input: { takeWheelSteps(): unknown, wasPressed(code: string): boolean }): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) this.close();
  }

  render(): void {
    const stories = (this.game.stories ?? []).slice().reverse();
    const rows = stories.map((s) => {
      const row = document.createElement('div');
      row.className = 'cl-ad';
      row.textContent = `Day ${s.day}: ${s.text}`;
      return row;
    });
    if (!rows.length) rows.push(Object.assign(document.createElement('div'), { className: 'cl-hint', textContent: 'No days written up yet. Call it a day at the calendar in the evening.' }));
    this.bodyEl?.replaceChildren(...rows);
  }
}
