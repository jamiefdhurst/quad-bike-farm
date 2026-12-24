// The props' random streams (#1107), pure, so what a builder draws can be worked out without building it: the farm's list of placed things
// (farmPlacement.js, #1187) lays the same hedges and trees from the same draws.

export function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Each builder's own random stream, from the props' fixed seed and its name (#1107): a change to one builder's draws no longer moves another's
 * things, and a builder can run later (behind the start screen) without moving anything built after it.
 */
export function streamFor(name: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return seeded(((1234 + (h >>> 0)) % 2147483646) + 1);
}

/** Draws `n` numbers from `random` and drops them: where a builder no longer draws something itself, so all it places after stands where it stood (#1422). */
export function skipDraws(random: () => number, n: number): void {
  for (let i = 0; i < n; i++) random();
}
