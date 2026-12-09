// Sleeves pushed or rolled up (#186): when she's been working a little while (at the bench, on a farm job, loading hay, carrying
// something) or she's hot (in a jumper once the cold has gone, or on a warm day in anything), her jumper's sleeves are pushed up to
// below the elbow and a done-up shirt's rolled to it; after a good while of neither they come down again. Only where there is a long
// sleeve to push up (`rollsUp`): not the polo's short ones, a plaid's or a loosened shirt's already rolled, nor under a wax jacket's
// storm cuffs or in a boiler suit. Pure: the game says who is working and hot, and refits her clothes when one changes.

export const DEFAULT_SLEEVE_PARAMS = {
  upAfter: 6, // seconds of working or being hot before her sleeves go up
  downAfter: 40, // seconds of neither before they come down
  hotFrom: 19, // °C from which she's hot in anything with long sleeves
};

export const SLEEVE_PARAM_RANGES = {
  upAfter: [0, 60, 1],
  downAfter: [0, 300, 5],
  hotFrom: [10, 30, 0.5],
};

/** What has her working: the holds of the bench, the compressor and washer, and the hay; and carrying something (availability.js JOBS). */
export const WORK_HOLDS = ['benchWork', 'shedWork', 'hay'];
export const WORK_JOBS = ['carrying', 'hayFell'];

/** Whether she's working: `holds`, the keys of what has her; `flags`, her JOBS flags. */
export function isWorking(holds, flags = {}) {
  return holds.some((k) => WORK_HOLDS.includes(k)) || WORK_JOBS.some((f) => !!flags[f]);
}

/** Whether she's hot: in a jumper once the cold that sent her for it has gone, or on a warm day in anything. */
export function isHot({ jumper, cold, temperature }, p = DEFAULT_SLEEVE_PARAMS) {
  return (!!jumper && !cold) || temperature >= p.hotFrom;
}

/** Whether what she has on has a long sleeve she would push up: a jumper, a cardigan (#868), or a shirt and tie done up at the cuffs. */
export function rollsUp(outfit) {
  if (outfit.coat || outfit.overalls) return false;
  if (outfit.jumper) return true;
  const style = outfit.style ?? {};
  return style.kind === 'cardigan' || (style.kind === 'shirtTie' && !style.tieLoose);
}

export class Sleeves {
  constructor(params = { ...DEFAULT_SLEEVE_PARAMS }) {
    this.p = params;
    this.state = {}; // girl id -> { up, on, off }: up now, seconds of working or hot, seconds of neither
  }

  up(girl) {
    return !!this.state[girl]?.up;
  }

  /**
   * The debug panel and console: hers up or down now, held that way for `hold` seconds more than the usual wait before work or warmth (or
   * neither) moves them again.
   */
  set(girl, up, hold = 0) {
    this.state[girl] = { up: !!up, on: up ? 0 : -hold, off: up ? -hold : 0 };
  }

  /** One step. `ctx.girls`: [{ id, working, hot }]. Returns the girls whose sleeves changed, [{ girl, up }]. */
  update(dt, { girls }) {
    const out = [];
    for (const g of girls) {
      const s = (this.state[g.id] ??= { up: false, on: 0, off: 0 });
      const warm = g.working || g.hot;
      // Each count starts again when the other kind of spell comes, but a hold (`set`, a count below 0) is kept.
      s.on = warm ? s.on + dt : Math.min(0, s.on);
      s.off = warm ? Math.min(0, s.off) : s.off + dt;
      const up = s.up ? s.off < this.p.downAfter : s.on >= this.p.upAfter;
      if (up === s.up) continue;
      s.up = up;
      out.push({ girl: g.id, up });
    }
    return out;
  }
}
