// When a car's, Tor's or Crag's door or tailgate does something you should hear: it comes unlatched and swings out, it is pushed shut (or
// slammed, because you drove off or a girl let it go), a dropped tailgate comes up on its chains. Watches the 0..1 openness that
// doorSwing.js and tailgate.js already work out and turns the crossings into events for the ride sounds (audio/doorSamples.ts makes the
// noises). Pure logic, tested in tests/doorSounds.test.js.

const DOOR_SOUND_THRESHOLDS = {
  openAt: 0.1, // a door counts as open once it has swung this far
  shutAt: 0.05, // and as shut again when it is back below this (less than openAt, so one that hovers does not chatter)
  slamSpeed: 0.5, // m/s: shut at more than this and it is a slam, not a push
  hatchSlamSpeed: 2, // m/s: a tailgate or hatch shut by driving off is a slam
};

/** Something a door, tailgate or hatch did that you should hear: `side` -1 left, 1 right, 0 the rear. */
export interface DoorEvent { part: string; side: number; what: 'open' | 'shut' | 'slam' | 'stop'; strength: number }

type DoorKey = 'left' | 'right';
const DOOR_KEYS: DoorKey[] = ['left', 'right'];

export class DoorSounds {
  declare p: typeof DOOR_SOUND_THRESHOLDS;
  declare rear: string;
  declare up: { left: boolean; right: boolean; rear: boolean };
  declare prev: { left: number; right: number; rear: number };
  declare stopped: boolean;
  declare events: DoorEvent[];

  /** `rear` is what this vehicle's rear opening is ('tailgate', 'backDoor' or 'hatch'), which decides how it sounds. */
  constructor(rear = 'hatch', p: typeof DOOR_SOUND_THRESHOLDS = DOOR_SOUND_THRESHOLDS) {
    this.p = p;
    this.rear = rear;
    this.up = { left: false, right: false, rear: false }; // whether each is out just now
    this.prev = { left: 0, right: 0, rear: 0 };
    this.stopped = false; // a dropped tailgate has reached the end of its chains
    this.events = [];
  }

  /**
   * One step. `doors` is { left, right } and `rear` the tailgate's openness, each 0..1 (as doorSwing and Tailgate give them).
   * Events collect until `take()`: { part: 'door'|rear kind, side: -1 left, 1 right, 0 rear, what: 'open'|'shut'|'slam'|'stop', strength }.
   */
  update(dt: number, { doors = {}, rear = 0, speed = 0 }: { doors?: Partial<Record<DoorKey, number>>; rear?: number; speed?: number } = {}): void {
    const p = this.p;
    const v = Math.abs(speed);
    for (const key of DOOR_KEYS) {
      const now = doors[key] ?? 0;
      if (!this.up[key] && now > p.openAt) {
        this.up[key] = true;
        this.events.push({ part: 'door', side: key === 'left' ? -1 : 1, what: 'open', strength: 0.5 });
      } else if (this.up[key] && now < p.shutAt) {
        this.up[key] = false;
        const slam = v >= p.slamSpeed;
        this.events.push({ part: 'door', side: key === 'left' ? -1 : 1, what: slam ? 'slam' : 'shut', strength: slam ? 1 : 0.65 });
      }
      this.prev[key] = now;
    }
    if (!this.up.rear && rear > p.openAt) {
      this.up.rear = true;
      this.stopped = false;
      this.events.push({ part: this.rear, side: 0, what: 'open', strength: 0.5 });
    } else if (this.up.rear && rear < p.shutAt) {
      this.up.rear = false;
      const slam = v >= p.hatchSlamSpeed;
      this.events.push({ part: this.rear, side: 0, what: slam ? 'slam' : 'shut', strength: slam ? 1 : 0.7 });
    }
    // A dropped tailgate (the Tor's) stops hard on its chains; the others have nothing to stop against.
    if (this.up.rear && !this.stopped && rear > 0.97) {
      this.stopped = true;
      if (this.rear === 'tailgate') this.events.push({ part: 'tailgate', side: 0, what: 'stop', strength: 0.8 });
    } else if (rear < 0.9) this.stopped = false;
    this.prev.rear = rear;
  }

  take(): DoorEvent[] {
    return this.events.splice(0);
  }
}
