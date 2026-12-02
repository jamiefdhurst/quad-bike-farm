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

/** The words a player reads, from docs/glossary.md. */
export const BONNET_WORDS = {
  open: 'Open the bonnet',
  close: 'Close the bonnet',
  shut: 'Open the bonnet first',
  side: 'Go round to the front, to the engine',
};

/** Whether a vehicle has a bonnet you lift: the Tor, the Crag and the cars (the Finch, the Griffin and the Vauclair). */
export function hasBonnet(spec) {
  return !!(spec?.landRover || spec?.car);
}

export class Bonnet {
  constructor(params = BONNET_PARAMS) {
    this.p = params;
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
  if (!bonnet || !ENGINE_ACTS.includes(act)) return null;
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
  if (held && !act) return null; // a can or the hose: not for the engine
  const keys = held ? [['G', PUT_DOWN[held]]] : [];
  if (front && (!held || !bonnet.open)) return { action: bonnet.open ? BONNET_WORDS.close : BONNET_WORDS.open, keys };
  const why = act ? engineAccess(bonnet, front, act) : null;
  return why ? { info: why, keys } : null;
}

/** What a press of E at the vehicle does to the bonnet: 'toggle', or null when it is for something else (the thing in your hands, or riding). */
export function bonnetPress({ bonnet, front, held }) {
  if (!bonnet || !front) return null;
  if (held && !HELD_ACTS[held]) return null;
  return !held || !bonnet.open ? 'toggle' : null;
}

/** What the save keeps: up or shut. */
export function captureBonnet(bonnet) {
  return bonnet ? !!bonnet.open : null;
}

export function restoreBonnet(bonnet, saved) {
  if (bonnet && typeof saved === 'boolean') bonnet.set(saved);
}
