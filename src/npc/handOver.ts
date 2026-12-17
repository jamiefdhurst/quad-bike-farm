// When she refuses something you asked and her friend takes it on instead (interaction/girlWheel.ts askHer), a couple of seconds later: what
// her friend does, checked when it happens rather than when you asked (#256). Pure: the girls only need availability() and getActions().

/** What you asked her: its kind and the quad it is about, if any. */
export interface HandOverAsk { kind: string, quad?: unknown }

/** The friend as this reads her: whether she is free to be asked, and what she could do with these quads. */
export interface HandOverFriend<A extends HandOverAsk, Q> {
  availability(opts: { asked: boolean }): { free: boolean };
  getActions(quads: Q): A[];
}

/**
 * The friend's action matching what you asked, or null if she shouldn't take it on now: she isn't free to be asked, you've got on the
 * quad it's about, or she has no such action any more.
 * @param yourQuad the quad you are on, if any
 */
export function handOverAction<A extends HandOverAsk, Q>(friend: HandOverFriend<A, Q> | null | undefined, action: HandOverAsk, quads: Q, yourQuad: unknown = null): A | null {
  if (!friend || !friend.availability({ asked: true }).free) return null;
  if (action.quad && action.quad === yourQuad) return null;
  return friend.getActions(quads).find((x) => x.kind === action.kind && x.quad === action.quad) ?? null;
}
