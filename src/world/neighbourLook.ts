// What the neighbour looks like, in one place: she is one woman, so the rig standing in her yard (neighbourHost.ts) and the one that drives to
// the farm in her Tor (trafficView.ts) stand the same height and are dressed the same each day, from her role (npc/roles.ts, #867) over this.

/** Her height in metres. */
export const NEIGHBOUR_HEIGHT = 1.68;

/** Who she is under the day's clothes: the girls' model with grey hair, worn loose. Her clothes are dealt each day (npc/roles.ts `ROLES.neighbour`). */
export function neighbourOutfit(): { colors: { hair: string } } {
  return { colors: { hair: '#b9b4aa' } };
}
