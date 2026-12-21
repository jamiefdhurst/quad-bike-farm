import { dungareesSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the dungarees' cut, clasps, buttons, strap let down and mud, and their bib over her polo.
dungareesSuite({ basics: true, looks: [0] });
