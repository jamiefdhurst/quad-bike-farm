// The console tree's branches for the rabbits and pheasants, the barn cat and the farm dog. A file for each area (#1886); gameTree.js puts
// them together.

import { group } from '../shell.js';
import { ro, flag, text } from './values.js';
import { debugCat, debugDog } from '../../world/animalsSetUp.ts';

/** @param {import('../gameTree.js').TreeContext} ctx */
export function animalsBranches({ g }) {
  const wildlife = group(() => ({
    rabbits: ro(() => g.rabbits.rabbits.filter((r) => r.mode !== 'down').length, '', 'rabbits above ground (the rest are in the hedge)'),
    caught: ro(() => g.rabbits.rabbits.filter((r) => r.mode === 'caught').length, '', 'rabbits frozen in a headlight'),
    pheasants: text(() => g.pheasants.birds.map((b) => b.mode).join(', ') || 'none', 'each pheasant: hidden, fly or gone'),
    flush: flag(() => false, (v) => v && g.farmBirdsHost.flushPheasant(), 'set to true: the nearest pheasant bursts out as if you had come up to it'),
  }), 'rabbits and pheasants');
  const cat = group(() => ({
    mode: text(() => `${g.cat.mode}${g.cat.perchId != null ? ` on ${g.cat.perchId}` : ''}`, 'what the cat is doing (sit, walk, seek, sleep, flee, hide, greeted, curl...) and what it is on'),
    purring: ro(() => (g.cat.purring ? 1 : 0), '', 'whether the cat is purring'),
    call: flag(() => false, (v) => v && debugCat(g, 'call'), 'set to true: the cat is put down a few metres in front of you'),
    shoo: flag(() => false, (v) => v && debugCat(g, 'shoo'), 'set to true: shoo the cat as if you had pressed E at it'),
    perch: flag(() => false, (v) => v && debugCat(g, 'perch'), 'set to true: warm the nearest open vehicle and put the cat asleep on it'),
    shelter: flag(() => g.catForceShelter, (v) => debugCat(g, 'shelter', v), 'keep the cat in the barn whatever the weather'),
  }), 'the barn cat');
  const dog = group(() => ({
    mode: text(() => `${g.dog.mode}${g.dog.riding ? ` on ${g.dog.rackId}` : ''}${g.dog.target ? ` after ${g.dog.target}` : ''}`, 'what the dog is doing (idle, wander, sniff, follow, seek, hop, ride, down, chase, nip, dodge) and what she is on or after'),
    call: flag(() => false, (v) => v && debugDog(g, 'call'), 'set to true: the dog is put down a few metres in front of you'),
    ride: flag(() => g.dog.riding, (v) => (v ? debugDog(g, 'ride') : debugDog(g, 'down')), 'true: put the dog on the rear rack of the quad you are on; false: get her down'),
    chase: flag(() => false, (v) => v && debugDog(g, 'chase'), 'set to true: the dog goes after the nearest moving vehicle'),
    bark: flag(() => false, (v) => v && debugDog(g, 'bark'), 'set to true: the dog barks'),
  }), 'the farm dog');

  return { wildlife, cat, dog };
}
