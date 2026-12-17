// How the ground under a tyre feels beyond grass and mud: the farm road's tarmac grips harder and rolls easier, the stubble fields roll
// easier than grass and go greasy in the wet. Pure; the quad takes a grip and a rolling factor from it for each wheel and for itself.

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const DEFAULT_SURFACE_PARAMS = {
  tarmacGrip: 1.3, // grip on dry tarmac, times the tyre's grip on grass
  tarmacWetGrip: 1.15, // and on wet tarmac (the ground's usual wet loss comes on top)
  stubbleGrip: 1, // grip on dry stubble: firm, like dry grass
  stubbleWetGrip: 0.85, // and on wet stubble: greasier than wet grass
  tarmacRoll: 0.6, // drag rolling on tarmac (rolling resistance and the body's damping), times that on grass
  stubbleRoll: 0.75, // and on stubble: short and firm, so a quad runs on quicker than through grass
  snowGrip: 0.62, // grip on ground under full snow, as a factor on what it would be bare (tarmac too); between wet grass and mud
  snowRoll: 1.25, // and its rolling drag under full snow: tyres push it about
  leafGrip: 0.72, // grip on the wood's floor in autumn when the leaves are soaking wet, as a factor on what it would be bare
  leafDryShare: 0.35, // how much of that slip a dry day has: dry leaves are loose but not greasy
  leafRoll: 1.12, // and the extra rolling drag in wet leaves, at most
  gravelGrip: 0.72, // grip on loose gravel (the pit's walls, floor and haul road) as a factor on grass, at full looseness; the walls are looser than the floor
  stoneLoose: 0.45, // how loose the farm's stone tracks are, as a share of the pit's gravel: hardcore compacted by years of wheels
  gravelRoll: 1.2, // and its rolling drag: tyres sink in and push it about
  chainSnowGrip: 0.94, // a snow-chained wheel's grip under full snow, as a factor on bare ground, in place of snowGrip (#142)
  chainBareGrip: 0.9, // and its grip off the snow, on tarmac or bare ground: steel links on a hard surface
};

export type SurfaceParams = typeof DEFAULT_SURFACE_PARAMS;

export const SURFACE_PARAM_RANGES = {
  tarmacGrip: [0.5, 2, 0.01],
  tarmacWetGrip: [0.5, 2, 0.01],
  stubbleGrip: [0.5, 1.5, 0.01],
  stubbleWetGrip: [0.5, 1.5, 0.01],
  tarmacRoll: [0.1, 1.5, 0.01],
  stubbleRoll: [0.1, 1.5, 0.01],
  snowGrip: [0.2, 1, 0.01],
  snowRoll: [0.8, 2, 0.01],
  leafGrip: [0.3, 1, 0.01],
  leafDryShare: [0, 1, 0.05],
  leafRoll: [1, 1.6, 0.01],
  gravelGrip: [0.3, 1, 0.01],
  gravelRoll: [1, 1.8, 0.01],
  stoneLoose: [0, 1, 0.01],
  chainSnowGrip: [0.5, 1.1, 0.01],
  chainBareGrip: [0.5, 1.1, 0.01],
};

/**
 * Grip and rolling drag for ground that is `tarmac` and `stubble` (0..1 each, the rest grass), `wet` 0..1 and under `snow` 0..1 of
 * cover, as factors on grass. `leaf` is 0..1 how deep in autumn leaves the ground is (autumn.js): they slip more the wetter they are. `gravel` is 0..1 how loose the ground is
 * (the gravel pit's, world/quarry.ts): it slips and drags the same wet or dry. `chains` is 0..1 how much of a snow chain's gain the wheel
 * has (vehicle/snowChains.ts share): under snow it grips nearly as on bare ground, and on what isn't under snow a little less.
 */
export function surfaceFeel(p: SurfaceParams, tarmac: number, stubble: number, wet = 0, snow = 0, leaf = 0, gravel = 0, chains = 0): { grip: number, roll: number } {
  const t = clamp(tarmac, 0, 1);
  const s = clamp(stubble, 0, 1 - t);
  const w = clamp(wet, 0, 1);
  const tarmacGrip = p.tarmacGrip + (p.tarmacWetGrip - p.tarmacGrip) * w;
  const stubbleGrip = p.stubbleGrip + (p.stubbleWetGrip - p.stubbleGrip) * w;
  const sn = clamp(snow, 0, 1);
  const lf = clamp(leaf, 0, 1) * (p.leafDryShare + (1 - p.leafDryShare) * w);
  const gr = clamp(gravel, 0, 1);
  const ch = clamp(chains, 0, 1);
  const snowGrip = p.snowGrip + ((p.chainSnowGrip ?? p.snowGrip) - p.snowGrip) * ch;
  const chainBare = 1 + ((p.chainBareGrip ?? 1) - 1) * ch * (1 - sn); // the links on whatever the snow doesn't cover
  return {
    grip: (1 + (tarmacGrip - 1) * t + (stubbleGrip - 1) * s) * (1 + (snowGrip - 1) * sn) * chainBare * (1 + (p.leafGrip - 1) * lf) * (1 + (p.gravelGrip - 1) * gr),
    roll: (1 + (p.tarmacRoll - 1) * t + (p.stubbleRoll - 1) * s) * (1 + (p.snowRoll - 1) * sn) * (1 + (p.leafRoll - 1) * lf) * (1 + (p.gravelRoll - 1) * gr),
  };
}
