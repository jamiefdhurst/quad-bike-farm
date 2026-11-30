// The wipers, the fuel tap and the hazards on the vehicles the girls drive, in the running game: what is going on round each vehicle goes to
// its `GirlHands` (girlControls.js, pure and tested), and what that says to press and say is done here. game.js builds this and calls
// update() inside the frame guard.

import { GirlHands } from './girlControls.js';
import { onTarmac } from './tarmac.js';

export class GirlControlsHost {
  constructor(game) {
    this.g = game;
  }

  /**
   * Wipers on in rain or mist and off when she parks, Amy's tap off when she parks and to reserve when it runs low, and the hazards when she
   * is stuck or stopped in the road. Only what a girl did is undone, never what you did.
   */
  update(dt) {
    const g = this.g;
    const ridden = g.riddenUnit;
    const road = g.world.roads?.road('farm') ? g.world.roads : null;
    const you = g.player.position;
    for (const u of g.units) {
      const q = u.quad;
      if (!q.wipers && !q.signals && (!q.fuel || q.fuel.params.noTap)) continue;
      const hands = (q.girlHands ??= new GirlHands());
      const on = g.companions.filter((c) => c.quad === q);
      const driver = on.find((c) => c.fsm.is('driving'));
      const stuck = on.find((c) => c.stranded);
      const drive = driver?.drive;
      const covered = !!g.world.covered?.(q.position.x, q.position.z);
      const out = hands.update(dt, {
        ridden: u === ridden,
        driver: driver?.character.id ?? null,
        forgets: driver?.params.wipersForget ?? 0,
        tidy: driver?.params.tapTidy ?? 0,
        rain: covered ? 0 : g.weather.rain,
        misted: u.cabMist?.grid.cover ?? 0,
        wipers: q.wipers ? { setting: q.wipers.setting, speeds: q.wipers.speeds } : null,
        fuel: q.fuel ?? null,
        running: u.engine.isRunning,
        aboard: !!(q.rider || q.passenger || q.backRider) || on.some((c) => c.fsm.is('seated', 'mounting', 'driving')),
        keepTap: g.workLight.job?.vehicle === u.id,
        signals: q.signals?.mode ?? null,
        stranded: stuck ? stuck.stranded.kind : null,
        onRoad: !!road && onTarmac(road, q.position.x, q.position.z),
        stopping: !drive || !!drive.park || drive.phase === 'stop' || drive.phase === 'done',
        speed: Math.abs(q.speed),
        youDist: Math.hypot(you.x - q.position.x, you.z - q.position.z),
      });
      if (out.wipers) q.wipers.set(out.wipers);
      if (out.tap) q.fuel.tap = out.tap;
      if (out.signals) q.signals.set(out.signals);
      for (const s of out.say) g.companions.find((c) => c.character.id === s.girl)?.voice.say(s.line);
    }
  }
}
