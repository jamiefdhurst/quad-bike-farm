// The FAQ's "Starting an engine" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an
// answer.

export const STARTING = {
  id: 'starting',
  title: 'Starting an engine',
  entries: [
    {
      q: 'How do I start a cold quad?',
      a: `<ol>
          <li>Get on with <kbd>Space</kbd> (or work it from beside it: the same keys work stood at a quad).</li>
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
      a: `Look at the left bar. On the Farm 300 and the RB300 it is a ridged black slider at the foot of the switch housing, by the CHOKE label: <kbd>Q</kbd>
          slides it out and <kbd>Z</kbd> eases it back. The Bruin's is a lever hanging under its switch housing. The Hornet's is not on the
          bars at all: it is a black knob with the choke symbol on the left of the carb, down in the open engine bay, so you have to be all but stopped to
          reach it, and it takes a hand off the bars. The fuel tap is beside it, on a silver plate under the left of the tank. The Adder's is a tall lever on a clamp of its own inboard of the switches on the left bar, always in reach. The kids' quad's, the mini moto's and the old three-wheeler's are a knob on the left of the carb like the yellow's, with the fuel tap beside it, and their knobs come well out of the barrel when they are on. The others have a knob or a lever of their own,
          so stand at the quad and watch what moves when you hold <kbd>Q</kbd>. The loan quad and Jess's Griffin have none: they are fuel injected and sort out a cold start themselves, and the loan quad has no fuel tap either.`,
    },
    {
      q: 'How do I read the Farm 300’s dials?',
      a: `The grey cover between the bars has three lamps, REVERSE (red), NEUTRAL (green) and OIL (red), and the key. The speedo is a round dial of its own
          on a stalk ahead of the bars, so it stays put as you steer: miles an hour up to 70, with the odometer in the upper window and the engine's hours
          in the lower one. It has no rev counter, fuel gauge or temperature gauge, as the real ones of its age didn't.`,
    },
    {
      q: 'How do I read the RB300’s speedo?',
      a: `It is a round dial on a bracket over the bars. The white figures round the edge are miles an hour, up to 40; the blue ring inside is
          kilometres an hour. The window at the top is the odometer, and the black panel between the bars has the key, the knob you turn for
          reverse, which turns by itself as you change, and two square lamps, NEUTRAL (green) and REVERSE (red). It has no rev counter, fuel gauge or temperature gauge.`,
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
          on the vehicle then puts it in. Get off it switched off near the barn and you hang the key back yourself, except in the bench's bays; anywhere
          else it stays in the ignition, where you left it. The girls take a key off the board themselves when they drive.`,
      tip: 'No key? The farm vehicles\' keys hang on the key board inside the barn doors: E at it takes one.',
    },
    {
      q: 'Why is the key still in the quad I left by the bench?',
      a: `A vehicle you leave in either of the bench's bays is there to be worked on, so its key stays in it for as long as it stands there, through any
          job at the bench. The same goes for one in the yard: put the toolbox down open by it and its key is back in, even near the barn, so you can try
          what you mended without fetching it. Get off anywhere else near the barn with no work on it and you hang the key back as usual.`,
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
      tip: 'A slow, groaning starter means the battery is going. Stop cranking and try the jump leads, a pull-start or a kickstart.',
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
      a: `Four ways out. The booster pack from the workbench (hold <kbd>E</kbd> at the vehicle) is the quickest. The kids' quad and the old three-wheeler have a pull-start, the Hornet, the Adder and the Shepherd have a kickstart as well as their key, and the mini moto has a kickstart and nothing else: with the ignition on, hold <kbd>O</kbd>
          for about half a second to a second and let go to yank or kick (too short is weak, too long is botched). Or fetch the jump leads from the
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
};
