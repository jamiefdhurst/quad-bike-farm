// What Amy says seeing a cracked plastic held with cable ties (bodgeWatch.js): bodgeSeen. Jess doesn't mind them. Merged into the main
// line set (voiceLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_BODGE_LINES = {
  bodgeSeen: line(120, [
    'Cable ties holding the plastic together. I can see them from here.',
    'Every time I look at that crack I want to cry a little.',
    'That is not a repair. That is a cry for help with cable ties.',
    'You know cable ties are not meant to hold a quad together.',
    'I still cannot believe you fixed that with cable ties.',
    'It looks like it has been in a fight. And lost.',
  ]),
};
