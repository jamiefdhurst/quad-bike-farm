/**
 * Minimal state machine for NPC behaviour. Each state is an object with
 * optional enter(data), update(dt) and exit() hooks, called with `this` bound
 * to the owner so states can reach the NPC directly.
 */
/** A state's hooks, each called with `this` the owner and `data` what the state was started with. */
export interface State<O, D = unknown> {
  enter?: (this: O, data: D) => void,
  update?: (this: O, dt: number, data: D) => void,
  exit?: (this: O) => void,
}

/**
 * `O` the owner, `D` what a state is started with and `S` the states (a State, perhaps with more of its own). `blank()` makes the data a
 * transition without any is given: a fresh object each time, as `{}` always was.
 */
export class StateMachine<O = unknown, D = unknown, S extends State<O, D> = State<O, D>> {
  declare owner: O;
  declare states: Record<string, S | undefined>;
  declare name: string | null;
  declare previous: string | null;
  declare data: D | null;
  declare time: number;
  declare blank: () => D;

  constructor(owner: O, states: Record<string, S | undefined>, initial: string, blank: () => D) {
    this.owner = owner;
    this.states = states;
    this.name = null;
    this.previous = null; // the state before this one
    this.data = null;
    this.time = 0;
    this.blank = blank;
    this.transition(initial);
  }

  /** The state she is in (undefined only before the first transition). */
  get current(): S | undefined {
    return this.states[String(this.name)];
  }

  is(...names: (string | null)[]): boolean {
    return names.includes(this.name);
  }

  transition(name: string, data: D = this.blank()): void {
    const next = this.states[name];
    if (!next) throw new Error(`Unknown state: ${name}`);
    this.current?.exit?.call(this.owner);
    this.previous = this.name;
    this.name = name;
    this.data = data;
    this.time = 0;
    next.enter?.call(this.owner, data);
  }

  update(dt: number): void {
    this.time += dt;
    const current = this.current;
    // As reading the hooks of none would have thrown; and there is data from the first transition on, which the constructor makes.
    if (!current || this.data === null) throw new TypeError('StateMachine: no state to update');
    current.update?.call(this.owner, dt, this.data);
  }
}
