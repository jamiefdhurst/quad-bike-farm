// The jobs by hand a player can't finish (#2125): each job the bench's menu starts by hand and each the open toolbox offers, on every
// vehicle, played by the stand-in (playByHand.js) from the first step to done, and where it stops, the step and why, as the test prints
// it. Every entry is a fault in the game with an open issue to put it right. The list only shrinks: the test fails a job that stops and
// isn't on it, and a job on it that now finishes, so whoever puts one right takes its line off.
//
// Keyed "<vehicle> <job>": the bench's job by its kind ("farm300 plug"), the toolbox's by its id with "yard" before it
// ("farm300 yard plugChange", and "yard battery:in" or "yard silencer:on" for the other way round). Each says its step, its cause (the
// tool can't be got, no look reaches the part, the part isn't on the model, no part offers the step, the step never ends, it stopped, it
// threw) and why. The test holds the key and the cause; the why is what it printed when it was listed.

/** @type {Record<string, { step: string, cause: string, why: string }>} */
export const HAND_JOB_STOPS = {
  't185 yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'tz65 yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'shepherd yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'clipper yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'plover yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'tor yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'finch yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
  'griffin yard silencer:on': { step: 'the start', cause: 'no part offers the step', why: 'no part offers "Put the silencer back on"' },
};
