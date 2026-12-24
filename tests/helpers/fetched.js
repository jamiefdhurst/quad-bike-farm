// A new part fetched off the spares shelf before a job by hand fits it (#2189), for the tests that play a HandJob step by step: E on the
// step's part with its new part in your hands, as a player brings it. A step done by hand fits it with that press; one done with a tool has
// it laid ready by its part first, then the tool does the step. Any other press is the job's own `use`.

/**
 * Fetches what the step wants off the job's shelf, as the game's shelf does (sparesShelf.ts): a real shelf's count goes down as it comes into
 * your hands and stays down once it is fitted; a stand-in with only `take` has it taken. Nothing is fetched from a shelf without enough.
 */
function fetch(h, want) {
  const shelf = h.job.spares;
  if (!shelf) return want;
  if (shelf.count(want.id) < want.n) return null;
  if (shelf.toHand) {
    shelf.toHand(want.id, want.n);
    shelf.fit(want.id, want.n);
  } else for (let i = 0; i < want.n; i++) shelf.take(want.id);
  return want;
}

/** E on `part` with `tool` in your hands, the new part the step fits fetched first. */
export function use(h, tool, part) {
  const want = h.fits;
  const act = h.act;
  if (!want || act?.on !== part || (tool !== null && tool !== act.with)) return h.use(tool, part);
  const first = h.use(null, part, fetch(h, want));
  return act.with === 'hand' || first.some((e) => e.type === 'fetch') ? first : [...first.filter((e) => e.type !== 'laid'), ...h.use(tool, part)];
}
