// What the girls say while you work at the barn bench (workshop/bench.ts): benchStart (you begin a job),
// benchStep (a step done), benchFlaw (a slip), benchDone (a job done right) and benchBotched (done, but
// not well), and what she makes of a part you hold up to look at (workshop/heldPart.ts): plugHealthy / plugRich / plugLean / plugOily /
// plugWorn, filterClean / filterDusty / filterCaked, pistonLight / pistonDeep / pistonSeized and chainSnug / chainLoose / chainSlack /
// chainDrooping (Amy is mostly right, Jess often isn't). Amy helps and corrects; Jess heckles. Merged into the main line sets (voiceLines.js,
// jessLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

/** What the bench says for each moment (companionVoice.onBench), with the chance a girl says it. */
const BENCH_SITUATIONS: Record<string, [string, number]> = { start: ['benchStart', 0.6], step: ['benchStep', 0.12], flaw: ['benchFlaw', 0.8], done: ['benchDone', 0.7], botched: ['benchBotched', 0.8], catalogue: ['boreCatalogue', 0.9], boreDone: ['boreDone', 1], snorkelDone: ['snorkelDone', 1], snorkelBotched: ['snorkelBotched', 1], snowBladeDone: ['snowBladeDone', 1], snowBladeBotched: ['snowBladeBotched', 1], boreBotched: ['boreBotched', 1], serviceDue: ['serviceDue', 0.9], serviceDone: ['serviceDone', 1], tarp: ['rustyTarp', 0.95], runs: ['rustyRuns', 1] };

/** The jobs with lines of their own (#251): a job begun, a step done, a slip, and done right, in place of the bench's general ones. */
export const JOB_BENCH_LINES = {
  cable: { jobStart: 'cableStart', step: 'cableStep', flaw: 'cableFlaw', done: 'cableDone' },
  newBelt: { jobStart: 'beltStart', step: 'beltStep', flaw: 'beltFlaw', done: 'beltDone' },
};

/** [situation, chance] for a moment at the bench, the job's own line first; null if there is nothing to say ('jobStart' is only ever a job's own). */
export function benchSituation(kind: string, job: string | null = null): [string, number] | null {
  const jobs: Record<string, Record<string, string> | undefined> = JOB_BENCH_LINES;
  const situations: Record<string, [string, number] | undefined> = BENCH_SITUATIONS;
  const own = job === null ? undefined : jobs[job]?.[kind];
  const base = situations[kind === 'jobStart' ? 'start' : kind];
  if (own) {
    if (!base) throw new TypeError(`benchSituation: no bench moment for ${kind}`);
    return [own, base[1]];
  }
  return kind === 'jobStart' ? null : base ?? null;
}

export const AMY_BENCH_LINES = {
  benchStart: line(40, ["Right, let's have a proper look at it. I'll hold the torch.", 'Good idea. Spanners are in the red box.', 'Take your time. It is better done slowly.']),
  benchStep: line(25, ["Go steady with that one.", 'That is it. Nearly there.', 'Keep it level, or you will spill something.', 'The spanner with the red handle is the right one.']),
  benchFlaw: line(20, ['That did not feel right. It wants to be snug, not tight.', 'Oh, you let go too soon. That will not hold.', 'Careful. You will strip the thread.', 'Hmm. I think that needs doing again.']),
  benchDone: line(40, ['That is much better. Well done.', 'Spotless. You can start it now.', 'That is a proper job. I am impressed.']),
  benchBotched: line(40, ['It will do, but I would not trust it.', 'I think you will be back at that bench soon.', 'It is not quite right, is it? Never mind.']),
  boreCatalogue: line(60, ['Is that the big-bore catalogue open on the bench again? Jess, it is not happening.', 'Somebody has left a catalogue open on the bench. I wonder who.', 'That kit costs more than the quad is worth. Do not let Jess see you looking at it.']),
  boreDone: line(30, ['It will pull properly now, but it will run hotter and wear faster. Keep an eye on the gauge.', 'That is a proper job. Do not thrash it, and run it a little richer.', 'It is fitted. It will want a bigger jet now, and it will not last as long.']),
  boreBotched: line(30, ['The head is not even. It will not pull like it should.', 'You have fitted it, but I do not trust that head. You will want to do it again.']),
  snorkelDone: line(30, ['Well, you are dressed for the ford now. Keep it sensible in the deep bit, though.', 'That looks the part. It will take the stream, but do not hit the deep water flat out.', 'Lovely. The air comes in over the roof now, so the ford is nothing to it.']),
  snorkelBotched: line(30, ['One of those joints is not sealed. It will sip water in the deep bit.', 'You have fitted it, but I would do the clamps again before you try the stream.']),
  snowBladeDone: line(30, ['That is on properly. Let it right down before you push, and go steady, or you will lift the front.', 'Good. Now we can clear the yard without a shovel.']),
  snowBladeBotched: line(30, ['That angle pin is loose. It will rattle about all day, so do the nut up again when you get a minute.']),
  plugHealthy: line(20, ['That is a lovely plug. Nice and tan, so it has been running right.', 'Tan and dry. Nothing wrong with that one.']),
  plugRich: line(20, ['Black and sooty. It has been running too rich.', 'That is soot. Too much choke, or the mixture is too rich.']),
  plugLean: line(20, ['White like that means it has been running lean. That can burn a hole in a piston.', 'Look at the white on it. Too lean, and that gets hot.']),
  plugOily: line(20, ['Wet and oily. That two-stroke is tired, or it has had too much oil.', 'Oil all over the thread. It is wearing, that one.']),
  benchGirlGo: line(60, ['Right, I am going to give the quad in the bay a proper going over.', 'That one in the bay wants looking at. I will do it.', 'I will have a go at that one on the bench.']),
  benchGirlStart: line(40, ['Toolbox, check. Let us see what is wrong with it.', 'Right. Slowly and properly.']),
  benchGirlSlip: line(20, ['Oh, that did not go right.', 'Hmm. That is not how it should feel.', 'Blast. I let it slip.']),
  benchGirlStep: line(25, ['Nearly there.', 'That is that bit done.', 'Good. Next.']),
  benchAskSpanner: line(15, ['Can you pass me the ten millimetre? The one with the red handle.', 'Spanner, please. The ten.', 'Pass me the ten mil, would you?']),
  benchAskTorch: line(15, ['Can you hold the torch for me? I cannot see a thing.', 'Hold the torch there, please. A bit lower.', 'Torch, please. Over my shoulder.']),
  benchThanks: line(15, ['Thanks. Perfect.', 'Cheers. That is the one.', 'Lovely. That is better.']),
  benchThanksLate: line(15, ['Thanks. Eventually.', 'There you are. I was about to go myself.']),
  benchMissed: line(20, ['Never mind. I will get it myself.', 'Fine, I will fetch it.', 'No? Right, I will go and find it.']),
  benchGirlDone: line(40, ['There. That is done, and done properly.', 'All sorted. I will write it up.', 'That is a good job, even if I say so myself.']),
  benchGirlBotched: line(40, ['That is done, but I am not happy with it. I will want another look.', 'It will do for now. Not my best.']),
  benchHandOver: line(40, ['I have got that wrong. Can you finish it? Please?', 'Your turn. I have made a mess of it.']),
  benchNag: line(60, ['You are going to finish that for me, are you?', 'Still waiting on you with the quad in the bay.']),
  benchGaveUp: line(60, ['Fine, I will leave it, then.', 'Never mind. It can wait.']),
  benchFinished: line(40, ['Thank you. Much better than I managed.', 'That looks right. I knew you could do it.']),
  // At the compressor or the parts washer on her own (npc/girlShed.ts, #328).
  shedCompressorGo: line(60, ['Those tyres have gone soft overnight. I will put some air in them.', 'I am just going to set the tyre pressures on that one.']),
  shedWasherGo: line(60, ['That wants a proper clean in the parts washer. Leave it with me.', 'I will give that a soak in the washer.']),
  shedGirlDone: line(40, ['There. Done properly, and I will write it in the book.', 'That is a lot better. It is in the logbook.']),
  shedGirlBotched: line(40, ['Hmm. It is not quite right. I will put it in the book so I remember.', 'It will do, but I was not happy with that last bit.']),
  serviceDue: line(90, ['That one is well past its service, you know. Plug, filter, oil, the lot.', 'I have got it in the book as due. Shall we do it properly today?', 'It has run a lot since the last time anyone had a spanner on it. A full service would not hurt.']),
  serviceDone: line(40, ['There. Ticked off in the logbook, and you can hear the difference.', 'Full service, all done right. I will write it up.', 'That is a proper day at the bench. It runs like a different quad.']),
  plugWorn: line(20, ['Tan is fine, but the electrode is worn right down. It has done a lot of hours.', 'It has been running well enough, but the engine is getting old.']),
  filterClean: line(20, ['You can see the light through that. It is clean enough to go back in.', 'Hardly any muck on it. It has been looked after.']),
  filterDusty: line(20, ['A bit dusty. Knock it out and it will breathe again.', 'That has had a few muddy days. It wants a clean, nothing more.']),
  filterCaked: line(20, ['That is caked solid. No wonder it has been running rich and smoky.', 'Look at that. It cannot breathe through all that mud.']),
  pistonLight: line(20, ['Just a few bright marks on the skirt. It was caught in time.', 'That is only scuffed. A new piston and rings and it will be fine.']),
  pistonDeep: line(20, ['Deep scores down one side. It has been run lean or short of oil.', 'The rings are stuck in their grooves. That got very hot.']),
  pistonSeized: line(20, ['It has welded itself to the barrel. That is a proper seizure.', 'Look at the aluminium smeared down it. It ran with no oil at all.']),
  chainSnug: line(20, ['That is about right. A finger of play, no more.', 'Hardly any slack in it. It just wants oiling.']),
  chainLoose: line(20, ['A bit loose. Take the slack up before it starts to slap.', 'It has stretched a little. Draw the axle back a touch.']),
  chainSlack: line(20, ['Look how it sags. That will jump the sprocket on a hill.', 'That is very slack. It will be wearing the sprockets out.']),
  chainDrooping: line(20, ['It is nearly off the sprocket. It is a wonder it still drove.', 'That has stretched badly. Adjust it now, and keep an eye on it.']),
  cableStart: line(30, ['Undo it at the lever first, then hold the outer up so the oil runs down it.', 'Good. Oil it properly this time, not just a squirt on the end.']),
  cableStep: line(25, ['Keep dripping. It wants to come out of the bottom.', 'Open it and let go. It should snap shut on its own.']),
  cableFlaw: line(20, ['That is not through yet. It will still drag.', 'You have flooded it. It will pick up every bit of grit on the lane.', 'It wants a little free play, or it will hold the revs up.']),
  cableDone: line(30, ['Listen to that. It snaps shut every time now.', 'That is a proper job. It will not hang open on you any more.']),
  beltStart: line(30, ['Mind your fingers in the pulleys. Cover off first.', 'Is there a belt on the shelf? Good. Let us have the old one out.']),
  beltStep: line(25, ['Look at the shine on that old one. It has been slipping for ages.', 'Ease it on. Do not force it over the edge of the pulley.']),
  beltFlaw: line(20, ['Those cover bolts want doing up evenly, or it will rattle.', 'Careful. You will strip the thread in that casing.']),
  beltDone: line(30, ['New belt. It will pull up the hill without slipping now.', 'That is a proper job. No more whining when you open it up.']),
};

export const JESS_BENCH_LINES = {
  benchStart: ['Ooh, are we doing engines? Can I hit something?', 'Go on then, show us what you can do.'],
  benchStep: ['Is that how it goes? Looks wrong.', 'Faster, I am getting old here.', 'Give it a good thump.'],
  benchFlaw: ['Ha! You have broken it.', "That's not meant to go like that.", 'Oops.'],
  benchDone: ['Look at you, a proper grease monkey.', 'Can I start it? Please?'],
  benchBotched: ["I'm not getting on that.", "Bit of tape and it'll be fine."],
  boreCatalogue: ['Ooh, you have seen my catalogue. Big-bore kit, page twelve. Just saying.', 'I left it open on purpose. Look at the power figures.', 'One day, that yellow is getting the big kit. One day.'],
  boreDone: ['It is done! It is fitted! Can I ride it? Can I? Please?', 'Oh, it sounds angry now. I love it.', 'Told you. Page twelve. Best thing in the catalogue.'],
  boreBotched: ['It will be fine. A bit of wobble is character.', 'It is a bit off, is it? Still faster than before.'],
  serviceDue: ['Ooh, is it service day? I will fetch the tea.', 'It sounds like a bag of spanners. Even I can tell.'],
  serviceDone: ['Is that it? It sounds exactly the same to me.', 'Smooth! Can I have a go? Please?'],
  snorkelDone: ['Look at you, all dressed for the ford!', 'Ooh, a snorkel. Can we go and splash about in the stream now?', 'It looks ridiculous. I love it.'],
  snorkelBotched: ['It will be fine. A bit of water is character.', 'Is that bit meant to wobble? Never mind, let us find the stream.'],
  snowBladeDone: ['A snow blade! Can I drive it? I will only push one snowman over.', 'Brilliant. It looks like a little gritter.'],
  snowBladeBotched: ['It rattles a bit. That just means it is working.'],
  plugHealthy: ["Perfect. Boring, but perfect.", 'Looks fine to me. Brown is good.'],
  plugRich: ['Black! It is flooded, definitely.', 'Ooh, sooty. Somebody left the choke on.'],
  plugLean: ['White. That is boiling hot, that is.', 'It has gone white. Too much air, I reckon.'],
  plugOily: ['Eurgh, oily. Needs a new engine.', 'That is greasy. Too much oil, I bet.'],
  benchGirlGo: ['Ooh, a quad on the bench. I am having a go at that.', 'Move over, I am doing the spanners.'],
  benchGirlStart: ['How hard can it be?', 'Right. Hit it until it works.'],
  benchGirlSlip: ['Oh. That was not meant to do that.', 'Oops. That has gone sideways.', 'Ha. Broke it a bit.'],
  benchGirlStep: ['Easy.', 'Look at me go.'],
  benchAskSpanner: ['Pass me the ten, would you?'],
  benchAskTorch: ['Hold the torch, would you?'],
  benchThanks: ['Ta.', 'Cheers, you.'],
  benchThanksLate: ['Took you long enough.'],
  benchMissed: ['Fine, I will get it myself.'],
  benchGirlDone: ['Done. Told you I could.', 'Look at that. Professional.'],
  benchGirlBotched: ['It is fine. Probably.', 'Good enough.'],
  benchHandOver: ['I have broken it. Can you finish it? Please? You are better at this.', 'Right. I am bored of this one. You do the rest.', 'It has gone a bit wrong. Your go.'],
  benchNag: ['Are you going to finish my job or not?', 'It is still sat there, you know.'],
  benchGaveUp: ['Fine. Leave it.', 'Whatever. I will do it another day.'],
  benchFinished: ['See, I knew you would sort it. I did the hard bit.', 'Brilliant. I did most of that.'],
  shedCompressorGo: ['I love the compressor. I am blowing up those tyres.', 'Tyres look a bit flat. Watch this.'],
  shedWasherGo: ['Bagsy the parts washer. It is like a bath for bits.', 'I am going to dunk that in the washer.'],
  shedGirlDone: ['Done. That was easy.', 'Sorted. Amy can write that one down.'],
  shedGirlBotched: ['It is fine. I think.', 'Close enough. Do not tell Amy.'],
  plugWorn: ['The little bit has gone all stumpy.', 'That plug has seen better days.'],
  filterClean: ['Looks new. Did you just buy it?', 'Clean. Boring.'],
  filterDusty: ['A bit grubby. Give it a good bang on the bench.', 'Dusty. That is from the track, that is.'],
  filterCaked: ['Eurgh, it is all mud. Who rode that through the ford?', 'That is not a filter, that is a brick.'],
  pistonLight: ['A couple of scratches. Put it back in, it is fine.', 'That is barely marked. Fuss about nothing.'],
  pistonDeep: ['Ooh, that is scratched to bits. Was that me?', 'That has had a hard life. Not my fault.'],
  pistonSeized: ['Is it meant to be stuck like that?', 'That is melted. Definitely not my fault.'],
  chainSnug: ['That is fine. Tight as anything.', 'Looks all right to me.'],
  chainLoose: ['It wobbles a bit. Is that bad?', 'A bit floppy. Just oil it.'],
  chainSlack: ['That is like a skipping rope.', 'Ha, it is all saggy. Like your jumper.'],
  chainDrooping: ['That is hanging off! How did we even get here on it?', 'It is basically a necklace now.'],
  cableStart: ['Oil? Just squirt it at the handlebars, that is what I do.', 'Ooh, can I do the twisty bit after?'],
  cableStep: ['Is it meant to drip on the floor like that?', 'Twist it! Go on, twist it!'],
  cableFlaw: ['That is still sticky. I can tell from here.', 'Ha. Oil everywhere.'],
  cableDone: ['Ooh, it snaps back now. That is going to be fast.', 'Right, so I do not have to wiggle it any more?'],
  beltStart: ['Is the belt the rubber band thing? I love the rubber band thing.', 'New belt! Does that mean it goes faster?'],
  beltStep: ['That old one is all shiny. Like a liquorice bootlace.', 'Stretch it on. Like putting a sock on.'],
  beltFlaw: ['Is that bolt meant to be wonky?', 'Oops. That cover does not look on properly.'],
  beltDone: ['New belt! Can I try it up the big hill?', 'Does it go faster now? It sounds like it goes faster.'],
};
