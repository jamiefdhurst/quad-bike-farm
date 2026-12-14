// The hand-written half of the FAQ page (faq.html): questions and answers, a note for every vehicle and girl, and the tips the start
// screen shows. The other half is generated from the game's own data (the controls, the vehicles' specs, the bucket list and the
// recent commits), so it can't go stale. tests/faq.test.js fails if a vehicle or girl has no note here.
//
// Keep it for a player: what to do and what happens, not how it's built. British English, no em dashes, and the girls call the
// player "you". Answers are HTML (keys in <kbd>). `spoiler: true` folds an answer away behind a click; `tip` is a short line
// (under 140 characters) the start screen can show.

export const FAQ_SECTIONS = [
  {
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
          look with the mouse, and press <kbd>E</kbd> at whatever you're looking at: a quad to get on, an item to pick up. A girl you talk to with <kbd>Enter</kbd>.
          <kbd>H</kbd> shows the controls at any time. Every engine starts stone cold, so read "Starting an engine" below before your first go.`,
        tip: 'Press H at any time for the controls.',
      },
      {
        q: 'Why does the game take a few seconds to load?',
        a: `It builds the whole farm before it says "Ready": the shape of the ground for every metre of it, the hedges, the buildings, the village and
          the far hills. The shape of the ground is worked out on several of your computer's cores at once while the models load. Then the start screen
          says what it is finishing: the grass, the stubble and the heather on the Moor, the shaders, the ground in front of you, the wear on every vehicle,
          the girls' seat belts, the lane's traffic, whatever the vehicle mover may bring today (each vehicle on the small ads board, built and worn in),
          her trailer and the rolling road, and your car's mirrors. It says "Ready" only when all of that is done, so the first seconds of play
          don't stutter, nothing comes in late, and a delivery or a visit later on doesn't stop the game for a moment while it is built.`,
      },
      {
        q: "Why can't I click to play straight away?",
        a: `The start screen takes your click, or Start on a pad, once it says "Ready". Before that it is still finishing the farm behind it, and it says
          which part it is on. Waiting for it means play starts smoothly, with your car's wear and mirrors whole from the first moment.`,
      },
      {
        q: 'What does the prompt in the middle of the screen mean?',
        a: `Look at anything you can use and it says what <kbd>E</kbd> does. "hold E" means the job takes time (pouring, filling, washing, forking muck): keep the key down until it is done.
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
          "R3 ring" for what lives on the ring; touch the keyboard or mouse and they go back to the keys.`,
        tip: 'Gamepad: Start plays, sticks move and look, RT is throttle, LT brake, A interacts.',
      },
      {
        q: 'Can I change the keys?',
        a: `Yes. Press <kbd>Esc</kbd> to pause and click "Change keys" on the card (it is on the start screen too). Click what you want to
          change, then press the key you'd like for it. If another job already has that key the two swap, so nothing is ever on two keys at
          once. Changed keys show gold, and the help page (<kbd>H</kbd>) shows your keys from then on. The game remembers them in your
          browser. "Put them all back" undoes the lot. <kbd>Esc</kbd>, <kbd>Tab</kbd>, <kbd>Enter</kbd>, the arrows, <kbd>Shift</kbd>,
          <kbd>Alt</kbd> and the tuning and console keys stay where they are. This page, and the odd line the girls say, still name the usual keys.`,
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
          press <kbd>A</kbd> to do it, <kbd>B</kbd> to cancel. Cranking, the choke and the pull-start hold themselves for a moment, since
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
          The key is in its own strip along the bottom, clear of the map. The game keeps going while it's open, so you can glance at it as you ride.`,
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
        a: `Yes. The browser console prints the game's seed when it loads. Add <code>?seed=</code> and that number to the address and you get
          the same layout, weather and luck again, as a first day: a seeded game doesn't touch your saved farm and isn't saved. <code>?weather=rain</code> (or <code>sunny</code>, <code>overcast</code>, <code>drizzle</code>,
          <code>fog</code>, <code>snow</code>, <code>storm</code>) forces the weather, <code>?temp=-3</code> sets the temperature in degrees, and <code>?season=winter</code> (or <code>spring</code>, <code>summer</code>, <code>autumn</code>) plays a day in the middle of that season, and <code>?outfit=plaid</code> (or <code>polo</code>, <code>doublePolo</code>, <code>shirtTie</code>, <code>cropTop</code>, <code>cardigan</code>, <code>rugby</code>) puts both girls in that outfit (dungarees are put on from the debug panel or the console: <code>girl.amy.dungarees true</code>). <code>?body=flat</code> shows the girls' bodies without the smoothing.`,
        tip: 'Add ?seed= and a number to the address to play the same farm again.',
      },
      {
        q: 'Is there sound I should turn up?',
        a: `Yes, play with sound on. Every engine is built from real recordings and you'll often hear a problem (a misfire, a slipping belt,
          tappets ticking, pinking) long before anything shows. The girls speak too, with captions at the bottom of the screen. <kbd>N</kbd> mutes.`,
        tip: 'Listen to the engines: most faults are heard before they are seen.',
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
          car, each picked by ear from a few of its kind.`,
      },
    ],
  },
  {
    id: 'starting',
    title: 'Starting an engine',
    entries: [
      {
        q: 'How do I start a cold quad?',
        a: `<ol>
          <li>Get on with <kbd>E</kbd> (or work it from beside it: the same keys work stood at a quad).</li>
          <li>Hold <kbd>Q</kbd> to pull the choke right out. Watch the lever move: each quad's is in a different place.</li>
          <li>Turn the fuel tap on with <kbd>F</kbd> (the loan quad has no tap: its fuel always flows). They're left OFF; forget, and it starts, runs a few seconds on what's in the carb and dies.</li>
          <li><kbd>K</kbd> for the ignition. It needs its key: take it from the key board inside the barn doors (<kbd>E</kbd> at the board) if it isn't in it.</li>
          <li>Hold <kbd>R</kbd> to crank in short goes. It should catch in a couple of seconds into a high, lumpy idle.</li>
          <li>As it warms, ease the choke off with <kbd>Z</kbd> a notch or two at a time. Too early and it stumbles and dies; too late and it
            hunts, runs rich and floods.</li>
          </ol>`,
        tip: 'Cold engine? Choke right out (Q), fuel tap on (F), key (K), then crank (R) in short goes.',
      },
      {
        q: 'Where is the choke on each quad?',
        a: `Look at the left bar. On the Farm 300 and the RB300 it is a ridged black slider in a slot on the switch housing, under the CHOKE label: <kbd>Q</kbd>
          slides it towards the label and <kbd>Z</kbd> eases it back. The Bruin's is a lever hanging under its switch housing. The Hornet's is not on the
          bars at all: it is a black knob with the choke symbol on the left of the carb, down in the open engine bay, so you have to be all but stopped to
          reach it, and it takes a hand off the bars. The fuel tap is beside it, on the tank's lower edge. The Adder's is a lever on the pod on the left bar, beside the lights rocker, always in reach. The kids' quad's, the mini moto's and the old three-wheeler's are a knob on the left of the carb like the yellow's, with the fuel tap beside it, and their knobs come well out of the barrel when they are on. The others have a knob or a lever of their own,
          so stand at the quad and watch what moves when you hold <kbd>Q</kbd>. The loan quad and Jess's Griffin have none: they are fuel injected and sort out a cold start themselves, and the loan quad has no fuel tap either.`,
      },
      {
        q: 'How do I read the RB300’s speedo?',
        a: `It is a round dial on a bracket over the bars. The white figures round the edge are miles an hour, up to 40; the blue ring inside is
          kilometres an hour. The window at the top is the odometer, and the little lamps under the needle's hub are N for neutral and R for
          reverse, with the key beside them. It has no rev counter, fuel gauge or temperature gauge.`,
      },
      {
        q: 'It coughed and died going up a steep bank. Why?',
        a: `With the tank nearly empty, the petrol slops to the back of it on a steep climb and runs away from the tap, so the engine starves.
          The lower the tank, the gentler the bank that does it. It picks up again when the quad levels out (give it a moment to refill),
          or you can put the tap on RESERVE (<kbd>F</kbd>) or fill the tank. The cars and the tractor aren't bothered.`,
        tip: 'Nearly empty and dying on a bank? The fuel has run away from the tap. Level out, or fill up.',
      },
      {
        q: 'It keeps losing power at a steady throttle on a cold, damp day. Why?',
        a: `That is carb icing: petrol evaporating in the carburettor chills it, and on a cold, damp day (rain, or wet ground, and a few degrees
          above freezing) the moisture freezes round the throttle plate. It builds when you hold a steady part throttle and the engine
          slowly loses its pull. Give it a good blip (open the throttle quickly) and the ice breaks off, or stop and let it idle for a bit.
          A warm engine is slower to ice up. Amy knows what it is; Jess is sure you have broken it. The diesels have no carb to freeze.`,
        tip: 'Losing power at a steady throttle in the cold and wet? Carb ice. Blip the throttle, or stop for a minute.',
      },
      {
        q: 'Why does it say there is no key in it?',
        a: `Every farm vehicle's key hangs on the key board inside the barn doors, with the spares on a hook of their own at the end. Look at the board
          and press <kbd>E</kbd>: pick the vehicle's hook with <kbd>W</kbd> and <kbd>S</kbd> and press <kbd>E</kbd> to take its key, and <kbd>K</kbd>
          on the vehicle then puts it in. Get off it switched off near the barn and you hang the key back yourself; anywhere else it stays in the ignition,
          where you left it. The girls take a key off the board themselves when they drive.`,
        tip: 'No key? The farm vehicles\' keys hang on the key board inside the barn doors: E at it takes one.',
      },
      {
        q: 'Where has the key gone?',
        a: `The board says where each one is. Jess now and then pockets a key when she gets off: open her wheel (<kbd>Enter</kbd> at her) and ask for it back,
          or after a while she hangs it back on the board herself. One can be left lying in the long grass where someone got off, and it sinks into the
          grass, so you have to be nearly on top of it to see it (<kbd>E</kbd> picks it up). Press <kbd>K</kbd> near a girl and she will tell you who had it
          last. Meanwhile the spare on the spares hook starts it just the same: hang it back when you are done.`,
      },
      {
        q: 'It won’t start. What should I check?',
        a: `In order: is its key in it (the key board in the barn has it if not), is the fuel tap on (<kbd>F</kbd>), is there fuel in it, is there enough choke for how cold it is (more on a frosty day,
          little or none once warm), and does the starter sound strong? A slow, groaning starter or a single click is a flat battery.
          If it fired and then wouldn't, it's probably flooded. Crank near a girl for a while and she'll have a guess at the cause too.
          On a manual quad the starter won't turn in gear unless you hold the clutch (<kbd>Shift</kbd>).`,
        tip: 'A slow, groaning starter means the battery is going. Stop cranking and try the jump leads or a pull-start.',
      },
      {
        q: 'I think I’ve flooded it.',
        a: `Push the choke all the way in (<kbd>Z</kbd>) and crank with the throttle held wide open (<kbd>W</kbd> and <kbd>R</kbd> together) to clear it.
          A warm engine with lots of choke is the usual way to do it.`,
      },
      {
        q: 'How do I use the booster pack?',
        a: `It sits on the back edge of the workbench. Pick it up (<kbd>E</kbd>), look at a switched-off vehicle with a flat battery and hold <kbd>E</kbd>: it pushes charge in for a few seconds, enough to start on, and the status line shows both numbers. It does not need a second vehicle or the leads. It can run flat itself (each boost takes more out of it than it puts in, and it loses a little overnight), so stand it on the bench charger (<kbd>E</kbd> at the charger) when it is low. The charger needs the barn generator running. <kbd>G</kbd> puts it down, or <kbd>E</kbd> at the bench puts it back.`,
        tip: 'Hold E on a switched-off flat vehicle with the booster pack in your hands.',
      },
      {
        q: 'The battery is flat. Now what?',
        a: `Four ways out. The booster pack from the workbench (hold <kbd>E</kbd> at the vehicle) is the quickest. The Hornet, the Adder, the kids' quad, the mini moto and the old three-wheeler have a pull-start, and the Shepherd has a kickstart as well as its key: with the ignition on, hold <kbd>O</kbd>
          for about half a second to a second and let go to yank (too short is weak, too long is botched). Or fetch the jump leads from the
          workbench, clamp the flat one (<kbd>E</kbd>) and then a running one (<kbd>E</kbd>), parked nose to nose since they only reach about
          4.5 m. The Tor has a starting handle too (the Crag hasn't: it wants the leads). Running an engine charges its battery again, but by the revs: about ten minutes revved, much longer at idle. The leads are slow: a flat battery wants a minute or two joined to a running quad before it will turn the engine. Or lift the battery out, charge it on the workbench charger and put it back (see the battery questions below). A jumped petrol engine
          with a weak battery dies again at the first stop unless you keep the revs up. Leaving the key on with it stopped drains it flat in about eight minutes.`,
        tip: 'Leaving the key on with the engine off flattens the battery in about eight minutes.',
      },
      {
        q: 'How do I bump-start a quad or Moorland?',
        a: `Only a manual (the Farm 300, Hornet, RB300 and old three-wheeler, the tractor and the Moorlands) can be bump-started, and it works with a flat
          battery. Key on (<kbd>K</kbd>), hold the clutch (<kbd>Shift</kbd>), pick second gear, and get it rolling downhill, pushed by a girl or towed
          on the chain. At a walking pace let the clutch out and the wheels turn the engine over until it fires. First gear turns it over at a
          slower roll but is harder to get going; third wants more speed. A two-stroke catches easily. A four-stroke wants the choke when it is
          cold, and a longer roll. If it does not catch, put the clutch back in and have another go.`,
        tip: 'Flat battery on a manual? Key on, clutch in, second gear, roll it, then let the clutch out.',
      },
      {
        q: 'Can the girls push me to start it?',
        a: `Yes. Sit in a manual that is not running, with the clutch in and second gear selected, and talk to either girl: "Push start it".
          She walks round to the back and pushes, switching the key on if you have not. When it is going fast enough Jess shouts "Now!" (Amy says
          it more quietly): that is when you let the clutch out. Jess pushes harder, Amy tires sooner, and a Moorland is slow to get moving. She
          stops when it fires or when she has had enough.`,
      },
      {
        q: 'Why does it start badly when it’s hot?',
        a: `A hot engine boils the fuel in its carb, so it starts rich. Don't use the choke, and hold the throttle open while you crank. It lasts as long
          as the metal stays hot: revved hard standing still or worked in the mud, about half a minute on an air-cooled quad and a minute on one with a
          radiator. Ridden fast, the wind keeps an air-cooled engine cool, and one only idled on a dull day hardly does it at all.`,
      },
      {
        q: 'It coughs back through the carb when I open the throttle.',
        a: `That's a cold engine running lean: not enough choke for how cold it is. Put a bit more choke on or let it warm up. It doesn't hurt it,
          but anyone sat on it will jump.`,
      },
      {
        q: 'How do the diesels start?',
        a: `The tractor and the Yak have glow plugs: turn the key (<kbd>K</kbd>), wait for the GLOW lamp to go out, then hold <kbd>R</kbd>.
          In the cold the plugs take longer to heat. The Yak's key stops it again; the tractor's doesn't, you pull its stop knob (<kbd>O</kbd>).`,
      },
      {
        q: 'Why does the Tor crunch when I go into first or second?',
        a: `Those two gears have no synchromesh, so the box can't match them to the road for you. Nearly stop and they go in. To change down
          on the move, double-declutch: press the clutch (<kbd>Shift</kbd>) and go into neutral (<kbd>0</kbd>), let the clutch up, blip the throttle
          until the revs suit the speed (higher for second at a given speed than you might think), then clutch down and pick the gear. Wrong
          revs and it crunches and stays in neutral. Amy does it without thinking; Jess grinds it every time. Third and fourth are fine.`,
        tip: 'To change down into first or second on the move: neutral, clutch up, blip the throttle, clutch down, gear.',
      },
      {
        q: 'What is low range, and how do I use it?',
        a: `The tractor, the Tor and the Crag have a second set of gears: low range. Every gear is slower and much stronger in low (about half
          the speed in the Tor, a third on the tractor), for a steep bank, a full trailer, a bog or creeping through a gateway, and it holds you
          back harder down a bank. Stop, hold the clutch (<kbd>Shift</kbd>) and press <kbd>G</kbd>. On the Tor and the Crag <kbd>G</kbd> steps
          the transfer lever through 2WD, 4WD and 4WD low, so it is two presses from 2WD, and low always brings 4WD with it; the lever leans
          back towards you in low. On the tractor <kbd>G</kbd> moves the short range lever beside the gear lever, and a pod on it shows an L
          beside the gear. The Bruin, the Ursa (the loan quad) and the Yak are automatics with a range lever too: in L they top out at about
          half their speed (the Bruin and the Ursa about 23 mph, the Yak about 12), pull much harder and hold you back down a bank. On them,
          stop and hold the brake (<kbd>S</kbd>) instead of a clutch, and press <kbd>G</kbd>: on the Bruin and the Yak it steps 2WD, 4WD, 4WD low
          like the Tor, and on the Ursa it moves the lever between H and L. The lever by your left knee on the Bruin and the Ursa, and the one
          at the far end of the Yak's console from the F / N / R lever, shows which. Every day starts in high.`,
        tip: 'Low range: stop, hold Shift (or the brake on the Bruin, Ursa and Yak) and press G. Slower and stronger, for a bank or a full trailer.',
      },
      {
        q: 'Why does it crunch when I press G for low range?',
        a: `The range only changes with the vehicle stopped and the clutch down. On the move, or with the clutch up, the gears crunch and it stays
          in the range it was in. Stop, hold <kbd>Shift</kbd>, and press <kbd>G</kbd> again. In the Tor or the Crag, 2WD to 4WD still goes in on the
          move, but the press after it is for low (and the one after that back to 2WD), so stop before you press it.`,
      },
      {
        q: 'Why won\'t the Bruin\'s, the Ursa\'s or the Yak\'s range lever move?',
        a: `On those automatics the range lever only moves with the vehicle stopped and the brake held (<kbd>S</kbd>, or the parking brake on).
          On the move, or without the brake, it won't go and stays where it was; it doesn't crunch. Stop, hold <kbd>S</kbd> and press <kbd>G</kbd>
          again. On the Bruin and the Yak 2WD to 4WD still goes in on the move, but the press after it is for low, so stop first.`,
      },
      {
        q: 'How does the Tor’s starting handle work?',
        a: `Stand at the front bumper. <kbd>1</kbd> holds the handle with your thumb round it, the natural way, and now and then the engine
          kicks back and you spend a few seconds nursing your hand. <kbd>2</kbd> holds it with your thumb alongside your fingers, which is safe.
          Then hold <kbd>P</kbd> and let go to swing it, with the same timing as a pull-start; each good swing turns it over once.`,
        tip: 'On the Tor’s starting handle, keep your thumb alongside your fingers (2), not round the handle.',
      },
    ],
  },
  {
    id: 'riding',
    title: 'Riding and driving',
    entries: [
      {
        q: 'How do the gears work?',
        a: `The Bruin, the Adder, the kids' quad, the loan quad, the mini moto and the Yak are automatics: <kbd>W</kbd> to go, <kbd>S</kbd> to brake.
          The Farm 300, RB300 and Hornet, the Shepherd, the old three-wheeler, the tractor and both Moorlands have a clutch: hold <kbd>Shift</kbd> and press
          <kbd>1</kbd> to <kbd>4</kbd> for a gear (the tractor has three, the Crag five), <kbd>B</kbd> for reverse and <kbd>0</kbd> for neutral. Pulling away
          in a high gear labours it and can stall it, and rushing a change can land you in a false neutral.`,
      },
      {
        q: 'Why do the revs follow my speed on the clutch vehicles?',
        a: `With the clutch up and a gear in, the engine is tied to the road: its revs are your speed in that gear (full revs at the gear's top speed),
          whatever the throttle does, so they climb as you speed up and fall as you slow, and each gear gives a different note. The throttle only
          decides how hard it pulls. Press <kbd>Shift</kbd> and they come free of the road, and you can rev it in neutral. It's the Farm 300, RB300 and Hornet
          quads, the old three-wheeler, the tractor and both Moorlands; the automatics hold their revs in a band, like a CVT.`,
        tip: 'On a clutch vehicle the revs follow your speed in the gear you are in. Change up to bring them down.',
      },
      {
        q: 'How do I reverse?',
        a: `It's different on each, as on the real machines. Bruin and loan quad: stopped, hold <kbd>S</kbd> and press <kbd>B</kbd>, then <kbd>S</kbd>
          backs it up. Farm 300: <kbd>B</kbd> with the clutch in and the bars turned. RB300: <kbd>B</kbd> with the clutch in, stopped. Yak: stopped,
          <kbd>B</kbd> flips the dash lever. The Moorlands and the tractor: reverse is a gear. The Hornet, Adder, kids' quad, mini moto, farm bike and three-wheeler
          have no reverse at all: get off and hold <kbd>V</kbd> to push it. In reverse, <kbd>S</kbd> is the throttle and <kbd>W</kbd> the brake.`,
        tip: 'The two-strokes have no reverse: get off and hold V to push them.',
      },
      {
        q: 'Do the mirrors work?',
        a: `In the Tor and the Crag, the Yak and every car (yours and the girls'), yes: the door or wing mirrors and the rear-view mirror show what is
          behind you, so you can back a trailer up, or see who is following. They are fixed where they are, not adjustable, and only the vehicle you are driving
          has live ones; you see them when you look forward. You are not in the picture, but the trailer and everyone else close enough to see are.
          One mirror is drawn at a time, in turn, so each one's picture moves on a few times a second rather than every frame. To keep them cheap they
          leave out what is too small or too far off to see in a mirror, they are given a fixed slice of each frame, so a slower computer draws them less
          often rather than running slower, and while you and everything near you stand still they are drawn less often still. If a mirror seems to cost
          you frames, the Tune tab's "Mirrors" folder turns them off, or gives them less time with its time a frame.`,
        tip: 'The Tor and the Crag, the Yak and the cars have working mirrors: look at them when you back a trailer.',
      },
      {
        q: 'Why does it spin its wheels in the mud?',
        a: `The Farm 300 and Bruin start every game in 2WD. <kbd>G</kbd> switches to 4WD (the rocker on the bars), which grips in the mud at the cost of a
          little steering. The Bruin's diff lock (<kbd>U</kbd>) pulls hardest of all in the mud but pushes wide on grass; the Yak and the Moorlands have
          a 4WD lever and a diff lock too. The RB300 and the loan quad are always four-wheel drive; the Hornet and Adder are rear-wheel drive only.`,
        tip: 'The Farm 300 and Bruin start in 2WD. Press G for 4WD before the mud, not in it.',
      },
      {
        q: 'Why are the Hornet and the Adder on smaller wheels, closer together?',
        a: `Because the sport quads they are modelled on are. Both run on small 20-inch tyres, and the Hornet's wheels sit closer together than a farm
          quad's. The Adder is about as wide as the farm quads but shorter, its nose and tail tucked in close over the wheels. The seat, the bars and the
          pegs are where they always were, so you sit on them just as before.`,
      },
      {
        q: 'How do I go gently, or just give it a little throttle?',
        a: `Tap <kbd>W</kbd>. The throttle opens the longer you hold the key: a quarter at first, wide open a little over a second later, and it snaps shut
          when you let go. Short taps creep you along or blip the engine; hold it down for everything it has.`,
        tip: 'Tap W for a little throttle; hold it down for the lot.',
      },
      {
        q: 'Why won\'t the brakes work after the ford?',
        a: `Wet brakes barely bite. Drive through the ford or a deep puddle and for a few seconds the quad runs on when you brake. Keep dabbing
          <kbd>S</kbd> as you go and they dry quickly; just driving dries them in about half a minute. Brake early after water. The parking brake still holds.`,
        tip: 'After the ford the brakes are wet. Dab S as you ride to dry them.',
      },
      {
        q: 'Why do the brakes fade on the steep bank?',
        a: `Hold <kbd>S</kbd> down all the way down a long hill and the drums heat up. After eight seconds or so of it they barely bite, and Amy or Jess
          on the back will say they can smell them. Easing off lets them cool. The better fix is a low gear: on a manual, come off the throttle in first or
          second and the engine holds you back (a lot in first, little in fourth), so you hardly need the brake. Change down before you tip over the top,
          not halfway down. The automatics have no gears to use, so stop and let them cool, or dab rather than hold.`,
        tip: 'Down a long hill, use first gear and let the engine hold you back. Held brakes get hot and fade.',
      },
      {
        q: 'Why is the tractor (or Yak, or Moorland) coughing and dying on a very frosty day?',
        a: `In a hard frost the diesel waxes: it goes thick in the filter. A diesel left out in the open, especially with the engine off, loses power, runs
          roughly and cuts out, and when it is really waxed it won't start at all. Nothing is broken. Warm it: a running engine melts the wax, and so does a
          milder spell or the sun. Quicker, take the yellow bottle of diesel anti-gel off the bottle shelf in the barn (<kbd>E</kbd> to pick it up), look at the
          vehicle and hold <kbd>E</kbd> to treat the tank. Treated fuel won't wax and clears what has. Keep it in the barn on a hard frosty night and it is
          fine. Petrol quads never wax.`,
        tip: 'A diesel dying on a hard frost has waxed. Warm it up, or treat the tank with the anti-gel off the bottle shelf.',
      },
      {
        q: 'Why won\'t the tractor (or Yak, or Moorland) start after I filled it up?',
        a: `If a diesel runs out of fuel, air gets into the fuel line, and it won't start again just because there is fuel in the tank. Fill it from the
          green can first, then put the toolbox down by it and look at the bleed screw for "Bleed the fuel at the lift pump" (or pick it from the bench menu), and it is done by hand on the engine: the 10 mm spanner
          held on the bleed screw on the fuel filter slackens it (the 13 mm slips), then hold <kbd>E</kbd> on the lift pump to work its lever a stroke at a time, about six seconds in all, and let go
          once the line reads bled. Let go early and what you have done stays done, but the job ends with air still in. Then the 10 mm held on the bleed screw again does it up: let go at the
          click, or its thread strips and lets some air back in. Then give it the glow plugs and start it as usual. Amy knows what is wrong and says so. Petrol quads never need it.`,
        tip: 'A diesel that ran dry needs bleeding: once there is fuel in, slacken the bleed screw and hold E on the lift pump.',
      },
      {
        q: 'Why won\'t the throttle open (or shut) on a frosty morning?',
        a: `On a frosty morning a quad left out in the open can have a frozen throttle cable. Either it won't open past a crack, so the engine idles and
          you can't go anywhere, or it opens and then stays open when you let go. Don't fight it. Keep the engine running and the heat will free it in a
          minute or two (a warm engine is quicker), or wait for the sun, or the day to warm up. Quads in the barn or lean-to never freeze, and one left out
          in a hard frost with the engine off can freeze again. If it is stuck open, switch off.`,
        tip: 'Frosty morning and the throttle will not move? The cable is frozen. Let the engine run, or wait for the sun.',
      },
      {
        q: 'Why does my quad drag, then clunk?',
        a: `Some quads have stood so long that a brake binds, as if the handbrake were half on. It drags until a few metres of riding free it with a clunk,
          and then it is fine. It is nothing you did, and there is nothing to fix.`,
      },
      {
        q: 'How do I brake gently?',
        a: `Tap <kbd>S</kbd>. The brake squeezes in the longer you hold the key: the first moment is only a light brake, and it reaches full braking
          about a second later. Let go and it comes straight off. Short dabs slow you gently; hold it down to stop hard.`,
        tip: 'Tap S for a little brake; hold it down to stop hard.',
      },
      {
        q: 'It rolled away on its own.',
        a: `Every vehicle starts with its parking brake on (on a quad it is the left brake lever, squeezed in and held by a red catch, so look at the
          bars rather than for a message), but if you get off without setting it (<kbd>Space</kbd>) it can roll on a slope, and
          the girls will say whose fault it was. Stop on a bank off the throttle and it rolls back too: hold <kbd>S</kbd> or set the brake.`,
      },
      {
        q: 'I’ve tipped it over.',
        a: `<kbd>T</kbd> puts it back on its wheels. Side-on across a steep bank a quad rolls at about 35 degrees of lean (sooner with someone on the
          back), and nose-up it goes over backwards past about 45. Ride straight up the banks, not across them.`,
      },
      {
        q: 'What happens if I jump off while it’s moving?',
        a: `Above walking pace the quad carries on without you, at the same speed and steering, until it crashes, tips, stalls or runs dry. To stop a
          runaway, look at it and press <kbd>K</kbd>, or catch it once it's down below a jog and get back on. Get off stood still with the throttle
          open and it stays revving as if the cable had stuck. Leave a girl on the back of a runaway and she's either terrified or delighted.`,
      },
      {
        q: 'Can I take it through the ford?',
        a: `Slowly. Above about 15 mph the bow wave drowns the engine, and a drowned quad drips for a while afterwards.`,
        tip: 'Take the ford slowly: above about 15 mph the bow wave drowns the engine.',
      },
      {
        q: 'How do I take the ford fast, or cross the stream when it is up?',
        a: `Fit a snorkel to a Moorland. Park it in the big bay at the barn, open the workbench and choose "Fit a snorkel": cut the hole, run the pipe up
          past the screen, bed the joints in with sealant and clamp the hose on, letting go of the last two holds inside their windows. The air then comes in over
          the roof, so the shallower water is nothing at any speed and the ford at most a splutter. It does not make the Moorland a boat: hit the ford
          flat out when the stream is up after rain and it can still drown. Skimp on the sealant or the clamps and a joint leaks, so more gets in. It is fitted for good and the farm
          keeps it. Only the two Moorlands can have one; a quad's intake is under the seat, so take it slowly.`,
        tip: 'A snorkel, fitted at the barn workbench, lets a Moorland take the ford fast.',
      },
      {
        q: 'How do I fit a snow blade, and work it?',
        a: `Only the RB300 takes one. Park it in a bay at the barn, open the workbench and choose "Fit the snow blade": bolt the mount plate up between
          the front wheels, slide the push frame on, lift the blade on and do the angle pin's nut up, letting go inside the window, then hook the lift strap on to
          the winch. Let go too early or hold on too long and the pin is sloppy, so the blade rattles about on it as you drive. From the seat, <kbd>T</kbd> lets
          the blade down onto its skids or winds it back up on the winch, which you hear working it; with a trailer on the hook <kbd>T</kbd> is the trailer's.
          On foot, <kbd>E</kbd> at the blade pulls the angle pin and drops it in the next hole: straight, angled left or angled right. The farm keeps the blade on
          from day to day, with its angle, and it starts each day wound up. The same row on the workbench takes it off again.`,
        tip: 'The RB300 takes a snow blade at the barn workbench: T lets it down or winds it up, E at it sets its angle.',
      },
      {
        q: 'What does the snow blade do to the snow?',
        a: `Let it right down and drive the RB300 forward through snow and it scrapes a strip as wide as the blade, leaving the ground under it bare
          or thinly dusted. Go over it again and it comes up cleaner. The snow it shifts piles up in a ridge along the side it throws to: angle the blade left
          and it all goes to your left, right and it goes right, and straight it spills half each way. Angled, it clears a narrower strip. The deeper the snow
          the bigger the ridge, and the harder the engine works pushing it, so go steady in deep snow. Snow packs onto the blade's face as you push and slides
          off when you wind it up. The cleared ground grips like bare ground, and the ridge is deeper snow than the field round it. Fresh snow falling fills a
          strip back in over a few minutes, and once the snow has all melted the farm forgets where you ploughed; nothing of it is kept from day to day.`,
        tip: 'The RB300\'s snow blade, let down, clears a strip and throws a ridge to the side it is angled.',
      },
      {
        q: 'Why is clearing the snow on the chalkboard?',
        a: `On a morning that starts with snow lying, clearing the yard and the drive goes on the chalkboard on top of the day's other jobs, and Jess
          asks you to do it when the girls tell you about the day. Fit the snow blade on the RB300, let it down and push the snow off the yard and along the
          drive. Once about half of the yard and the drive together is clear, the job comes off the board and pays like the others; it doesn't matter how
          you share it out between them. Fresh snow falling fills your strips back in, so on a day it keeps snowing, keep going. It doesn't go up on a day
          without snow, and nothing of it is kept for the next day.`,
        tip: 'On a snowy morning, clear the yard and the drive with the RB300\'s snow blade for the job on the chalkboard.',
      },
      {
        q: 'How do I fit snow chains?',
        a: `The Moorlands carry a set for each wheel in a canvas bag in the back. With snow lying or falling, stop, get off and look at a wheel: hold
          <kbd>E</kbd> to lay the chain over the tyre, hook it and pull the tensioner shut, and the links clink while you work. It takes a while, and longer
          the colder it is, as your fingers go numb. Let go and the job waits for you, until the vehicle moves. Hold <kbd>E</kbd> at a chained wheel to take it
          off again. The bag goes flatter as the sets come out. Chains on, a wheel grips in snow nearly as well as on bare ground, and leaves the chain's ladder
          pressed into the snow behind it. The farm remembers which wheels have them on.`,
        tip: 'Snow chains are in a bag in the Moorlands: hold E at a wheel in the snow to fit one.',
      },
      {
        q: 'Why take the snow chains off?',
        a: `Off the snow they clank on the road, grip a little less than the tyre would on its own, and wear: both the chains and the tyres under them, which
          wear much faster in chains on tarmac. On the snow they do neither. A set worn right through still helps in the snow, but only about half as much as a
          new one. Take them off once the snow has gone.`,
      },
      {
        q: 'What are the tracks round the farm, and where do they go?',
        a: `The farm has its own ways round. The stone track leaves the yard two ways: north, through the gateway into Top Field (by default: each farm deals its own names for its fields, so yours may differ from these answers, and the farm map, <kbd>M</kbd>, writes them on) and along the hedge to the farm gate of the Old Pit, and south, down Hay Meadow beside the sheep field, over the farm bridge at the head of the river and on into Brook Meadow. It is two wheel ruts of compacted chippings with a grass crown between, a few potholes holding water and a drainage grip cut across it here and there; it is gravel under the tyres, with a little less grip than grass and more than the pit's, and it never wears into mud. The farm bridge is a sleeper deck on stone abutments with steel tube rails and a "Weak bridge" plate: it is solid, so ride across it. The boundary track is a grass track round the inside of the farm, about 14 m in from the hedge, with a gateway wherever it goes through a hedge, and it is never steeper than 20 degrees. It goes round the outside of the Old Pit's fence. On Hill Pasture it leaves the boundary, because the banks on the hill's west side are far too steep for a track: it comes down the gentle east end of the hill, beside the cones of the climb, and runs west along the foot to the green lane's ford, where it crosses the stream and goes up the lane, so the west side of the hill and the west half of its top have no track. It crosses the east brook in Low Ley by a ford of its own, a shallow raised bed with a worn landing down each bank, which you wade. It is two bare wheel lines in the grass, and it ruts up in the wet like the green lane does. Inside each arable field there is a 6 m headland of grass where the crop never grows, which you can ride. The girls take the tracks when they can. \`tp me to stonetrack\`, \`farmbridge\`, \`boundarytrack\`, \`brookford\` or \`headland\` takes you there.`,
        tip: 'The stone track runs north to the pit and south over the farm bridge; a grass track rings the farm.',
      },
      {
        q: 'How do I get over the east brook on the boundary track?',
        a: `Ride straight through it. Where the boundary track comes down the farm's east side through Low Ley it fords the brook: the bed is built up into a level shallow about 6 m wide with only about 20 cm of water over it, and both banks are worn down into a muddy landing, so a quad goes down one, through and up the other. Either side of the ford the brook is deeper and steep-sided, so keep to the track. \`tp me to brookford\` puts you on the track just north of it.`,
        tip: 'The boundary track fords the east brook in Low Ley: keep to the track and ride straight through.',
      },
      {
        q: 'Where is the river, and how do I cross it?',
        a: `The river is in Brook Meadow, the big open pasture south of Hay Meadow: through the gateway on the stone track's way south, at the meadow's north-west corner. It runs east with the land, wide and in bends. Willows stand along both banks, the cattle's drinking places are poached bare, and a river gate of hung boards shuts the water in wherever it crosses a boundary. Cross at the crossing, between the white posts: both banks are cut down to a muddy landing with gravel up it, and the water over the bed there is only a wade. The river runs in pools and riffles, and the crossing is its first riffle: the pools between are deep enough to drown an engine.`,
        tip: 'The river is in Brook Meadow, through the gateway on the stone track\'s way south. Cross it between the white posts.',
      },
      {
        q: 'Why are the river\'s banks so steep in places?',
        a: `The water sits well below the field, as a real lowland river's does. On the outside of each bend the current has cut the bank into a steep face of bare earth; on the inside it has dropped a low bar of gravel that slopes gently down to the water. So the easy ways down to the water are the crossing, the gravel bars and the cattle's trodden drinking places, and the cut banks are best left alone. The brook it runs on into past the meadow has small steep banks of its own and a stock fence along it, open where the boundary track fords it and at one gap half-way.`,
      },
      {
        q: 'What is that sound by the river?',
        a: `The river itself: water babbling over the stones at the crossing and the other riffles (loudest at the crossing) and a low murmur along the deep pools, louder when the stream is up after rain and while it rains. By day you will hear rooks in the trees, a wagtail's quick "chis-ick", a moorhen calling from the reeds and the willows rustling when the wind is up. You hear it from about 40 m away, coming from wherever the water is nearest.`,
        tip: 'Listen at the river after rain: it runs louder when the stream is up.',
      },
      {
        q: 'Why does the river go down in steps?',
        a: `It runs in pools and riffles, as a real river over gravel does. A pool is a still, dark, deep stretch, a metre and more deep, whose surface hardly falls. At its foot the water spills over a riffle: a short shallow run over the stones, narrower, with a gravel bar showing on one side and broken pale water on top, where the surface drops a foot or more to the next pool. The land falls fastest below the crossing, so there the pools are short and a riffle comes every few lengths of a quad; lower down, where it is flatter, there is one long still pool. The crossing is the first riffle. A riffle is a wade, about 0.4 m deep, so you can ride through one at a walk; take it fast and the bow wave goes up the intake, as in the stream. The pools drown an engine however slowly you go in. <code>tp me to riffle</code> puts you on the bar beside the first riffle below the crossing.`,
        tip: 'A riffle is a wade at a walk. The pools either side of it are deep enough to drown any engine.',
      },
      {
        q: 'Where is Back Lane, and what is on it?',
        a: `Back Lane is an old single-track road that leaves the public lane at the north, runs round the farm's north and west, goes through a ford, over the hill's shoulder in two hairpins and along the south, and rejoins the lane below the village. Hedges line both sides, a strip of grass runs down the middle on the west and south, and a white diamond sign marks a passing place every 190 m or so. Cars, vans and tractors use it now and then, so expect to meet one. <code>tp me to backlane</code> takes you onto it in the console.`,
        tip: 'Back Lane is single track: pull into a passing place when something comes the other way.',
      },
      {
        q: 'Why did the car on Back Lane stop?',
        a: `On a single track two vehicles can only pass at a passing place. The one with a passing place on its left, nearest, pulls in and waits until the other has gone by, and one with no bay either side creeps past. One behind another going the same way keeps its distance and waits behind it while it waits in a passing place, as a passing place holds only one. If you stop on the road, they wait for you. Pull into a bay yourself, on your left, and they carry on.`,
      },
      {
        q: 'Can I get off Back Lane into the farm\'s fields?',
        a: `Yes, through its field gates: there is one across from each of the farm's gateways along the north and west, standing open. A ditch runs along the low side of the west stretch at the foot of the hedge, but it is piped under each gateway, as a real one is, so you drive straight off the tarmac and through the gate with no drop on the way. The ditch also swings out round each passing place, and the passing places are laid level with the road, so pulling into one is as smooth as staying on the road.`,
        tip: 'Back Lane\'s ditch is piped under its field gates: drive straight off the tarmac and through.',
      },
      {
        q: 'What is the A-road, and why does the screen go black when I pull out onto it?',
        a: `The farm's public lane bends round in the north and runs out to the A-road, the big road down the valley, a wide two-lane road with a white dashed centre line and cat's eyes. The village street meets it too. Nothing is walled off: each road simply carries on into the distance. But there is nothing for you in town today, so cross a junction's give-way line onto the A-road, or the lane's southern line before it leaves the farm's land, and the picture fades to black and puts you, on foot or on whatever you are riding, about 25 m back up the road you came along, facing home, stopped. A girl with you says why. On your own you get a note: "Nothing needs doing in town today."`,
        tip: 'Pull out onto the A-road and you are turned round, facing home. A girl with you says why.',
      },
      {
        q: 'Who uses the lane, and what is by it?',
        a: `The lane is a proper two-lane road, wider than Back Lane, with a dashed centre line, and other people use it: vans, cars and the odd tractor go by, and the post van and the neighbour turn in from the A-road to call at the farm. Along it there are the pair of cottages on its east side, a field gateway in the neighbour's hedge, a yellow grit bin on the bend and, at the end of our drive, a postbox on its post and a bin stand. At each junction with the A-road there is a give-way sign, a fingerpost (Kelby 4 miles up the A-road, Ashwell 3 miles down it, and Haddon 6 miles on down the lane), a grit bin or a heap of grit, and the national speed limit sign across the way. The A-road has its own traffic: cars, vans and lorries going by at 50 to 60 mph. They are only for show and never come onto the farm.`,
        tip: 'The A-road is for show: its cars and lorries go by at 50 to 60 mph and never come onto the farm.',
      },
      {
        q: 'Can I take Back Lane\'s ford flat out?',
        a: `You can, but it is the stream running over the road on a concrete bed, 0.18 m deep when it is dry and deeper after rain (the depth post by it has the marks). Rush it when the stream is up and the engine can drown, as in the river. Take it slowly.`,
        tip: 'Back Lane\'s ford gets deeper after rain. Read the depth post, then go slowly.',
      },
      {
        q: 'Where does the footpath off Back Lane go?',
        a: `The fingerpost and the stile on the west side, on the Moor's open stretch just before the southern cattle grid, point up the hill to Upper Thornby (1 mile). You can see its roofs and church tower from the ridge, over the wall, but it is too far to reach: the path crosses the Moor to a ladder stile in the ridge wall, and climbing it turns you round.`,
      },
      {
        q: 'Why can\'t I ride through the stile on Back Lane?',
        a: `A stile is for walkers, so it is solid to anything on wheels, quad, mini moto or car, and you can't climb it on foot yet either. It stands where the lane's west side is open to the Moor, so go round it: the common is open on either side of it.`,
        tip: 'Back Lane\'s stile is solid. It stands on the Moor\'s open side, so go round it.',
      },
      {
        q: 'What is the Moor, and what is up there?',
        a: `The Moor is the open common beyond Back Lane's west side, climbing about a hundred metres to a drystone wall along the ridge. It is rough going: heather (brown most of the year, purple in August and September), bracken on the lower slopes (green in summer, rust in autumn), cotton grass and rushes in the wet flushes (white in June), gritstone outcrops and boulders, a couple of cut peat banks and sheep tracks worn pale through the heather. The stream the farm's river grows from rises at a spring on it. The trig pillar and a cairn stand on the ridge. Back Lane crosses it with nothing fenced on the common's side, between two cattle grids with a "Cattle grid" and a "Sheep on road" sign each way, and a bridle gate beside each grid. The moor gate in the hill pasture's wall opens onto the lane. <code>tp me to moor</code>, <code>ridge</code>, <code>stile</code> or <code>moorgrid</code> takes you there in the console.`,
        tip: 'The Moor is open common: ride up the sheep tracks to the ridge and its trig pillar.',
      },
      {
        q: 'Can I get stuck on the Moor, and what lives up there?',
        a: `Yes. The wet flushes, the bright green patches of moss and cotton grass, are bogs: ride into the middle of one and a quad loses its grip and sinks, the same as the farm's other bogs, so go round them (the girls on the back warn you). The ground is rough everywhere else but it holds. From May to September a flock of about a dozen sheep grazes the common and wanders onto Back Lane between the cattle grids, so take the lane gently; they bolt from a quad. In spring (March to June) curlews and skylarks call over the heather by day, and the wind is always stronger up there than in the valley. Each cattle grid rattles and shakes a quad as it crosses, like the drive's. Jess wants to open the throttle on all that room, and Amy would rather you did not.`,
        tip: 'Wet green flushes on the Moor are bogs, and sheep graze the lane from May to September.',
      },
      {
        q: 'What happens at the stile in the ridge wall?',
        a: `The footpath from the farm ends at a ladder stile over the ridge wall, and the way on is to Upper Thornby, an hour over the top. You never go over: walk up to the stile and the screen fades to black and puts you back down the slope, facing home. A girl with you says why ("Upper Thornby is an hour over the top"); on your own you get a note. The wall itself is solid for every vehicle all along the ridge.`,
      },
      {
        q: 'What happens if I miss the posts and ride into the river?',
        a: `Outside the posts the river's pools are deep, a metre and more, and over the intake whatever speed you are doing, so the engine drowns within a
          second or two, however slowly you go in. Only its riffles, the short shallow runs of broken water between the pools, are a wade. Reverse out, then let it drain (about 45 s standing, quicker running with the throttle open) before it will
          start. A snorkel only lets in less; it does not keep a Moorland clear of water that deep. The girls will have something to say, and a girl with you,
          stood near or riding on the back or beside you, warns you about the pools as you come down to the crossing.`,
        tip: 'Outside the white posts the river\'s pools are deep enough to drown any engine, at any speed.',
      },
      {
        q: 'Why is the road shining?',
        a: `It has been raining. Tarmac takes the rain at once and holds it: the drive, the lane and the village's streets go dark and glossy, and they mirror the sky,
          most of all when you look along them. It dries slowly, in patches, a good deal faster in sun and wind than under cloud, and the cold keeps it wet. Frost, snow and mud on the road hide the shine. Wet tarmac grips less than dry, but the wet grass and mud beside it are worse.`,
        tip: 'A shining road means a wet one: it dries in patches, faster in sun and wind.',
      },
      {
        q: 'Why is the ford deeper than it was?',
        a: `The stream comes up with the rain. After a few minutes of steady rain it stands higher, runs browner and faster, and the ford is nearly twice as deep, so a quad drowns more easily in it. It drops back over ten minutes or more once the rain stops. Wait for it to go down, or cross very slowly. A girl nearby will tell you when it is up and when it has gone down.`,
        tip: 'After rain the stream rises and the ford drowns engines more easily. Wait, or go very slowly.',
      },
      {
        q: 'How do I jump the ramp?',
        a: `There's a plank ramp in Home Ground with a long run-up behind it and room to land ahead. Hit it straight and fast and keep the bars
          straight in the air. The bucket list counts a jump, a long one and a clean landing.`,
      },
      {
        q: 'How does the mini moto ride?',
        a: `Like a bike, not a quad: the bars ask for a lean and the lean turns it, and faster corners need more lean. Power in a deep lean pushes the
          rear out (ease off and it comes back), and grabbing the brake mid-corner tucks the front. Overdo either, or lean hard in the mud, and it goes
          down: <kbd>T</kbd> or <kbd>E</kbd> beside it picks it up. Under walking pace a foot is down, so it can't fall.`,
      },
      {
        q: 'Can a girl ride on the back of the farm bike?',
        a: `Yes, the Shepherd is the one bike with room for two. Look at the back of its long seat and press <kbd>E</kbd> to sit behind a girl, or let her sit
          behind you: she holds your waist when you are in front and the strap across the seat when nobody is. It rides like the mini moto, bars asking
          for a lean, but with her on the back it is slower to get over, holds its lean a little firmer and goes down a little sooner if you push it.`,
        tip: 'The Shepherd (the farm bike) has room for a girl on the back. Ease into the corners.',
      },
      {
        q: 'Will the girls ride the mini moto?',
        a: `Jess will. Ask her to drive it from the wheel menu and she has a go: slow and wobbly at first, braver the longer she is on it, and
          sooner or later she comes off on the grass and lies there laughing. The bike stays on its side until you pick it up with <kbd>T</kbd>.
          The next go is steadier and quicker, and she comes off less. Amy won't touch it and says so.`,
      },
      {
        q: 'Do I have to lean on the old three-wheeler?',
        a: `No, there's no key for it. Your weight goes to the inside of a corner as you steer, a moment behind the bars. Ease into corners and it stays up.`,
      },
      {
        q: 'Why did the old three-wheeler fall over?',
        a: `One front wheel and a tall seat. Turning hard over about 8 m/s would roll it, but you lean into the corner by yourself as you steer, and that holds it up to about 12 m/s. Faster than that, or with the bars flung over late, it goes. Slow down for corners.`,
      },
      {
        q: 'How do I see the dash properly?',
        a: `Look down at the dash and hold <kbd>V</kbd> to lean in to it. Hold <kbd>C</kbd> (or the middle mouse button) to look back over your shoulder.
          Most quads' own dashes show very little, as on the real machines; fit an accessory pod with the toolbox to see revs, fuel and temperature.`,
      },
      {
        q: 'Can I get a closer look at something down the lane?',
        a: `Hold <kbd>V</kbd> in any seat, at the controls, on the back or on a bench: what you're looking at comes about three times closer, and you can look about with it held. Let go and it eases back. Looking down at the dash from the controls, it leans you in to the dash instead. On foot <kbd>V</kbd> pushes a quad. On a gamepad it is <kbd>D-pad up</kbd> at the controls (the left trigger is the brake there) and <kbd>LT</kbd> on the back.`,
        tip: 'Hold V in any seat to look closer at what is ahead.',
      },
      {
        q: 'Is there a horn?',
        a: `Hold <kbd>L</kbd>. A girl sat on or driving a quad nearby beeps back (Jess always, Amy usually).`,
        tip: 'Hold L for the horn. The girls beep back.',
      },
    ],
  },
  {
    id: 'fuel',
    title: 'Fuel and oil',
    entries: [
      {
        q: 'How do I refuel?',
        a: `Find a jerry can (the map shows them), pick it up with <kbd>E</kbd>, look at the vehicle and hold <kbd>E</kbd> to pour. Refill the
          can by holding <kbd>E</kbd> at the green petrol tank. <kbd>G</kbd> puts it down; you can't ride holding it.`,
      },
      {
        q: 'Can I carry a jerry can or the toolbox on a quad?',
        a: `Yes, on the rack over the back wheels of the Farm 300, Bruin, RB300 and the other quads with one. Carry the jerry can or the toolbox up to it and press <kbd>E</kbd> to stand it
          on the rack. With it there, tap <kbd>E</kbd> to take it off again, or hold <kbd>E</kbd> to do up the orange strap (hold again to undo it and take the load). A strapped load never
          moves, but the weight makes the quad slower to pick up speed and to stop: the can is a bit heavier than the toolbox. A load left unstrapped shuffles about with the shake of the
          engine and slides off the back if you brake hard or hit a big bump, and it lands on the ground for you to pick up again. A strapped load is still on the rack the next day. The
          rack takes one load at a time, and not while a girl's mug of tea is on it.`,
        tip: 'Carry a jerry can on a quad: E puts it on the rack, hold E straps it down. Unstrapped, it slides off over bumps.',
      },
      {
        q: 'It coughed and died with fuel in the tank.',
        a: `On ON the tap can't reach the last couple of litres. Flick it to RESERVE (<kbd>F</kbd>) when it starts to cough, and head for fuel.
          Some games a quad starts below its reserve and only runs on RESERVE until it's filled.`,
        tip: 'Coughing and dying? Flick the fuel tap to RESERVE with F and go for fuel.',
      },
      {
        q: 'What do the two-strokes need?',
        a: `The Hornet, Adder, kids' quad, mini moto and three-wheeler run on pre-mix, about 50:1 oil in petrol. There's a yellow can of pre-mix
          somewhere on the farm, and a cream bottle of two-stroke oil on the bottle shelf in the barn: hold <kbd>E</kbd> on the bottle with a can in your hands to add oil. Straight
          petrol in a two-stroke runs hot (the needle climbs into the red and it pinks), nips up and in the end seizes solid. Too much oil, or pre-mix in a four-stroke, smokes like a bonfire
          and fouls the plug. The prompts tell you what's in the can you're holding; nothing tells you what's in a tank except how it runs.`,
        tip: 'The two-strokes need pre-mix. Straight petrol will seize them.',
      },
      {
        q: 'How do I stop a two-stroke fouling its plug?',
        a: `Treat the pre-mix with plug-saver. The small red bottle stands on the bottle shelf in the barn: carry the yellow can over and hold
          <kbd>E</kbd> on the bottle for a few seconds, or carry the bottle to the can, look at the can and hold <kbd>E</kbd>. The prompts then call the pre-mix "with plug-saver". Fill a two-stroke from that can and
          its plug loads up far less when it idles, or when the pre-mix is a little oily. It lasts as long as the treated fuel does: top the tank up with
          ordinary petrol and it thins out, and once that fuel is burnt it is gone, so treat the can each time you mix it. It doesn't help a flooded
          engine or too much choke; for those, open the throttle while you crank.`,
        tip: 'Two-stroke plug keeps fouling at idle? Treat the pre-mix with the red plug-saver off the bottle shelf.',
      },
      {
        q: 'What about red diesel?',
        a: `The dark green bowser holds red diesel, for the tractor and the Yak, with a dark green can somewhere about the farm. Diesel in a petrol quad
          is slow poison: it runs rougher and weaker, smokes grey and stalls for good at about a fifth diesel. Petrol in a diesel does the same the other
          way. Put the toolbox down by it and look at the tank cap for "Pump out the tank and carb" (or pick it from the bench menu): the tank cap off by hand, hold <kbd>E</kbd> there to pump the
          wrong fuel out into a can, then the float bowl's drain screw (the cross-head screwdriver) or a diesel's fuel filter drain (the flat one) held open and held again to do it up, let go at the
          click, and the cap back on. Then fill it with the right fuel. Water in the fuel is a different job: that one drains at the tap.`,
      },
      {
        q: 'Why is my quad coughing and cutting out, and what is the glass bowl on the tap?',
        a: `Probably water in the fuel. A jerry can left out in the rain collects some, and an old tank can have it too; the can's prompt says when it has.
          Water is heavier than petrol, so it settles in the little glass bowl under the fuel tap, which goes cloudy and brown as it fills. While there is
          room in the bowl the quad runs fine; once it is full the water gets to the engine and it misses, loses power, is hard to start and cuts out.`,
      },
      {
        q: 'How do I get water out of the fuel?',
        a: `Put the toolbox down by the quad and look at the sediment bowl for "Drain the water at the tap" (or pick it from the bench menu). It is done by hand under the tap: <kbd>E</kbd> on the sediment bowl puts a tray
          under it, the flat screwdriver held on its drain screw lets it run until the fuel comes clean, and held again does it up (let go at the click, or the thread strips and the bowl weeps).
          On the old bike it runs out at the fuel line, by its clip. It lets the water out of the bowl, the tank and the carb, with a little petrol, and the quad runs again at once. Keep the cans under the barn roof or the lean-to when it rains and it will not happen. Amy
          spots it and says so; Jess blames the quad. A diesel has no bowl and no tap, so there is nothing to drain.`,
      },
      {
        q: 'How do I check the engine oil?',
        a: `On a four-stroke (the Farm 300, Bruin, RB300 and loan quad, the tractor, the Yak, both Moorlands and the three cars), stand at it and press <kbd>Y</kbd> to pull the
          dipstick (on a Moorland or a car, lift the bonnet first and stand at the front; on the Yak, tip its bed up). The first pull is smeared all over from the splash, so press <kbd>Y</kbd> to wipe it on the rag, again to push it home and pull it
          out again, and look at the oil on it against the two marks: between them is right, under the bottom one wants some. Its colour says how old the
          oil is, honey when fresh and black when it is overdue a service. <kbd>Y</kbd> once more puts it back. To top up, carry the oil bottle over from the bottle shelf in the barn and hold <kbd>Y</kbd>, or park near wherever it stands. One of them burns oil each game
          and puffs smoke on the overrun. Run one low and the tappets tick, then it knocks, and dry it seizes.`,
        tip: 'Tappets ticking? Check the oil with Y. One four-stroke burns oil every game.',
      },
      {
        q: 'How do I get at the engine on the Tor, the Crag or a car?',
        a: `Lift the bonnet first. Walk round to the front and press <kbd>E</kbd>: it comes up on its hinges at the windscreen and rests on a thin stay,
          the Tor's with the spare wheel still strapped on it. With it up and you stood at the front you can pull the dipstick (<kbd>Y</kbd>), top up the
          coolant, put the battery back in or boost it from the pack, and open the toolbox on it. With it shut the prompt says "Open the bonnet first",
          and with it up but you round the side it tells you to go round to the front. <kbd>E</kbd> at the front again drops it. Left up, you can hardly
          see the road from the seat, and a girl who sees you get in shouts before you drive off. The farm remembers it left up.
          The cars (Amy's Finch, Jess's Griffin and your Vauclair) are the same: <kbd>E</kbd> at the nose lifts the bonnet onto a rod from the panel behind
          the grille, over the engine across the car. The Finch has a small petrol four under a big round air cleaner, the Griffin an injected one under a
          black plastic cover, and the Vauclair a tall diesel with its four injectors along the front and a big air box. On each the dipstick's handle is
          the bright yellow or orange one at the front of the engine.`,
        tip: 'On the Tor, the Crag and the cars the engine is under the bonnet: E at the front lifts it.',
      },
      {
        q: 'Where is the Yak\'s engine?',
        a: `Under its bed, as on the real one: the three-cylinder diesel lies across the frame behind the seat. Tip the bed up with <kbd>T</kbd>, stood
          beside it or from the seat, and look down into the bay under it: the rocker cover with its oil filler, the injectors, the air cleaner across the
          front, the CVT's black cover down the left, the yellow dipstick and the fuel filter with its water trap on the right rail. The dipstick
          (<kbd>Y</kbd>), the toolbox and the air filter need the bed most of the way up; with it down the prompt says "Tip the bed up first".
          The Yak's bonnet covers the cooling instead: <kbd>E</kbd> at the front lifts it, as on the Tor, over the radiator's cap, the coolant's
          reserve tank, the brake fluid and a storage tray, and topping up the coolant needs it up. The battery is under the left end of the bench,
          so it needs neither.`,
        tip: 'The Yak\'s engine is under its bed: T tips it up to get at the dipstick and the toolbox. Its bonnet is for the coolant.',
      },
      {
        q: 'Where is a quad\'s battery, and its air filter?',
        a: `Under the seat, as on a real quad. Stand at the back of any four-wheeled quad and press <kbd>E</kbd>: you pull the seat catch under the rear
          rack, the back of the seat lifts off its hook, and you set it upside down on the ground beside the quad. Underneath are the back of the fuel tank,
          the air box with its lid clipped down and the snorkel running forward, the top of the engine and its wiring, the battery strapped into its rubber
          box with a red and a black boot on its terminals, and on the farm quads a roll of tools. With the toolbox you can then take the battery out or put it
          back, clean its terminals and clean the air filter, and you can fit a battery or boost it from the pack; with the seat on, those say "Take the
          seat off first". <kbd>E</kbd> at the back again puts the seat back on. Nobody can ride it while the seat is off: a girl you ask to get on tells you
          so. The farm remembers a seat left off.`,
        tip: 'A quad\'s battery and air filter are under its seat: E at the back takes the seat off.',
      },
      {
        q: 'How do I tell what is really in the tank?',
        a: `Stand at the quad and press <kbd>U</kbd> to take the filler cap off and look in at the fuel slopping about, with a torch once it is dark. Press
          <kbd>U</kbd> again to dip a stick in and hold it up: it is wet as far up as the fuel comes, so wet halfway is half a tank. <kbd>U</kbd> once more
          puts the cap back. Nothing tells you in words; you read the stick. A gauge that sticks or reads high can say half with a splash left, so dip it
          when a quad's gauge looks too good. Amy dips the tank of a quad whose gauge she knows is wrong before she rides it, and writes the gauge in her
          logbook. Jess rocks the quad on its wheels and listens to it slosh, which tells her plenty from next to nothing and not much else.`,
        tip: 'Gauge looks too good? Press U at the quad to dip the tank and see what is really in it.',
      },
      {
        q: 'I put too much oil in. What happens?',
        a: `Keep holding <kbd>Y</kbd> by the bottle past the top mark and the pour carries on, so you can overfill it. Over the mark the dipstick shows it, the
          exhaust smokes blue even on a light throttle, and the longer you work it the more oil gets blown into the air box, which leaves it sluggish and
          rich. Park away from the bottle and hold <kbd>Y</kbd> to let the extra out at the drain plug until it is back at the line; the air box dries out
          over a few minutes after that. A job at the bench does the same. Amy drains an overfilled one before she rides it.`,
        tip: 'Over the top mark on the dipstick? Hold Y away from the oil bottle to drain it back.',
      },
    ],
  },
  {
    id: 'mud',
    title: 'Mud, weather and the ground',
    entries: [
      {
        q: 'I’m stuck in a bog.',
        a: `Go into a bog slowly, or stop in one, and it drags you down. Not too deep: rock it, forwards, backwards, forwards, and each change of direction
          works it looser. Too deep: use the RB300's winch (look at the RB300's hook, <kbd>E</kbd> to take it, walk it over, <kbd>E</kbd> on the stuck
          quad, then hold <kbd>X</kbd> by the RB300 to wind in), or the tractor's tow chain. Next time, charge it with a run-up. A girl who has bogged her
          own quad calls for you instead (see the next question).`,
        tip: 'Stuck? Rock it: forwards, backwards, forwards. Each change of direction works it looser.',
      },
      {
        q: 'Why are the girls covered in mud?',
        a: `Riding on a muddy quad splashes them, the girl on the back most, and more through puddles. It shows on their skin and on their clothes: wellies
          caked round the foot and splashed up the shin, and shorts, coats and tops spattered on the back, with the front much cleaner. Wet mud is dark
          and glossy; it dries pale and flakes off, quicker while they walk about. Stubble dust dulls their clothes and hair. The hose takes it all off.`,
        tip: 'The girl on the back gets the muddiest. The hose washes the lot off her.',
      },
      {
        q: 'Why are the girls\' cheeks pink?',
        a: `The weather and the ride show in their faces. On a frosty morning their cheeks go pink high up, their noses and ears pinker, and the rest
          of their faces paler; wind and a fast ride on a quad bring up the same pink on a mild day. On a hot afternoon an even warm flush comes up
          across their faces and the backs of their necks. It comes up over a minute or so and takes a few minutes to fade, so it is still there
          after the ride. Jess has freckles across her nose and cheeks, more of them in summer.`,
        tip: 'Pink cheeks on the girls? It is cold, or you have been going fast.',
      },
      {
        q: 'Why can I see the girls\' breath?',
        a: `It is cold. Below about 7 °C a girl's breath shows as a small white puff from her mouth when she talks or laughs, and after she has jogged
          somewhere she puffs for a few seconds while she gets her breath back. On a frost it is thickest. The wind takes each puff off and it is gone
          in a second. Yours shows too, now and then at the bottom of the view, quicker when you have been running.`,
        tip: 'See the girls\' breath when they talk? It is under about 7 °C out there.',
      },
      {
        q: 'Why is the green lane so rutted?',
        a: `Everything that rides down the lane takes the same line, so it wears faster than the fields, and rain makes it worse. Ride it through a wet day
          and the ruts deepen into a bog where the tyres go. Dry weather brings it back, slowly, and about half the ruts are still there the next morning.
          Keep to the drier edge, go steadily and don't spin the wheels.`,
        tip: 'The green lane ruts up through a wet day and takes days to dry. Keep steady and off the wheelspin.',
      },
      {
        q: 'How do I get the RB300 up a bank or out of a bog when it won’t start?',
        a: `Look at the hook on the RB300's front and press <kbd>E</kbd> to take it, walk it to a tree (look at the trunk, within about six metres, and press <kbd>E</kbd>), then
          hold <kbd>X</kbd> by the RB300 or sitting on it. The cable draws tight and the RB300 pulls itself up to the tree with its brakes off, engine running or
          not, and stops a couple of metres short. It groans when it is working hard. <kbd>E</kbd> on the same tree takes the hook off. The hook also goes on the
          tractor, the cars, the Tor, the Crag and the UTV: those are too heavy to drag, so the RB300 winds itself up to them instead. Any other quad is still dragged
          to the RB300.`,
        tip: 'Take the winch hook with E, hook the tree with E, then hold X by the RB300: it pulls itself up, engine or no engine.',
      },
      {
        q: 'Why won’t the winch pull the tractor?',
        a: `It is far too heavy for the little winch (2,000 kg against 6.5 kN), so it is only an anchor: the cable goes tight and the RB300 moves to the tractor.`,
      },
      {
        q: 'Amy or Jess is up on her quad waving and shouting. What do I do?',
        a: `She has bogged it (or tipped it over) and can't get out. Bogged, she stands up on the footboards and waves; tipped, she climbs off and waves
          beside it. She shouts where she is ("I am stuck by the ford!"), and the farm map rings her in red while she waits. Go to her. For a bog, hold
          <kbd>V</kbd> by the quad to shove while she works the throttle (that is enough unless she is in deep), or hook the RB300's winch or the tractor's
          chain on it as usual. For a tipped quad, look at it and press <kbd>E</kbd> to right it. She remembers it: coming quickly earns you more of her
          good opinion, and leaving her sitting there for three minutes costs you some. If nobody comes in about four minutes she gives up and gets down.`,
        tip: 'A girl waving and shouting is stuck. Shove her bogged quad with V, winch it, or right a tipped one with E.',
      },
      {
        q: 'Why is Amy suddenly wary of driving, or Jess so keen to race?',
        a: `The girls remember how things went. A girl who has bogged or tipped a quad is warier of driving, the big vehicles and the hill for a while, and a girl who has
          won a race, a drag, a clean cone round or a record climb is keener to do it again. It only nudges what she picks for herself; she still does what you ask. Now and
          then she says so as she sets off ("Not after last time"). The feeling fades over about a quarter of an hour (Jess forgets sooner than Amy), and half of it is
          still there next time you load the farm.`,
        tip: 'A girl who bogged her quad is warier of driving for a while; one who won a race is keener to race.',
      },
      {
        q: 'What is the briefing at the start of the day?',
        a: `A few seconds after you load in, Amy reads out the day: first, on a farm that remembers, how yesterday ended (a falling-out
          that was not made up, with Jess cutting in, or a key left on and a flat battery this morning), then the weather and what the barn's forecast board says of it, which quad is
          playing up (or that none is), and what she has in mind. Jess then adds hers. Stay within earshot to hear it. It is the quickest way to know what to look at first.`,
        tip: 'Amy briefs you soon after the game loads: how yesterday ended, the weather, which quad is playing up and what the girls fancy doing.',
      },
      {
        q: 'Why does a girl keep going back to the same thing all day?',
        a: `Each girl starts a game with something loose in mind for the day: Jess might want the ramp, doughnuts or a race, Amy a proper cup of tea, the cones or the Land
          Rover out. She says so in the briefing at the start ("I am jumping that ramp today. Watch me."), and she is keener on it all game, so she picks it more often than she
          otherwise would. It only nudges what she picks for herself, and a new game deals her a new one.`,
        tip: 'Each girl starts with something in mind for the day and says so early on. She keeps drifting back to it.',
      },
      {
        q: 'Where are the bogs?',
        a: `Two on the track and one in the low ground of the field, dark churned patches with a wet shine, all on the map. New ones form wherever quads
          keep driving over wet grass, and rain swells them, so late in a long game the field isn't the one you started with.`,
      },
      {
        q: 'How do I wash a quad?',
        a: `Pick up the hose on its reel at the end of the petrol tank (<kbd>E</kbd>; it reaches 25 m) and hold <kbd>E</kbd> at the quad: the wheels come
          clean first, then the bodywork. <kbd>G</kbd> puts the hose back. Mind where you point it.`,
      },
      {
        q: 'Why won’t the hose get the old dirt out of the corners?',
        a: `That dirt is years old. Every vehicle shows its age: paint and plastic rubbed through on the sharp edges, colour faded by the sun, rust
          starting in the folds of the metal and old dried mud packed into the nooks where parts meet. Washing takes off the day's mud, not the
          years. Fresh mud gathers in those same nooks first. Where hands and feet go is worn differently: the gear knob and the pedal rubbers
          polished smooth, the footboards rubbed, the edge of the seat you slide onto gone shiny. The newer vehicles (the loan quad above all)
          are clean; the three-wheeler and the barn find are the worst.`,
        tip: 'Hosing takes off today’s mud, not the years: the old dirt in the corners and the rust stay.',
      },
      {
        q: 'Does a quad look older the more I use it?',
        a: `Yes, on a farm that remembers. Every hour its engine runs wears the edges and the places hands and boots go a little further; stood out
          in the open, rain brings the rust on and sun fades the plastics, and each night left outside adds a little more. Under a roof it keeps
          as it is. It is slow: a fortnight of ordinary use shows beside a new one. Nothing takes it back off, and a buyer offers less for a worn
          body, as the show's judge marks it down.`,
        tip: 'Park under a roof: rain and sun only age a body out in the open.',
      },
      {
        q: 'Does mud get inside the cars and Moorlands?',
        a: `No. Mud builds up on the outside, on the wheels, arches, sills and doors, and the inside of the cab stays clean: seats, dash, carpet, and the
          painted door panels, pillars and roof lining too.`,
      },
      {
        q: 'Why are the girls muddy, and how do I clean them up?',
        a: `Riding behind a muddy quad splashes their jeans, the girl on the back most of all, and dry stubble throws dust in their faces and hair.
          Amy minds and says so; Jess thinks it is hilarious. It dries and flakes off slowly, quicker while they walk about, or you can
          hose them (hold <kbd>E</kbd> with the hose pointed at her) and take the consequences. Going round the puddles helps.`,
      },
      {
        q: 'Why has mud appeared on my view, and how do I wipe it off?',
        a: `On a quad, the mini moto, the three-wheeler or the tractor, riding close behind another vehicle on the mud, through a puddle or the ford
          at speed, or fast in hard rain splatters your view. Press <kbd>X</kbd> to wipe: the first wipe only smears it wide and thin, the second
          clears the smear, and raindrops go in one. Left alone it dries and drops off in a few minutes. The Yak, the Moorlands and the cars
          have a windscreen, so your view stays clean: the rain lands on the glass instead, and <kbd>X</kbd> works their wipers. Hanging back, or going round the puddles, keeps it off.`,
        tip: 'Mud on your view? Press X to wipe it. Once smears, twice clears.',
      },
      {
        q: 'Where do I get a helmet and goggles, and do I need them?',
        a: `On the hooks on the barn's south wall, inside the door: yours (red), your goggles, and the girls' own helmets when they are not wearing them.
          Look at a hook and press <kbd>E</kbd> to put yours on, and again to hang it back up. You do not need them, but Amy minds if you ride an open
          vehicle without a helmet and says so, and thinks better of you when you put one on. Goggles keep most of the mud off your view, and show a
          rubber frame round the edges. They stay on, and are remembered from one day to the next, until you hang them up.`,
        tip: 'Helmet and goggles hang inside the barn door. Press E at the hook. Amy minds if you ride without.',
      },
      {
        q: 'Can I hear Amy and Jess coming up behind me?',
        a: `Yes. When you walk, your boots sound like what you are walking on: concrete in the yard and the barn, a crunch on the stone tracks, a squelch in
          the mud and round the puddles, a rustle in the Dutch barn's straw, and softer on grass. The girls make the same sounds when they walk, quieter than
          yours, and you can only hear them within about six metres, so you know one is behind you before you turn round. Stand still and the steps stop,
          and riding makes none.`,
        tip: 'Your boots, and the girls\', sound like the ground: concrete, gravel, mud, straw. Hear one coming up behind you.',
      },
      {
        q: 'Why does Amy keep going on about my helmet?',
        a: `Riding a quad, the mini moto, the three-wheeler or the tractor without a helmet, moving, with Amy close enough to see, gets you a telling-off,
          and then not again for a couple of minutes. Fetch yours from the hooks in the barn and she will say thank you instead. Jess does not mind.`,
      },
      {
        q: 'Why are the girls\' helmets lying about?',
        a: `Each girl fetches her helmet from the hooks and wears it on an open vehicle, then mostly takes it off again as soon as she gets off: Amy
          puts hers neatly on the seat, Jess drops hers on the grass or wears it pushed back on her head. They pick it up again when they get on, if
          it is near. A helmet left on a seat falls off if the vehicle drives away, so if you take their quad, expect it in the grass. Amy would like it hung up, and
          if one has been lying about for a while she will go and hang it on its hook herself.`,
      },
      {
        q: 'How do the girls put their helmets on?',
        a: `By hand, over a couple of seconds, wherever it goes on: at the hooks or sat on the quad as they get on. Both hands lift it from in front of
          her up over her head and down onto it, then she does the chin strap up, then Amy pulls her goggles down over her eyes and Jess pushes hers into
          place up on the front of the shell, where she wears them. She keeps her head still while she does it and nothing else has her hands.`,
        tip: 'The girls take a couple of seconds to put a helmet on: lift it over, do the strap up, then the goggles.',
      },
      {
        q: 'Why do the girls sound muffled sometimes, and echoey in the barn?',
        a: `A girl with her helmet on talks through it, so she sounds duller until it comes off (a helmet pushed back on Jess's head does not count). In the
          barn, a girl's voice rings off the walls, strongest when you are both inside and fainter through the doorway.`,
      },
      {
        q: 'Why is she pointing at that quad?',
        a: `Because that is the one she is talking about. Stood about with her hands free, a girl points at a quad when she tells you what is wrong with
          it (a soft tyre, a slipping belt, an engine that sounds tired), and at you when she greets you back ("there you are") or after you have
          sprayed her. Otherwise she may just talk with her hands, bigger the louder she gets: Jess does it nearly all the time, Amy now and then.`,
        tip: 'When a girl points at a quad as she talks, that is the one she means.',
      },
      {
        q: 'How do the girls hold things?',
        a: `In their hands, fingers closed round them. A jerry can, the toolbox or a lunch bag hangs from her fist by its handle, an oil bottle is
          held round its body, and a mug of tea she carries has her fingers through its handle. Sat with a mug she holds it in both hands to warm
          them, and at the flask she holds that in both hands too, tipped to pour, before it goes down beside her. Her phone sits in her palm
          with her fingers round its edge, screen to her face, or held against her ear on a call. Her hands have three grooves between the
          fingers, on the back and the palm, so you can see them close round what she holds.`,
        tip: 'Watch a girl carry the jerry can: her fingers close over the handle, not round thin air.',
      },
      {
        q: 'Where do the girls put their feet when they sit on something?',
        a: `Somewhere they would really go, never through what they are sat on. On the back of a quad their feet go up on the front corners of
          the rear fenders, knees up (on the farm bike, on her own pegs); side-saddle, she sits over towards that side with her feet together on
          the fender top. On the front rack they rest on the bumper or hang over the nose. On a
          straw bale she sits forward on its shoulder with her legs down its face, on the fence on the top rail, and on a log by the bonfire, the
          rock at the top of the hill, a pub bench or the hut's bunk her feet are on the ground. On the tractor's wheel arch she sits forward of its top, legs hanging in front
          of the wheel, and on the bale trailer her feet rest on the ramp lying on the bed.`,
        tip: 'Sat on a straw bale, a girl perches on its front edge so her legs hang down its face.',
      },
      {
        q: 'What is she doing with her hands when she starts a quad?',
        a: `Working its controls, the same ones you use. Sat on it or stood beside it, her hand goes to the key and turns it, she glances down at
          the dash as it lights, puts her hand to the choke if it is cold, then to the starter. On a quad with a flat battery and a pull-start,
          Jess crouches by the cord's handle and yanks it, out and up, as many times as it takes. Riding a manual, her left toe goes to the gear
          lever by the footboard for each change, under it and up for a higher gear, on top and down for a lower one, and now and then she looks
          down at the dash as she rides along. On the ride-on mower she sits back in its seat with her hands on the wheel and her feet on the
          footplates.`,
        tip: 'Watch a girl start a cold quad: key, a look at the dash, the choke, then the starter.',
      },
      {
        q: 'Will the girls tidy up after me?',
        a: `Amy will, when she has nothing better to do. A gate you opened and walked away from (a minute or so with nobody near it) she shuts. A jerry can
          you left more than a few metres from where it lives she picks up and carries back. And a helmet lying on the ground she hangs on the hooks in the barn.
          She leaves the drive clear for the visitors, and never takes the can you have only just put down. Jess leaves things where she drops them,
          and tells you so.`,
        tip: 'Amy puts left-open gates, stray cans and helmets on the grass back where they belong. Jess does not.',
      },
      {
        q: 'Why is the puddle white, and why did my quad slide across it?',
        a: `On a freezing day the puddles on the track freeze over. Ice grips like glass, so a quad on it slides and the wheels just spin: slow down
          before it, or go round. It won't hold for long. Each wheel that crosses it cracks it a little more, with a sharp crack and white lines, and
          then it gives way with a splash. The puddle under is an ordinary puddle, so slow down for that too. Thin ice, a heavy quad and speed
          break it sooner. The open water stays open for a minute or two, and when the day warms up the ice melts.`,
        tip: 'A white puddle on a frosty day is ice: no grip at all. Slow down, or go round.',
      },
      {
        q: 'Do the ponds and the river freeze too?',
        a: `The ponds do. On a freezing day the Wet Meadow's pond, the wood's, the pit's and the small one in Far Field ice over, grey-white with
          darker clear patches, cracks, bubbles and the odd leaf caught in it, and the reeds round them go white. The ice stops short of the bank,
          where a strip of open water and slush stays. On the ice a quad slides like it does on a frozen puddle and stays dry, but it won't
          hold for long either: a wheel cracks it and then breaks through, and that hole is ordinary water, deep enough to drown the engine and soak the
          brakes if you go in fast. The rest of the pond stays frozen.

          The river and the stream never freeze across: they run. In a hard frost, a few degrees below freezing, a white shelf of ice grows out
          from each bank, and the water in the middle stays open, so the ford is as wet as ever. A shelf gives way under a wheel almost at once.
          The girls notice a frozen pond, and Jess will tell you it will hold a quad.`,
        tip: 'A frozen pond is slippery and dry until you break through. The river never freezes in the middle.',
      },
      {
        q: 'Why is everything white, and how do I get the frost off the seat?',
        a: `On a freezing morning the grass has a frost on it and so do the seats. Drive or ride across the grass and your tyres melt a dark track
          through it, which stays melted. A seat clears when someone sits on it, in a few seconds, though it is a cold start to the day. As the
          day warms up the frost thaws, and on a cold evening it comes back after dark, on the grass and on any seat nobody is sitting on.`,
      },
      {
        q: 'Which way is the wind blowing, and what does it do?',
        a: `Each game has its own wind, a different way every time, and gusts come and go. Watch the exhaust smoke, the dust off the stubble or the rain and
          snow: they all lean downwind. The hedges and trees rock in it, and the weather vane on the barn's roof turns into it. Foggy days are the stillest; rainy and
          overcast ones are the windiest.`,
      },
      {
        q: 'Why is it snowing, and why is my quad sliding about?',
        a: `Snow comes in winter, and now and then in the weeks either side of it, on a frosty or cold day. Snow settles on the ground in patches that join up the longer it falls,
          and the seats turn white too (sit on one to clear it). The roofs, hedges, trees, fence posts and everything else that faces up whiten too, a little ahead of the ground,
          and so does the far country. A quad left standing in it gathers a layer on its rack and mudguards, and it slides off as you ride. Your tyres leave tracks that stay, but the quad grips less and drags more
          on snow, so brake early and take bends gently. It melts slowly if the day turns mild, and rain washes it away: the tarmac clears first, and while it goes the bare roofs and walls look dark and wet. A frosty start
          is harder in the cold, so use the choke.`,
        tip: 'Snow means less grip: brake early, take bends gently, and use the choke on a cold start.',
      },
      {
        q: 'What is the mist in North Field?',
        a: `On a cool, still morning (about six games in ten) a low mist lies in North Field's hollow, where the
          damp collects. It is thickest just after sunrise and burns off over the next couple of hours, sooner if the day is warm. Wind
          and rain blow it away, so if there is none to see, it was too late in the day, too breezy or too warm.`,
      },
      {
        q: 'Why was there a rainbow, and why can I not find one?',
        a: `A rainbow can follow a shower while the sun is out: look for it in the sky opposite the sun, once the rain has eased. The lower the
          sun, the taller the bow, so you will not see one around midday. It fades after a few minutes. It needs a real shower and clear sun,
          so it will not appear on a dull day or when it is still pouring.`,
      },
      {
        q: 'What time is it?',
        a: `Look at the clock on the barn wall, past the end of the workbench, or the clock on a dash that has one. Each game starts at its own
          time, some in the morning and some in the afternoon, and the day runs on about twelve times faster than real time, so a morning
          start reaches dusk in about forty minutes and an afternoon one in ten or so. Beside the clock are a thermometer and a barometer (the
          barometer drops before rain comes on) and, hung under them, the forecast board.`,
        tip: 'The clock on the barn wall tells you how long until dark; the barometer beside it drops before rain.',
      },
      {
        q: 'Does the weather change during the day?',
        a: `Sometimes. Most days stay as they began, but about two in five turn: a fine morning clouds over to rain by the afternoon, a grey
          one drizzles, a wet one clears, fog burns off. The sky eases across over a few minutes, the rain follows part-way through, and a wet
          turn cools the day a little. The barometer on the barn wall falls as it turns. Snow is the exception and stays what it is. A thunderstorm always blows over, within an hour or two of the game's clock.`,
        tip: 'Some days turn: a fine morning can go to rain by the afternoon. Check the board in the barn.',
      },
      {
        q: 'What happens in a thunderstorm?',
        a: `Rarely (about one game in thirty) the day starts as a storm: the sky goes dark, the rain is heavy, the wind gets up and lightning
          flickers across the sky with thunder after it, later the further off it was. The closer ones crack and make the girls jump. It
          never strikes anything and it can't hurt you or a quad, and it blows over to rain after a few minutes. Amy won't get on a quad
          or drive in it (she gets off one stood still, and says why); Jess loves it and would go out in it. The girls without
          somewhere to be run for the barn doorway as they do in any heavy rain, or get into a cab. Wait it out in the barn, or ride
          on with Jess if you like.`,
        tip: 'In a thunderstorm Amy will not ride: wait in the barn for it to blow over, or take Jess out.',
      },
      {
        q: 'How do I read the forecast board?',
        a: `It hangs in the barn under the clock, on the north wall past the end of the workbench. It has three chalk pictures, for the morning,
          the afternoon and the evening, with the part of the day it is now boxed and the ones gone by faded. Plan the jobs round it: do the
          muck before the rain it shows, or wait for the sun it promises. Amy reads it and tells you what it says; Jess hardly looks.`,
        tip: 'The forecast board under the barn clock shows morning, afternoon and evening. Plan the jobs round it.',
      },
      {
        q: 'Why was the forecast wrong?',
        a: `It usually isn't, but it is only a forecast: now and then it promises a change that never comes, or misses one that does. The sky
          and the barometer are the truth. When it turns on you, the girls say so, and Jess enjoys it.`,
      },
      {
        q: 'Why is it getting dark?',
        a: `The day goes on. Late in the afternoon the sun gets low in the west and the light turns golden, then it sets and the dusk fades into
          night, and the night stays for the rest of the game. Stars and the moon come out. It gets colder too, so a mild afternoon can end in a frost. In the dark the
          headlights really light the way, the barn light comes on (if the generator is running), and the girls start saying they want to go in.`,
      },
      {
        q: 'Are there stars and a moon at night?',
        a: `Yes. Once it is properly dark the stars come out, and the moon rises in the east, crosses the south and sets in the west. Each game
          has its own phase. A full moon comes up at about sunset, is highest at midnight and lights the farm well enough to ride by without
          headlights on a clear night; a thin crescent or a new moon gives hardly more than starlight. Cloud hides the stars and dims the moon,
          so on an overcast night you will want your lights.`,
        tip: 'A full moon on a clear night is bright enough to see the farm by; cloud hides it.',
      },
      {
        q: 'Do the headlights actually light anything?',
        a: `Yes. A lit headlamp throws real light on the ground and on whatever's in front of it, as bright as that vehicle's lamps are: the old
          quads' lamps run off the engine, dim and yellow at tickover and brighter with the revs, and flicker on a rough engine. The Moorlands
          and the Yak have a light switch. In daylight you barely see it; after dark it's the only way to see where you're going.`,
        tip: 'After dark, rev an old quad and its headlights brighten.',
      },
      {
        q: 'Why do things in the barn throw shadows at night?',
        a: `With the generator running and the strip lights on, the lights cast real shadows: the bench and what is on it, the shelves, the desk,
          the jumper rail and the helmets, a vehicle in the bays or over the pit, and you. With the generator off the lights go out and so do their shadows.`,
      },
      {
        q: 'How do I fit spotlamps for riding at night?',
        a: `Park a quad or a Moorland in its bay at the barn, open the workbench and choose "Fit a pair of spotlamps". Bolt the stalks on, mount the lamps, do the wiring up snug and aim them: let go of each hold inside its window, or they come out
          pointing low and off to one side. They are fitted for good, and the farm keeps them from one day to the next. The tractor, the Yak and the
          cars can't have them.`,
        tip: 'Spotlamps are a job on the barn workbench, for quads and Moorlands.',
      },
      {
        q: 'How do I switch the spotlamps on?',
        a: `Press <kbd>9</kbd> while you are on the vehicle. The key must be on, and they only run off the battery, so a weak battery dims them and
          they load it more than the headlights do. They throw a narrow, bright
          beam a long way down the field, much further than the headlamps. <kbd>P</kbd> is still the headlights.`,
      },
      {
        q: 'Why are the girls jumpy after dark?',
        a: `A bang, a backfire, a pheasant bursting out of the hedge or a crack of thunder all startle them more in the dark: they notice it from
          further away and jump more often, and they say so ("What was that?"). Amy and Jess are both a bit jumpy, Amy more so. It's worse the
          darker it is, so a full moon helps and so do spotlamps.`,
      },
      {
        q: 'How do I get some light to work by in the dark?',
        a: `Ask a girl: "Light me up" on her wheel, after dark. She fetches something with headlights (a Moorland or the Yak if there's one
          about, otherwise a quad), drives it round to a few metres off facing you, and leaves it running with the lights on. Most of the time
          she then moves over to the passenger side (or onto the back of a quad); otherwise she gets out and stands by it. Amy does it without
          being asked if she sees you working at a quad or a gate in the dark for a while. Ride off, walk away, or tell her "That'll do" on her
          wheel and she puts it away.`,
        tip: 'After dark, ask a girl to "Light me up" and she brings a Moorland round to shine its lights on you.',
      },
      {
        q: 'Why do the girls want to go in?',
        a: `It's dark and getting cold. As the light goes they say so, and once it's dark they'd rather wait in the barn doorway or sit in a
          Moorland with the heater on than stand about outside. Ask them out from their wheel and they'll still come.`,
      },
      {
        q: 'Why is my exhaust dripping and puffing white?',
        a: `A cold engine on a cold morning makes water as it burns fuel, and the cold pipe turns it to white vapour and drips it out of the tip. It is
          nothing wrong. Once the engine has warmed up the pipe dries out, the drips stop and the vapour thins to a haze. On a mild afternoon it barely shows at all.`,
        tip: 'White puffs and drips from the pipe on a cold morning is just water. It stops when the engine has warmed up.',
      },
      {
        q: 'Does the weather matter?',
        a: `Yes. Rain wets the ground, and wet grass and especially wet mud are slipperier and the bogs worse. It's colder in the morning and after dark than
          in the afternoon. Cold days want more choke, longer to warm
          up and drain batteries faster; a hard frost whitens the grass and the seats (your tyres melt a track through the grass, and sitting on a seat clears it). Dry stubble throws up dust that clogs air filters fast. Hot, sunny days make the
          air-cooled quads overheat sooner if you work them hard standing still or crawl through mud, and a hot one pinks when you open the throttle. The Adder,
          the Bruin, the cars, Moorlands, Yak and tractor have radiators: they stay cool idling and riding along on any day, but hold the revs up hard while
          standing still and they get hot, quicker on a hot day. Only the tractor never does.`,
      },
      {
        q: 'Why is my quad losing power and rattling on a hot day?',
        a: `It's too hot and pinking. The air-cooled quads (Farm 300, Hornet and RB300, and the little ones) get hot worked hard standing still or crawled
          through the mud with the throttle open, sooner in the sun: the small two-strokes in about two minutes flat out, the farm four-strokes in about four.
          Hot, they pink when you make them work, pulling away or climbing, not while they sit idling, so you hear it when you open the throttle. Ride along at
          a decent speed to cool it. Some engines never pink: the old Plover and the Clipper's garden engine get hot and lose power but don't rattle. The Adder
          and the Bruin have a radiator and a fan instead, and cope with idling and riding, but hold their revs up standing still and they get too hot (in a
          couple of minutes on the Adder, about four on the Bruin), and then they lose power. The Bruin's screen flashes a thermometer when it does; the
          Adder's dash has no gauge, so you feel the power go, or see it on an accessory pod.`,
      },
      {
        q: 'Why does my hot quad only rattle when I open the throttle?',
        tip: 'A hot air-cooled engine pinks when you work it, not idling. Ease off or ride it along to cool it.',
        a: `Pinking is the fuel going off too early in a hot cylinder, and it happens when the engine is working: pulling away, climbing, or revved hard.
          Let a hot engine idle and it goes quiet, though it is still hot (the needle stays in the red until it cools). Revving it free makes it pink a little,
          pulling a load a lot. It loses power the same way, worst while you work it.`,
      },
      {
        q: 'Will an air-cooled quad cut out if it gets too hot?',
        tip: 'An air-cooled quad never cuts out from heat: it pinks and loses power. Ride it along to cool it.',
        a: `No. Only an engine with a radiator cuts out from heat. A hot air-cooled quad pinks (a metallic rattle) as you work it, runs rough and loses more power
          the hotter it gets, with the needle in the red, but it keeps going. Ride it along to cool it. A two-stroke run short of oil is another matter: that nips up and
          seizes, which is the oil, not the heat.`,
      },
      {
        q: 'Where does each vehicle show that it is getting too hot?',
        tip: 'On the Bruin a thermometer flashes at the top right of its screen when it is too hot, and a fuel pump lights at the top left on reserve.',
        a: `It depends on the dash, as on the real machines. The Bruin has a thermometer at the top right of its screen that flashes about twice a second
          when it is too hot, and a fuel pump at the top left that lights on reserve; both are faint outlines until then, and they light for a second when
          you turn the key. The loan quad has temperature bars on its screen and a red thermometer lamp beside it, and an amber fuel pump lamp under that.
          The Yak has a red thermometer lamp in the row under its speedometer. The tractor, the Tor, the Crag and the cars have a temperature needle that goes
          into the red, with a red lamp or the gauge's own symbol lighting red as it does. The Farm 300, the RB300, the Hornet, the Adder, the Plover, the Clipper
          and the little ones show nothing: you hear it pinking or feel the power go. Fit an accessory pod with the toolbox and it shows it on any quad: the analogue one with
          its needle and a red lamp, the digital one with its top bar turning red and its thermometer flashing red.`,
      },
      {
        q: 'The temperature needle is in the red on a car or the tractor. What is wrong?',
        tip: 'Needle in the red on a car? Stop revving it and let it idle. If it stays there, it is low on coolant or the thermostat has stuck.',
        a: `The gauge reads the engine's real temperature. On anything with a radiator (the cars, the Tor, the Crag, the UTV and the tractor, and a pod fitted to the Adder or the Bruin) it reads the
          coolant: cold at the day's temperature, the middle at about 88 °C, the red from about 108 °C where it starts running too hot, and the top at about 126 °C
          where it cuts out. On the air-cooled quads it reads the metal of the engine instead, the middle when warm and the red where it starts to pink.
          A healthy cooling system keeps the needle in the middle idling all day in the sun and riding along. What it can't cope with is revving hard while
          standing still: with no air through the radiator the fan can't keep up. The Adder gets hot in about two minutes, the Bruin, the cars and the Yak in about four,
          the Moorlands in about five, and the tractor, built for standing work, never does. Let it idle and it comes back down. Keep revving on a warm day and
          it boils over, throwing out most of its coolant onto the ground under it, where it leaves a damp patch for a few minutes, and then it needs
          topping up from the coolant bottle before it will cool. If it is in the red without
          that, something is wrong: the coolant is low (look for a damp patch on the ground under it) or the thermostat has stuck shut, which can be there from
          the start or come on after a long run. With the coolant all gone it gets hot in about a minute even idling, on any day.
          It loses power and runs rough and steams if it gets worse, from the radiator: through the grille and from under the front of the bonnet on a car, the Moorlands,
          the Yak or the tractor, from behind the front rack on the Bruin and from the nose of the Adder's shroud, never from the cab. An air-cooled quad's engine is under the seat, so it steams from there. Near the top it boils over, at about 122 °C with the radiator full, spitting out most of
          what is left, and only then does it get hot enough to cut out, and won't start until it has cooled for a minute or two. Low on coolant it boils
          over sooner, as a low system holds less pressure: nearly dry, it boils at not much over 100 °C. The red
          lamp or red symbol on the dash lights as the needle goes in. Switch it off and let it cool. Then take the blue-green coolant bottle (it stands on
          the bottle shelf in the barn), look at the vehicle with the engine off and cool, and hold <kbd>E</kbd> to top up. With the radiator full, keep holding it and the
          coolant flushes through, which frees a stuck thermostat. A weeping hose keeps weeping until it is mended at the workbench, which also changes the thermostat.`,
      },
      {
        q: 'Why won\'t it let me pour coolant in?',
        a: `Not while the engine is running or still hot: the cap would spit scalding water. Switch it off and wait a minute or two. An air-cooled quad has no radiator to fill.`,
      },
      {
        q: 'What does the tarmac road do?',
        a: `It grips harder and rolls easier than grass, and the tyres squeal on it. Mud you carry onto it from the track leaves slippery brown smears
          until the rain washes them off. The public lane and the village's road, pavements, car park and garage forecourt count as hard ground too, so
          they grip, squeal and wipe your tyres clean the same way. The smears are only drawn on the drive, though they still make the lane slippery.`,
      },
    ],
  },
  {
    id: 'fixing',
    title: 'Keeping them running',
    entries: [
      {
        q: 'How do I know something’s wrong?',
        a: `Mostly by feel and sound; nothing on screen tells you. A slow puncture pulls the bars towards the soft tyre. A slipping belt (only on a quad with a belt, not a gearbox) flares the revs and
          hardly goes. A sticking throttle lingers after you let go, then sticks for good. A dirty carb hunts and runs rough. A worn clutch on a manual quad flares the revs when you pull away or climb, hardly drives, and smells hot. A split intake boot makes the idle rise and fall by itself and the exhaust pop when you lift off (not on a diesel). Valve clearances that have worn wide make a four-stroke tick from the top of the engine. A hard knock on a post or a bad landing can bend a track rod (the bars pull to one side and a front wheel points out of line) or a rim (a wheel wobbles). A stretched chain (the sport quad, mini moto and three-wheeler) slaps over bumps and can jump off. Worn engine mounts (on any vehicle, but you feel it most on the tractor, the Yak and the Moorlands) shake more through the seat and clonk when you stab the throttle. The girls see what you can't:
          ride off and one behind you may shout about smoke or a soft tyre. Amy's logbook on the workbench records what she has found.`,
        tip: 'Read Amy’s logbook on the workbench: it is always true, unlike what Jess tells you.',
      },
      {
        q: 'Why does the tractor, the Yak or the Moorland shudder, and why has it started clonking?',
        a: `Their engines sit on rubber mounts, so the engine rocks on its own: a shudder at idle, and a lurch as it starts and stops. That is normal. If it
          has got much worse and clonks when you go on or off the throttle, the mounts have perished. The toolbox's "Nip up the engine mounts", on the mounts with the box down by it, tightens them by hand where it stands: the socket set
          held on the mount bolts slackens them, <kbd>E</kbd> on the mounts packs a washer under the worst, and the socket set held again nips them up (let go at the click, or a bolt strips and
          nothing is better). The workbench renews them for good.`,
      },
      {
        q: 'What is that slapping from the sport quad, the mini moto, the farm bike, the old three-wheeler or the old bike?',
        a: `Those five are chain driven. A chain oils off as you ride and stretches until it hangs slack, and a slack one slaps the chainguard over bumps. Left
          alone it gets worse until a handful of throttle makes it jump off the sprocket: the engine races and nothing drives the wheels.`,
      },
      {
        q: 'How can I tell by looking that a chain is worn?',
        a: `Look at the chain and sprockets on the left of the quad, low down between the engine and the back wheel. A good one is dark, oiled and taut, with square teeth on the sprockets. As it stretches the bottom run sags
          and then the top, the teeth wear thin and hooked like shark fins, and a dry chain turns orange with rust. A chain that has jumped off the sprocket hangs loose from the back one. Mending it at the workbench tightens
          it up in front of you.`,
        tip: 'A slack chain sags, its sprocket teeth hook and it rusts when dry. The workbench takes the stretch out.',
      },
      {
        q: 'How do I put a chain back on, and how do I stop it coming off?',
        a: `In the yard, put the toolbox down by the quad and press <kbd>E</kbd> on the chainguard for "Put the chain back and oil it": you do the bench's chain job by hand where it stands (below), with the
          socket set brought out in the box, and it is left rough, enough to ride home. To take the stretch out properly, use the workbench's "Adjust and oil the chain" (pick it with
          <kbd>W</kbd> and <kbd>S</kbd>), done on the vehicle itself: the 10 mm spanner takes the chainguard off, <kbd>E</kbd> on the chain lifts it and shows how slack and how dry it is,
          hold the socket set on the rear axle nuts to slacken them, hold the 13 mm spanner on the chain adjuster to draw the axle back to about a finger of play (let go at the click, or it
          is bar tight), hold <kbd>E</kbd> on the chain to oil it, then the socket set does the nuts up (past the click one strips) and the 10 mm puts the guard back. Done carelessly some of
          the slack comes back.`,
      },
      {
        q: 'I hit a post and now it pulls to one side, or a wheel wobbles. What happened?',
        a: `A hard hit on a gatepost or wall, or a bad landing off the ramp, can bend a track rod or a rim. A bent track rod pulls the bars towards its side and
          you can see the front wheel pointing out of line; a bent rim makes its wheel wobble and costs you a little drive. The harder the knock, the likelier
          and the worse. Braking hard or bumping something slowly does no harm. You can't mend either in the yard: use the workbench's "Mend the crash damage"
          (the <kbd>[</kbd> key). Look it over first and it will tell you which wheel, then take the wheel and rod off, straighten the rod or fit a straight rim
          (firm, not forced) and do the nuts up. Done carelessly it comes back a little bent.`,
        tip: 'A pull after a hard knock is a bent track rod: the workbench straightens it.',
      },
      {
        q: 'A mudguard has cracked. Can I get a new one?',
        a: `No: there are no new plastics to buy. A hard hit, a bad landing off the ramp or rolling a quad can crack a mudguard or the front plastics right
          across, and you can see it: a dark jagged crack with the plastic gone pale round it, mud packed in, and the piece past it sitting a little lower.
          A hit cracks the side that took it (the front plastics if you went in nose first), a landing the front, and a roll the side it went over on. A gentle
          bump never does. It changes nothing about how the quad goes. The fix is a bodge: at the workbench, "Cable-tie the cracked plastic" has you look it
          over, drill a hole either side of the crack for each tie (steady, not forced) and pull the cable ties tight (tight, not snapped). The ties stay on for
          good, and the farm remembers them.`,
        tip: 'A cracked mudguard is held with cable ties at the workbench. There are no new plastics to buy.',
      },
      {
        q: 'Why does Amy keep going on about my mudguard?',
        a: `She can't stand a bodge. Each time she comes up to a quad that has a plastic held with cable ties, she tells you what she thinks of it. Jess
          doesn't mind them at all.`,
      },
      {
        q: 'How do I give a quad a full service?',
        a: `Park it in the bay, switch it off, take the toolbox to the bench and press <kbd>E</kbd>. The "Full service" row is at the top of the menu, above the groups of jobs, and it is picked when the menu opens: press <kbd>E</kbd>.
          It takes you through the jobs that quad has, in order: the spark plug (it uses one from the shelf), the air filter, the oil (the pre-mix on a two-stroke, the
          sump on a four-stroke), then the chain on the chain-driven quads or the belt on the rest. A diesel has no plug or sump on the bench, so it gets the filter and
          the belt. Step away part way and the same row carries on where you left off. Do every job right and the quad runs noticeably smoother, though never smoother than
          that quad can; botch a job and you get the work done without the smoothness. Amy writes it in her logbook.`,
        tip: 'Pick Full service on the bench menu with W and S, then press E: plug, filter, oil and chain or belt, in order.',
      },
      {
        q: 'Why is there a service on the chalkboard?',
        a: `A quad that has had a hard time (worn, with a dirty plug or a clogged air filter, low on oil, a slack chain or a slipping belt) can be put on the board for the day.
          If it is badly worn it is a full service; if it is just a couple of things it is a part service, and the board names them ("Bruin 660: plug, air filter"). It ticks off
          when those jobs have been done properly on that quad at the bench, whether you started the full service or did them one at a time. Amy also tells you when you
          open the bench on a quad that is due.`,
        tip: 'A quad that is due a service gets a job on the chalkboard. Do it at the bench to tick it off.',
      },
      {
        q: 'How do I mend a bent rod or rim on the tractor, the Yak, a Moorland or a car?',
        a: `The same way as on a quad, in the big bay in the middle of the barn. Drive it in through the doors, nose-in towards the back
          wall, switch it off and use the bench with the toolbox on it. The big bay is the one with the trolley jack and axle stands beside it. The quads use the small bay
          in front of the bench. Jobs that don't apply (spark plugs on a diesel, a carb on the Griffin) are greyed out. The bench opens on what is parked in a bay, so the rusty quad and the old bike under their tarps never keep a vehicle from it: with one of them still standing there the last row of the menu is "Work on the ... instead", and <kbd>E</kbd> on it swaps to the other.`,
        tip: 'The tractor, Yak, Moorlands and cars are mended in the barn’s big bay, nose-in from the doors.',
      },
      {
        q: 'Why is my four-stroke ticking, and what does the feeler gauge do?',
        a: `Every four-stroke has valves whose clearance wears wide over the hours, and the engine starts to tick from the top, louder the longer it runs and
          a touch weaker. Use the workbench's "Set the valve clearances" (pick it with <kbd>W</kbd> and <kbd>S</kbd>): look with the feeler gauge first and it will tell you whether the
          gap is wide, right or too tight, then slacken the locknuts, turn the screws until the gauge just drags and do the locknuts up. Turn too little and it
          still ticks; turn too far and the valves are too tight, which makes no noise at all but means a hard start when the engine is hot and a loss of power.
          Set it again properly to cure either. Two-strokes have no valves.`,
        tip: 'A tick from the top of a four-stroke is the valves: set the clearances at the workbench.',
      },
      {
        q: 'It started on the leads and then died again when I stopped. Why?',
        a: `Idling hardly charges a battery, and under about 40% a petrol engine can't keep its spark going at idle. Keep the revs up for a few minutes
          (a fast idle is enough to start with, more is better) and it charges; the loan quad's, tractor's, Yak's and Moorland's lamps run off the battery
          and slow it further, so switch them off. Amy will sit on the back and hold the revs for you. Jess will for a minute.`,
        tip: 'After a jump start, keep the revs up for ten minutes or it dies again at the first stop.',
      },
      {
        q: 'Why are the girls arguing about which quad shakes best?',
        a: `Each girl keeps her own count of how much each quad has shaken her, so each has a favourite, and they do not always agree. Now and then, stood about together, they
          compare: one asks, each names hers, and when they differ they argue and sometimes swap quads to settle it. Amy writes the two counts added together in her logbook on the
          bench, as "Buzz ranking".`,
      },
      {
        q: 'Why do the girls stop talking when I come up behind the barn?',
        a: `They are talking about you, and they stop when they see or hear you. Creep up on them on foot with nothing running nearby and you will catch an exchange or
          two. Being close only gives you away to a girl who can see you, so the barn, the field shed, the Dutch barn's back and bale stack, the neighbour's house and barn, the hedges and a tall vehicle hide you; you can stand right behind
          them. Running, an engine going nearby or opening the wheel still gives you away from a long way off, and so does bumping into them. When they catch you they both turn to
          look, stop dead mid-sentence, and after a silence one of them covers for it.`,
        tip: 'Sneak up on them on foot, out of sight round the barn, and you may overhear what they say about you.',
      },
      {
        q: 'Why do the girls argue about which quad is best on a hill, in mud or on tarmac?',
        spoiler: true,
        a: `Each quad is a little better at one thing than the rest: climbing, mud or tarmac. It is only a few per cent, so you will not feel it in one ride, and the
          game never says which. The girls work it out by riding. The longer a girl spends on a quad going up a slope, through mud or along the road, the surer she is of
          what it is good at. Until then she goes on a hunch, so the two of them disagree and say so when they are stood about together. Over a few games they settle on the
          same answers, and for once they agree. A girl who thinks well of a quad is a little keener to take it for a drive. What they have learnt carries over to the
          next day at half strength. Two of the same model are two different machines to them: riding one tells them nothing about the other.`,
      },
      {
        q: 'What happens when the farm has two of the same vehicle?',
        a: `Each is a machine of its own. When Jess fancies a go on the tractor and there are two, she picks one and leaves the other where it is, and a girl getting
          out of the rain climbs into whichever cab she reached. Ask a girl from the wheel and the slice is for the one she is stood by. When one of them names a model
          the farm has two of, she says which she means straight after: the old one, the first the farm had, or the newer one, the one that came after.`,
      },
      {
        q: 'Why does her voice wobble when she talks on the back of a quad?',
        a: `Her voice shakes with the seat. Her pitch and her loudness follow the shake of the quad under her, so a cold engine's slow thump makes a slow wobble and a
          fine buzz makes a flutter, like talking on a washing machine. A smooth warm engine hardly shows. Jess plays it up on purpose; Amy just puts up with it.`,
        tip: 'Hear her voice shake with the seat: let a rough, cold engine idle with her on the back.',
      },
      {
        q: 'Why did the mug (or the can) move by itself?',
        a: `A shaking engine walks loose things about, even standing still. A mug of tea left on a rack creeps towards the edge and, if the engine stays rough
          for long enough, shakes off, and its owner is not pleased. Things in the bed of the Yak or a Moorland shuffle about their spot, and a jerry can goes
          over if the shake is hard for a while. A smooth warm engine does none of it; a cold, worn or rough one does it soonest. Switch it off, or put the can
          back on its feet by picking it up and standing it in the bed again.`,
        tip: 'Leave a mug on a rack beside a rough, cold engine idling and watch it walk.',
      },
      {
        q: 'Why has she stopped and pointed at something while driving me?',
        a: `She has brought you to see it. With you on the back, a drive sometimes has somewhere to go: a gate that is usually shut and has been left open, the view up the
          hill, or a quad someone left running. She drives there by the gateways, pulls up short, looks, points and says why, then drives you back to where you got on.
          It needs something to show, so a farm with every gate shut and no quad left idling means the view, or just her usual loops.`,
        tip: 'Sit on the back of a quad and wait for a ride: she may take you to see something and point it out.',
      },
      {
        q: 'How do I get a girl to show me something?',
        a: `Sit on the back of a parked quad (look at its back seat and press <kbd>E</kbd>) and let one of them come and drive you. Most of her drives with you aboard go to see something when there
          is something to see. Leave a quad running with nobody on it for a minute or two, and that is what she is likelier to take you to.`,
      },
      {
        q: 'Why has the girl on the back gone quiet with her head on my shoulder?',
        a: `She has dropped off. On a long smooth ride (a steady speed, no hard braking, an engine with a low even beat) the girl on the back grows drowsy, her head drops
          onto your shoulder (look back to see it), her grip goes slack and she stops talking. Amy nods off more easily than Jess, and a sleepy girl sooner than a rested one.
          Ride well rather than fast to keep her there.`,
      },
      {
        q: 'How do I wake the girl asleep on the back?',
        a: `A pothole, a hard brake or a rough engine wakes her with a start and she tells you about it. Stopping the quad wakes her gently, and so does talking to her. After that she
          will not drop off again for a couple of minutes.`,
        tip: 'A girl asleep on the back wakes at a pothole, a hard brake or a rough engine, or if you stop and talk to her.',
      },
      {
        q: 'Why has she got off the quad to walk about, saying her bum has gone numb?',
        a: `She has been sitting on the back of a running quad that shakes for a long time. The harder it shakes, the sooner her legs go tingly and her bum goes numb.
          She gets off, walks it off, stretches, and gets back on. A smooth warm engine takes a long time to do it; a cold or rough one is much quicker.`,
      },
      {
        q: 'Why does she want me to take her over the cattle grid, or the bumpy way, or start the tractor?',
        a: `The girls like the shake. Now and then, when you are on foot near her, she asks you to take her over the cattle grid again (on the back of a quad you ride),
          to go the bumpy way (a few good jolts on rough ground, with her on the back), or to start the tractor so she can sit on its mudguard while it idles.
          Doing it pleases her; ignoring it is remembered, like the other favours.`,
      },
      {
        q: 'Why does she go and sit on the worn-out quad?',
        spoiler: true,
        a: `A worn, rough engine shakes more, and she likes it. When she is bored she sometimes goes and sits on the back of the roughest quad near her, starting it
          first if it is off. Jess admits it. Amy picks it just as often and never says why.`,
      },
      {
        q: 'Why does she not like it when I service her favourite quad?',
        spoiler: true,
        a: `A worn, rough engine shakes more, and the girls like the shake. If you service or put right the quad that is her favourite after it has gone rough, she
          minds. Jess says you have made it boring. Amy wanted it fixed, but will miss it. It is only a remark: nothing is held against you.`,
      },
      {
        q: 'Why is she sat on my quad (or in the Moorland) while it warms up?',
        a: `A cold engine shakes about twice as hard as a warm one, and the girls like that. When one starts your usual vehicle for you, she often sits on it while
          it warms (on the back of a quad, or in the passenger seat of a Moorland or the Yak) and sometimes asks first. She is a little disappointed when it smooths out, and slow to get off
          when you arrive. Say "No, I'll take it" if you would rather she didn't.`,
      },
      {
        q: 'Why is Jess sat on a parked quad, stalling it over and over?',
        a: `She is practising. A girl who is unsure of the clutch sometimes goes off on her own, sits on the back of a parked manual quad with it running and works
          at it: blipping the throttle, finding the bite point (and stalling it there), restarting it and trying the choke. Jess does it most; Amy rarely needs to.
          Every clean bite, restart and choke taken off in time counts, so her stalls get rarer as the game goes on. She stops after a minute or two, or as soon as
          you come over, and usually leaves the engine running for you.`,
      },
      {
        q: 'Why does the back seat of the Moorland bounce so much?',
        a: `Each seat rides on its own spring, and the Crag's back bench is over the leaf springs: soft, bouncy and slow to settle, so it comes down hard on a
          big bump. The Yak's bed has no cushion at all, so a big bump (the cattle grid, say) can throw whoever is in it off the floor. The pillion pad and the
          front rack are firmer. The front seats are the smoothest. Whoever is sat in a seat that slams may say so.`,
        tip: 'The Crag\'s back bench and the Yak\'s bed are the bumpiest seats; the front seats are the smoothest.',
      },
      {
        q: 'How do I get her to warm a quad up for me?',
        a: `Talk to her and choose "I'll be a minute". She starts your usual quad (or her favourite, or the nearest with a free back seat), sits on the back
          with it running and revs it now and then. If you take your time she starts sounding the horn, Jess sooner than Amy, and in the end she gives up and
          gets off. Come back and take the front, and she is already on the back.`,
        tip: 'Tell a girl "I\'ll be a minute" and she warms up your quad and waits on the back.',
      },
      {
        q: 'Why is she sat alone in the Moorland with the engine running, and how do I get her out?',
        a: `She is sulking. It happens after a falling out goes badly for her, or when she feels you favour her friend. Look at the Moorland and press <kbd>E</kbd>
          to knock on the window. Amy ignores the first knock, answers on the second and forgives you on the third. Jess revs the engine at you three times and then
          gives in. Don't knock too fast: three in a row and she is worse. Or leave her, and she gets out on her own after a few minutes.`,
        tip: 'A girl sulking in the Moorland? Knock on the window with E, but not too fast.',
      },
      {
        q: 'Why is she sitting on the back of a quad that is running, with nobody riding it?',
        a: `That quad is hard to keep going (it took a few goes to start, it is worn out, or its choke creeps on) and she does not dare switch it off, because it
          might not start again. She holds a fast idle with a hand on the throttle and catches it if it falters. You can get on the front and ride it away, but
          if it was properly sick it may die once she lets go. If nobody comes she gives up after a few minutes and gets off.`,
      },
      {
        q: 'Why does she say she is on the back for the sound, when she is really enjoying the shaking?',
        spoiler: true,
        a: `It does buzz more on the back, and she knows it. Jess owns up if she sits there long enough. Amy only does if you come up to her after a long sit.`,
      },
      {
        q: 'Why does it only click when the lights are bright?',
        a: `That is not a flat battery. After a while the posts on a battery can furrow up with white crust, and the starter can't get enough current through it: it turns slowly, then only clicks, while the dash and lights stay bright. Jump leads clamp onto the same posts, so they don't help. Put the toolbox down by it and use "Clean the battery terminals" on the seat or bonnet, done by hand on the battery: the seat off or the bonnet up first, the 10 mm spanner held on the black terminal and then the red, the wire brush held on the battery to scrub the posts and clamps bright, <kbd>E</kbd> on it to grease them, then the red back on and the black last, each let go at the click (past it the thread strips and the clamp won't grip). The girls will take the click for a flat battery, so don't believe them.`,
      },
      {
        q: 'Why does the exhaust tick and chuff when it is cold, and go quiet when it warms up?',
        a: `A joint in the exhaust, where the pipe slides into the silencer, has worked loose or the paste in it has burnt out, so a little gas puffs out. While the metal is cold the gap is open and it ticks and chuffs; as the engine heats the metal swells and shuts the gap, and it goes quiet. It is not the holed silencer, which is loud all the time. It starts while the engine runs and gets worse the longer it is left, and it takes a little of the drive. The yard toolbox can't touch it: it needs the bench's "Seal the exhaust joint" job, where a rag over the joint shows how bad it is, and the joint pasted, pushed home and clamped up cures it. Amy knows what it is; Jess says it sounds like a little steam train.`,
        tip: 'Exhaust ticking and chuffing only when cold? Take it to the bench for "Seal the exhaust joint".',
      },
      {
        q: 'Why does the starter click and not turn, with the battery fine, until I tap it?',
        a: `In some games one of the petrol vehicles has an old starter motor with worn brushes. On a cold start it can stick: you hold <kbd>R</kbd> and it only clicks, with the dash and lights bright, so it is not the battery. Put the toolbox down by it and use "Tap the starter with the spanner" on the starter motor: hold the 13 mm spanner on the starter motor, low on the engine, and let go at the click, as it wants a tap, not a clout (held on, it dents the case). That frees it for that start, and then it turns over as normal. The next cold start, after it has run, it may stick again. Some games have no such vehicle. Jess learns the trick by watching: tap it near her twice and she does it herself from then on, with great enthusiasm. Amy knows what is wrong but will not do it. A new starter (the debug panel's "Put it right") cures it for good.`,
        tip: 'Starter only clicks, lights bright, battery fine? Put the toolbox down and tap the starter with the spanner.',
      },
      {
        q: 'How do I fix things?',
        a: `Pick up the red toolbox from the workbench, take it to a switched-off quad and press <kbd>E</kbd>: it goes down open at your feet beside it. There is no panel: every job is on the
          quad's own parts. Look at a part and the prompt names its job (<kbd>E</kbd> starts it), or, where a part has several (the idle screw's in and out, the pod mount), <kbd>E</kbd> opens a
          wheel of them with what the part reads now. Then the job is done by hand there, with the tools from the box. You can plug a puncture (with a tyre plug from the kit in the toolbox, or a spare inner tube if the kit is empty),
          swap the belt on a quad that has one rather than a gearbox (using a spare from the rack), oil the cable, clean the carb, nip up the engine mounts or put a chain back on and oil it. Servicing it, nipping up the mounts, cleaning the battery terminals, tapping the starter, stripping a nipped-up
          engine down, cleaning the air filter, bleeding a diesel, pumping out the tank and draining the water at the tap are each done by hand on the vehicle itself. "Clean the battery terminals" scrubs the posts with the wire brush and does clear the fault completely. The other quick fixes leave a mild fault behind; for a proper job, use the workbench, which has one for each: "Free and oil the throttle cable" and "Change the drive belt" for the cable and the belt. Each fix does its job if there is one and
          otherwise says all is well, so it doesn't give a fault away. On a four-wheeled quad the battery, its terminals and the air filter are under the seat:
          take the seat off first (<kbd>E</kbd> at the back of the quad), and their parts show once it is off; a car's engine jobs wait for its bonnet up, the Yak's for its bed tipped.`,
        tip: 'Put the toolbox down by a switched-off quad, then look at a part: E starts its job, or opens a wheel of them.',
      },
      {
        q: 'Where has the toolbox panel gone?',
        a: `Every job it had is on the vehicle itself now. Put the toolbox down open by a switched-off vehicle (<kbd>E</kbd> on it with the box in your hands) and look at its parts: the plug cap
          has the service and the plug change, the carb's idle and mixture screws their in and out, the throttle its stop and the cable, each tyre valve the pressures, the air box the filter,
          the pod mount the pods, and so on. What the panel showed is on the part: the idle in rpm and what it does, each tyre's pressure and the tread at its valve, the filter's state,
          how the engine is running at the plug cap, what pod is on and what is in the box at the mount. A job the vehicle has no job by hand for (the rusty quad's service, a car's clutch bite)
          is still there, on the nearest part, done at once as before. Pick the box up again with <kbd>E</kbd> when you've finished.`,
        tip: 'No toolbox panel: put the box down by the vehicle and look at its parts for their jobs.',
      },
      {
        q: 'How do I service a vehicle with the toolbox?',
        a: `Put the toolbox down by it, switched off, and look at the plug cap (a diesel's drain plug) for "Service it". It is done by hand on the engine, with a new spark plug from the shelf (a car takes four): <kbd>E</kbd> on the plug cap
          pulls it off, the plug spanner held on the plug undoes it and you look at the old one, the feeler gauge held on the new one sets its gap (let go at the click, or it closes up too
          far and runs rough), <kbd>E</kbd> screws it in and the plug spanner held nips it up. On a four-stroke you dip the oil at the end. A diesel's service is its oil change: the 13 mm
          spanner held on the drain plug under the sump lets the old oil out into the drain tray, held again does it back up (past the click it strips and the new oil weeps out), <kbd>E</kbd>
          held at the filler pours the new in to the top mark, and <kbd>E</kbd> on the dipstick checks it. A car's four plugs are done one after another. It clears the wear and leaves it as
          sweet as it gets. The bench's "Full service" is the bigger job.`,
        tip: 'Service it from the toolbox: a new plug, its gap set with the feeler gauge, and the oil dipped.',
      },
      {
        q: 'My two-stroke has nipped up. How do I strip it down?',
        a: `Put the toolbox down by it and look at the head nuts for "Strip it down", done by hand on the engine: the socket set held on the head nuts takes the head off, <kbd>E</kbd> on the barrel eases it up
          off the piston, <kbd>E</kbd> held on the piston rubs the scuffing off with emery, <kbd>E</kbd> eases the barrel back down and the socket set does the head nuts up evenly (let go at
          the click, or a stud strips). Top the oil up before it goes again. One seized solid is refused: it wants a new piston and rings at the bench ("Rebuild the top end").`,
      },
      {
        q: 'Where are the tools, and why won\'t a job start?',
        a: `Every job needs its tools to hand. The toolbox holds the plug spanner, the 10 mm and 13 mm spanners, the feeler gauge, the pliers, the tyre gauge, the flat screwdriver and the wire brush,
          loose in its trays: they show when it stands open. The rest hang on the tool board over the workbench, each on its painted outline: the tyre levers, the foot pump, the socket set, the
          cross-head screwdriver, the hammer and the points file. At the bench, what is in the box, on the board or in your hands is to hand; out in the field, only what is in the box you carried.
          So a puncture in the field wants the foot pump fetched from the board and put in the box first (and the socket set and the tyre levers too if it needs a tube rather than a plug) (<kbd>E</kbd> on one takes it down, <kbd>E</kbd> at the toolbox puts it in).
          A job without its tool says which one it wants and where it is, and the bench crosses that tool's name through. With the toolbox standing open, <kbd>E</kbd> on a tool in its trays
          takes it out into your hands (a board tool you put in the box lies in the well: <kbd>E</kbd> there, and a wheel if there are several). A tool you put down (<kbd>G</kbd>) and leave is missing next time, and in long grass you have to nearly tread on it to see it.
          Amy puts a tool left lying back on its outline or in the box. Jess borrows one off the board now and then and keeps it till you ask her for it on her wheel; if you don't, she leaves it on the bench in the end, not on its outline.
          The farm remembers where every tool is.`,
        tip: 'A job won\'t start? It names the tool it wants: in the field it has to be in the toolbox.',
      },
      {
        q: 'Why does the throttle still stick after I oiled the cable?',
        a: `The toolbox's "Oil the throttle cable" is the bench's job done by hand where it stands, with the pliers and a spanner from the box, and left rough: freer, but not right,
          and it stays that way. For the proper job park the vehicle in the bay and use the workbench's "Free and oil the throttle cable", done on the cable itself: the pliers undo it at
          the lever (a bike's twist grip, the tractor's hand throttle, a car's carb or pump under the bonnet), hold <kbd>E</kbd> to drip oil down the outer until it runs through (let go
          at the click, as too little and it still drags), <kbd>E</kbd> lets the throttle go to see whether it snaps back, then hold the 10 mm spanner on it to set a little free play. Done right, the sticking has gone for good;
          done badly, it is still a touch slow to come back. Amy does this one herself if she has found the cable sticking on her walk-round.`,
        tip: 'A throttle that still sticks after the toolbox wants "Free and oil the throttle cable" at the workbench.',
      },
      {
        q: 'Why does the belt still slip after I put a new one on?',
        a: `The toolbox's belt swap in the yard is rushed, so it grips better but still slips a little. Change it properly at the workbench: park the quad in the bay
          and pick "Change the drive belt" (only on quads with a belt rather than a gearbox). The cover comes off, the old belt shows how glazed and worn it was, and a new
          belt goes on from the parts rack. Do the cover bolts up snug, not tight, or it rattles and slips a little still. With no belt on the rack the job is greyed out.`,
        tip: 'A belt that slips after the yard swap wants "Change the drive belt" at the workbench, with a belt from the rack.',
      },
      {
        q: 'How quickly does something go wrong with a quad, and how bad does it get?',
        a: `Slowly. A quad might pick up one new fault in a day or two of riding, and it takes about a week of constant running to go from a faint symptom to its worst: a carb that
          starts to gum up is a nuisance for days before it is bad. A slow puncture is the quick one, and takes about a day. Nothing gets worse overnight, so a fault you leave is still
          there the next morning just as you left it. Amy's walk-round and what you feel and hear tell you what is wrong, and some quads are dealt worse luck than others.`,
        tip: 'Faults take about a week of riding to get really bad, and wait overnight as they were. Fix them when it suits you.',
      },
      {
        q: 'How do I mend a puncture in the field?',
        a: `Put the toolbox down by the vehicle, switched off, and press <kbd>E</kbd> on the flat tyre for "Pump and patch the tyres". You plug it by hand on the punctured tyre, which glows:
          <kbd>E</kbd> on the tyre with empty hands runs a hand round the tread to find the hole, hold <kbd>E</kbd> to work the reamer from the plug kit in and out of it, <kbd>E</kbd> again pushes a tyre plug in,
          then take the foot pump (it must be in the box) and hold <kbd>E</kbd> on the tyre valve, letting go when it clicks: pump on past that and the plug blows back out. It leaves a puncture milder
          than a spare inner tube does, but it is still a quick fix, so the workbench does it properly. The kit is topped up each morning. With it empty the job has you put a spare inner tube in
          instead, the wheel off and on with the socket set and the tube in with the tyre levers, all of which must be in the box; that is left rough until the bench too.`,
        tip: 'Toolbox, then "Pump and patch tyres": find the hole, ream it, push a plug in and pump it up, by hand, anywhere. Four plugs in the kit.',
      },
      {
        q: 'Why does the idle keep rising and falling, and why does it pop when I lift off?',
        a: `Most likely the rubber intake boot between the carb (or the throttle body, on an injected engine) and the engine has split and is sucking in air it shouldn't. The idle drifts up and down by itself, it runs lean, and it pops in the exhaust when you come off the throttle at speed. It settles a little once you open up. It only gets worse, and the toolbox can't mend it: renew the boot at the workbench (spray water round it with the engine revving to find the split), on any petrol engine, injected ones too. Diesels have no intake boot.`,
        tip: 'An idle that rises and falls by itself and pops on the overrun is a split intake boot: renew it at the workbench.',
      },
      {
        q: 'Why do the revs flare and the quad hardly pull on my manual quad?',
        a: `The clutch plate is worn. Holding the clutch at the bite while you give it throttle, setting off up a hill with the pedal half up, or creeping along in first
          or second all rub the plate away, and a worn one slips under power: the revs rise, the quad doesn't go, and the girls say it smells hot. The more you slip it the quicker it goes, so
          let the pedal up cleanly once it bites. The toolbox can't mend it: fit a new clutch plate at the workbench (look at the plates first to see how bad they are). The automatic quads
          have a drive belt instead.`,
        tip: 'Revs flaring without the speed on a manual quad means a worn clutch: do not hold it at the bite, and fit a new plate at the workbench.',
      },
      {
        q: 'Can I put a different engine in a quad?',
        a: `Yes, once the barn find runs. Park it in the yellow bay, switch it off, open the bench and find "Take the engine out" in the engine group (<kbd>&larr;</kbd> <kbd>&rarr;</kbd> change group): it lifts it clear
          and stands it on the floor by the parts rack (the rack's panel lists it, and how worn it is). Then park another quad, open the bench and pick "Fit the spare engine", in the same group. The
          engine comes with its character: its idle, how high it revs, how rough it runs, its sound and its wear. The quad keeps its body, its gearbox or belt, its tank and its dash.
          The engine that comes out goes on the floor in its place, so you can fit it back, or in the barn find's empty body. A two-stroke only takes a two-stroke, a manual's only
          another manual's, and one with a radiator only another with one, so the Bruin's fits no other quad. A quad always takes its own engine back. A new engine wants running in, like any rebuilt one, and if you rush the bolts it rocks on its mounts and runs rough.`,
        tip: 'Pull the barn find\'s engine at the bench (R for page two) and fit it in another quad of the same sort.',
      },
      {
        q: 'What can the workbench do?',
        a: `Drive into the yellow bay in front of it, switch off, look at the bench and press <kbd>E</kbd>. The full service is at the top, and the jobs are in four groups, engine, wheels and brakes, electrics and body: <kbd>W</kbd> and <kbd>S</kbd> walk through them all, <kbd>&larr;</kbd> and <kbd>&rarr;</kbd> jump a group, or point with the mouse, and <kbd>E</kbd> or a click starts one. There is a new plug,
          clean the carb, fix a tyre, two-stroke oil, engine oil, repack a silencer, coolant, a big-bore kit, new engine mounts, a top-end rebuild for a two-stroke that has seized, adjusting and oiling the chain on the three chain-driven quads, setting the valve clearances on a four-stroke, renewing a split intake boot on a petrol engine, fitting a new clutch plate on a manual quad, or new tyres on a worn axle (from the tyre rack). The jobs that need the shed kit from the catalogue (compressor, parts washer, pit) are in the same groups, and say what they are waiting for until you have it. Each is a short list of steps, and a step that needs a tool names it at the end of its line; on a hold step keep
          <kbd>E</kbd> down and let go inside the green band. Too soon or too long botches it and the fault comes back a little. Swapping engines is in the engine group. Amy helps; Jess heckles.`,
      },
      {
        q: 'How do I find a job on the bench menu?',
        a: `The jobs are in four groups by the part of the vehicle they are done on: engine, wheels and brakes, electrics and body, with the full service on its own at the top.
          <kbd>&larr;</kbd> and <kbd>&rarr;</kbd> jump from one group to the next, <kbd>W</kbd> and <kbd>S</kbd> walk through the jobs and run on into the next group at the end of one,
          and you can click a group's name or point at a job with the mouse. <kbd>E</kbd> or a click starts it. A job that can't be done on this vehicle is greyed out and says why.`,
        tip: 'On the bench menu, the arrows jump between engine, wheels and brakes, electrics and body.',
      },
      {
        q: 'What is the box at the end of a step on the bench?',
        a: `It names the tool that step needs: a spanner for nuts and bolts, a screwdriver for screws and hose clips, the plug spanner, the jack, the feeler gauge, the hoist and so on.
          The tool has to be to hand (in the toolbox, on the tool board or in your hands), or the job won't start and says where it is. A step done by hand has no box.`,
      },
      {
        q: 'How do I change a spark plug by hand?',
        a: `On every vehicle with a spark plug the plug job is done on the vehicle itself rather than in the bench menu: choose "Change the spark plug" and the menu goes. The line under
          the crosshair says the step, where its part is and what it wants, and the part glows. Look at the plug cap (on the Farm 300, on the left of the cylinder head) and press
          <kbd>E</kbd> to pull it off. Take the plug spanner (from the toolbox, or ask a girl for it), look at the plug and hold <kbd>E</kbd> until it is out:
          it comes out in your fingers to look at, and <kbd>E</kbd> lays it on the bench (<kbd>B</kbd> puts it back in and stops the job). Put the spanner down
          (<kbd>G</kbd>), press <kbd>E</kbd> on the hole to screw a new plug in from the shelf by hand, then the plug spanner again and hold <kbd>E</kbd> to nip it up,
          letting go when it clicks snug. While the job is on, the other parts of the quad a job works on (the drain plug, the tappet covers, the battery
          terminals and the air box clips with the seat off) are named when you look at them, but nothing you do there counts towards the plug. A car has four
          plugs under its bonnet, so lift the bonnet first and change them one after another, each with a new plug from the shelf; only the first old one is held
          up to look at, and on the Griffin the black engine cover comes off while you work. Out in the yard, the toolbox's "Change the spark plug" does the same
          job with what is in the box, and the old plug goes in your pocket. Other bench jobs are still done in the menu, and are being moved over a few at a time.`,
        tip: 'Every plug is changed by hand: cap off, the plug spanner on the plug, hold E. A car has four, under the bonnet.',
      },
      {
        q: "How do I clean and gap the old bike's points?",
        a: `While the old bike is still a barn find, choose "Clean and gap the points" on it at the bench and the job is done on the bike itself. Take the flat
          screwdriver to the round magneto cover on the left of the crankcase and press <kbd>E</kbd> to undo its screws and take it off. Under it are the points:
          hold <kbd>E</kbd> on them with the points file until the contacts are clean, then with the feeler gauge to set the gap, letting go when it clicks.
          Hold the gauge on too long and you force it, snap a blade and open the gap too wide, which leaves it running rough. Then the flat screwdriver on where the cover
          goes puts it back. The cross-head screwdriver cams out of the old slotted screws.`,
        tip: "The old bike's points: the flat screwdriver on the magneto cover, the points file and the feeler gauge on the points.",
      },
      {
        q: 'How do I fix a tyre by hand?',
        a: `"Fix a tyre", "Fit new tyres", "Seal a leaking tyre bead" and "Change the valve core" at the bench are done on the wheel itself, on whichever wheel it is for (the punctured one,
          the worn end's, the leaking one). <kbd>E</kbd> on the wheel jacks the vehicle up; the socket set held on the wheel nuts (a bike's one axle nut) takes the wheel off, and it lies flat on the
          floor beside the vehicle; the tyre levers on the tyre there get the old tube or tyre off and the new one on; the socket set on the hub puts the wheel back; and the foot pump held on the
          tyre valve pumps it up, letting go when it clicks. Undoing them, a spanner too small for the nuts slips, and held on it rounds them off, so they take longer to shift; pump on past the click and the new
          tube splits or the tyre's bead jumps the rim, and the job is spoilt. A step out of turn just doesn't go ("Take the wheel off first"). A leaking bead is found with soapy water on the tyre,
          broken with the levers, brushed with bead sealer and seated with the compressor's air on the valve; a valve core is let down, wound out and in with the valve core tool and filled from
          the compressor, all with empty hands. The jack, the reamer, the bead sealer and the valve core tool stay with their kits, so they never need fetching.`,
        tip: 'A tyre by hand: E on the wheel to jack it, the socket set on the nuts, the tyre levers on the tyre, the foot pump on the valve.',
      },
      {
        q: 'How do I clean the carb or flush the fuel tap by hand?',
        a: `"Clean the carb", "Strip and dip the gummed carb", "Flush the fuel tap and filter" and a barn find's "Drain the varnished fuel" are done on the vehicle itself, on every one
          that has a carb or a fuel tap. Cleaning the carb: the air box lid off by hand (a quad's is under the seat, so lift the seat first; a car's air cleaner is under the bonnet; the farm bike,
          the old bike and the mower have none to take off), the cross-head screwdriver held on the float bowl under the carb undoes its screws, <kbd>E</kbd> held on the carb blows the jets
          through, <kbd>E</kbd> on the bowl puts it back, and the screwdriver held on again does its screws up, letting go at the click. Stripping and dipping needs the parts washer in the barn: the
          flat screwdriver held on the carb's clamps takes it off, then at the parts washer, which glows, hold <kbd>E</kbd> to soak it (let go in time, or the solvent eats the float bowl's
          gasket) and <kbd>E</kbd> again to blow it through, then the flat screwdriver puts it back on. The fuel tap: <kbd>E</kbd> on it turns it off and puts a tray under, the 13 mm spanner held on
          it takes it off with its gauze filter, the gauze is swilled at the parts washer (too hard and it tears), and the spanner puts it back. Draining the varnished fuel: <kbd>E</kbd> on the drain
          puts a can under it (the rusty quad's is the sediment bowl under its fuel tap, the old bike's its fuel line), the flat screwdriver opens it, <kbd>E</kbd> held on the fuel tap runs fresh fuel
          from the jerry can through (not too much), and the screwdriver shuts it. A screwdriver that doesn't fit cams out, the 10 mm spanner slips on the tap and rounds it off, a screw done up past
          the click strips its thread, and a step out of turn just doesn't go ("Take the carb off first"). The toolbox's carb clean out in the yard is the same steps by hand,
          left rough until the bench; take the cross-head screwdriver from the tool board and put it in the box first.`,
        tip: 'The carb by hand: the cross-head screwdriver on the float bowl, the flat one on its clamps, E at the parts washer to dip it.',
      },
      {
        q: 'How do I top up the oil or the coolant at the bench by hand?',
        a: `"Top up the two-stroke oil", "Top up the engine oil" and "Top up the coolant, mend the leak and change the thermostat" are done on the vehicle itself, on every one
          that has them. The two-stroke oil: <kbd>E</kbd> on the tank cap takes it off, <kbd>E</kbd> held there pours the oil in (let go at the click, or it is too much and it will smoke),
          <kbd>E</kbd> on the handlebars rocks it to mix, and <kbd>E</kbd> on the cap puts it back. The engine oil: <kbd>E</kbd> on the dipstick pulls it (on a quad, a bike and the mower it is on
          the filler cap; a car's filler cap is on its rocker cover, under the bonnet), <kbd>E</kbd> held at the filler pours to the top mark, then give it a few seconds to settle before you dip it
          again, and the cap goes back on. The coolant wants a cool engine: the radiator cap (on the Griffin and the Vauclair, the expansion tank's) stays on while it is hot. Then the flat
          screwdriver held on the hose clip nips it up (let go at the click, or the thread strips), the 10 mm spanner held on the thermostat housing swaps the thermostat, <kbd>E</kbd> held at the
          cap pours to the line, and <kbd>E</kbd> on it bleeds the air out and puts it back. The cross-head screwdriver cams out of the clip, the 13 mm spanner slips on the housing and rounds it,
          and a step out of turn just doesn't go ("Pour the oil in first"). Out in the yard you still top up with the bottle you carry, as before.`,
        tip: 'Topping up by hand: let go of E at the click when you pour, and let the oil settle before you dip it again.',
      },
      {
        q: 'How do I clean the air filter, renew the intake boot or fit a snorkel by hand?',
        a: `"Clean the air filter", "Renew the intake boot" and "Fit a snorkel" are done on the vehicle itself at the bench, on every one that has them. The filter is foam, so it is
          washed and oiled at the parts washer (until you have bought one it is done in the bench menu, as before): take the lid off by hand (on a quad lift the seat off first; on the Shepherd, the old bike and the Clipper the filter pulls off the end of the carb), <kbd>E</kbd> on
          the filter holds it up to the light, <kbd>E</kbd> at the parts washer puts it in, hold <kbd>E</kbd> there to wash it and hold it again to work the filter oil in (let go at the click, or it
          drips), then put it back and the lid on. The intake boot: the air box or air cleaner off, <kbd>E</kbd> on the boot sprays round it to find the split, and the flat screwdriver held on its
          clips takes the old one off and does the new one up (let go at the click, or a clip's thread strips). A snorkel, on the Tor or the Crag: the 13 mm spanner held on the snorkel base on
          the left wing, <kbd>E</kbd> on the pipe to clip it up, and the flat screwdriver held on the snorkel joint and the snorkel clamp. The cross-head screwdriver cams out of the clips and the
          10 mm spanner rounds the base's bolts. Out in the yard the toolbox's "Clean the air filter" is the same job by hand, but with no parts washer or filter oil out there it is knocked out
          against the air box (or the carb) instead: better, not clean, until the bench washes and oils it.`,
        tip: 'The air filter by hand: it goes in the parts washer, and let go of E at the click when you oil it.',
      },
      {
        q: 'How do I repack the silencer, patch it or seal the exhaust joint by hand?',
        a: `"Repack the silencer" (on a two-stroke), "Patch the holed silencer" and "Seal the exhaust joint" are done on the vehicle itself at the bench. Repacking: hold the 10 mm spanner on
          the silencer to undo its bolts, <kbd>E</kbd> on it pulls the burnt packing out, hold <kbd>E</kbd> to stuff the new in (let go at the click, or it is rammed in too tight) and the 10 mm spanner
          bolts it back on. The patch is done from down in the pit with the vehicle over it: <kbd>E</kbd> on the silencer to look along it, the 13 mm spanner held on the exhaust joint's clamp to let it
          down, hold <kbd>E</kbd> on the silencer to wrap the exhaust bandage round the hole (too long and it splits), and the 13 mm spanner to do the clamp up. The joint: <kbd>E</kbd> holds a rag over it
          to feel how it blows, the 13 mm spanner slackens its clamp, <kbd>E</kbd> pastes it with exhaust paste, <kbd>E</kbd> pushes it home, and the 13 mm spanner does the clamp up. Let go of a
          spanner at the click, or the clamp's thread strips; the other spanner slips on each and rounds it if you keep at it.`,
        tip: 'The exhaust by hand: the 10 mm spanner for the silencer, the 13 mm for the clamp, and let go at the click.',
      },
      {
        q: 'How do I take the silencer off, or fit or take off a pod, by hand?',
        a: `Put the toolbox down by a switched-off vehicle and look at the silencer or the pod mount, or pick the job on the bench menu, and do it on the vehicle itself. "Take the silencer off" (any petrol engine): hold the 10 mm
          spanner on the silencer to undo its bolts, then <kbd>E</kbd> on it lifts it off, and it stays off the vehicle, together with any bodged can clamped over it, until you put it back: louder, a bit
          stronger, and Jess loves it. "Put the silencer back on": <kbd>E</kbd> offers it up to its stay, and the 10 mm spanner does its bolts up; let go at the click, as past it a bolt strips and
          it rattles and blows. A diesel's stays on, and a silencer that is off can't be repacked, patched or have its joint sealed until it is back. The pods (on the quads, the bikes, the mower and the tractor): "Fit the analogue pod" or "Fit the digital pod", <kbd>E</kbd> on the pod mount sits
          it there, and hold the flat screwdriver on its pod clamp to do it up, letting go at the click, or the clamp cracks and the pod turns on the bars. "Take the pod off": the flat screwdriver
          undoes the clamp and <kbd>E</kbd> lifts it off, back into the toolbox. The 13 mm spanner slips on the silencer's bolts, and the cross-head screwdriver cams out of the clamp.`,
        tip: 'The silencer comes off on the 10 mm spanner; a pod goes on with the flat screwdriver, snug, not tight.',
      },
      {
        q: 'How do I rebuild a top end, fit the big-bore kit or set the valve clearances by hand?',
        a: `All three are done on the vehicle itself at the bench. "Rebuild the top end" (a two-stroke that has scuffed or seized): hold the socket set on the head nuts to crack them
          and lift the head off, hold <kbd>E</kbd> on the barrel to ease it off, and the old piston comes up for you to look at; lay it on the bench, <kbd>E</kbd> on the piston fits a new one from
          the shelf, hold <kbd>E</kbd> on the barrel to ease it back down over the rings (let go at the click, or a ring snaps) and hold the socket set on the head nuts to do them up evenly.
          "Fit the big-bore kit" on the Hornet is the same, with the kit's barrel and piston in place of the old ones. "Set the valve clearances" (a four-stroke): the 10 mm spanner takes the
          tappet covers or the rocker cover off, hold the socket set on the crank nut to turn it over until the piston is at the top, the feeler gauge in on the valve adjusters tells you how the
          gap is, the 10 mm spanner slackens the locknuts, hold the flat screwdriver on the adjusters until the gauge just drags (let go at the click, or the valves are tight), and the 10 mm
          spanner does the locknuts up and puts the cover back. A spanner slips on the head nuts and the crank nut, which want the socket set; held past the click a head nut or a locknut
          strips; a step out of turn doesn't go and says why.`,
        tip: 'Inside the engine by hand: the socket set on the head nuts and crank nut, the 10 mm on the covers and locknuts.',
      },
      {
        q: 'How do I renew the engine mounts or the sump gasket, or take an engine out and fit a spare, by hand?',
        a: `All four are done on the vehicle itself at the bench. "Renew the engine mounts": <kbd>E</kbd> on the sump puts the jack under it, hold the socket set on the engine mounts
          to undo them, <kbd>E</kbd> on them drops the new rubbers in, <kbd>E</kbd> on the sump lets the jack down, and hold the socket set on the mounts to do them up (let go at the click,
          or a bolt strips). "Renew the sump gasket" is done from down in the pit: <kbd>E</kbd> on the sump to look, hold <kbd>E</kbd> to drain it into the drain tray, hold the 10 mm spanner
          on the sump to undo its bolts, hold the flat screwdriver on it to scrape the old gasket off, <kbd>E</kbd> lays the new one, hold the 10 mm spanner to do the bolts up in order (let go
          at the click) and <kbd>E</kbd> pours the oil back. "Take the engine out" (the barn find, once it runs): hold <kbd>E</kbd> on the sump to drain it, the 13 mm spanner on the exhaust
          joint, the socket set on the engine mounts, then hold <kbd>E</kbd> on the top of the engine to lift it on the hoist (let go at the click, or it swings) and <kbd>E</kbd> to stand it
          down. "Fit the spare engine" is the other way round: the hoist over the frame, the engine let down gently, the mounts and the exhaust joint done up, and the oil in. A spanner
          slips on the mount bolts, which want the socket set, and a step out of turn doesn't go and says why.`,
        tip: 'The engine by hand: the socket set on the engine mounts, the 10 mm on the sump bolts, the 13 mm on the exhaust joint.',
      },
      {
        q: 'How do I see to the chain, the drive belt, the throttle cable or the clutch by hand?',
        a: `All six are done on the vehicle itself, on every one that has them. "Adjust and oil the chain" and the parts washer's "Wash and oil the chain" (the Hornet, the TZ 65, the
          T185, the farm bike and the old bike): the 10 mm spanner on the chainguard, <kbd>E</kbd> on the chain, then either the socket set on the rear axle nuts and the 13 mm on the chain
          adjuster, or the chain swilled and oiled at the parts washer, and the guard back. "Check the drive belt" and "Change the drive belt" (the twist-and-go ones): hold the socket set on the
          belt cover to take it off, <kbd>E</kbd> on the drive belt to look, brush it and set its tension, or work it off and fit a new one from the shelf, and the socket set puts the cover back.
          "Free and oil the throttle cable" (every vehicle): the pliers, the oil, the throttle let go, and the 10 mm spanner on the free play. "Fit a new clutch plate" (the manual quads and
          bikes): the 10 mm spanner on the clutch cover, <kbd>E</kbd> on the clutch plates, the 10 mm held to undo the springs and again to do them up on the new plates. A wrong spanner
          slips; too far and the chain is bar tight, the belt too tight or the cable left with no free play, and a nut or bolt done up past the click strips. A step out of turn doesn't go
          and says why. The toolbox's chain, belt and cable in the yard are the same steps by hand, left rough until the bench.`,
        tip: 'The drive by hand: the 10 mm on the chainguard and clutch cover, the socket set on the axle nuts and belt cover, the pliers on the cable.',
      },
      {
        q: 'How do I free a seized brake, wash caked brakes, free a dragging caliper or change a wheel bearing by hand?',
        a: `All four are done on the vehicle, on the wheel each is for: the seized brake on a barn find's back wheel, the caliper on the hot wheel and the bearing on the
          one that grumbles. The caliper, the old bike's brake drum and the bearing are behind the wheel, so look there once it is off. "Free the seized brake" (the rusty quad and
          the old bike): <kbd>E</kbd> under the frame jacks it, the socket set held on the wheel nuts (a bike's axle nut) takes the wheel off, <kbd>E</kbd> on the brake soaks it, the
          hammer taps it, the 13 mm spanner held works it free, <kbd>E</kbd> greases it, the socket set puts the wheel back and <kbd>E</kbd> on the handlebars squeezes the lever. The
          parts washer's "Wash the caked brakes": jacked, the wheel off, <kbd>E</kbd> on the caliper to look, <kbd>E</kbd> held at the washer scrubs the pads, <kbd>E</kbd> refits them,
          and the socket set does the nuts up. From the pit, "Free the dragging caliper": <kbd>E</kbd> on the wheel to feel which is hot, the 13 mm spanner on the caliper's bolts,
          <kbd>E</kbd> held works the piston back with the clamp, and the 13 mm bolts it back. "Replace the worn wheel bearing": <kbd>E</kbd> on the wheel, the socket set held on the hub
          nut takes the wheel and hub off, the hammer drifts the old bearing out, <kbd>E</kbd> held presses the new one in at the vice, <kbd>E</kbd> packs it with grease and the socket
          set does the hub nut up. The 10 mm spanner slips on the caliper and a spanner on the nuts; worked too hard the brake bends, the pads soak, the piston's seal tears, the bearing's
          race cracks and an overtight hub nut runs hot, and a nut or bolt past the click strips. A step out of turn doesn't go and says why.`,
        tip: 'Brakes and bearings by hand: the socket set on the wheel and hub nuts, the 13 mm on the caliper, the hammer on the old bearing.',
      },
      {
        q: 'How do I fit new bulbs, blades and horn, take the battery out or fit spotlamps by hand?',
        a: `All three are done on the vehicle. "Fit new bulbs, blades and horn" (the Tor and the Crag): the cross-head screwdriver held on the left headlamp's rim takes it off (the
          flat one cams out of its screw), <kbd>E</kbd> swaps the bulbs and puts the rim back, <kbd>E</kbd> on the wipers clips new blades on, the wire brush held on the horn behind
          the grille cleans its contacts and the 10 mm spanner held does its terminal up. "Take the battery out": take the seat off or lift the bonnet (<kbd>E</kbd> on it), hold the
          10 mm spanner on the black terminal, then the red (never the red first), undo the hold-down if it has one, and <kbd>E</kbd> lifts the battery into your hands. "Fit the
          battery you are carrying" is the other way round: lowered in, the hold-down, the red terminal and then the black, each let go at the click, and the seat or bonnet back.
          "Fit a pair of spotlamps": the 13 mm spanner on the stalks by the headlamps, <kbd>E</kbd> mounts the lamps, the 10 mm on the battery's red terminal does the wires up and
          <kbd>E</kbd> held aims them. The wrong spanner slips; a terminal, the hold-down or the horn done up past the click strips, a spotlamp connector cracks and an aim held too
          long points at the ground. A step out of turn doesn't go and says why. The toolbox's "Take the battery out" (or "Put the battery back in") in the yard, on the seat or bonnet, is the same job.`,
        tip: 'Battery out by hand: the black terminal off first and on last, with the 10 mm spanner.',
      },
      {
        q: 'How do I mend crash damage, tie a cracked plastic, take a tarp off, fit the snow blade or free a seized kickstart by hand?',
        a: `All five are done on the vehicle. "Mend the crash damage" is on the bent wheel: <kbd>E</kbd> under the frame jacks it, <kbd>E</kbd> on the wheel spins it and sights
          along the rod, the socket set held on the wheel nuts takes it off, <kbd>E</kbd> held on the track rod behind it trues it at the vice, <kbd>E</kbd> puts the wheel back and
          the socket set does the nuts up. "Cable-tie the cracked plastic" (a quad's): <kbd>E</kbd> on the crack looks it over, <kbd>E</kbd> held drills the holes and pulls the
          cable ties tight, and the pliers snip the tails. "Take the tarp off" (a barn find's) is all by hand: the ropes, then hold <kbd>E</kbd> to drag it off, then fold it.
          "Fit the snow blade" (the RB300): the socket set held on the mount plate between the front wheels, <kbd>E</kbd> slides the push frame on its hinge, the 13 mm spanner held
          on the angle pin, and <kbd>E</kbd> hooks the lift strap on the winch; taking it off, the strap, the hammer on the hinge pin and the socket set on the plate. "Free the
          seized kickstart" (the old bike): the 10 mm spanner on the clutch cover, <kbd>E</kbd> soaks the kickstart, the hammer taps it, <kbd>E</kbd> held works it, <kbd>E</kbd>
          greases it, the 10 mm does the cover up and <kbd>E</kbd> kicks it through. The wrong spanner slips; a nut or bolt past the click strips, a forced rod kinks, a forced drill
          runs the crack on, a tie pulled too hard snaps and a forced pedal bends. A step out of turn doesn't go and says why.`,
        tip: 'The snow blade by hand: the socket set on the mount plate, the 13 mm on the angle pin.',
      },
      {
        q: 'What is the workshop manual on the bench?',
        a: `The fat paperback lying open at the far end of the workbench from the vice. It has a chapter for every vehicle on the farm and a page for every job the
          bench does on it: the tools, the steps in order, the figures (plug gaps, valve clearances, torques, tyre pressures) and a drawing. Look at it and press
          <kbd>E</kbd> to read it: <kbd>&larr;</kbd> <kbd>&rarr;</kbd> turn a page, and from a vehicle's contents page they go a whole vehicle at a time; there
          <kbd>W</kbd> <kbd>S</kbd> pick a job and <kbd>E</kbd> turns to it. <kbd>B</kbd> puts it down, open where you left it, and you can see the page from
          the bench. The older vehicles' copies have been about a bit: oily thumbprints, a mug ring and a corner torn off.`,
        tip: 'The workshop manual lies open on the workbench: E to read it, the arrows to turn the page.',
      },
      {
        q: 'Can I do the bench jobs without the steps on the screen?',
        a: `Yes. The last row of the bench menu, "Steps on the card", turns them off with <kbd>E</kbd> (and on again). Off, the bench card says only which step
          you are on, a job by hand names no step and nothing glows, and the steps are only in the workshop manual, open beside the card while you work:
          <kbd>&larr;</kbd> <kbd>&rarr;</kbd> turn it to the job. On a job by hand its page shows at the side of the screen once the book is open at it. The
          game remembers the setting in your browser.`,
      },
      {
        q: 'Why is the manual already open at the job?',
        a: `Amy. If she is by the bench and not busy when you start a job, she has the manual open at its page before you ask. Jess never reads it.`,
        spoiler: true,
      },
      {
        q: 'Why does the spanner slip, or the plug not go in?',
        a: `A spanner that isn't the size of the nut slips off it. Let go straight away and nothing is hurt; keep holding and you round the hex off. An old plug
          with a rounded hex takes much longer to get out with the right spanner, and rounding the new one spoils the job. Hold the plug spanner on too long
          doing the new plug up and you strip the thread in the head, which spoils it too. Steps go in order: a new plug won't go in while the old one is still in.`,
      },
      {
        q: 'Can a girl pass me a tool?',
        a: `While you are doing a job by hand with your hands empty, look at Amy or Jess and press <kbd>Enter</kbd>: her wheel has "Pass me the ..." for the tool the
          step wants, if it is in the toolbox or on the tool board. Amy always hands you the right one. Jess, now and then, hands you the wrong one for the laugh,
          so look at what you have been given before you put it on the part.`,
        tip: 'Doing a job by hand, ask a girl to pass you the tool on her wheel. Check what Jess hands you.',
      },
      {
        q: 'Where do I park a quad to work on it at the bench?',
        a: `The workbench stands against the end wall on your right as you ride in at the barn's doors, with its bay marked out in front of it by a wheel stop and striped corner kerbs. Ride in, bear right across the open floor and stop inside the marks. Nothing stands in the way: the barn's steel columns are all along its walls.`,
        tip: 'The workbench is on the right as you ride into the barn: stop in the marked bay in front of it.',
      },
      {
        q: 'Why are there no posts holding up the middle of the barn\'s roof?',
        a: `The barn is built on steel portal frames, one every few metres along it: a column against each long wall and two rafters up to the ridge, joined stiffly at the eaves so the frame can't spread. That carries the whole 18 m span with nothing standing in the floor, which is why farms build them: the floor stays clear for machinery.`,
      },
      {
        q: 'How do I buy a compressor, a parts washer or a pit?',
        a: `Look at the shed catalogue lying on the workbench in the barn, at the front edge between the toolbox and the booster pack, and press <kbd>E</kbd>. Three pieces are in it, each with a picture beside it so you can see what you are buying, and you can buy them in any order,
          with money from the tin: the compressor (£120), the parts washer (£200) and the inspection pit (£450). Press the number once to ask and again to buy. A piece you pay for turns up in the barn
          the next morning: the compressor on the back wall beside the barn find, the parts washer at the end of the workbench and the pit in the floor of the big bay: a real hole about a metre and a half deep, lined in block, with steps and a grab rail at one end and a roll-up steel cover that winds over it. You can walk down into it, and a vehicle driven into the open part drops in. Each one puts right faults that nothing else can.`,
        tip: 'The shed catalogue lies on the workbench. Compressor £120, parts washer £200, pit £450; they turn up the next morning.',
      },
      {
        q: 'Do the girls use the compressor and the parts washer?',
        a: `Yes, on their own, once you have bought them. Park a vehicle in the barn near the piece (within the compressor hose's reach), switch it off and get off it, and a girl with nothing better to do
          may go over and do what it needs: the tyre pressures after a cold morning or with one tyre down at the compressor, or a gummed carb, caked brakes, a gritty chain or a clogged fuel tap
          at the parts washer. Sealing a leaking bead and changing a valve core are left to you. Amy is careful and nearly always gets it right; Jess rushes it and often botches the fiddly part,
          so the fault comes back a little. Either way Amy writes it in her logbook on the workbench.`,
        tip: 'Park a vehicle near the compressor or the parts washer, switch it off, and a girl may sort its tyres or wash its parts for you.',
      },
      {
        q: 'How do I open and close the inspection pit?',
        a: `With its cover. The steel cover rolls onto a drum at the end of the pit away from the steps: look at the drum and hold <kbd>E</kbd> to wind the cover back off the pit, and hold it again
          to wind it back over. Each hold goes the other way from the last, and letting go stops it where it is, so you can leave it part pulled back. It starts each day wound right over.
          With the cover over you can walk or drive straight across; where it is wound back the pit is open. Its lamps come on with the barn's strip lights when the generator is running.`,
        tip: 'Hold E at the pit cover\'s drum to wind it back or over; letting go stops it part way.',
      },
      {
        q: 'How do I get down in the inspection pit?',
        a: `Wind the cover back and walk down the steps at the end nearest the doors. You can climb out the same way. Step off the side instead and you drop in, which is a long way down,
          so mind where you walk while it is open. You can't wind the cover over while a girl or a vehicle is down there, or back from under a girl standing on it, and you can't reach the drum from inside.`,
        tip: 'Walk down the pit\'s steps at the doors\' end; step off the side and you drop in.',
      },
      {
        q: 'How do I work on a vehicle from the pit?',
        a: `Drive it into the big bay over the pit with the cover wound over, line its wheels up between the yellow guides, switch it off and get off. Then wind the cover back under it, walk down
          the steps, look up at it and press <kbd>E</kbd>: the bench's menu opens for that vehicle, picked on the first of the pit's jobs. The pit's four jobs (the silencer, the sump gasket, the caliper and the
          wheel bearing) are done from down there and not from the bench; the toolbox doesn't have to be on the bench for them, though anything else on the menu still wants it there.`,
        tip: 'The pit jobs are done from down in the pit: stand under the vehicle and press E.',
      },
      {
        q: 'What happens if I drive into the inspection pit?',
        a: `Where the cover is wound back, the pit is a real hole. Drive in off line and a wheel drops in: the vehicle tips or sticks there, and stays until the next morning, when every vehicle is parked afresh. Cars, the tractor and the
          bigger vehicles straddle it easily; a quad's wheels only just do, so line it up on the guides, or drive on with the cover over and wind it back under the quad.`,
      },
      {
        q: 'What does each piece of the shed kit mend?',
        a: `The compressor sets tyre pressures, seals a leaking bead, changes a dud valve core and evens up tyres that the cold has shrunk or that are lopsided. The parts washer cleans a carb gummed with varnish
          (more than the ordinary carb job reaches), flushes a clogged fuel tap and its gauze, washes and oils a gritty chain and scrubs caked brakes. The pit lets you patch a holed silencer, renew a weeping sump gasket
          on a four-stroke, free a dragging caliper and replace a worn wheel bearing. The valve core, the gasket and the bearing each take a new one from the parts rack, so keep a few in. Press <kbd>R</kbd> on the bench menu for the page of jobs. The faults themselves come on whether or not you own the piece,
          so a tyre that keeps going soft or a brake that grabs and drags is a reason to go shopping.`,
        tip: 'Tyres going soft, a gummed carb, caked brakes, a holed silencer: the shed kit mends what the toolbox can’t.',
      },
      {
        q: 'Why does a tyre keep going soft, even after I pumped it up?',
        a: `Four things do it. A leaking bead lets air out slowly all the time, the cold shrinks the air in all four tyres on a frosty morning, a lopsided tyre sits lower than the others after a knock,
          and a valve core that has stopped sealing lets one wheel down while it stands, so it is flat in the morning. All four are mended at the compressor in the barn. Press <kbd>R</kbd> on the bench menu to find
          the jobs; look first, and the toast tells you what you are seeing.`,
        tip: 'A tyre that goes down while parked is a dud valve core; one that sags slowly all day is a leaking bead.',
      },
      {
        q: 'Why is the carb running badly after I cleaned it, or the brakes weak and a wheel dragging?',
        a: `Some faults are deeper than the usual jobs reach. Varnish in the carb's jets, a clogged fuel tap that starves it at full throttle, a chain packed with grit and brakes caked in mud all want the parts washer.
          A sticking caliper that drags, a worn wheel bearing that wobbles and hums (the hum rises as you speed up and comes from the wheel it is in, so you can hear which side and end before you look), a holed silencer that is loud and weak and a weeping sump gasket want the pit. The bench menu has a
          job for each, in the engine or the wheels and brakes group, and its look-it-over step tells you which wheel it is.`,
      },
      {
        q: 'Why did a girl wander off with her phone?',
        a: `Her phone rang. Now and then, when she has nothing to do, a girl goes off out of earshot to take a call, talks for a bit, and comes back to tell you the news. Stand near her when she comes back and she says it.
          Most calls are good news. A bad one leaves her in a mood for a few minutes (Amy longer than Jess): she is sulkier with you, more likely to say no when you ask and keener to take a quad off on her own.
          A little time, or a ride together, brings her round. Jess's phone goes more than Amy's.`,
        tip: 'If a girl comes back from a phone call in a mood, give her a few minutes. It wears off.',
      },
      {
        q: 'Why is a girl working on a quad at the bench?',
        a: `With a quad parked in the yellow bay and switched off, and the toolbox on the bench, a girl may decide to work on it herself, doing whatever it needs most (a puncture,
          a dirty carb, low oil in a two-stroke, a tired plug). Amy is the keener. She will stop and ask you for a hand: "Pass me the ten millimetre" or "Hold the torch". Go to the bench and press <kbd>E</kbd> when the prompt shows.
          Be quick and she likes you for it; ignore her and she fetches it herself, which takes longer and makes her likelier to slip. Amy writes what she did in her logbook.`,
        tip: 'Amy asks for the ten millimetre or the torch at the bench. Go to it and press E to help.',
      },
      {
        q: 'Jess has left a job half done at the bench. What do I do?',
        a: `She has a go, botches a step and asks you to finish it. Look at the bench and press <kbd>E</kbd>: the job carries on from the step she got to. Because she slipped it will come out
          rough, but she is pleased you finished it. Leave it for about four minutes and she gives up, and the quad is left as it was. Park a different quad in the bay and nothing happens until the job is cleared.`,
      },
      {
        q: 'Why does Amy put a boiler suit on at the bench, and why is Jess covered in grease?',
        a: `Before a job at the bench Amy pulls her navy boiler suit on over whatever she is wearing: a one-piece work suit with press studs up
          the front, a shirt collar, two chest pockets with flaps, a long pocket for a rule down the side of her right leg, elastic across the
          back at the waist, the sleeves pushed up her forearms and the legs over the tops of her wellies. It has seen plenty of jobs, so it is
          stained with oil, worst on the knees and down the fronts of the thighs where hands get wiped. Her jumper or coat comes off while it
          is on. She takes the suit off again once the job is done, or straight away if the job is abandoned. Jess doesn't bother: every step
          she does puts more grease on her clothes, black smears down the fronts of her thighs and low on her top. It doesn't brush off
          like mud, and the hose only shifts it slowly.`,
        tip: 'Amy pulls a boiler suit on for a job at the bench. Jess works in her own clothes and gets grease on them.',
      },
      {
        q: 'Why are the girls\' hands black, and what is the smear on their shorts?',
        a: `Grease. A job at the bench blackens a girl's hands with every step, boiler suit or not, as the suit doesn't cover her hands, and
          Amy gets some on her fingers when she pulls the dipstick to check the oil on her walk-round before she rides. Once they are black
          she wipes them down the fronts of her thighs, and again a while later if they still are, which leaves a smear of finger marks on her
          shorts (in her boiler suit she wipes them on that instead). Wiping never gets them clean: they wear off slowly over half an hour or
          so, and the hose clears them in a few seconds. The smear is ground in like the grease from the bench, so the hose only shifts it
          slowly. With her gloves on, the grease shows on her gloves.`,
        tip: 'Black hands are grease from the bench or the dipstick: she wipes them on her shorts, and the hose clears both.',
      },
      {
        q: 'What does the old spark plug tell me?',
        a: `How it has been running. The plug job hands it you to look at, held up with a feeler gauge in its gap: a pale tan nose is right, black and
          sooty means it has been running rich (too much choke, a clogged air filter, too much oil in the mix), white and blistered lean, wet and oily a
          tired or over-oiled two-stroke, and a rounded electrode with a wide gap an engine that has done a lot of hours.`,
        tip: 'The old plug tells you how an engine has been running: tan is right, sooty is rich, white is lean.',
      },
      {
        q: 'What do I do with a part once I have taken it off at the bench?',
        a: `The look step of four jobs hands you the old part to hold up and turn to the light: the plug, the air filter (in a full service), the piston
          and the chain. Look at it, then pick with <kbd>W</kbd> and <kbd>S</kbd> and press <kbd>E</kbd>: put it down on the bench and the job carries on
          with the new part, or put it back in and the job stops there, with nothing taken from the shelf and nothing put right. A girl standing near you
          leans in to look and says what she makes of it: Amy is usually right, Jess often isn't.`,
      },
      {
        q: 'How can I tell an air filter, a piston or a chain is worn?',
        a: `Take it off at the bench and look. An air filter goes from cream through dusty brown to caked with lumps of mud in its folds. A piston from a
          two-stroke that has scuffed shows a few bright marks on its skirt; one that got too hot is scored dark down one side with its rings stuck; one
          that seized has aluminium smeared down it. A chain held up by its ends hangs lower the more it has stretched, and is orange with rust when it
          has gone bone dry.`,
      },
      {
        q: 'Does the weather change how an engine runs?',
        a: `A little. Cold, dry air is dense, so an engine pulls harder, but past a carburettor's fixed jet it also runs a touch leaner. Warm, muggy air
          (and rain, and wet ground) is thin: it is flatter and a little richer. Injected engines and diesels adjust for it, so they only feel the change in pull. On the
          the Hornet and Adder the toolbox's jet kit tells you what the day wants, and a damp day wants a smaller jet than a dry one at the same temperature.`,
        tip: 'Cold dry air makes an engine pull harder; warm muggy air makes it flatter. The jet kit tells you what the day wants.',
      },
      {
        q: 'How do I set one tyre\'s pressure?',
        a: `You need the compressor from the shed catalogue (see "How do I buy a compressor, a parts washer or a pit?"), standing in the barn, and the vehicle within reach of its hose.
          Then put the toolbox down by a switched-off quad and look at a tyre valve: it reads that tyre's pressure, and <kbd>E</kbd> opens "Pump the tyres up" or "Let the tyres down",
          each done by hand a valve at a time on the compressor's line. Softer tyres grip better in mud, harder ones roll easier on the track.
          Without the compressor the valves still read, but the toolbox can't change a pressure.`,
        tip: 'The toolbox has no pump now: tyre pressures are set at the compressor from the shed catalogue.',
      },
      {
        q: 'How do I tell when my tyres are worn out, and what do I do about it?',
        a: `Tread wears away as you drive: faster on the tarmac, much faster if you spin the wheels or do doughnuts, and slower in mud. The lugs on the tyres themselves shrink and go smooth as it goes,
          and each tyre valve, with the toolbox down by the vehicle, reads the tread with its pressure ("tread Front 82%  Rear 30%"). A bald tyre has less grip, most of all in mud and on wet grass, and picks up a puncture more
          easily. To put it right, park the vehicle in a bay at the workbench and choose "Fit new tyres": it takes the worn end's tyres (two on a quad, one on a bike) from the tyre rack. The job only appears once an end is worn.`,
        tip: 'Tread wears with distance and wheelspin. Park it at the bench and fit new tyres from the tyre rack.',
      },
      {
        q: 'Where do the new tyres come from, and what if there are none?',
        a: `The tyre rack on the barn's west end wall, left of the helmets, keeps a stack for each size: small quads (the kids' quad and the mini moto), quads, sport quads, the old three-wheeler, the Yak, the Moorlands,
          the cars and the tractor. The tag on each shelf says the size; the stack shows how many, up to five. Look at the rack and press <kbd>E</kbd> for the exact number, then the number of a size to order two. The post van brings them like any other part (see "How do I order spare parts"), and you open the parcel by the barn door to put them on the rack. A quad starts with some in stock, but the Yak, Moorlands, cars and tractor have none until you order, so watch their tread. With too few on the rack the bench greys the job out and says how many it wants.`,
      },
      {
        q: 'Why does it pull to one side and feel draggy?',
        a: `A tyre let down too far (under about 2 psi, read at its valve) squashes off its rim: the bars pull towards it and it drags. Pump it
          back up at the compressor. A slow puncture does much the same, and the gauge's reading shows it going down.`,
      },
      {
        q: 'Why does it knock when it is cold and then go quiet?',
        a: `That is piston slap. On an old, worn engine the piston is loose in its bore and clacks against the wall at idle and when you pull away. It goes
          as the engine warms and the piston swells to fit. It does no harm; it is just the engine's age. A service doesn't cure it, because the wear is in the
          piston, but a new piston and rings do: on the two-strokes that is the top-end rebuild at the bench, and on the Hornet the big-bore kit.`,
      },
      {
        q: 'What can I tune with the toolbox?',
        a: `The idle screw, the carb mixture, the throttle stop (screw it out for more top speed), the rev limiter, the clutch springs and (with the compressor) the tyre pressures, plus
          the main jet on a two-stroke, from the jet kit. Each part reads its setting, its stock value and what it does, and its wheel says the trade-off. Each is done by hand on its part of the vehicle: see the next question.
          Taking the silencer off makes it louder, rawer and a little stronger. "Put it back to stock" puts everything back as it came.`,
      },
      {
        q: 'How do I change the idle, the mixture, the jet, the throttle stop, the rev limiter, the clutch springs or the tyre pressures?',
        a: `By hand, on the part itself. With the toolbox down by the vehicle, <kbd>E</kbd> on the part opens a wheel of its two ways (or pick the job under Tuning
          in the workbench's menu), and the guide under the crosshair names each step and where its part is. The setting itself moves on a step you hold:
          hold <kbd>E</kbd> with the tool on the part and it goes a click at a time, the setting read out under the crosshair, and let go where you want it (a tap leaves it as it is).
          The idle and mixture screws are on the side of the carb (on a diesel, the idle screw is at the injection pump), turned with the flat screwdriver.
          A new main jet goes in under the float bowl, which comes off with the cross-head. The throttle stop is at the throttle on the bars, its locknut on the 10 mm spanner.
          The rev limiter's plug is in the loom by the plug lead: pull it apart and turn its dial. The clutch springs are under the clutch cover, or on a
          CVT's drive pulley under the belt cover, on the socket set. The tyres are aired one valve at a time on the compressor's line, reading its gauge.
          Hold on against the end of a setting's travel and you force it: a screw's slot strips, the limiter's dial snaps back against its stop, a tyre is blown up too hard.`,
        tip: 'Tuning is done by hand on the part: hold E on a turn step and let go when the reading under the crosshair is where you want it.',
      },
      {
        q: 'How do I put a vehicle back to stock?',
        a: `"Put it back to stock", on the part of the first setting you have moved, with the toolbox down by it, or under Tuning on the workbench, is a job by hand with a step for each setting you have
          moved: the idle screw, the mixture screw, the jet, the throttle stop, the limiter's dial, the clutch springs and the tyres, in that order, each held
          until it is back exactly as the vehicle came. Settings you never touched are skipped.`,
      },
      {
        q: 'Why is it running rough and stumbling?',
        a: `Wear. Engines wear as they run, faster when worked hard, and much faster if you thrash them cold or while they're running in after a rebuild. A worn
          engine idles lumpy and shakes, and past a point it stumbles through misfires and dies now and then. A service (hold <kbd>E</kbd> on "Service it" at the toolbox) brings it back.
          The game keeps count of who did the damage, and the girls know.`,
        tip: 'Rev a cold engine hard and it wears several times faster. Let it warm up first.',
      },
      {
        q: 'My two-stroke seized. Is it ruined?',
        a: `No, but it's a bench job. A seized engine won't turn at all, and the toolbox can't help: park the quad in the bay, switch off and pick "Rebuild
          the top end". Undo the head, ease the barrel off, look at the piston, fit the new piston and rings and put it back together, doing the head nuts up
          evenly. Then sort out whatever caused it (straight petrol, too lean a jet, no oil). A rebuilt engine wants about ten minutes of gentle running before
          it's thrashed. An engine that has only started to nip up can still be stripped down with the toolbox (<kbd>F</kbd>).`,
      },
      {
        q: 'What are the pods?',
        a: `Two accessory dashes, one analogue and one digital, that show revs, fuel and temperature for whatever they're fitted to. At a switched-off quad
          or the tractor with the toolbox, <kbd>Y</kbd> fits the analogue one, <kbd>U</kbd> the digital one and <kbd>O</kbd> takes it off.`,
      },
      {
        q: 'What do the little pictures on the dash and pods mean?',
        a: `A thermometer in water is the engine temperature, a petrol pump is fuel, an oil can is the oil, and two axles joined by a shaft is four-wheel drive
          (with a ring in the middle when the diff lock is in). A coil is the glow plugs, a battery is charging, a P in a circle is the handbrake. They light
          when something needs your attention and are dull grey otherwise. N and R stay as letters.`,
      },
    ],
  },
  {
    id: 'girls',
    title: 'Amy and Jess',
    entries: [
      {
        q: 'How old are Amy and Jess?',
        a: `Amy is 23 and Jess is 22. They are grown women who work on the farm with you. Amy is still learning to drive and has her eye
          on the engines course at the college: plenty of people do both in their twenties.`,
        tip: 'Amy is 23 and Jess 22: they work on the farm with you.',
      },
      {
        q: 'What are they looking at?',
        a: `Whatever catches their eye: whoever is talking, a quad starting, stalling, backfiring or being revved nearby, a horn, something going
          past or tipping over, and you now and then. With nothing going on they look about. A bang turns their heads at once, and if it goes
          on behind them they turn round to see. Before they walk off anywhere they look where they are going first, and while they are busy
          (starting a quad, driving) they mostly watch what they are doing.`,
        tip: 'Rev a quad near the girls and watch them turn to look.',
      },
      {
        q: 'Why don\'t they look round at a quad just idling?',
        a: `They only turn for a quad being revved: someone opening the throttle so the engine climbs well clear of its tickover. An engine
          sat idling, even one that hunts up and down, runs rough or idles fast on the choke, is just noise in the background, and a gentle
          whiff of throttle doesn't count either. A good blip does, and the harder it goes up the rev range the more it catches the eye.`,
      },
      {
        q: 'Why does she do what she does?',
        a: `Because of what she wants. Each girl gets cold on a dull or wet day, lonely with nobody about, restless for a bit of excitement,
          tired from being on the go, and bored stood about with nothing to do. Every couple of seconds while she's free she weighs up what
          she could do (warm her hands on an idling engine, get into a cab, sit on the bales, take a quad out, put the kettle on, ask you a
          favour) against what she wants most, and does the best of it, with a whim now and then. Leave a quad idling near them on a cold
          day and they'll come and warm their hands on it.`,
        tip: 'On a cold day, leave a quad idling near the girls and they come to warm their hands.',
      },
      {
        q: 'Why is one of the girls short with me today?',
        a: `Each girl has a mood that follows how her last few minutes have gone. Stood about cold and bored (Amy feels the cold sooner, Jess
          gets bored sooner) and it sinks: she walks a little slower, is less keen on everything and answers you shortly when you ask her
          something. A good ride, company and a warm-up lift it again, and a girl in a high mood walks briskly and says so. It comes and goes
          over a few minutes, and she never refuses you because of it. Give her something to do, or take her for a ride.`,
        tip: 'A girl in a low mood is cold and bored. Take her for a ride, or get her warm and she comes round.',
      },
      {
        q: 'Why did she say she was busy when I called her over?',
        a: `She was on her way to something she'd decided to do: a sit down, a cup of tea, a drive. Whatever you ask her takes her from it, and
          she says so. It stays on her mind for a couple of minutes, she's keener on it than before, and when she gets back to it she says so.`,
      },
      {
        q: 'Why did she say "tea, then" and name two things?',
        a: `Now and then, as she sets off to do one thing, she has a second in mind and says so: "Tea first, then I am taking a quad out." She does the
          second when she is next free, unless something gets in the way. Ask her for something else, or leave it too long, and the plan is off.
          Amy plans ahead more often than Jess.`,
        tip: 'Sometimes a girl names two things she means to do, one after the other. Ask her for something and the plan is dropped.',
      },
      {
        q: 'Why do the girls go and stand together?',
        a: `They're friends. A girl who wants company and sees her friend stood about a little way off goes over to her (and often says so),
          and the two stand and talk, facing each other. When one sets off for a look round, a sit down or a cup of tea, the other may tag
          along a step behind. Amy tends to follow Jess about to keep an eye on her; Jess can't stand on her own for long. Fallen out, they
          keep apart.`,
        tip: 'Walk up to the girls stood talking and they turn a little to let you in.',
      },
      {
        q: 'Why do they turn when I walk up to them?',
        a: `Stood talking together, the two open up to let you in: each turns a little from facing her friend towards you, so the three of you
          face the middle. Walk off and they turn back to each other.`,
      },
      {
        q: 'Why does she kick the tyres, or wipe the seat?',
        a: `Stood about, the girls pass the time with whatever is next to them. Beside a quad, Jess gives a tyre a kick and Amy wipes the seat
          down. On a cold day they rub their hands, in bright sun they shade their eyes, when a shower is coming on they look up at the sky,
          and now and then they check their phones (Jess far more than Amy).`,
        tip: 'Stood by a quad, Amy wipes its seat down and Jess kicks its tyres.',
      },
      {
        q: 'Why did she cover her ears, or flinch?',
        a: `They react to what happens near them. A backfire or a bang makes them flinch, a quad leaping forward right by them makes them hop
          back, and revving flat out beside them makes Amy cover her ears (Jess likes the noise). A quad going over gets a gasp, a good jump a
          cheer (Jess throws her arms up, Amy claps), and Amy turns away from two-stroke smoke.`,
        tip: 'Land a jump where the girls can see it and Jess will cheer.',
      },
      {
        q: 'How do I talk to them?',
        a: `Look at one and press <kbd>Enter</kbd> to open her wheel (<kbd>E</kbd> is for things, <kbd>Enter</kbd> for people). It works from the saddle too, and on the back of a quad while she drives; look at nobody and it opens your own wheel, where "Call them" whistles for the girls and you ask for a race. Move the mouse to a slice and click, or press its number. The first ring has a slice
          for each vehicle she could do something with; a vehicle's slice opens a second ring of what she could do with it. Right-click or Backspace
          goes back; <kbd>B</kbd> goes back a ring and closes it from the first.`,
      },
      {
        q: 'How do I find the girls on a farm this big?',
        a: `Look at nobody, press <kbd>Enter</kbd> and pick "Call them": you whistle, loud. A girl you could walk to in a minute comes over; one further off, but still in earshot,
          calls back where she is ("I'm by the ford!"). Beyond earshot nobody hears you. You can whistle on foot or on a quad.`,
        tip: 'Enter at nobody, then "Call them", whistles for the girls.',
      },
      {
        q: 'Why will not the girls walk across the whole farm?',
        a: `A girl will not set off on a walk of more than about 150 metres by her own choice. If she wants the hut, the flask or a cup of tea from the barn and it is
          further than that, she asks for a lift on the back of your quad when you are sat still close by, or takes a quad of her own and drives there. On the back of
          yours she says where she wants to go, and gets off when you stop within about 30 metres of it. On her own quad she parks near it, gets off and does what she went
          for (sits in the hut, has her tea). Ask her to come to you from further than that and she stops where she is and calls out for you to come back for her.`,
      },
      {
        q: 'What can I ask them to do?',
        a: `Get on the back of a quad, start one, take you for a ride, follow you, drive one, stand by one, sit on the front rack, climb onto the tractor
          or into the Yak and the Moorland, and more. The wheel only shows what makes sense at the time.`,
      },
      {
        q: 'Why does she say I braked hard?',
        a: `With a girl on the back, it counts as braking hard when you keep the brake on hard for a moment from more than walking pace and lose a
          good bit of speed. A quick dab doesn't count, however sharp. Amy notices a little sooner than Jess. Tap <kbd>S</kbd> rather than holding it to
          slow down gently.`,
      },
      {
        q: 'Where do the girls drive when they go off on a quad?',
        a: `Mostly somewhere. More often than not a girl driving a quad on her own picks a place on the farm, such as the drive, the muck heap, the
          foot of the hill, the moor gate, the jump or the track, goes there by the gateways, stops for a moment and drives back. The rest of the time
          she potters about in loops near where she started.`,
      },
      {
        q: 'How do I get a girl to drive me about?',
        a: `Ask her from the wheel ("Take me for a ride"), or just sit on the back of a parked quad (<kbd>E</kbd> at its back seat) and wait: after a while a free girl
          comes over and drives you about in big loops. On the back, <kbd>E</kbd> opens a wheel to ask her to stop, slow down, speed up, let you off,
          let you drive, or coach her.`,
        tip: 'Sit on the back of a parked quad with E and wait: one of the girls will come and drive you.',
      },
      {
        q: 'Why is she standing up on the quad?',
        a: `Driving a quad, the girls ride it as a farmer does: they lean into the turns, stand up on the footboards over rough ground (and sit
          down again once it has been smooth a little while) and sit back going down a steep bank. Jess also stands up now and then on a good straight run,
          just for the fun of it. Amy never does.`,
        tip: 'Watch a girl drive over rough ground: she stands on the footboards, and sits back coming downhill.',
      },
      {
        q: 'Why does she turn round when she backs up?',
        a: `To see where she is going. Backing a quad or a car up, a girl turns her body from the hips and looks round behind her, over the
          shoulder on the side the back is swinging to (her right if she is going straight back), and faces forward again once she stops.`,
        tip: 'Watch a girl back away from something she nearly drove into.',
      },
      {
        q: 'Why does she sit so far forward on a quad?',
        a: `To reach the bars. A quad's grips are wide and well out in front, so a girl driving one sits up near the front of the seat and leans in a little with her
          shoulders forward, and her hands close round the grips. She comes forward only as far as she needs to: less stood up on the footboards, more sat back going downhill.`,
      },
      {
        q: 'Why does she walk with her arms out, or hunched over?',
        a: `She is walking to the ground and the weather. On stones, mud, a rutted track or a steep bank she holds her arms out for balance, takes short steps and watches
          her feet, and frost or soaked grass makes her just as careful. She goes round a puddle rather than through it. In a strong wind she hunches over, leaning into it
          when it comes across her, and walking into it slows her down.`,
        tip: 'On a frosty morning the girls walk carefully, arms out, and now and then one slips.',
      },
      {
        q: 'Did she just slip over?',
        a: `On frost or wet grass a step sometimes goes from under her. Mostly she throws her arms out and catches it; now and then she goes down on her side, stays there a
          moment and gets up and carries on. Amy keeps her feet more often than Jess, and either slips more when hurrying. She isn't hurt.`,
      },
      {
        q: 'Why did she climb over the gate instead of opening it?',
        a: `On foot, a shut field gate on a girl's way is quicker to climb than to open and shut again, so she climbs it and leaves it shut: hands on the top bar, a
          foot on a bar, a leg over, sat on the top a moment and down the other side. Jess often just vaults it. An open gateway close by is still the way she goes,
          and with something in her hands she goes round. On a quad she can't climb it, so she goes another way.`,
        tip: 'The girls climb shut field gates on foot rather than opening them. Jess often vaults them.',
      },
      {
        q: 'Can I teach them to ride better?',
        a: `Yes. Each is better or worse at starting, the choke, cornering and mud (and at bump-starting and double-declutching, which you teach by showing her). Riding on the back while she drives, the wheel has "Coach her" when there's
          something to coach. Advice at the right moment teaches her a good step; the same advice again straight away is nagging and annoys her. They also
          coach each other when they share a quad.`,
      },
      {
        q: 'How do I show her how to bump-start or double-declutch?',
        a: `Stand or ride near her while she is stood about, and open her wheel (<kbd>E</kbd> on her). "Watch me bump-start it" shows when you are on a manual with a
          dead engine, and "Watch me double-declutch" when you are on a Moorland or other box with no synchromesh in first and second. She turns to look; then do it
          (the bump-start FAQ above, or neutral, clutch up, rev to match, clutch down). If she was looking while you did it she picks it up in one go, and
          she says so. If something else caught her eye she says she missed it, and you can ask again. She gives up after about 45 seconds if you do nothing.
          What she knows shows: a girl who has learnt to bump-start pushes harder and for longer, and one who has learnt to double-declutch stops grinding the gears.`,
      },
      {
        q: "Will Amy pass her driving test?",
        a: `Yes, in the end, and you can help. Amy takes the Finch out on the lane more often while she is learning. Sit beside her (get in the passenger
          seat) for a short while and it counts as a practice, one a day at most. After four she books her test for a couple of days later, and Jess
          has an opinion. The evening before she is nervous. On the morning she is gone to the village for a few minutes and comes back on foot with the
          result: most likely a pass, but she can fail, and then she needs two more practices before she tries again. When she passes the L plates come
          off the Finch for good, she is pleased with you, and the day's story and the achievements say so. The farm remembers all of it.`,
        tip: 'Sit beside Amy while she drives the Finch to help her practise for her driving test.',
      },
      {
        q: 'Can the girls teach me to drive a manual?',
        a: `Yes. Drive a manual quad (the Farm 300, RB300 or Hornet) with a girl on the back and after a little while she may offer you a lesson. Amy sets one
          thing at a time: pulling away without revving it, clutch control on a hill, changing down before a bank, smooth gear changes, and stopping
          without stalling. She watches what the quad actually does, tells you how it went, and moves on once you have done it cleanly twice in a row.
          Jess has one lesson, "faster", and no patience. What you have passed is kept from one day to the next.`,
        tip: 'Drive a manual quad with Amy on the back and she may offer you a lesson.',
      },
      {
        q: 'How do I pass a driving lesson?',
        a: `Do what she asks, as cleanly as you can. Two good goes in a row passes a drill; a bad one starts the count again, and after four bad goes in a
          row she calls it a day and offers again later. For the hill and the bank you need to find one: she will remind you now and then. Get off or
          stop driving and the lesson is over for now. Pass all of Amy's drills for her approval and a bucket-list tick.`,
      },
      {
        q: 'Do they like me?',
        a: `They each keep a score of how you treat them, though you never see it: rides, talking to her, riding her favourite quad, washing it, favours done,
          and how much you leave her out while her friend gets your time. The one who likes you more is kinder and keener. Treat them evenly and they stay even.`,
      },
      {
        q: 'Why is she cross about her quad, or pleased with it?',
        a: `Each girl is fond of the quad that is hers, and the more you look after it the fonder she gets. Run it nearly dry, or hold it flat out for several
          seconds, and she tells you off from a good way off, and if it was you she likes you a little less. Hose it down and she is proud of it, and likes you
          a little more. A girl who has been let down too often cares less and stops bothering, and how fond she is carries over to the next morning.`,
        tip: 'Keep her quad fuelled and washed, and go easy on the throttle: she notices.',
      },
      {
        q: 'Why is she jealous?',
        a: `Spend your time with her friend while she stands there and she wants your attention more and more, over a few minutes. Come over, ride with her or
          talk to her and it eases. Jealous, she shows off, plays pranks, asks you for things and starts daft dares more, and when it gets bad she sulks, may refuse
          a request and takes quads off alone. It fades by itself when she has no one to be jealous of.`,
        tip: 'A girl left out while you chat to her friend gets jealous: go and talk to her.',
      },
      {
        q: 'She asked me to do something. What was it?',
        a: `A favour: wash her quad, take her to the straw bales or the village pub, or fetch the jerry can. Nothing on screen reminds you, but talk to her and she will.
          Do it and she likes you a lot more; leave it six minutes and it lapses and she's put out.`,
      },
      {
        q: 'Why are the girls going on about something that happened earlier?',
        a: `They remember the day. A few minutes after a race, a tip or a bog, a seized quad, a row or Amy's driving test, the two of them can bring it
          up again when they are stood about together: who won the race and won't let it drop, who is not to be reminded about the mud. They bring each
          thing up once. Yours counts too, if you raced them.`,
      },
      {
        q: 'Why have they stopped talking to each other?',
        a: `They've fallen out, after a bad race, one taking the other's quad, or too many digs. For a few minutes they won't share a quad and the banter
          turns sharp. Each tells you her side; her wheel then has "You're right" (she likes you more, the row lasts longer) and "Make it up" (shortens it,
          and doing it to both quickly ends it).`,
      },
      {
        q: 'How do the girls make up after a falling out?',
        a: `Left alone, one of them makes the first move. After a minute or so it is usually the one at fault, and later the other might: she walks over
          with a mug of tea, or offers her own favourite quad if it is parked. Her friend usually takes it and the row is over; now and then she turns it
          down and the other waits a couple of minutes before trying again. You can still get them to make up from their wheels.`,
        tip: 'After a falling out one girl may take the other a mug of tea, or offer her own quad.',
      },
      {
        q: 'Can I race them?',
        a: `Yes. Ride up to the start line by the yard and press <kbd>Enter</kbd> and pick “A race”, or sit there with the engine running and Jess may dare you. Line up in the
          middle lane. A lap only counts if you go round the track. For a drag race, ride to the start line on the drive, with cones on the verges, and press
          <kbd>Enter</kbd> and pick “A drag race”, or answer Jess when she blips her throttle at you. They also race each other. Nobody drives up the drive while a drag race is on.`,
        tip: 'Press Enter at the start line by the yard to race the girls.',
      },
      {
        q: 'Why won\'t the girls race when I ask?',
        a: `When you press <kbd>Enter</kbd> and pick “A race” they drop what they are doing, find a quad and set off, so it should only take a few moments. If they can't, the game
          tells you why after about fifteen seconds: one of them is carrying something or getting off a quad, there's no quad free for her (the one you're on is
          never offered, and the little ones belong to one girl), a race is already on, or you've rung the bell. The lap race needs both of them, and two different quads; the drag race, the hill climb and the cone course
          need only one. Ride up to the start line first: the lap race by the yard, the drag race on the drive, the climb at the cones past the stream, the cone course at the cones in the field.`,
      },
      {
        q: 'How do I time a run up the hill?',
        a: `Go down the lane and across the ford to the hill pasture. Just past the stream there is a gate of two big green cones with START painted on them: ride up to them on a quad and press
          <kbd>Enter</kbd> and pick “The hill climb”, then ride through them when you're ready. The clock runs from there. Go between the cones of each checkpoint in order (a cone
          either side, two on the way up) and on through the two blue FINISH cones near the top. Anywhere between the cones counts, so the line is yours: the gentler ground in the east
          is the easy way, the steep banks in the west are quicker if you dare. Your time goes up as a toast, and the best ones go on the board in the barn.`,
        tip: 'Press Enter by the green START cones past the stream, then ride through them to time a hill climb.',
      },
      {
        q: 'What do the cone colours mean?',
        a: `Green cones with START painted on them mark where a run begins, and blue cones with FINISH painted on them mark where it ends. Plain orange cones are just cones, like the ones in Amy's
          course. The lap race's line by the yard is both, so it is green. Press <kbd>M</kbd> and every start is a green square with an S and every finish a blue one with an F, so you can find them across the farm.
          Riding up to the start of a climb, the prompt tells you to press <kbd>Enter</kbd> to time it.`,
        tip: 'Green START cones begin a run, blue FINISH cones end it, plain orange ones are only cones. M marks them all.',
      },
      {
        q: 'How do I time a run round the cone course?',
        a: `Amy's cone course is a slalom of orange cones across the grass, west of the middle of the field, inside the track. Ride up to the first pair of cones on any vehicle and
          press <kbd>Enter</kbd> and pick “The cone course”, then ride through them when you're ready. The clock runs from there. Weave through each pair of cones in order, left then right, and on through
          the finish pair. Every cone you knock down adds two seconds and every gap you miss adds five. Your score goes up as a toast, and the best ones go on the board in the barn.`,
        tip: 'Press Enter by the first orange cones in the field, west of the middle, then weave through them to be timed.',
      },
      {
        q: 'How do I stand the cones back up?',
        a: `Walk up to the first cones and press <kbd>E</kbd> when it says so. Amy also stands them up herself a few seconds after a run, and they are all put up again when anyone starts another.
          A cone only goes over if something is moving when it touches it.`,
      },
      {
        q: 'Do the girls run the cone course too?',
        a: `Yes. Amy and Jess both ride to it in their free time and weave round against the clock. Amy goes slowly and carefully. Jess goes fast and now and then
          aims for the cones on purpose, so her score has the penalties in it. Whoever is near the finish times you when you finish.`,
      },
      {
        q: 'Why did my hill climb stop counting?',
        a: `You're out if you get off or stall for ten seconds, or take more than two and a half minutes. Missing a gate (going round outside its cones, or
          skipping one) doesn't count it, so go back through. Press <kbd>Enter</kbd> at the start cones again and pick “The hill climb” to try another run. It also asks one of the girls to race you up, in the dark too.`,
      },
      {
        q: 'Where are the records kept?',
        a: `On the second chalkboard inside the barn, on the back wall next to the jobs board: the best lap of the track, drag run, hill climb, pit climb, cone course and longest jump on the farm,
          and who set it. Press <kbd>E</kbd> at either board for a close view (the challenges are there too). You're told when you set a record, and when it's your best on the quad you're on.
          The girls set them too. They're kept from day to day, and one set today says so; only a new farm clears them.`,
        tip: 'The records for laps, drag runs, the hill climb, the pit climb, the cones and the longest jump are on the chalkboard in the barn.',
      },
      {
        q: 'What are the challenges on the chalkboard?',
        a: `Three set tasks, each with your best kept from day to day. Press <kbd>E</kbd> at either chalkboard in the barn for the close view, where they are listed under the records.
          <b>Cold start:</b> press <kbd>1</kbd> and the clock runs until every quad that hasn't run today has been started, with five minutes to do it (<kbd>1</kbd> again calls it off).
          It needs at least two cold quads, so it is best first thing, before you or the girls have been out. <b>Line-up:</b> park the quads nose to the hedge, one at each of the four old railway sleepers laid in the grass
          along the yard's south hedge, then press <kbd>2</kbd> at the board. Each quad scores for how near the middle of its space (the sleeper is its nose end) and how straight it sits, out of 100 for all four.
          A quad with someone on it, or still rolling, doesn't count, and three have to be in the spaces. <b>Clean climb:</b> a hill climb of yours with no stall and no tipping over counts
          on its own. Whichever of the girls is nearby says something when you finish one.`,
        tip: 'Challenges: E at the chalkboard, then 1 starts the cold-start clock and 2 judges the quads at the sleepers by the south hedge.',
      },
      {
        q: 'Do the girls climb the hill too?',
        a: `Yes. In their free time Jess (more often) and Amy ride down to the cones past the stream, wait a moment and go up against the clock. They say
          something at the top, or when their quad dies on a bank, and whoever's near the top times you when you finish.`,
      },
      {
        q: "Why didn't the girls notice that noise?",
        a: `They hear less in a downpour, inside the barn and with an engine running right beside them, so a far-off pop or backfire can go
          unnoticed then. Something loud and close still gets their attention, and anything they have to see (a quad leaping off, steam) does not depend on hearing.`,
      },
      {
        q: 'How do I get them back?',
        a: `Ring the bell on the post by the barn doors (<kbd>E</kbd>). They hear it anywhere on the farm, stop what they're doing and gather at the barn.`,
        tip: 'Ring the bell by the barn doors and the girls come back from anywhere on the farm.',
      },
      {
        q: 'Why won’t Amy ride that quad?',
        a: `She knows it has a fault, from her walk-round or her logbook. She won't ride it until it's put right, in the yard or at the bench. Jess rides it anyway.`,
      },
      {
        q: 'Why is Amy kneeling by the wheel before she gets on?',
        a: `That's her walk-round. Walking up to a quad she's going to drive, Amy usually gets down by the front wheel to squeeze the tyre before she
          gets on, ducks to look in under it if she's spotted the belt or the carb, or crouches at the fuel tap's bowl if it wants draining. The girls
          get down by the engine to listen when they reckon a plug, a rich mixture or wear is the trouble, and at the bench they kneel at a wheel
          they have off, duck under the carb and crouch at the plug. Jess goes straight to the starter.`,
        tip: 'Amy kneels by the front wheel to squeeze the tyre before she rides a quad. That is her walk-round.',
      },
      {
        q: 'Jess has gone off with my quad.',
        a: `Get off a quad and leave it running, and Jess may hop on and ride off with it. She brings it back after a minute or so, muddier and with less fuel.
          Switch it off when you get off if you want it left alone.`,
        tip: 'Leave a quad running and Jess may ride off with it. Switch it off if you want it where you left it.',
      },
      {
        q: 'Why did Jess yelp getting off a quad?',
        a: `A quad's silencer runs down its right side, and Jess sometimes swings off that side without looking. If the engine has been working or is still hot, her calf catches the pipe: she yelps, jumps back and says so. It doesn't hurt her for good, and she'll do it again another day. Amy always gets off the other side. Let a quad cool before you get off if you'd rather she didn't.`,
      },
      {
        q: 'What do they do when I leave them alone?',
        a: `All sorts: wander off for a look round, start a quad, take one for a drive, race each other, go for a ride together, spin doughnuts, show off to you,
          line the quads up by the barn, leave a mug of tea on a rack, sit with you on the rock at the top of the hill with a flask, fetch their lunch from the car at midday, help themselves to a biscuit from the tin in the barn, sit on the bales or the paddock fence on a fine day (or doze on the bales when they are sleepy), run for the barn or climb into a Moorland when it rains,
          warm their hands over a running engine, start a Moorland and sit in it to warm up, fetch jumpers when it's cold or wax jackets when it rains, or get their helmets from the hooks.`,
      },
      {
        q: 'Why has a girl gone to sleep on the bales?',
        a: `Each girl gets sleepier as the day goes on (Jess sooner than Amy, and quicker still when she has been on the go), and the only cure is a doze.
          On a warm, bright, dry afternoon a sleepy girl sits on the straw bales, nods off and snores softly: you can hear it if you stand close.
          The sleepier she gets, the less she does and the longer she takes to think of anything, so a girl who has been sitting about doing nothing may simply be worn out.
          She wakes herself when she has rested, after a few minutes, or when the sun goes in. Amy swears she was only resting her eyes.`,
        tip: 'A sleepy girl dozes on the bales on a sunny afternoon. She wakes by herself when she has rested.',
      },
      {
        q: 'How do I wake a girl who is dozing?',
        a: `Gently: walk up, press <kbd>Enter</kbd> and talk to her. She wakes, a bit embarrassed, and climbs down. Or rudely: rev a quad, sound the horn or make some other loud noise close by and she jumps awake.
          Jess laughs it off. Amy minds, and is cross with you for a while afterwards, so wake her gently if you want her on your side.`,
      },
      {
        q: 'How do I get a photo of a girl asleep?',
        a: `Find one dozing on the bales, stand in front of her and press <kbd>7</kbd>. She sleeps on through the shutter, and the picture goes on the cork board like any other. It also ticks "Caught napping" on the bucket list.`,
      },
      {
        q: 'Why are the girls wearing different coloured shirts from my last farm?',
        a: `Each girl's polo is the colour of the quad she likes best, which is dealt with the farm, so a new farm can mean new shirts.
          How many buttons each has undone is dealt with the farm too: Amy keeps hers done up or undoes the top one, and Jess can have
          anything from none to all of them undone. Both stay the same on that farm from day to day. The little leaping hare on the chest
          is stitched in whichever of navy, bottle green, burgundy or gold stands out most from the shirt.`,
        tip: "The girls' polos match the quads they like best.",
      },
      {
        q: "Why are the girls wearing something different today?",
        a: `What they have on top is dealt each day. Most days it's their polo. Some days it's a plaid flannel shirt over the polo, buttoned
          or worn open, with the polo's collar out over the shirt's and the shirt's sharper points just showing past it; some days a second polo, white or black and a size bigger, over their own, so you
          can see the one underneath at the collar and the sleeves, and down the open neck when the outer one is undone (not through it under her arms); and now and then a collar is popped. Jess is likelier than Amy to
          pop hers. About one day in ten each wears a white or pale blue shirt and a tie the colour of her polo, on its own or over the
          polo (undone, the polo shows down its open front, a clean line each side): Amy usually has it done right up, and Jess usually wears it loosened, anything from the top button to the whole shirt
          undone, the knot pulled down a little at the collar, the collar's points lying either side of the open neck and the tie hanging down the open front. A plaid buttoned up can be undone as far
          on her. On a very warm day (over 20°C at its warmest) Jess may turn up in just a string crop-top, and on a cool one either may
          wear a knitted cardigan (see below). Some days, Jess more than Amy, it's a hooped rugby shirt instead (dungarees are made, but not worn yet: see below). Their hair is dealt
          the same way: some days a girl has it tied back in a high ponytail with an elastic, Amy about one day in three and Jess about one in
          seven. It swings as she walks and rides, blows in the wind, comes out under the back of her helmet, and tucks away under her hood. A day's outfit stays the
          same all day, and a jumper or a wax jacket goes on over whatever they're wearing. What is under a layer stays under it: her polo
          doesn't come through a shirt or a plaid at her shoulders when she puts her arms up, its placket and buttons show only down the
          open neck of a shirt or second polo over it, and an untucked plaid hangs clear of her shorts at her hips.`,
        tip: 'The girls dress differently from day to day: a polo, a plaid shirt, two polos, a shirt and tie, or on a hot day a crop-top for Jess.',
      },
      {
        q: 'Why does her jumper go on a moment after she says she will put it on?',
        a: `Her clothes are cut to fit her, layer by layer, and each change has to be fitted to her again. Only the piece that changed and
          what lies on it are fitted, and that is done to one side while the game carries on, so a jumper, a wax jacket or a button no
          longer holds the game up. The new layer goes on all at once when it is ready, a moment later, so you never see her half
          dressed; if both girls change at the same time, they take turns, a frame apart. A new hairstyle is still fitted there and then, and can make the game pause for a moment.`,
      },
      {
        q: 'Why does one of the girls have her hair in a ponytail?',
        a: `Some days she ties it back. It's dealt each morning like her clothes: Amy wears one about one day in three, Jess (whose bob
          barely makes one) about one in seven. It lasts the day, swings as she moves, comes out under the back of her helmet and is
          tucked away when her hood is up.`,
        tip: 'Some days a girl ties her hair back in a ponytail: Amy about one day in three, Jess less often.',
      },
      {
        q: 'Why is one of the girls in a woolly hat, sunglasses or a hair band?',
        a: `They dress for the weather. On a frosty day (3°C or under at its warmest) a girl may turn up in a woolly hat and gloves: Amy, who
          feels the cold, nearly always, and Jess's hat has a bobble. On a sunny day she may have sunglasses pushed up on her head, and on a
          windy one a hair band holding her hair back. Only one thing goes on her head at a time. They are dealt each morning with her
          clothes and last the day. Her hat, sunglasses or hair band come off while her helmet is on and go back on when she takes it off;
          the same with her hood up; her gloves stay on.`,
        tip: 'On a frosty day the girls may wear woolly hats and gloves; on a sunny one, sunglasses pushed up on their heads.',
      },
      {
        q: 'Why are the girls in jeans or joggers today instead of their shorts?',
        a: `Their bottoms are dealt each morning by the weather. On a warm day it's usually their shorts, but on a day colder than 14°C at
          its warmest, or a snowy one, never: then jeans tucked into their wellies, black leggings or grey joggers. With wellies on (and not
          jeans) a girl may have thick socks folded over their tops. On a dry, warm day she may wear white trainers instead of her wellies,
          Jess far more often than Amy, and she'll regret it once they're muddy. Whatever she has on takes the mud.`,
        tip: 'The girls wear shorts on a warm day; on a cold one, jeans, leggings or joggers in their wellies.',
      },
      {
        q: 'Why is a girl in a gilet?',
        a: `It's a cool day. On a day no warmer than 14°C at its warmest a girl may put on a quilted gilet over her polo or plaid, navy,
          bottle green or dark olive, quilted in diamonds or in channels, with press studs down the front, a stand-up collar, two hip
          pockets and sometimes a chest pocket. It has seen a few days on the farm, so it's grubby low down with a bit of straw stuck to it.
          Amy wears one more often than Jess. It's dealt each morning with the rest of her clothes and lasts the day: if she fetches a
          jumper it goes on under the gilet, and her wax jacket goes on over it.`,
        tip: 'On a cool day a girl may wear a quilted gilet over her polo, under her wax jacket if it rains.',
      },
      {
        q: 'Why is a girl in a cardigan?',
        a: `It's a cool day. On a day under 15°C at its warmest a girl may wear a plain wool cardigan in oatmeal, bottle green, navy or
          mustard, finely ribbed and a little bobbled, over her polo, a shirt or a buttoned plaid, with the collar of what's under it laid
          out over its V neck. It has ribbed bands up the fronts, at the cuffs and round the hips, five big brown horn buttons and two patch
          pockets. Amy wears one about one cool day in eight, buttoned to the second button or the third, sleeves down to her wrists; Jess
          about one in twenty-five, mostly open, her sleeves pushed up her forearms. A jumper, a gilet or her wax jacket goes on over it.`,
        tip: 'On a cool day a girl may wear a wool cardigan: Amy buttoned up, Jess open with her sleeves pushed up.',
      },
      {
        q: 'Why is a girl in a rugby shirt?',
        a: `Some days she wears one instead of her polo: a heavy cotton rugby shirt with broad hoops round her body and her sleeves, in navy
          and gold, bottle green and white, red and navy, or burgundy and sky blue. It has a stiff white collar, a short white placket with
          two white rubber buttons, white cuffs on its long sleeves (always pushed up her forearms), a small embroidered badge on her left
          chest, and it hangs loose over the top of her shorts with a short vent at each side. Jess wears one about one day in eight with
          both buttons undone; Amy about one day in twenty, done up. Never on a hot day, and on a cool one a cardigan comes first. A jumper,
          a gilet or her wax jacket goes on over it, with its collar out over the jumper's neck.`,
        tip: 'Some days a girl wears a hooped rugby shirt instead of her polo: Jess with both buttons undone, Amy done up.',
      },
      {
        q: 'Why is a girl in dungarees?',
        a: `Not on her own yet: they are held back until their bib is right, so for now you see them only from the Girls tab or
          <code>scene dungarees</code>. Once they are dealt, some days, on a day too cool for
          shorts, a girl will wear denim dungarees in place of her jeans or leggings, over her polo, a plaid,
          two polos or a rugby shirt, which is tucked in under them. They are mid-blue denim or faded navy drill, loose on her and worn paler
          at the knees, with a square bib up to the middle of her chest and a patch pocket on it split for a pencil, two straps crossing in
          an X at her back and hooked on to metal buttons at the bib's corners with metal clasps, a buttoned opening at each hip, and a
          rule pocket and a hammer loop down her right leg, the legs tucked into her wellies. Her top shows above the bib and at her arms,
          with its collar out. Amy keeps both straps up and the sides done; Jess often leaves one strap down hanging
          behind her, and the button at her left hip undone so her top shows through. A jumper, a gilet or her wax jacket goes on over them.`,
        tip: 'Dungarees are held back for now: try them on a girl with scene dungarees.',
      },
      {
        q: "Why is a girl's shirt flapping about?",
        a: `On a day she wears her plaid shirt open, its fronts hang free below her chest, and the wind gets under them. On a breezy day
          they lift a little and flutter; riding on the back of a quad at speed they stream out to her sides and flap, more the faster
          you go; with the wind at her back they blow forward. Under a roof, in a cab or with a jumper or a wax jacket over it, it stays still.`,
        tip: 'An open plaid shirt flaps in the wind, and streams out behind a girl riding on the back at speed.',
      },
      {
        q: 'Does the wind blow the girls\' hair?',
        a: `When her hair is tied back, yes. The wind blows her ponytail and the loose strands at her temples out the way it goes, more on a
          windy day and most in a gust, and riding fast streams them back behind her. In the barn, a cab or under a roof the air is still and
          they hang. In the rain her hair goes dark and glossy, and soaked through the ponytail clumps slimmer and hangs heavy, blowing and
          swinging less until it dries.`,
        tip: 'A girl\'s ponytail blows in the wind and streams back when she rides fast; soaked, it goes dark and hangs heavy.',
      },
      {
        q: 'Why do the girls look smoother than the rest of the farm?',
        a: `Their model is low-poly like everything else, but as the game loads each of their triangles is split into four and rounded a
          little, so their shoulders, bust, seat and face curve rather than fold, and their clothes, which are cut from their bodies, follow.
          Their hair keeps its sharp shapes. Add <code>?body=flat</code> to the address to see them as the model comes.`,
      },
      {
        q: 'Are Amy and Jess shaped the same?',
        a: `No. They start from the same model, but each is reshaped as the game loads: Amy taller and more evenly built, Jess shorter
          and curvier, with a narrower waist and wider hips. Both have a big bust, Jess's bigger and wider still, drawn afresh on the
          model as two round breasts that hang: each grows out of her chest just under her collarbone, is fullest at about the middle
          of her upper arm and curves round underneath. Their tops bridge the gap between them and fall from under them as a tight
          top does, rather than following them in, and a jumper or a coat over the top keeps the same shape. A shirt's buttons and an
          open neck follow the middle of her chest rather than a straight line down from her neck. Their polos and shirts fit close:
          a few millimetres off them across the front, a little easier round their sides as at a side seam.`,
      },
      {
        q: 'Why do the girls wobble on a running quad?',
        a: `Their bodies give with the shake, as a real body does. Sat on something running, the seat's buzz shows in them: a lumpy single
          like the green gives a slow, heavy wobble and a smoother engine a quicker shiver. A bump, landing on the seat, jumping down or
          running makes their bust, belly, the backs of their arms and their seat bounce and settle over a couple of swings. Their clothes
          move with them. The fuller the figure, the more it moves: Jess's bust moves about twice as far as Amy's.`,
        tip: 'The girls give with the shake: the seat\'s buzz, a bump or a run makes them wobble, Jess more than Amy.',
      },
      {
        q: 'Why is one of the girls in a shirt and tie?',
        a: `Ask her: the first time you talk to her on a day she's wearing it, she tells you. Amy is going into town later and isn't
          changing twice; Jess wants to know whether you like it.`,
      },
      {
        q: 'Do the girls blink?',
        a: `Yes. Each blinks every two to six seconds, now and then twice running; Amy's blinks are a little slower and steadier than Jess's. Their
          eyes stay shut while one of them is asleep on the back of your quad or dozing on the bales, and screw up tight when she laughs or flinches
          at a bang. Look at a girl's face from close up and watch.`,
        tip: 'The girls blink, and shut their eyes tight when they laugh or flinch.',
      },
      {
        q: 'Do the girls pull faces?',
        a: `Yes, with their brows and mouths. A girl in a good mood rests with a bit of a smile, and one who has been cold or bored a while
          scowls. When something makes her jump (a backfire, a horn, a rev beside her) she grimaces with her teeth showing; a quad going over
          makes her mouth drop open; a good jump she sees makes her laugh, and she laughs with her eyes screwed shut and her head back. Waving
          at someone or posing for a photo, she smiles. Each face comes and goes in about a fifth of a second.`,
        tip: 'Watch the girls\' faces: they smile in a good mood, scowl in a bad one and grimace when something makes them jump.',
      },
      {
        q: 'Do the girls\' mouths move when they talk?',
        a: `Yes. While a girl says something her mouth opens and closes with how loud her voice is from moment to moment: wider on a loud
          word or a shout, hardly at all when she mutters, and shut between words and when she stops. It never opens as wide as a laugh.
          With her helmet on her mouth stays still. Her face round her mouth moves with her head, so her whole mouth shows below her nose even
          when you look down on her in the car or on the back of a quad.`,
        tip: 'Stand close while a girl talks: her mouth follows her voice, wider when she shouts.',
      },
      {
        q: 'Do the girls\' eyes move?',
        a: `Yes. When something catches a girl's eye her eyes go to it first, in a flick, and her head turns after them; as her head comes
          round her eyes settle back to the middle. If it is further round than her head turns, she watches it out of the corners of her
          eyes. Amy's eyes are blue-grey and Jess's hazel brown. Asleep or nodding off, her eyes rest in the middle under her lids.`,
        tip: 'Stand in front of a girl when something goes off to one side: watch her eyes go before her head does.',
      },
      {
        q: 'Why are the jumpers on the rack different colours from my last farm?',
        a: `Each farm has its own two jumpers on the rail in the barn, in colours dealt when the farm is new: grey and beige among
          them, or navy, bottle green, burgundy, mustard, oatmeal, charcoal, heather blue, rust or moss. They stay the same on that
          farm from day to day. The girls put one on when they've been cold or wet for a while, and once it's warm and dry they either hang
          it back up or tie it round their waist.`,
      },
      {
        q: 'Why has she tied her jumper round her waist?',
        a: `Once it has been warm and dry for a minute or so, a girl in a jumper from the barn takes it off. Rather than walking all the way
          back to the rack she usually ties it round her waist by its sleeves, where she stands: Jess nearly always does, Amy, who is tidier,
          about half the time. If it turns cold again she puts it straight back on, and when she is next stood about by the rack in the barn
          she hangs it up. Sitting down, she sits on it.`,
        tip: 'Warm again? The girls tie their jumpers round their waists rather than walking them back to the barn.',
      },
      {
        q: 'Why has she pushed her sleeves up?',
        a: `She's working or she's warm. At the bench, the compressor or the parts washer, loading hay or carrying something, or in a jumper
          once the cold has gone, or on any day of 19 °C or more, a girl pushes her jumper's sleeves up to just below her elbows, or rolls up the
          sleeves of a shirt and tie she has done up. They come down again after a while of neither. A polo's are short already, a plaid's
          and a loosened shirt's are rolled already, and a wax jacket's stay down.`,
      },
      {
        q: 'Where do the girls get their coats from?',
        a: `Two Barbour-style wax jackets hang at the far end of the clothes rack in the barn, past the jumpers. When it has been raining
          on a girl for a little while and she is stood about, she hurries over and puts one on, over her jumper if she has one. The front
          is done up two thirds of the way, so you can still see her polo's collar and her jumper at the neck. Once it has been dry for a
          couple of minutes she goes back and hangs it up, or, if a quad or a field gate is near and the day isn't cool, slings it over that
          instead. Each farm deals the coats' colours (olive, sage, navy or rustic brown) and keeps them.
          A girl in a coat hardly gets wet at all, so she wants shelter less.`,
        tip: 'When it rains for a while, the girls fetch wax jackets from the rack in the barn.',
      },
      {
        q: "Whose coat is that on the gate, or on my quad's rack?",
        a: `One of the girls'. After a dry spell, rather than walking her wax jacket back to the barn, a girl leaves it over the front rack
          of a quad nearby or over a field gate's top bar. It stays there, even overnight (the farm remembers it), and rides along on the
          rack if you drive that quad off. When the rain comes back or the day turns cool, she walks over to it and puts it back on, if she
          isn't too far away.`,
        tip: "A coat on a gate or a quad's rack is a girl's: she'll come back for it when it turns cool or wet.",
      },
      {
        q: 'Why are the girls soaked and shivering?',
        a: `They were out in the rain without a coat. The harder and longer it rains on a girl the wetter she gets: her hair goes dark and
          stringy, her top and shorts darken in patches from the shoulders down, and after a minute or so of a downpour she is wet through. Once
          she is soaked she gets cold, more on a cold day, and stands with her arms wrapped round herself, shaking. Walking, on the back of a
          quad or driving she shivers too: hunched over with her shoulders up and a tremor through her, more the colder she is, her hands still
          on the bars, so you can tell from across the yard. She wants somewhere warm: the
          barn, a Moorland with the heater on, the bonfire, the stove in the hut, a jumper or a wax jacket. Soaked, she goes for the stove, the
          bonfire, a heated cab or a jumper first: warming her hands on an engine won't get her dry, so she only does that when she's cold
          but dry. The hose soaks her too, so mind where you point it.`,
        tip: 'A girl caught in the rain without a coat gets soaked and cold. A jacket keeps it off her.',
      },
      {
        q: 'How do the girls dry off?',
        a: `Warmth does it fastest: by the bonfire, near the hut's stove, in a Moorland with the heater running or with her hands over an
          engine. Under a roof, in the barn or a cab, she dries slowly, and out in the open slowest of all, from the hem and the cuffs inwards and her
          hair last. A jumper doesn't dry her but it takes the edge off the cold. While it's still raining on her she doesn't dry at all.`,
      },
      {
        q: 'When do the girls put their hoods up?',
        a: `When it's raining properly and they have a coat on. The hood comes down again when the rain has nearly stopped, when they put a
          helmet on, and when they're under a roof: in the barn, or in a car, a Moorland or the Yak.`,
      },
      {
        q: 'Why is a girl sitting in the Moorland?',
        a: `She's sheltering. When it rains, a girl stood about sometimes climbs into the Yak, a Moorland or one of the cars, yours included (they have roofs), instead of running for the barn.
          On a cold day she may walk over to a Moorland, climb in, start it from her seat (choke and all, not stood out in the cold) and sit in it for a minute or two with the engine running. Only a flat battery makes her swing the starting handle outside. When the weather turns or she has had enough
          she gets out again, and switches off an engine she started herself. If you want the vehicle, just get in: she shuffles up and comes along.`,
      },
    ],
  },
  {
    id: 'farm',
    title: 'Around the farm',
    entries: [
      {
        q: 'Where do the bottles and jerry cans go?',
        a: `On the bottle shelf in the barn, against the bench's wall by the doors. Each of the four bottles has its place marked out on the middle board, with
          its name painted under it: the cream oil, the blue-green coolant, the yellow diesel anti-gel and the small red plug-saver. Each jerry can has its own
          on the bottom board. Hold one, look at the shelf and press <kbd>E</kbd> to put it in its place. The bottles start each day there; the cans are still
          dealt about the farm each morning, so you go looking for them, but now they have a home to go back to.`,
        tip: 'Hold a bottle or a jerry can and press E at the bottle shelf in the barn to put it in its marked place.',
      },
      {
        q: 'Can I carry the coolant, the anti-gel and the plug-saver about?',
        a: `Yes, all four bottles carry like the oil bottle: <kbd>E</kbd> picks one up, <kbd>G</kbd> puts it down, and it stands in the tipping trailer and a
          vehicle's bed or load space and tips out with them. Holding the plug-saver, look at the pre-mix can wherever it stands and hold <kbd>E</kbd> to treat it.`,
      },
      {
        q: 'What’s in the barn?',
        a: `The workbench with the toolbox, the jump leads and Amy's logbook; the bottle shelf with the oil, coolant, anti-gel and plug-saver and a place for each jerry can; the jumper rack; the hooks for the helmets and goggles; straw bales; the spares and tyre racks; the farm desk. A quad parked
          inside stays dry and cools more slowly, so it starts better later. Running an engine in there fills it with fumes.`,
      },
      {
        q: 'What is round the farm?',
        a: `The farm is in the middle: the yard, the barn and Home Ground (the old grass field, with the Home Loop, the jump and the cones). The drive runs east to the lane over a cattle grid,
          and across the lane are the neighbour's yard and Nether Thornby. North-west is Hollow Wood with the Hollow Run and the Fern Trail; north-east, beside the lane, the Old Pit.
          South-west is the sheep field and the hill pasture, with the green lane, the ford and the stream, and the river in Brook Meadow beyond. Back Lane circles the north and west and leads
          to the Moor. The six arable fields lie between, each with its gateways, and the map (<kbd>M</kbd>) names all of them.`,
      },
      {
        q: 'What is the Hollow Run, and how do I get to it?',
        a: `A track through Hollow Wood, in the north-west corner, nothing like the Home Loop (the dirt track in Home Ground). Go in through the wood's gateway in its south hedge (look at the gate and
          press <kbd>E</kbd> if it is shut). A short muddy track leads in from the gate and joins the loop, which
          is narrower, twistier and hillier than the Home Loop, about 590 m round with the trees close on both sides. Along it there are four whoops (small humps one after another on the first straight), banked bends, a
          swell the middle rows climb over, two bogs, and logs lying across the track in pairs, a chicane to steer through. Ride it either way round. There is a pond in the
          wood, with reeds, that works like the meadow's: don't drive into it. There is no timed race on it yet.`,
        tip: 'The Hollow Run is the narrow, twisty wood track through the gateway in Hollow Wood\'s south hedge.',
      },
      {
        q: 'What can I hear in Hollow Wood?',
        a: `The wood has a sound of its own, which comes in under the engine as the trees close round you and is gone again once you are out in the open. The wind sighs
          in the canopy even on a still day, and louder in a wind. By day the wood's birds sing: a wren's loud trill, a chiffchaff calling its two notes, a wood pigeon
          cooing and now and then a woodpecker drumming, most in spring and fewest in winter or rain. Near the pond you hear drips into the water and, from March to
          August, frogs croaking, more of them as the light goes. In autumn the dead leaves rustle under your wheels or your feet as you go. From sunset a tawny owl
          calls, the long wavering "hoo" or a sharp "ke-wick".`,
        tip: 'Ride into Hollow Wood at sunset and listen for the tawny owl.',
      },
      {
        q: 'What can I hear in the gravel pit?',
        a: `The Old Pit has a sound of its own, which comes in under the engine as you ride up to its lane gate or across its field, and is gone again out in the open.
          The wind moans over the lip, a little even on a still day and more in a wind. By day jackdaws and rooks call off the walls, fewer in rain, and from April to
          August sand martins twitter over the pond. On the floor the screening plant's loose tin bangs and the site cabin's door creaks on its hinge when the wind is
          up. Near the pond you hear drips into the water and, from March to August, frogs croaking, more of them as the light goes. Now and then, faint behind the
          spoil bank, a car goes by on the lane.`,
        tip: 'Stop on the pit\'s floor on a breezy day and listen for the plant\'s tin and the cabin door.',
      },
      {
        q: 'Where is the gravel pit, and how do I get into it?',
        a: `In the north-east corner, beside the lane, there is a field of its own with an old gravel pit in it, roughly 90 m by 70 m and about 14 m deep. Ride up the stone track north from the yard
          to the pit's farm gate (it starts tied open; look at it and press <kbd>E</kbd> to shut it or open it). From the
          gate a pale gravel road runs across the field to the lip, where it forks: one road winds down the pit's wall each way round to the floor, wide enough for a quad or the tractor and dropping about one metre in four to five. Ride down one and back up the other for a loop. Down on the floor are
          heaps of gravel and sand you can ride over, gone grassy with years of standing, a screening plant on a cracked pad (a hopper over a crusher, a conveyor up to a screen and a second conveyor that ends over one of the heaps, with a generator and a site cabin beside it, and an old excavator by the hopper, its bucket over the rim), a pond in the low corner ringed with reeds and rushes, with a pile of rusted drums and tyres by it, and boulders fallen from the walls. Up in the field by the gate stands a steel container on sleepers, chained shut. The girls will not follow you down: they wait inside the gate.`,
        tip: 'The gravel pit is through the farm gate at the end of the stone track north. Two gravel roads wind down its wall, one each way round.',
      },
      {
        q: 'Is anyone still working the gravel pit?',
        a: `No. It was worked out years ago and left, and everything in it shows it. The excavator's paint has faded to a chalky yellow with rust running down from every pin, its windscreen has been put through and grass and nettles grow up through its tracks. The site cabin is shut and padlocked with its windows boarded up, and its chair has blown over beside a weathered table. The long conveyor's belt has torn through and hangs down, weeds grow round every footing of the plant and in the cracks of its pad, and its cable has long gone. The heaps are crusted over with grass, birch seedlings and buddleia; the drums by the pond have rusted, their labels long gone, with weeds through them; and up by the gate the container stands chained shut on an old concrete hardstanding, a young birch coming up between its sleepers.`,
        tip: 'The gravel pit has been left for years: a padlocked cabin, a chained container and grass through the excavator\'s tracks.',
      },
      {
        q: 'Can I get into the pit\'s cabin or the container?',
        a: `No. The cabin by the screening plant is padlocked and its windows are boarded, and the container by the gate is chained shut round its door handles with a padlock through the chain. Both are solid: you ride round them, not into them.`,
      },
      {
        q: 'Can I ride through the scrub round the gravel pit?',
        a: `Yes, mostly. The hawthorn, gorse, bramble and young birch that have grown up along the pit's lip and over its field are scrub you push through on a quad, and so are the rough grass and thistles.
          The trees are not: the oaks standing in the rough, the ash and oak standards in the tree line along the fence and the dead trees at the rim all have solid trunks. The easy way round is the ride,
          a mown strip about 5 m wide kept open round the pit some 15 m out from the lip and out to the farm gate: it crosses the haul road and passes where the pit climb comes over the lip, so nothing grows in your way out of a climb.`,
        tip: 'A mown ride runs round the gravel pit and out to the farm gate; the scrub you push through, the trees you don\'t.',
      },
      {
        q: 'How do I get out of the gravel pit by the wall?',
        a: `The roads are the easy way. The walls are loose gravel, which gives you less grip than grass and drags at the wheels, so a climb takes more speed and more courage than the hill's banks.
          The pit's climb wall, on the far side from the lip where the roads fork, between the feet of the two roads, is long and gentle enough for a quad to go straight up, with buttresses of hard rock to either side that are much too steep. The line up is yours. Take a run at it from the floor, keep the wheels straight, and keep
          your weight back: a quad that stalls on the wall can roll, so brake and restart it. The girls will say something if yours stops down there.`,
        tip: 'The climb wall on the far side is long and gentle enough to ride straight up. Take a run at it and keep straight.',
      },
      {
        q: 'How do I time a run up the pit\'s wall?',
        a: `Ride to the green START cones on the pit's floor, at the foot of the climb wall (they are flags planted in the ground, the same colours with the same words on the cloth), and press <kbd>Enter</kbd> and pick “The pit climb”, then ride through them when you are ready. The clock runs from there. Go
          through the gate of cones halfway up the wall (it is nine metres either side of the middle of the wall) and on through the finish cones over the lip. The line is yours. You are out if you get off or stall for eight seconds, or take over two minutes. Your time goes up as a toast, and the best goes on the barn's records board as the pit climb. Only you
          run it; whoever is near the top times you and says something.`,
        tip: 'Press Enter by the green START cones on the pit floor, then ride up the wall and through the blue FINISH cones to be timed.',
      },
      {
        q: 'Is the gravel pit the same on every farm?',
        a: `No. Each farm is dealt its own pit and keeps it, day after day: how big and how deep (13 to 16 m), how ragged its lip is, which wall is the long gentle one to climb, where the spurs are, which way round the first road goes,
          where the pond is and where the heaps stand. The pit climb's times are kept with the farm too.`,
      },
      {
        q: 'Will the gravel pit\'s pond drown my engine?',
        a: `No. It is shallow, about a third of a metre, so it wets the tyres, splashes and makes mud round the shore. The river is the water that drowns engines. Keep out of the pond all the same: the shore is
          soft, and the quad can bog there.`,
      },
      {
        q: 'What is the Fern Trail, and can I take a quad on it?',
        a: `A narrow path for the two-wheelers (the Plover and the mini moto) through the same wood as the Hollow Run, about 390 m round and only 2 m wide. It starts beside the
          lead-in from the gate, at the trail marker, a weathered oak post with "FERN TRAIL" routed into it, a blue band and a little "Two-wheelers" plate, set back in the leaf litter, and is marked by posts with a blue band and an arrow every 28 m or so, on the right as you follow it. It
          winds between the Hollow Run's rows and crosses the Run in four places, so watch for the other track. Along it there are clusters of roots across the path, a damp hollow
          or two, and one fallen log right across it, about 40 cm thick, to hop or roll over. Ferns and brambles grow along its edges. A quad will fit if you steer carefully, and
          the oaks close to the path are what makes the tight turns hard. The trail is on the map as a dashed line.`,
        tip: 'The Fern Trail is a narrow path through the wood for the two-wheelers: follow the posts with the blue bands, and mind the log across it.',
      },
      {
        q: 'Why have the leaves turned orange, and why is the wood so slippery?',
        a: `In autumn (September to November on the farm's calendar) the oaks, hazel and hedges turn orange and gold, leaves fall round you under the trees and the floor of the wood is
          deep in them, with conkers lying round the foot of every oak. Wet leaves are slippery: on the Hollow Run and between the trees you get less grip, a little
          when it is dry and a good deal after rain, so brake early and take the bends gently.`,
        tip: 'On an autumn day the wood is deep in leaves: they are slippery, especially when wet, so take the Hollow Run gently.',
      },
      {
        q: 'What are the seasons, and what do they change?',
        a: `The farm has its own calendar. A new farm starts on a date picked at random and every day you play is the next one, so over a long run of days the year
          goes round: spring, summer, autumn and winter. The wall calendar in the barn shows the date. The season changes the weather (more rain and fog in autumn and winter,
          snow only in winter, thunderstorms and hot days in summer), the temperature, how long the daylight lasts (about eight hours in midwinter, sixteen in midsummer, so the
          evenings come in early and you may need your lights), and the ground: damp and muddy in winter and spring, dry and dusty in summer. In autumn the leaves turn,
          and in winter they go dull and dark. Amy and Jess have a word about the time of year too.`,
        tip: 'The farm has seasons: muddy winters, short days, dusty summers and turning leaves.',
      },
      {
        q: 'Why is it dark so early, or still light so late?',
        a: `It depends on the time of year on the farm's calendar. In winter the sun is up for about eight hours and sets by about four, so the evening comes quickly and a
          game that starts in the afternoon is a short one. In summer it is light until after eight. Check the date on the barn calendar.`,
      },
      {
        q: 'Can I choose the season?',
        a: `Add <code>?season=winter</code> (or <code>spring</code>, <code>summer</code>, <code>autumn</code>) to the address to play a day in the middle of that season. It carries on
          from there like any other day, so it moves your farm on a day.`,
      },
      {
        q: 'Why is Jess throwing conkers at me?',
        a: `On an autumn day, if Jess is stood about in the wood a few metres from you, she may pick up a conker and throw it. She is not a good shot, and it never
          hurts: a hit is a thock and a laugh, a miss a groan. Amy tells her off. Ride off or keep moving and they mostly miss.`,
      },
      {
        q: 'Why do the girls stop at the wood\'s gate?',
        a: `They will follow you through the gate, but not in among the trees on a quad. A girl following you waits just inside it until you come back out. They don't ride
          the Hollow Run themselves yet.`,
      },
      {
        q: 'How do I get to the pond and the sheep field?',
        a: `Go through the south gate and down the lane. The lane has no hedge on either side, and halfway down its banks are eased into a ramp each way. West is a wet meadow: a muddy track
          leads down to a pond with reeds and oaks round it, and the mud is deep enough to catch you out. East is a sheep field whose ground steps down towards the stream in three broad terraces, two banks to ride up and down with a flat tread between, a drystone
          wall across it (go through the gap, or round the end) and thorn bushes. The girls follow you into both, but do not go there on their own yet.`,
      },
      {
        q: 'Are there any animals?',
        a: `Rabbits and pheasants round the hedges (see “What are the rabbits and pheasants for?”), and a flock of sheep on the hill pasture, past the stream, and a smaller one in the sheep field beside the lane, on the big side of its drystone wall. They graze, wander about, bunch up and call to each other now and then. Come close and they move off, further away the faster you are going, and the rest of the flock runs with them. You can't hurt them, and for now there's nothing to do with them but watch.`,
        tip: 'Ride up the hill pasture to find the sheep. They move off from a quad.',
      },
      {
        q: 'Do the girls get hungry? What happens at lunch?',
        a: `Yes. They get hungrier through the morning, most of all about half past twelve. A hungry girl who is free goes to her car, fetches her lunch bag and eats on the Tor's tailgate
          if the Tor is parked, or sat on the bales, or on the bales in the barn if it is raining. Stand near her for a few seconds while she eats and she shares a word and likes you a little more.
          At any time of day a girl who is peckish may nip to the snack tin on the shelf in the barn for a biscuit, which only takes the edge off. A girl who misses lunch altogether
          says so in the late afternoon and is a little less cheerful for it, but never refuses you anything.`,
        tip: 'Around half past twelve the girls fetch lunch from their cars. Stand by one while she eats and she shares it.',
      },
      {
        q: 'How do I have tea at the top of the hill?',
        a: `Ride up the hill pasture with a girl to the flat rock at the very top, by the far hedge. Get off, stand by the rock and press E. She gets off her quad if she is on
          it, sits on the rock and pours tea from her flask. Stay close and look at the view for about forty seconds and she will say a few things about it, and about
          the weather. She holds her mug in both hands to warm them and lifts it to drink now and then, and the mugs steam, more on a cold day. A girl stood about up there when you arrive may suggest it herself. Finish the cup and she likes you a little more.`,
        tip: 'Take a girl to the rock at the top of the hill, get off, and press E for a flask of tea.',
      },
      {
        q: "Where is the shepherd's hut, and how do I light the stove?",
        a: `Right at the top of the hill pasture, on the flat ground by the far hedge, west of the rock: a little wheeled hut with a green-painted boarded side and a rusty curved tin roof,
          its door end facing back over the farm. Go up the two steps and in. Look at the stove and press <kbd>E</kbd> to light it (the hut has logs by the stove). It takes under a minute to warm
          the hut and burns for about a quarter of an hour; press <kbd>E</kbd> again while it burns to put another log on. In the dark you will see the glow in the window and smoke from the pipe
          from across the pasture. Nothing is kept: the stove is cold again at the start of each game.`,
        tip: "Climb the hill pasture to the shepherd's hut and press E at its stove to light it.",
      },
      {
        q: "How do I make tea in the shepherd's hut?",
        a: `Light the stove first. Once the hut is warm the kettle on the stove comes to the boil in under half a minute. Look at the kettle and hold <kbd>E</kbd> to pour a mug of tea
          (a few seconds; let go and you start again). The kettle needs a little while to boil again afterwards. If a girl is sat in the hut when you pour she will say something, and she likes you a
          little more for the tea. If the prompt only says the kettle is cold or coming up to the boil, the stove is not hot enough yet.`,
      },
      {
        q: "Do the girls use the shepherd's hut?",
        a: `Yes. When it rains, turns cold or gets dark a free girl may fancy walking up to the hut (she will not drive a quad past the foot of the hill, so she walks), climbing the steps and sitting on the
          bunk. If the stove is out she lights it, and she puts a log on if it runs low while she is there. Both of them can sit at once. She says a few things (more if you are close and she is fond of
          you) and gets up when she has had enough. You can ask the nearest free girl yourself: stand at the hut's door and press <kbd>E</kbd>. Girls in the hut are out of the rain and, with the stove
          going, warm.`,
      },
      {
        q: "Can I shut the shepherd's hut door?",
        a: `Yes. Look at the doorway and press <kbd>E</kbd>: "Shut the door" swings the two leaves across with a click of the latch, and "Open the door" swings them back against the wall.
          While it is shut it blocks you, so you cannot walk or ride in, and the stove's warmth stays inside; stood outside a shut door you get none of it. The girls open it to go in and, after
          a stay in wet or dark weather, shut it behind them once they are clear of it. On a fine bright day they leave it open.`,
        tip: "Look at the shepherd's hut doorway and press E to shut or open the door.",
      },
      {
        q: 'Why is a girl waiting and looking at me?',
        a: `She is asking you along. When she fancies company and is about to sit on the bales, go up the hill for a cup of tea, sit by the fire or race you, she may stop and ask you
          first if you are within earshot (a toast says who). Press <kbd>Enter</kbd> on her and choose the yes (“Sit on the bales with her”, “Race her”) or “Not now”. If you say nothing she
          takes it as a not now after about forty seconds. A yes sets her off and she likes you a little more. A no depends on her: Jess shrugs and goes on her own, Amy goes quiet and
          likes you a little less for a while, then goes by herself later. A girl you have been neglecting sulks for longer and is less likely to go on her own.`,
        tip: 'A girl stood looking at you may be asking you along. Press E on her to say yes or not now.',
      },
      {
        q: 'Why won’t she pour the tea, or why did she stop?',
        a: `It is off in rain and after dark, because the view is the point. Stand within about ten metres of the rock: walk away for a few seconds and she packs up,
          a bit put out. She also needs to be near you and not busy with something else. A cold day is better for it, and the girl who likes you more has a quieter line.`,
      },
      {
        q: 'What are the rabbits and pheasants for?',
        a: `Just the farm being alive. Rabbits sit about on Home Ground, a few metres out from the hedges, and bolt for the hedge when you come close; the faster you come, the earlier they go. Pheasants lie hidden at the foot of the hedges and burst out with a clatter if you ride close or walk up to one. Amy jumps almost every time; Jess usually laughs. A new pheasant turns up somewhere else after a minute or two.`,
        tip: 'Pheasants lie in the hedge feet and burst out if you pass close. Amy jumps.',
      },
      {
        q: 'What are the birds I can hear in the morning?',
        a: `The dawn chorus, from the hedges and the trees in them round wherever you are: blackbirds with their low fluting, robins with thin high runs of notes, and wrens, small but the loudest, with a fast trill and a rattle in the middle. It starts about an hour before sunrise, is at its thickest from half an hour before to most of an hour after, and thins to nothing two hours after. A day starts at eight at the earliest, so you catch the end of it on an early start in the winter months, when the sun is up late; from spring to early autumn it is over by then, and you hear only the odd song from the hedges until about ten. It is thicker in spring than in winter (robins and wrens sing all year), quietest in late summer, and rain quietens it.`,
        tip: 'Birds sing from the hedges in the morning until about ten. A winter day that starts early catches the end of the dawn chorus.',
      },
      {
        q: 'What is the cawing in the evening?',
        a: `Rooks going home to roost. In the hour before sunset a loose flock goes over every few minutes, high up, cawing as it crosses the sky from one side to the other. Rain keeps some of them quiet.`,
      },
      {
        q: 'What is twittering round the barn?',
        a: `Swallows. They nest in the barn and work round it on a warm day, from about ten in the morning to sunset: quick "vit-vit" calls and chattering runs as they swoop along the eaves, in and out through the doors and round the corners. They come only on a day that gets to about 17 °C or more, and only from April to September, when they are here for the summer; rain keeps most of them in. You hear them within about 40 m of the barn.`,
        tip: 'On a warm summer day swallows twitter round the barn from mid-morning until sunset.',
      },
      {
        q: 'What are the faint ticks round the barn in the evening?',
        a: `Bats, coming out as the swallows stop. For the hour after sunset, from April to October, one or two flit round the barn's two ends a few metres up, with faint high ticks and now and then a thin squeak. They are quiet, so stand still near the barn to hear them; rain keeps most of them in, and in the winter they are asleep.`,
      },
      {
        q: 'What is the tractor I can hear but never see?',
        a: `Someone else's, working one of their fields beyond the farm's edge, a few hundred metres off to the north, the south or across the valley to the east. You hear a low diesel drone from one place, the revs dropping and picking up again each time it turns on the headland at the end of a run, for a few minutes before it is done. It works from about seven in the morning until sunset, and only when it is dry: rain or snow keeps it in, and if the rain comes while it is out it stops.`,
        tip: 'The tractor droning far off is a neighbour\'s, working a field beyond the hedge on a dry day.',
      },
      {
        q: 'What is the roar high up in the sky?',
        a: `An aeroplane going over, far too high to see. It comes in faint from one side, swells as it passes and fades away on the other over about half a minute. One goes over a few times an hour, at any time of day or night and in any weather.`,
      },
      {
        q: 'What is hooting at night?',
        a: `A pair of tawny owls. From about an hour after sunset to an hour before sunrise, now and then through the night, the male gives his long wavering hoot from one of the farm's trees and the female answers with a sharp "ke-wick" from another a little way off. Rain quietens them. Hollow Wood has its own owl, which starts at sunset.`,
        tip: 'After dark, listen for the tawny owls: his hoot from one tree and her "ke-wick" from another.',
      },
      {
        q: 'What was that scream in the dark?',
        a: `A vixen, a female fox, screaming from a hedge somewhere close. It is a sudden, harsh, almost human shriek, once or a few times in a row, and it comes only in full dark, from about two hours after sunset to two before sunrise, a few times a night at most. It is close enough to make both girls jump, however brave they are about pheasants.`,
        tip: 'A scream from the hedge in the dead of night is a vixen. Both girls jump at it.',
      },
      {
        q: 'Where is the cat, and why is it on my quad?',
        a: `The farm has a tabby cat that prowls the yard and the barn. It likes somewhere warm: it will curl up asleep on an engine that has just been run, or on a seat in the sun, on any open quad. It keeps asleep however close you walk. To get it off, look at it and press E to shoo it; it hisses, hops down and runs, and keeps off that quad for a few minutes. Starting the quad or sitting on it also sends it packing. It is out and about on mild, dry days and goes into the barn when it is raining, snowing, frosty or dark.`,
        tip: 'The cat sleeps on warm engines and sunny seats. Look at it and press E to shoo it off.',
      },
      {
        q: 'Why did the cat run off?',
        a: `It does not like noise. A quad coming at it quickly, or an engine revved close to it, sends it running for a good fifteen metres or so, where it sits wary for a bit before it comes back. Start an engine it is lying on and it jumps off. The girls notice, and Jess tells you off.`,
      },
      {
        q: 'What do the girls think of the cat?',
        a: `Jess adores it and says so. The cat sometimes goes over to a girl who is stood about and rubs round her legs. Amy says she does not like cats, and she tells it off for rubbing on her, but give her a little while with it and she gives in. They both comment when it settles on a quad, and when you shoo it or frighten it.`,
        spoiler: true,
      },
      {
        q: 'Where is the dog, and how do I get her on my quad?',
        a: `Meg, the farm's border collie, keeps you company but has her own business: she sits, sniffs and mooches about near you, and comes after you only when you have gone a dozen metres or so (she runs to catch up if you ride off). To get her up, pull up on a quad with a rear rack (the utility quads and the farm ones, not the sports quads, the cars or the tractor) and stay still for a moment; she runs over and hops up on the rack. She hops down when you get off, or when a girl sits on the back. She keeps off the rack for a few seconds after she gets down.`,
        tip: 'Stop on a utility quad and Meg hops up on the rear rack. She follows you everywhere else.',
      },
      {
        q: 'Why is the dog chasing the quad, or Amy and Jess?',
        a: `It is what collies do. Now and then she goes after a quad a girl is riding, running alongside and barking until she tires of it, and she goes after the heels of a girl who is walking. She keeps to the side of a vehicle and nothing hurts her: if you drive at her she yelps and jumps out of the way.`,
      },
      {
        q: 'What do the girls think of the dog?',
        a: `Jess loves her and says so. Amy tells her off for chasing and for getting on your rack, and then goes a bit soft about it.`,
        spoiler: true,
      },
      {
        q: 'How do I feed the hens and the pig?',
        a: `On some days "Feed the hens and the pig" is on the chalkboard, on top of the day's others. Pick up the feed bucket by the bin against the barn's north wall (look at it and press <kbd>E</kbd>), then
          hold <kbd>E</kbd> at the bin to fill it. Carry it round to the hens' run and the pig's sty west of the barn, stand right up to the fence and hold <kbd>E</kbd> on each: a few seconds
          feeds them. One full bucket does both. <kbd>G</kbd> puts the bucket down. When both have been fed the job is ticked off and pays like any other. You can feed them on a day it is not on the board, and they are
          hungry again as the day goes on, but nothing happens to them if you never do.`,
        tip: 'Fill the feed bucket at the bin by the barn, then hold E at the hens\' run and the pig\'s sty.',
      },
      {
        q: 'Why is the pig squealing, and why are the hens at the fence?',
        a: `They are hungry. As the day goes on they get hungrier, and once they are, the pig squeals when you are near and the hens crowd the fence closest to you. Feed them (see the feeding question) and they settle.`,
      },
      {
        q: 'Why did the hens scatter and squawk?',
        a: `A vehicle with its engine running came too close to their run, and the faster it was going the further off they noticed it. Switch it off when you stop near them. They can't be hurt and settle a few seconds after it has gone.
          The pig only grunts at an engine. Amy tells you to switch it off; Jess thinks it is hilarious.`,
        tip: 'A quad left running near the hens scatters them. Switch it off when you stop by the run.',
      },
      {
        q: 'What is the ticking fence on the hill, and what happens if I touch it?',
        a: `It is an electric fence across the hill pasture, two strands of yellow tape on white stakes, with a gap in it for you to ride through (look for the pair of stout posts, each with a yellow WARNING ELECTRIC FENCE sign on both faces). The box on the hedge at the end of the wire ticks and blinks. Touch the tape with the front or back of a quad, or walk into it, and it jolts you: the view shakes, you lose some speed, and whoever is on the quad yelps. A girl who sees it will say something about it. It only zaps once for each brush, so you won't be stuck in a loop. The sheep keep to their side of it and never cross the tape.`,
        tip: 'The fence across the hill pasture is live. Go through the gap by the sign, not the tape.',
      },
      {
        q: 'How do I get past the electric fence?',
        a: `Ride through the gap between the two stout posts, the one with the sign. It is wide enough for a quad, and it is where the hill climb goes. The tape runs from the wood in the west to the hedge in the east, so use the gap.`,
      },
      {
        q: 'Why is Jess daring me to do things?',
        a: `She gets restless. Now and then, with you in earshot, she dares you to jump the ramp in the field, take the ford flat out, touch the electric fence, or ride the mini moto down the steepest bank on the hill pasture. You do not have to answer: just do it, within about two minutes. Do it and she cheers, likes you a little more and Amy a little less. Leave it and she calls you a chicken, and that is all. Amy has her say either way, and checks you are all right if it goes wrong.`,
        tip: 'Jess dares you now and then: the ramp, the ford, the fence, the mini moto on the big bank. Just do it.',
      },
      {
        q: 'What counts as taking a dare?',
        a: `The ramp: a proper jump off it, in the air for half a second or more, landing counted even if you fall off. The ford: through it at a good speed on a quad, not wading. The fence: it has to jolt you or the quad you are on. The bank: on the mini moto, down the steepest bank on the hill pasture (the big one the fence runs along), rolling and upright. The mini moto dare only comes up if the mini moto is on the farm. Each one goes on the bucket list.`,
      },
      {
        q: 'How do I open and shut the gates?',
        a: `Get off, look at the gate and press E: it swings open or shut. The yard, the fields, the wood, the pit and the neighbour's wall each have their gates, most tied open to start with. A shut gate is solid, and the girls won't route through one, so shut a gate and they stay on their side of it. It won't shut with a quad, a girl or you within a few metres of it.`,
        tip: 'Look at a gate on foot and press E to open or shut it.',
      },
      {
        q: 'Where does a hedge stop being solid?',
        a: `Where its leaves stop. A hedge is solid about 1.3 m either side of its line, as far as the leaves reach, and its leaves run right up to the edge of every gateway, so what you bump into beside a gap is always the hedge you can see. The same goes for the neighbour's hedges across the lane, whose corners close with leaves too. Where a hedge runs down to a stream it stops on the bank, so nothing solid stands in the water: the green lane's hedge at the ford ends there.`,
      },
      {
        q: 'Why are there oaks in the hedges, and can I drive through one?',
        a: `The field hedges have an old oak standing in them every 50 to 100 m or so, the way a real hedgerow does: about 45 over the farm. Their trunks are solid, so you bump off one as you would a tree in the wood, and each is somewhere to hook the winch. None stands in a gateway or a few metres either side of one, on a track, or in or by the farmstead: the yard, the stackyard, the orchard and the garden are clear. The wood and the pit's field have trees of their own, and the hill's hedges have their own few oaks.`,
      },
      {
        q: 'Who is that on the lane, and why has someone come in?',
        a: `Over the cattle grid at the end of the drive is a quiet public lane, which you can ride along (see “Can I ride out onto the lane?”). A van, a Moorland, a tractor or a Yak goes by now and then, less after dark. Now and then a visitor turns in: the post, once a day, which Bev brings in her red Moorland Crag (see “Who is Bev?”), or the neighbour from over the lane, who drives in in her green Moorland Tor, parks at the barn and stands about for a while (her yard is empty while she is out). About once a week the tuner comes too, towing her rolling road (see “What is the rolling road?”). Jess waves at them, Amy less often. If you are in their way they wait, then hoot, so pull over.`,
        tip: 'The post van and neighbours come in over the cattle grid. Pull over for them.',
      },
      {
        q: 'Why are the neighbour\'s clothes different from one day to the next?',
        a: `Everyone else dresses from the same wardrobe as Amy and Jess, and like theirs, what they have on is dealt each morning: a polo, a plaid shirt buttoned or open over it, two polos, or now and then a shirt and tie, with a jumper over it on a cool day and a wax jacket in the cold or the rain. Each of them has her own taste and colours. The neighbour wears her polo or a plaid most days, in plum, moss green, fawn or slate, and her plum jumper when it is cool; the vehicle mover is in hi-vis orange; the kids on the lane wear their own bright colours and never a shirt and tie or a wax jacket. Bev and the tuner wear their uniforms, with only a button more or less undone. What someone has on lasts the day: the neighbour in her yard and the neighbour calling at the farm are dressed the same, and a farm replays a day the same.`,
        tip: 'The neighbour, the kids on the lane and the vehicle mover are dressed fresh each day, as the girls are.',
      },
      {
        q: 'Who is Bev?',
        a: `Bev brings the post, once a day by daylight, in a red Moorland Crag with the Dales Post's yellow horn on its doors. You will know her by her copper hair, always tied back, the post's red polo, shorts whatever the weather and a satchel at her hip; on a cool day she has a navy fleece on and on a cold or wet one a red jacket. She waves as she drives past you or the girls. At the barn she gets out, opens the back door, takes the parcel out, carries it to the barn door and puts it down, then gets back in and drives off. If Jess is near the barn door they have a word about Jess's pink wellies, which she ordered and has been waiting for ever since. It moves on a little each day they meet, and the farm remembers where it has got to. If Amy is there instead Bev says hello to her, and if it is only you she has a word for you. The Crag runs on the real engine, the same as the farm's own Crag: you hear her change gear, the handbrake, the doors and the cattle grid under her wheels.`,
        tip: 'Be near the barn door with Jess when the post comes to hear how the wellies are getting on.',
      },
      {
        q: 'What is the rolling road?',
        a: `A tuner, Hargreave, brings a trailer with two steel rollers in its deck to the farm about once a week (the first day of a new farm is one), from the middle of the morning until the evening. Her Moorland Crag tows it in over the cattle grid and up the drive, and she gets out in front of the barn, lowers the ramp and stands by the trailer. You ride a quad up the ramp and onto the rollers, and she measures how much power it makes. It is how you find out whether a jet change, a new plug or a tidy-up of the clutch did anything, and whether a quad is as strong as it should be. The two girls like it: they cheer a good figure, tease a poor one and argue about whose quad is strongest.`,
        tip: 'About once a week a tuner brings a rolling road to the barn. Ride a quad onto it to see its power.',
      },
      {
        q: 'Who is the woman with the rolling road?',
        a: `The tuner from Hargreave Rolling Road. She wears the firm's uniform in the slate and cream of the sign on her trailer: a slate polo with HARGREAVE on the chest, dark grey work trousers with knee pockets and black safety boots, with a slate softshell zipped up over the polo on a cold or wet day. Her brown hair is tied back low and she is taller than anyone else on the farm, so you won't take her for Amy. She steps out of her Crag when she arrives, switches it off for the day, and climbs back in, starts it and tows the trailer away when she goes. The screen's post travels bolted upright on the back of the deck, its lead reeled in, and she stands it on the ground by the trailer's rear corner as the ramp comes down.`,
      },
      {
        q: 'How do I run a quad on the rolling road?',
        a: `Ride up the ramp from the east end and stop with the quad's wheels over the rollers, square along the trailer (a yellow and black stripe marks each end of them). Start the engine if it is not running, put a manual quad out of gear, and get off with <kbd>E</kbd>. Walk to the screen on the post by the trailer's rear corner, look at it and press <kbd>E</kbd>. A run costs £15 from the money tin. The quad is strapped down, the fan comes on and the engine is held while the throttle opens a little at a time, so you hear it climb through its revs; the screen shows the revs and the power as it goes. It takes about thirteen seconds. When it ends she hands you a slip with the peak power, the revs it came at and how that stands against stock, and the farm remembers the run. Leave the quad on the rollers until the run has finished.`,
        tip: 'Stop a quad on the rollers, get off, and press E at the screen on the post. A run costs £15.',
      },
      {
        q: 'How do I get a quad off the rolling road?',
        a: `Back it down the ramp. A quad with a reverse goes into it as it always does (see “How do I reverse?”) and backs off the deck and down to the ground, after a run as well as before. One with no reverse is pulled off by hand: get off with <kbd>E</kbd> (you step down onto the deck beside or behind it), walk round to stand beside it on the ground, look at it and hold <kbd>V</kbd>, and it rolls backwards off the deck and down the ramp (from behind it you would push it forwards, into the fan and the tool chest).`,
        tip: 'Back a quad off the rolling road, or get off and hold V beside one with no reverse to pull it down the ramp.',
      },
      {
        q: 'Why will the screen not start a run?',
        a: `It says why in the prompt. “Ride a quad onto the rollers first”: the quad has to be over the rollers, stopped and square along the trailer, and it has to be a quad (she can't strap down the tractor, the Yak, the Moorlands or the cars yet). “Start the quad's engine first”: it has to be running. “Put it in neutral first”: a manual quad in gear would stall against the rollers. “You are £… short”: the tin cannot cover the £15. “A run is on”: wait for the one under way. If the engine cuts out or the quad leaves the rollers mid-run it stops and your money goes back in the tin.`,
      },
      {
        q: 'What do the figures on the rolling road mean?',
        a: `The power is in brake horsepower (bhp), shown with the revs it came at and the torque there. Each quad has a stock figure, what a sound one makes: the kids' quad a few bhp, the Farm 300 about 18 and the Adder about 38. It is worked out from how the engine is actually running, so a cold engine, a fouled plug, a weak jet or a worn engine makes less, a good jet on a cold dense day or a fitted big-bore kit makes more, and a clean run on a warm engine reads close to stock. The slip says how far above or below stock it was and how it compares with the last run, and the girls say something about it.`,
        tip: 'A run reads low on a cold, fouled or badly jetted engine. Warm it up first.',
      },
      {
        q: 'Where do I see my earlier results?',
        a: `On the results sheet on the barn's back wall, just past the cork board beyond the first post. It appears after the first run and has a graph for each of the last four quads run: the power across the revs, a dashed line for stock and the figures from the latest run beside the one before. The farm keeps the last few runs of every quad, so you can run one before and after you tune it and read both.`,
      },
      {
        q: 'Who are the kids on little motorbikes on the lane?',
        a: `The neighbours' children ride their mini motos along the lane now and then, in daylight and fine weather, one to three of them in single file. If you or one of the girls is near the end of the drive when they get to it they stop outside, turn to look in and watch for about half a minute, then ride on. Jess waves, Amy less often, and while they are watching the girls are keener on showing off: the ramp, doughnuts, a race. They only watch the farm, so there is nothing to do for them but give them something worth watching.`,
        tip: 'The neighbours\' kids stop at the end of the drive to watch if you are near. The girls show off for them.',
      },
      {
        q: 'Can I ride out onto the lane, and where does it go?',
        a: `Yes. Ride out over the cattle grid at the end of the drive onto the lane. Keep to the left for the traffic, which brakes for you. Across it, a little way north, the neighbour's own short track leads to her gateway. North, the lane bends round to the A-road; south, it passes the turning into the village (see “Is there a village, and how do I get there?”) and runs on out of the valley. Nothing is walled off: where a road leaves the farm's country (the A-road's give-way line, or the lane's southern end) the picture fades and turns you round, facing home (see “What is the A-road, and why does the screen go black when I pull out onto it?”). You can walk it too.`,
        tip: 'The lane runs south from the drive to the neighbour\'s farm. Look out for the traffic.',
      },
      {
        q: 'Who lives at the farm down the lane, and what does she say?',
        a: `The neighbour, a woman older than Amy and Jess, who lives in the old stone farmhouse behind the walled yard: a long, low upland house under a heavy stone-slate roof, with a stack on each gable, mullioned windows, a door off to one side under a little slated hood, a lower wing of newer stone at one end, a scullery at the back under the long slope of the roof, and a small walled garden in front of the door. Its east end is limewashed and peeling. Ride in through the gateway in her wall and she turns to watch you, waves and says hello. Come back later and she says so; get off and stand by her and she makes conversation now and then; ride off after a good chat and she says goodbye. She goes indoors at night, when some of her windows light up, and comes out again in the morning. The girls remark when you arrive, and may wave back. The Moorland, the buggy, the two tractors, her quad and her trailer parked about the yard are hers, for show: you cannot drive them, and they are not for sale.`,
        tip: 'The neighbour is out in her yard by day, down the lane. Ride in and say hello.',
      },
      {
        q: "What can I hear at the neighbour's?",
        a: `Her yard sounds like a working dairy before you see it. She milks twice a day: her herd walks in at 05:30 and 15:30, waits in the collecting yard while she
          milks for about an hour and a quarter, then walks back. While she milks you hear the milking machine ticking its "tsch-tsch" every second and the vacuum pump
          droning from the parlour, a radio playing in there, cows lowing and hooves shifting on the concrete, and the water trough filling more often as they drink it
          down. The bulk tank's compressor hums by its room for an hour after each milking and for a few minutes in every twenty by day. After milking her tractor ticks over
          for a while as she feeds, her dog barks now and then by day, and in a wind the barn's sheeting roars and clacks. At night it is quiet but for the wind. The
          parlour's sounds are duller from outside it, and nothing of hers is heard from more than 80 m beyond her wall.`,
      },
      {
        q: 'Can I open the neighbour\'s gate, and can I drive her vehicles?',
        a: `You can open the gate: get off, look at it and press <kbd>E</kbd>, and again to shut it (it will not shut with someone in the way). Her Moorland, buggy, tractors, quad and trailer are for show for now, so you cannot drive them.`,
        tip: 'The neighbour\'s gate opens with E, like the farm\'s. Her vehicles are only for show.',
      },
      {
        q: 'Is there a village, and how do I get there?',
        a: `Yes: Nether Thornby, a short ride south down the lane. Ride out over the cattle grid, turn right along the lane and keep going past the neighbour's gateway and the culvert. About 70 m past her gateway a side road turns off to the right, with the village sign (and the 20 mph signs) just inside it. The road bends west past a few cottages, the garage, the shop, a little green with an oak and the pub, then turns left, south, and ends at a gate with a "road closed" board standing in front of it (the floods). Past the gate the road carries on between tall hedges, bending away and climbing out of reach, but you cannot follow it: the village is walled in, so there is nowhere else to go, and the lane carries on a little further south to a dead end. The road is two-way, with a broken white line down the middle and a give-way line only across the side that leaves the village, where it meets the lane.`,
        tip: 'Nether Thornby is down the lane, past the neighbour. Turn right at the village sign.',
      },
      {
        q: 'What do I pass on the way into Nether Thornby?',
        a: `The village builds up as you arrive. Coming south down the lane you pass a pair of 30 mph signs and the village sign ("Nether Thornby, please drive carefully"), then three houses on the east side, each behind a front garden with a hedge, a gate and a path (a brick house with a gable at the front, a thatched cottage and a bungalow), and a small farm with a stone farmhouse, a stone barn and a walled yard, its gateway on a track from the lane. The garage is further on, then the junction with the village street. Come in from the A-road along the street and there are 30 mph signs and a village sign there too. Inside the village the limit is 20: a sign faces you at each end of the street and one halfway along, and the back of each sign shows the national speed limit to the traffic leaving.`,
        tip: 'The village builds up as you drive in: 30 signs, three houses, a small farm, then the garage and the street.',
      },
      {
        q: 'What can I hear in Nether Thornby?',
        a: `The village has a sound of its own, which comes in as you get near and changes along it. On the lane's bridge you hear the brook running under the arch,
          louder in rain. By the pub there is the murmur of a room and the chink of glasses: quiet at lunchtime and in the afternoon, busiest from about seven to half
          past ten in the evening, and shut in the morning and after last orders; now and then the door opens and lets the noise out. The shop door's bell rings as
          someone goes in, and at the garage a pump's nozzle clicks off and the compressor cuts in and out, both only between eight and six. At the street's east end
          the A-road hums, quieter at night. A car goes through now and then, a dog barks in a garden and rooks call in the oaks by day, and on a windy day the slates
          tick and the wind whistles over the roofs.`,
        tip: 'Go and stand outside the pub in the evening, then again at noon, and hear the difference.',
      },
      {
        q: 'Why are the village houses all different?',
        a: `They are meant to look like a village that grew over a long time: plain brick, render and stone cottages, a thatched cottage, a larger house with a gable at the front, bungalows, and a terrace of three with a door each in its own colour, with the end of the street opposite the pub filled in with another house and a bench. Each has its own hedge and garden; the lane's three have a gate and a path to the door. You cannot go inside any of them.`,
        tip: 'The houses are different on purpose: thatched, gabled, bungalow and terrace, as a real village is.',
      },
      {
        q: 'What is in the village, and what can I buy?',
        a: `The garage, Hollis Motors, has three pumps on a forecourt: two unleaded and one diesel. Stand by one with a jerry can in your hands and hold <kbd>E</kbd> to fill it. The litres are paid for out of the farm's money tin as they go in, at the price on the pump, and filling stops if the tin runs dry. Pargeter's Stores, the shop and post office, is open to walk into: look at the jar of sweets on the counter and press <kbd>E</kbd> to buy the girls a bag, or at the pasty warmer for two hot pasties, one each. Both girls like being treated, and a pasty takes the chill off. Buying again straight away does not please them as much, so the shop makes you wait a few minutes. The garage also has a parts rack on its front wall, between the roller door and the office: look at the spark plugs, inner tubes or drive belts and press <kbd>E</kbd> to buy one, or at the stack of tyres by the roller door for a quad tyre. It is paid for out of the tin and goes straight onto the parts rack at the barn, so you do not have to wait for the post van. It will not sell you one if the barn's rack could not hold it. The pub, the Plough and Harrow, has a car park and a beer garden but no door you can walk through yet.`,
        tip: 'Hollis Motors sells petrol, diesel and a few parts; Pargeter\'s Stores sells treats for the girls.',
      },
      {
        q: 'Can I park on the village pavement?',
        a: `You can. The pavements stand a kerb's height above the street, so a wheel bumps up onto one and drops off it again, and a car or quad left half on the pavement sits with those wheels up on the paving. Where the car park opens onto the street the kerb is dropped, so you drive straight in. Parked anywhere on the roads, the pavements, the car park or the garage's forecourt, the tyres rest on the tarmac or the concrete you see rather than sinking into it.`,
        tip: 'The village pavements have a real kerb: your wheels bump up onto them.',
      },
      {
        q: 'How do I get a Moorland MOT tested?',
        a: `Hollis Motors tests the Moorlands, and only them. Drive one onto the white-lined MOT bay on the forecourt, in front of the western roller door, and park it along the lines with the engine off. Get out, look at the clipboard on the wall by the staff door and press <kbd>E</kbd>: £20 comes out of the money tin and the garage goes over it for about twenty seconds. Stay where you are, because driving it off or starting the engine stops the test and gives your money back. You then get a sheet with a pass or a fail beside the lights, brakes, wipers, horn, tyres, leaks and exhaust, and Amy writes the result in her logbook.`,
        tip: 'Park a Moorland in the MOT bay at Hollis Motors, get out and press E on the clipboard. It costs £20.',
      },
      {
        q: 'What do I do when a Moorland fails its MOT?',
        a: `Read the sheet and put right what it names. Worn bulbs, wiper rubbers and horn contacts all wear with the engine hours, and the bench has one job, "Fit new bulbs, blades and horn", that renews all three. The rest is the vehicle's own faults and wear: binding or fading brakes, a worn or soft tyre, a coolant leak or a weeping gasket, and a blowing silencer. Then take it back to the bay for another test. A fail does not stop you driving it: this is a farm. But Amy will not get on the back of one that has failed, and Jess does but says what she thinks of it, until it has a pass.`,
        tip: 'A failed Moorland still drives, but Amy will not ride in it. Mend what the sheet names and test it again.',
      },
      {
        q: 'What does an MOT certificate do?',
        a: `A pass is a certificate that is good for a couple of weeks of farm days, and the farm remembers it. While it is good, a buyer on the cork board offers a little more for that Moorland. A failed test voids it, and so does letting the days run out.`,
      },
      {
        q: 'Why has a girl asked me to take her to the pub?',
        a: `Now and then Amy or Jess asks for a run down to the Plough and Harrow, like a favour to the bales. Get on a quad with a free seat on the back, let her climb on, ride to the village and pull up in the pub's car park (west of the pub). Doing it pleases her; letting it lapse is remembered, as with any favour. On a fine day a girl who is about the village may also sit at one of the beer garden's picnic tables to rest. While you are stopped in the car park with both of them, they chat to each other about the pub and what they would drink if they went in (the door is only painted on), and they have something to say when you pull away.`,
        tip: 'A girl may ask to be run down to the village pub. Take her on the back and pull up in its car park.',
      },
      {
        q: 'Is there a speed limit in the village?',
        a: `20 mph, on the signs at the turning and along the road. Nobody enforces it yet: the village is simply a place to take slowly, past the shop and the pub.`,
      },
      {
        q: 'Where does the stream come from, and where does it go?',
        a: `The stream in the hill pasture runs in from the east, under the pasture's east hedge. Follow it up and it crosses the open country, goes by the south of the neighbour's yard and passes under the lane in a stone-ended culvert, then ends at a spring in the field beyond. The water flows west, downhill, to the pasture. The same rain that raises the ford raises the brook. You cannot ride along it: it is behind the lane's walls, but you can see the culvert from the lane, south of her gateway.`,
      },
      {
        q: 'Why is the neighbour not in her yard?',
        a: `She goes indoors when it gets dark and comes back out in the morning, so at night you will see only her windows and the lamp over her door lit. When she calls at your farm (a green Moorland Tor comes over the cattle grid, up the drive and stops at the barn) she is out, and so is her Tor: her yard is empty until she has driven home. Otherwise by day she may be out of earshot of whoever is in the yard: she only turns and speaks when you, or a girl, comes within about 16 m.`,
      },
      {
        q: 'Why is the barn dark, and why has the charger gone dead?',
        a: `The barn light, the yard's floodlights and the bench charger all run off the generator along the barn's south wall, round the back, and it is switched off every morning. Walk up to it and press <kbd>E</kbd> to pull the cord. It may take a few pulls. If nothing happens at all and it only wheezes, the tank is empty.`,
        tip: 'The barn light and the charger need the generator running: pull its cord with E.',
      },
      {
        q: 'Why is the yard dark at night, and what is the lamp on the pole?',
        a: `Two floodlights light the yard once it is dark: one on the barn's door gable, over the doors, and one on a timber pole behind the two fuel tanks, shining out over the yard. They run off the same generator as the barn light, so with it switched off the yard is as dark as the night makes it. Start the generator (<kbd>E</kbd> at it) and they come up through dusk.`,
        tip: 'The yard floodlights, like the barn light, need the generator running.',
      },
      {
        q: 'What is the weather vane on the barn for?',
        a: `It shows which way the wind is blowing. The iron cockerel on the barn's ridge turns to point into the wind, so it faces where the wind is coming from, and flutters a little in a gust. The letters under it are fixed: N is the top of the farm map, S the bottom, E to the right and W to the left.`,
      },
      {
        q: 'How do I refuel the generator?',
        a: `Switch it off (<kbd>E</kbd>), pick up the dark green diesel can, and hold <kbd>E</kbd> at the generator. It takes red diesel only, so the red petrol can and the yellow pre-mix can are refused, and it will not take fuel while it is running. The can fills at the diesel bowser by the barn like the others. A full tank (5 litres) lasts about an hour and twenty minutes, a little less while the charger is on. It puffs a little grey smoke from its stack while it runs, more when it catches and when the charger is on.`,
      },
      {
        q: 'Why did the generator stop?',
        a: `It ran out of diesel: the lights go out, the charger stops and a girl nearby will say so. Fill it from the diesel can and pull the cord again. The fuel in the tank is kept from one day to the next, but the generator itself is always off in the morning.`,
      },
      {
        q: 'Will the girls start the generator for me?',
        a: `Sometimes. If the barn is dark, or a battery is sitting on the charger, a girl who is free may go and pull the cord, Amy more often than Jess. They cannot fill it, so if there is no diesel in it they leave it.`,
      },
      {
        q: 'How do I charge a flat battery on the bench?',
        a: `Park the quad in the yellow bay, switch it off and open the workbench. The last job on the list is "Take the battery out", done by hand on the quad: take the seat off (<kbd>E</kbd> on it), hold the 10 mm spanner on the black terminal and then the red, and <kbd>E</kbd> on the battery lifts it into your hands. Look at the charger on the bench (the blue box at the far west end) and press <kbd>E</kbd> to stand the battery on its mat. The charger runs off the generator, so start that first (see the question on the generator). The needle climbs and the red lamp comes on; about five minutes from flat the green lamp lights and a message tells you. Pick it up again with <kbd>E</kbd>, carry it back, open the bench and do "Fit the battery you are carrying", or just look at the quad and press <kbd>E</kbd>. It slows down near the top, like a real trickle charger.`,
        tip: 'A flat battery takes about five minutes on the bench charger. The needle shows how far it has got.',
      },
      {
        q: 'Can I take a battery out in the yard, and carry one in the Yak?',
        a: `Yes, for any vehicle with a starter. Put the toolbox down by it, switched off, look at the seat (or the bonnet, up) and press <kbd>E</kbd> for "Take the battery out", and take it out by hand as at the bench: the seat off or the bonnet up, the 10 mm spanner on the black terminal and then the red, and the battery into your hands. Carry it like a can: look into the Yak's bed and press <kbd>E</kbd> to stand it in with the rest of your things, take it to the barn, charge it, and bring it back. Fit it by looking at its own vehicle, switched off, and pressing <kbd>E</kbd>, or with the toolbox down by it, by "Put the battery back in" at the seat or the bonnet when it is lying close or in your hands, which has you fit it by hand. A battery belongs to its vehicle, so the prompt tells you if you have the wrong one. On a four-wheeled quad the battery is under the seat; on the Tor, the Crag and the cars, under the bonnet.`,
        tip: 'Toolbox down by it, then "Take the battery out" on the seat. Carry it in the Yak bed.',
      },
      {
        q: 'Why is the quad completely dead with no clicking?',
        a: `Its battery is out. With no battery there is no dash and no starter noise at all (a flat one only clicks), and the jump leads do nothing. Fit the battery, or find where it is: the Vehicles tab says, and a battery you left in the barn is on the floor by the bench the next morning. A quad with a pull-start will still fire on the cord.`,
      },
      {
        q: 'Why does the bench say there is no spark plug (or tube, or piston) on the shelf?',
        a: `The parts rack on the barn's back wall, past the end of the workbench, is counted. A new plug, an inner tube, a drive belt, a main jet, a piston and rings, a sump gasket, a wheel bearing and a valve core are each used up when you fit one: a plug change or the top-end rebuild at the bench, the gasket, bearing and valve core jobs that need the shed kit, or a service with the toolbox (<kbd>V</kbd>) which wants a plug, a tube for a puncture or a belt swap with the toolbox in the yard, and a main jet when you fit a size other than the stock one (put the stock one back and the other goes back on the rack). With none left the job is greyed out and says what is missing. Look at the rack and press <kbd>E</kbd> to see what is there and order a pack with <kbd>1</kbd> to <kbd>8</kbd>.`,
        tip: 'Spares are counted. Order more at the parts rack on the barn wall.',
      },
      {
        q: 'How do I order spare parts, and when do they come?',
        a: `Look at the parts rack in the barn (back wall, beyond the workbench), press <kbd>E</kbd> and press the number of the part to order a pack. Tyres have their own rack, on the barn's west end wall, and work the same way. About five minutes later the post van comes up the drive (if no one else is visiting, and only in daylight) and leaves a parcel by the barn door. Look at the parcel and press <kbd>E</kbd> to open it and put what is in it on the rack. An order you have not had by the end of the day is still on its way the next morning, and so is a parcel you have not opened. You can only order what the rack would have room for.`,
      },
      {
        q: 'How do I wave at the girls?',
        a: `Press 6, on foot or on a quad. A girl within about 30 metres who is stood about or walking waves back (Jess sometimes pulls a face instead). Further off, a girl who is free to be asked walks over to you. A girl who is driving pulls up and waits a few seconds, then carries on with her drive.`,
        tip: 'Press 6 to wave. A free girl comes over, a driving one pulls up.',
      },
      {
        q: 'How do I call a girl over when my engine is too loud to shout?',
        a: `Wave with 6. She has to be free to be asked and within about 90 metres. If she is busy with something that matters (a race, a lesson, the camera, a job of her own), she carries on and does not come.`,
      },
      {
        q: 'Why did she stop when I waved?',
        a: `She was driving, and a wave from you makes her pull up and wait about twelve seconds before she carries on. A girl in a race, showing off, tidying a quad into the row or giving you a ride does not stop.`,
      },
      {
        q: 'How do I take a photo?',
        a: `Press 7, on foot or on a quad. The camera comes up, any girl in front of you reacts, and a moment later the shutter goes. The shot is pinned on the cork board on the barn's back wall, south of the chalkboards. It throws away a shot of nothing but sky or a blank wall, and there is a short wait between shots.`,
        tip: 'Press 7 to take a photo, or 8 for photo mode. They get pinned in the barn.',
      },
      {
        q: 'How do I use photo mode?',
        a: `Press <kbd>8</kbd>, on foot or on a quad. The farm stops where it is, the clock and the weather with it, and you fly the camera: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> along where you look, <kbd>Space</kbd> up, <kbd>C</kbd> down, <kbd>Shift</kbd> for fast, the mouse to look and the wheel to zoom. <kbd>E</kbd> has the girls in the shot pose, and again lets them go. <kbd>H</kbd> hides the screen's dials and words. <kbd>Enter</kbd> or a click takes the picture. Press <kbd>B</kbd> or <kbd>8</kbd> to leave.`,
        tip: 'Press 8 for photo mode: the farm stops and the camera flies free.',
      },
      {
        q: 'Where does a photo-mode picture go?',
        a: `Two places: pinned on the cork board in the barn as a small print like any other, and saved to your downloads as a full-size PNG named for the day and time. The browser may ask the first time whether the game can download several files.`,
      },
      {
        q: 'Why can\'t I fly further, or lower?',
        a: `Photo mode keeps the camera within about forty metres of where you raised it and a little above the ground, so you can't get out of the farm or under it. Leave it and raise it again from somewhere else.`,
      },
      {
        q: 'Why did she put her hand up and tell me to put the camera away?',
        a: `Amy does that when she is feeling neglected, and now and then anyway; Jess does it rarely. Spend some time with her and she will pose instead. Jess is the one who pulls faces. The shot still counts, with a hand in it.`,
      },
      {
        q: 'Where do my photos go, and how many stay?',
        a: `On the cork board in the barn, each at a random spot and a little crooked, with its day. Look at the board and press E for a bigger view that says when each was taken and who is in it. The last twelve stay up and the oldest comes down to make room. They are kept from one day to the next, with the rest of the farm.`,
      },
      {
        q: 'Why do the rabbits stand still when I drive at night?',
        a: `Headlights freeze them. Put your lights on after dark and a rabbit in the beam sits up rigid with its eyes shining, until you are nearly on it, and then it bolts. Slow down and it will let you get close; swing the lights away and it goes back to what it was doing.`,
      },
      {
        q: 'Why do the sheep run away?',
        a: `They don't like quads, girls or you coming close, and a fast quad worries them from much further off than a slow one. Stop and keep quiet, and they go back to grazing within a few seconds.`,
      },
      {
        q: 'Do the girls go up the hill?',
        a: `Not on a quad. Following you, they come down the lane (and through the gateways into the meadow and the sheep field) and through the ford, then wait at the foot of the hill. On the back with you, they tell you when it gets steep.`,
      },
      {
        q: 'What’s the bucket list?',
        a: `Press <kbd>Tab</kbd> for a notebook of about 60 things to do, each worth 1 to 3 points, ticked off as you do them. Things for vehicles that aren't on the
          farm this game are left off. The full list is further down this page, folded away.`,
      },
      {
        q: 'What’s the "Things I’ve learnt" page in the notebook?',
        a: `After the bucket list's pages, the notebook has a few more headed "Things I've learnt". The first time something shows you how the farm works (the choke left on
          flooding an engine, running dry, a quad that drips petrol with its tap on, one of the girls' pranks) it is written down there and a short "Added to your notebook" appears.
          Lines you haven't found yet read "???" with a nudge. They are kept from day to day, and a new farm starts the page again.`,
        spoiler: true,
      },
    ],
  },
  {
    id: 'big',
    title: 'The tractor, the Yak, the Moorlands and the trailers',
    entries: [
      {
        q: 'How do I drive the tractor?',
        a: `Glow plugs to start (<kbd>K</kbd>, wait for GLOW to go out, <kbd>R</kbd>), the stop knob (<kbd>O</kbd>) to stop. Three gears with the clutch.
          <kbd>Q</kbd> and <kbd>Z</kbd> work the hand throttle, which also works from the ground beside it. Leave it in first with the hand throttle open and get
          off, and it creeps away on its own.`,
        tip: 'Leave the tractor in first with the hand throttle open and it walks off on its own.',
      },
      {
        q: 'How do I give the girls a hay ride?',
        a: `Back the tractor's drawbar up to the bale trailer's ring and press <kbd>J</kbd> (or get off and press <kbd>E</kbd> at the drawbar). Stop with it hitched and the girls climb on by themselves.
          On the tractor alone, they may climb onto the rear mudguards.`,
      },
      {
        q: 'How do I load a quad onto the bale trailer?',
        a: `Stand by the back of the trailer and press <kbd>T</kbd> to fold the ramps down. Switch the quad off (it can't be running, ridden or tipped over) and hold <kbd>X</kbd>
          within reach of the ramps: the trailer's winch drags it across to the foot of the ramps and winds it up. Or line it up straight on the ramps and hold
          <kbd>V</kbd> to push it up yourself, and it rolls back if you let go. The tractor, the Yak and the Moorlands are too big.`,
        tip: 'Ramps down with T, switch the quad off, hold X to winch it on.',
      },
      {
        q: 'How do I strap a quad down, and get it off again?',
        a: `Look at the quad once it's on the bed and press <kbd>E</kbd>. Press <kbd>E</kbd> again to undo it. To get it off, undo the strap, then hold <kbd>Shift</kbd> and
          <kbd>X</kbd> and the winch lowers it down the ramps. Fold the ramps up with <kbd>T</kbd> once it's strapped and you're ready to go.`,
      },
      {
        q: 'Why did the quad slide about on the trailer?',
        a: `It wasn't strapped. An unstrapped quad slides forward when you brake hard and back when you pull away hard, and with the ramps down it can go straight
          off the back. Strap it down with <kbd>E</kbd> before you tow it home behind the tractor.`,
      },
      {
        q: "Why won't the ramps fold up, or the winch take my quad?",
        a: `The ramps can't fold up with a quad on them or being winched to them: get it all the way up, or off. The winch only takes a quad that is switched off, with
          nobody on it, upright and not hooked to the RB300's winch or the chain, within about seven metres of the foot of the ramps with the ramps down.`,
      },
      {
        q: 'Do the trailers get muddy?',
        a: `Yes, as the quads do. Tow one through mud and its tyres cake first, then slowly the bodywork; on grass the tyres shed it again. They are worn too (rust in the folds, paint
          rubbed off the edges), the bale trailer more than the little one. They don't get hosed down yet.`,
      },
      {
        q: 'What can the little trailer do?',
        a: `Hook it to the tractor, the Moorland or a quad with a rack (<kbd>J</kbd>), stand a jerry can, the toolbox or the jump leads in it (<kbd>E</kbd> at the tub),
          and tip it (<kbd>T</kbd>) when stopped. Jess may climb in against the rules.`,
      },
      {
        q: 'How do I reverse a trailer?',
        a: `Steer the back of what is pulling it towards where the trailer's back end is: for the trailer's back end out to the left, turn the wheel left
          while reversing ("left hand down"). Small movements, and straighten up before it gets away from you. If a trailer swings out of line it
          keeps going further, which is why it is hard. Going forward always pulls it straight again.`,
        tip: 'Reversing a trailer: steer the back of the puller towards the trailer\'s back end. Small movements.',
      },
      {
        q: 'Why won\'t it reverse any more, and the trailer is folded up against me?',
        a: `You have jack-knifed it: it folded to about sixty degrees and jammed against the tractor, quad or Moorland. Pull forward a little and it
          straightens out, then try again with less lock.`,
      },
      {
        q: 'Why does Amy stand behind the trailer shouting at me?',
        a: `She has seen you reversing a trailer and is guiding you back: "left hand down", "right hand down", "straight now" and "stop" before it folds.
          Do as she says and it goes straight. Turn the other way and she tells you off, more crossly each time, until she gives up. Jess doesn't guide.`,
      },
      {
        q: 'What are the chalkboards in the barn?',
        a: `Today's farm jobs. Walk into the barn to the back wall and press <kbd>E</kbd> for a close look. Done jobs get a tick, and a bucket list
          entry when you've cleared the lot. The jobs are the muck, mowing the lawns, the spraying and the harrowing (when the fields want it), feeding the hens and the pig (on some days) and, if the tractor is about, the silage, the hay and splitting logs; the bonfire is not a job, but you can light one any time; the board lists up to two a day. When a quad is in a bad way, a service for it goes up as well, on top of those (see the service questions). The records are on the board beside it.`,
        tip: 'The chalkboard in the barn lists the day\'s farm jobs.',
      },
      {
        q: 'Where do I see how much money we have?',
        a: `In the barn's north-west corner, on a little shelf on the north wall beyond the workbench, there is a money tin: look at it and press <kbd>E</kbd> and the lid comes up. A card says what is in it,
          what came in, went out and was sold today, and the last five deals. What shows in the tin grows with the money: a coin or two when it is nearly empty, change, stacks of coins, bundles
          of notes, and notes piled over the rim when you are doing well. A toast also tells you the tin's total each time a job pays, and the end-of-day card says what moved.`,
        tip: 'The money tin on the corner shelf in the barn holds the farm\'s money. Look at it and press E.',
      },
      {
        q: 'Do the girls say anything about the money?',
        a: `A bit. They remark when you buy or sell a vehicle, when a bought one turns up in the yard, when there is an ad on the cork board and you are at the tin, when the tin is nearly
          empty or well stocked, and now and then when a job pays. Amy is careful with the tin; Jess wants to spend it. Each remark has a cooldown, so it is not every time. There is a coin chink as well when
          money goes in or out.`,
      },
      {
        q: 'What are the vehicles called?',
        a: `Every vehicle has a maker and a model, as on its badge: the Kestrel Farm 300, the Tamura Bruin 660, the Tamura Hornet 200, the Ridgeback RB300, the Viper Adder 250,
          the Viper Asp 50 (the kids' quad), the Tamura TZ 65 (the mini moto), the Kestrel T185 (the old three-wheeler), the Tamura Ursa 450 (the loan quad), the Hartley 35 (the tractor),
          the Ridgeback Yak 4010, the Moorland Tor and the Moorland Crag (the two trucks), the girls' cars, the Thorne Finch (Amy's) and the Ashby Griffin (Jess's), and your own, the Vauclair 39D.
          The girls say the short name: "the Farm 300", "the Hornet", "the Tor". The panels and the wheel show the maker too. A colour is only paint: a vehicle you buy second-hand
          can be a different colour from the one you know, and it is still the same model.`,
        tip: 'The girls call a quad by its model, not its colour: the Farm 300, the Bruin, the Hornet, the RB300, the Adder.',
      },
      {
        q: 'How do I buy another vehicle?',
        a: `Check the cork board of small ads on the barn's back wall, south of the calendar and the records, and press <kbd>E</kbd> for a close look. Most days it is bare, but
          now and then a neighbour has something for sale: a quad, the tractor, the buggy or a Moorland, in a colour that may not be the one you know, worn to some degree (or, now and then, brand new).
          Each ad has a photo of the vehicle pinned to its corner, in that colour and showing its wear, and the close look shows it beside the ad's words (the photos are taken while the start or pause card is up, so one wanted in play turns up after your next pause). Press <kbd>1</kbd>, <kbd>2</kbd> or <kbd>3</kbd> to buy that ad. The money comes out of the tin straight away, and the vehicle mover brings it a couple of hours later on
          her tilt-bed trailer (a toast says about when), or the next morning if you buy it late in the afternoon. Any model can be advertised, one your farm already has too, so you can buy a second of a model: it arrives as a machine of its own beside the first, and the girls
          call it the newer one. A second-hand Finch or Griffin is nobody's car: it is parked out with the other bought vehicles rather than in a girl's spot on the pad, and
          you or either girl can take it. A Griffin off the board is in the ad's colour all over, without any of Jess's things: no faded roof, primer wing, stickers or
          name across the screen. You can have four bought vehicles at a time.`,
        tip: 'The cork board in the barn has the odd vehicle for sale. Press E, then 1 to 3 to buy.',
      },
      {
        q: 'Can I buy a second of a vehicle the farm already has?',
        a: `Yes. Any model can come up on the cork board, one you already have too, and the one you buy turns up (the same day on the vehicle mover's trailer, or the next morning) as a machine of its own, with its own
          hours, wear and faults, kept apart from the first. The girls call the first the old one and yours the newer one. A Finch or Griffin bought second-hand belongs
          to nobody: it is parked out with the other bought vehicles, not in a girl's spot on the pad, and you or either girl can drive it, so Jess may take it for a go. Her
          own car is still hers. Sell either of two from the sell page: each has its own row and offer. Every vehicle can come up: a Vauclair like yours (nobody's, as a
          bought car is; yours still meets you each morning), an Ursa of your own beside the one on loan (yours can be sold, the loan one can't), and a Plover someone
          else has restored, which arrives running while the barn's stays your project.`,
        tip: 'A second of a model you buy is its own machine; a second-hand car is anyone\'s to drive.',
      },
      {
        q: 'Do brand-new vehicles ever come up in the small ads?',
        a: `Now and then, about one ad in twenty-five. A brand-new one says so on its card ("Brand new, delivery hours only", or "unregistered" for a road vehicle) and costs
          well over the going rate, nearly twice what a tidy second-hand one costs, with no haggling. It arrives spotless: no wear, no faults, no quirks, matching new tyres
          at the right pressure, and nobody has been at its settings. From then on it wears like any other, so how long it stays that way is up to you. The old bike is never
          sold new.`,
        tip: 'A brand-new vehicle turns up in the small ads now and then, at a price.',
      },
      {
        q: 'What is a project in the small ads?',
        a: `About one ad in twelve is a project: "Project. Spares or repair", or "Project. Non-runner, spares or repair". It is a vehicle in a terrible
          state for a quarter of the going rate, worn right out, with four to six things badly wrong with it, such as a filthy carb, perished engine mounts,
          a slipping belt or a bent track rod. One that says nothing more still goes, just badly. Everything wrong with one can be fixed in the barn, with
          the toolbox and the bench. A buyer offers very little for one until you have put right all but two of the things it came with, but mended it is
          a good machine for very little money, and worth more than you paid.`,
        tip: 'A project off the cork board is cheap, runs badly or not at all, and is worth more than you paid once mended.',
      },
      {
        q: 'Why won\'t the project I bought start?',
        a: `Its card said "Non-runner". It will not catch, on the key, the pull cord or the handle, until you have put right all but two of the things it
          came with. Look it over, fix what you find at the bench or with the toolbox, and try it again as you go. Cranking it while it will not go floods
          it and runs the battery down, so give it a rest between goes.`,
        tip: 'A non-runner project starts once all but two of the faults it came with are fixed.',
      },
      {
        q: 'How do I sell a vehicle?',
        a: `At the cork board in the barn, press <kbd>E</kbd> and then <kbd>&rarr;</kbd> for the page of what a buyer would take. Each vehicle on the farm is listed with an offer,
          and a note on what pulled it down (a tired engine, a rough body, faults), with a photo of it as it is now. Press its number, then the same number again to sell it. You get the money at once, and the toast says when the vehicle
          mover comes for it: later the same day if you sell it early enough, otherwise in the morning. You can use it until she takes it. <kbd>&larr;</kbd> goes back to the ads. A buyer never pays as much as the board charges for the same
          one, so buying to sell on loses money. One that will not start, or a project not yet mended (it says "needs work"), fetches very little, less than a project costs, so a project only pays once you have mended it.`,
        tip: 'To sell a vehicle: E at the cork board, the right arrow for the page, then its number twice.',
      },
      {
        q: 'Why won\'t it let me sell one?',
        a: `The cork board keeps two of the regular quads back so each girl has one to ride, and the girls' own cars, your car, the loan quad and the old bike in the barn are never for sale (one of those you bought is). A vehicle already sold
          is waiting to be collected and can't be sold twice. A seeded game (<code>?seed=</code>) isn't kept, so nobody would collect it.`,
      },
      {
        q: 'How do I earn money?',
        a: `Every job you tick off the chalkboard in the barn pays into the tin, the same for a muck, a silage or a service job, and a toast says how much is in it. Selling a vehicle pays
          too. Each day's end-of-day card says what the tin holds and what came in and went out. A new farm starts with somewhere between £200 and £600.`,
        tip: 'Each farm job on the chalkboard pays into the tin, which buys vehicles from the small ads.',
      },
      {
        q: 'When is a vehicle I sold taken away?',
        a: `The toast when you sell says. Sold early enough, the vehicle mover comes for it the same day, one and a half to four hours of game time later, with her empty tilt-bed
          trailer. She turns round on the turning circle in the yard, walks over to it wherever you left it and brings it back (a quad or bike she wheels beside her, a tractor
          or car she drives), tips the bed back, winches it up, straps it down and drives off with it. She doesn't set off after five, so one sold later is simply gone the
          next morning. Anything in its back is put out on the ground, and a trailer on its hook is unhitched and left.`,
        tip: 'Sell a vehicle in the morning and the vehicle mover comes for it the same afternoon.',
      },
      {
        q: 'Why is the vehicle mover just standing by her trailer?',
        a: `She has come for something you sold and is waiting for it to be free: she won't take it while you are sat on it (she tells you so), while a girl is driving it or
          riding in it, or while it is on the bale trailer, on the winch or clamped to the jump leads. A girl sat on it is asked to get off. Get off and she gets on with it.`,
      },
      {
        q: 'When does a vehicle I bought arrive?',
        a: `The same day, if you buy it in the morning or early in the afternoon. The toast when you buy says about when: one and a half to four hours of game time later, the vehicle
          mover comes up the lane and the drive in her white pickup towing a tilt-bed trailer, with yours strapped on it. She turns round on the turning circle in the yard, gets out,
          takes the straps off and tips the bed back, and it rolls down onto the yard. It is yours to ride from then, and she drives off the way she came. She doesn't set
          off after five, so one bought later than that allows is in the yard the next morning instead, as is one still on her trailer when the day ends.`,
        tip: 'A vehicle bought in the morning comes the same day, on the vehicle mover\'s trailer.',
      },
      {
        q: 'Why do the girls come over when the vehicle mover is here?',
        a: `To watch. While she unloads something you bought or loads something you sold, a girl who is in the yard and has nothing else on may walk over and stand to one
          side of the trailer, away from the tilt pump and clear of the ramp, until it is down or strapped on. She doesn't help. Once she is there she says what she thinks:
          pleased with a new one or doubtful of it (Amy looks them over more critically than Jess), fond of an old one going if she rode it a fair while or it was hers, or glad to
          see the back of it. A girl busy with something else, or out in the fields, stays where she is.`,
        tip: 'The girls come over to watch the vehicle mover unload what you bought, and say what they think of it.',
      },
      {
        q: 'Why was the bought vehicle not there?',
        a: `If you bought it late in the afternoon, it comes the next morning, when the next day loads (call it a day at the barn calendar, or reload). Bought earlier, the vehicle mover
          brings it at the time the toast said: it is on her trailer until she has unloaded it on the turning circle, so you can't ride it before then. A seeded game
          (<code>?seed=</code>) isn't kept, so it won't buy anything.`,
      },
      {
        q: 'How do I tell which day I am on?',
        a: `Look at the calendar on the barn's back wall, between the two chalkboards. Every day gone is crossed off in red and today is circled. The page is the month, with its real number of days under the weekdays, and it turns over at the end of the month. The farm has its own calendar and
          its own year, not today's date: a new farm starts on a date picked at random, and every day you play is the next one. The start screen's "Continue" button also says which day you are about to play.`,
        tip: 'The calendar in the barn crosses off each day and circles today.',
      },
      {
        q: 'How do I save and carry on to the next day?',
        a: `The farm saves as you play, so you can simply close the tab. To do it properly, wait until the evening (it lets you from 17:00, or a little before sunset on a short winter day), ring the
          bell by the barn doors to call the girls in, then walk into the barn and press <kbd>E</kbd> on the calendar on the back wall. The girls head home first: each walks to her own car in the yard beside the garden wall, drives down the drive, over the cattle grid and away along the lane (Jess drives it far too fast, and Amy tuts), and a girl you gave a lift that morning goes and waits in your car. It takes a minute or two. Then a card comes up with Amy's
          logbook for the day, a few lines telling the day's story (who raced, who fell out, which quad broke), what you ticked off the bucket list and how far you rode, and the girls say goodnight. Press <kbd>E</kbd>, Enter or click to carry on:
          the screen fades to black, says the day is done, saves, and loads the next morning: click Continue to play it. A seeded game (<code>?seed=</code>) never carries on.`,
        tip: 'In the evening, ring the bell, then press E on the barn calendar to call it a day.',
      },
      {
        q: 'Where do the girls go when I call it a day?',
        a: `Home. When you press <kbd>E</kbd> on the calendar, each girl walks to her own car in the yard beside the garden wall, starts it and drives out down the drive, over the cattle grid and away down the lane. Jess drives hers as fast as she dares, Amy tuts at it, and they are sat in their cars on the pad again the next morning. A girl who came with you that morning has no car here, so she goes and sits in yours to wait. If one stops on the way (she was getting off a quad as you called it, or something blocked her drive out), she sets off for her car again a few seconds later. If you want to see them go, stay near the cars: it is a long walk from the barn, so give them a minute or two.`,
        tip: 'Calling it a day sends the girls home in their cars: Jess drives off far too fast.',
      },
      {
        q: 'How do I read what happened on earlier days?',
        a: `The card tells the day's story once, then it is gone from the screen. The farm keeps the last ten days' stories: in the daytime, or any time you cannot yet call it a day, look at the calendar in the barn and press <kbd>E</kbd> to read them. <kbd>B</kbd> closes it.`,
        tip: 'Press E on the barn calendar in the daytime to read the last few days.',
      },
      {
        q: 'Why does nothing happen when I press E on the end-of-day card?',
        a: `It ignores a press for the first second, so the one that opened it does not skip it. After that <kbd>E</kbd>, Enter or a click carries on to the next day.`,
      },
      {
        q: 'Why won\'t the calendar let me call it a day?',
        a: `Its prompt says why. Either it is too early (from 17:00, or just before sunset in winter), or one or both girls are not back at the barn: ring the bell and wait for them. (On show day it says so, and the day ends with the judging.) Your browser also has to be
          willing to keep the farm, or there is no next day to carry on to.`,
      },
      {
        q: 'What is the show?',
        a: `On the last Sunday of every month the day ends at a local show. The calendar in the barn has a red dot under that date, and the evening before one of the girls reminds you.
          Carry on with the day as normal. When you call it a day at the calendar on show day (from the evening, with both girls at the barn), the quad you last rode is judged: marks out of ten for
          clean, tidy and running sweet, against four other entries and the girls' own quads (each enters the quad that is hers, unless it is the one you are entering). You get a first, second, third, fourth or a highly commended, and a rosette that is kept on the farm. The card says what
          cost you marks and ranks everyone. The girls ride the slow race between themselves: the slowest wins, and whoever puts a foot down loses. Both of them give you a little favour for entering, and a bit more for a first or second, and the one who placed best (or worst) has something to say about it.`,
        tip: 'The last Sunday of a month is show day: wash and tidy your quad, then call it a day at the barn calendar.',
      },
      {
        q: 'How do I do well at the show?',
        a: `Wash the quad you mean to enter with the hose, so it has no mud on the body or the wheels (clean). Keep its body unworn, with no punctures or bent rods and rims (tidy). Have it
          serviced and running well, with no faults, a clean plug and a charged battery (running sweet). The judge looks at the last quad you rode, so ride your entry last. Ride a tractor or
          a car last and you enter nothing, although the girls still have their race.`,
        tip: 'For the show: hose your quad down, fix its faults, and ride it last.',
      },
      {
        q: 'How do I know how my quad would do at the show?',
        a: `On show day, look at the barn calendar: its prompt names the quad you would enter and says what it would score now and what is costing it most ("mud on the wheels",
          "a fouled plug"). Fix that and look again. The rivals get a little better with each farm year, so a quad that won in year one may need more care in year three.`,
      },
      {
        q: 'Where do the rosettes go?',
        a: `On the wall in the barn, on little nails above a shelf under the calendar. The colour says how you did: red for first, blue for second, yellow for third, green for fourth and white for a
          highly commended. The shelf shows the latest eight, and the farm remembers the last twelve. The records board in the barn counts your firsts and rosettes, and a first also ticks off Best in show on the bucket list.`,
      },
      {
        q: 'How do I do the muck job?',
        a: `Hitch the little trailer to the tractor or a quad with a rack and park it by the muck heap at the south edge of the yard (within about five metres).
          Hold <kbd>E</kbd> at the trailer, empty-handed, to fork muck in: the girls will have something to say about the smell. Drive onto the stubble of the field the chalkboard names ("Spread muck on Long Piece", or whatever your farm calls it), stop,
          press <kbd>T</kbd> (the tub tilts just enough and holds there) and drive off slowly. Muck runs out of the back in patches while you go slower than
          a brisk walk, and the job ticks off the board once there's a good strip down. A full tub is a drag on whatever pulls it.`,
      },
      {
        q: 'How do I mow the lawn?',
        a: `Take the mower (the Clipper) from wherever it was left, start it with the key (<kbd>K</kbd>, hold <kbd>R</kbd>) or, if the battery is flat, the pull cord on the right of the bonnet (<kbd>O</kbd>),
          and push the blade lever forward with <kbd>T</kbd>: the amber BLADE lamp on the dash comes on. It cuts under the middle of the deck as you drive forward on grass, so go up and down the garden lawn (behind the stone wall beside the yard, through its gate: the lawn is the far end of the garden, about eight minutes' mowing) in straight passes. Each pass leaves a stripe, paler going one way and darker the other. The job ticks off the board once most of the lawn is cut that day.`,
        tip: 'The mower: key on, T for the blade, then up and down the garden lawn in stripes.',
      },
      {
        q: 'Why does the mower slow down, and why did the blade stop?',
        a: `Long grass loads the engine: the revs sag and the mower slows, more the faster you push it. A lawn you cut a day or two ago is short again and barely troubles it. The blade only turns with the engine running, so a stall
          drops it, and it also stops when you get off (the seat switch). It only cuts going forwards, and on grass: on gravel, the yard's bare ground or the road it throws stones, blunts and cuts nothing, and the girls will say so.
          A blunt blade cuts a narrower strip and drags harder; it is sharpened overnight.`,
      },
      {
        q: 'How long do the stripes last?',
        a: `About five days, fading as the grass grows back. The farm remembers them between days. A lawn you mowed yesterday still shows, but it only counts for today's job if you cut it today.`,
      },
      {
        q: 'Why are my stripes patchy?',
        a: `Each patch of lawn takes its shade from the way you were going when you cut it: one shade going up the lawn (or along it one way), the other coming back, as a roller lays the
          grass over. Mow in straight passes up and back, turning on the grass beyond the stripe's end, and you get clean bands. A wavering line, or a turn in the middle of the lawn, leaves
          a mix of the two shades.`,
        tip: 'Straight passes up and back make clean stripes; wavering mixes the two shades.',
      },
      {
        q: 'How do I light the bonfire?',
        a: `Bundles of hedge cuttings lie along the inside of the south hedge of Home Ground. Pick one up (<kbd>E</kbd>, empty-handed), carry it to the ring of stones in Home Ground's south-east corner
          and press <kbd>E</kbd> to put it on the pile. Three make a pile; then <kbd>E</kbd> lights it. It takes about half a minute to get going and burns for nine minutes or so before it dies down to
          ash. Put three more on the ash to build another. Rain stops you lighting it and puts it out, damp air makes it smoky and burn faster, and a strong wind can blow out a young fire.`,
        tip: 'Three bundles of cuttings from the south hedge, on the ring of stones, make a bonfire.',
      },
      {
        q: 'Do the girls sit by the bonfire?',
        a: `Yes. Once it is blazing a free girl may fancy a sit on one of the logs round it, more so as it gets dark and cold, and both can sit at once. Stand by the fire and press <kbd>E</kbd> to ask
          the nearest free girl. She warms up, says a few things (more if you are close and she is fond of you) and gets up when she has had enough or the fire goes out. It is not kept overnight.`,
      },
      {
        q: "Why can't I put the brushwood on the fire, or why did it go out?",
        a: `You can only add to a pile that is not yet three bundles high, and not to one that is lit. Once it burns down to ash it takes a new pile. Rain puts a fire out and stops you lighting one, and wind
          blows out a young one. Riding through a lit fire does nothing worse than a warning, but it is a fire.`,
      },
      {
        q: 'How do I move the silage bales with the tractor?',
        a: `The old tractor has a bale spike on its back (when there's no trailer on the drawbar). With the engine running, <kbd>]</kbd> raises the arms and <kbd>[</kbd> lowers
          them; the red lever on the left of the seat shows where they are. Only the wrapped bales standing on their end beside the barn can be moved. Lower the spike to about the
          height of a bale's middle and reverse the point into it: it goes on the spike. Raise the arms to carry it, and go gently. To leave it, lower it to the ground (or onto
          another bale, up to two high) and drive forward. The farm remembers where you left them, even in a gateway or on the track, and next
          morning nothing is parked on one. The one exception is a bale left where the cars park by the garden or where the tipping trailer stands: those
          always go back on their own spot, so the bale is found just beside it instead.`,
        tip: 'The tractor\'s bale spike: ] and [ raise and lower it, then reverse into a standing silage bale.',
      },
      {
        q: 'How do I do the silage job?',
        a: `When it's on the chalkboard, spike three of the wrapped silage bales beside the barn one at a time and leave them on the floor of the Dutch barn's open bay, out east
          (the bay with no bale stack in it). The job ticks off once the third is down.`,
      },
      {
        q: 'How do I split logs with the tractor?',
        a: `Look at the back of the tractor, where the bale spike is, and press <kbd>E</kbd> to take the spike off and fit the log splitter (it will not go on with a bale on the spike
          or a trailer on the drawbar). Rounds of trunk lie in two piles in the Wet Meadow by the wood's gate: pick one up with <kbd>E</kbd>, look at the splitter's beam and press
          <kbd>E</kbd> to put it on. Then start the tractor, put its parking brake on (or leave it in neutral), and hold <kbd>E</kbd> at the beam: the ram pushes the round onto the
          wedge, the pump whines and the engine note rises and sags as it works. Let go and the ram comes back. When the round gives way its logs fall either side of the tractor's back. Carry them
          one at a time to the stack against the hedge and press <kbd>E</kbd> there, or put them on a trailer and drive them over. <kbd>G</kbd> puts what you are holding down.`,
        tip: 'Fit the log splitter at the back of the tractor, then hold E at the beam with the engine running and the brake on.',
      },
      {
        q: 'Can I carry rounds and logs on a trailer?',
        a: `Yes, on the tipping trailer or the bale trailer, so you carry each one a few steps rather than all the way. With a round or a log in your hands, look at the tipping
          trailer's tub or the bale trailer's bed and press <kbd>E</kbd> to lay it on; the prompt counts them as they go on. They ride with the trailer, and a load drags on whatever
          is pulling it, as muck does. At the log stack, back the tipping trailer up and press <kbd>T</kbd>: the tub tips and the lot slides out in a heap at the stack's foot, to be
          stacked by hand. Off the bale trailer, which does not tip, you take them off one at a time with <kbd>E</kbd>. The tub holds 9 and the bed 20. Wood will not go in a tub that is up,
          that has muck in it or a friend sitting in it, or on the bale trailer with a quad or hay bales on it or its ramps down (and no bales go on over wood), and the ramps will not come down until the wood is off.`,
        tip: 'Rounds and logs go on the tipping trailer with E; press T at the log stack to tip them off.',
      },
      {
        q: 'Why will the log splitter not work?',
        a: `The tractor has to be running, with the parking brake on or in neutral, and not moving. If the engine stalls under a stubborn round the ram stops where it is; start it
          again and carry on. A round with a knot in it takes longer to push through. Put the bale spike back (look at the beam when it is empty and press <kbd>E</kbd>) and the
          splitter comes off. Hitching a trailer hides the splitter and unhitching brings it back.`,
      },
      {
        q: 'What are the noises the log splitter makes?',
        a: `It runs off the tractor's hydraulics, so you hear the pump whine whenever the ram is moving, and the tractor's engine working with it. As the ram meets the
          round the pump labours and a deep strain comes in, deeper and louder with a knotted round, until the crack as it gives way. When the ram starts back there is a hiss
          of oil through the valve, and the pump whines more lightly on the way home. With the engine off, or the ram at rest, it is quiet.`,
      },
      {
        q: 'How do I do the log job?',
        a: `When it's on the chalkboard, split some logs and stack them on the stack at the wood. It ticks off when enough are on. The stack holds a limited number, and some of the logs are
          burnt in the house each day that passes, so there is always room for the job again.`,
      },
      {
        q: 'How do I make hay?',
        a: `When "Cut the hay patch, bale it and stack it in the Dutch barn" is on the chalkboard, it goes in four steps, starting in the long grass of Hay Meadow, south of the yard. The meadow is the hay:
          drive the tractor over it at a steady walking pace and it is mown, turning pale as you go. Once enough is cut, drive over the cut hay in the same way and the baler leaves a square bale behind you every so often.
          Then bring the bale trailer (hitched with <kbd>J</kbd>) up beside the bales: the girls carry them up and throw them on, or press <kbd>E</kbd> at a bale to heave it on yourself. Last, drive the trailer into the
          Dutch barn's open bay and stop, and the bales are stacked along its back wall and the job ticks off.`,
        tip: 'Hay: mow the green patch, bale it, load the bales on the trailer and stop it in the Dutch barn.',
      },
      {
        q: 'Why is the tractor not cutting the hay?',
        a: `It has to be running and going at a working pace, not crawling and not racing: about walking to jogging speed. The job has to be on the chalkboard that day, and you cut the green patch, not the stubble
          around it. The pale ground is already cut; drive over that to bale it.`,
      },
      {
        q: 'Why will the girls not load the bales?',
        a: `The trailer has to be within about a dozen metres of a bale, with room on it, and each girl has to be free to do it, so one in the middle of something else will not come. Jess charges at them and sometimes
          misses, so the odd bale lands short and one of them picks it up again; Amy is steadier.`,
      },
      {
        q: 'Does the hay grow back?',
        a: `Yes. The cut patch grows back over a few days of the farm, and the next hay job starts on fresh grass. The bales you have stacked in the Dutch barn stay there, up to sixteen, and the job stops
          turning up on the board once the barn is full.`,
      },
      {
        q: 'Why does the hay patch show my tracks?',
        a: `The green patch is long grass, so anything that rolls over it presses the blades flat in a paler, shinier line the width of the tyre, one for each wheel. The grass lifts again
          over about seven minutes, the oldest end of the line first, so you can see where everyone has been. Cut and baled hay shows none. The lines are not kept between visits.`,
      },
      {
        q: 'How do I spray the field?',
        a: `When "Spray Lane Field" is on the chalkboard, back a quad with a rack up to the sprayer trailer in the yard (east of the petrol tank and the hose) and hook it on with <kbd>J</kbd>.
          Ride out to Lane Field, the stubble north-east of the yard (the map, <kbd>M</kbd>, outlines it while the job is on), and press <kbd>T</kbd> to fold the boom out. Then drive slowly up and down the field:
          at about walking pace it sprays a strip 6 m wide behind the trailer. Overlap each line a little so you leave no stripes. The sprayed ground goes a darker green, and darker still where two lines overlap.
          Once nearly all of it is covered the job ticks off. Fold the boom in with <kbd>T</kbd> before you go through a gate.`,
        tip: 'Spraying: hitch the sprayer with J, T folds the boom out, then drive slowly in overlapping lines.',
      },
      {
        q: 'Which field is a job on, and how much of it do I have to do?',
        a: `The chalkboard names the field a job is on ("Spray Lane Field", "Harrow Low Ley"), and each farm has its own names for its fields. The field is where you do the job, not how much: harrowing ticks off after about 2,500 square metres (four or five runs the length of the field)
          and spraying after about 5,000 (a tank and a refill), each about five minutes, wherever on the field you do them, and the map draws your lines. Hay is the same, anywhere on the hay meadow. Muck only counts on the field the board names, and the silage bales are out in Low Ley.`,
      },
      {
        q: 'How do I fill the sprayer?',
        a: `Pick up the hose (it is on its reel by the petrol tank), take it to the sprayer and hold <kbd>E</kbd> with the nozzle at the tank. It fills in about fourteen seconds, and the little blue tube on the back of the tank shows how much is left.
          A full tank sprays a little over two hundred metres of line, so a field takes most of one with some overlap, and a sloppy go can run it dry. When it does, the spraying stops and you go back to the hose.`,
      },
      {
        q: 'Why is the sprayer not spraying?',
        a: `The boom has to be folded right out (press <kbd>T</kbd> and wait a few seconds), the sprayer has to be hooked on, and there has to be something in the tank. You also have to be going at about walking pace:
          crawl and it dribbles, hurry and the spray blows away. Spray that lands outside the field uses the tank up for nothing.`,
      },
      {
        q: 'Does the field need spraying again?',
        a: `Not for a while. Once you have sprayed it, it stays sprayed for about six days of the farm and the job stays off the chalkboard. A field you only half sprayed wears off in the same time. After that it is back
          on the board some days, but not every day. The lines you sprayed stay on the map until then.`,
      },
      {
        q: 'How do I harrow the field?',
        a: `When "Harrow Low Ley" is on the chalkboard, the chain harrows are waiting at the edge of Low Ley, south-east of the yard (the map, <kbd>M</kbd>, outlines the field while the job is on). The brook runs across the south of Low Ley, so the job is the part north of the water: the strip beyond it is left alone.
          Back the tractor or a quad with a rack up to their ring and hook them on with <kbd>J</kbd>, then press <kbd>T</kbd> to lower the tines onto the ground.
          Drive up and down the field at a steady pace (about a brisk walk up to a trot) and the mat of tines combs a strip about three and a half metres wide behind the carrier, leaving pale and dark stripes and spreading the molehills.
          Overlap the lines a little so you leave no gaps. Once nearly all of it is combed the job ticks off. Lift the tines with <kbd>T</kbd> before you go through a gate.`,
        tip: 'Harrowing: hitch the harrows with J, T lowers the tines, then drive up and down the field in overlapping lines.',
      },
      {
        q: 'Why are the harrows not combing the field?',
        a: `The tines have to be right down (press <kbd>T</kbd> and wait a moment), the harrows have to be hooked on, and the mat has to be over the field. Going too slowly, they just sit; going too fast, they skip over the top.
          Going back across your first lines combs them the other way, which changes the stripes but does not count as new ground.`,
      },
      {
        q: 'Does the field need harrowing again?',
        a: `Not for a few days. Once you have harrowed it, it stays combed for about five days of the farm and the job stays off the chalkboard. After that the stripes grow out, the molehills come back and the job is on the board some days again.
          The lines you dragged stay on the map until then.`,
      },
      {
        q: "Why won't the spike go into the bale, or why won't it lift?",
        a: `The point has to run into the middle of a bale that stands on its end, at about the height of its middle, so lower the arms first and line up before you reverse. A bale with another on
          top can't be spiked: take the top one off first. The bales lying on their sides (the ones the girls sit on, and the Dutch barn's stack) are fixed. The arms only move with the engine running,
          and the spike is taken off while a trailer is on the drawbar. You can't hitch one with a bale on the spike.`,
      },
      {
        q: 'How do I hitch a trailer with the bale spike on?',
        a: `Back the hitch up to the trailer's ring and press <kbd>J</kbd> as usual: the spike comes off with it (it says so), and goes back on when you unhitch. Put any bale down first.`,
        tip: 'Hitching a trailer takes the bale spike off, and unhitching puts it back. Press J.',
      },
      {
        q: "Why won't the muck spread, or why did it all come out in a heap?",
        a: `It only spreads with the tub tipped up a little and you moving slowly (not stopped, not quicker than a brisk walk, or the tub lowers itself).
          It only counts on the stubble fields: on the road, the grass or the yard you waste it. Press <kbd>Shift</kbd>+<kbd>T</kbd> to tip the tub right up and the whole load slides out in one heap wherever you are.`,
      },
      {
        q: 'Will the girls drive into a trailer?',
        a: `No. Both trailers are solid to them now: on foot they walk round one, and driving they steer round a trailer parked in the way (but not the one
          they are pulling). You can't walk through them either. Quads and the tractor still pass through an empty trailer if you drive them into it.`,
      },
      {
        q: "Can I carry things in the Yak's bed?",
        a: `Yes. Hold a jerry can, the toolbox, the jump leads or a bottle, look into the bed and press <kbd>E</kbd> (the bed has to be down). It holds six.
          They ride along, and you pick one up again the same way as from the floor. Tip the bed (<kbd>T</kbd>, stopped) and everything slides out of the back.`,
      },
      {
        q: 'Can I carry things in the Tor, and how do I drop the tailgate?',
        a: `Yes. Hold a jerry can, the toolbox, the jump leads or a bottle, look into the tub and press <kbd>E</kbd>: it holds six, between the wheel arches. <kbd>T</kbd>
          drops the tailgate (stopped, from the seat or standing beside the tub) and again to raise it. It lies flat behind the tub on its two chains, and swings shut by itself
          if you drive off with it down. It doesn't tip like the Yak's bed, but nothing is tied down: see below for what happens to a load on a corner.`,
        tip: 'T drops the Tor’s tailgate; E with something in your hands stands it in the tub.',
      },
      {
        q: 'Do the doors make a noise?',
        a: `Yes, in the Tor, the Crag and the cars. A door clicks as it comes unlatched and swings out, thumps when it shuts behind you, and slams if it swings shut because you drove
          off with it open. The Tor's and Crag's are deeper and ring hollow, the cars' are shorter and tighter. The Tor's tailgate also clanks as it comes up short on its chains. You hear
          them from where you stand, so a girl getting out across the yard sounds like it. "Sound" in the Tune tab has a "Door volume".`,
      },
      {
        q: 'How do I open the Crag’s back door?',
        a: `Press <kbd>T</kbd>, stopped, from the seat or standing beside it, and the back door swings out on its hinge on the driver's side, spare wheel and all, onto the
          load space behind the back bench. Press it again to shut it. It swings shut by itself if you drive off with it open, and it won't open while the Crag is moving.`,
        tip: 'T swings the Crag’s back door out and shuts it again.',
      },
      {
        q: 'Can I carry things in the Crag, and do they stay put?',
        a: `Yes, two things on the load space behind the back bench: a jerry can, the toolbox, the jump leads or a bottle. Open the back door (<kbd>T</kbd>), hold one,
          look into the load space and press <kbd>E</kbd>. With the door shut it says so, and you pick things up again the same way.`,
        tip: 'Open the Crag’s back door with T, then E with something in your hands stands it in the load space.',
      },
      {
        q: 'Why did the can slide across the back of the Tor?',
        a: `Nothing in the Tor's tub or the Crag's load space is tied down. Take a corner hard, brake hard or park on a steep slope and the load slides, as far as the walls and
          no further, and a jerry can that hits one hard enough goes over. It stays where it slid to. With the tailgate or back door open it can slide out of the back, and a thing
          sat right on the edge goes over on a bump. Drive gently, or shut the back.`,
      },
      {
        q: 'Do the girls load and unload the Tor and the Crag?',
        a: `Now and then. With nobody in the Tor or the Crag, a girl may see a can or the toolbox lying near it, open the back and stow it, or take something out of the back and set it down beside.
          Amy tidies up more than Jess does. What is in the back when the day ends is still there the next morning.`,
      },
      {
        q: 'Why do the Tor’s doors open?',
        a: `They are hinged at the front and swing out, on the side you are using, for a couple of seconds when you get in or out and while a girl climbs in or down. They only
          open while it is nearly stopped and shut again as soon as it moves.`,
      },
      {
        q: 'When do the doors open for the girls?',
        a: `In the cars, the Tor and the Crag, a door swings open as a girl walks up to it, and she waits a moment at it if it isn't open yet before she steps in. It shuts once she is
          sat. Getting out, she waits for it to open before she climbs out, and it stays open until she has stepped clear of it. Going into the back behind the driver while
          somebody is at the wheel, she uses the passenger's door, and that is the one that opens.`,
      },
      {
        q: 'How do I use the tow chain?',
        a: `Look at the tractor's drawbar and press <kbd>E</kbd> to take the chain, <kbd>E</kbd> on a stuck quad to hook it, then back the tractor up and drive off.`,
      },
      {
        q: 'How do I tow a dead quad with another quad?',
        a: `Look at the rack of the Farm 300 or Bruin (the RB300 keeps its winch) and press <kbd>E</kbd> to take the tow rope off it. Walk the hook to the dead quad and press
          <kbd>E</kbd> on it, then get on the towing quad and ride off gently. <kbd>E</kbd> on the dead quad unhooks it, and <kbd>G</kbd> puts the rope back. The rope stretches and goes slack, unlike the tractor's chain, and
          the dead quad has its brakes off, so it rolls on if you stop.`,
        tip: 'Tow rope: E at the rack of a Farm 300 or Bruin, E on the dead one. Take up the slack gently.',
      },
      {
        q: 'How do I get a girl to steer the quad I am towing?',
        a: `With the rope hooked on, look at her, press <kbd>E</kbd> for her wheel and choose "Steer the towed quad". She sits on the dead quad, steers it after you and works the brake. Amy brakes early and keeps her eyes on the rope.
          Jess brakes later and now and then looks away, so if you stop sharply she may run into your back. "Get off the towed quad" lets her down again, and she gets off by herself if you unhook the rope.`,
      },
      {
        q: 'Why did she shout when I towed her?',
        a: `You took up the slack too fast and the rope snatched. Pull away gently so it goes tight slowly. If you stop suddenly with her on the end, she may run up into your back: slow down in good time.`,
      },
      {
        q: "Why won't the tow rope come off the quad, or hook on?",
        a: `The RB300 keeps a winch instead, so take the rope from the Farm 300 or the Bruin, with your hands empty and on foot. A trailer on the same quad's hitch has to come off first. The rope only reaches a few metres from the hitch
          and comes out of your hand if you go further or get on something.`,
      },
      {
        q: 'Can the girls ride in the Yak and the Moorland?',
        a: `Yes. Stop with the engine running and they may climb in, squabbling over the middle seat. Jess may ride in the Yak's bed, which is against the rules.
          They drive both too (Amy only once she's had her day on the tractor), and you can ride beside the driver. The Crag has a back bench as well: ask a girl to "Get in the back", or look at its back half and press <kbd>E</kbd> to sit there yourself.`,
      },
      {
        q: 'What is the other Moorland, the Crag?',
        a: `The Moorland Crag: a blue early-90s station wagon with a white roof and a rattly turbo diesel, a square back and the spare wheel on its rear door. Either Moorland,
          both or neither may be on the farm. Start it like the Yak: <kbd>K</kbd>, wait for the GLOW lamp to go out, then hold <kbd>R</kbd>. It has a clutch
          and a five-speed gearbox (<kbd>1</kbd> to <kbd>5</kbd>) with synchromesh, so it never crunches, and it has no choke, hand throttle or starting handle. Its dash
          has three small gauges and a big speedometer, a radio in the middle and a flashing BELT lamp. Press <kbd>T</kbd> and its back door swings out on its hinge. It uses red diesel only.`,
        tip: 'The Crag is a diesel: wait for the GLOW lamp to go out, then hold R. Red diesel only.',
      },
      {
        q: 'Do I have to wear a seat belt in the Yak or a Moorland?',
        a: `Not to drive. The Yak and the Crag nag: with the key on and your belt off (or nobody in the driver's seat at all) the BELT lamp flashes and it bongs every
          couple of seconds (quieter the further you are) until you press <kbd>;</kbd> to do it up. A girl near the Crag will mention the bong if it is yours that is off (Amy asks, Jess teases). The Tor is old enough to have no lamp and no bong, but it has belts if you want
          one (<kbd>;</kbd> too): a diagonal and lap belt in the driver's and the left-hand seat, a lap belt in the middle. The girls buckle up a moment after
          they sit down in either.`
      },
      {
        q: 'Do the girls wear their seat belts in the cars?',
        a: `Yes, a moment after they sit down, in the Finch, the Griffin, your car, the Tor and the Crag, front or back; a girl sat in a car when the morning
          starts has hers on already. Each belt is laid over the girl wearing it as she sits:
          over her shoulder, across her chest and over her lap, over whatever she has on (a plaid shirt or a wax jacket stands further off her than a polo), and laid again
          if she puts a jumper or coat on. It moves with her as she sits. Her hands rest on the lap belt, and her tie or an open coat's front hangs over it.`
      },
      {
        q: 'Where do the girls put their feet in a car?',
        a: `In the front of the Finch, the Griffin and your car, on the floor in front of the passenger's seat, and at the wheel on the clutch and the accelerator,
          heels down on the floor. In the back, their feet are on the floor just behind the front seats, so their knees come up a little, as in
          any small car's back seat, and their belts are laid over their raised laps.`
      },
      {
        q: 'How do I turn the lights on in the Yak, a Moorland or a car?',
        a: `Sit in it with the key on and press <kbd>P</kbd>: dipped, then main beam, then off again. The Yak has one lamp on its dash that goes green for
          dipped and blue for main beam. The Crag has a green lamp for the lights and a blue one for the main beam. The Tor has no lights lamp, only the
          blue main beam one. The girls' cars work the same way. Most quads' lights come on with the engine and have no switch.`,
        tip: 'P switches the lights in the Yak and both Moorlands: dipped, main beam, off.',
      },
      {
        q: 'How do I put the Farm 300\'s, Bruin\'s, RB300\'s or loan quad\'s lights on main beam, or off?',
        a: `Press <kbd>P</kbd> while you ride it: it starts on dipped, then main beam (a longer, whiter beam), then off, then dipped again. The yellow rocker on
          the switch pod on the left bar is the lights, with OFF at the top and ON at the bottom, and the white one under it is HI and LO. They move as you press. The
          red rocker is the engine stop, showing RUN while the key is on, the round button is the starter (it goes in while you hold <kbd>R</kbd>), and the black
          slider under the pod is the choke (<kbd>Q</kbd> and <kbd>Z</kbd>): it slides along its slot. The 2WD and 4WD labels are by the rocker on the right bar
          (<kbd>G</kbd>). The loan quad's pod is the Bruin's without the choke lever, since it is fuel injected. With the lights off the tail lamp is off too.`,
        tip: 'P on the Farm 300: dipped, main beam, off. Its pod\'s yellow and white rockers show which.',
      },
      {
        q: 'How do I switch the Hornet\'s, Adder\'s, old three-wheeler\'s or the tractor\'s lights on and off?',
        a: `Press <kbd>P</kbd> while you ride it. They have a plain switch, not the others' three-way one: on (dipped) or off, and
          they start on. The little rocker on the left bar (the Hornet's just in from the brake lever, the three-wheeler's by the left grip, the tractor's a chrome bat low on its instrument panel, the Adder's the yellow one on its pod) is the switch, and it rocks as you press. With the lights off the tail
          lamp is off too. The pull-start is on <kbd>O</kbd>, not <kbd>P</kbd>, so the two don't clash.`,
        tip: 'P switches the Hornet\'s and Adder\'s lights on and off. Their pull-start is on O.',
      },
      {
        q: 'How do I put the Bruin\'s lights on main beam, or off, and where is its choke?',
        a: `Press <kbd>P</kbd> while you ride it: dipped, main beam, off, dipped again, as on the Farm 300. The grey rocker on the switch pod on the left bar is the lights,
          with HI at the top, LO in the middle and OFF at the bottom, and it moves as you press. The red switch under it is the engine stop and the grey button is
          the starter. The black lever hanging under the pod is the choke (<kbd>Q</kbd> and <kbd>Z</kbd>): it swings towards you as you apply it, and it is always in
          reach on the move. The lamp column to the left of the display shows H for going, R in reverse and P stopped in neutral, and DIFF.LOCK lights when the lock
          is on (<kbd>U</kbd>). With the lights off the tail lamp is off too.`,
        tip: 'P on the Bruin: dipped, main beam, off. The choke is the lever under the left pod.',
      },
      {
        q: 'Do the girls use the lights, indicators, wipers, fuel tap and hazards properly?',
        a: `Mostly. Driving a Yak or a Moorland in the dark, a girl puts the lights on and switches them off again when she has parked (not if she brought it round to light your work). Amy nearly always indicates for a turn; Jess usually forgets. Getting off a quad with a 4WD switch, Amy usually puts it back in 2WD and Jess seldom does. If Amy sees water in a quad's sediment bowl before she rides it, she drains it at the tap. And a girl whose brakes have gone wet from a ford or the crossing says so, then taps the brake as she goes until they dry. In rain, or with the glass misted, a girl driving a Yak, a Moorland or a car puts the wipers on and switches them off when she parks; Amy always does, Jess sometimes forgets until she says the screen is useless. Amy switches a quad off and turns its fuel tap off when she parks, and to reserve when it is nearly dry, saying so, and a tap a girl turned off is put back on when one of them next drives it; Jess leaves the tap alone. Stuck in a bog, tipped, or stopped in the road for a few seconds, a girl puts the hazards on, and off again when she moves off or you come within about 12 m. They only ever switch off what they switched on: wipers, a tap or hazards you set are left as you set them.`,
        tip: 'Amy indicates, drains the tap, turns it off and resets 2WD. Jess usually does not, and forgets the wipers.',
      },
      {
        q: 'Why does a girl put her arm out on the lane?',
        a: `A quad has no indicators, so on the lane (or any tarmac road) a girl riding one gives an arm signal before she turns off it: her left arm straight out for a left turn, her right for a right. She puts it out as the turn comes up and takes it back to the bar a few metres before, so she turns with both hands on. Amy nearly always signals; Jess usually doesn't bother. In the fields there is nobody behind to see, so she doesn't, and on a vehicle with indicators she uses those instead.`,
        tip: 'A quad has no indicators: on the lane a girl signals a turn with her arm out.',
      },
      {
        q: 'How do I use the indicators and hazard lights?',
        a: `In the Yak, either Moorland or the girls' cars with the key on: <kbd>,</kbd> is left, <kbd>.</kbd> is right and <kbd>=</kbd> is the hazards (both sides). There is also a stalk on the left of the steering column that drops down for left and goes up for right, and a red hazard button on the dash that flashes with the hazards. The lamps at the
          front and back of that side flash orange and the relay ticks. The Tor has one green "<- ->" lamp on its dash; the Yak and the Crag have a separate arrow for each side. Press the same key again to switch them off. A left or right
          indicator also cancels itself once you have turned the wheel that way and straightened up, like a real stalk. The hazards stay on until you press <kbd>=</kbd>.`,
        tip: "Comma and full stop are the left and right indicators in the Yak and Moorlands, equals the hazards.",
      },
      {
        q: 'How do I put the wipers on?',
        a: `<kbd>X</kbd> in the girls' cars, your Vauclair, either Moorland or the Yak, with the key on. Each press moves the wiper stalk on a notch,
          through the speeds that vehicle has and back to off: the Griffin, the Crag and your Vauclair have intermittent (a wipe every few seconds), slow
          and fast; the Finch slow and fast; the Tor slow and fast on a toggle switch at the end of its dash; the Yak one speed. You can see the stalk on the
          right of the column lift a notch at a time. Switched off, the blades finish their sweep and park at the bottom of the screen. Turn the key off
          and they stop where they are.`,
        tip: 'X works the wipers in the cars, the Moorlands and the Yak. The key has to be on.',
      },
      {
        q: 'Why is there rain all over the windscreen?',
        a: `Rain lands on the glass and beads up, more of it the faster you drive into it. Drops that join up and get heavy run down the glass, and at
          speed the wind pushes them up it in streaks. Under a roof nothing new lands, and once it stops raining they dry off in a minute or so. The wipers
          only clear what the blades sweep over, so the corners and the top of the glass stay wet, as on the real thing; the Yak's one blade clears the
          driver's side. When one of the girls drives she puts the wipers on to suit the rain (or the mist), and off when she parks, but never touches wipers you put on.`,
      },
      {
        q: 'Why have the windows gone misty?',
        a: `On a cold, wet day the glass of the Tor, the Crag, the Finch, the Griffin and your Vauclair mists up from the inside while people sit in them. The more
          of you there are and the wetter the day, the faster it comes, and it comes thickest at the top and the edges of the screen, with drops running down
          where it is heaviest. A misted screen is hard to see out of. A warm day, or an empty cab, doesn't do it.`,
        tip: 'Cold wet days mist up a cab\'s glass. Warm the engine up, and put the wipers on (X).',
      },
      {
        q: 'How do I clear a misted screen?',
        a: `Warm the engine up. Once it is warm the heater blows from the slots along the foot of the screen, and the mist clears from them upwards in a widening
          fan; the side windows and the back are the last to clear. The wipers (<kbd>X</kbd>) clear whatever the blades sweep over, and the mist comes back after a
          minute or so if the cab is still cold and full. When it is bad and you are driving, one of the girls says so and wipes her side with her sleeve (Amy)
          or draws on it with her finger (Jess), and the drawing shows clear until the rest has fogged over again.`,
      },
      {
        q: 'Do the Yak and Moorlands have a reverse light?',
        a: `Yes. A clear lamp at the back lights up (the Tor has just the one, on the driver's side; the Yak and the Crag have one each side) when you select reverse with the key on: the lever on the Yak's console, or reverse gear in a Moorland.
          Look over your shoulder (<kbd>C</kbd>) or watch someone else back up at dusk to see it.`,
      },
      {
        q: 'How do I put the Moorland\'s handbrake on?',
        a: `<kbd>Space</kbd>, as on any vehicle. The lever between the seats comes up and the red BRAKE lamp on the dash lights; <kbd>Space</kbd> again lets it off.`,
      },
    ],
  },
  {
    id: 'cars',
    title: 'The cars',
    entries: [
      {
        q: 'Whose is the silver car I start in?',
        a: `Yours: the Vauclair 39D, a late-80s three-door diesel in silver-grey with grey cloth seats, a few dents, two bottles of pop in your door pocket and some CDs on the dash.
          Every day starts with you sat in it, just pulled up in the yard beside the garden wall, engine still running and warm, as if you have just driven in.
          It is a car like the girls': key, gears, clutch, fuel, faults, and the farm remembers it from one day to the next. Its doors open and <kbd>T</kbd> lifts its hatch.`,
        tip: 'The silver Vauclair is your own car: every day starts with you sat in it in the yard.',
      },
      {
        q: 'How do I start my car?',
        a: `It is a diesel, so there is no choke. Turn the key (<kbd>K</kbd>) and wait for the glow plug lamp on the dash to go out, then hold <kbd>R</kbd> to crank it. Cold, it may take a
          couple of goes. On a hard frost its diesel can wax and it will barely run until it warms; run it dry and it needs bleeding before it will start again, as the Moorland Crag does.
          If a girl is about, you can ask her to start it for you from her wheel.`,
        tip: 'Your car is a diesel: key on, wait for the glow plug lamp to go out, then crank.',
      },
      {
        q: 'Can the girls drive my car?',
        a: `No: only you drive it. Ask one to and she will tell you it is your car. They will sit in it, though: ask them in from the wheel, they climb in when you stop by them
          with the engine running, and they get in out of the rain. Either will start it for you if you ask.`,
      },
      {
        q: 'Why are the girls sat in their cars when I arrive?',
        a: `They have just driven in too. Each one sits on in her car with the engine running for a bit, up to about a minute, then gets out, usually switching off first. Not always: Amy hardly ever leaves hers running, Jess quite often does.
          You can't get into the driver's seat of a girl's car while she is sat in it.`,
      },
      {
        q: "Why is one of the girls in my car, and her car isn't here?",
        a: `Some days you have given one of them a lift in, and now and then both. She is sat in your car with you when the day starts, and gets out a moment after you do,
          usually with a thank you. Her own car stays at home that day, so it isn't on the farm until tomorrow; nothing happens to it while it is away.`,
        tip: 'Some mornings you have given a girl a lift: her car stays at home that day.',
      },
      {
        q: 'How do I open the Finch\'s hatch?',
        a: `Press <kbd>T</kbd>, stopped, from the driver's seat or standing beside the car, and the hatch lifts up and back on its gas struts onto the boot, with the parcel shelf and the carpet. Press it again to shut it.
          It won't open while the Finch is moving, and swings shut by itself if you drive off with it up. Its doors swing out at the side you get in at.`,
        tip: 'T lifts and shuts the Finch\'s hatch.',
      },
      {
        q: 'How do I open the Griffin\'s hatch?',
        a: `The same way: press <kbd>T</kbd>, stopped, from the driver's seat or standing beside the car, and the hatch lifts up and back on gas struts (on Jess's, with her spoiler, over her bass box).
          Press it again to shut it. It won't open while the Griffin is moving. Its doors swing out at the side you get in at.`,
        tip: 'T lifts and shuts the Griffin\'s hatch too.',
      },
      {
        q: 'Whose are the two cars?',
        a: `The brown Thorne Finch is Amy's: an old hatchback, kept clean, with L plates on until she has passed her driving test. The red Ashby Griffin with the grey wing and the big exhaust is
          Jess's. They park side by side in the yard beside the garden wall, and they are there every day unless she came in with you.`,
        tip: "The Finch is Amy's and the Griffin is Jess's. They park in the yard beside the garden wall.",
      },
      {
        q: 'Can I drive their cars?',
        a: `Yes: look at one and press <kbd>E</kbd> to get in the driver's seat. They drive like the Moorlands: <kbd>K</kbd> for the key, hold <kbd>R</kbd> to start,
          <kbd>Shift</kbd> for the clutch and the number keys for the gears (four in the Finch, five in the Griffin). The Finch has a choke (<kbd>Q</kbd> and <kbd>Z</kbd>) for a cold start;
          the Griffin is fuel injected, so it has none and sorts out a cold start itself. But they are their cars: see below.`,
      },
      {
        q: 'Why is Amy (or Jess) cross that I took her car?',
        a: `If she sees you drive off in it without her, she minds, and it costs you a little with her. Bring it back with something wrong with it, or stuck in the mud, and
          she minds more. Take her with you instead: ask her to get in first (look at her, <kbd>E</kbd>, and pick her car on the wheel), and she is happy to come, though she will tell you what she thinks of your
          driving. Amy hates you going fast in her Finch; Jess hates you dawdling in her Griffin, and neither likes you stalling it.`,
      },
      {
        q: 'Why does the car get stuck on the grass?',
        a: `They are road cars: front-wheel drive, low, and on road tyres. On the tarmac they are quick and easy, but on wet grass they slither, in mud they bog
          down almost at once, and they scrape over bumps a Moorland wouldn't notice. The tractor can pull one out.`,
        tip: 'The girls\' cars are road cars: keep them on the tarmac, especially when it is wet.',
      },
      {
        q: 'Will a car get over the ruts on the farm road?',
        a: `Yes, if you take them steadily. The cars stand as ordinary hatchbacks do, with daylight under their sills: the Finch about 13 cm clear of the road at
          its lowest (its mudflaps), the Griffin and your Vauclair a little more. That clears the farm road's ruts and the ford's edges, but not
          a deep rut in a field, a bank or a log, which they will ground on and stick.`,
        tip: 'The cars clear the farm road\'s ruts, not a field\'s: they ground on banks and deep ruts.',
      },
      {
        q: 'Do the girls drive their cars?',
        a: `Yes, each her own and never the other's. Now and then one takes hers out down the drive to the lane and back, and you can ask her to from the wheel ("Drive it").
          Amy goes carefully. Jess does not. Her friend may climb in with her. They also sit in them out of the rain, like the Moorlands.`,
      },
      {
        q: 'How do I turn the radio on?',
        a: `In either Moorland or one of the cars, press <kbd>I</kbd> with the key on. With it on, a short press of <kbd>I</kbd> changes
          station and holding <kbd>I</kbd> switches it off. <kbd>Shift</kbd>+<kbd>I</kbd> turns it up and <kbd>Alt</kbd>+<kbd>I</kbd> turns it down;
          on a gamepad it is in the ring, on and off only. It goes quiet while the starter turns and when the battery is flat. Outside, you can hear
          one that has been left on from a few metres.`,
        tip: 'Press I in a Moorland or a car, key on, for the radio. A short press changes station, hold it to switch off. Shift+I louder, Alt+I quieter.',
      },
      {
        q: 'What is on the radio?',
        a: `Two stations. Dale FM plays easy listening and pop, with the weather, the farming report, the local news, a phone-in and the traffic between
          the songs. Quarry Rock plays rock, with the gig guide and a competition as well. Every radio tuned to a station plays the same thing at the same
          moment, so if you get out of a car on Dale FM and get into the other, you hear the same song. Jess's Griffin starts on Quarry Rock and
          the rest on Dale FM. The music is all free to use, and credited in ASSETS.md.`,
      },
      {
        q: 'Can I put my own music on the radio?',
        a: `Yes. Put MP3s in <code>public/audio/radio-extra/dale</code> or <code>quarry</code> and run <code>tools/build_radio_music.py --extras-only</code> (see
          the README), or, in the game, open the debug panel (the backtick), pick a Moorland or a car in the Vehicles tab and press "Add music to its radio from a
          folder". The songs you pick are shuffled in with the station's own until you reload.`,
      },
      {
        q: 'Why does the radio crackle and fade?',
        a: `Each set is different, and the old ones sound terrible. The Tor has an old dash radio with a tinny speaker that buzzes when it is loud and picks
          up the engine, so it spits more the harder you rev, and the station drifts in and out. The Crag's is plainer. Amy's Finch has a cassette radio with a
          warble, and Jess's Griffin an aftermarket one, clean and loud with a lot of bass, that holds the station well. Yours is the cassette radio it
          came with, with a faint whine from the engine.`,
      },
      {
        q: 'Why did she turn the radio on, up or off?',
        a: `Jess switches it on and turns it up when she is sat in a vehicle with you, and Amy would rather hear the engine, so she turns it down and
          then off. Neither touches it for a while after you have, so if you turn it back on it stays on for a bit.`,
      },
      {
        q: 'Can I change seats without getting out?',
        a: `Yes, in the Yak, a car, the Tor or the Crag. Stopped, look at a free seat from yours and press <kbd>E</kbd>: "Move to the passenger seat"
          looking across, "Move into the back" looking over your shoulder at the back seats, and "Move over to the wheel" looking at an empty
          driver's seat. Your view slides across and the engine and the handbrake stay as they were (leave the wheel without the handbrake and
          it tells you about <kbd>Space</kbd>, as getting out does). Looking anywhere else, <kbd>E</kbd> gets you out as before. On the move it says
          to stop first. On a quad with a girl on the back, press <kbd>Enter</kbd> at her and pick "You drive": once you've stopped she moves up
          to the controls and you onto the back, the other way round from "Let me drive".`,
      },
      {
        q: 'Can I ride in their cars?',
        a: `Yes. While one of them is driving, look at the car and press <kbd>E</kbd> to get in beside her, or look at its back half and press <kbd>E</kbd> to get in the back. There are
          four seats, two in front and two behind, all with belts (<kbd>;</kbd>). The front seat tips forward to let people into the back, as they are both three-doors.`,
      },
    ],
  },
  {
    id: 'secrets',
    title: 'Secrets',
    intro: 'Things the game never tells you. Each is folded away; open only what you want to know.',
    entries: [
      {
        q: 'What’s under the tarp at the back of the barn?',
        spoiler: true,
        a: `In about one game in five, the rusty quad: an old barn find, not run for years (and there is always the old bike, a second tarp in the middle of the floor). Take the tarp off at the workbench, then do the three or four jobs it needs
          (from draining the varnished fuel to charging the battery: lift it out at the bench, put it on the bench charger with the generator running, and fit it back). It won't catch until every one is done. The tarp is dragged off to the side and left folded on the floor beside it (the same for the old bike's), and the jobs show on the quad: a new tyre is fresh black rubber with none of the old cracks, and on the yellow the mouse nest in its intake goes with the carb clean. Under it the quad is rusting through: bars gone from its racks, rust patches with holes eaten through, cracked plastic, cobwebs in the corners and grey, cracked tyres. Try seeds 7, 8, 12 or 13.`,
      },
      {
        q: 'What is the old bike under the other tarp?',
        spoiler: true,
        a: `Every game there is a second tarp in the middle of the barn floor, over the Ashby Plover 125: a 1949-style rigid-framed single in faded sage green, with a sprung saddle,
          spoked wheels, a long chrome silencer, a kickstart on the right and a Smiths-style speedo in the headlamp. Take the tarp off at the workbench (it is worked on where it
          stands), then do four or five of the seven jobs it needs: drain the varnished fuel, clean the carb, change the plug, clean and gap the points (hold the file, then the feeler
          gauge), free a seized front brake, deal with a flat tyre and free a seized kickstart. It will not catch until all of them are done, and it says what is stopping it when
          you try. It has no battery, so no charger job. It is not for sale.`,
      },
      {
        q: 'How do I start the old bike?',
        spoiler: true,
        a: `The old way, in this order. Fuel tap on (<kbd>F</kbd>) and the key on (<kbd>K</kbd>). If it is cold, tickle the carb with <kbd>Y</kbd>: once or twice, and watch the
          button on top of the carb go down. Pull the spark lever on the left bar back to retarded with <kbd>[</kbd> (hold it; the lever moves and the readout in the Vehicles tab
          follows). Then kick it with <kbd>O</kbd>: hold, then let go, as with a cord. It catches in a few kicks. Once it runs, bring the lever up with <kbd>]</kbd> as the revs
          rise, and take it back before you stop. Use the tickler or the choke (<kbd>Q</kbd>), not both: the two together drown it.`,
      },
      {
        q: 'Why did the old bike kick back at me?',
        spoiler: true,
        a: `You kicked it with the spark lever advanced. Advanced, the spark comes early and fires against the piston as you push it down, and the pedal comes back at your foot
          with a bang. Put the lever right back (<kbd>[</kbd>) first. The nearest girl will have a word. Nothing is hurt, but it is no use kicking and kicking: it will not catch while the
          lever is wrong.`,
      },
      {
        q: 'What does the spark lever do once it is running?',
        spoiler: true,
        a: `It sets when the spark fires, and what it wants rises with the revs: a little advance at tickover, nearly all of it flat out. Too far back (retarded) and the bike has no
          power, runs hot and bangs on the overrun. Too far forward at tickover and it runs rough and loses power. A little wrong costs a little and it only gets bad when the lever is a long way out,
          so it is more a thing to tune by ear than to fuss over. A girl driving it works the lever herself.`,
      },
      {
        q: 'How do I switch the old bike’s lights on and off?',
        spoiler: true,
        a: `<kbd>P</kbd>, from the seat: it works the rocker on the left bar, just inboard of the clutch lever. The lamp starts switched on, but it runs straight off the magneto, so it is dark
          while the engine is stopped, dim and yellow at tickover and white when you rev it, and it flickers if the engine runs rough. Switch it off to save the glow for the barn.`,
      },
      {
        q: 'Why will not the old bike catch after I tickled it a lot?',
        spoiler: true,
        a: `Too many tickles flood it: more than about three presses and the plug is wet. Kick it with the throttle open (hold <kbd>W</kbd> while you kick) to blow it clear,
          or leave it a minute: it drains off by itself. Warm, it wants no tickle at all.`,
      },
      {
        q: 'What happens round the back of the barn?',
        spoiler: true,
        a: `A girl who likes you a lot more than her friend, and hasn't fallen out with anyone, may ask you round the back of the barn. Say yes from her wheel. After twice,
          she asks you to meet her at her favourite quad, and after that she's yours for the game: her favour can't drop, and her friend sulks. The one thing she won't
          forgive is tipping a quad over with her on it.`,
      },
      {
        q: 'Why does each quad behave a bit oddly?',
        spoiler: true,
        a: `Quirks: each quad has one to three. A fuel gauge that reads high or sticks, a temperature needle that never moves, a choke that creeps out a notch or two with the
          shaking (the engine idles a little faster, but still idles), a stiff fuel tap that needs working (press <kbd>F</kbd> a few times), a split seat, a horn that works when it likes, brakes that pull or squeal, or a
          flickering headlight. Nobody fixes them, and a quad keeps its quirks from day to day. Amy's logbook may mention them. A lying fuel gauge is found out by dipping the tank (<kbd>U</kbd> beside the quad).
          On top of those, one vehicle on the farm has a blown bulb in one of its warning lamps: that lamp never lights, so its warning never shows. It stays dark at the bulb check when you turn the key, which is how you spot it.`,
      },
      {
        q: 'Why do all the lamps on the dash light up when I turn the key?',
        a: `That is the bulb check, as on a real dash: for about a second every warning lamp lights, then they go out one at a time. One that stays lit after its turn
          is a real warning (low fuel, say, or oil). One that never lights at all has a blown bulb, and it won't light when its warning is on either, so keep an eye on what it would have told you.`,
        tip: 'Watch the lamps as you turn the key: one that never lights has a blown bulb.',
      },
      {
        q: 'Why is one quad so loud, and why does it pull to one side?',
        spoiler: true,
        a: `On every farm one of the working quads (the ones with a front rack) was bodged by someone before you had it. It has a fat aftermarket exhaust, louder than standard
          and a touch quicker (Amy hates it, Jess thinks it is the best thing on the farm), a light bar on the front rack with a toggle on the bars, and a smaller tyre on one
          back corner that pulls it gently towards that side when you ride with the bars straight. It is the same quad on the same farm every day, and nobody puts it right.`,
      },
      {
        q: 'Why won\'t the light bar come on?',
        spoiler: true,
        a: `Whoever fitted it wired it past the key: it lights only with the key off. Flick its toggle with <kbd>9</kbd> (the spotlamps' key) and turn the key off, and it floods the ground
          in front, which makes it a handy work light but no use for riding. It runs off the battery, so leave it on for long with the engine stopped and the quad won't start.`,
      },
      {
        q: 'I put the jump leads down in the field and now I cannot find them.',
        a: `The jump leads and the oil, coolant and anti-gel bottles stay where you put them down with <kbd>G</kbd>, and the farm remembers where, even overnight. In long grass they sink
          in and you only see them when you are almost on top of them, so walk the spot slowly. On tarmac, in the yard or in the barn they show from a long way off. If one of the
          girls comes across it she may carry it back to where it lives. Amy usually does. Jess might keep it for a bit instead: ask her from her wheel ("Give me the jump leads back") or wait, and she gives in after ten minutes.`,
        tip: 'Put things down on the yard, not in long grass. A girl may bring one back.',
      },
      {
        q: 'Someone has been messing with my quads.',
        spoiler: true,
        a: `Pranks. While you're away, Jess turns off a parked quad's fuel tap or pulls its choke, and Amy hides the jerry can or the toolbox. Hidden things come back after ten
          minutes. The culprit gives herself away when you find out. A girl who likes you best never pranks you.`,
      },
      {
        q: 'Why is there an L plate on Amy’s quad?',
        spoiler: true,
        a: `Jess tapes it there to wind her up. Amy peels it off; Jess puts it back. Coach Amy well enough and she sticks it on the tractor herself, for good.`,
      },
      {
        q: 'Is there anything special about the Hornet and the Adder?',
        spoiler: true,
        a: `The Hornet has a big-bore kit waiting at the workbench (job <kbd>8</kbd>): Jess's dream, about 18% more pull, more heat and much more wear. In about half of games
          the Adder has a weeping coolant hose: watch for a green damp patch under it, and fix it at the bench (job <kbd>7</kbd>) before it boils over. Now and then any radiator
          vehicle has one too, or a stuck thermostat; the coolant bottle on the bottle shelf in the barn tops them up.`
      },
      {
        q: 'Why does Jess call the RB300 Grandad?',
        spoiler: true,
        a: `Early in a game Jess gives every quad a nickname, picked from a short list each time. Amy says she won't use them, and holds out for a while.`,
      },
    ],
  },
  {
    id: 'tinkerers',
    title: 'For tinkerers',
    entries: [
      {
        q: 'Is there a way to see what’s going on under the bonnet?',
        a: `The tuning panel (<kbd>&#96;</kbd>, the key above Tab) shows each vehicle's live state and faults, each girl's mood and skills, and every tunable number,
          with buttons to set things up or put them right, and a small graph of the revs, speed, wheel slip and throttle over the last ten seconds. It releases the mouse but the game keeps running under it; click the game to carry on.`,
      },
      {
        q: "Can I tune the girls' cars?",
        a: `Yes, like any vehicle. Open the tuning panel (<kbd>\`</kbd>), pick the Finch or the Griffin on the Vehicles tab, and every one of its own groups is there: the engine,
          the gearbox, the springs and grip, the sound, the shake. "Their cars" in the Tune tab sets how often the girls take them out, how they drive and how much they mind
          you borrowing them, and "Finch riders" and "Griffin riders" how the girls ride in them.`,
      },
      {
        q: 'Is there a console?',
        a: `Backslash (<kbd>\\</kbd>, the <kbd>#</kbd> key on a UK keyboard) opens a command line. <code>help</code> lists the commands. You can read and set any value
          (<code>vehicle.farm300.temperature 0.4</code>), move things (<code>tp farm300 barn</code>), reset them, change the weather (<code>weather rain</code>), fly
          (<code>fly</code>) and switch the girls' autonomy and speech off.`,
      },
      {
        q: 'How do I measure how the game runs on my computer?',
        a: `Add <code>?report</code> to the game's address (or <code>&amp;report</code> if it already has a <code>?</code>) and load it. It plays a farm of its own, the same every time, and
          never touches your saved farm. Click once it says Ready, then leave the mouse and keys alone for two or three minutes: a card at the top counts through the
          spots round the farm while it stands you at each and times the frames. At the end it shows the report with a button to copy it. Paste it to whoever asked: it says
          how many milliseconds each frame took at each spot, the slowest, what made any long frame long, and what your computer is (its graphics, cores, screen and
          browser), so the game can be made to run well on machines like yours. Load the page again without <code>report</code> to play.`,
        tip: 'Add ?report to the address to measure how the game runs on your computer and copy the result.',
      },
      {
        q: 'Does the game keep a record of how it ran while I played?',
        a: `Yes, in your browser only. After each whole minute of play it notes where you spent most of it (the map's name for the place), whether you were on foot or
          which vehicle, how long its frames took and how many were slow, with what made the slowest ones slow. A minute with the pause card, the tuning panel or the
          console up, or with the game's tab hidden, is left out. It keeps the last 2,000 minutes, about 33 hours, and drops the oldest. Type <code>playlog</code>
          in the console (<kbd>\\</kbd>) to see the last ten, <code>playlog copy</code> to copy the whole record to send, and <code>playlog clear</code> to forget it.
          The tuning panel's Tune tab shows the last minute in its "Frame time" folder. Nothing is sent anywhere.`,
        tip: 'Type playlog in the console to see how the game ran each minute you played, by place.',
      },
      {
        q: 'Why has my farm changed?',
        a: `The farm was laid out again as a bigger one, about 870 by 830 m with a natural outline: six arable fields in stubble, meadows, pasture, the wood's and the pit's fields and
          Home Ground, each with its hedges and gateways, the village across the lane, Back Lane round the north and west, the Moor beyond it, and all of it on the map (<kbd>M</kbd>).
          Everything is in its new place, which is why nothing is where it was. Your vehicles, money, the girls, records, notebook and stories came with you, and so did the farm's
          calendar and its names; only where things were left lying (a quad out in a field, bales, a battery, something lost) was put again, and the game told you so when it loaded.
          If you would rather start from nothing, "Start again" on the start screen deals a new farm.`,
      },
      {
        q: 'Where is the barn, and what is in it?',
        a: `The farmstead is in the middle of the farm, at the head of the drive, and you can use everything within about 80 m of it each day. The barn is one big building,
          26 by 18 m, with one pair of sliding doors in its long south wall facing the yard. Inside, the workbench is on the east wall with its bay in front, the big bay and the pit are
          in the middle nose-in from the doors, the boards, the calendar and the farm desk are on the back wall with some bales to sit on, the thermometer, barometer and forecast are one board
          by the doors and the clock is over the bench. Fluorescent strip lights in every bay of the roof light it from the generator. The bell is by the doors, the fuel tanks by its east end and the generator by its west wall. The yard is concrete, 190 by 98 m. North of the barn is the orchard, where the hens have a proper house and the pig has an ark, each in a fenced run with the feed bin beside them. West of it is the stackyard, with the Dutch barn at its far end and round bales stacked in it. East of the orchard is the
          garden, a lawn behind a stone wall with a gate on the yard side (the house comes later), and the girls park their cars south of it. The muck heap is behind where the cattle shed will be,
          and the machinery shed, the grain store, the cattle shed and the sheep pens have their places kept clear on the yard. Home Ground, the old grass field, is just west of the yard behind a
          post and rail fence (the girls sit on it to watch you ride), with the Home Loop, the cones, the jump and the line-up as they were, and the bonfire in its south-east corner. In the console,
          <code>tp me yard</code>, <code>barn</code>, <code>bench</code>, <code>stackyard</code>, <code>orchard</code>, <code>garden</code>, <code>cars</code>, <code>muckheap</code>, <code>home</code> and
          <code>bonfire</code> take you to each.`,
      },
      {
        q: 'What is in the yard?',
        a: `The yard is old concrete, laid in bays with tarred joints, a few bays patched and cracked, a drain down its middle to a gully by the barn doors, darker polished
          tracks where the quads run in and mud tracked in from each way out. After rain the low spots fill with water (the ground has to have been wet a while). Against the barn's east end wall hang a hose
          reel, a yard brush, a shovel and a bucket, with a coil of blue baler twine on a nail and a pallet leant by them; a stack of pallets and a pile of old tyres stand at the west corner, and nettles
          grow along the wall's foot. Steel field gates, hung open on stone and timber posts, stand at the ways out to Home Ground and the south field. The stackyard has a hardcore floor, square bales
          stacked in the Dutch barn beside the round ones, loose straw and a bale spike. In the yard you can hear the loose tin on the barn roof rattle in the wind, and close to the gear on the barn's end wall a tap dripping into the bucket; the
          rattle goes quiet inside the barn and fades away beyond the concrete. <code>tp me barnwall</code>, <code>homegate</code> and <code>stackbales</code> take you to the wall's gear, the gate and the bales.`,
      },
      {
        q: 'Where is Hollow Wood?',
        a: `The wood is in the north-west corner, about half as big again as before (about 2.8 hectares), with the Hollow Run and the Fern Trail just as they were, laps
          and all, in the middle of it. The gate is in its south side, onto the Wet Meadow; a muddy lead-in bends west inside the hedge from it to the Run, a good deal longer than the old one, and the Fern
          Trail's sign still stands beside it. There is a second gate on the west side for Back Lane, which is not laid yet. The extra ground is more of the same oaks, hazel, holly and fallen
          branches, thorn and bramble along the hedges, and one great old oak in the glade by the pond, much bigger than the rest, so you can see where you are. Beside the gate, in the Wet Meadow, is the woodpile:
          a lean-to against the hedge with an old stack of logs under it, and a chopping block with an axe in it. They are there on every farm; the rounds to split and the stack you build are the tractor's, as
          before. The oaks look lighter once they are more than about 70 m away. In the console, <code>tp me wood</code>, <code>woodpile</code>, <code>veteranoak</code>, <code>fern</code> and <code>hollowrun</code>
          take you to each, and <code>scene hollowwood</code> sets up a look at the gate in daylight.`,
      },
      {
        q: 'Where is the gravel pit?',
        a: `The pit is in the north-east corner, beside the lane, in a field of its own about 165 by 185 m, fenced all round in post and wire (barbed, with a strainer post and
          a strut at every corner, and a post down here and there). It is the same pit as before, the same size and shape on every farm, with its two gravel roads, its plant, pond and heaps, and the
          pit climb up its long wall, still timed on the records board; the flags that mark the climb are planted in the wall, green for the start, blue for the finish and orange between, with START and FINISH on the cloth. There are two gates.
          The one onto the lane is the way the lorries used to come in, and it is shut and chained for good: the gravel road starts at it, but you cannot get through it, and the girls will not try. You
          come in by the farm gate in the west fence, from the stone track, which stands tied open; look at it and press <kbd>E</kbd> to shut it or open it. The girls follow you as far as just inside it and wait
          there, rather than driving down the pit after you. Ride from it round the rim to where the roads fork on the lane side. The fence along the lip is solid now too: it has gaps where the roads come in and where the climb goes over the edge, and nowhere else. In the console, <code>tp me pitgate</code> and <code>pitlane</code> take you to each gate, <code>pitwall</code> to the foot of the climb,
          and <code>scene pitgate</code> sets up a look at the farm gate in daylight.`,
      },
      {
        q: 'Why won\'t the gravel pit\'s gate on the lane open?',
        a: `Because the pit is worked out and the firm that dug it shut it for good. The lane gate is where the lorries came and went: a wide galvanised gate on concrete posts,
          chained and padlocked, with the firm's faded "Works entrance, No tipping" board beside it and a newer "Private land, no access" plate wired to it. Out in front, the old
          bellmouth is breaking up from tarmac into hardcore, its ruts hold puddles after rain, there is a rusty height barrier with reflective bands that show in your lights at night,
          and two concrete blocks have been dumped across the way, with weeds, buddleia and a scrappy hedge full of litter round it all. Behind the fence, the long grassed bank of spoil
          either side of the haul road is how you know the pit is there from the lane. You can't get in this way on foot or on a quad: go round by the stone track to the farm gate in the
          west fence. In the console, <code>tp me pitentrance</code> takes you out to it, and <code>scene pitentrance</code> sets up a look at it in daylight.`,
        tip: 'The pit\'s lane gate is chained for good: you get into the Old Pit by the farm gate off the stone track.',
      },
      {
        q: 'What is the drive?',
        a: `The farm road is a drive: 290 m of old tarmac from the yard straight out to the lane, patched in squares with its edges broken into gravel and a few
          potholes holding water, open to the crops either side (no hedges, just a grass verge, cut short by the lane and longer further in). The cattle grid is at the lane end, so you
          drive in without opening a gate. For stock and horses, which can't cross a grid, there is a shut field gate beside it (press <kbd>E</kbd> at it). The girls' cars
          and the visitors come and go over the grid. The lane is straight at the foot of it. <code>tp me cattlegrid</code> takes you there,
          <code>scene drive</code> sets it up in daylight and <code>lane.bypassGate true</code> opens the field gate.`,
      },
      {
        q: 'Where is the neighbour?',
        a: `She is across the lane from the drive, a little way up from it, so the two gateways don't make a crossroads: a walled yard about 95 by 85 m with her gateway in its west wall, at the
          end of her own short track off the lane, and her farmhouse at the south of it (the old stone one, with its wing, scullery and front garden), her barn at the north-west with its big door facing the yard, and her Moorland, buggy, old tractor, newer loader tractor, quad and trailer parked about. She stands by her
          door until dark as before. She is a dairy farmer: across the yard from her gate is the milking parlour, a long low block building with a row of small high windows, an
          extractor fan in its end and two cow gates, with the collecting yard in front of it where the herd waits, railed in galvanised steel with a backing gate, a hosepipe and a
          channel for the muck. Beside the parlour's end is the little room for the bulk milk tank, its door open so you can see the stainless tank (you can walk in), with the
          pipe stub outside where the milk tanker connects, and the round slurry store with its ladder and its danger board stands by the house (don't climb it). Her fields lie behind it and up the lane, hedged, with her black and white dairy cows out in the two north ones; her north field gate is in the lane's hedge about 160 m north of
          her track, and opens with <kbd>E</kbd>. <code>tp me neighbour</code> stands you just inside her gateway and <code>scene neighbour</code> sets that up in daylight.`,
      },
      {
        q: "What is in the neighbour's yard, besides the dairy?",
        a: `The things a working yard has about it. At her gate a name board on two posts (Low Hollins Dairy Farm) and a pair of milk churns on a stand, with a cat on the wall. Along the barn's
          south wall is the feed passage: a concrete trough of silage, a tub of mineral lick on a pallet, a galvanised water trough with its ball cock, a hose on its hook and a yard tap. Out in the yard stand a steel
          feeder round a bale and two wrapped silage bales with the plastic torn off at the top; by the barn door lean a brush, a shovel and a fork, with a wheelbarrow and a parked scraper blade. West of the barn are the
          pallets, a blue tank on a stand, a bag of lime, tied feed sacks and a stack of tyres, and a hen coop and its run. By her back door there are boots on the step, and by the front a collie's kennel and bowl, with its chain
          lying out; at the far wall is the muck heap with a plank ramp up it. The concrete shows the work: tyre tracks from the gate, hoof prints where the herd goes in, oil under the vehicles, a puddle in the low corner,
          straw blown against the barn door and a drip under the tap. Three of her working vehicles stand about too: her newer tractor, a blue Calder Dene 100 with a front loader and its bucket down, clay caked on its tyres, a dented wing and a little oil weeping from the engine, south of the barn; her farm quad, in worn green with a crate bungeed on its rear rack, a dog's blanket on the seat and dried mud in the footwells, along the collecting yard's fence by the gap the herd comes in through, and a rusty galvanised tipping trailer beside the barn's door, half full of silage-stained straw with a tarp tied over the front, its jockey wheel down and both rear lamps cracked, one taped over. Like her Moorland, buggy and old tractor they are only for show: you cannot drive or borrow them, but you can ride into them. How rusty and how muddy they are, and the colours of the crate, the blanket and the tarp, are different on every farm. The concrete itself is worn: ragged oil and diesel stains with pale halos, a long smear where something was dragged, damp lines running down to a green-black patch at the low corner, curved tyre marks, blade scrapes, hairline cracks between the joints, one paler patched square, a worn smooth path from the gate to the barn door and a rough edge round the rim. After dark a light on a pole and one on the barn's gable glow. The hens, the cat and the dog are only for show: they stay where they are.`,
      },
      {
        q: "What are the console lines for the neighbour's yard sounds?",
        a: `<code>scene dairysound</code> stands you at her gate at 16:00 with every sound of her yard going. <code>dairy</code> says where her milking is and what is going;
          <code>dairy all</code>, or <code>dairy pulse</code> (or vacuum, compressor, radio, wind, moo, hooves, bark, trough, tractor), starts one for a minute whatever the hour.
          Their levels and times are in the Tune tab's "Neighbour dairy".`,
      },
      {
        q: 'What are the things standing by themselves in the fields?',
        a: `Each field has one thing of its own you can see from its gate: a lone oak in North Field, a pair of old gateposts in
          Top Field, a dead elm in Long Piece's hedge, a pond with two willows in Far Field, an old roller in South Field, a lone ash in Hay Meadow, alders along the
          brook in Low Ley, big oaks in Brook Meadow and, in the Wet Meadow, an old stag-headed oak on the pond's west bank with a long low limb out over the water. The rest (the power line, the field barn, the hut and its rock, the trig pillar on the moor) come with their own
          pieces. In the console, <code>tp me to loneoak</code> (or <code>oldgateposts</code>, <code>deadelm</code>, <code>farpond</code>, <code>castroller</code>,
          <code>loneash</code>, <code>brookalders</code>, <code>bigoaks</code>, <code>pollardoak</code>) takes you to each, and <code>scene landmarks</code> sets up the ash in daylight.`,
      },
      {
        q: 'How do I find the name of something in the console?',
        a: `Type a <code>.</code> or a space and every choice for the next word is listed under the line (scroll it if it is long). <kbd>Tab</kbd> fills in what you have started,
          and pressing it again goes through the choices. <kbd>Shift</kbd>+<kbd>Tab</kbd> goes back.`,
      },
      {
        q: 'How do I see what is slowing the game down?',
        a: `Open the tuning panel (the backtick key), go to the Tune tab and open "Frame time" at the top: it shows frames a second, the game's own time on each frame and how much of
          that goes on ten stages, from physics and the vehicles to the girls, the audio, the weather and effects, and finally drawing, with the biggest one named. <code>perf</code> in the
          console says the same in a line.`,
      },
      {
        q: 'Why does the game stop at 60 frames a second?',
        a: `So it runs cool and quiet on a laptop. The physics works in sixtieths of a second anyway, so a faster screen only got extra in-between frames
          for twice the work. It also draws at 1.5 times the screen's points on a Retina screen rather than 2, and the grass and stubble stop about 70 m
          away (the tussocks and bracken on the hill about 75 m), where a stalk is smaller than a pixel. Far off, the village and the neighbour's farm
          are plain boxes with roofs, swapped for the real thing within about 45 m, the hedges are a plain green strip past 150 m, every oak and bush is a lighter one
          past 70 m (a simpler trunk and fewer, bigger leaves), and a vehicle loses its bolts and cables past 60 m and its shadow past 80 m. The sun's shadows are drawn in a square pushed ahead of
          you along the way you look, so little is spent behind you, and a mug, a bolt or anything loose under about a metre across (a toolbox, a jerry can) stops casting past about 20 m. "Graphics" in the tuning panel's Tune tab changes
          all of them: a distance of 0 means none. <code>perf</code> in the console says how hard it is working.`,
        tip: 'A fan-quiet laptop: the game caps itself at 60 fps. "Graphics" in the tuning panel lifts it.',
      },
    ],
  },
];

// A note for every vehicle, keyed by spec id (QUAD_SPECS, EXTRA_SPECS and the tractor, Yak and Moorland specs). The facts strip
// (engine, gearbox, tank, reverse) is generated from the spec; this is what a spec can't say.
export const VEHICLE_NOTES = {
  farm300: {
    blurb: 'The Kestrel Farm 300, a 1990s-style farm quad: soft, steady and the smoothest of the lot, with a low warm idle, black wing flares, racks with tie-down hooks front and back, a pillion seat and a tow hitch on the back.',
    tips: ['Starts every game in 2WD: G for 4WD.', 'Reverse wants the bars turned as you press B.', 'Has an OIL lamp on its little dash.'],
  },
  bruin: {
    blurb: 'The Tamura Bruin 660, a big farm quad: idles fast and keen, revs harder and higher, and has an LCD dash with a speed readout and fuel and temperature warnings, a steel bumper, flat racks and a switch pod on the left bar.',
    tips: ['Floods if you leave the choke on once it’s warming, so ease it off early.', 'U is the diff lock, which pulls hardest in the mud.'],
  },
  hornet: {
    blurb: 'The Tamura Hornet 200, a two-stroke sport quad: the wheels are the edge of it, the plastics are small and the engine is out in the open. Weak low down, then comes on hard around 6,000 rpm and revs past 10,000, trailing blue smoke.',
    tips: ['Loads up its plug if left idling: blip the throttle.', 'Pre-mix only.', 'Room for one on a slim pad at the back.', 'The choke knob and the fuel tap are on the left of the carb: stop to reach the choke.', 'Only a key on the bars: no lamps, no gauges.', 'P is a plain lights switch (the left bar); the pull-start is O.'],
  },
  rb300: {
    blurb: 'The Ridgeback RB300, the workhorse: older, heavier and slower, with a big lazy four-stroke that idles low and lumpy and pulls hard low down.',
    tips: ['Has the winch: E at the hook to take it.', 'Takes an age to warm up and wants plenty of choke.', 'The choke slides on the switch housing on the left bar.', 'Always four-wheel drive.'],
  },
  adder: {
    blurb: 'The Viper Adder 250, a two-stroke race quad: a triangle of a quad on a blue frame with big flat side panels and a wide duck-tail, lighter and lower than the Hornet. It revs to 11,500 and smokes like a chimney.',
    tips: ['Single race seat: nobody on the back.', 'Water-cooled, so it stays cooler, unless the hose is weeping.', 'The pod on the left bar has the lights rocker (P), the choke lever and the kill switch.', 'The pull-start is on O.'],
  },
  asp: {
    blurb: 'The Viper Asp 50, a 50cc kids’ quad, two thirds the size of the others and bulky for it, in faded pink with a blue seat. Jess insists on riding it anyway.',
    tips: ['One seat, no reverse.', 'Pull-start (O) as well as the key.', 'No lights at all: the key, the choke knob on the carb and the fuel tap are all it has.'],
  },
  tz65: {
    blurb: 'The Tamura TZ 65, a sun-faded blue small motocross bike with gold forks, a high front fender and a silver silencer. Two wheels, one seat, and it leans into corners like a proper bike.',
    tips: ['Lean it to turn it.', 'Grab the brake mid-corner and the front tucks.', 'T picks it up when it goes down.', 'Cord only: the choke knob and the fuel tap are by the carb.'],
  },
  shepherd: {
    blurb: 'The Ridgeback Shepherd 200, a faded blue hill-farm trail bike: tall and narrow, long forks, a long flat seat for two, steel racks front and back with a bit of baler twine on one, hand guards and an upswept silencer. The first bike with room on the back.',
    tips: ['Lean it to turn it, and with someone on the back it leans a little slower.', 'A clutch (Shift) and a four-speed box.', 'The key starts it, or kick it over (O).', 'The choke plunger and the fuel tap are by the carb.', 'P switches the lamp on and off.'],
  },
  clipper: {
    blurb: 'The Ridgeback Clipper 12, a faded green ride-on mower: small wheels in front and fat turf tyres behind, a bonnet with a grille and a round lamp, a moulded seat with a back, a cutting deck underneath with grass caked under it and a box on the back. Slow and simple.',
    tips: ['One seat, no reverse, and it is slow: about 7 mph flat out.', 'Key start, or pull the cord on the right of the bonnet (O) when the battery is flat.', 'T engages the blade (the lever by the seat, and the amber BLADE lamp on the dash). It only cuts with the engine running and the mower moving forward, and it loads the engine in long grass.', 'Mowing a lawn is a job on the chalkboard: stripes appear in the grass and grow back over a few days.', 'Do not mow gravel or concrete with the blade engaged: it throws grit and dulls the blade.'],
  },
  t185: {
    blurb: 'The neighbour’s worn-out old Kestrel T185 three-wheeler: one front wheel on chrome forks, two fat tyres, a wide red rear body, a long flat seat and a rectangular headlamp.',
    tips: ['Pull-start only.', 'Tips over in a fast tight turn.', 'Lumpy and smoky at idle, and hard to start.', 'The choke knob and the fuel tap are by the carb.'],
  },
  plover: {
    blurb: 'The Ashby Plover 125, an old green rigid-framed single that stands under a tarp at the back of the barn: sprung saddle, spoked wheels, a long chrome silencer and a kickstart, with a Smiths-style speedo in the headlamp.',
    tips: ['Under a tarp until you take it off at the bench.', 'Starts the old way: tickle the carb, set the advance-retard lever, kick it.', 'A clutch and a three-speed foot-change gearbox.'],
  },
  ursa: {
    blurb: 'The dealer’s loan quad, a silver Tamura Ursa 450: fuel injected, starts on the button, idles smooth and quiet, and has almost no wear.',
    tips: ['Fuel injected: no choke and no fuel tap, even on a frosty morning.', 'Full tank and a bit more power than the old farm quads.', 'The dealer’s sticker is on the left rear fender.'],
  },
  hartley: {
    blurb: 'An old red-and-grey Hartley 35 on red diesel: heavy, slow and strong, with three gears, a hand throttle and a lot of hours.',
    tips: ['Wait for the GLOW lamp before cranking.', 'T swings the back door out.', 'The stop knob (O) stops it, not the key.', 'P switches its lights; the tail lamps follow and brighten on the brake.', 'Pulls the bale trailer and the tow chain.'],
  },
  yak: {
    blurb: 'A dark green Ridgeback Yak 4010, a side-by-side on red diesel: a bench seat with proper buckled belts, a roll cage with door nets and a tipping bed.',
    tips: ['Reverse is the dash lever: B when stopped.', 'T tips the bed.', 'Belts: ; clicks the buckle. The door nets swing out when it is stopped.', 'The key stops it, unlike the tractor.'],
  },
  tor: {
    blurb: 'The Moorland Tor, an old 88-inch pick-up in Bronze Green with a white roof: a 2.25 litre petrol four with a lot of miles on it, doors that swing open and a drop tailgate.',
    tips: ['First and second crunch on the move: nearly stop first.', 'A starting handle for a flat battery.', 'T drops the tailgate.', '] and [ work the hand throttle.'],
  },
  crag: {
    blurb: 'The Moorland Crag, an early-90s station wagon in Atlantic Blue with a white roof: a rattly 2.5 litre turbo diesel, a back door that swings out on T with the spare on it, and a moulded dash with a radio.',
    tips: ['Wait for the GLOW lamp before cranking.', 'Every gear has synchromesh: no crunching.', 'The belt lamp flashes and it bongs until you do your belt up.', 'Listen for the turbo whistling as it pulls, and chattering when you lift off.'],
  },
  finch: {
    blurb: "Amy's car, the Thorne Finch: a late-70s hatchback in 70s brown with a brown vinyl and check cloth inside, a 1.1 with a choke and four gears, clean, careful and on L plates. Its doors swing open and its hatch lifts on T. It lives on the tarmac by the Dutch barn.",
    tips: ['A cold start wants the choke (Q).', 'T lifts the hatch.', 'Front-wheel drive on road tyres: stay on the road and the yard if it is wet.', 'Take it without Amy and she will not be pleased.'],
  },
  griffin: {
    blurb: "Jess's car, the Ashby Griffin: a 1990s hatchback, red gone pink on the roof and bonnet, a grey primer wing, a wheel trim missing and a big exhaust. A 1.2 with fuel injection and five gears that sounds much faster than it is. Its doors swing open and its hatch lifts on T.",
    tips: ['T lifts the hatch.', 'No choke: the injection sorts out a cold start itself.', 'There is rarely much petrol in it.', 'Jess minds less if you borrow it, as long as you do not dawdle.'],
  },
  vauclair: {
    blurb: "Your own car, the Vauclair 39D: a late-80s three-door in silver-grey with grey cloth inside, a 1.9 diesel and five gears. A few dents, two bottles of pop in your door pocket and some CDs on the dash. You arrive in it every morning, parked up by the Dutch barn with the engine still running. Its doors swing open and its hatch lifts on T.",
    tips: ['Wait for the glow plug lamp to go out before you crank it.', 'Diesel, so it waxes on a hard frost and needs bleeding if you run it dry.', 'T lifts the hatch.', 'Only you drive it. The girls will sit in it, and either will start it for you.'],
  },
};

// A note for each girl, keyed by character id (characters.js).
export const GIRL_NOTES = {
  amy: {
    blurb: 'Blonde, the taller of the two, in a polo the colour of her favourite quad, usually done right up. Careful, kind with an edge, and the one who knows what she’s doing with an engine.',
    traits: ['Checks the oil and walks round a quad before she rides it.', 'Won’t ride a quad she knows is faulty.', 'Hates two-stroke smoke.',
      'Keeps a true logbook of every fault on the bench.', 'Corners better than Jess.'],
  },
  jess: {
    blurb: 'Black hair, shorter and curvier than Amy, in a polo the colour of her favourite quad, often with a few buttons undone. Cheeky, competitive and braver behind the bars, and gets bored sooner.',
    traits: ['Takes quads off on her own, and yours if you leave it running.', 'Names the quads.', 'Loves the smoke, the noise and the mud.',
      'Better in mud than Amy, and never checks the oil.', 'Blames the quad.'],
  },
};

/** Every tip in the hand-written answers, for the start screen. */
export function faqTips(sections = FAQ_SECTIONS) {
  return sections.flatMap((s) => s.entries.filter((e) => e.tip && !e.spoiler).map((e) => e.tip));
}
