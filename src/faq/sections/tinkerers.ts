// The FAQ's "For tinkerers" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an
// answer.

export const TINKERERS = {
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
          in the middle nose-in from the doors, the boards, the calendar and the farm desk are on the back wall with some bales to sit on a step out from it (a girl climbs on from behind, so each has room round it), the thermometer, barometer and forecast are one board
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
          tracks where the quads run in and mud tracked in from each way out. After rain the low spots fill with water (the ground has to have been wet a while). Against the barn's east end wall hangs a green hose
          reel with the hose wound on in turns and its end lying out on the concrete to the nozzle, with a dented galvanised bucket beside it, a yard broom and a square
          shovel leant on the wall, a hank of blue baler twine on a nail and a pallet leant by them; a stack of pallets and a pile of old tyres stand at the west corner, and nettles
          grow along the wall's foot. Steel field gates hang on stone and timber posts at the yard's three ways out (Home Ground, the hay field and the stone track north), tied back open to a stake with a loop of blue baler twine; look at one on foot and press <kbd>E</kbd> to shut it, and again to open it. The girls leave them open. The stackyard has a hardcore floor, square bales
          stacked in the Dutch barn beside the round ones, loose straw and a spare of the tractor's bale spike parked on its stand. In the yard you can hear a loose sheet of tin on the barn roof knock in the gusts (never in still air), and close to the gear on the barn's end wall a tap dripping into the bucket; the
          rattle goes quiet inside the barn and fades away beyond the concrete. <code>tp me barnwall</code>, <code>homegate</code> and <code>stackbales</code> take you to the wall's gear, the gate and the bales.`,
    },
    {
      q: 'Where is Hollow Wood?',
      a: `The wood is in the north-west corner, about half as big again as before (about 2.8 hectares), with the Hollow Run and the Fern Trail just as they were, laps
          and all, in the middle of it. The gate is in its south side, onto the Wet Meadow; a muddy lead-in bends west inside the hedge from it to the Run, a good deal longer than the old one, and the Fern
          Trail's sign still stands beside it. There is a second gate on the west side for Back Lane, which is not laid yet. The extra ground is more of the same oaks, with ash and birch among them since (#848), hazel, holly and fallen
          branches, thorn and bramble along the hedges, and one great old oak in the glade by the pond, much bigger than the rest, so you can see where you are. Beside the gate, in the Wet Meadow, is the woodpile:
          a lean-to against the hedge with an old stack of logs under it, and a chopping block with an axe in it. They are there on every farm; the rounds to split and the stack you build are the tractor's, as
          before. The oaks look lighter once they are more than about 70 m away, and the ash, birch, hazel and holly beyond about 60 m. In the console, <code>tp me wood</code>, <code>woodpile</code>, <code>veteranoak</code>, <code>fern</code> and <code>hollowrun</code>
          take you to each, and <code>scene hollowwood</code> sets up a look at the gate in daylight.`,
    },
    {
      q: 'Where is the gravel pit?',
      a: `The pit is in the north-east corner, beside the lane, in a field of its own about 165 by 185 m, fenced all round in post and wire (barbed, with a strainer post and
          a strut at every corner, and a post down here and there). It is the same pit as before, the same size and shape on every farm, with its two gravel roads, its plant, pond and heaps, and the
          pit climb up its long wall, still timed on the records board; the flags that mark the climb are planted in the wall, green for the start, blue for the finish and orange between, with START and FINISH on the cloth. It is a ramp as wide as its flags: a flat run-up across the floor, a foot that steepens gradually, then a steady steep face to the lip. Take a run at it, as from a standstill at the foot it is a struggle. There are two gates.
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
          and two concrete blocks have been dumped across the way, with weeds, buddleia and a scrappy hedge round it all, with torn carrier bags and crisp packets caught in it and cans and a bottle in the grass. Behind the fence, the long grassed bank of spoil
          either side of the haul road is how you know the pit is there from the lane. You can't get in this way on foot or on a quad: go round by the stone track to the farm gate in the
          west fence. In the console, <code>tp me pitentrance</code> takes you out to it, and <code>scene pitentrance</code> sets up a look at it in daylight.`,
      tip: 'The pit\'s lane gate is chained for good: you get into the Old Pit by the farm gate off the stone track.',
    },
    {
      q: 'What is the drive?',
      a: `The farm road is a drive: 290 m of old tarmac from the yard straight out to the lane, its chippings showing in a worn binder, patched by hand in
          repairs a little off square with their seams sealed in tar, its edges broken into gravel, mud and straw carried out of the field gateways, and a few
          potholes holding dark rainwater, newer and darker tarmac filled into some of them by hand. It is open to the crops either side (no hedges, just a grass verge, cut short by the lane and longer further in). The cattle grid is at the lane end, so you
          drive in without opening a gate, past the warning sign on the left as you turn in: the standard red triangle with the words
          "Cattle grid" in it and no plate, as on any British road. For stock and horses, which can't cross a grid, there is a shut field gate beside it (press <kbd>E</kbd> at it). The girls' cars
          and the visitors come and go over the grid. The lane is straight at the foot of it. <code>tp me cattlegrid</code> takes you there,
          <code>scene drive</code> sets it up in daylight and <code>lane.bypassGate true</code> opens the field gate.`,
    },
    {
      q: 'Where is the neighbour?',
      a: `She is across the lane from the drive, a little way up from it, so the two gateways don't make a crossroads: a walled yard about 95 by 85 m with her gateway in its west wall, at the
          end of her own short track off the lane, and her farmhouse at the south of it (the old stone one, with its wing, scullery and front garden), her barn at the north-west with its big door facing the yard, and her Moorland, buggy, old tractor, newer loader tractor, quad and trailer parked about. She stands by her
          door until dark as before. She is a dairy farmer: across the yard from her gate is the milking parlour, a long low building of stained block under fibre-cement, with a row of small high windows set into its walls, an
          extractor fan in its end, a steel door and two cow gates you can see in through (the pit sunk down the middle between the cows' standings and their rails, the milking clusters hung along it, dim
          inside), its roller shutter half up, and two floodlights on its walls that light her yard after dark, with the collecting yard in front of it where the herd waits, railed in galvanised steel with a backing gate, a hosepipe and a
          channel for the muck. Beside the parlour's end is the little room for the bulk milk tank, its door open so you can see the stainless tank (you can walk in), with the
          pipe stub outside where the milk tanker connects, and the round slurry store stands by the house, its concrete panels all weathered differently, with a hooped ladder up it, a yellow danger sign on its wall and a pipe with a valve for loading it (don't climb it). Her fields lie behind it and up the lane, hedged, with her black and white dairy cows out in the two north ones; her two field gates in the lane's hedge, about 90 and 160 m north of
          her track, open with <kbd>E</kbd> (<code>lane.herGates true</code> opens all three on the lane). <code>tp me neighbour</code> stands you just inside her gateway and <code>scene neighbour</code> sets that up in daylight.`,
    },
    {
      q: "What is in the neighbour's yard, besides the dairy?",
      a: `The things a working yard has about it. At her gate her name board on the wall facing the lane (Low Hollins), her own green letter box on the gatepost and a pair of milk churns on a stand, with a cat on the wall. Along the barn's
          south wall is the feed passage: a concrete trough of silage, a tub of mineral lick on a pallet, a galvanised water trough with its ball cock, a hose on its hook and a yard tap. Out in the yard stand a steel
          feeder round a bale and two wrapped silage bales with the plastic torn off at the top; by the barn door lean a brush, a shovel and a fork, with a wheelbarrow and a parked scraper blade. West of the barn are the
          pallets, a blue tank on a stand, a bag of lime, tied feed sacks and a stack of tyres, and a hen coop and its run. By her back door there are boots on the step, and by the front a collie's kennel and bowl, with its chain
          lying out; at the far wall is the muck heap with a plank ramp up it. The concrete shows the work: tyre tracks from the gate, hoof prints where the herd goes in, oil under the vehicles, a puddle in the low corner,
          straw blown against the barn door and a drip under the tap. Three of her working vehicles stand about too: her newer tractor, a blue Calder Dene 100 with a front loader and its bucket down, clay caked on its tyres, a dented wing and a little oil weeping from the engine, south of the barn; her farm quad, in worn green with a crate bungeed on its rear rack, a dog's blanket on the seat and dried mud in the footwells, along the collecting yard's fence by the gap the herd comes in through, and a rusty galvanised tipping trailer beside the barn's door, half full of silage-stained straw with a tarp tied over the front, its jockey wheel down and both rear lamps cracked, one taped over. Like her Moorland, buggy and old tractor they are only for show: you cannot drive or borrow them, but you can ride into them. How rusty and how muddy they are, and the colours of the crate, the blanket and the tarp, are different on every farm. The concrete itself is worn: ragged oil and diesel stains with pale halos, a long smear where something was dragged, damp lines running down to a green-black patch at the low corner, curved tyre marks, blade scrapes, hairline cracks between the joints, one paler patched square, a worn smooth path from the gate to the barn door and a rough edge round the rim. After dark the two floodlights on the parlour light her yard and the one on the barn's gable glows. The hens, the cat and the dog are only for show: they stay where they are.`,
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
          Top Field, a dead elm in Long Piece's hedge, a pond with two alders in Far Field, an old roller in South Field, a lone ash in Hay Meadow, alders along the
          brook in Low Ley, big oaks in Brook Meadow and, in the Wet Meadow, an old stag-headed oak on the pond's west bank with a long low limb out over the water.
          The trees' crowns are their own leaves on twigs: clumps of the oaks' lobed ones out over a dome, the ash's long leaves with bunches of keys, and the
          alders' round notched ones with their little cones. They lean in the wind with the farm's other oaks, and turn in autumn: the oaks
          orange-brown, the ash pale yellow, and the alders hardly at all, as alders drop their leaves green. The rest (the power line, the field barn, the hut and its rock, the trig pillar on the moor) come with their own
          pieces. In the console, <code>tp me to loneoak</code> (or <code>oldgateposts</code>, <code>deadelm</code>, <code>farpond</code>, <code>castroller</code>,
          <code>loneash</code>, <code>brookalders</code>, <code>bigoaks</code>, <code>pollardoak</code>) takes you to each, and <code>scene landmarks</code> sets up the ash in daylight.`,
    },
    {
      q: 'How do I find the name of something in the console?',
      a: `Type a <code>.</code> or a space and every choice for the next word is listed under the line (scroll it if it is long). <kbd>Tab</kbd> fills in what you have started,
          and pressing it again goes through the choices. <kbd>Shift</kbd>+<kbd>Tab</kbd> goes back.`,
    },
    {
      q: 'On a job by hand, how do I find out why I can\'t aim at a part?',
      a: `Each part has an unseen target on it, and what you look at is chosen from those. In the console, <code>byhand targets</code> says for each part of the job on
          whether a look from a place you could stand reaches it, and where not, what the look lands on instead: the vehicle, another part by name, or nothing.
          <code>byhand flash</code> draws each of the job's targets in turn for a second, red where a look can't reach it, its name under the crosshair, and
          <code>byhand flash off</code> stops it. <code>byhand aim plugCap</code> turns you to a part and says what that look picks. With the toolbox standing open by a
          vehicle and no job on, the three work on the parts the box offers. How far off a part a look can be and still take it is "coneDegrees" in the Tune tab's
          "Jobs by hand" and "Toolbox in the yard" (6 degrees), and how far off the step's part glows from is "glowFrom" (8 m).`,
    },
    {
      q: 'How do I see what is slowing the game down?',
      a: `Open the tuning panel (the backtick key), go to the Tune tab and open "Frame time" at the top: it shows frames a second, the game's own time on each frame and how much of
          that goes on ten stages, from physics and the vehicles to the girls, the audio, the weather and effects, and finally drawing, with the biggest one named. <code>perf</code> in the
          console says the same in a line.`,
    },
    {
      q: 'Does everything on the farm work itself out every frame?',
      a: `No. What you see move, and anything that answers a key, is worked out every frame; what the girls notice, decide and say, and slow things like mud drying, run about
          ten or two times a second, sharing a fixed slice of each frame (1.5 ms to start, "featureSliceMs" in the Tune tab's Graphics). When the farm is busy they run a little
          less often rather than the frame taking longer. The "Frame time" folder shows how many run at each rate and how often each really ran in the last second.`,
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
};
