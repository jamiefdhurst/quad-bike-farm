// The Tune tab's "Frame time" folder: what a frame costs and where it goes (core/frameBreakdown.js), updated as you watch. It is the first thing on
// the tab, closed. Read-only: it is for finding what to look at, not for changing anything.
import { FRAME_STAGES, stageText } from '../core/frameBreakdown.js';
import { slowestStepsText } from '../core/loadSteps.js';
import { noteLine } from '../core/playLog.js';

const show = (f, label, get) => f.add({ get v() { return get(); } }, 'v').name(label).listen().disable();

/** @param {import('./debugGui.js').DebugGui} d */
export function buildFrameTime(d) {
  const g = d.game;
  const f = d.addFolder('Tune', 'Frame time (what each part of a frame costs)');
  f.close();
  const stats = () => g.frameStats.summary();
  const info = () => g.renderer.info.render;
  show(f, 'Frames a second', () => Math.round(stats().fps));
  show(f, 'The game\'s own time', () => `${stats().ms.toFixed(2)} ms a frame, worst ${stats().worstMs.toFixed(1)}`);
  show(f, 'Slowest 1% of frames', () => `${stats().p99Ms.toFixed(1)} ms, ${stats().longFrames} over 33 ms in 10 s (${stats().longTotal} in all)`);
  for (let i = 0; i < 3; i++) show(f, `Long frame ${i + 1} (newest first)`, () => g.stutters.log.lines()[i] ?? '-');
  // Chrome only (performance.memory); a drop in the heap beside a long frame is named as a memory clean-up above.
  show(f, 'Memory', () => (performance.memory ? `${(g.stutters.heap.used / 1048576).toFixed(0)} MB, allocating ${g.stutters.heap.allocMbPerSecond.toFixed(1)} MB a second` : 'not reported by this browser'));
  // The play log (core/playLogWatch.js, #1786): the last whole minute played; `playlog` in the console lists more and copies the record.
  show(f, 'Last minute played', () => { const n = g.playLog?.record.last(1)[0]; return n ? noteLine(n) : 'none yet'; });
  show(f, 'Biggest part', () => g.frameBreakdown.biggest ?? '-');
  for (const [name] of FRAME_STAGES) show(f, name, () => stageText(g.frameBreakdown.summary().find((s) => s.name === name)));
  // The farm features split out (core/featureGuard.js times each one): the five that take the most.
  for (let i = 0; i < 5; i++) show(f, `Feature ${i + 1} of the slowest`, () => { const s = g.guard.slowest(5)[i]; return s ? `${s.name} ${s.ms.toFixed(3)} ms` : '-'; });
  // A feature whose update threw is caught so the rest of the frame runs (core/featureGuard.js); it is listed here so it is not hidden.
  show(f, 'Features that threw', () => (g.guard.total ? g.guard.summary().map((e) => `${e.name} x${e.count}`).join(', ') : 'none'));
  // The ground's tiles (world/groundTiles.js): how many are drawn at each detail, and the slowest one to build.
  // The worn ground (world/wearTiles.js): tiles exist only where something has worn the ground or thawed its frost.
  show(f, 'Worn ground', () => { const w = g.world.wear.stats(); return `${w.tiles} tiles (${w.far} coarse), ${w.slots} of ${w.of} slots drawn, ${(w.bytes / 1048576).toFixed(2)} MB`; });
  show(f, 'Ground tiles', () => { const t = g.world.terrain.tileSet.stats(); return `${t.built} of ${t.tiles} (${Object.entries(t.bySteps).map(([s, n]) => `${n} at ${s} m`).join(', ')}), ${t.merged} far ones drawn as ${t.regions} meshes, ${t.waiting} waiting, slowest build ${t.worstBuildMs.toFixed(1)} ms`; });
  // The pools the ground's meshes and paintings come from (world/terrain.js, #1803): anything made in play is a pool that ran dry.
  show(f, 'Ground pools', () => { const p = g.world.terrain.poolStats(); return `${p.made} made at load, ${p.freeGeometries} meshes and ${p.freeSlots} paintings free, ${p.grown} made in play`; });
  // The ground's painting (world/groundPaint.js): the tiles painted at full size, those waiting, and the longest a frame has spent painting one.
  show(f, 'Ground painting', () => { const t = g.world.terrain.paintStats(); return `${t.painted} tiles painted, ${t.waiting} waiting, slowest frame ${t.worstFrameMs.toFixed(1)} ms (hand-over ${t.worstFinishMs.toFixed(1)} ms)`; });
  // The far hedges a 300 m tile at a time and the far oaks and bushes a 240 m one (world/farBatch.js, #1076): how many big tiles are drawn, and the worst rebuild after a swap.
  show(f, 'Far batches', () => { const b = g.world.farDetail.batchStats(); return `${b.drawn} of ${b.tiles} drawn, worst rebuild ${b.worstMs.toFixed(2)} ms`; });
  // The still merge's spares (world/staticMerge.js, #1804): what a merge is written into in play, which makes none; a root waiting has a group left unmerged.
  show(f, 'Still merge spares', () => { const s = g.world.farDetail.merge.spares(); return `${s.geometries} kept, ${(s.bytes / 1048576).toFixed(1)} MB, ${s.waiting} waiting for one`; });
  // The load (core/loadSteps.js, #1107): its slowest parts, which include the ground cover built behind the start screen, and where the 1 m grid was worked out.
  show(f, 'Slowest parts of the load', () => slowestStepsText());
  show(f, 'Behind the start card', () => { const s = g.shaderPrep, v = g.groundPrimed; return `${s ? `${s.programs} shaders in ${(s.ms / 1000).toFixed(1)} s` : 'shaders not yet'}; ${v ? `the first view's ground, ${v.built} tiles built and ${v.painted} painted in ${v.ms.toFixed(0)} ms` : 'its ground not yet'}`; }); // #372, #1817
  show(f, 'Ground grid worked out', () => (g.world.groundFromWorkers ? 'in workers, while the models loaded' : 'on the page'));
  show(f, 'Drawn', () => `${info().calls} calls, ${Math.round(info().triangles / 1000)}k triangles`);
  return f;
}
