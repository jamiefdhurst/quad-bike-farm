// What Amy says when she dips the tank of a quad whose fuel gauge she knows is wrong, before she rides it (game.js amyDipsTank).
// tankDipLow: the stick is down in the reserve, tankDipLies: the gauge is well off but there is enough, tankDipFine: the gauge was right
// after all. Jess never dips a tank: she rocks the quad on its wheels and listens to the fuel slosh (#224, items/toolsHost.ts jessRocks), and
// can only tell plenty from next to nothing. Merged into the main line sets (voiceLines.js, jessLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_TANK_DIP_LINES = {
  tankDipLow: line(20, ['I dipped the tank. The gauge says plenty and there is hardly any in there. Fill it before we go.', 'That gauge is no use. The stick is nearly dry.', 'Do not believe the gauge. I dipped it and it is almost empty.']),
  tankDipLies: line(20, ['I dipped the tank. The gauge is wrong again, but there is enough for now.', 'Gauge says one thing, the stick says another. There is enough, though.', 'I checked it with the stick. Never mind the gauge.']),
  tankDipFine: line(20, ['I dipped the tank. The gauge is about right this time.', 'The stick agrees with the gauge. Fair enough.']),
};

// tankSloshLow: hardly a slosh, tankSloshPlenty: a good slosh. She says it as she sets off, rocking it on her seat.
export const JESS_TANK_SLOSH_LINES = {
  tankSloshLow: line(30, ['Hear that? Nothing. It is running on fumes.', 'Barely a slosh. We need petrol.', 'That sounds empty. I am not pushing it home again.']),
  tankSloshPlenty: line(30, ['Listen. Slosh slosh. Loads in there.', 'Sounds full enough to me.', 'Plenty in it. I can hear it.']),
};

/** Only Jess says these (Amy dips it with the stick). */
export const JESS_ONLY_TANK_SLOSH_SITUATIONS = Object.keys(JESS_TANK_SLOSH_LINES);
