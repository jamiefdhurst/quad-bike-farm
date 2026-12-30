// What the smoke test does with the game once it is up (#767): every girl action for each girl who can do it, every vehicle verb, E on every prompt
// that offers an action (Space on a vehicle's for getting on, #2119), a ride on every vehicle and every scene. Each is read from the game's own
// list (`girlActions(game).all`, `VEHICLE_VERBS`, `game.interaction.items`, `game.units`, `SCENES`), so a new one is covered with nothing added
// here, and each stage reports how many it ran so a list that came back empty fails (smoke.mjs). A throw in anything done is caught and
// returned as a problem naming it: the frame guard would only see what throws on a frame.
//
// These functions run in the page (puppeteer sends their source), so each is self-contained and takes what it needs as its argument.
//
// Every wait counts the game's time, not real seconds (#770): each frame's step is capped at 0.1 s, so on a slow or busy machine a second of game time can take
// many seconds of real time, and a wait in real time then gives up before the game has done anything. `installGameClock` puts `smokeWait` on the page,
// which waits for the game's own clock to move; a limit in real time stays, far above, only to stop a hung run.

/** The most real seconds a wait may take over its game seconds, plus a flat allowance, before it is called hung: well above the 10 x the 0.1 s cap on a frame can cost. */
export const HUNG_FACTOR = 60;
export const HUNG_FLAT_S = 30;

/**
 * Run in the page once, after the game is up: `window.smokeWait(gameSeconds)` resolves when that much game time has passed (the frames' own steps, capped
 * as the game caps them) and throws, saying it is the real-time limit, if the page was hung. `smokeGameTime()` reads the clock. A third argument sets that
 * limit in real seconds, for a wait that is known to be slow (the first frames, #1182).
 */
export function installGameClock({ factor, flat }) {
  const cap = 0.1; // MAX_FRAME_DT in game.ts
  let now = 0;
  const getDelta = game.timer.getDelta.bind(game.timer);
  game.timer.getDelta = () => {
    const dt = getDelta();
    now += Math.min(dt, cap);
    return dt;
  };
  window.smokeGameTime = () => now;
  window.smokeWait = async (seconds, until = () => false, limitSeconds = seconds * factor + flat) => {
    const from = now;
    const started = performance.now();
    const limit = limitSeconds * 1000;
    while (now - from < seconds && !until()) {
      if (performance.now() - started > limit) {
        throw new Error(`hung: ${seconds} s of game time took over ${Math.round(limit / 1000)} s of real time (the real-time limit, not the game-time one)`);
      }
      await new Promise((r) => setTimeout(r, 10));
    }
  };
}

/** Prompts the smoke test does not press E on, because they end the run: matched on the game's own object for each, with why. */
export const PROMPTS_LEFT_OUT = [
  { name: 'wallCalendar', why: 'E on it calls it a day: the girls drive home, the farm saves and the page loads again as the next day' },
];

/** Girl actions left out for the same reason. Empty today: none of them ends the day or wipes the farm (the panel's buttons for those are not in `girlActions`). */
export const GIRL_ACTIONS_LEFT_OUT = [];

/** Vehicle verbs left out for the same reason. Empty today. */
export const VEHICLE_VERBS_LEFT_OUT = [];

/**
 * Rides not held to moving their vehicle (#1990), each still ridden so its engine and drive train run: matched in `rideEach` on the vehicle's own state, with
 * why. Not a vehicle by name, so one that comes right (its job done) is held to it again.
 */
export const RIDES_LEFT_OUT = [
  { name: 'seizedBrake', why: 'a barn find whose seized brake is still to free (the old bike\'s job on the bench): it holds the wheels whatever Space does, as it does for a player' },
];

/** Whether a vehicle verb has a vehicle to be done on: some are for one kind (`rackcan` a quad with a rack, `backcan` a Land Rover). Every verb is done on every kind. */
export const VERB_WAIT_MS = 40;
export const ACTION_WAIT_MS = 60;
export const RIDE_MS = 1500;
/** The least a ride must move its vehicle, in metres: under it the ride ran the engine and not the drive train or the tyres on the move (#1990). */
export const RIDE_MIN_M = 0.5;
/**
 * The keys a ride presses, as the key map has them for riding (`CONTEXTS.ride` in src/input/controlMap.ts; tests/smokeRides.test.js holds them to
 * it). They go in as key events on the window, through the game's own listener and key map, as a player's would.
 */
export const RIDE_KEYS = { throttle: 'KeyW', parkBrake: 'Space', clutch: 'ShiftLeft', first: 'Digit1' };

/**
 * Every girl action for each girl who can do it, each started with the girls stood about and free. Returns { ran, problems }.
 * @param {{ wait: number, leftOut: string[], vehicle: string }} o
 */
export async function doGirlActions({ wait, leftOut, vehicle }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  let ran = 0;
  const unit = g.units.find((u) => u.id === vehicle) ?? g.units[0];
  const all = g.console.host.girls().flatMap((id) => g.console.host.girlVerbs(id).map((a) => ({ id, a })));
  for (const { id, a } of all) {
    if (leftOut.includes(a.verb)) continue;
    window.smokeDoing = `girl action ${id} ${a.verb}`; // what is built in play is put down to it (builtInPlay.mjs, #1787)
    const c = g.companions.find((x) => x.character.id === id);
    for (const key of [...c.holds.keys()]) c.release(key);
    g.settleGirl(c);
    c.settled.left = 0.1;
    try {
      g.console.host.girlVerb(id, a.verb, a.vehicle ? unit.id : undefined);
      ran++;
    } catch (e) {
      problems.push(`girl action ${id} ${a.verb} threw: ${e.message}`);
    }
    await sleep(wait);
  }
  for (const c of g.companions) {
    for (const key of [...c.holds.keys()]) c.release(key);
    g.settleGirl(c);
  }
  return { ran, listed: all.length, problems };
}

/** Every vehicle verb on every vehicle (a verb that does not fit one says so and does nothing, which is fine). Returns { ran, listed, problems }. */
export async function doVehicleVerbs({ wait, leftOut }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  let ran = 0;
  const verbs = g.console.host.vehicleVerbs.map((v) => v.name).filter((v) => !leftOut.includes(v));
  for (const u of g.units) {
    const q = u.quad;
    const from = { ...q.physics.body.translation(), yaw: q.yaw };
    for (const v of verbs) {
      window.smokeDoing = `vehicle verb ${u.id} ${v}`;
      try {
        g.console.host.vehicleVerb(u.id, v);
        ran++;
      } catch (e) {
        problems.push(`vehicle verb ${u.id} ${v} threw: ${e.message}`);
      }
      await sleep(wait);
    }
    // `load` stands each vehicle at the foot of the bale trailer's ramp and `unload` pays it back out there, so with nothing more every one the trailer
    // takes is left piled at its foot, hemming one in with no spot to step off and the rides after it stuck (#1912). Put each back where it stood.
    if (g.trailer.loaded === q) {
      g.trailer.endLoad();
      g.loadForced = null;
    }
    const at = q.physics.body.translation();
    if (Math.hypot(at.x - from.x, at.z - from.z) > 0.5) {
      q.physics.reset(from.x, from.y, from.z, from.yaw);
      q.recordTransform();
      q.prevPos.copy(q.currPos);
      q.prevQuat.copy(q.currQuat);
    }
  }
  return { ran, listed: verbs.length * g.units.length, problems };
}

/**
 * E on every prompt in `game.interaction.items`, as the player would: stood beside it, only when it is available and its prompt offers an action,
 * `hold` called for a few frames when it is held. Whatever opens afterwards is closed. Returns { ran, listed, problems }.
 */
export async function pressPrompts({ wait, leftOut }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  let ran = 0;
  // Off whatever you are on, driving it or on the back of a girl's (she may need a moment to stop).
  const getOff = async () => {
    for (let i = 0; i < 20 && g.boardUnit; i++) {
      if (g.riddenUnit) g.tryDismount();
      else g.getOffBack();
      if (g.boardUnit) await sleep(250);
    }
  };
  const skip = new Set(leftOut.map((n) => g[n]?.group ?? g[n]).filter(Boolean));
  const closeAll = () => {
    for (const k of Object.keys(g)) {
      const v = g[k];
      if (v && typeof v === 'object' && v.isOpen === true && typeof v.close === 'function') v.close();
    }
  };
  // A prompt that offers an action: a string ("Pick up the can") or { action }, not a line saying why not ({ text } or { info }).
  const offersAction = (p) => typeof p === 'string' || !!p?.action;
  const promptText = (item) => {
    try {
      const p = item.prompt();
      return (typeof p === 'string' ? p : JSON.stringify(p)).slice(0, 60);
    } catch {
      return '?';
    }
  };
  // One prompt pressed, if it offers an action now; returns whether it did. What each offers hangs on what came before (a can in your hands, the
  // tin's money, being on foot), so the list's order matters: one that offered nothing gets a second try after the rest, so a target that moves
  // earlier in the list (a feature set up sooner in the load, #1885) is still pressed with the farm as the walk leaves it.
  const press = async (item) => {
    try {
      if (item.isAvailable && !item.isAvailable()) return false;
      const said = item.prompt();
      if (!offersAction(said)) return false;
      window.smokeDoing = `prompt "${typeof said === 'string' ? said : said.action}"`; // what is built in play is put down to it (builtInPlay.mjs, #1787)
      const box = new g.camera.position.constructor();
      const t = item.target;
      t.updateWorldMatrix?.(true, false);
      box.setFromMatrixPosition(t.matrixWorld);
      const y = g.world.groundHeightAt(box.x + 1, box.z);
      if (!g.riddenUnit) g.player.moveTo({ x: box.x + 1, y: y + 0.5, z: box.z });
      g.interaction.focused = item;
      // A prompt on Space is getting on or in a vehicle (#2119), which Space does with `board`; everything else is E's.
      if (typeof said === 'object' && said.key === 'Space' && item.board) item.board();
      else item.interact();
      if (item.hold) for (let i = 0; i < 5; i++) item.hold(0.1);
      ran++;
    } catch (e) {
      problems.push(`prompt "${promptText(item)}" threw: ${e.message}`);
    }
    await sleep(wait);
    closeAll();
    await getOff();
    return true;
  };
  const items = [...g.interaction.items].filter((item) => !skip.has(item.target));
  const notYet = [];
  for (const item of items) if (!(await press(item))) notYet.push(item);
  // The second try starts each with empty hands, as G puts things down in game.ts's frame: what the first pass left you holding (a can picked up
  // late in it) would otherwise turn away everything that wants your hands free.
  const emptyHands = () => {
    if (g.hose.held) g.hose.putBack();
    else if (g.can.held) g.tools.putCanDown();
    else if (g.toolbox.held) g.tools.putToolboxDown();
    else if (g.leads.held) g.tools.putLeadsDown();
    else if (g.bottles.some((b) => b.held)) g.tools.putInFront(g.bottles.find((b) => b.held));
    else if (g.feedBucket.held) g.tools.putFeedBucketDown();
    else if (g.heldBrushwood) g.fireHost.putDown();
    else if (g.heldWood) g.tractorWork.putWoodDown();
    else if (g.power.heldBattery()) g.power.putBatteryDown();
    else if (g.toolBoard?.held) g.toolBoard.putDown();
  };
  for (const item of notYet) {
    try {
      for (let i = 0; i < 4 && g.handsFull; i++) emptyHands();
    } catch (e) {
      problems.push(`putting down what the walk left in your hands threw: ${e.message}`);
    }
    await press(item);
  }
  closeAll();
  return { ran, listed: items.length, problems };
}

/**
 * A sold vehicle collected by the vehicle mover (#1348): the Hornet the deliveries brought is sold (on the market directly, as the smoke's farm is seeded and the
 * board would not sell it), the mover is called now and her visit run to the end in one go: she waits for nobody, fetches it, winches it up and drives away.
 * It must end gone from every list (`stillHeld`), from `units`, and from the physics, before the verbs, prompts and rides run over the fleet without it.
 */
export async function collectEach({ wait }) {
  const g = game;
  const host = g.trafficHost.collector;
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  let ran = 0;
  // The last of them, which is the one delivered: the farm's own stays for the scenes that name it (`scene hornetbody`).
  const unit = g.units.filter((u) => u.model === 'hornet' && !u.delivering).at(-1) ?? g.sellable().find((x) => !x.why)?.unit;
  try {
    if (!unit) throw new Error('nothing on the farm to sell');
    window.smokeDoing = `collecting the ${unit.id}`;
    const body = unit.quad.physics.body;
    const sold = g.market.sell(unit.id, { price: 100, notes: [] }, { onFarm: g.stockedIds, regulars: [], dealt: g.fleetIds }, g.farm.day, g.daylight.hour);
    if (!sold) throw new Error(`the market would not sell it: ${g.market.sellWhyNot(unit.id, { onFarm: g.stockedIds, regulars: [], dealt: g.fleetIds })}`);
    const said = host.collectNow();
    if (!host.visit) throw new Error(`the mover did not set off: ${said}`);
    const ctx = { blockers: [] };
    for (let i = 0; i < 30000 && host.visit; i++) host.update(0.05, ctx);
    if (host.visit) throw new Error(`still out after 1500 s of her visit (${host.phase ?? host.state}${host.why ? `, waiting: ${host.why}` : ''})`);
    if (g.units.includes(unit)) throw new Error('it is still in the units');
    const held = host.stillHeld(unit);
    if (held) throw new Error(`${held} still holds it`);
    if (g.physics.getRigidBody(body.handle)) throw new Error('its body is still in the physics');
    if (g.market.collections.some((c) => c.id === unit.id)) throw new Error('the market still has it to collect');
    await smokeWait(wait / 1000);
    ran++;
  } catch (e) {
    problems.push(`collecting the ${unit?.id ?? 'sold vehicle'} threw: ${e.message}`);
  }
  return { ran, listed: 1, problems };
}

/**
 * The console's `spawn` and `remove` (#2006): one vehicle put on the farm in each condition and taken off again, through the console's host (the smoke's farm is
 * seeded, which keeps nothing, so it passes `evenSeeded` as collectEach sells on the market directly). Each must join the farm as a delivered one does (in the
 * girls' list or `bigs`, stocked, with its prompt, in the condition asked for and on the market as bought today), then leave every list, the physics and the
 * market. What the spawn builds is its own and not counted against building in play (tools/builtInPlay.mjs SPAWN_FILE); anything else that builds still fails.
 */
export async function spawnEach({ wait }) {
  const g = game;
  const host = g.console.host;
  const problems = [];
  let ran = 0;
  const wants = [['farm300', 'normal'], ['bruin', 'new'], ['hartley', 'project-running'], ['hornet', 'project-broken']];
  for (const [model, condition] of wants) {
    window.smokeDoing = `spawning a ${model}, ${condition}`;
    try {
      const said = host.spawnVehicle(model, condition, { evenSeeded: true });
      const record = g.market.bought.at(-1);
      const unit = record && g.units.find((u) => u.id === record.unitId);
      if (!unit || record.specId !== model) throw new Error(`it was not put on the farm: ${said}`);
      if (!g.girlUnits.includes(unit) && !g.bigs.of(unit)) throw new Error('it is in neither the girls\' list nor bigs');
      if (!g.stockedIds.includes(unit.id)) throw new Error('it is not stocked');
      if (!g.interaction.items.some((i) => i.unit === unit)) throw new Error('it has no prompt');
      if (record.deliveredDay !== g.farm.day || record.price !== 0) throw new Error(`the market has it as ${JSON.stringify(record)}`);
      const s = unit.spec;
      const is = { normal: !s.brandNew && !s.project, new: !!s.brandNew, 'project-running': !!s.project && !s.projectNonRunner, 'project-broken': !!s.project && !!s.projectNonRunner }[condition];
      if (!is) throw new Error(`it came as ${s.brandNew ? 'new' : s.project ? (s.projectNonRunner ? 'a non-runner' : 'a project') : 'second-hand'}`);
      await smokeWait(wait / 1000);
      window.smokeDoing = `removing the ${unit.id}`;
      const body = unit.quad.physics.body;
      const gone = host.removeVehicle(unit.id, { evenSeeded: true });
      if (g.units.includes(unit)) throw new Error(`it is still in the units: ${gone}`);
      const held = g.trafficHost.collector.stillHeld(unit);
      if (held) throw new Error(`${held} still holds it`);
      if (g.physics.getRigidBody(body.handle)) throw new Error('its body is still in the physics');
      if (g.market.bought.includes(record)) throw new Error('the market still has it bought');
      await smokeWait(wait / 1000);
      ran++;
    } catch (e) {
      problems.push(`${window.smokeDoing} threw: ${e.message}`);
    }
  }
  return { ran, listed: wants.length, problems };
}

/**
 * A bought quad and a bought tractor delivered by the vehicle mover (#1347): each put on the market as bought this morning (the smoke's farm is seeded, so the
 * board would not sell one), brought now, and her visit run through to the end in one go, so building a vehicle in the day and handing it to the farm run before
 * the verbs, the prompts and the rides that follow, which then use them too. Each must end let go, near the turning circle, with its prompt and its place in the
 * girls' list or `bigs`. Returns { ran, listed, problems }.
 */
export async function deliverEach({ wait }) {
  const g = game;
  // Holds the pause card up, as Esc does, until `done()`: what is built only behind a card is built (a vehicle bought anywhere but the board, #1801). In
  // real time, as no game time passes behind the card. Inside this function, as each action is sent to the page on its own.
  const behindCard = async (done, limitMs = 120000) => {
    const o = document.getElementById('overlay');
    const was = { hidden: o.classList.contains('hidden'), display: o.style.display };
    o.classList.remove('hidden');
    o.style.display = '';
    const t0 = Date.now();
    try {
      while (!done() && Date.now() - t0 < limitMs) await new Promise((ok) => setTimeout(ok, 50));
    } finally {
      if (was.hidden) o.classList.add('hidden');
      o.style.display = was.display;
    }
    if (!done()) throw new Error(`it was still not built after ${limitMs / 1000} s behind the pause card`);
  };
  const host = g.trafficHost.mover;
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  // Free ground 9 or 11 m from the turning circle's middle, inside the clear disc the lorry turns on and outside the mover's 8 m loop, nearest the drop
  // first but 6 m or more from it: a box over a tractor's footprint, turned as the vehicle is, touching nothing solid but the ground (as the console's
  // spawn looks, src/farm/spawnVehicle.ts). The vehicle is put there as it stood; false if nowhere was free.
  const offTheDrop = (unit) => {
    const q = unit.quad;
    const body = q.physics.body;
    const R = g.RAPIER;
    const box = new R.Cuboid(1.5, 0.9, 2.6);
    const turned = { x: 0, y: Math.sin(q.yaw / 2), z: 0, w: Math.cos(q.yaw / 2) };
    const ground = g.world.terrain?.collider.handle;
    const free = (x, z) => !g.physics.intersectionWithShape({ x, y: g.world.heightAt(x, z) + 1.15, z }, turned, box, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, body, (c) => c.handle !== ground);
    const at = body.translation();
    const c = host.circle;
    const spots = [];
    for (let i = 0; i < 36; i++) for (const r of [9, 11]) spots.push({ x: c.x + r * Math.cos((i * Math.PI) / 18), z: c.z + r * Math.sin((i * Math.PI) / 18) });
    const off = (p) => Math.hypot(p.x - at.x, p.z - at.z);
    const spot = spots.filter((p) => off(p) >= 6).sort((a, b) => off(a) - off(b)).find((p) => free(p.x, p.z));
    if (!spot) return false;
    q.physics.reset(spot.x, g.world.heightAt(spot.x, spot.z) + (at.y - g.world.heightAt(at.x, at.z)), spot.z, q.yaw);
    q.recordTransform();
    q.prevPos.copy(q.currPos);
    q.prevQuat.copy(q.currQuat);
    return true;
  };
  const problems = [];
  let ran = 0;
  const models = ['hornet', 'hartley'].filter((m) => g.specsById[m]);
  for (const model of models) {
    window.smokeDoing = `delivering a ${model}`;
    try {
      const taken = new Set([...g.units.map((u) => u.id), ...g.market.bought.map((b) => b.unitId)]);
      let id = model;
      for (let n = 2; taken.has(id); n++) id = `${model}-${n}`;
      const spec = g.specsById[model];
      const record = { specId: model, unitId: id, colour: spec.bodyColor, hours: spec.hoursRange?.[0] ?? 0, miles: spec.odoRange?.[0] ?? 0, wear: 0.3, bodyWear: 0.3, price: 100, boughtDay: g.farm.day, due: g.daylight.hour };
      g.market.bought.push(record);
      await behindCard(() => host.loaded(record)); // bought here rather than on the board, so it is built behind a card as a pause would build it (#1801)
      const said = host.bring();
      if (!host.visit) throw new Error(`the mover did not set off: ${said}`);
      const ctx = { blockers: [] };
      // A free girl comes over to watch it come off (#1349), and is let go when it is down.
      const watch = g.mindsHost.moverWatch;
      const watcher = g.companions.find((c) => c.availability().free) ?? g.companions.find((c) => c.availability({ asked: true }).free); // as the panel's button asks her
      let watched = false;
      for (let i = 0; i < 20000 && host.visit; i++) {
        host.update(0.05, ctx);
        if (!watched && watcher && watch.work()) {
          watch.offers();
          watched = watch.force(watcher.character.id) === 'she is coming over to watch';
        }
        watch.update();
      }
      if (host.visit) throw new Error(`still out after 1000 s of her visit (${host.state})`);
      if (!watcher && model === models[0]) throw new Error(`neither girl was free to come and watch it (${g.companions.map((c) => `${c.name}: ${c.availability({ asked: true }).why}`).join(', ')})`);
      if (watcher && !watched) throw new Error(`${watcher.name} could not come to watch it`);
      if (watch.watch.active || watcher?.holds.has('moverWatch')) throw new Error('a girl is still held watching the mover after she has gone');
      const unit = g.units.find((u) => u.id === id);
      if (!unit) throw new Error('it never joined the units');
      if (unit.delivering || unit.quad.pinned) throw new Error('it was never let go');
      if (!unit.interaction) throw new Error('it has no prompt');
      if (!g.girlUnits.includes(unit) && !g.bigs.of(unit)) throw new Error('it is in neither the girls\' list nor bigs');
      if (!Number.isFinite(record.deliveredDay)) throw new Error('the market does not know it came');
      const p = unit.quad.physics.body.translation();
      if (Math.hypot(p.x - host.circle.x, p.z - host.circle.z) > 15) throw new Error(`it was let go at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, away from the turning circle`);
      // Let go off the tipped bed, it drops onto its wheels in the frames that follow. Its visit ran without the physics stepping, so it is still in the air
      // here: let it come to rest before what follows uses it, as the collection runs its own visit with the physics stopped again (#1911).
      const at = unit.quad.physics.body;
      const still = () => Math.hypot(at.linvel().x, at.linvel().y, at.linvel().z) < 0.3; // a vehicle at rest reads under a step of gravity, 0.16 m/s
      await smokeWait(5, () => still());
      if (!still()) throw new Error(`it was still moving at ${unit.quad.speed.toFixed(2)} m/s 5 s after it was let go`);
      // The mover lets every delivery down on the same spot, and here two come back to back with nothing taking the first away: the tractor came down
      // on the Hornet and neither could be ridden off (#1990). A player drives one away before the next comes, so it goes onto free ground by the circle.
      if (!offTheDrop(unit)) throw new Error('there was no free ground by the turning circle to take it to');
      await smokeWait(wait / 1000);
      ran++;
    } catch (e) {
      problems.push(`delivering a ${model} threw: ${e.message}`);
    }
  }
  return { ran, listed: models.length, problems };
}

/**
 * Each vehicle mounted, started, its parking brake let off, a manual put in first, the throttle held for a moment, and got off (#1990). A ride that
 * moved its vehicle less than `minMetres` is a problem naming it, unless `leftOut` (RIDES_LEFT_OUT's names) says why it can't move. Returns
 * { ran, listed, problems, rides }, `rides` saying how far each went and why one was left out.
 */
export async function rideEach({ ms, keys, minMetres, leftOut }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  // A key goes down or up as a player's does: an event on the window, through the game's listener and key map (src/core/input.ts).
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  const tap = async (code) => {
    key('keydown', code);
    await sleep(50); // a frame or more, so the game sees the press
    key('keyup', code);
  };
  const letGo = () => { for (const code of [keys.throttle, keys.clutch]) key('keyup', code); };
  // What it was doing, for a ride that didn't move: the gear (a manual's, or an automatic's drive or reverse), the brake and the engine.
  const stateOf = (q) => {
    const gear = q.manual ? `gear ${q.drivetrain.gear}` : q.reverse ? 'reverse' : 'drive';
    return `${gear}, parking brake ${q.parkBrake ? 'on' : 'off'}, engine ${q.engine.isRunning ? 'running' : 'stopped'}, ${q.forwardSpeed.toFixed(2)} m/s`;
  };
  // Off whatever you are on, driving it or on the back of a girl's (she may need a moment to stop).
  const getOff = async () => {
    for (let i = 0; i < 20 && g.boardUnit; i++) {
      if (g.riddenUnit) g.tryDismount();
      else g.getOffBack();
      if (g.boardUnit) await sleep(250);
    }
  };
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  const rides = [];
  let ran = 0;
  for (const c of g.companions) g.settleGirl(c); // so none is driving off with you on the back
  for (const u of [...g.units]) {
    window.smokeDoing = `riding ${u.id}`;
    try {
      await getOff();
      const q = u.quad;
      const at = q.position;
      if (q.rider || q.driver || g.companions.some((c) => c.quad === q && c.fsm.is('driving', 'seated'))) continue; // someone has it
      g.player.moveTo({ x: at.x + 2, y: g.world.groundHeightAt(at.x + 2, at.z) + 0.5, z: at.z });
      g.mount(u);
      if (g.riddenUnit !== u) throw new Error(g.boardUnit ? `could not get on: still on ${stuckWhy()}` : 'could not get on');
      g.console.host.vehicleVerb(u.id, 'start');
      // A vehicle is parked with its brake on (game.ts) and a manual is left in neutral: let the brake off if it is on, and put a manual in first,
      // the clutch held past the time that rushes a change into a false neutral, and let up as the throttle goes on.
      if (q.parkBrake) await tap(keys.parkBrake);
      if (q.manual) {
        key('keydown', keys.clutch);
        await sleep(400);
        await tap(keys.first);
      }
      const from = { x: q.position.x, z: q.position.z };
      key('keydown', keys.throttle);
      if (q.manual) key('keyup', keys.clutch);
      await sleep(ms);
      key('keyup', keys.throttle);
      await sleep(ms / 3);
      const moved = Math.hypot(q.position.x - from.x, q.position.z - from.z);
      // Still ridden, so its engine and drive train run, but not held to the distance when RIDES_LEFT_OUT names why it can't move.
      const why = leftOut.includes('seizedBrake') && u.barnFind?.brakeSeized ? 'its brake is seized, a barn find\'s job not yet done' : null;
      rides.push({ id: u.id, moved, leftOut: why });
      if (!why && !(moved >= minMetres)) problems.push(`riding ${u.id} moved it ${moved.toFixed(2)} m, under ${minMetres} m (${stateOf(q)})`);
      await getOff();
      ran++;
    } catch (e) {
      letGo();
      problems.push(`riding ${u.id} threw: ${e.message}`);
    }
  }
  await getOff();
  if (g.boardUnit) problems.push(`could not get off the last vehicle (${stuckWhy()})`);
  return { ran, listed: g.units.length, problems, rides };
}

/**
 * Every scene in SCENES, then `scene end`. A scene that stops at a line says so in what it returns (runScene catches), which is a problem.
 * `only`, a list of ids (SMOKE_SCENES, #2128), runs just those, in that order: a name that isn't a scene is a problem.
 */
export async function runEveryScene({ wait, only = null }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  // Why you are still on a vehicle, for the failure: which, where, how fast and whether there was a spot to step off to (game.ts tryDismount).
  const stuckWhy = () => {
    const u = g.boardUnit;
    const q = u?.quad;
    if (!q) return 'on nothing';
    const at = q.position;
    return `${u.id} at x ${at.x.toFixed(1)}, y ${at.y.toFixed(2)}, z ${at.z.toFixed(1)}, ground ${g.world.heightAt(at.x, at.z).toFixed(2)}, ${q.forwardSpeed.toFixed(2)} m/s, ${g.riddenUnit ? (g.findDismountSpot(q) ? 'a spot to step off to' : 'no spot to step off to') : 'on the back'}`;
  };
  const problems = [];
  let ran = 0;
  // Off whatever you are on, driving it or on the back of a girl's (she may need a moment to stop).
  const getOff = async () => {
    for (let i = 0; i < 20 && g.boardUnit; i++) {
      if (g.riddenUnit) g.tryDismount();
      else g.getOffBack();
      if (g.boardUnit) await sleep(250);
    }
  };
  const refused = [];
  const said = [];
  const all = g.console.host.scenes();
  // An entry of `only` with a space in it is a console line, run as a scene's lines are (`tp oil-bottle to bench`), to set up what a scene meets.
  const line = (text) => ({ id: text, line: true });
  const scenes = only ? only.flatMap((id) => (id.includes(' ') ? [line(id)] : all.filter((s) => s.id === id))) : all;
  for (const id of only ?? []) if (!id.includes(' ') && !all.some((s) => s.id === id)) problems.push(`SMOKE_SCENES names ${id}, which is not a scene`);
  for (const s of scenes) {
    window.smokeDoing = s.line ? `the line ${s.id}` : `scene ${s.id}`;
    const pause = s.line && s.id.match(/^wait (\d+(?:\.\d+)?)$/);
    if (pause) {
      await sleep(Number(pause[1]) * 1000); // `wait 2`: two seconds of game time, for what a step leaves to be drawn
      said.push(`${s.id}: waited`);
      ran++;
      continue;
    }
    await getOff(); // off whatever the girls had you ride, as before a scene, so a line that moves you moves you
    if (s.line) {
      const printed = g.console.shell.run(s.id);
      const text = printed.map((l) => l.text).join(' / ');
      if (printed.some((l) => l.kind === 'error')) problems.push(`the line ${s.id}: ${text}`);
      else ran++;
      said.push(`${s.id}: ${text}`);
      await sleep(wait);
      continue;
    }
    let out = g.console.host.runScene(s.id, g.console.shell);
    // A scene that needs a girl who is still up on something says to run it again in a few seconds: so it is, or what it shows is reached only on a run
    // where she happened to be on her feet (#2011). Not every scene tells her to get down first, so both are told here, which also has them start
    // nothing of their own for longer than the wait.
    // The same for a girl sat on what stands in the bay a scene parks in (#2207), which it won't move with her on it.
    const waits = /not on foot yet|with someone on it: get them off first/;
    if (waits.test(out.at(-1) ?? '')) {
      for (const c of g.companions) g.settleGirl(c);
      for (let i = 0; i < 80 && !g.companions.every((c) => c.fsm.is('idle', 'walking')); i++) await sleep(250);
      out = g.console.host.runScene(s.id, g.console.shell);
      if (waits.test(out.at(-1) ?? '')) refused.push(s.id);
    }
    if (out.failed) problems.push(`scene ${s.id}: ${out.join(' / ')}`);
    else ran++;
    if (only) said.push(`scene ${s.id}: ${out.join(' / ')}`); // a few named scenes are being looked at closely, so what each said is printed
    await sleep(wait);
  }
  g.console.host.runScene('end', g.console.shell);
  if (refused.length) problems.push(`scenes refused twice, 20 s of game time apart, for a girl not on foot or sat on what is in the way: ${refused.join(', ')}`);
  return { ran, listed: scenes.length, problems, ...(only ? { said } : {}) };
}

/**
 * A job by hand started and stopped at the bench and one in the yard (#2185), so what is built in play (#1787) is counted as each starts
 * and as each ends: at the bench the menu opened on a girl's quad in the bay and the plug change started from it, as E on its row does (the menu
 * shuts as it begins), then stopped as B looking at the vehicle stops it; in the yard the toolbox put down open by the Farm 300 and its plug
 * change started as E on the cap does, then stopped. Each is looked at from eight sides of the vehicle, so the cutaway fades what is in the way from each. Returns { ran, listed, problems }.
 */
export async function handJobsStartStop({ wait }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  const problems = [];
  let ran = 0;
  const hand = g.bench.hand;
  let trace = '';
  const said = []; // what each try used and how it settled, printed by smoke.mjs (#2207)
  const getOff = async () => {
    for (let i = 0; i < 20 && g.boardUnit; i++) {
      if (g.riddenUnit) g.tryDismount();
      else g.getOffBack();
      if (g.boardUnit) await sleep(250);
    }
  };
  const run = (line) => {
    const printed = g.console.shell.run(line);
    if (printed.some((l) => l.kind === 'error')) problems.push(`jobs by hand: ${line}: ${printed.map((l) => l.text).join(' / ')}`);
  };
  // Waits, up to 3 s of game time, for the vehicle to go under 0.3 m/s for three looks in a row, a tenth of a second apart: well under the 1 m/s
  // that stops a job or shuts the menu (#2207), so one still settling on its springs is waited for rather than failed. Returns what it saw.
  const stillFor = async (u) => {
    const seen = [];
    let calm = 0;
    for (let i = 0; i < 30 && calm < 3; i++) {
      await sleep(100);
      seen.push(f2(u.quad.speed));
      calm = u.quad.speed < 0.3 ? calm + 1 : 0;
    }
    return { still: calm >= 3, text: `${calm >= 3 ? 'at rest' : 'still moving'} after ${(seen.length / 10).toFixed(1)} s, its speed each 0.1 s: ${seen.join(', ')}` };
  };
  const tries = [
    {
      where: 'at the bench',
      setUp: async () => {
        run('tool home');
        const at = g.world.layout.toolbox;
        if (!g.bench.toolboxHere()) g.toolbox.putDown(at, at.yaw ?? 0); // a scene before may have left it out in the yard
        run('tp me to bench');
        // A girl's quad, as `scene benchMenu` puts in the bay: hers has the pillion seat whose see-through copy first showed a program linked in play.
        const free = (x) => !x.quad.driver && !x.quad.rider && !x.quad.passenger && !x.engine.isRunning;
        const u = g.girlUnits.find(free) ?? g.units.find((x) => x.model === 'farm300' && free(x));
        if (!u) return 'no quad free and switched off to put in the bay';
        const bay = g.world.layout.bay;
        const was = about(u);
        // The girls down first, as one sat on what stands in the bay is not moved with it.
        for (const c of g.companions) g.settleGirl(c);
        for (let i = 0; i < 40 && !g.companions.every((c) => c.fsm.is('idle', 'walking')); i++) await sleep(250);
        // Through the console, which stands it at its resting height with nothing else left in the bay (#2207, src/debug/parkClear.ts): a scene before
        // leaves an Ursa there, and two in one place were thrown apart as the bench read them, which shut the menu.
        run(`tp ${u.id} ${bay.x} ${bay.z} ${((bay.yaw ?? 0) * 180) / Math.PI}`);
        const rest = await stillFor(u);
        trace = `before it was placed ${was}; ${rest.text}`;
        said.push(`at the bench, the ${u.label} ${rest.text}`);
        if (!rest.still) return `the ${u.label} did not come to rest in the bay (${state(u)}; ${trace})`;
        // A scene's job by hand stays on until its vehicle is shoved or driven (`handSnowBlade` leaves the RB300's on), and the menu won't open with one on.
        hand.stop();
        g.bench.open();
        await sleep(wait);
        if (!g.bench.isOpen) return `the menu did not open on the ${u.label} in the bay (the toolbox at the bench: ${g.bench.toolboxHere()}, at the bench: ${g.bench.unitAtBench()?.id ?? 'nothing'}; ${state(u)}; ${trace})`;
        return null;
      },
      start: () => hand.debugStart('plug'),
    },
    {
      where: 'in the yard',
      setUp: async () => {
        const out = g.console.host.runScene('yardToolbox', g.console.shell);
        await sleep(1000);
        if (out.failed) return out.join(' / ');
        // The Farm 300 still, wherever the bench left it or the scenes put it (on the yard's spot among the others), before its job starts (#2207).
        const red = g.units.find((x) => x.model === 'farm300');
        const rest = red ? await stillFor(red) : null;
        if (rest && !rest.still) return `the ${red.label} did not come to rest by the toolbox (${state(red)}; ${rest.text})`;
        return null;
      },
      start: () => hand.debugYard('farm300', 'plug'),
    },
  ];
  // What stops a job or keeps the menu shut (Bench.open, HandJobHost.update), for a failure to name; then where the vehicle is and what is about
  // it, to tell what has it moving (#2207): its velocity, its height over the ground, what last placed it and anything near.
  const f2 = (n) => n.toFixed(2);
  const about = (u) => {
    const q = u.quad;
    const b = q.physics.body;
    const p = b.translation();
    const v = b.linvel();
    const w = b.angvel();
    const near = g.units.filter((x) => x !== u && x.quad.position.distanceTo(q.position) < 4).map((x) => `${x.id} ${f2(x.quad.position.distanceTo(q.position))} m off at ${f2(x.quad.speed)} m/s`);
    const girls = g.companions.filter((c) => c.position?.distanceTo?.(q.position) < 2.5).map((c) => c.name);
    const placed = q.smokePlaced ? `last placed in ${q.smokePlaced.doing} at y ${f2(q.smokePlaced.y)}${q.smokePlaced.over.length ? `, overlapping ${q.smokePlaced.over.join(' and ')}` : ''}` : 'not placed in the play part';
    return `at ${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)} over ground ${f2(g.world.groundHeightAt(p.x, p.z))}, velocity ${f2(v.x)}, ${f2(v.y)}, ${f2(v.z)}, spin ${f2(w.x)}, ${f2(w.y)}, ${f2(w.z)}, ${b.isSleeping() ? 'asleep' : 'awake'}, parked ${!!q.physics.parked}, ${placed}; on it ${[q.driver, q.rider, q.passenger].filter(Boolean).map((c) => c.name ?? 'you').join(', ') || 'nobody'}; near ${[...near, ...girls].join(', ') || 'nothing'}`;
  };
  const state = (u) => `riding ${g.player.isRiding}, a part held ${!!g.bench.held}, a job on ${hand.active ? `${hand.hand.job.kind} on ${hand.unitNow?.id}` : 'nothing'}, ${u ? `the ${u.label} ${u.engine.state}${u.engine.isRunning ? ' running' : ''} at ${u.quad.speed.toFixed(2)} m/s, ${about(u)}` : 'no vehicle'}`;
  for (const t of tries) {
    await getOff();
    window.smokeDoing = `a job by hand ${t.where}, set up`;
    const why = await t.setUp();
    if (why) {
      problems.push(`jobs by hand ${t.where}: ${why}`);
      continue;
    }
    window.smokeDoing = `a job by hand ${t.where}, starting`; // what is built in play is put down to it (builtInPlay.mjs, #1787)
    const said = t.start();
    await sleep(wait + 500);
    if (!hand.active) {
      problems.push(`jobs by hand ${t.where}: nothing started, or it stopped (${said}; ${state(g.units.find((x) => x.model === 'farm300'))}; the last toast "${g.hud.toastEl?.textContent ?? ''}")`);
      continue;
    }
    // Stood beside it looking at the step's part, so the cutaway fades what is in the way and its see-through copies are drawn: where the
    // scenes left you it fades nothing as often as not, and a run passed or failed on that by chance (#2185, as #2128 found for a speck).
    // From each of eight sides in turn, as what is in the way differs from each.
    const key = hand.hand?.act?.on;
    const at = hand.unit.quad.position;
    let faded = 0;
    for (let i = 0; i < 8 && hand.active; i++) {
      const a = (i / 8) * Math.PI * 2;
      run(`tp me ${(at.x + Math.sin(a) * 1.8).toFixed(2)} ${(at.z + Math.cos(a) * 1.8).toFixed(2)} 0`);
      await sleep(100);
      hand.debugAim(key);
      await sleep(400);
      faded += hand.faded.size;
    }
    if (!faded) problems.push(`jobs by hand ${t.where}: the cutaway faded nothing from any side of the ${hand.unit.label}, looking at its ${key}`);
    // The workshop's sounds (#2191), live and silent: the step now done as its own sound, then every one of them by name, a hold's played
    // through its window and a pour's to its line, so a fault in their code shows here rather than at the bench.
    window.smokeDoing = `a job by hand ${t.where}, its sounds`;
    run('byhand next');
    for (const name of Object.keys(hand.sounds.params).filter((k) => k !== 'volume' && k !== 'refDistance')) run(`byhand sound ${name}`);
    await sleep(2000);
    window.smokeDoing = `a job by hand ${t.where}, ending`;
    hand.stop();
    await sleep(wait + 500);
    if (hand.active) problems.push(`jobs by hand ${t.where}: still on after it was stopped`);
    else ran++;
  }
  g.console.host.runScene('end', g.console.shell);
  return { ran, listed: tries.length, problems, said };
}

/**
 * The post's call (#122) brought to its word at the barn door: Bev parked at the barn and Jess by the door, which a short run never reaches by chance,
 * so the word, Bev's lines and the joke run. Returns { ran, listed, problems }.
 */
export async function postCall({ wait }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
  const problems = [];
  let ran = 0;
  try {
    const h = g.trafficHost;
    if (h.traffic.visit && !h.traffic.visit.done) await sleep(wait);
    h.traffic.visit = null; // whoever was visiting: the post now
    if (!h.debugVisit('post', undefined, { parked: true })) throw new Error('the post would not come');
    const jess = g.companions.find((c) => c.character.id === 'jess');
    if (jess) {
      const said = g.console.shell.run('tp jess to barndoor');
      if (said?.ok === false) throw new Error(`tp jess to barndoor: ${said.text}`);
      g.settleGirl(jess);
    }
    await sleep(wait);
    h.wordAtDoor(h.places.door);
    ran++;
    await sleep(wait);
  } catch (e) {
    problems.push(`the post's call threw: ${e.message}`);
  }
  return { ran, listed: 1, problems };
}
