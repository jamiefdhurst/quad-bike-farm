// The girls' talk about the quads (#1890, from game.ts's updateQuadTalk): Jess naming one and Amy refusing to use the name (quadNames.js), whose
// quad is whose (ownership.js), caring for her own (quadCare.js) and placing a quad out of sight by its sound (earing.js). The names, the
// claims and the care stay on the game, as the panel and the console read them; the hearing is the feature's own. Tested on a stand-in game in
// tests/talkFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { Hearing, EAR_PARAM_RANGES } from './earing.ts';
import { quadKey } from './quadNames.ts';
import { girlOf, isUnit, type Later, type TalkGirl, type TalkUnit } from './talkGame.ts';

interface QuadEvent { type: string, girl: string, by?: string, spec: string, sound?: string }
interface QuadTalkGame {
  companions: TalkGirl[];
  favour: { add(id: string, by: number): void };
  girlUnits: TalkUnit[];
  later: Later;
  ownership: {
    p: { teaseChance: number };
    claims: Record<string, string>;
    update(dt: number, ctx: object): QuadEvent[];
    ownerOf(id: string): string | null | undefined;
  };
  player: { isRiding: boolean, position: { x: number, z: number } };
  quadCare: {
    update(dt: number, ctx: object): QuadEvent[];
    thrashFavour(girl: string): number;
    washFavour(girl: string, dt: number): number;
    wash(girl: string, dt: number): boolean;
    stopWash(): void;
  };
  quadNames: {
    p: { nameRange: number };
    update(dt: number, ctx: object): { specId: string, nick: string } | null;
  };
  seed: number;
  /** the quad you are washing with the hose this frame, or null; set first in a frame, so it is not asked for at setup */
  washing?: TalkUnit | null;
  noteFriction(kind: string, by?: string): void;
  quadUser(u: TalkUnit, ridden: TalkUnit | null): string | null;
}
const isQuadTalkGame = (g: object): g is QuadTalkGame =>
  ['companions', 'favour', 'girlUnits', 'later', 'ownership', 'player', 'quadCare', 'quadNames', 'seed', 'noteFriction', 'quadUser'].every((n) => n in g);

export class QuadTalk {
  game: QuadTalkGame;
  hearing: Hearing;
  /** whether Jess teases after an upset, from the day's seed (it was Math.random in game.ts) */
  random: () => number;

  constructor(game: QuadTalkGame) {
    this.game = game;
    this.hearing = new Hearing();
    this.random = createRandom(game.seed ^ 0x7a1c);
  }

  update(dt: number, ridden: TalkUnit | null): void {
    const game = this.game;
    const { companions, ownership, quadCare, quadNames, later } = game;
    const pos = game.player.position;
    const girls = companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().canRemark }));
    const quads = game.girlUnits.map((u) => {
      const user = game.quadUser(u, ridden);
      const q = u.quad;
      return { id: u.id, x: q.position.x, z: q.position.z, user, driver: user, running: q.engine.isRunning, speed: q.speed, throttle: q.throttle, temperature: q.engine.temperature, wear: q.engine.wear };
    });
    const careQuads = game.girlUnits.map((u, i) => ({
      ...quads[i],
      revs: u.quad.engine.rpm / u.quad.engine.params.redlineRpm,
      fuel: u.quad.fuel.litres / u.quad.fuel.params.tankCapacity,
    }));
    const byId = (id: string): TalkGirl | undefined => girlOf(companions, id);

    // Jess names a quad, and Amy won't use it.
    const jess = girls.find((g) => g.id === 'jess');
    if (jess) {
      const near = [...quads].sort((a, b) => Math.hypot(a.x - jess.x, a.z - jess.z) - Math.hypot(b.x - jess.x, b.z - jess.z)).map((q) => q.id);
      const named = quadNames.update(dt, { jessFree: jess.free, youNear: Math.hypot(pos.x - jess.x, pos.z - jess.z) < quadNames.p.nameRange, candidates: near });
      if (named) {
        byId('jess')?.voice.say(quadKey('nameQuad', named.specId, named.nick), { force: true });
        const amy = girls.find((g) => g.id === 'amy');
        if (amy && Math.hypot(amy.x - jess.x, amy.z - jess.z) < 15) later.add(3.5, () => byId('amy')?.voice.say('nameAmy', { force: true }));
      }
    }
    // Amy slips: Jess pounces.
    const amyGirl = byId('amy');
    if (amyGirl?.voice.slipped) {
      amyGirl.voice.slipped = false;
      later.add(2.5, () => byId('jess')?.voice.say('nameCaved', { force: true }));
    }

    // Whose is whose.
    for (const e of ownership.update(dt, { you: { x: pos.x, z: pos.z, onFoot: !game.player.isRiding }, girls, quads })) {
      if (e.type === 'upset') game.noteFriction('borrow', e.by);
      if (e.type === 'claim') byId(e.girl)?.voice.sayQuad('claim', e.spec, { urgent: true });
      else if (byId(e.girl)?.voice.say(`ownerUpset_${e.by}`, { force: true }) && e.by === 'jess' && this.random() < ownership.p.teaseChance) {
        later.add(3.5, () => byId('jess')?.voice.say('borrowTease', { force: true }));
      }
    }

    // Caring for her quad: running it dry or thrashing it, and a wash (quadCare.js).
    const owners = Object.fromEntries(Object.entries(ownership.claims).map(([girl, spec]) => [spec, girl]));
    for (const e of quadCare.update(dt, { girls, owners, quads: careQuads })) {
      const kind = e.type === 'dry' ? 'quadDry' : 'quadThrashed';
      if (byId(e.girl)?.voice.sayQuad(kind, e.spec, { urgent: true }) && e.by === 'you' && e.type === 'thrashed') {
        game.favour.add(e.girl, quadCare.thrashFavour(e.girl));
      }
    }
    const washing = game.washing;
    const washed = washing && ownership.ownerOf(washing.id);
    const washer = washed ? byId(washed) : undefined;
    if (washing && washed && washer) {
      game.favour.add(washed, quadCare.washFavour(washed, dt));
      if (quadCare.wash(washed, dt)) washer.voice.sayQuad('quadProud', washing.id, { urgent: true });
    } else quadCare.stopWash();

    // Hearing a quad out of sight.
    for (const e of this.hearing.update(dt, { girls, quads })) {
      const sound = e.sound ?? '';
      byId(e.girl)?.voice.sayQuad(`ear${sound[0].toUpperCase()}${sound.slice(1)}`, e.spec, { urgent: true });
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const quadTalkFeature = defineFeature({
  name: 'updateQuadTalk',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'favour', 'girlUnits', 'later', 'noteFriction', 'ownership', 'player', 'quadCare', 'quadNames', 'quadUser', 'seed', 'washing'],
  setup: (game) => {
    if (!isQuadTalkGame(game)) throw new Error('updateQuadTalk needs the girls, their quads and what they think of them');
    return new QuadTalk(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsMoving, 'Hearing a quad', host.hearing.p, EAR_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
