// What the post's driver says (#122, world/postRound.js), in her own voice (public/audio/companion-voice-postie.*, recorded by
// tools/generate_companion_voice.py --character postie), and what the girls say to her. She is Bev, on the girls' model, a little older than them and
// fond of them both; she talks to the player as "you". Not a companion: she has no brain, only these lines.
//
// The running joke with Jess: Jess's pink wellies, ordered, waited for, come, too small, sent back and waited for again. Each step is a line of Jess's
// (`postJoke<n>`) and Bev's answer (`joke<n>`), one step a day they meet at the barn door (postRound.js `tellJoke`).

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

/** Bev as the voice generator reads a character: an id, the bank her lines are recorded into, and her lines by kind. */
export const POSTIE_VOICE = {
  id: 'postie',
  name: 'Bev',
  voiceBank: 'companion-voice-postie',
  lines: {
    joke0: line(0, ['Not today, love. A seed catalogue and a bill.']),
    joke1: line(0, ['No pink wellies yet. I would have spotted them from the lane.']),
    joke2: line(0, ['The depot says they are on a lorry. Somewhere.']),
    joke3: line(0, ['Somebody in Haddon has signed for a pair of pink wellies. Not you, love.']),
    joke4: line(0, ['I checked the back twice. I even looked under the seat.']),
    joke5: line(0, ['They have come! Pink, size five, as ordered. They are by the door.']),
    joke6: line(0, ['Do not look at me, love. I only carry them.']),
    joke7: line(0, ['Here we go again, then.']),
    jokeAgain: line(0, ['Nothing new since this morning, love.']),
    greetYou: line(60, [
      'Morning! Just the one for you today.',
      'Here you go. It is heavier than it looks.',
      'Parcel for the farm. I will leave it by the door.',
      'Hello, you. Nothing to sign, it is fine.',
    ]),
    greetAmy: line(60, [
      'Morning, Amy. Tell Jess there is nothing for her.',
      'Hello, Amy, love. Keeping them all in line?',
    ]),
  },
};

/** The joke's steps as Jess says them: one line each, in order (postRound.js `JOKE_STEPS`). */
export const JESS_POST_JOKE = [
  'Anything for me today, Bev?',
  'Have my wellies come yet? Pink ones. You would know them.',
  'Still no wellies?',
  'Tell me you have got my wellies.',
  'Bev. The wellies. Please.',
  'Go on, say they have come.',
  'Bev, they are a size too small.',
  'I have sent them back. Now I am waiting again.',
];

/** The joke's situations, Jess's alone (Amy has no line for them). */
export const JESS_ONLY_POST_SITUATIONS = JESS_POST_JOKE.map((_, i) => `postJoke${i}`);

/** Jess's lines to Bev: each step of the joke, and a word when Bev waves from the van. */
export const JESS_POST_LINES = {
  ...Object.fromEntries(JESS_POST_JOKE.map((l, i) => [`postJoke${i}`, [l]])),
  postWave: ['Morning, Bev!', 'Bev! Any wellies?', 'There goes Bev.'],
};

/** Amy's: a word when Bev waves from the van. */
export const AMY_POST_LINES = {
  postWave: line(45, ['Morning, Bev.', 'There is Bev with the post.', 'Hello, Bev!']),
};
