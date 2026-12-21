// The in-game console: a line at the bottom of the screen that opens with backslash (see shell.ts for the language and commands.ts for what
// it can do). Not persisted, like the debug panel: its history lasts until the page reloads.
import { Shell, tabStep, hintChoices, type TabStep } from './shell.ts';
import { buildCommands, type CommandHost } from './commands.ts';
import { buildGameTree, type TreeGame } from './gameTree.ts';
import { createHost, type HostGame } from './gameHost.ts';
import { padStatus } from '../input/gamepad.ts';
import { pageElement } from '../core/pageElement.ts';
import type { Input } from '../core/input.ts';
import { keysIn } from '../input/keysNow.ts';

const MAX_LINES = 300;

/** The game as the console reads it: its tree's and its host's, the input it listens to and the debug panel it stands beside. */
export type ConsoleGame = TreeGame & HostGame & { input: Pick<Input, 'on' | 'padStatus'>, debugGui?: { visible: boolean } | null };

export class GameConsole {
  declare game: ConsoleGame;
  declare visible: boolean;
  declare host: CommandHost;
  declare shell: Shell;
  declare tab: TabStep | null;
  declare recall: number;
  declare draft: string;
  declare root: HTMLDivElement;
  declare out: HTMLDivElement;
  declare hint: HTMLDivElement;
  declare input: HTMLInputElement;
  declare listening: boolean;

  constructor(game: ConsoleGame) {
    this.game = game;
    this.visible = false;
    this.host = createHost(game, {
      copy: (text) => {
        navigator.clipboard?.writeText(text);
        console.log(text);
      },
    });
    this.shell = new Shell({ root: buildGameTree(game, this.host), commands: buildCommands(this.host) });
    this.tab = null; // what the last Tab press did, so pressing again goes on to the next choice
    this.recall = -1; // where the up arrow has got to in the history
    this.draft = '';
    this.build();
    this.print('Console. help lists every command, [Tab] completes, backslash or [Esc] shuts it.', 'info');
    // Whether a pad was seen as the game loaded (a browser only lists one once a button has been pressed on it), and when one comes or goes.
    this.print(game.input.padStatus(), 'info');
    game.input.on('padchange', (names) => this.print(padStatus(Array.isArray(names) ? names.map(String) : []), 'info'));
  }

  build(): void {
    const root = document.createElement('div');
    root.id = 'console';
    root.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:30;display:none;font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#e8e8e8;background:rgba(10,12,16,.88);border-top:1px solid #444';
    this.out = document.createElement('div');
    this.out.style.cssText = 'max-height:42vh;overflow-y:auto;padding:6px 10px;white-space:pre-wrap;word-break:break-word';
    this.hint = document.createElement('div');
    this.hint.style.cssText = 'padding:0 10px;min-height:1.35em;max-height:20vh;overflow-y:auto;color:#8aa;white-space:pre-wrap';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;padding:4px 10px 8px;align-items:center';
    const prompt = document.createElement('span');
    prompt.textContent = '>';
    prompt.style.color = '#7cf';
    this.input = document.createElement('input');
    this.input.type = 'text';
    this.input.spellcheck = false;
    this.input.autocomplete = 'off';
    this.input.autocapitalize = 'off';
    this.input.style.cssText = 'flex:1;background:transparent;border:0;outline:0;color:#fff;font:inherit';
    row.append(prompt, this.input);
    root.append(this.out, this.hint, row);
    document.body.appendChild(root);
    this.root = root;
    // The game listens on the window; keys typed here must not reach it (W would walk, E would interact).
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.input.addEventListener('keyup', (e) => e.stopPropagation());
    this.input.addEventListener('keypress', (e) => e.stopPropagation());
  }

  print(text: string, kind = 'out'): void {
    const line = document.createElement('div');
    line.textContent = keysIn(text); // a command's help or a scene's note names a key by its token (#1898)
    line.style.color = kind === 'error' ? '#f88' : kind === 'echo' ? '#7cf' : kind === 'info' ? '#9a9' : '';
    this.out.appendChild(line);
    while (this.out.childNodes.length > MAX_LINES && this.out.firstChild) this.out.removeChild(this.out.firstChild);
    this.out.scrollTop = this.out.scrollHeight;
  }

  /**
   * The mouse stays locked while it is open (typing still works), so the game carries on and shuts again without a click. Esc is the
   * browser's own key for letting go of the mouse and can't be held back or followed by a re-lock, so when that happens the console
   * shuts and the overlay shows only its small hint, as it does for the debug panel, instead of "Ready to play".
   */
  open(): void {
    if (this.visible || document.activeElement?.tagName === 'INPUT') return;
    this.visible = true;
    this.root.style.display = 'block';
    setTimeout(() => this.input.focus(), 0); // after the key that opened it has finished typing
    if (!this.listening) {
      this.listening = true;
      this.game.input.on('lockchange', (locked) => this.onLock(!!locked));
    }
  }

  onLock(locked: boolean): void {
    const overlay = pageElement('overlay');
    if (locked) {
      if (!this.game.debugGui?.visible) overlay.classList.remove('tuning');
    } else if (this.visible) {
      this.close();
      overlay.classList.add('tuning');
    }
  }

  close(): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.style.display = 'none';
    this.input.blur();
  }

  onKey(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === '\\') {
      e.preventDefault();
      return this.close();
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      return this.pressTab(e.shiftKey ? -1 : 1);
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      return this.walkHistory(e.key === 'ArrowUp' ? 1 : -1);
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      return this.submit();
    }
    // Any other key starts a fresh Tab.
    this.tab = null;
    this.recall = -1;
    setTimeout(() => this.showHint(), 0);
  }

  pressTab(dir: number): void {
    const line = this.input.value;
    const step = tabStep(this.shell, line, this.tab, dir);
    if (!step) {
      this.hint.textContent = '';
      return;
    }
    this.tab = step;
    this.input.value = step.line;
    this.showHint();
  }

  /** While typing, every choice for the word you are on, including straight after a '.' or a space. */
  showHint(): void {
    this.hint.textContent = keysIn(hintChoices(this.shell, this.input.value).join('   '));
  }

  walkHistory(dir: number): void {
    const h = this.shell.history;
    if (this.recall === -1) this.draft = this.input.value;
    this.recall = Math.max(-1, Math.min(h.length - 1, this.recall + dir));
    this.input.value = this.recall === -1 ? this.draft : h[h.length - 1 - this.recall];
    this.tab = null;
  }

  submit(): void {
    const line = this.input.value;
    this.input.value = '';
    this.tab = null;
    this.recall = -1;
    this.hint.textContent = '';
    if (!line.trim()) return;
    this.print(`> ${line}`, 'echo');
    this.shell.cleared = false;
    const lines = this.shell.run(line);
    if (this.shell.cleared) this.out.replaceChildren();
    for (const l of lines) this.print(l.text, l.kind);
  }
}
