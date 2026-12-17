// Which line a girl stood about near you says about the water (#248), pure. A pond frozen over near you comes first, and while you're at one the
// stream's lines aren't said: "go through it, go on" is for open water, never for splashing through a frozen pond.

/**
 * @param {'up'|'down'|null} streamEvent  the stream came up or went back down this frame (world.streamEvent)
 * @param {object|null} frozenPond        a pond frozen over near you (PondIce.frozenNear), or null
 * @returns {'pondFrozen'|'streamUp'|'streamDown'|null}
 */
export function waterRemark(streamEvent: 'up' | 'down' | null | undefined, frozenPond: object | null | undefined): 'pondFrozen' | 'streamUp' | 'streamDown' | null {
  if (frozenPond) return 'pondFrozen';
  if (streamEvent === 'up') return 'streamUp';
  if (streamEvent === 'down') return 'streamDown';
  return null;
}

/** How near a frozen pond you have to be, in metres from its edge, for her to say so. */
export const POND_REMARK_REACH = 15;
