// What the neighbour looks like, in one place: she is one woman, so the rig standing in her yard (neighbourHost.js) and the one that drives to
// the farm in her Tor (trafficView.js) stand the same height and are dressed the same each day, from her role (npc/roles.js, #867) over this.

/** Her height in metres. */
export const NEIGHBOUR_HEIGHT = 1.68;

/** Who she is under the day's clothes: the girls' model with grey hair, worn loose. Her clothes are dealt each day (npc/roles.js `ROLES.neighbour`). */
export function neighbourOutfit() {
  return { colors: { hair: '#b9b4aa' } };
}
