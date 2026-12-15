// The girls tidying up after you, in the running game (#517 moved it out of game.js): what is out of place and left, who is free to see to it, and
// walking her there to shut the gate, carry the can home, hang the helmet on its hooks or put a tool back (npc/tidyUp.js decides; this does it).
// game.js builds this as `this.tidyUpHost` and calls update() inside the frame guard.

import { defineFeature } from '../core/feature.js';

export class TidyUpHost {
  constructor(game) {
    this.g = game;
  }

  /** What is out of place and left (npc/tidyUp.js): a gate open with nobody near, a can away from where it lives, a helmet on the ground. */
  things() {
    const out = this.g.trafficHost.leftOpenGates().map((gt) => ({ id: `gate:${gt.id}`, kind: 'gate', x: gt.x, z: gt.z }));
    for (const [key, home] of Object.entries(this.g.canHomes)) {
      const can = this.g[key];
      if (can.held || can.carried || can.model.parent !== this.g.scene || this.g.rackLoads.onRack(can)) continue;
      const at = can.model.position;
      if (this.g.tidyUp.canOutOfPlace(at, home)) out.push({ id: `can:${key}`, kind: 'can', x: at.x, z: at.z });
    }
    for (const c of this.g.companions) {
      const h = this.g.headgear.girl(c.character.id);
      if (h.place === 'ground') out.push({ id: `helmet:${c.character.id}`, kind: 'helmet', x: h.x, z: h.z });
    }
    out.push(...this.g.toolBoard.tidyThings()); // a tool left lying (#517)
    return out;
  }

  context() {
    return { girls: this.g.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, weight: c.params.tidyUpWeight ?? 0 })) };
  }

  update(dt) {
    this.g.tidyUp.update(dt, this.things());
    if (this.g.helmetCarried && !this.g.tidyUp.job) this.dropHelmet(); // she was called away with it in her hand
    if (this.g.toolBoard.carrying && !this.g.tidyUp.job) this.g.toolBoard.dropCarried(); // and so with a tool
  }

  /** The helmet she picked up goes back down where she stands (she couldn't get it to the hooks). */
  dropHelmet() {
    const { owner, by } = this.g.helmetCarried;
    this.g.helmetCarried = null;
    const at = this.g.companions.find((o) => o.character.id === by)?.root.position;
    if (at) this.g.headgear.leave(owner, 'ground', { x: at.x, z: at.z });
    this.g.helmetSeen[owner] = undefined;
  }

  /** She goes and puts it right: shuts the gate, carries the can home, or takes the helmet to the hooks (a choice she made, or the debug panel's). */
  handle(e) {
    if (!e) return;
    const c = this.g.companions.find((o) => o.character.id === e.girl);
    const m = this.g.tidyUp;
    const t = m.out.get(e.thing);
    if (!c || !t) return m.cancel();
    const here = c.root.position;
    const d = Math.hypot(here.x - t.x, here.z - t.z) || 1;
    const stand = (gap) => ({ x: t.x + ((here.x - t.x) / d) * gap, z: t.z + ((here.z - t.z) / d) * gap });
    const line = { gate: 'tidyGate', can: 'tidyCan', helmet: 'tidyHelmet' }[e.kind]; // a tool she puts back without a word (#517)
    if (line) c.voice.say(line, { urgent: true, force: true });
    const sec = (s) => s * 1000;
    if (e.kind === 'gate') {
      const gate = this.g.trafficHost.gate(e.thing.slice(5));
      const act = () => {
        if (gate.isOpen && gate.set(false, this.g.trafficHost.blockers().filter((b) => Math.hypot(b.x - c.root.position.x, b.z - c.root.position.z) > 0.01)).ok && gate.id === 'grid') {
          this.g.trafficHost.minder.taken();
        }
        setTimeout(() => m.finished(), sec(1.2));
      };
      if (!c.sneakTo(stand(this.g.trafficHost.gateStand), act, m.p.jobTimeout - 5)) m.cancel();
    } else if (e.kind === 'can') {
      const key = e.thing.slice(4);
      const can = this.g[key];
      const home = this.g.canHomes[key];
      const act = () => {
        if (can.held || can.carried || can.model.parent !== this.g.scene || !this.g.carryThing(c, can, 'can', { x: home.x, z: home.z, yaw: home.yaw }, () => m.finished())) m.cancel();
      };
      if (!c.sneakTo(stand(0.9), act, m.p.jobTimeout - 5)) m.cancel();
    } else if (e.kind === 'tool') {
      this.g.toolBoard.tidy(c, e.thing, (ok) => (ok ? m.finished() : m.cancel())); // back on its outline, or in the toolbox (workshop/toolBoard.js)
    } else {
      const owner = e.thing.slice(7);
      const hooks = this.g.world.layout.helmetHooks;
      const toHooks = () => {
        const go = c.sneakTo(hooks.stand, () => {
          this.g.helmetCarried = null;
          this.g.headgear.leave(owner, 'rack');
          this.g.helmetSeen[owner] = undefined;
          this.g.helmetHooks.show(this.g.headgear.onHooks());
          m.finished();
        }, m.p.jobTimeout - 5, { via: hooks.door.in, out: hooks.door.out });
        if (!go) this.dropHelmet();
      };
      const act = () => {
        if (this.g.headgear.girl(owner).place !== 'ground') return m.cancel();
        this.g.helmetCarried = { owner, by: e.girl };
        this.g.helmetView.setLoose(owner, null);
        setTimeout(toHooks, sec(0.8));
      };
      if (!c.sneakTo(stand(0.7), act, m.p.jobTimeout - 5)) m.cancel();
    }
  }
}

// On the feature list (src/features.js, #1885): Amy going to shut a gate, put a can back, hang up a helmet or put a tool back.
export const tidyUpFeature = defineFeature({
  name: 'updateTidyUp',
  stage: 'world, weather and effects: tidy-up',
  needs: [
    'canHomes', 'carryThing', 'companions', 'headgear', 'helmetCarried', 'helmetHooks', 'helmetSeen', 'helmetView', 'rackLoads', 'scene',
    'tidyUp', 'toolBoard', 'trafficHost', 'world',
  ],
  field: 'tidyUpHost',
  setup: (game) => new TidyUpHost(game),
  update: (host, frame) => host.update(frame.dt),
});
