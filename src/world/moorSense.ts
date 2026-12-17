// What a girl on the back can see coming on the Moor (#821): she is on the open common, there is a wet flush ahead, there are sheep ahead on the common or the lane.
// Pure: the moor (heights.moor) and the flocks in, answers out. `companionVoice.js` asks it from the view the game gives each girl.

/** Metres ahead along the heading that a flush is looked for, and how far off a sheep is worth a word. */
export const FLUSH_LOOK: number[] = [5, 9, 13];
export const SHEEP_LOOK = 18;

/** What the sense reads of the Moor. */
export interface SenseMoor { onCommon(x: number, z: number): boolean; bogAt(x: number, z: number): number }

/** A flock as the sense reads it: whether it is the Moor's, and where its sheep are. */
export interface SenseFlock { moor?: unknown; flock: { sheep: Array<{ x: number; z: number }> } }

/** What a girl on the back can see coming on the Moor. */
export interface MoorSense {
  common(x: number, z: number): boolean;
  wetAhead(x: number, z: number, vx: number, vz: number): boolean;
  sheepAhead(x: number, z: number, vx: number, vz: number): boolean;
  set flocks(list: SenseFlock[]);
}

export function createMoorSense(moor: SenseMoor, getFlocks: () => SenseFlock[] = () => []): MoorSense {
  const heading = (vx: number, vz: number): number[] | null => {
    const s = Math.hypot(vx, vz);
    return s > 1 ? [vx / s, vz / s] : null;
  };
  return {
    /** Whether (x, z) is on the open common, west of Back Lane. */
    common: (x: number, z: number): boolean => moor.onCommon(x, z),
    /** Whether there is a bog ahead when going (vx, vz) from (x, z), and the quad is not already in it. */
    wetAhead(x: number, z: number, vx: number, vz: number): boolean {
      const h = heading(vx, vz);
      if (!h || moor.bogAt(x, z) > 0.3) return false;
      return FLUSH_LOOK.some((d) => moor.bogAt(x + h[0] * d, z + h[1] * d) > 0.4);
    },
    /** Whether any of the Moor's flock is within `SHEEP_LOOK` m and in front, going (vx, vz) from (x, z). */
    sheepAhead(x: number, z: number, vx: number, vz: number): boolean {
      const h = heading(vx, vz);
      if (!h) return false;
      for (const f of getFlocks()) {
        if (!f.moor) continue;
        for (const s of f.flock.sheep) {
          const dx = s.x - x;
          const dz = s.z - z;
          const d = Math.hypot(dx, dz);
          if (d < SHEEP_LOOK && d > 0.1 && (dx * h[0] + dz * h[1]) / d > 0.5) return true;
        }
      }
      return false;
    },
    /** The flocks it looks through: the game's `flocks`, set each time it is asked for. */
    set flocks(list: SenseFlock[]) {
      getFlocks = () => list;
    },
  };
}
