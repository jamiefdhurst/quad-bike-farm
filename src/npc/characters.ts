import { VOICE_LINES } from './voiceLines.ts';
import { JESS_LINES } from './jessLines.ts';
import { DEFAULT_FIGURE, FIGURES } from './figures.ts';

// The companions on the farm. They share the model, the behaviour and the voice
// code; each has her own name, look, personality (params on top of
// companionParams.js), lines and recorded voice. They don't interact with each
// other, except that each leaves alone a quad the other is busy with.

/** Shared lines with a character's own lines swapped in, situation by situation. */
export function linesFor(own: Record<string, object> = {}): Record<string, object> {
  const shared: Record<string, object> = VOICE_LINES;
  const lines = { ...shared };
  for (const [situation, list] of Object.entries(own)) {
    const base = shared[situation] ?? {};
    lines[situation] = Array.isArray(list) ? { ...base, lines: list } : { ...base, ...list };
  }
  return lines;
}

export const CHARACTERS = [
  {
    id: 'amy',
    name: 'Amy',
    age: 23, // grown women in their early twenties who work on the farm (#1626)
    mapColour: '#3a5690', // her blue polo, for her dot on the farm map
    iris: '#5f7a92', // blue-grey eyes (npc/eyes.ts)
    poloOpen: [0, 1], // buttons of her polo undone, dealt for each farm between these
    // What she wears on top, dealt each day (npc/outfits.ts): mostly her polo. She never wears a crop-top, so its share is her polo's.
    // A shirt and tie in place of any of them one day in ten, a cardigan about one cool day in eight (#868), and a rugby shirt now and
    // then, about one day in twenty (#869).
    outfitOdds: { polo: 0.55, plaid: 0.3, doublePolo: 0.15, cropTop: 0, shirtTie: 0.1, cardigan: 0.125, rugby: 0.05 },
    poppedChance: 0.1, // now and then a popped collar
    cardiganOpenChance: 0.1, // she keeps her cardigan buttoned
    cardiganButtons: [1, 2], // buttoned to the second button, or the third
    cardiganPushed: false, // its sleeves down to her wrists
    rugbyButtons: [0, 0], // her rugby shirt done up
    // What she might have in mind for the day (npc/agenda.ts): tea and tidying, the careful things.
    agendaOdds: { tea: 3, bench: 2, cones: 2, tidy: 2, landRover: 2, fire: 2, hill: 1, ramp: 0.5, race: 0.5 },
    underOpen: [0, 1], // in two polos, buttons undone on her own under the other
    shirtButtons: [0, 1], // a buttoned plaid or a loosened shirt and tie: done right up, or the top one undone
    tieLooseChance: 0.2, // a shirt and tie: mostly done right up
    ponytailChance: 0.35, // her hair tied back about one day in three (npc/ponytail.ts)
    // For the weather (npc/accessories.ts): she feels the cold, so nearly always a hat and gloves on a frosty day.
    accessoryOdds: { hat: 0.9, gloves: 0.85, sunglasses: 0.45, hairBand: 0.35, bobble: 0 },
    bottomOdds: { shorts: 0.85, jeans: 0.5, leggings: 0.25, joggers: 0.25, socks: 0.6, trainers: 0.15, dungarees: 0.08 }, // the cold one: jeans most, socks on more days than not (npc/bottoms.ts); dungarees about one day in twelve she isn't in shorts (#870)
    strapDownChance: 0, // in dungarees, both straps up (#870)
    sideOpenChance: 0, // and both sides done up
    giletOdds: { gilet: 0.45, chest: 0.3 }, // the cold one: a gilet on nearly half the cool days (npc/gilet.ts)
    overallsOdds: 1, // she pulls her boiler suit on for every job at the bench (npc/overalls.ts, #185)
    jumperTieChance: 0.5, // tidy: half the time she walks her jumper back to the rail rather than tying it round her waist (npc/jumpers.ts, #186)
    params: {
      // The taller of the two. Her figure is the default one, until the farm's save says another (figures.ts, #2302).
      height: 1.58,
      ...FIGURES.amy[DEFAULT_FIGURE],
      outfit: 'farmPolo',
      boredShowOffChance: 0.04,
      boredBuzzChance: 0.03, // sits on a rough one now and then, and never says why
      askChance: 1.3, // polite: asks rather than assumes
      askGoesAnyway: 0.2, // goes quiet and puts out a lip rather than shrugging it off
      tagWeight: 1.2, // goes along with Jess to keep an eye on her
      phoneWeight: 0.9, // her mum, the vet, the college
      phoneMoodChance: 0.35, // and it is not always good news
      phoneMoodSeconds: 360, // she stews on it
      benchWeight: 1.3, // services her own quad at the bench, and asks you for a hand
      readsManual: 1, // has the workshop manual open at the job before you ask
      shedWeight: 1.2, // sets the pressures and washes the parts at the shed kit (#328)
      shedSlip: 0.05, // and seldom lets a hold's window go wrong
      shedHaste: 1, // at her own careful pace, looking first
      helmetWeight: 2.2, // always wears hers, and is first to the hooks
      helmetLeave: 0.7, // but takes it off again when she gets off
      helmetGround: 0.1, // and puts it neatly on the seat
      helmetNags: 1, // and tells you off if you don't
      stormWont: 1, // won't get on or drive a quad in a thunderstorm, and gets off one stood still in it
      carGoWeight: 0.8, // takes her Finch down the road now and then, carefully, on her L plates
      tidyUpWeight: 1, // shuts the gate you left, puts the can back, hangs up the helmet on the floor, puts a tool back on its outline
      borrowToolWeight: 0, // never takes a tool off the board without putting it back
      tidyLoadWeight: 1, // puts the cans and the toolbox away in the back of a Tor or Crag, tidily
      generatorWeight: 1.1, // sees the barn dark and the charger waiting, and goes and starts the generator
      trailerGuideWeight: 1.2, // walks round behind a trailer you are reversing and calls the lock
      moverDoubt: 0.55, // looks a bought vehicle over as it comes off the mover's trailer, and often doubts it
      hayLoadWeight: 1, // carries the hay bales up to the trailer in a steady line, never dropping one
      hayMissChance: 0.03,
      hayCooldown: 5,
      workLightWeight: 1.2, // brings the Tor or Crag round to light what you're at in the dark, unasked
      sideSaddleChance: 0.4, // sits side-saddle on the back, ladylike
      blownNoticeAt: 0.25,
      remembers4wd: 0.65,
      puts2wdBack: 0.9, // tidy: leaves it as she found it
      signalsChance: 0.95, // and indicates for everything
      wipersForget: 0, // never drives blind
      tapTidy: 1, // and always turns the fuel tap off, and to reserve before it runs dry
      voiceHardBrakeDecel: 5.5, // notices hard braking a little sooner than Jess
      voiceHardBrakeTime: 0.3,
      towHorizon: 2.6, // brakes early and keeps her eyes on the rope
      towDistractChance: 0.004,
      radioKeen: 0.1, // would rather hear the engine: turns the radio down, then off
      reactEarsChance: 0.85, // covers her ears at revs beside her; claps a jump rather than cheering
      slipCatch: 0.8, // careful on her feet: mostly catches a slip on the ice
      reactDarkRange: 1.2, // jumpy in the dark: hears a bump from over twice as far
      reactDarkChance: 0.35,
      reactStartleChance: 0.95, // a pheasant out of the hedge makes her jump
      reactCheerChance: 0.45,
      bodgeKeen: 1, // can't walk past a cable-tied plastic without saying so
      forecastChat: 0.85, // reads the board in the barn and tells you what it says
      reactWaveChance: 0.25, // a nod and a small wave, now and then
      talkHandsChance: 0.3, // keeps her hands mostly still when she talks, and points when she means something
      photoPose: 1, // poses neatly
      photoFace: 0.12,
      photoPalm: 0.4, // and says put that away, if she is not in the mood
      reactCheerArms: 0.2,
      needColdRise: 0.032, // feels the cold sooner (needs.js)
      needSleepRise: 0.0009, // sleepy later than Jess, and says she was only resting her eyes
      dozeWeight: 0.8,
      napProne: 1.3, // drops off on a smooth ride, and says she only closed her eyes
      blinkSlow: 1.3, // her blinks take this many times as long as the average (blink.js): slower
      blinkSteady: 0.6, // and are evenly spaced, 0 to 1
      dozeMinds: 1, // and takes it badly if you wake her with a rev
    },
    lines: VOICE_LINES,
    idles: ['folded', 'clasped', 'weight'], // her ways of standing about (STANDING_IDLES in poseMoves.js): tidy and patient
    waitTastes: { wipeSeat: 2, kickTyre: 0.5, phone: 0.4 }, // how keen she is on each way of waiting that fits what's about (waiting.js): tidies the seat
    seatedIdles: ['folded', 'handsOnKnees', 'anklesCrossed', 'leanBack', 'elbowOut'], // and of sitting a while (SEATED_IDLES)
    voiceBank: 'companion-voice', // public/audio/<voiceBank>.json, recorded by tools/generate_companion_voice.py
    soundRate: 1, // her sighs and laughs, played at this speed (a shade higher pitched above 1)
  },
  {
    id: 'jess',
    name: 'Jess',
    age: 22,
    mapColour: '#8e2238', // her burgundy polo
    iris: '#7a5530', // hazel-brown eyes (npc/eyes.ts)
    poloOpen: [0, 5], // buttons of her polo undone, dealt for each farm between these: none up to all of them
    // What she wears on top, dealt each day (npc/outfits.ts); the crop-top only on a warm day, its share her polo's otherwise.
    // A shirt and tie in place of any of them one day in ten, a cardigan about one cool day in twenty-five (#868), and a rugby shirt
    // about one day in eight (#869).
    outfitOdds: { polo: 0.5, plaid: 0.3, doublePolo: 0.15, cropTop: 0.05, shirtTie: 0.1, cardigan: 0.04, rugby: 0.125 },
    cardiganOpenChance: 0.8, // mostly worn open
    cardiganButtons: [1, 2], // and buttoned, not far up
    cardiganPushed: true, // its sleeves pushed up her forearms
    rugbyButtons: [2, 2], // both of her rugby shirt's buttons undone
    // What she might have in mind for the day (npc/agenda.ts): the loud, quick things.
    agendaOdds: { ramp: 3, doughnuts: 3, race: 2, bigOne: 2, car: 2, hill: 1, landRover: 1, cones: 1, fire: 1, bench: 0.5 },
    poppedChance: 0.3, // her collar popped a good third of the time
    underOpen: [0, 4], // in two polos, buttons undone on her own under the other
    shirtButtons: [0, 7], // a buttoned plaid or a loosened shirt and tie: done right up, down to all a shirt's seven undone
    tieLooseChance: 0.8, // a shirt and tie: mostly loosened
    ponytailChance: 0.15, // her bob tied back now and then
    // For the weather (npc/accessories.ts): her hat has a bobble, and the sunglasses and a hair band come out more often.
    accessoryOdds: { hat: 0.7, gloves: 0.55, sunglasses: 0.75, hairBand: 0.6, bobble: 1 },
    bottomOdds: { shorts: 1, jeans: 0.3, leggings: 0.4, joggers: 0.3, socks: 0.45, trainers: 0.6, dungarees: 0.15 }, // shorts whenever she can, and trainers on a dry warm day she may regret (npc/bottoms.ts); dungarees about one day in seven she isn't in shorts (#870)
    strapDownChance: 0.65, // in dungarees, one strap often left down hanging behind her (#870)
    sideOpenChance: 0.5, // and a side button undone half the time
    giletOdds: { gilet: 0.3, chest: 0.35 }, // less often than Amy: she runs warm (npc/gilet.ts)
    overallsOdds: 0, // never bothers with a boiler suit, and gets grease on her clothes (npc/overalls.ts, #185)
    jumperTieChance: 0.9, // nearly always ties her jumper round her waist rather than walking it back to the rail (npc/jumpers.ts, #186)
    // Cheekier: braver behind the bars, chattier, bored sooner (usually after
    // about 45 s rather than 60) and more likely to do something about it, and
    // she likes being left on a runaway.
    params: {
      outfit: 'jessPolo',
      voiceWobbleDepth: 2.4, // talks on a buzzing seat on purpose, wobbling her voice more than the seat does
      benchSlip: 0.85,
      dareWeight: 1.2, // dares you to jump the ramp, take the ford flat out, touch the fence
      phoneWeight: 1.3, // always on it
      phoneMoodChance: 0.2, // her mates fall out with her now and then
      phoneMoodSeconds: 150, // and she is over it quickly
      benchWeight: 0.7, // has a go at the bench now and then, and hands it back
      readsManual: 0, // never reads it
      shedWeight: 0.8, // likes the compressor's noise and the washer's slosh (#328)
      shedSlip: 0.45, // and lets a hold's window go nearly half the time, so a job with two is usually botched
      shedHaste: 0.5, // twice as quick, and never stops to look first
      helmetWeight: 0.5, // fetches hers when she remembers
      helmetSize: 1.05, // over her big black hair
      helmetRaise: 0,
      helmetLeave: 0.9, // and off it comes the moment she's off the quad
      helmetGround: 0.6, // usually chucked on the grass
      hayLoadWeight: 1.3, // charges at the hay bales, faster than Amy and a lot less careful
      hayMissChance: 0.22, // so a few fall short
      hayCooldown: 1.5,
      tidyUpWeight: 0, // leaves things where she drops them, and says so
      borrowToolWeight: 0.6, // borrows a tool off the board now and then, and keeps it till you ask (#517)
      tidyLoadWeight: 0.5, // chucks things in the back of a Tor or Crag, and sometimes empties it out again
      generatorWeight: 0.6, // starts the generator if she is bored of the dark, with a lot of tugging and swearing
      carGoWeight: 1.3, // can't leave her Griffin alone: down the road and back, loud
      moverWatchWeight: 1.4, // first out to see what the mover has brought, or taken
      moverDoubt: 0.2, // mostly thrilled with anything new
      voiceHardBrakeDecel: 6.5, // takes a sharper stop before she calls it hard braking
      voiceHardBrakeShed: 3,
      radioKeen: 0.9, // radio on and up, always
      reactEarsChance: 0.15, // loves the noise; cheers a jump with both arms up; flinches less
      reactDarkRange: 0.6,
      reactDarkChance: 0.2,
      reactStartleChance: 0.4, // laughs at the pheasant, mostly
      reactCheerChance: 0.95,
      talkHandsChance: 0.8, // talks with her hands all the time
      bodgeKeen: 0, // doesn't mind a bit of cable tie
      forecastChat: 0.2, // hardly looks at the board
      reactWaveChance: 0.85, // waves at anyone going by
      photoPose: 0.6,
      photoFace: 1, // pulls faces
      photoPalm: 0.08,
      reactCheerArms: 1,
      reactFlinch: 0.7,
      slipCatch: 0.6, // hurries, so goes down more often when a foot goes
      vaultChance: 0.5, // a shut gate: vaults it about half the time, where Amy always climbs
      memoryFade: 0.0008, // forgets a bad bog sooner, and a win (memory.js)
      needThrillRise: 0.003, // gets restless for a bit of excitement sooner (needs.js)
      needSleepRise: 0.0016, // up late, so sleepy sooner
      dozeWeight: 1.2,
      napProne: 0.7, // too fidgety to sleep on a quad, mostly
      blinkSlow: 1, // quick blinks
      blinkSteady: 0, // at all sorts of gaps
      // Shorter than Amy and a little curvier at every figure (figures.ts, #2302).
      height: 1.52,
      ...FIGURES.jess[DEFAULT_FIGURE],
      freckles: 1, // across her nose and the tops of her cheeks, more in summer (complexion.js)
      walkSpeed: 1.4,
      boredAfterMin: 20,
      boredAfterMax: 70,
      boredMountChance: 0.2,
      parkBrakeChance: 0.5, // leaves it in gear-less limbo half the time
      remembers4wd: 0.25, // and mostly forgets the 4WD switch
      puts2wdBack: 0.2, // and does not put it back
      signalsChance: 0.3, // and mostly forgets to indicate
      wipersForget: 0.35, // and the wipers, until she can't see
      tapTidy: 0, // and leaves the fuel tap as it is
      rockPrankWeight: 0.9,
      boredStartChance: 0.25,
      boredDoughnutChance: 0.12, // spins doughnuts in the field when she's bored
      boredJumpChance: 0.12, // rides at the ramp in the field when she's bored
      sideSaddleChance: 0.1, // it isn't her style
      exhaustSideChance: 0.3, // swings off the pipe side without looking
      burnChance: 0.8, // and catches her calf on it if it's hot
      boredBuzzChance: 0.14, // goes and sits on a rough one for the shake, and says so
      askChance: 0.8, // more likely to just go
      askGoesAnyway: 0.9, // 'suit yourself'
      pairWeight: 1.3, // can't stand about on her own for long
      planChance: 0.1, // seldom thinks past the next thing
      boredShowOffChance: 0.12, // rides at you to wheelie or skid past, and looks to see you saw
      boredLineUpChance: 0.06, // now and then parks one quad crooked on purpose, to wind Amy up
      lineUpCrookedChance: 1,
      nickChance: 1, // hops on a quad you've left running and rides off with it (nicking.js)
      boredDriveChance: 0.4,
      driveConfidence: 0.7,
      rideStandForFun: 0.06, // stands up on the footboards on a good straight run, for the fun of it
      towHorizon: 1.2, // brakes late for the quad in front, and now and then looks away
      towDistractChance: 0.04,
      diagnoseAccuracy: 0.5, // sure of herself, wrong about half the time
      faultNoticeFrom: 0.6, // not watching the quad, only what's fun
      startPullWhenFlat: 1, // on a flat battery she'd rather yank the pull-start than give up
      driveScaredChance: 0.25,
      blownNoticeAt: 0.6, // she only comments when it's properly loud, and she's delighted
      driveBackChance: 0.3,
      ghostFunChance: 0.65,
      takeOverDriveChance: 0.7,
      chattiness: 1.3,
      voiceMinGap: 6,
      overtakeChance: 0.04, // bored of your pace, she goes round you and waits
      followSmokeGap: 0.7, // right up behind a two-stroke: she loves the smoke
      followDustGap: 0.6, // tucked in behind a dusty quad, coughing and laughing
      followGiveUpMin: 15,
      followGiveUpMax: 50,
      followDriveOnChance: 0.5,
      offerRideRestMin: 25,
      offerRideRestMax: 70,
      offerRideForMin: 45,
      offerRideForMax: 110,
      placedPatienceMin: 150,
      placedPatienceMax: 300,
    },
    idles: ['hips', 'rock', 'scuff', 'stretch', 'pocket'], // fidgety
    waitTastes: { kickTyre: 1.6, wipeSeat: 0.3, phone: 2 }, // kicks the tyres, never off her phone
    seatedIdles: ['kneeJiggle', 'handsBehindHead', 'swingLegs', 'slouch', 'leanBack', 'elbowOut'],
    lines: linesFor(JESS_LINES),
    voiceBank: 'companion-voice-jess',
    soundRate: 1.06,
  },
];
