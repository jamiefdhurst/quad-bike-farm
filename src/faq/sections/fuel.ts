// The FAQ's "Fuel and oil" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an
// answer.

export const FUEL = {
  id: 'fuel',
  title: 'Fuel and oil',
  entries: [
    {
      q: 'How do I refuel?',
      a: `Find a jerry can (the map shows them), pick it up with <kbd>E</kbd>, look at the vehicle and hold <kbd>E</kbd> to pour. Refill the
          can by holding <kbd>E</kbd> at the green petrol tank. <kbd>G</kbd> puts it down; you can't ride holding it.`,
    },
    {
      q: 'What is all that on the fuel tanks?',
      a: `Both tanks by the barn are bunded: a steel skin round the tank itself, so a leak stays inside, standing on a concrete slab with a lip
          round it for the same reason. The dial on top is the contents gauge, and beside it are the filler cap and the vent pipe. The cabinet on the
          end holds the pump (its door stands open, the padlock hung on its staple) and the meter on its face counts the litres drawn. The nozzle hangs in
          its holster on the cabinet's end with the hose over a hook. You don't lift it: hold <kbd>E</kbd> at the tank with a jerry can and it fills.
          The yellow bin by each slab is the spill kit.`,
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
};
