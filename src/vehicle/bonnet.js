// The Tor's and the Crag's bonnet (#920), and the cars' (#921). Pure logic, no Three.js: the game poses the model from `lift` (poseBonnet in engineBay.js) and
// tests/bonnet.test.js checks it. E at the front lifts it onto its stay or drops it; with it shut, nothing is done to the engine (the
// dipstick, the coolant, the battery, the toolbox), and with it up you have to be stood at the front to reach in. Left up, it blocks the
// view forward from the seat, and a girl who sees you get in shouts it.

export const DEFAULT_BONNET_PARAMS = {
  seconds: 1.1, // how long it takes to lift onto its stay or drop shut
  frontSlack: 0.35, // metres behind the wings' faces that still count as stood at the front
  frontReach: 1.6, // metres out in front of them that still do
  halfWidth: 1.0, // metres either side of the middle
  shoutRange: 14, // metres: how near a girl has to be to see you get in with it up
};

export const BONNET_PARAM_RANGES = {
  seconds: [0.2, 4, 0.1],
  frontSlack: [0, 1.5, 0.05],
  frontReach: [0.5, 4, 0.1],
  halfWidth: [0.4, 2, 0.05],
  shoutRange: [2, 40, 1],
};

/** The one set every bonnet uses, tuned together as "Bonnet". */
export const BONNET_PARAMS = { ...DEFAULT_BONNET_PARAMS };

/** What is done to the engine, and so needs the bonnet up and you at the front. */
export const ENGINE_ACTS = ['dipstick', 'coolant', 'battery', 'toolbox'];

/**
 * The Yak's bonnet covers only the cooling (#924): its radiator, the coolant's reserve tank and the brake fluid. Its engine is under the bed
 * (BED_ACTS) and its battery under the left end of the bench, as on the real one, so neither waits on the bonnet.
 */
export const YAK_BONNET_ACTS = ['coolant'];

/** The words a player reads, from docs/glossary.md. */
export const BONNET_WORDS = {
  open: 'Open the bonnet',
  close: 'Close the bonnet',
  shut: 'Open the bonnet first',
  side: 'Go round to the front, to the engine',
};

/** Whether a vehicle has a bonnet you lift: the Tor, the Crag, the cars (the Finch, the Griffin and the Vauclair) and the Yak (#924). */
export function hasBonnet(spec) {
  return !!(spec?.landRover || spec?.car || spec?.utv);
}

/** What a vehicle's bonnet keeps you from: the whole engine on the Tor, the Crag and the cars, only the coolant on the Yak. */
export function bonnetActs(spec) {
  return spec?.utv ? YAK_BONNET_ACTS : ENGINE_ACTS;
}

export class Bonnet {
  constructor(params = BONNET_PARAMS, acts = ENGINE_ACTS) {
    this.p = params;
    this.acts = acts; // what it covers (bonnetActs)
    this.open = false; // wanted up
    this.lift = 0; // 0 shut to 1 up on its stay
  }

  /** Up on its stay, all the way. */
  get up() {
    return this.open && this.lift >= 0.999;
  }

  /** Lifts it or drops it. Returns 'open' or 'close', what was done. */
  toggle() {
    this.open = !this.open;
    return this.open ? 'open' : 'close';
  }

  /** Straight to up or shut, for the save and the console. */
  set(open) {
    this.open = !!open;
    this.lift = this.open ? 1 : 0;
  }

  update(dt) {
    const step = dt / this.p.seconds;
    this.lift = this.open ? Math.min(1, this.lift + step) : Math.max(0, this.lift - step);
  }
}

/** Stood at the front: `local` is where you stand in the vehicle's own frame (+z forward), `front` the wings' faces' z. */
export function atFront(local, front, p = DEFAULT_BONNET_PARAMS) {
  return local.z >= front - p.frontSlack && local.z <= front + p.frontReach && Math.abs(local.x) <= p.halfWidth;
}

/**
 * Whether an act on the engine can be done now: null when it can, otherwise the reason the prompt gives. A vehicle with no bonnet
 * (`bonnet` null) is never stopped; an act that isn't on the engine never is either.
 */
export function engineAccess(bonnet, front, act) {
  if (!bonnet || !bonnet.acts.includes(act)) return null;
  if (!bonnet.up) return BONNET_WORDS.shut;
  if (!front) return BONNET_WORDS.side;
  return null;
}

/**
 * Who shouts about the bonnet when you sit in with it up: the nearest girl free to remark within range, or null.
 * `girls` [{ id, x, z, canRemark }], `at` { x, z } where the vehicle is.
 */
export function whoShouts(girls, at, p = DEFAULT_BONNET_PARAMS) {
  let best = null;
  let bestD = p.shoutRange;
  for (const g of girls) {
    if (!g.canRemark) continue;
    const d = Math.hypot(g.x - at.x, g.z - at.z);
    if (d <= bestD) {
      best = g.id;
      bestD = d;
    }
  }
  return best;
}

/** What you might have in your hands at the bonnet, and the act each is for: the rest (nothing, or a can) are not for the engine. */
export const HELD_ACTS = { toolbox: 'toolbox', coolant: 'coolant', battery: 'battery', booster: 'battery' };

const PUT_DOWN = { toolbox: 'Put the toolbox down', coolant: 'Put the bottle down', battery: 'Put the battery down', booster: 'Put the pack down' };

/**
 * The prompt at a Tor's, Crag's or car's bonnet, or null to leave it to the vehicle's usual one. `held` is what is in your hands ('toolbox',
 * 'coolant', 'battery', 'booster', or null for nothing). At the front with nothing in your hands, E lifts it or drops it; with something
 * for the engine, E lifts it if it is shut, and otherwise the thing's own prompt stands. Anywhere else with something for the engine and
 * it shut or out of reach, the prompt says why.
 */
export function bonnetPrompt({ bonnet, front, held }) {
  if (!bonnet) return null;
  const act = HELD_ACTS[held] ?? null;
  if (held && !bonnet.acts.includes(act)) return null; // a can or the hose, or on the Yak the toolbox or a battery: not for under this bonnet
  const keys = held ? [['G', PUT_DOWN[held]]] : [];
  if (front && (!held || !bonnet.open)) return { action: bonnet.open ? BONNET_WORDS.close : BONNET_WORDS.open, keys };
  const why = act ? engineAccess(bonnet, front, act) : null;
  return why ? { info: why, keys } : null;
}

/** What a press of E at the vehicle does to the bonnet: 'toggle', or null when it is for something else (the thing in your hands, or riding). */
export function bonnetPress({ bonnet, front, held }) {
  if (!bonnet || !front) return null;
  if (held && !bonnet.acts.includes(HELD_ACTS[held])) return null;
  return !held || !bonnet.open ? 'toggle' : null;
}

/** What the save keeps: up or shut. */
export function captureBonnet(bonnet) {
  return bonnet ? !!bonnet.open : null;
}

export function restoreBonnet(bonnet, saved) {
  if (bonnet && typeof saved === 'boolean') bonnet.set(saved);
}

// A quad's seat (#922). On the four-wheeled quads the battery and the air box are under the seat, as on a real one, so the seat comes off
// to get at them: E at the back of the quad pulls the catch under the rear rack and lifts it, and it is set down upside down on the ground
// beside the quad; E there again clips it back on. With it off nobody rides the quad. The game poses the seat from `lift` (poseSeat in
// underSeat.js) and tests/bonnet.test.js checks this.

export const DEFAULT_SEAT_PARAMS = {
  seconds: 1.6, // how long it takes to lift off and set down, or to pick up and clip back on
  backSlack: 0.35, // metres in front of the quad's tail that still count as stood at the back
  backReach: 1.4, // metres out behind it that still do
  halfWidth: 0.9, // metres either side of the middle
};

export const SEAT_PARAM_RANGES = {
  seconds: [0.3, 5, 0.1],
  backSlack: [0, 1.5, 0.05],
  backReach: [0.5, 4, 0.1],
  halfWidth: [0.4, 2, 0.05],
};

/** The one set every quad's seat uses, tuned together as "Quad seat". */
export const SEAT_PARAMS = { ...DEFAULT_SEAT_PARAMS };

/** What is done to the parts under a quad's seat, and so needs it off: the battery (out, in or boosted), its terminals and the air filter. */
export const SEAT_ACTS = ['battery', 'terminals', 'filter'];

/** The words a player reads, from docs/glossary.md. */
export const SEAT_WORDS = {
  off: 'Take the seat off',
  on: 'Put the seat back',
  first: 'Take the seat off first',
  ride: 'Put the seat back on first',
};

/**
 * Whether a vehicle has a seat that lifts off: the four-wheeled quads (the Farm 300, the Bruin, the Ursa, the RB300, the Hornet, the
 * Adder, the Asp, and the barn find, which has one of their bodies). Not the mini moto, the three-wheeler, the farm bike, the old bike or
 * the mower, nor anything with a cab.
 */
export function hasLiftSeat(spec) {
  if (!spec) return false;
  return !(spec.miniMoto || spec.threeWheeler || spec.farmBike || spec.classicBike || spec.mower || spec.tractor || spec.utv || spec.landRover || spec.car);
}

export class Seat {
  constructor(params = SEAT_PARAMS) {
    this.p = params;
    this.off = false; // wanted off
    this.lift = 0; // 0 clipped on to 1 down on the ground
  }

  /** Clipped on all the way: only then can anyone ride. */
  get seated() {
    return !this.off && this.lift <= 0.001;
  }

  /** Off and down on the ground, all the way: only then can you get at what is under it. */
  get isOff() {
    return this.off && this.lift >= 0.999;
  }

  /** Takes it off or puts it back. Returns 'off' or 'on', what was done. */
  toggle() {
    this.off = !this.off;
    return this.off ? 'off' : 'on';
  }

  /** Straight to off or on, for the save and the console. */
  set(off) {
    this.off = !!off;
    this.lift = this.off ? 1 : 0;
  }

  update(dt) {
    const step = dt / this.p.seconds;
    this.lift = this.off ? Math.min(1, this.lift + step) : Math.max(0, this.lift - step);
  }
}

/** Stood at the back of the quad: `local` is where you stand in its own frame (+z forward), `tail` the z of its back end. */
export function atBack(local, tail, p = DEFAULT_SEAT_PARAMS) {
  return local.z <= tail + p.backSlack && local.z >= tail - p.backReach && Math.abs(local.x) <= p.halfWidth;
}

/** Whether a job under the seat can be done now: null when it can, otherwise the reason ('Take the seat off first'). No seat, or a job not under it, is never stopped. */
export function seatAccess(seat, act) {
  if (!seat || !SEAT_ACTS.includes(act)) return null;
  return seat.isOff ? null : SEAT_WORDS.first;
}

/** Why nobody can get on now (`seat` null on anything without one): the seat is off, or on its way. */
export function seatRideBlock(seat) {
  return seat && !seat.seated ? SEAT_WORDS.ride : null;
}

/**
 * The prompt at a quad's seat, or null to leave it to the quad's usual one. `back`: you stand at the back; `held`: what is in your hands
 * ('battery', 'booster', 'other' or null). At the back with your hands free, E takes it off or puts it back. Anywhere with a battery or
 * the pack and the seat on, the prompt says why it can't go in.
 */
export function seatPrompt({ seat, back, held }) {
  if (!seat) return null;
  if (back && !held) return { action: seat.off ? SEAT_WORDS.on : SEAT_WORDS.off };
  if ((held === 'battery' || held === 'booster') && !seat.isOff) return { info: SEAT_WORDS.first, keys: [['G', held === 'battery' ? 'Put the battery down' : 'Put the pack down']] };
  return null;
}

/** What a press of E does to the seat: 'toggle' at the back with your hands free, otherwise null. */
export function seatPress({ seat, back, held }) {
  return seat && back && !held ? 'toggle' : null;
}

/** What the save keeps: true when the seat is off, false when on; null on anything without one. */
export function captureSeat(seat) {
  return seat ? !!seat.off : null;
}

export function restoreSeat(seat, saved) {
  if (seat && typeof saved === 'boolean') seat.set(saved);
}

// The Yak's bed (#924). Its engine is under the bed, as on the real one, so the bed is tipped (T, utvBed.js) to get at it: the dipstick, the
// toolbox's jobs and the air filter wait until it is most of the way up. The coolant is under its bonnet instead (YAK_BONNET_ACTS).

/** What is done to the engine under the Yak's bed, and so needs it tipped. */
export const BED_ACTS = ['dipstick', 'toolbox', 'filter'];

/** The words a player reads, from docs/glossary.md. */
export const BED_WORDS = { first: 'Tip the bed up first' };

/** Whether the bed is up far enough to reach the engine: `bed` a UtvBed (its `tip`, and `p.engineAt`). */
export function bedUp(bed) {
  return !!bed && bed.tip >= bed.p.engineAt;
}

/** Whether a job on the engine under the bed can be done now: null when it can, otherwise 'Tip the bed up first'. No bed, or a job not under it, is never stopped. */
export function bedAccess(bed, act) {
  if (!bed || !BED_ACTS.includes(act)) return null;
  return bedUp(bed) ? null : BED_WORDS.first;
}

/** The prompt at the Yak with the toolbox in your hands and the bed down: why it can't open. Null otherwise, to leave it to the toolbox's own. */
export function bedPrompt({ bed, held }) {
  return held === 'toolbox' && bedAccess(bed, 'toolbox') ? { info: BED_WORDS.first, keys: [['G', 'Put the toolbox down']] } : null;
}

/** A press of E at the Yak with the toolbox and the bed down: 'blocked', so E is spent and the toolbox stays shut (the prompt says why). */
export function bedPress({ bed, held }) {
  return bedPrompt({ bed, held }) ? 'blocked' : null;
}
