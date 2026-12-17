// What the girls say about a pond frozen over (#248): pondFrozen, said by whoever is stood about near you when you come by a pond with ice on
// it (game.js, updateWeather). Merged into the main line sets last (voiceLines.js, jessLines.js), so the banks before them stay as they are.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_POND_ICE_LINES = {
  pondFrozen: line(300, [
    'The pond has frozen over. Do not even think about driving on it.',
    'Look, the pond is iced right over. It will not hold a quad, whatever Jess says.',
    'The ice on the pond is thin at the edges. Keep off it.',
  ]),
};

export const JESS_POND_ICE_LINES = {
  pondFrozen: [
    "The pond's frozen! Bet it holds a quad. Go on, try it.",
    "Ooh, ice! Let's go skidding on the pond.",
    "It's frozen solid. Probably. Only one way to find out.",
  ],
};
