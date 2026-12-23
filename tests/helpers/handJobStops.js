// The jobs by hand a player can't finish (#2125): each job the bench's menu starts by hand and each the open toolbox offers, on every
// vehicle, played by the stand-in (playByHand.js) from the first step to done, and where it stops, the step and why, as the test prints
// it. Every entry is a fault in the game with an open issue to put it right. The list only shrinks: the test fails a job that stops and
// isn't on it, and a job on it that now finishes, so whoever puts one right takes its line off.
//
// Keyed "<vehicle> <job>": the bench's job by its kind ("farm300 plug"), the toolbox's by its id with "yard" before it
// ("farm300 yard plugChange"). Each says its step, its cause (the tool can't be got, no look reaches the part, the part isn't on the
// model, no part offers the step, the step never ends, it stopped, it threw) and why. The test holds the key and the cause; the why is
// what it printed when it was listed.

/** @type {Record<string, { step: string, cause: string, why: string }>} */
export const HAND_JOB_STOPS = {
  'farm300 yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the cylinder head lands on "Work on the plug cap"' },
  'bruin yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the cylinder head lands on "Work on the plug cap"' },
  'hornet yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the head nuts lands on "Work on the plug cap"' },
  'rb300 yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the cylinder head lands on "Work on the plug cap"' },
  'adder yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the head nuts lands on "Work on the plug cap"' },
  'asp yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the head nuts lands on "Work on the plug cap"' },
  'ursa yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the cylinder head lands on "Work on the plug cap"' },
  'rusty yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the cylinder head lands on "Service it (running rough, roughness 0.48 (0.40 of it wear, which a service clears))"' },
  'tz65 yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the head nuts lands on "Work on the plug cap"' },
  'plover yard strip': { step: 'the start', cause: 'no look reaches the part', why: 'a look at the head nuts lands on "Work on the plug cap"' },
};
