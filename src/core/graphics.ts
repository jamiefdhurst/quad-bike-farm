// How much the renderer is asked to do: how often a frame is drawn, at what resolution, and how far small ground cover reaches. See
// docs/decisions/world.md, "Drawing less (frame time)".

export const DEFAULT_GRAPHICS_PARAMS = {
  maxFps: 60, // frames drawn a second at most (0: as often as the screen asks, 120 on a ProMotion Mac); the physics steps at 60 regardless
  renderScale: 1.5, // pixels drawn per screen point at most (2 is full Retina); never more than the screen has
  coverDistance: 70, // metres the grass and the stubble are drawn out to (0: all of it)
  roughDistance: 75, // metres the tussocks and bracken on the hill are drawn out to (0: all of it)
  hardcoreDistance: 85, // metres the stone tracks' hardcore, the drive's tarmac and their potholes' water are drawn out to, from a chunk's nearest edge: past the 80 m it fades out by (0: all)
  setPieceDistance: 160, // metres a set piece (the neighbour's farm, brushwood, logs, cone courses, the village) is drawn out to, from its nearest edge (0: all)
  fullDistance: 45, // metres from its nearest edge within which the village is drawn in full, not as a plain far version (0: always full)
  neighbourFullDistance: 90, // the same for the neighbour's farm, which is seen from the lane 45 m off its wall: from the lane you see the dairy's detail (0: always full)
  garageFullDistance: 265, // the same for the village's garage at the bottom of the lane, which is in sight past the lane's houses from where they come in full (#1518; 0: always full)
  hedgeFullDistance: 150, // metres from a tile of hedge or wall within which its leafy blocks are drawn, and beyond which a plain strip is (0: always the blocks)
  treeFullDistance: 70, // metres from a tile of oaks and bushes (the wood's, the hedgerows', every builder's: scatter.ts) within which they are drawn in full, and beyond which as the lighter far ones (0: always in full)
  pieceFullDistance: 60, // metres from a tile of a kit's piece placed in numbers within which it is drawn in full, and beyond which as its plain far version, if it carries one (kits/inNumbers.ts; 0: always in full)
  barnPropsDistance: 35, // metres the barn's racks, charger, generator and jacks are drawn out to, from their nearest edge: more than the barn's corner to corner, so none vanish from inside it (0: all of them)
  vehicleDetailDistance: 60, // metres beyond which a vehicle loses its small parts (bolts, cables, decals, brake bits; 0: never)
  shadowDistance: 80, // metres beyond which a vehicle casts no shadow (0: always)
  shadowSize: 64, // metres across the square the sun's shadows are drawn in (it was 90, centred on you)
  shadowAhead: 22, // metres that square is pushed ahead of you along the way you look, so little is drawn behind you (0: centred on you)
  partPixels: 1, // screen points a part's bounding sphere has to span (radius) to be drawn: a bolt, a cable or a fender too far off to see is left out (0: all drawn)
  mergeStill: 1, // 1: the meshes of a vehicle, the barn or the animals' pens that hold still are drawn merged by material, a few calls for hundreds (0: each drawn alone) (the village too, put back at once but merged again only behind the next card, #2276)
  standStill: 1, // 1: the parts of a vehicle or a piece of scenery are worked out only when something of it changes, and only what is drawn of them is walked (0: every part, every frame) (world/standStill.ts, #2289)
  featureSliceMs: 1.5, // milliseconds a frame the features of the slower tiers share (core/featureSchedule.ts, #1892): when it is spent the rest wait a frame
  mergeBudgetMs: 2, // milliseconds a frame spent building a merge of still meshes; the rest waits for the next frame, the originals drawn till it is whole (#1819)
  mergeShadows: 1, // 1: and their shadows drawn as one mesh for each of them, whatever the materials (0: each merged mesh casts its own)
  viewDistance: 1500, // metres a clear day shows: every weather's fog is a fraction of it (world/farLand.js `farFog`)
  smallShadowDistance: 20, // metres beyond which a small thing (a mug, a bottle, a tool, a bolt) casts no shadow (0: always)
};

export type GraphicsParams = typeof DEFAULT_GRAPHICS_PARAMS;

export const GRAPHICS_PARAM_RANGES: Record<keyof GraphicsParams, [number, number, number]> = {
  maxFps: [0, 240, 10],
  renderScale: [0.5, 3, 0.25],
  coverDistance: [0, 400, 5],
  roughDistance: [0, 400, 5],
  hardcoreDistance: [0, 400, 5],
  setPieceDistance: [0, 600, 10],
  fullDistance: [0, 400, 5],
  neighbourFullDistance: [0, 400, 5],
  garageFullDistance: [0, 400, 5],
  hedgeFullDistance: [0, 600, 10],
  treeFullDistance: [0, 300, 5],
  pieceFullDistance: [0, 300, 5],
  barnPropsDistance: [0, 200, 5],
  vehicleDetailDistance: [0, 300, 5],
  shadowDistance: [0, 400, 5],
  shadowSize: [30, 150, 5],
  shadowAhead: [0, 60, 1],
  partPixels: [0, 4, 0.1],
  mergeStill: [0, 1, 1],
  standStill: [0, 1, 1],
  featureSliceMs: [0.25, 10, 0.25],
  mergeBudgetMs: [0.5, 20, 0.5],
  mergeShadows: [0, 1, 1],
  smallShadowDistance: [0, 200, 5],
  viewDistance: [300, 3000, 50],
};

/** The renderer's pixel ratio: the screen's, but no more than the render scale. */
export function pixelRatioFor(devicePixelRatio: number, params: Pick<GraphicsParams, 'renderScale'>): number {
  return Math.min(devicePixelRatio || 1, params.renderScale);
}

// A frame due a little early still counts: the screen's ticks jitter, and at 120 Hz waiting for a full 1/60 s would skip two in three.
const EARLY = 0.004;

/**
 * Under the fps cap, whether a screen tick at `now` (seconds) draws a frame, given when the next frame is `due`: null if it doesn't, or
 * when the one after is due if it does. Kept as a schedule rather than a gap since the last frame, so the cap holds on average whatever
 * the screen's rate (a 144 Hz or unthrottled screen would otherwise draw at every tick past the early allowance).
 */
export function nextFrameAt(now: number, due: number | null | undefined, maxFps: number): number | null {
  if (!(maxFps > 0)) return now;
  if (due != null && now < due - EARLY) return null;
  const step = 1 / maxFps;
  return due == null || now > due + step ? now + step : due + step; // fallen a whole frame behind: start the schedule again from now
}
