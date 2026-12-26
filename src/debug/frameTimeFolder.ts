// The Tune tab's "Frame time" folder: what a frame costs and where it goes (core/frameBreakdown.ts), updated as you watch. It is the first thing on
// the tab, closed. Read-only: it is for finding what to look at, not for changing anything.
import { FRAME_STAGES, stageText } from '../core/frameBreakdown.ts';
import { slowestStepsText } from '../core/loadSteps.ts';
import { shaderSplitText } from '../core/shaderPrep.ts';
import { noteLine } from '../core/playLog.ts';
import type GUI from 'lil-gui';
import type { Controller } from 'lil-gui';
import type * as THREE from 'three';
import type { FrameStats } from '../core/frameStats.ts';
import type { StutterWatch } from '../core/stutters.ts';
import type { PlayLogWatch } from '../core/playLogWatch.ts';
import type { FrameBreakdown } from '../core/frameBreakdown.ts';
import type { FeatureGuard } from '../core/featureGuard.ts';
import type { FeatureList } from '../core/feature.ts';
import { tierLine, tierLabel } from '../core/featureSchedule.ts';
import type { ShaderGame } from '../core/gameShaders.ts';
import type { World } from '../world/world.ts';

/** The game as the "Frame time" folder reads it. */
export interface FrameTimeGame {
  frameStats: FrameStats;
  renderer: Pick<THREE.WebGLRenderer, 'info'>;
  stutters: StutterWatch;
  playLog?: PlayLogWatch | null;
  frameBreakdown: FrameBreakdown;
  guard: FeatureGuard;
  features: Pick<FeatureList, 'schedule'>;
  world: Pick<World, 'wear' | 'terrain' | 'farDetail' | 'groundFromWorkers'>;
  shaderPrep?: ShaderGame['shaderPrep'];
  groundPrimed?: { built: number, painted: number, ms: number } | null;
}

/** The panel, as the folder is added to it (debugGui.ts). */
export interface FrameTimePanel { game: FrameTimeGame, addFolder(tab: string, title: string): GUI }

/** Chrome's heap size, which only it reports: whether this browser does. */
const reportsMemory = (): boolean => 'memory' in performance && !!performance.memory;

const show = (f: GUI, label: string, get: () => unknown): Controller => f.add({ get v() { return get(); } }, 'v').name(label).listen().disable();

export function buildFrameTime(d: FrameTimePanel): GUI {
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
  show(f, 'Memory', () => (reportsMemory() ? `${(g.stutters.heap.used / 1048576).toFixed(0)} MB, allocating ${g.stutters.heap.allocMbPerSecond.toFixed(1)} MB a second` : 'not reported by this browser'));
  // The play log (core/playLogWatch.ts, #1786): the last whole minute played; `playlog` in the console lists more and copies the record.
  show(f, 'Last minute played', () => { const n = g.playLog?.record.last(1)[0]; return n ? noteLine(n) : 'none yet'; });
  show(f, 'Biggest part', () => g.frameBreakdown.biggest ?? '-');
  for (const [name] of FRAME_STAGES) show(f, name, () => stageText(g.frameBreakdown.summary().find((s) => s.name === name)));
  // The farm features split out (core/featureGuard.ts times each one): the five that take the most.
  for (let i = 0; i < 5; i++) show(f, `Feature ${i + 1} of the slowest`, () => { const s = g.guard.slowest(5)[i]; return s ? `${s.name} ${s.ms.toFixed(3)} ms` : '-'; });
  // How often the features run (core/featureSchedule.ts, #1892): each tier's count and how often it really ran; the slower two share
  // Graphics' featureSliceMs, so when the farm is busy they run less often rather than the frame taking longer.
  for (const s of g.features.schedule.stats) show(f, `Features ${tierLabel(s.tier).toLowerCase()}`, () => tierLine(s));
  // A feature whose update threw is caught so the rest of the frame runs (core/featureGuard.ts); it is listed here so it is not hidden.
  show(f, 'Features that threw', () => (g.guard.total ? g.guard.summary().map((e) => `${e.name} x${e.count}`).join(', ') : 'none'));
  // The ground's tiles (world/groundTiles.js): how many are drawn at each detail, and the slowest one to build.
  // The worn ground (world/wearTiles.ts): tiles exist only where something has worn the ground or thawed its frost.
  show(f, 'Worn ground', () => { const w = g.world.wear.stats(); return `${w.tiles} tiles (${w.far} coarse), ${w.slots} of ${w.of} slots drawn, ${(w.bytes / 1048576).toFixed(2)} MB`; });
  show(f, 'Ground tiles', () => { const t = g.world.terrain.tileSet.stats(); return `${t.built} of ${t.tiles} (${Object.entries(t.bySteps).map(([s, n]) => `${n} at ${s} m`).join(', ')}), ${t.merged} far ones drawn as ${t.regions} meshes, ${t.waiting} waiting, slowest build ${t.worstBuildMs.toFixed(1)} ms`; });
  // The pools the ground's meshes and paintings come from (world/terrain.ts, #1803): anything made in play is a pool that ran dry.
  show(f, 'Ground pools', () => { const p = g.world.terrain.poolStats(); return `${p.made} made at load, ${p.freeGeometries} meshes and ${p.freeSlots} paintings free, ${p.grown} made in play`; });
  // The ground's painting (world/groundPaint.js): the tiles painted at full size, those waiting, and the longest a frame has spent painting one.
  show(f, 'Ground painting', () => { const t = g.world.terrain.paintStats(); return `${t.painted} tiles painted, ${t.waiting} waiting, slowest frame ${t.worstFrameMs.toFixed(1)} ms (hand-over ${t.worstFinishMs.toFixed(1)} ms)`; });
  // The far hedges a 300 m tile at a time and the far oaks, bushes and kit pieces a bigger one (world/farBatch.ts, #1076, #1490): how many big tiles are drawn, and the worst rebuild after a swap.
  show(f, 'Far batches', () => { const b = g.world.farDetail.batchStats(); return `${b.drawn} of ${b.tiles} drawn, worst rebuild ${b.worstMs.toFixed(2)} ms`; });
  // The still merge's spares (world/staticMerge.ts, #1804): what a merge is written into in play, which makes none; a root waiting has a group left unmerged.
  show(f, 'Still merge spares', () => { const s = g.world.farDetail.merge.spares(); return `${s.geometries} kept, ${(s.bytes / 1048576).toFixed(1)} MB, ${s.waiting} waiting for one`; });
  // The vehicles and the scenery standing still (world/standStill.ts, #2289): only the parts that change are worked out, and only those drawn are walked by the renderer.
  show(f, 'Vehicles standing still', () => { const s = g.world.farDetail.standing.stats(); return `${s.still} of ${s.vehicles}, ${s.walked} of their ${s.parts} parts walked`; });
  show(f, 'Scenery standing still', () => { const s = g.world.farDetail.standing.stats(true); return `${s.still} of ${s.vehicles} pieces, ${s.walked} of their ${s.parts} parts walked`; });
  // The load (core/loadSteps.ts, #1107): its slowest parts, which include the ground cover built behind the start screen, and where the 1 m grid was worked out.
  show(f, 'Slowest parts of the load', () => slowestStepsText());
  show(f, 'Behind the start card', () => { const s = g.shaderPrep, v = g.groundPrimed; return `${s ? `${s.programs} shaders in ${(s.ms / 1000).toFixed(1)} s (${shaderSplitText(s.split)})` : 'shaders not yet'}; ${v ? `the first view's ground, ${v.built} tiles built and ${v.painted} painted in ${v.ms.toFixed(0)} ms` : 'its ground not yet'}`; }); // #372, #1817
  show(f, 'Ground grid worked out', () => (g.world.groundFromWorkers ? 'in workers, while the models loaded' : 'on the page'));
  show(f, 'Drawn', () => `${info().calls} calls, ${Math.round(info().triangles / 1000)}k triangles`);
  return f;
}
