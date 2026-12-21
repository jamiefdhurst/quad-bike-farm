import { dungareesSuite } from './helpers/outfitGarments.js';

// Part of the outfit tests, split between files that run side by side (#2008): the tests are in the helper, and this file runs
// the dungarees not coming through a jumper over them, on Jess.
dungareesSuite({ through: [['jess'], []] });
