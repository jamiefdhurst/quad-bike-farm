// The console tree's branches for you: where you are, waving, your helmet and goggles, the mud on your view and the sound. A file for each
// area (#1886); gameTree.ts puts them together.

import { group, type GroupNode } from '../shell.ts';
import { lensCoverage, type Lens } from '../../effects/lensMud.ts';
import { debugLens } from '../../vehicle/glass.ts';
import { describeRoadUnder, type RoadUnderGame } from '../../world/roads.ts';
import { DEG, num, ro, flag, text } from './values.ts';
import type { TreeContext } from './context.ts';

/** The game as your branches read it. */
export interface YouTreeGame extends RoadUnderGame {
  player: RoadUnderGame['player'] & { pitch: number, flying?: boolean };
  setFlying(on: boolean): unknown;
  riddenUnit: (NonNullable<RoadUnderGame['riddenUnit']> & { id: string }) | null | undefined;
  mindsHost: { callThem(): unknown };
  waveAtGirls(): unknown;
  headgear: { you: { helmet: boolean, goggles: boolean } };
  toggleYourGear(what: string): unknown;
  lens: Lens;
  lensParams: { guard: number };
  audioHub: { params: { muted: boolean } };
}

type YouBranches = { player: GroupNode, waving: GroupNode, kit: GroupNode, lens: GroupNode, audio: GroupNode };

export function youBranches({ g, where }: Pick<TreeContext<YouTreeGame>, 'g' | 'where'>): YouBranches {
  const player = group(() => ({
    ...where('me'),
    road: text(() => describeRoadUnder(g), 'the road under you (or the quad you ride): which one, its surface and how far from its middle (world/roads.ts)'),
    pitch: num(() => g.player.pitch * DEG, (v) => (g.player.pitch = v / DEG), -88, 88, '°', 'up is positive'),
    flying: flag(() => !!g.player.flying, (v) => g.setFlying(v), 'free-fly: no gravity, no walls'),
    riding: text(() => (g.riddenUnit ? g.riddenUnit.id : 'on foot')),
    call: flag(() => false, (v) => v && g.mindsHost.callThem(), 'set to true: whistle for the girls, as Call them on your wheel does: those who can walk to you come, those further off say where they are'),
  }), 'you');
  const waving = group(() => ({
    wave: flag(() => false, (v) => v && g.waveAtGirls(), 'set to true: wave as if you had pressed [6]'),
  }), 'waving at the girls (key 6)');
  const kit = group(() => ({
    helmet: flag(() => g.headgear.you.helmet, (v) => v !== g.headgear.you.helmet && g.toggleYourGear('you'), 'your helmet is on'),
    goggles: flag(() => g.headgear.you.goggles, (v) => v !== g.headgear.you.goggles && g.toggleYourGear('goggles'), 'your goggles are on (they keep most of the mud off your view)'),
  }), 'your helmet and goggles from the hooks in the barn');
  const lens = group(() => ({
    covered: ro(() => lensCoverage(g.lens), '', 'how much of your view has mud or drops on it, 0 to 1'),
    guard: num(() => g.lensParams.guard, (v) => (g.lensParams.guard = v), 0, 1, '', 'how much is kept off the lens (your goggles raise it while they are on)'),
    splat: flag(() => false, (v) => v && debugLens(g, 'splat'), 'set to true: three splats of mud on the lens'),
    wipe: flag(() => false, (v) => v && debugLens(g, 'wipe'), 'set to true: wipe it (the first smears, the second clears)'),
    clear: flag(() => false, (v) => v && debugLens(g, 'clear'), 'set to true: clean it off'),
  }), 'the mud on your view on an open vehicle');
  const audio = group(() => ({ sound: flag(() => !g.audioHub.params.muted, (v) => (g.audioHub.params.muted = !v), 'all game sound') }));

  return { player, waving, kit, lens, audio };
}
