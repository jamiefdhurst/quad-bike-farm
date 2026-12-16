// What the girls say about working the controls (girlControls.js): wetBrakes (hers have gone wet after water, and she pumps them dry),
// bowlDrained (Amy opens the drain on the fuel tap's sediment bowl before she rides), tapReserve (Amy turns the tap to reserve as the tank
// runs low), hazardsOn (she has stopped in the road and put the hazards on) and screenUseless (Jess forgot the wipers and can't see).
// Jess does not drain bowls or mind the tap, and Amy never forgets the wipers, so each has only her own of those.
// Merged into the main line sets (voiceLines.js, jessLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_CONTROLS_LINES = {
  wetBrakes: line(60, ['The brakes are wet from the water. I will dab them dry.', 'That went through the brakes. Give me a moment to pump them.', 'My brakes have gone soft. I will tap them until they bite.']),
  tapReserve: line(60, ['Nearly dry. I have put the tap on reserve.', 'It is starting to cough. Tap on reserve, then we need fuel.', 'That is the last of it on the main tap. Reserve now.']),
  hazardsOn: line(60, ['Hazards on. Anyone coming round the bend will see me now.', 'I have put the hazards on while I am stuck in the road.', 'Hazards on, so nobody runs into the back of me.']),
  bowlDrained: line(40, ['There was water in the bowl on the tap. I have drained it.', 'The glass on the tap had water in. It is out now.', 'I opened the drain on the tap first. That was full of water.']),
};

export const JESS_CONTROLS_LINES = {
  wetBrakes: ['Ooh, the brakes have gone all spongy. Tap tap tap.', 'Brakes are wet. Should be fine in a bit. Probably.', 'That was the water. Hang on, pumping them.'],
  hazardsOn: ['Hazards on. Look at me, all responsible.', 'Flashy lights on. Nobody hit me, please.', 'There. Hazards. Now everyone knows I have stopped.'],
  screenUseless: ['I cannot see a thing. This screen is useless.', 'Oh, the wipers. That is why I cannot see.', 'Where is the road gone? Wipers. Wipers!'],
};

/** Lines only Jess has: Amy never forgets the wipers. */
export const JESS_ONLY_CONTROLS_SITUATIONS = ['screenUseless'];
