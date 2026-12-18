// The gamepad's part in the frame (#1890, from game.ts): what its buttons mean just now, read at the top of each frame, and Start playing or
// pausing as a click on the start card or Escape would. The pad itself is input/gamepad.js; the game keeps startFromPad and pauseFromPad, which
// the frame report and a test call. Tested on a stand-in game in tests/contestsLoadParts.test.js.

/** Something that opens over the game: the wheel, the bench, the notebook and the rest. */
interface Opens { isOpen: boolean }
interface PadQuad { manual?: boolean; drivetrain: { gear: number }; gearbox?: { gears: number } | null }

// The bench, the notebook and the rest are built late in the load or by a feature, so they are read where they are met, not checked up front.
interface PadGame {
  hud: { bucketOpen: boolean };
  menu: Opens;
  bench?: Opens & { manual?: Opens | null };
  notebook?: Opens;
  sparesShelf?: Opens;
  keyBoard?: Opens;
  jobBoardView?: Opens;
  classifiedsView?: Opens;
  moneyTin?: Opens;
  storiesView?: Opens;
  shedView?: Opens;
  photos?: { view: Opens };
  player: { isRiding: boolean; seat: unknown };
  riddenUnit?: { quad: PadQuad } | null;
  input: {
    padPlaying: boolean;
    pointerLocked: boolean;
    poll(dt: number, context: object): { radial: unknown, start: boolean };
    requestPointerLock(): void;
    exitPointerLock(): void;
  };
  radialPad: { update(radial: unknown): void };
  card: { playable: boolean };
  audioHub: { unlock(): void };
  isPaused(): boolean;
  closeMenu(): void;
  startFromPad(): void;
  pauseFromPad(): void;
}
type Read = keyof PadGame;
/** Whether the game has these of what the pad reads: checked where each is read, as the start card's stand-in game gives only what Start reads. */
const given = <K extends Read>(g: object, names: readonly K[]): g is Pick<PadGame, K> => names.every((n) => n in g);

/** What each frame reads: the poll's own, and the menus and the like that may not be built yet. */
type FrameGame = Pick<PadGame, 'input' | 'radialPad' | 'isPaused' | 'startFromPad' | 'pauseFromPad' | 'hud' | 'menu' | 'player' | 'riddenUnit' | 'bench' |
  'notebook' | 'sparesShelf' | 'keyBoard' | 'jobBoardView' | 'classifiedsView' | 'moneyTin' | 'storiesView' | 'shedView' | 'photos'>;

export class PadHost {
  target: object;
  frame: FrameGame | null = null;

  constructor(game: object) {
    this.target = game;
  }

  /** The game, as these of what the pad reads; throws if it hasn't them. */
  private need<K extends Read>(...names: K[]): Pick<PadGame, K> {
    const g = this.target;
    if (!given(g, names)) throw new Error(`the gamepad needs ${names.join(', ')}`);
    return g;
  }

  /** The game as each frame reads it, checked on the first frame and kept, so no frame makes a list to check it with. */
  private framed(): FrameGame {
    this.frame ??= this.need('input', 'radialPad', 'isPaused', 'startFromPad', 'pauseFromPad', 'hud', 'menu', 'player');
    return this.frame;
  }

  /** What the pad's buttons mean right now (input/gamepad.js): a menu, the saddle, on foot, or nothing behind the start card. */
  context(): object {
    const g = this.framed();
    if (g.isPaused()) return { mode: 'paused' };
    const bucketOpen = g.hud.bucketOpen;
    if (g.menu.isOpen) return { mode: 'menu', menu: 'wheel' };
    if (g.bench?.isOpen) return { mode: 'menu', menu: 'bench' };
    if (g.notebook?.isOpen || g.bench?.manual?.isOpen || g.sparesShelf?.isOpen || g.keyBoard?.isOpen || g.jobBoardView?.isOpen || g.classifiedsView?.isOpen ||
      g.moneyTin?.isOpen || g.storiesView?.isOpen || g.shedView?.isOpen || g.photos?.view.isOpen) return { mode: 'menu', menu: 'notebook' };
    if (g.player.isRiding) {
      const q = g.riddenUnit?.quad;
      return { mode: 'ride', seat: g.player.seat, bucketOpen, gear: q?.manual ? q.drivetrain.gear : null, gears: q?.gearbox?.gears ?? 0 };
    }
    return { mode: 'foot', bucketOpen };
  }

  /** Reads the pad at the top of a frame: Start plays, pauses or shuts the radial menu, and the radial menu is drawn. */
  poll(dt: number): void {
    const g = this.framed();
    const s = g.input.poll(dt, this.context());
    g.radialPad.update(s.radial);
    // Through the game, not this host's own: the frame report stands its pause in for one that does nothing (debug/frameReportStart.ts).
    if (s.start) {
      if (g.isPaused()) g.startFromPad();
      else g.pauseFromPad();
    }
  }

  /** Start, as a click on the start card: not until the card says "Ready". */
  start(): void {
    const g = this.need('card', 'audioHub', 'input');
    if (!g.card.playable) return;
    g.audioHub.unlock();
    document.getElementById('overlay')?.classList.add('hidden');
    g.input.padPlaying = true;
    g.input.requestPointerLock();
  }

  /** Start again while playing: the pause card. */
  pause(): void {
    const g = this.need('input', 'closeMenu');
    g.input.padPlaying = false;
    if (g.input.pointerLocked) g.input.exitPointerLock(); // its lockchange shows the card
    else {
      document.getElementById('overlay')?.classList.remove('hidden');
      g.closeMenu();
    }
  }
}
