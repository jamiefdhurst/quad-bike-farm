// Round the back of the barn, and her quad (#1890, from game.js): what the romance reads (romance.js), an invitation and a lapsed one, her
// getting on her favourite quad to wait, her wheel's yes or not now, and the scene starting and ending (tryst.js). The per-frame part is
// romanceFeature.ts; the game keeps a one-line method for each of these, as the chooser, the wheel and the feature call them there. Tested
// on a stand-in game in tests/girlsActs.test.js.

import { createRandom } from '../core/random.ts';
import { Tryst, type DEFAULT_ROMANCE_PARAMS } from './romance.js';
import { girlOf, type ActGirl, type ActQuad, type ActUnit, type Later, type WheelOption } from './actsGame.ts';

/** What these acts read of the game. */
export interface RomanceGame {
  seed: number;
  companions: ActGirl[];
  girlUnits: ActUnit[];
  player: { position: ActQuad['position'], isRiding: boolean, moveEnabled: boolean, lookEnabled: boolean };
  menu: { isOpen: boolean };
  race: { active: unknown };
  drag: { active: unknown };
  recalling: unknown;
  tryst: { scene: object, girl: ActGirl } | null;
  favour: { scores: Record<string, number>, mood(id: string): string, add(id: string, n: number): void, lock(id: string, score: number): void };
  fallingOut: { active: boolean };
  romance: {
    p: typeof DEFAULT_ROMANCE_PARAMS,
    pendingFor(id: string): { kind: string } | null,
    cancel(id: string): void,
    decline(id: string): void,
    accept(id: string): void,
    complete(id: string): { type: string },
  };
  hud: { toast(text: string, seconds?: number): void, setFade(f: number): void };
  later: Later;
  herOn(q: ActQuad): ActGirl | null;
  onHerQuad(c: ActGirl): boolean;
  closeMenu(): void;
}

/** Whether the friend teases after a scene: a stream of the game's seed for each game (it was Math.random in game.js). */
const teasing = new WeakMap<object, () => number>();
const teaseRandom = (game: RomanceGame): (() => number) => {
  let r = teasing.get(game);
  if (!r) teasing.set(game, (r = createRandom(game.seed ^ 0x7ea5e)));
  return r;
};

/** The quad she likes best, if it is one she could be sat on the back of right now with nobody else on it. */
export function romanceQuad(game: RomanceGame, c: ActGirl): ActUnit | null {
  const unit = game.girlUnits.find((u) => u.id === c.voice.favourite);
  const q = unit?.quad;
  if (!unit || !q || !q.hasPillion || q.isTipped || q.rider || q.driver || q.passenger || q.isGhostRiding || q.speed > 0.5) return null;
  if (game.herOn(q) || !c.canRidePillion(q)) return null;
  return unit;
}

/** What the romance needs to know (npc/romance.js): how each girl rates you, whether she's free and near, and whether you are. */
export function romanceContext(game: RomanceGame): object {
  const you = game.player.position;
  const youFree = !game.player.isRiding && !game.menu.isOpen && !game.race.active && !game.drag.active && !game.recalling && !game.tryst;
  const girls = game.companions.map((c) => {
    const id = c.character.id;
    return {
      id,
      score: game.favour.scores[id],
      favoured: game.favour.mood(id) === 'favoured',
      free: c.availability().free,
      distance: c.root.position.distanceTo(you),
      fallenOut: game.fallingOut.active,
      quadOk: !!romanceQuad(game, c),
    };
  });
  return { girls, youFree };
}

/** An invitation, or one lapsing (romance.js). */
export interface RomanceEvent { type: string, girl: string, kind: string }

/** What an invitation or a lapsed one does: she says so, and for the quad one goes to sit on it. */
export function handleRomanceEvent(game: RomanceGame, e: RomanceEvent): boolean {
  const c = girlOf(game.companions, e.girl);
  if (!c) return false;
  if (e.type === 'invite') {
    const unit = e.kind === 'quad' ? romanceQuad(game, c) : null;
    if (e.kind === 'quad' && !unit) {
      game.romance.cancel(e.girl);
      return false;
    }
    c.voice.say(e.kind === 'quad' ? 'inviteQuad' : 'inviteBarn', { force: true });
    if (unit) romanceGetOnQuad(game, c, unit, 3);
    game.hud.toast(`${c.name} wants a word: talk to her`, 3);
  } else if (e.type === 'lapsed') {
    c.voice.say('inviteLapsed', { force: true });
    if (e.kind === 'quad' && c.fsm.is('seated', 'mounting')) c.requestStandBeside();
  }
  return true;
}

/** She starts her favourite quad first if it isn't running (trying again if it won't catch), then gets on the back of it. */
export function romanceGetOnQuad(game: RomanceGame, c: ActGirl, unit: ActUnit, tries: number): void {
  const q = unit.quad;
  if (q.engine.isRunning) return c.requestMount(q);
  c.requestStart(q, {
    settleAt: game.romance.p.settleAt,
    then: (ran) => {
      if (!game.romance.pendingFor(c.character.id)) return; // it lapsed or you said no while she was at it
      if (!romanceQuad(game, c)) return game.romance.cancel(c.character.id); // you got on it, or it's gone over
      if (ran) c.requestMount(q);
      else if (tries > 1) romanceGetOnQuad(game, c, unit, tries - 1);
      else game.romance.cancel(c.character.id);
    },
  });
}

/** Her wheel options while she's asked: yes, or not now. */
export function romanceWheelOptions(game: RomanceGame, c: ActGirl): WheelOption[] {
  const id = c.character.id;
  const ask = game.romance.pendingFor(id);
  if (!ask || game.tryst) return [];
  const no = {
    label: 'Not now',
    run: () => {
      game.romance.decline(id);
      c.voice.say('inviteDeclined', { force: true });
      if (ask.kind === 'quad' && c.fsm.is('seated', 'mounting')) c.requestStandBeside();
    },
  };
  if (ask.kind === 'barn') return [{ label: 'Go round the back of the barn', run: () => startTryst(game, c, 'barn') }, no];
  return game.onHerQuad(c) ? [{ label: 'Stand next to her on the quad', run: () => startTryst(game, c, 'quad') }, no] : [no];
}

/** You said yes: the scene starts, and you stand still for it. */
export function startTryst(game: RomanceGame, c: ActGirl, kind: string): void {
  if (kind === 'barn' && !c.fsm.is('idle')) return game.hud.toast(`${c.name} is busy`, 1.6);
  game.closeMenu();
  game.romance.accept(c.character.id);
  game.tryst = { scene: new Tryst(c.character.id, kind, game.romance.p), girl: c };
  game.player.moveEnabled = false;
  game.player.lookEnabled = false;
}

/** The scene is over: you can move again, she likes you a little more, and her friend sulks if you're locked in or may tease if not. */
export function endTryst(game: RomanceGame, c: ActGirl, kind: string): void {
  const id = c.character.id;
  game.tryst = null;
  game.hud.setFade(0);
  game.player.moveEnabled = true;
  game.player.lookEnabled = true;
  const friend = game.companions.find((o) => o !== c);
  const result = game.romance.complete(id);
  game.favour.add(id, 2);
  if (result.type === 'lockedIn') {
    game.favour.lock(id, game.romance.p.lockScore);
    if (friend) game.later.add(6, () => friend.voice.say('sulkLockedOut', { force: true }));
  } else if (friend && teaseRandom(game)() < 0.6) game.later.add(8, () => friend.voice.say('teaseRomance', { force: true }));
  if (kind === 'quad') c.requestStandBeside();
}
