// What the smoke test does with the game once it is up (#767): every girl action for each girl who can do it, every vehicle verb, E on every prompt
// that offers an action, a ride on every vehicle and every scene. Each is read from the game's own list (`girlActions(game).all`, `VEHICLE_VERBS`,
// `game.interaction.items`, `game.units`, `SCENES`), so a new one is covered with nothing added here, and each stage reports how many it ran so a list
// that came back empty fails (smoke.mjs). A throw in anything done is caught and returned as a problem naming it: the frame guard would only see what
// throws on a frame.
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

/** Whether a vehicle verb has a vehicle to be done on: some are for one kind (`rackcan` a quad with a rack, `backcan` a Land Rover). Every verb is done on every kind. */
export const VERB_WAIT_MS = 40;
export const ACTION_WAIT_MS = 60;
export const RIDE_MS = 1500;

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
      item.interact();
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
  const unit = g.units.find((u) => u.model === 'hornet' && !u.delivering) ?? g.sellable().find((x) => !x.why)?.unit;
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
      await smokeWait(wait / 1000);
      ran++;
    } catch (e) {
      problems.push(`delivering a ${model} threw: ${e.message}`);
    }
  }
  return { ran, listed: models.length, problems };
}

/** Each vehicle mounted, started, the throttle held for a moment, and got off. Returns { ran, listed, problems }. */
export async function rideEach({ ms }) {
  const g = game;
  const sleep = (ms) => smokeWait(ms / 1000); // game time (#770)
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
  let ran = 0;
  for (const c of g.companions) g.settleGirl(c); // so none is driving off with you on the back
  for (const u of [...g.units]) {
    window.smokeDoing = `riding ${u.id}`;
    try {
      await getOff();
      const at = u.quad.position;
      if (u.quad.rider || u.quad.driver || g.companions.some((c) => c.quad === u.quad && c.fsm.is('driving', 'seated'))) continue; // someone has it
      g.player.moveTo({ x: at.x + 2, y: g.world.groundHeightAt(at.x + 2, at.z) + 0.5, z: at.z });
      g.mount(u);
      if (g.riddenUnit !== u) throw new Error(g.boardUnit ? `could not get on: still on ${stuckWhy()}` : 'could not get on');
      g.console.host.vehicleVerb(u.id, 'start');
      g.input.down.add('KeyW');
      await sleep(ms);
      g.input.down.delete('KeyW');
      await sleep(ms / 3);
      await getOff();
      ran++;
    } catch (e) {
      g.input.down.delete('KeyW');
      problems.push(`riding ${u.id} threw: ${e.message}`);
    }
  }
  await getOff();
  if (g.boardUnit) problems.push(`could not get off the last vehicle (${stuckWhy()})`);
  return { ran, listed: g.units.length, problems };
}

/** Every scene in SCENES, then `scene end`. A scene that stops at a line says so in what it returns (runScene catches), which is a problem. */
export async function runEveryScene({ wait }) {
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
  const scenes = g.console.host.scenes();
  for (const s of scenes) {
    window.smokeDoing = `scene ${s.id}`;
    await getOff();
    let out = g.console.host.runScene(s.id, g.console.shell);
    // A scene that needs a girl who is still up on something says to run it again in a few seconds: so it is, or what it shows is reached only on a run
    // where she happened to be on her feet (#2011). Not every scene tells her to get down first, so both are told here, which also has them start
    // nothing of their own for longer than the wait.
    if (/not on foot yet/.test(out.at(-1) ?? '')) {
      for (const c of g.companions) g.settleGirl(c);
      for (let i = 0; i < 80 && !g.companions.every((c) => c.fsm.is('idle', 'walking')); i++) await sleep(250);
      out = g.console.host.runScene(s.id, g.console.shell);
      if (/not on foot yet/.test(out.at(-1) ?? '')) refused.push(s.id);
    }
    if (out.failed) problems.push(`scene ${s.id}: ${out.join(' / ')}`);
    else ran++;
    await sleep(wait);
  }
  g.console.host.runScene('end', g.console.shell);
  if (refused.length) problems.push(`scenes refused twice, 20 s of game time apart, for a girl not on foot: ${refused.join(', ')}`);
  return { ran, listed: scenes.length, problems };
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
