// What each played frame is timed into, kept out of game.js (#126): the frame rate and 1% low for `perf` (frameStats.js), the cause of each
// long frame (stutters.js) and the play log's note a minute of how play ran where you were (playLogWatch.js, #1786). The game keeps the
// three as `frameStats`, `stutters` and `playLog`, which the console, the panel and the frame report read.
import { FrameStats } from './frameStats.js';
import { StutterWatch } from './stutters.js';
import { PlayLogWatch } from './playLogWatch.js';

export class FrameWatch {
  /** Gives the game `g` its frameStats, stutters and playLog. */
  constructor(g) {
    this.g = g; // set through `this.g`, which tests/gameNames.test.js reads as giving the game these names
    this.g.frameStats = new FrameStats(); // for the console's `perf`
    this.g.stutters = new StutterWatch(); // the cause of each long frame and the heap's growth, for `perf` and the "Frame time" folder
    this.g.playLog = new PlayLogWatch(g); // reads the map, the panel and the console only once play has begun
  }

  /** A played frame that began at `started` (ms, performance.now) has ended, its own work having taken `frameMs`. Run before `guard.endFrame`,
   * which forgets the frame's features the cause is read from. */
  end(started, frameMs) {
    const g = this.g;
    const at = started / 1000;
    const cause = g.stutters.frame({
      at, ms: frameMs, stages: g.frameBreakdown.latest, features: g.guard.frame, stageOf: g.guard.stageOf, shaders: g.renderer.info.programs?.length ?? 0,
      heapBytes: performance.memory?.usedJSHeapSize,
    });
    g.frameStats.record(at, frameMs);
    g.guard.run('updatePlayLog', () => g.playLog.frame(at, frameMs, cause)); // a minute with the card up is left out by the gap it leaves in the frames
  }
}
