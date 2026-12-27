// Rapier's own bookkeeping, less what the game has no use for (#2289). Pure but for the world it is given.

/** What is read of a Rapier world here. */
interface SteppedWorld { mapNewSoftBodies(): void, softBodies: { len(): number } }

/**
 * After every step Rapier goes over every body, collider and joint twice, from JavaScript into the engine and back for each, for the pieces a torn soft
 * body leaves and what was removed with them. The farm has no soft bodies and 5,900 colliders, so that was over half of the step's time (1.2 ms of the
 * village's frame as the laptop) and a list of them all made afresh each time. Only a soft body makes any of it, so with none in the world it is left out,
 * and with one it runs as Rapier has it. Everything the game adds or takes out itself is noted as it does it, not here.
 */
export function withoutSoftBodies<W extends SteppedWorld>(world: W): W {
  const map = world.mapNewSoftBodies;
  world.mapNewSoftBodies = function (this: W): void {
    if (world.softBodies.len() > 0) map.call(world);
  };
  return world;
}
