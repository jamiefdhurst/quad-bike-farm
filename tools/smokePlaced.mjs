// What the smoke test's play part (tools/smoke.mjs) knows of each vehicle put down somewhere (#2207): the step that did it, the height it was put at
// and any other vehicle it was put down in. Two bodies in one place can lie still for seconds and then push each other apart, far from the step
// that put them there, so the overlap is looked for as each is placed. In a painted bay it fails the run; anywhere else it is a line in the log,
// as the scenes and `tp <vehicle> to yard` put vehicle after vehicle on the yard's one spot on purpose.

/**
 * Runs in the page. Watches every vehicle's `physics.reset`, which all placing goes through: called as before with the same arguments, and only when
 * something places a vehicle, never each frame. Run again for vehicles that have come since; one already watched is left alone.
 * Each overlap goes in `window.smokePlacedIn` as { doing, put, on, bay }, once a step for a pair.
 */
export function installPlacedWatch() {
  const g = window.game;
  const found = (window.smokePlacedIn ??= []);
  // A body's box as Rapier has it: its middle is up from the body's origin along the body's own up.
  const boxAt = (ph) => {
    const p = ph.body.translation();
    const r = ph.body.rotation();
    const h = ph.layout.chassis.y * ph.scale;
    return { shape: ph.collider.shape, r, p: { x: p.x + 2 * (r.x * r.y - r.w * r.z) * h, y: p.y + (1 - 2 * (r.x * r.x + r.z * r.z)) * h, z: p.z + 2 * (r.y * r.z + r.w * r.x) * h } };
  };
  const inBay = (b, x, z) => {
    if (!b) return false;
    const [c, s, dx, dz] = [Math.cos(b.yaw ?? 0), Math.sin(b.yaw ?? 0), x - b.x, z - b.z];
    return Math.abs(dx * c - dz * s) <= b.halfX && Math.abs(dx * s + dz * c) <= b.halfZ;
  };
  for (const u of g.units) {
    const ph = u.quad.physics;
    if (ph.smokeWatched) continue;
    ph.smokeWatched = true;
    const reset = ph.reset.bind(ph);
    ph.reset = (x, y, z, yaw) => {
      reset(x, y, z, yaw);
      const doing = window.smokeDoing ?? 'loading';
      const mine = boxAt(ph);
      const over = g.units.filter((o) => {
        if (o === u) return false;
        const its = boxAt(o.quad.physics);
        return mine.shape.intersectsShape(mine.p, mine.r, its.shape, its.p, its.r);
      }).map((o) => o.id);
      u.quad.smokePlaced = { doing, y, over };
      const bays = [g.world.layout.bay, g.world.layout.bay2];
      for (const on of over) {
        const other = g.units.find((o) => o.id === on).quad.physics.body.translation();
        const bay = bays.some((b) => inBay(b, x, z) || inBay(b, other.x, other.z)); // either of them in the paint
        if (!found.some((f) => f.doing === doing && f.put === u.id && f.on === on && f.bay === bay)) found.push({ doing, put: u.id, on, bay });
      }
    };
  }
}

/** What to print for the overlaps found: { warned, failed }, a line each naming both vehicles and the step. */
export function placedLines(found) {
  const line = (f) => `${f.doing} put the ${f.put} down overlapping the ${f.on}${f.bay ? ' in a painted bay' : ''}`;
  return { warned: found.filter((f) => !f.bay).map(line), failed: found.filter((f) => f.bay).map(line) };
}
