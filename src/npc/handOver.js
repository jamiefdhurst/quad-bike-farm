// When she refuses something you asked and her friend takes it on instead (interaction/girlWheel.ts askHer), a couple of seconds later: what
// her friend does, checked when it happens rather than when you asked (#256). Pure: the girls only need availability() and getActions().

/**
 * The friend's action matching what you asked, or null if she shouldn't take it on now: she isn't free to be asked, you've got on the
 * quad it's about, or she has no such action any more.
 * @param {object | null} [yourQuad] the quad you are on, if any
 */
export function handOverAction(friend, action, quads, yourQuad = null) {
  if (!friend || !friend.availability({ asked: true }).free) return null;
  if (action.quad && action.quad === yourQuad) return null;
  return friend.getActions(quads).find((x) => x.kind === action.kind && x.quad === action.quad) ?? null;
}
