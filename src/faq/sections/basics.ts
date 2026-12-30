// The FAQ's "Getting started" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an
// answer.

export const BASICS = {
  id: 'basics',
  title: 'Getting started',
  entries: [
    {
      q: 'What is this?',
      a: `A first-person farm in the British countryside with a yard full of temperamental old quads and other machines, a muddy track
          round a farm of fields, woods and hills, and two friends, Amy and Jess, who ride with you, drive, help, hinder and talk.
          There's no story and no fail state: start things, ride them, keep them running, and see what the girls get up to.`,
    },
    {
      q: 'How do I start playing?',
      a: `Click the start screen to lock the mouse, and you're sat in your own car, just pulled up in the yard beside the garden wall with the engine
          still running. Press <kbd>E</kbd> to get out (or drive it somewhere first). Walk with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>,
          look with the mouse, and press <kbd>E</kbd> at whatever you're looking at: an item to pick up, a gate to open. A quad you get on with <kbd>Space</kbd>,
          and a girl you talk to with <kbd>Enter</kbd>.
          <kbd>H</kbd> shows the controls at any time. Every engine starts stone cold, so read "Starting an engine" below before your first go.`,
      tip: 'Press H at any time for the controls.',
    },
    {
      q: 'How do I get on a quad, and why doesn\'t E do it?',
      a: `Look at it and press <kbd>Space</kbd>: that rides it, sits you on its back seat if that is what you are looking at, gets you on the back or in
          beside a girl who is driving it, or, if she is going too fast, asks her to pull up and let you on. <kbd>E</kbd> gets you off again. Getting on
          has its own key so that <kbd>E</kbd>, which works a vehicle's parts, its seat, its bonnet and whatever is in your hands, can never put you
          on it by a near miss and stop the job you were doing. In the seat <kbd>Space</kbd> is the parking brake, and the press that got you on
          leaves it as it was. On a pad it is <kbd>Y</kbd>.`,
      tip: 'Space gets you on or in a vehicle, and E gets you off again.',
    },
    {
      q: 'Why does the game take a few seconds to load?',
      a: `It builds the whole farm before it says "Ready": the shape of the ground for every metre of it, the hedges, the buildings, the village and
          the far hills. The shape of the ground is worked out on several of your computer's cores at once while the models load. Then the start screen
          says what it is finishing: the grass, the stubble and the heather on the Moor, the shaders, the ground in front of you, the wear on every vehicle,
          the girls' seat belts, the lane's traffic, whatever the vehicle mover may bring today (each vehicle on the small ads board, built and worn in),
          her trailer and the rolling road, and your car's mirrors. Most of those are done side by side, a little of each at a time, and the line shows
          the first that isn't finished yet, so it can stay on one while the time is going on the others; the shaders go first, in a few long goes, as
          what comes after them needs them. It says "Ready" only when all of that is done, so the first seconds of play
          don't stutter, nothing comes in late, and a delivery or a visit later on doesn't stop the game for a moment while it is built.`,
    },
    {
      q: "Why can't I click to play straight away?",
      a: `The start screen takes your click, or Start on a pad, once it says "Ready". Before that it is still finishing the farm behind it, and it says
          which part it is on. Waiting for it means play starts smoothly, with your car's wear and mirrors whole from the first moment.`,
    },
    {
      q: 'The start screen has been on one line for ages. Is it stuck?',
      a: `On a slow or busy computer a step can take a while, and the line only changes when the step it names is done. If nothing finishes for a
          whole minute it lets you play anyway, and says so in the browser's console. Before it does, it finishes the wear on the vehicles and settles
          the yard in one go, which can hold the screen still for a moment, so the farm is no slower to draw when you start. Anything else left is done
          as you play.`,
    },
    {
      q: 'What does the prompt in the middle of the screen mean?',
      a: `Look at anything you can use and it says what <kbd>E</kbd> does. "hold E" means the job takes time (pouring, filling, washing, forking muck): keep the key down until it is done.
          Each sounds of what it is: a pour sounds of what is poured (petrol, diesel, oil, coolant, water), its note rising as what it fills fills up, with the last drips as you let go; feed patters, muck is forked, and the kettle, the snow chains and the pit cover make their own.
          Other keys that work on the same thing are listed under it, such as <kbd>G</kbd> to put down what you are holding. A line with no key is the game saying why you can't, such as "The jerry can is full".`,
      tip: 'The prompt says "hold E" for a job that takes time, "E" for a press.',
    },
    {
      q: 'Why can\'t I see my hands?',
      a: `They are never drawn, on the bars or round what you carry. You see the part of a thing that matters (a jerry can's spout, the hose gun's
          nozzle, the top of a bottle, the tip of a hook) with the place you would hold it just out of sight at the bottom or side of the screen.
          Pouring tips the jerry can forward about its handle.`,
      tip: 'Your hands are never drawn: you see the working end of what you hold, its handle just out of sight.',
    },
    {
      q: 'How do I call a girl over, or tell her to stop?',
      a: `Look at her and press <kbd>Enter</kbd> to open her wheel. Whatever she is up to, it has "Come here" (she gets off whatever she is on and
          walks over to you), "Stop there" (when she is on her way somewhere) and "I'll be a minute" (she gets a quad going and waits on the back
          for you). The quads she could ride come on the wheel as well. If she is in the middle of something she will not drop, such as carrying
          something, the game says what she is doing instead.`,
      tip: 'Press E at a girl: "Come here" works whatever she is doing.',
    },
    {
      q: 'Why is an option on the girl\'s wheel greyed out?',
      a: `The wheel always shows every quad, Moorland and car (the quads under "Quads", the rest under "Other vehicles"), so it never changes shape under you. An option she can't do just now is
          greyed with the reason underneath: she is busy, someone is driving it, it is running already, or it is her friend's car. Her own
          car is the one she drives. With you and her friend already sat in it, she can still take the wheel, as long as nobody is at it.`,
    },
    {
      q: 'Can I play with a gamepad?',
      a: `Yes. Plug in an Xbox, PlayStation, Switch Pro or similar pad, press any button on it so the browser notices it, and the start
          card says "Gamepad found". Press <kbd>Start</kbd> to play (and again to pause). The left stick walks and steers, the right stick
          looks, <kbd>RT</kbd> is the throttle and <kbd>LT</kbd> the brake, and they go in as far as you press them. <kbd>A</kbd> does what
          <kbd>E</kbd> does, <kbd>B</kbd> gets you off or puts things down. Press <kbd>H</kbd> or the pad's Select button to see them all. While
          you are playing on a pad the prompts name its buttons ("A  Pick up the jerry can", "hold A" for the jobs that take time) and
          "R3 ring" for what lives on the ring, and so do the messages and the hint line under a close-up like the bench ("A start it",
          "B step away"); touch the keyboard or mouse and they go back to the keys.`,
      tip: 'Gamepad: Start plays, sticks move and look, RT is throttle, LT brake, A interacts.',
    },
    {
      q: 'Can I change the keys?',
      a: `Yes. Press <kbd>Esc</kbd> to pause and click "Change keys" on the card (it is on the start screen too). Click what you want to
          change, then press the key you'd like for it. If another job already has that key the two swap, so nothing is ever on two keys at
          once. Changed keys show gold, and from then on the prompts, the messages, the hint lines under the close-ups and the help page
          (<kbd>H</kbd>) all name your keys. The game remembers them in your browser. "Put them all back" undoes the lot. <kbd>Esc</kbd>,
          <kbd>Tab</kbd>, <kbd>Enter</kbd>, the arrows, <kbd>Shift</kbd>, <kbd>Alt</kbd> and the tuning and console keys stay where they are.
          This page, and the odd line the girls say, still name the usual keys.`,
      tip: 'Pause with Esc and click "Change keys" to put any key where you like it.',
    },
    {
      q: 'I changed a key and now something does nothing. What happened?',
      a: `A key moved to a spare one leaves its old key doing nothing, and a key you moved onto another job's swaps with it. Open "Change
          keys" on the pause card: the ones you have moved are gold. Click one and press the old key again, or use "Put them all back".`,
    },
    {
      q: 'How do I work the choke, the lights or the ignition on a gamepad?',
      a: `Click the right stick in (<kbd>R3</kbd>) and a ring of the jobs the buttons have no room for comes up: ignition, crank, choke,
          fuel tap, lights, indicators, 4WD, diff lock, seat belt, the bucket list and more. Point with the D-pad or the right stick,
          press <kbd>A</kbd> to do it, <kbd>B</kbd> to cancel. Cranking, the choke and the pull-start or kickstart hold themselves for a moment, since
          they need holding; press any button to let go early.`,
    },
    {
      q: 'How do I change gear on a gamepad?',
      a: `On a vehicle with a clutch, hold <kbd>LB</kbd> (the clutch) and press up on the D-pad for the next gear and down for the one
          below; down from first is neutral. <kbd>RB</kbd> is reverse, as <kbd>B</kbd> is on the keyboard.`,
    },
    {
      q: 'Does the gamepad rumble?',
      a: `Yes, on a pad the browser lets rumble (Chrome and Edge do, Firefox and Safari mostly do not). Sat on a vehicle, the big motor
          follows the engine's beat and the bumps in the ground, and the small one buzzes with the handlebars when your hands are on them.
          On the back you feel less of the engine and none of the bars. It is quiet on foot. If you would rather it did not, the Tune tab's
          "Gamepad rumble" group has an on/off and a strength.`,
    },
    {
      q: 'The game does not see my gamepad. What now?',
      a: `Browsers only show a pad to a page once a button has been pressed on it, so press one with the game open. The console
          (<kbd>\\</kbd>) says on loading whether one was found, and says again when one is plugged in or taken out. Pads that report
          the "standard" layout work; an odd one may need switching to its Xbox mode.`,
    },
    {
      q: 'Does the game pause?',
      a: `Yes. Press Esc and the mouse is let go and the card comes back: the whole farm stops where it is, sound and all, until you click
          to carry on. That includes what was about to happen: a girl's reply, her friend taking on something she turned down and another
          pull of the generator's cord all wait for you, and anything still to come when the day ends is dropped. Nothing happens behind the
          start screen either, so you can open this page from it without missing anything. The tuning panel and the console are the
          exceptions: the game keeps running under those, so you can watch it.`,
      tip: 'Esc pauses the game. Click to carry on.',
    },
    {
      q: 'What has changed since I last played?',
      a: `The start screen lists what is new since the last time you clicked into the game: the six latest changes, with a link to the
          full list under "Recently changed" on this page. It is blank the first time you play, and when nothing has changed.`,
    },
    {
      q: 'Where is everything?',
      a: `Press <kbd>M</kbd> for the farm map. It shows the fields by name, hedges and their gaps, the track and its bogs, the barns, the lane and the
          drive, the neighbour's yard, Nether Thornby with its pub, shop and garage, the woodpile (with how many logs are on the stack), the
          hill and the wood, with you, the girls, every vehicle, the trailers, the jerry cans, the toolbox, the jump leads and the four bottles marked on it.
          The key is in its own strip along the bottom, clear of the map. The game keeps going while it's open, so you can glance at it as you ride.
          A field edge is drawn only where something stands on it: a hedge in green, Home Ground's rails and the pit's fence thinner, and no drystone wall until
          one is built, so a line on the map is always a line you will find on the ground.
          The A-road and the lane run off its edge because they carry on; you can't, and are turned round before you get there.`,
      tip: 'Lost? M shows the farm map, with the girls, the vehicles and the jerry cans on it.',
    },
    {
      q: 'Why can I see so far, and can I go there?',
      a: `A clear day shows about a mile (1.5 km): from the Moor's ridge you see the farm laid out below and fields,
          hedges, woods, farms and hills beyond, bluer and softer with distance, with the A-road and the lane running on and the river in the valley.
          It is all for looking at. The land beyond the farm's own edge is a painted stand-in that you can't ride on: every way off the map turns you round
          before you reach it. On a grey day the murk closes in and it goes. How far a clear day shows is the Graphics group's <code>viewDistance</code> in the
          Tune tab (<code>tune.graphics.viewDistance</code> in the console): 1500 m to begin with, up to 3000, and every weather keeps its own share of it,
          so a grey day is still a few hundred metres and mist still closes right in.`,
      tip: 'On a clear day the Moor\'s ridge shows fields and hills a mile and more away. You can look, not ride there.',
    },
    {
      q: 'Is it the same every game?',
      a: `It's the same farm, a day later. Each time you load the game is the next day: the same vehicles in the condition you left them, and
          the girls remembering some of what happened. Where everything is parked, the weather, the temperature, the time of day and the girls'
          moods are new each day. "New farm" on the start screen deals a whole new one: which vehicles (four to all thirteen), their fuel, faults,
          quirks and history.`,
    },
    {
      q: 'Where are all the vehicles?',
      a: `At most four start in the yard, the quad a girl is stood by among them. The rest have been left about the farm: by the gates and
          hedges, out in the field, by the track or out by the Dutch barn and the field shed. The tractor, the Yak and the Moorlands are always
          out on the farm. Press <kbd>M</kbd> for the map, which shows every one.`,
      tip: 'Only a few vehicles start in the yard: press M to see where the rest were left.',
    },
    {
      q: 'Does the game save?',
      a: `Yes, in your browser, every thirty seconds while you play and when you close or leave the tab. There's nothing to press. The start
          screen then says "Continue" with the day you're on. It's kept in this browser only: another browser, or a private window, starts a new farm.`,
      tip: 'The farm saves itself as you play: each time you load it is the next day.',
    },
    {
      q: 'How do I start again with a new farm?',
      a: `Press "New farm" on the start screen and say yes. The farm you had, with everything it remembers, is gone for good. Before you've played
          at all there's no button: you're on a new farm already.`,
    },
    {
      q: 'Why do the hours on the dash go up so fast?',
      a: `The hour meter counts game time, the same as the clock on the dash: the day runs about twelve times faster than real life, so five minutes
          of the engine running adds an hour. The miles are real distance and aren't sped up.`,
    },
    {
      q: 'Why are the numbers on the odometer half-way between two digits?',
      a: `The drums on the older dashes turn like real ones: the last one rolls round steadily as you go, and each drum before it only moves
          as the one beside it comes round from 9 to 0. The LCD dashes just change.`,
    },
    {
      q: 'What does the farm remember from one day to the next?',
      a: `Each vehicle's hours and miles, its wear, any fault you didn't put right, what you set with the toolbox, its tyres, fuel, oil and coolant,
          where the pods are, and how far you got with the barn find. Overnight a battery runs down a little (flat, if you left the key on with the engine stopped) and half
          the mud dries and drops off, and half the ruts in the green lane dry out. The bucket list keeps its ticks, the records board its bests (with "today" on any set today), and Amy's logbook
          its last forty notes, by day. The girls keep half of how much they like you and all you've taught them.`,
      tip: 'Leave the key on with the engine off overnight and the battery is flat by morning.',
    },
    {
      q: 'Do the girls remember a row?',
      a: `Yes. If they fell out and hadn't made up when you stopped, they start the next day cool with each other, and one more race or borrowed
          quad sets it off again.`,
    },
    {
      q: 'Does the romance carry on?',
      spoiler: true,
      a: `Once a girl is yours (the quad, after two trips round the back of the barn) she still is the next day. Trips round the back that hadn't
          got that far start again. Throw her off a quad and she's still off you the next morning; by the day after it's forgotten.`,
    },
    {
      q: 'Can I play the same farm again?',
      a: `Yes. Open the debug panel with the backtick key and press "Copy a link that starts this game again" at the top (or type <code>seed link</code> in the console): the link
          starts the same farm on the same day, with the same weather and luck. What you have bought, worn out or been told since isn't in it, vehicles may be parked somewhere else, and what happens
          still depends on what you do, so it isn't a replay. A game started from a link doesn't touch your saved farm and isn't saved. <code>?seed=</code> and any number in the address gives you a new farm's first day. <code>?weather=rain</code> (or <code>sunny</code>, <code>overcast</code>, <code>drizzle</code>,
          <code>fog</code>, <code>snow</code>, <code>storm</code>) forces the weather, <code>?temp=-3</code> sets the temperature in degrees, and <code>?season=winter</code> (or <code>spring</code>, <code>summer</code>, <code>autumn</code>) plays a day in the middle of that season, and <code>?outfit=plaid</code> (or <code>polo</code>, <code>doublePolo</code>, <code>shirtTie</code>, <code>cropTop</code>, <code>cardigan</code>, <code>rugby</code>) puts both girls in that outfit (dungarees are put on from the debug panel or the console: <code>girl.amy.dungarees true</code>). <code>?body=flat</code> shows the girls' bodies without the smoothing.`,
      tip: 'The debug panel can copy a link that starts the same game again.',
    },
    {
      q: 'Can I try a vehicle without buying it and waiting for the mover?',
      a: `Yes, to test with. Type <code>spawn bruin</code> in the console (backslash), or pick a model and a condition in the Vehicles tab's "Put a vehicle on the farm" folder:
          one turns up at once on the free ground of the yard nearest you, in a colour of its own each time, second-hand as an ad would have it, or with <code>new</code>,
          <code>project-running</code> or <code>project-broken</code> after the model, brand new, a project that runs badly or one that won't start. It costs nothing and is
          yours as if bought, so it is still there the next day, and counts towards the four bought vehicles you may have. <code>remove bruin</code> (or "Remove it from the farm"
          on the picked vehicle) takes one away at once, with no money for it, and it is gone for good. Neither works on your car, a girl's car, the barn finds or one in use, nor in a game
          started from a link, which keeps nothing.`,
      tip: 'Type spawn and a model in the console to try a vehicle at once.',
    },
    {
      q: 'Is there sound I should turn up?',
      a: `Yes, play with sound on. Every engine is built from real recordings and you'll often hear a problem (a misfire, a slipping belt,
          tappets ticking, pinking) long before anything shows. Every pour sounds of what is poured, its note rising as it fills. The girls speak too, with captions at the bottom of the screen. <kbd>N</kbd> mutes.`,
      tip: 'Listen to the engines: most faults are heard before they are seen.',
    },
    {
      q: 'The sound stopped and it said to reload the page. Why?',
      a: `The browser's sound failed under the game: the speakers or headphones it was playing through went away, or its own sound engine
          gave up. The game asks it to carry on, and if it can, the sound comes straight back without a word. If it hasn't come back
          after a few seconds, it tells you once that the sound has stopped. Reload the page and the sound starts again. The farm saves as you
          leave the page, so nothing is lost, but as with any load it is the next day when you come back.`,
    },
    {
      q: 'Why does each engine sound different as it revs?',
      a: `Each one is built from its own recording, firing by firing, and revs the way its kind of engine does. A single (most of the
          quads and bikes) repeats itself from one firing to the next, so its revs ring as one note that climbs. A two-stroke rings the
          clearest. A four has cylinders that each fire a little differently, so Jess's Griffin throbs and lumps as it revs, while Amy's
          Finch runs smooth. The diesels stay rough from firing to firing, as real ones do. Near the top of the revs the firings
          start to run into each other, and from there each one's bang gets shorter to fit, as a real exhaust pulse does, so the engine
          rises in pitch as well as speed while its pipe and silencer ring where they always do.`,
    },
    {
      q: 'Where do the engine sounds come from?',
      a: `Real engines, recorded by people who gave the recordings away free for anyone to use (CC0, on Freesound), each credited in
          ASSETS.md. Most vehicles idle on one recording and build their revs from it. Amy's Finch is a small old car idling, Jess's
          Griffin a small saloon on a big sports exhaust, your Vauclair a diesel car recorded under its bonnet, and the Tor a vintage
          car, each picked by ear from a few of its kind. The Clipper's dry putt is the Farm 300's recording, taken apart and rebuilt as a
          garden engine with a small tin silencer.`,
    },
  ],
};
