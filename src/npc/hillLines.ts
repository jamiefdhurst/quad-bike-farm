// The hill through the south gate (world/hill.js): pulling up at the foot of it when you ride on up, at the wood's gate and at the pit's top (Amy won't, and won't let Jess), and
// on the back with you on a steep slope, and your brakes fading on the way down. Merged into the main line sets (voiceLines.js, jessLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[], shout = false) => ({ cooldown, lines, shout });

export const AMY_HILL_LINES = {
  hillWait: line(60, ['I am not taking it up there. I will wait here.', 'No. Not up that. I will be right here when you have finished.', 'That is far too steep for me. I am staying at the bottom.'], true),
  // The same, at Hollow Wood's gate and at the top of the gravel pit, where "at the bottom" was wrong (Jamie, walking the Old Pit, #1202).
  woodWait: line(60, ['I am not taking it in among those trees. I will wait here.', 'No. Not through there. I will be right here by the gate.', 'Too many trees for me. I am staying at the gate.'], true),
  pitWait: line(60, ['I am not taking it down there. I will wait up here.', 'No. Not down that. I will be right here at the top when you have finished.', 'That is far too steep for me. I am staying at the top.'], true),
  brakesFading: line(30, ['Your brakes are going, I can smell them. Get it in first and let the engine hold us back!', 'Stop riding the brake down here. Low gear, and let the engine do it.', 'They are fading, you know. Take your foot off and use a lower gear, or we will not stop at the bottom.']),
  hillSteep: line(20, ['Lean uphill! Lean uphill!', 'This is too steep. Go straight up it, not across!', 'If we go over, I am never getting on with you again.']),
};

export const JESS_HILL_LINES = {
  hillWait: ["Amy would kill me if I took it up there. Go on then, I'll wait.", "I want to come up! Amy says I'm not allowed. I'm waiting here.", "Fine. I'll sit at the bottom like a good girl. Amy's rules."],
  woodWait: ["Amy would kill me if I took it in there. Go on then, I'll wait by the gate.", "I want to come in! Amy says I'm not allowed. I'm waiting here.", "Fine. I'll sit by the gate like a good girl. Amy's rules."],
  pitWait: ["Amy would kill me if I took it down there. Go on then, I'll wait up here.", "I want to come down! Amy says I'm not allowed. I'm waiting at the top.", "Fine. I'll sit up here like a good girl. Amy's rules."],
  brakesFading: ["Something's cooking and it's your brakes! Get it in a low gear, ease off!", "Your brakes stink! Use the engine, a lower gear, go on!", "I can smell the brakes. Amy's always on at me to use first on a hill, so do it!"],
  hillSteep: ["Woah! We're going over! Lean, lean!", 'This is mental. Keep going, keep going!', "Don't you dare tip us. Amy would never let me hear the end of it."],
};
