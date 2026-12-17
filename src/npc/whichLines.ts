// Which of two the same she means (#1342). A recorded line names a model ("the Bruin", "the tractor"), so when the farm has two of it she says
// a few words straight after it to say which: whichOld for the first, whichNew for the one that came after (vehicle/unitIds.ts, whichOfTwo;
// said by companionVoice.whichOf). Merged into the main line sets last (voiceLines.js, jessLines.js), so the banks before them stay as they are.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_WHICH_LINES = {
  whichOld: line(0, ['The old one, I mean.', 'The first one, not the new one.', 'Our old one.']),
  whichNew: line(0, ['The newer one, I mean.', 'The new one, not the old one.', 'The one that came last.']),
};

export const JESS_WHICH_LINES = {
  whichOld: ['The old one. Obviously.', 'The old one, not the new one.', 'The proper old one.'],
  whichNew: ['The new one, keep up.', 'The newer one, not the old one.', 'The shiny one.'],
};
