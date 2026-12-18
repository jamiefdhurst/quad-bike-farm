// The game as a feature reads it, checked the first time the feature runs rather than when it is set up (#1890). The list is set up partway
// through Game.load (src/features.ts), and some of what a feature reads is built after that point (the tools, the bench, the start of the day),
// so it cannot be checked then. Checked once, on the first frame, then handed back as it is. Pure.

export class LateGame<G extends object> {
  target: object;
  is: (g: object) => g is G;
  what: string;
  checked: G | null;

  /** `is` says whether `target` has what the feature reads; `what` is the error's words when it hasn't. */
  constructor(target: object, is: (g: object) => g is G, what: string) {
    this.target = target;
    this.is = is;
    this.what = what;
    this.checked = null;
  }

  /** The game, as the feature's type of it: checked on the first call, which throws if it hasn't what the feature reads. */
  get(): G {
    if (this.checked) return this.checked;
    const t = this.target;
    if (!this.is(t)) throw new Error(this.what);
    this.checked = t;
    return t;
  }
}

/** Whether every name in `names` is on `g`, without making anything (a feature's type guard, run once). */
export function hasAll(g: object, names: readonly string[]): boolean {
  for (let i = 0; i < names.length; i++) if (!(names[i] in g)) return false;
  return true;
}
