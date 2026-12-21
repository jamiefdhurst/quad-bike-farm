// What a seed dealt, read as the game is Ready, for the smoke test's load part to compare across two loads of one seed (#1893): the
// fleet and where each was parked, with its faults; the date and the weather; and the girls' clothes and what each has in mind for the
// day. Read at Ready, before any play, as what happens after that turns on the frame's own time.

/** Runs in the page (handed to page.evaluate): a plain record of what was dealt. */
export function dealtSummary() {
  const g = window.game;
  const cm = (n) => Math.round(n * 100) / 100;
  const sorted = (r) => Object.fromEntries(Object.entries(r ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, typeof v === 'number' ? cm(v) : v]));
  return {
    seeds: { day: g.seed, farm: g.farmSeed, farmDay: g.farm?.day ?? null, date: g.date ? `${g.date.year}/${g.date.dayOfYear}` : null },
    fleet: g.units.map((u) => ({ id: u.id, at: [cm(u.quad.spawn.x), cm(u.quad.spawn.z), cm(u.quad.spawn.yaw)], faults: sorted(u.quad.faults?.levels) })),
    weather: { kind: g.weather.kind, peak: cm(g.weather.peak), temperature: g.weather.temperature, wind: cm(g.wind?.heading ?? NaN), told: g.forecast?.promise() ?? null },
    girls: g.companions.map((c) => ({ who: c.character?.id ?? c.name, clothes: sorted(c.outfit?.style), poloOpen: c.outfit?.poloOpen ?? null, agenda: c.agenda?.id ?? null })),
  };
}

/** Each difference between two summaries, as a line naming where it is; none means the two loads dealt the same. Pure. */
export function dealtDifferences(a, b, path = 'dealt') {
  if (Object.is(a, b)) return [];
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return [`${path}: ${JSON.stringify(a)}, then ${JSON.stringify(b)}`];
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return keys.flatMap((k) => dealtDifferences(a[k], b[k], `${path}.${k}`));
}

/**
 * What the summary should hold and doesn't: a field renamed or gone reads as empty on both loads and would compare the same, so the run
 * fails on it rather than checking nothing. Pure.
 */
export function dealtHoles(s) {
  const holes = [];
  if (!s.fleet.length) holes.push('no vehicles');
  if (!s.girls.length) holes.push('no girls');
  if (!s.seeds.date || s.seeds.farmDay === null) holes.push('no date or farm day');
  if (!Number.isFinite(s.weather.peak) || !Number.isFinite(s.weather.temperature) || !Number.isFinite(s.weather.wind)) holes.push('no peak, temperature or wind');
  for (const u of s.fleet) if (u.at.some((n) => !Number.isFinite(n))) holes.push(`no spawn for ${u.id}`);
  // An agenda may be null (nothing in particular), so only her clothes are held to being there.
  for (const g of s.girls) if (!Object.keys(g.clothes).length || g.poloOpen === null) holes.push(`no clothes for ${g.who}`);
  return holes;
}

/** One line saying what was compared, for the log, so a run that compared nothing can't pass unnoticed. Pure. */
export function dealtLine(s) {
  return `${s.fleet.length} vehicles, ${s.girls.length} girls, ${s.weather.kind} at ${s.weather.temperature} °C, farm day ${s.seeds.farmDay}`;
}
