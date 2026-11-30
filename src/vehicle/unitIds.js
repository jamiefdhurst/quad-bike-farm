// A vehicle on the farm is a unit of a model (#1340). Its `model` is its spec's id (`bruin`), what it is: its name, its lines, its price and
// everything a table keeps per model. Its `id` is which one it is: its save, its wear, its pod, the girls' opinion of it. The first of a model
// keeps the model's id, so every save made before there could be two loads unchanged; a second is `bruin-2`. No spec id has a hyphen
// (tests/unitIds.test.js), so a unit id always reads back to its model. Pure.

/** The id of the nth unit of a model, counting from 1: `bruin`, `bruin-2`, `bruin-3`. */
export function unitIdFor(model, n = 1) {
  return n <= 1 ? model : `${model}-${n}`;
}

/** The model a unit id (or a model id) is of: `bruin-2` and `bruin` are both `bruin`. Anything that isn't a string is returned as it is. */
export function modelOf(id) {
  if (typeof id !== 'string') return id;
  const m = /^(.+)-(\d+)$/.exec(id);
  return m ? m[1] : id;
}

/** The id for one more unit of a model, the lowest free one among `taken`: the first is the model's own id. */
export function nextUnitId(model, taken) {
  const used = new Set(taken);
  let n = 1;
  while (used.has(unitIdFor(model, n))) n++;
  return unitIdFor(model, n);
}
