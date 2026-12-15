// What each played frame is timed into, kept out of game.js (#126): the frame rate and 1% low for `perf` (frameStats.js), the cause of each
// long frame (stutters.js) and the play log's note a minute of how play ran where you were (playLogWatch.js, #1786). The game keeps the
// three as `frameStats`, `stutters` and `playLog`, which the console, the panel and the frame report read.
import { FrameStats } from './frameStats.ts';
import { StutterWatch } from './stutters.ts';
import { PlayLogWatch } from './playLogWatch.ts';
import type { PlayLogGame } from './playLogWatch.ts';
import type { FeatureGuard } from './featureGuard.ts';

/** The game as the watch reads it. `frameStats`, `stutters` and `playLog` are the three the watch gives it. */
export interface FrameWatchGame extends PlayLogGame {
  frameStats: FrameStats;
  stutters: StutterWatch;
  playLog: PlayLogWatch;
  frameBreakdown: { latest: Map<string, number> };
  guard: Pick<FeatureGuard, 'frame' | 'stageOf' | 'run'>;
  renderer: { info: { programs: unknown[] | null } };
}

/** Chrome's heap figures, which only it offers. */
interface ChromePerformance {
  memory?: { usedJSHeapSize: number };
}

/** The heap in use, where the browser says. */
function heapBytes(): number | undefined {
  const p: Performance & ChromePerformance = performance;
  return p.memory?.usedJSHeapSize;
}

export class FrameWatch {
  g: FrameWatchGame;

  /** Gives the game `g` its frameStats, stutters and playLog. */
  constructor(g: FrameWatchGame) {
    this.g = g; // set through `this.g`, which tests/gameNames.test.js reads as giving the game these names
    this.g.frameStats = new FrameStats(); // for the console's `perf`
    this.g.stutters = new StutterWatch(); // the cause of each long frame and the heap's growth, for `perf` and the "Frame time" folder
    this.g.playLog = new PlayLogWatch(g); // reads the map, the panel and the console only once play has begun
  }

  /** A played frame that began at `started` (ms, performance.now) has ended, its own work having taken `frameMs`. Run before `guard.endFrame`,
   * which forgets the frame's features the cause is read from. */
  end(started: number, frameMs: number): void {
    const g = this.g;
    const at = started / 1000;
    const cause = g.stutters.frame({
      at, ms: frameMs, stages: g.frameBreakdown.latest, features: g.guard.frame, stageOf: g.guard.stageOf, shaders: g.renderer.info.programs?.length ?? 0,
      heapBytes: heapBytes(),
    });
    g.frameStats.record(at, frameMs);
    g.guard.run('updatePlayLog', () => g.playLog.frame(at, frameMs, cause)); // a minute with the card up is left out by the gap it leaves in the frames
  }
}
