// Jess's dares (#1890, from game.ts): what can be dared on this farm, what the chooser reads to offer one (dares.js), the debug panel's and
// console's dare, and what each step of one does: Jess says it, cheers or teases, and Amy says what she thinks or is worried after a tumble.
// The per-frame part is daresFeature.ts; the game keeps a one-line method for each of these, as the chooser, the panel, the console and the
// feature call them there. Tested on a stand-in game in tests/girlsActs.test.js.

import { createRandom } from '../core/random.ts';
import { DARE_KINDS } from './dares.ts';
import { fieldOf, girlOf, type ActGirl } from './actsGame.ts';

/** A step of a dare (dares.js). */
export interface DareEvent { type: string, girl: string, kind?: string, fell?: boolean }

/** What these acts read of the game. */
export interface DareGame {
  seed: number;
  world: { layout: { jumpRamp?: unknown } };
  fence?: { fence?: unknown } | null;
  units: { model: string }[];
  player: { position: { x: number, z: number } };
  companions: ActGirl[];
  dares: {
    active: unknown,
    p: { favourWin: number, favourAmy: number },
    describe(): string,
    begin(id: string, kind: string): DareEvent | null,
    cancel(): void,
  };
  hud: { toast(text: string, seconds?: number): void };
  favour: { add(id: string, n: number): void };
  achievements: { note(id: string): void };
}

/** Which dare the panel's picks when none is named: a stream of the game's seed for each game (it was Math.random in game.ts). */
const picking = new WeakMap<object, () => number>();
const pickRandom = (game: DareGame): (() => number) => {
  let r = picking.get(game);
  if (!r) picking.set(game, (r = createRandom(game.seed ^ 0xda2e)));
  return r;
};

/** The words for a dare of this kind ("jump the ramp"), or its name if it has none. */
const dareLabel = (kind: string): string => fieldOf(DARE_KINDS, kind, 'label') ?? kind;

/** The dares that could be done now on this farm: the ramp, the ford and (if there is one) the fence, and the bank if there is a mini moto. */
export function dareKinds(game: DareGame): string[] {
  const L = game.world.layout;
  const kinds = [];
  if (L.jumpRamp) kinds.push('ramp');
  kinds.push('ford');
  if (game.fence?.fence) kinds.push('fence');
  if (game.units.some((u) => u.model === 'tz65')) kinds.push('bank');
  return kinds;
}

/** What the dares need to know (dares.js): the kinds there are, and each girl's freedom, distance from you and liking for them. */
export function daresContext(game: DareGame): object {
  const p = game.player.position;
  return {
    kinds: dareKinds(game),
    girls: game.companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      distance: Math.hypot(c.root.position.x - p.x, c.root.position.z - p.z),
      weight: c.params.dareWeight ?? 0,
    })),
  };
}

/** The debug panel's and console's dare: she dares you to `kind` (any of the four if left out). */
export function startDare(game: DareGame, id: string, kind?: string): void {
  const c = girlOf(game.companions, id);
  if (game.dares.active) return game.hud.toast(`${game.dares.describe()}`);
  const kinds = dareKinds(game);
  const k = kind ?? kinds[Math.floor(pickRandom(game)() * kinds.length)];
  if (!kinds.includes(k)) return game.hud.toast(`There is nothing to ${dareLabel(k)} on this farm`);
  if (!c) return game.hud.toast(`There is no girl called ${id}`);
  const a = c.availability({ asked: true });
  if (!a.free) return game.hud.toast(`${c.name} is busy (${a.why})`);
  c.interrupt();
  handleDare(game, game.dares.begin(id, k));
}

/** Acts on a dare (npc/dares.ts): Jess says it, cheers or teases; Amy says what she thinks, or is worried after a tumble. */
export function handleDare(game: DareGame, e: DareEvent | null): void {
  if (!e) return;
  const jess = girlOf(game.companions, e.girl);
  const friend = game.companions.find((o) => o.character.id !== e.girl);
  if (!jess) return game.dares.cancel();
  const Kind = e.kind ? e.kind[0].toUpperCase() + e.kind.slice(1) : '';
  const you = game.player.position;
  const near = (c: ActGirl | undefined): c is ActGirl =>
    !!c && !!c.availability().canRemark && Math.hypot(c.root.position.x - you.x, c.root.position.z - you.z) < 40;
  if (e.type === 'dared') {
    jess.voice.say(`dare${Kind}`, { force: true, urgent: true });
    game.hud.toast(`${jess.name} dares you to ${dareLabel(e.kind ?? '')}`, 4);
  } else if (e.type === 'done') {
    jess.voice.say('dareWon', { force: true });
    game.favour.add(e.girl, game.dares.p.favourWin);
    if (friend) game.favour.add(friend.character.id, game.dares.p.favourAmy);
    game.achievements.note(`dare${Kind}`);
    if (e.fell && near(friend)) friend.voice.say('dareFell', { force: true });
    else if (near(friend)) friend.voice.say(`dareAmy${Kind}`, { chance: 0.9 });
  } else if (e.type === 'chicken') {
    jess.voice.say('dareChicken', { force: true });
  } else if (e.type === 'fell' && near(friend)) {
    friend.voice.say('dareFell', { force: true });
  }
}
