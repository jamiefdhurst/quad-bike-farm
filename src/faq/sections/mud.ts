// The FAQ's "Mud, weather and the ground" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to
// write an answer.

export const MUD = {
  id: 'mud',
  title: 'Mud, weather and the ground',
  entries: [
    {
      q: 'Why does the yard never muddy my tyres?',
      a: `The yard is a concrete slab, hard standing like the roads: it grips like tarmac, never wears into ruts and puts no mud on a tyre. Mud you
          bring in from the fields sheds off on it after a short way, as on the drive. It is laid almost flat on a shelf in the land, falling gently
          along its drain to the gully by the barn, with grass banks up and down to the land round it, and the drive comes up to it on a gentle ramp.`,
    },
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
      q: 'Why do the ruts on the track look different on another farm?',
      a: `Each farm has its own ruts worn into the Home Loop, the green lane and the grass track round the boundary. They wander a little across the track,
          the wheels run closer together in places (a quad's) and wider in others (the tractor's), they are deep and dark in some stretches and shallow in
          others, one wheel runs on dry grass now and then, and here and there someone else's line cuts across them. They belong to the farm, so they
          are the same every time you load it, and a new farm has different ones. The ruts your own tyres leave behind you are on top of them, and fade.`,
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
      a: `On the hooks on the barn's west wall, at the doors' end: yours (red), your goggles, and the girls' own helmets when they are not wearing them.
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
          Jess crouches by the cord's handle and yanks it, out and up, as many times as it takes; one with a kickstart (the Hornet, the Adder, the Shepherd, the mini moto) she stands beside and kicks with her right foot. Riding a manual, her left toe goes to the gear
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
      a: `Look at the clock on the barn wall, over the vice end of the workbench, or the clock on a dash that has one. Each game starts at its own
          time, some in the morning and some in the afternoon, and the day runs on about twelve times faster than real time, so a morning
          start reaches dusk in about forty minutes and an afternoon one in ten or so. On the barn's front wall, just inside the doors,
          are a thermometer and a barometer (the barometer drops before rain comes on) and, hung under them, the forecast board.`,
      tip: 'The clock on the barn wall tells you how long until dark; the barometer by the doors drops before rain.',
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
      a: `It hangs in the barn just inside the doors, on the same wall as them, under the thermometer and the barometer. It has three chalk pictures, for the morning,
          the afternoon and the evening, with the part of the day it is now boxed and the ones gone by faded. Plan the jobs round it: do the
          muck before the rain it shows, or wait for the sun it promises. Amy reads it and tells you what it says; Jess hardly looks.`,
      tip: 'The forecast board inside the barn doors shows morning, afternoon and evening. Plan the jobs round it.',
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
          the jumper rack and the helmets, a vehicle in the bays or over the pit, and you. With the generator off the lights go out and so do their shadows.`,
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
          the Yak or the tractor, from behind the front rack on the Bruin and from the top opening in the Adder's nose, never from the cab. An air-cooled quad's engine is under the seat, so it steams from there. Near the top it boils over, at about 122 °C with the radiator full, spitting out most of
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
};
