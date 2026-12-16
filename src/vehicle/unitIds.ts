// A vehicle on the farm is a unit of a model (#1340). Its `model` is its spec's id (`bruin`), what it is: its name, its lines, its price and
// everything a table keeps per model. Its `id` is which one it is: its save, its wear, its pod, the girls' opinion of it. The first of a model
// keeps the model's id, so every save made before there could be two loads unchanged; a second is `bruin-2`. No spec id has a hyphen
// (tests/unitIds.test.js), so a unit id always reads back to its model. Pure.

/** The id of the nth unit of a model, counting from 1: `bruin`, `bruin-2`, `bruin-3`. */
export function unitIdFor(model: string, n = 1): string {
  return n <= 1 ? model : `${model}-${n}`;
}

/** The model a unit id (or a model id) is of: `bruin-2` and `bruin` are both `bruin`. Anything that isn't a string is returned as it is. */
export function modelOf<T>(id: T): T | string {
  if (typeof id !== 'string') return id;
  const m = /^(.+)-(\d+)$/.exec(id);
  return m ? m[1] : id;
}

/** The id for one more unit of a model, the lowest free one among `taken`: the first is the model's own id. */
export function nextUnitId(model: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  let n = 1;
  while (used.has(unitIdFor(model, n))) n++;
  return unitIdFor(model, n);
}

/**
 * Which of two the same a girl means when she names `id` (#1342): 'whichOld' for the first of its model on the farm, 'whichNew' for one that
 * came after, or null when `ids` (every unit here) has no other of its model, so her line needs nothing added. The order is the one they came
 * in (`bruin`, then `bruin-2`), not their hours: the one bought last is the one the farm calls the new one.
 */
export function whichOfTwo(id: string, ids: string[]): 'whichOld' | 'whichNew' | null {
  const model = modelOf(id);
  const same = ids.filter((u) => modelOf(u) === model);
  if (same.length < 2 || !same.includes(id)) return null;
  const n = (u: string): number => Number(/-(\d+)$/.exec(u)?.[1] ?? 1);
  return n(id) === Math.min(...same.map(n)) ? 'whichOld' : 'whichNew';
}
