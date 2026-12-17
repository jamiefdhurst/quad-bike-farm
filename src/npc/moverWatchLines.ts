// What the girls say watching the vehicle mover (moverWatch.js), once they are stood clear of the trailer:
//   moverNew    a vehicle you bought coming off, and she's pleased with it
//   moverDoubt  a vehicle you bought coming off, and she's doubtful of it
//   moverFond   one you sold going up, and she's fond of it (she rode it a fair while, or it was hers)
//   moverGlad   one you sold going up, and she's glad to see it go
// Neither names the vehicle (the lines are recorded, so they cannot carry a name), and they only ever call you "you". Merged last into the
// main line sets (voiceLines.js, jessLines.js), so the banks before them stay as they are.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_MOVER_WATCH_LINES = {
  moverNew: line(30, ['Oh, that does look smart coming down off there.', 'It is nicer than it sounded on the card, I will give you that.', 'Look at it. That was money well spent, I think.']),
  moverDoubt: line(30, ['Hm. It looked better on the card on the board.', 'I am not sure about the tyres on that. We will see.', 'Well, it is here now. I hope it is as good as they said.']),
  moverFond: line(30, ['I will miss that one. It never let me down.', 'Look after it, whoever gets it next.', 'It feels wrong, watching it go up there.']),
  moverGlad: line(30, ['Good riddance. I never got on with that one.', 'One less thing to keep running. I shall not miss it.', 'Off it goes. More room in the yard, at least.']),
};

export const JESS_MOVER_WATCH_LINES = {
  moverNew: ['Yes! Look at it! Bagsy first go!', 'Ooh, it is shiny. Get it down, get it down!', 'That is ours now? Brilliant.'],
  moverDoubt: ['Is that it? It sounded bigger on the card.', 'Hm. It is a bit scruffy, is it not?', 'I hope you did not pay much for that.'],
  moverFond: ['Bye bye! I am going to miss you, you know.', 'Aw, I had some proper laughs on that one.', 'Do not cry. I am not crying. You are crying.'],
  moverGlad: ['Ha, see you never! Take it away.', 'Good. That one was rubbish anyway.', 'Off you go, then. Do not come back.'],
};
