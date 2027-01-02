// The FAQ's "Riding and driving" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an
// answer.

export const RIDING = {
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
          a 4WD lever and a diff lock too. The RB300 and the loan quad are always four-wheel drive, so neither has a switch or a lock for it; the Hornet and Adder are rear-wheel drive only.`,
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
      a: `The farm has its own ways round. The stone track leaves the yard two ways: north, through the gateway into Top Field (by default: each farm deals its own names for its fields, so yours may differ from these answers, and the farm map, <kbd>M</kbd>, writes them on) and along the hedge to the farm gate of the Old Pit, and south, down Hay Meadow beside the sheep field, over the farm bridge at the head of the river and on into Brook Meadow. It is a hardcore of crushed grey and buff limestone: two smoother, darker wheel lines, a crown of looser stone with grass up it, ragged grassy edges with loose stones and lumps along them, potholes in the wheel lines holding water that ices over with the puddles on a frosty morning, tractor mud carried onto it at its field gateways and a drainage grip cut across it here and there; it is gravel under the tyres, with a little less grip than grass and more than the pit's, and it never wears into mud. The farm bridge is a sleeper deck on stone abutments with steel tube rails and a "Weak bridge" plate: it is solid, so ride across it. The boundary track is a grass track round the inside of the farm, about 14 m in from the hedge, with a gateway wherever it goes through a hedge, and it is never steeper than 20 degrees. It goes round the outside of the Old Pit's fence. On Hill Pasture it leaves the boundary, because the banks on the hill's west side are far too steep for a track: it comes down the gentle east end of the hill, beside the cones of the climb, and runs west along the foot to the green lane's ford, where it crosses the stream and goes up the lane, so the west side of the hill and the west half of its top have no track. It crosses the east brook in Low Ley by a ford of its own, a shallow raised bed with a worn landing down each bank, which you wade. It is two bare wheel lines in the grass, ragged and uneven as wheels wear them and barest where the ground is wet or steep, and it ruts up in the wet like the green lane does. Inside each arable field there is a 6 m headland of grass where the crop never grows, which you can ride. The girls take the tracks when they can. \`tp me to stonetrack\`, \`farmbridge\`, \`boundarytrack\`, \`brookford\` or \`headland\` takes you there.`,
      tip: 'The stone track runs north to the pit and south over the farm bridge; a grass track rings the farm.',
    },
    {
      q: 'How do I get over the east brook on the boundary track?',
      a: `Ride straight through it. Where the boundary track comes down the farm's east side through Low Ley it fords the brook: the bed is built up into a level shallow about 6 m wide with only about 20 cm of water over it, and both banks are worn down into a landing, with gravel and cobbles trodden into the mud and the track's two ruts running on through the water, so a quad goes down one, through and up the other. Either side of the ford the brook is deeper and steep-sided, so keep to the track. \`tp me to brookford\` puts you on the track just north of it.`,
      tip: 'The boundary track fords the east brook in Low Ley: keep to the track and ride straight through.',
    },
    {
      q: 'Where is the river, and how do I cross it?',
      a: `The river is in Brook Meadow, the big open pasture south of Hay Meadow: through the gateway on the stone track's way south, at the meadow's north-west corner. It runs east with the land, wide and in bends. Crack willows and a couple of pollards stand along both banks, the cattle's drinking places are poached bare, and a water gate shuts the water in wherever it crosses a boundary: a peeled pole slung between two capped posts, one in each bank, with sawn droppers hung from it on loops of wire, swung downstream by the current, each dipping into the water or clearing the bank. You can't ride through one. The gateway in from Hay Meadow has its five-bar gate hung open back along the way through, and it is as solid as its posts. Cross at the crossing, between the white posts: both banks are cut down to a muddy landing with gravel up it, and the water over the bed there is only a wade. The posts in the water are marked up their face from the river bed, with a bar every quarter of a metre and the depth beside it, so you can read how deep it is before you ride in. The river runs in pools and riffles, and the crossing is its first riffle: the pools between are deep enough to drown an engine.`,
      tip: 'The river is in Brook Meadow, through the gateway on the stone track\'s way south. Cross it between the white posts.',
    },
    {
      q: 'Can I tell how deep the water is by looking at it?',
      a: `Roughly. Where it is shallow you see the gravel through it, and where it is deep it is green-brown to nearly black. Look down into it, not across: from low down the sky's reflection hides the bed however shallow it is. The river, the stream and the ponds all work the same way. The crossing's white posts are marked with the depth too.`,
      tip: 'Look down into the water, not across it: gravel showing through means it is shallow.',
    },
    {
      q: 'Why are the river\'s banks so steep in places?',
      a: `The water sits well below the field, as a real lowland river's does. On the outside of each bend the current has cut the bank into a steep face of bare earth; on the inside it has dropped a low bar of gravel that slopes gently down to the water. So the easy ways down to the water are the crossing, the gravel bars and the cattle's trodden drinking places, and the cut banks are best left alone. The brook it runs on into past the meadow has small steep banks of its own and a stock fence along it, round posts with four plain wires and a barbed one over them, open where the boundary track fords it and at one gap half-way.`,
    },
    {
      q: 'What is that sound by the river?',
      a: `The river itself: water babbling over the stones at the crossing and the other riffles (loudest at the crossing) and a low murmur along the deep pools, louder when the stream is up after rain and while it rains. By day you will hear rooks in the trees, a wagtail's quick "chis-ick", a moorhen calling from the reeds and the willows rustling when the wind is up. You hear it from about 40 m away, coming from wherever the water is nearest.`,
      tip: 'Listen at the river after rain: it runs louder when the stream is up.',
    },
    {
      q: 'What grows along the river?',
      a: `Three tall plants stand at the water. Common reed is the tallest, in drifts in the shallows: stiff stems with long streaked leaves and a purple-brown plume at the top. Soft rush is the dense, dark green tuft with little brown flower clusters a short way below its tips. Sedge is the yellow-green one, its leaves arching over like a fountain. Back from the edge the meadow has docks, with their rusty seed heads, and thistles. The same reeds stand round the ponds in the Wet Meadow, Hollow Wood and the Old Pit.`,
      tip: 'Reeds stand in the river\'s shallows, rushes and sedge at its wet edge.',
    },
    {
      q: 'What are the trees along the river?',
      a: `Crack willows, the willow that grows wild along a British river: a short thick trunk, heavy limbs and a loose silvery-green crown, named for the crack its twigs make when they snap. The biggest and oldest is beside the farm bridge. The two with a stout trunk, a knobbled head and a brush of straight shoots are willows too, pollards, cut back to the same height every few years so the cattle can't reach the new growth. In autumn their leaves go yellow.`,
    },
    {
      q: 'Why does the river go down in steps?',
      a: `It runs in pools and riffles, as a real river over gravel does. A pool is a still, dark, deep stretch, a metre and more deep, whose surface hardly falls. At its foot the water spills over a riffle: a short shallow run over the stones, narrower, with a gravel bar showing on one side and broken pale water on top, where the surface drops a foot or more to the next pool. The land falls fastest below the crossing, so there the pools are short and a riffle comes every few lengths of a quad; lower down, where it is flatter, there is one long still pool. The crossing is the first riffle; above it is the head pool, and above that the water runs white again where it comes down from the farm bridge. A riffle is a wade, about 0.4 m deep, so you can ride through one at a walk; take it fast and the bow wave goes up the intake, as in the stream. The pools drown an engine however slowly you go in. <code>tp me to riffle</code> puts you on the bar beside the first riffle below the crossing.`,
      tip: 'A riffle is a wade at a walk. The pools either side of it are deep enough to drown any engine.',
    },
    {
      q: 'Where is Back Lane, and what is on it?',
      a: `Back Lane is an old single-track road that leaves the public lane at the north, runs round the farm's north and west, goes through a ford, over the hill's shoulder in two hairpins and along the south, and rejoins the lane below the village. Hedges line both sides, a strip of grass runs down the middle on the west and south, and there is a passing place every 190 m or so, widening out of the road and back into it. Its tarmac is an old road's: dark where the wheels run, patched and trenched, its cracks sealed with bitumen and its edges eaten away, worst on the bends and hills and where wheels turn at the passing places and gateways. Each passing place has a square white sign just before it whichever way you come. Its signs are the real British ones: a triangle with a bend in it before the tight corners, with SLOW on the road and white chevrons on black round the outside, an exclamation mark over "Blind summit" where the road drops out of sight over a crest, and "Ford" before the water. Walk up to the gauge standing in the stream by the ford, as the kerb hides its foot, and it reads how deep the water is over the road, in feet on the left and metres on the right, and it climbs after rain. Cars, vans and tractors use it now and then, so expect to meet one. <code>tp me to backlane</code> takes you onto it in the console.`,
      tip: 'Back Lane is single track: pull into a passing place when something comes the other way.',
    },
    {
      q: 'Why did the car on Back Lane stop?',
      a: `On a single track two vehicles can only pass at a passing place. The one with a passing place on its left, nearest, steers in and waits until the other has gone by, then steers out again, and one with no bay either side creeps past. One behind another going the same way keeps its distance and waits behind it while it waits in a passing place, as a passing place holds only one. If you stop on the road, they wait for you. Pull into a bay yourself, on your left, and they carry on.`,
    },
    {
      q: 'Can I get off Back Lane into the farm\'s fields?',
      a: `Yes, through its field gates: there is one across from each of the farm's gateways along the north and west, standing open. A ditch runs along the low side of the west stretch at the foot of the hedge, but it is piped under each gateway, as a real one is, so you drive straight off the tarmac and through the gate with no drop on the way. The ground through each is graded no steeper than 1 in 5, the Moor's gate through its bank too, and from that one a worn way crosses to the gate in Hill Pasture's wall. The ditch and the hedge also swing out round each passing place, and the passing places are laid level with the road, so pulling into one is as smooth as staying on the road.`,
      tip: 'Back Lane\'s ditch is piped under its field gates: drive straight off the tarmac and through.',
    },
    {
      q: 'Can I get into the neighbour\'s fields from the lane?',
      a: `Yes, by either of the two timber field gates in her hedge along the lane. Both start shut on their latches: get off, look at one and press <kbd>E</kbd> and it swings in to her field, and <kbd>E</kbd> again shuts it. The north one is her cows' field; the other, nearer her track, is her yard field, with the water trough just inside it. The gates in her far hedges stay as she left them, chained shut or tied open with twine.`,
      tip: 'Both of the neighbour\'s field gates on the lane open: look at one on foot and press E.',
    },
    {
      q: 'What is the A-road, and why does the screen go black when I pull out onto it?',
      a: `The farm's public lane bends round in the north and runs out to the A-road (the A6847 on its signs and your map), the big road down the valley, a wide two-lane road with a white dashed centre line and cat's eyes. The village street meets it too, where the green signs across the road point to Kelby, 4 miles up it, and Ashwell, 3 miles down it. Nothing is walled off: each road simply carries on into the distance. But there is nothing for you in town today, so ride up to a junction's give-way line at the A-road, or over the lane's southern line before it leaves the farm's land, and the picture fades to black and puts you, on foot or on whatever you are riding, about 25 m back up the road you came along, facing home, stopped. A girl with you says why. On your own you get a note: "Nothing needs doing in town today."`,
      tip: 'Pull out onto the A-road and you are turned round, facing home. A girl with you says why.',
    },
    {
      q: 'What do the white lines mean at the ends of the village street, the lane and Back Lane?',
      a: `They tell you to give way. The hollow triangle painted on your side of the road says a give-way line is coming, and its point is towards you. The two rows of broken white
          line right across the end, from kerb to kerb, are where you stop for the traffic on the road you are coming to: the A-road, or the lane at the street's garage end and at both ends of Back Lane. On the village street the dashes down the middle turn longer with shorter gaps for
          the last twenty-odd metres at either end: a warning line, for the junction ahead. The red triangle on its post, GIVE WAY, says the same, and on Back Lane an empty one over a plate, GIVE WAY 100 yds, warns you as you come up to either end.`,
      tip: 'A hollow white triangle painted on the road, its point towards you, means a give-way line is just ahead.',
    },
    {
      q: 'Who uses the lane, and what is by it?',
      a: `The lane is a proper two-lane road, wider than Back Lane, with a dashed centre line, and other people use it: vans, Moorlands, Yaks and the odd tractor go by, each with a woman at the wheel and its own number plate, and the post van and the neighbour turn in from the A-road to call at the farm. Along it there are the pair of cottages on its east side, the neighbour's two field gates in its hedge (both open), the council's yellow grit bin on the bend by Back Lane and, at the end of our drive, a postbox (a red lamp box bolted to a timber post, its collection times on a white plate) and a bin stand (a deck of weathered boards on sleepers with a green wheelie bin, a black one with a blue lid and a blue recycling box under a net). At each junction with the A-road there is a give-way sign, a fingerpost (Kelby 4 miles up the A-road, Ashwell 3 miles down it, and Haddon 6 miles on down the lane) and a grit bin or a heap of grit. The A-road has its own traffic: cars, vans and lorries going by at 50 to 60 mph. They are only for show and never come onto the farm.`,
      tip: 'The A-road is for show: its cars and lorries go by at 50 to 60 mph and never come onto the farm.',
    },
    {
      q: 'Can I take Back Lane\'s ford flat out?',
      a: `You can, but it is the stream running over the road on a concrete bed, 0.18 m deep when it is dry and deeper after rain (the depth post by it has the marks). Rush it when the stream is up and the engine can drown, as in the river. Take it slowly.`,
      tip: 'Back Lane\'s ford gets deeper after rain. Read the depth post, then go slowly.',
    },
    {
      q: 'Where does the footpath off Back Lane go?',
      a: `The old green-armed fingerpost on the west side, on the Moor's open stretch just before the southern cattle grid, points up the hill to Upper Thornby (1 mile). You can see its roofs and church tower from the ridge, over the wall, but it is too far to reach: the path crosses the Moor to a ladder stile in the ridge wall, and climbing it turns you round.`,
    },
    {
      q: 'Why is there no stile where the footpath leaves Back Lane?',
      a: `The footpath leaves the lane where its west side is open to the Moor, unfenced common between the two cattle grids, so there is no hedge or wall for a stile to cross. On open common a footpath leaving the road has a fingerpost and nothing else, so you can walk or ride straight off the lane there.`,
    },
    {
      q: 'What is the Moor, and what is up there?',
      a: `The Moor is the open common beyond Back Lane's west side, climbing about a hundred metres to a drystone wall along the ridge. It is rough going: heather (brown most of the year, purple in August and September), bracken in beds on the lower slopes (green and waist high in summer, turning gold and rust in October, a brown mat on the ground from November to April; you can ride through it), and the hill's beds the same, cotton grass and rushes in the wet flushes (white in June), gritstone outcrops and boulders, a couple of cut peat banks and sheep tracks worn pale through the heather. The stream the farm's river grows from rises at a spring on it. The trig pillar and a cairn stand on the ridge. Back Lane crosses it with nothing fenced on the common's side, between two cattle grids with a "Cattle grid" warning triangle and a sheep one each way, and a shut bridle gate beside each grid, with rails on to the hedge each side so no sheep can walk round. The moor gate in the hill pasture's wall opens onto the lane. <code>tp me to moor</code>, <code>ridge</code>, <code>stile</code> or <code>moorgrid</code> takes you there in the console.`,
      tip: 'The Moor is open common: ride up the sheep tracks to the ridge and its trig pillar.',
    },
    {
      q: 'Can I get stuck on the Moor, and what lives up there?',
      a: `Yes. The wet flushes, the green patches of moss and cotton grass, are bogs: ride into the middle of one and a quad loses its grip and sinks, the same as the farm's other bogs, so go round them (the girls on the back warn you). The ground is rough everywhere else but it holds. From May to September a flock of about a dozen sheep grazes the common and wanders onto Back Lane between the cattle grids, so take the lane gently; they bolt from a quad. In spring (March to June) curlews and skylarks call over the heather by day, and the wind is always stronger up there than in the valley: a broad, low rush that swells and falls with the gusts, with the grass hissing at the top of the strongest. Each cattle grid rattles and shakes a quad as it crosses, like the drive's. Jess wants to open the throttle on all that room, and Amy would rather you did not.`,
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
      a: `There's an earth ramp in Home Ground, packed hard and worn with tyre tracks, with a long run-up behind it and room to land ahead. Hit it straight and fast and keep the bars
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
      a: `Yes, the Shepherd is the one bike with room for two. Look at the back of its long seat and press <kbd>Space</kbd> to sit behind a girl, or let her sit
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
};
