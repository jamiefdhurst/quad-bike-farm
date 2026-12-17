// What the girls say when you go to switch on a vehicle with no key in it (workshop/keyBoard.ts, #210): where it is, from who had it last.
// Merged at the end of the main line sets (voiceLines.js, jessLines.js), so the banks before them stay as they are.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_KEY_LINES = {
  keyOnBoard: line(30, ['The key will be on the board in the barn. That is where keys live.', 'It is on its hook in the barn, where it should be.', 'Have you looked on the board by the barn doors?']),
  keyFriendHadIt: line(30, ['Jess had it last. Where did she get off?', 'Ask Jess. She was the last one on it.']),
  keyPocketed: line(30, ['Jess has it. Jess! Pockets!', 'I bet it is in Jess\'s pocket. She always does this.', 'Ask Jess for it. She has that look.']),
  keyYouHadIt: line(30, ['You had it last. Where did you get off?', 'You were the last one on it. Think back.', 'Do not look at me. You had it.']),
  keyIHadIt: line(30, ['Oh no. I had it last. I think I dropped it when I got off.', 'That was me, sorry. It will be in the grass where I left it.']),
  keyNoIdea: line(30, ['No idea who had it last. Try the board, and then the grass.', 'Somebody has lost it. Have a look where it was last parked.']),
};

export const JESS_KEY_LINES = {
  keyOnBoard: ['It is on the board, genius. In the barn.', 'Try the board by the doors. Where keys go.'],
  keyFriendHadIt: ['Amy had it last. Miss Organised lost a key!', 'Amy was on it last. Not me, for once.'],
  keyYouHadIt: ['You had it last! Do not blame me.', 'You were on it. Check your pockets. Or the grass.'],
  keyIHadIt: ['Oops. That was me. It is in the grass somewhere.', 'I might have dropped it when I got off. Might.'],
  keyPocketed: ['Oh. Is this it? It was in my pocket. Ask nicely.', 'I might have it. You will have to ask me for it.'],
  keyNoIdea: ['No idea. Not me. Probably not me.', 'Someone lost it. Look in the grass.'],
};
