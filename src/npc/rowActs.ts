// The girls falling out, making up and keeping each other company (#1890, from game.js): friction noted and a row or an apology raised for
// the banter (fallingOut.js), the first move towards making up with a mug of tea or her own quad (makeUp.js), the wheel's two extras while
// they're fallen out, and one going over to stand with the other or tagging along after her (pair.js). The game keeps a one-line method for
// each, as the chooser, the wheel, the panel and the console call them there. Tested on a stand-in game in tests/girlsActs.test.js.

import * as THREE from 'three';
import { carryWeight } from './carrying.ts';
import { standBy, type DEFAULT_PAIR_PARAMS } from './pair.js';
import { girlOf, type ActGirl, type ActUnit, type Later, type WheelOption } from './actsGame.ts';

/** A row starting or ending (fallingOut.js). */
export interface RowEvent { type: string, kind?: string, fault?: string | null, sorry?: string | null }

/** What these acts read of the game. */
export interface RowGame {
  companions: ActGirl[];
  girlUnits: ActUnit[];
  riddenUnit: ActUnit | null;
  fallingOut: {
    active: boolean,
    elapsed: number,
    fault: string | null,
    p: { sideFavour: number },
    add(kind: string, girl: string | null): RowEvent | null,
    wantsToTell(id: string): boolean,
    sideWith(id: string): boolean,
    nudge(id: string): RowEvent | null,
    end(): void,
  };
  fallingOutEvents: object[];
  dayEvents: { add(kind: string, o?: object): void };
  sulking: { fellOut(kind: string | undefined, fault: string | null | undefined, girls: string[]): void };
  race: { stand(): void };
  convoy: { stand(): void };
  makeUp: { cancel(id: string): void, offered(id: string): boolean };
  mugs: { make(colour: number): THREE.Object3D, remove(mug: THREE.Object3D): void };
  pair: { p: typeof DEFAULT_PAIR_PARAMS };
  favour: { add(id: string, amount: number): void };
  later: Later;
  herOn(q: ActUnit['quad']): ActGirl | null;
}

/** Something between the girls adds friction (fallingOut.js); `fault` is the girl most to blame, if she is one of them. */
export function noteFriction(game: RowGame, kind: string, fault: string | null = null): void {
  const girl = game.companions.some((c) => c.character.id === fault) ? fault : null;
  if (kind !== 'digs' && !girl) return;
  handleFallingOut(game, game.fallingOut.add(kind, girl));
}

/** They've just fallen out or made up: the row (or the apology) is raised as a moment for the banter. */
export function handleFallingOut(game: RowGame, event: RowEvent | null): void {
  if (!event) return;
  if (event.type === 'fellOut') {
    game.fallingOutEvents.push({ when: 'fellOut', edge: true, roles: { kind: event.kind, fault: event.fault } });
    game.dayEvents.add('fellOut', { cause: event.kind, fault: event.fault });
    game.sulking.fellOut(event.kind, event.fault, game.companions.map((c) => c.character.id)); // the one who came off worse may go and sulk
    game.race.stand();
    game.convoy.stand();
  } else if (event.type === 'madeUp') {
    game.fallingOutEvents.push({ when: 'madeUp', edge: true, roles: { sorry: event.sorry } });
    game.dayEvents.add('madeUp');
  }
}

/** What making up needs to know (npc/makeUp.js): how long the row has lasted, who is at fault, who is free, and whose own quad is there to give. */
export function makeUpContext(game: RowGame): object {
  const fo = game.fallingOut;
  return {
    fallenOut: fo.active,
    since: fo.elapsed,
    fault: fo.fault,
    girls: game.companions.map((c) => {
      const friend = c.others()[0];
      const unit = game.girlUnits.find((u) => u.id === c.voice.favourite);
      const q = unit?.quad;
      const spare = q && friend && !q.isTipped && !q.rider && !q.driver && !q.passenger && !q.isGhostRiding && Math.abs(q.speed) < 0.5 && friend.canDrive(q) && !friend.takenByOther(q);
      const r = c.root.position;
      return { id: c.character.id, x: r.x, z: r.z, free: c.availability().free, settled: c.availability().canRemark && c.fsm.is('idle'), quad: spare ? unit.id : null };
    }),
  };
}

/** A move towards making up, as makeUp.js picks it: who, to whom, with tea or her quad. */
export interface MakeUpEvent { girl: string, friend: string, how: string, quad?: string }

/**
 * She makes the first move (npc/makeUp.js): walks over to her friend with a mug of tea, or to offer her own quad, says so, and her
 * friend takes it (the row ends, with no apology on top) or turns her down (it carries on and she waits before trying again).
 */
export function handleMakeUp(game: RowGame, e: MakeUpEvent): void {
  const c = girlOf(game.companions, e.girl);
  const friend = girlOf(game.companions, e.friend);
  if (!c || !friend) return game.makeUp.cancel(e.girl);
  let mug: THREE.Object3D | null = null;
  const giveUp = (): void => {
    c.release('makeUp');
    game.makeUp.cancel(e.girl);
    if (mug) {
      c.endCarry();
      game.mugs.remove(mug);
    }
  };
  if (e.how === 'tea') {
    mug = game.mugs.make(e.girl === 'amy' ? 0x3a6ea5 : 0xb8322a);
    mug.position.copy(c.root.position);
    if (!c.startCarry('mug', mug, carryWeight('mug'), { inHand: true })) {
      game.mugs.remove(mug);
      mug = null;
      return giveUp();
    }
  }
  c.hold('makeUp', 'making it up with her friend');
  const at = standBy(c.root.position, friend.root.position, game.pair.p);
  const arrived = (): void => {
    c.release('makeUp');
    const gone = !game.fallingOut.active || friend.root.position.distanceTo(c.root.position) > 4;
    if (gone) return giveUp();
    c.voice.say(e.how === 'tea' ? 'makeUpTea' : 'makeUpQuad', { force: true });
    const accepted = game.makeUp.offered(e.girl);
    game.later.add(2.8, () => {
      if (!game.fallingOut.active) return;
      friend.voice.say(accepted ? 'makeUpTaken' : 'makeUpRefused', { force: true });
      if (accepted) {
        game.fallingOut.end();
        if (e.how === 'quad') {
          const unit = game.girlUnits.find((u) => u.id === e.quad);
          if (unit && friend.availability().free && friend.canDrive(unit.quad) && !game.herOn(unit.quad) && unit !== game.riddenUnit) friend.requestDrive(unit.quad);
        }
      } else game.later.add(2.5, () => c.voice.say('makeUpTurnedDown', { force: true }));
    });
    const held = mug;
    if (!held) return;
    const side = c.root.localToWorld(new THREE.Vector3(-0.35, 0, 0.3));
    if (accepted && friend.startCarry('mug', held, carryWeight('mug'), { sip: true, onSipped: () => friend.putDownCarry(side, 0, () => game.mugs.remove(held)) })) {
      c.endCarry();
      return;
    }
    c.putDownCarry(side, 0, () => game.mugs.remove(held));
  };
  if (!c.sneakTo({ x: at.x, z: at.z }, arrived, 1.2)) giveUp();
}

/** The wheel's two extras while they're fallen out and she's told you her side: take her side, or tell her to make up. */
export function fallingOutWheelOptions(game: RowGame, c: ActGirl): WheelOption[] {
  const fo = game.fallingOut;
  const id = c.character.id;
  if (!fo.active || fo.wantsToTell(id)) return [];
  const friend = game.companions.find((o) => o !== c);
  return [
    {
      label: "You're right",
      run: () => {
        if (!fo.sideWith(id)) return;
        game.favour.add(id, fo.p.sideFavour);
        if (friend) game.favour.add(friend.character.id, -fo.p.sideFavour);
        c.voice.say('sideThanks', { force: true });
      },
    },
    {
      label: 'Make it up',
      run: () => {
        const event = fo.nudge(id);
        if (event) handleFallingOut(game, event);
        else c.voice.say('nudged', { force: true });
      },
    },
  ];
}

/** What the two as a pair needs to know (npc/pair.js): where each girl is, whether she's free, settled or setting off somewhere. */
export function pairContext(game: RowGame): object {
  return {
    fallenOut: game.fallingOut.active,
    girls: game.companions.map((c) => {
      const a = c.availability();
      const leaving = c.fsm.is('walking') ? (c.intent.current?.key ?? null) : null;
      const r = c.root.position;
      return { id: c.character.id, x: r.x, z: r.z, heading: c.heading, free: a.free, settled: a.canRemark && c.fsm.is('idle'), leaving, pairWeight: c.params.pairWeight, tagWeight: c.params.tagWeight };
    }),
  };
}

/** One going to the other, as pair.js picks it. */
export interface PairEvent { type: string, girl: string, friend: string, side: string }

/** One girl goes over to stand with the other, or tags along after her (npc/pair.js; the chooser's pick, or the debug panel's). */
export function handlePairEvent(game: RowGame, e: PairEvent): void {
  const c = girlOf(game.companions, e.girl);
  const friend = girlOf(game.companions, e.friend);
  if (!c || !friend) return;
  if (e.type === 'pairUp') {
    c.standWith(friend, game.pair.p);
    c.voice.say('pairGo', { chance: 0.4 });
  } else {
    c.tagAlong(friend, e.side, game.pair.p);
    c.voice.say('tagGo', { chance: 0.6 });
  }
}

/** Whether this girl is with her friend, for the debug panel and the console. */
export function pairState(game: RowGame, id: string): string {
  const c = girlOf(game.companions, id);
  if (c?.fsm.is('walking') && c.fsm.data?.goal === 'follow') return `tagging along after ${c.fsm.data.friend?.name}`;
  if (c?.pairFacing != null) return `stood with ${c.others()[0]?.name ?? 'her friend'}`;
  return 'no';
}
