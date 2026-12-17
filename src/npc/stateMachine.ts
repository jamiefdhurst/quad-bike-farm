/**
 * Minimal state machine for NPC behaviour. Each state is an object with
 * optional enter(data), update(dt) and exit() hooks, called with `this` bound
 * to the owner so states can reach the NPC directly.
 */
/** A state's hooks, each called with `this` the owner. */
export interface State<O> {
  enter?: (this: O, data: unknown) => void,
  update?: (this: O, dt: number, data: unknown) => void,
  exit?: (this: O) => void,
}

export class StateMachine<O = unknown> {
  declare owner: O;
  declare states: Record<string, State<O>>;
  declare name: string | null;
  declare previous: string | null;
  declare data: unknown;
  declare time: number;

  constructor(owner: O, states: Record<string, State<O>>, initial: string) {
    this.owner = owner;
    this.states = states;
    this.name = null;
    this.previous = null; // the state before this one
    this.data = null;
    this.time = 0;
    this.transition(initial);
  }

  /** The state she is in (undefined only before the first transition). */
  get current(): State<O> | undefined {
    return this.states[String(this.name)];
  }

  is(...names: (string | null)[]): boolean {
    return names.includes(this.name);
  }

  transition(name: string, data: unknown = {}): void {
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
    if (!current) throw new TypeError('StateMachine: no state to update'); // as reading the hooks of none would have thrown
    current.update?.call(this.owner, dt, this.data);
  }
}
