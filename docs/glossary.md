# Glossary

One name for each place, thing and job, used everywhere a player reads it: prompts, toasts, the girls' lines, the FAQ, `docs/game.md`, the console and the debug panel (`.claude/rules/controls.md`). Code identifiers can differ; what a player reads cannot.

`tests/glossary.test.js` reads the "Not" column (variants separated by commas) and fails on any of them in `src/` or `docs/game.md`, so a variant that is listed cannot come back. A new thing gets a row before it gets a prompt. Use the name in the first column, and add the variants you find to the last.

**Vehicles are called by their made-up names, never the real make or model they copy** (the Tor, the Crag, the Bruin, the Finch...). A vehicle's id, style, files and every name in the code are its in-game model name, and the real one is named only on the "After a ..." line at the top of its body file. The farm's two old 4x4s are "the Tor and the Crag", one of them "a Tor or Crag". `tests/noRealMakes.test.js` fails on a real make or model anywhere in `src`, `tests`, `docs` or `.claude` outside an "After a ..." line and the record in `docs/decisions/`; its words are in `tools/realMakes.json`, each with why.

A row is for a name with a choice in it. A thing with one obvious name does not need one.

| Name | What it is | Not |
| --- | --- | --- |
| the drive | The old tarmac road on the new farm from the lane to the yard, open to the fields either side, with the cattle grid at the lane end (today's farm has the farm road instead) | driveway, farm track |
| the A-road | The A6847 on its signs and the map (`A_ROAD_PLAN.number`), "the A-road" when anyone talks of it: the main road down the valley east of the farm on the new farm, two lanes with a white dashed centre line, edge lines and cat's eyes. The lane meets it in the north and the village street at the village's junction, each with a give-way line and sign; pull out onto it and you are turned round | the highway, the dual carriageway, the trunk road |
| town | Where the fingerposts and the A-road's green signs point and the girls say you are not going today: Kelby 4 miles up the A-road, Ashwell 3 miles down it, Haddon 6 miles on down the lane. Never reached; the girls turn you round at the A-road and at the lane's southern line | the city, the market town |
| Back Lane | The old single-track road round the farm's north, west and south on the new farm, with passing places, hedges and a ford; it leaves the public lane at the north and rejoins it below the village | the back road |
| passing place | A widened bay in Back Lane's edge with a white diamond sign, where one vehicle pulls in to let another by | lay-by, pull-in |
| Upper Thornby | The hamlet on the hill to the west that the footpath off Back Lane climbs to; seen as roofs and a church tower, never reached | the village (that is Nether Thornby) |
| radio station | One of the radio's two stations: Dale FM (easy listening and pop) and Quarry Rock (rock). The radio key changes between them | radio channel, radio frequency |
| woodpile | The stack of split logs by the wood's gate, with the rounds lying beside it. The farm map names it, with how many logs are on the stack. On the new farm it also has a lean-to with an old stack under it and a chopping block, which are there with or without the tractor | wood pile |
| Fern Trail | The narrow single-track path for the two-wheelers through the wood, marked by the blue-banded posts | Fern Path, Bike Trail, the trail loop |
| trail marker | The squared oak post at the Fern Trail's start with the name routed in, the blue band and a "Two-wheelers" plate | trail sign, sign board |
| way-marker post | The timber post with a blue band and an arrow beside the Fern Trail | waymarker, waymark post |
| Call them | The choice on your own wheel (`Enter` looking at nobody) that whistles for the girls: those in reach come, those further off in earshot say where they are | summon |
| a lift | What a girl asks for, or takes a quad to get, when where she wants to be is more than about 150 m of walking away: a ride on the back of your quad, or her own quad | carpool |
| the Moor | The open common beyond Back Lane's west side, up to the ridge wall: heather, bracken, flushes, outcrops, peat banks, the spring and the trig pillar (the new farm) | the fell, the hill moor |
| bottle shelf | The sturdy timber shelf against the barn's bench wall by the doors, with a marked place for each of the four bottles and the three jerry cans | bottle rack, can rack, oil shelf |
| key board | The ply board inside the barn doors with a cup hook and a name in marker for each farm vehicle's key, and the spares on a hook of their own at the end | key rack, key cabinet |
| ridge wall | The drystone wall along the top of the Moor, the end of the map, with the ladder stile in it | moor wall, top wall |
| ladder stile | The timber stile over the ridge wall: climbing it turns you round | moor stile |
| trig pillar | The white concrete pillar, a metre and a bit high with a brass plate on top, on the Moor's ridge | trig point, triangulation pillar |
| moor gate | The gate in the hill pasture's wall onto Back Lane and the Moor | hill gate |
| shepherd's hut | The little wheeled hut on top of the hill pasture, with the bunk, the stove and the kettle | shepherds hut, shepherd's shed, hill hut, hut on wheels |
| river | The wide river across the riverside meadow, past the pasture's east hedge: the brook widened | big stream |
| crossing | The marked shallows across the river, between the white posts: the river's first riffle | river ford |
| pool | A still, dark, deep stretch of the river between two riffles, deep enough to drown an engine | deep hole, plunge pool |
| riffle | A short shallow run of broken water over stones between two of the river's pools, where its surface steps down; a wade | rapids, white water, cascade |
| gravel bar | The low shelf of gravel on the inside of each of the river's bends, and beside each riffle, sloping gently into the water | shingle bank |
| cut bank | The steep face of bare earth on the outside of each of the river's bends | river cliff |
| drinking place | Where the cattle come down to the river, the bank trodden down into a muddy slope | watering hole |
| gravel pit | The old pit in the hedged field north of the barley field, through the gate in its north hedge (on the new farm, the Old Pit in the north-east corner by the lane, fenced in post and wire): the deep cut, its haul roads, pond and heaps | sandpit, sand pit, gravel quarry, borrow pit |
| lane gate | The gravel pit's gate onto the lane on the new farm, where the lorries came in: shut and chained for good, the haul road starts at it and nothing goes through it | pit gate, quarry gate, main gate |
| spoil bank | The long grassed bank inside the Old Pit's fence along the lane, either side of where the haul road comes out: the pit's landmark from the lane | spoil mound, overburden heap |
| screening plant | The gravel pit's old plant on its pad on the floor: a hopper over a crusher, a conveyor up to a screen and a long conveyor on trestles out over a heap, with a generator; its long belt torn and hanging | quarry plant, stone crusher |
| site cabin | The gravel pit's steel cabin beside the screening plant: shut, padlocked and its windows boarded | portable office, site hut |
| hardstanding | The old broken concrete slab the gravel pit's container stands on, up in the field by the farm gate | container base, container slab |
| ride | The mown strip kept open through the scrub round the Old Pit, about 15 m out from the lip, joined to the farm gate | firebreak, mown path |
| tree line | The hawthorns with ash and oak standards inside the Old Pit's fence on the sides that face the arable | shelter belt, windbreak |
| stone track | The farm's own hardcore track on the new farm, two arms from the yard: north to the pit's farm gate and south over the farm bridge into Brook Meadow; two wheel ruts of chippings with a grass crown | hardcore road |
| boundary track | The grass track round the inside of the new farm's boundary, about 14 m in, closing the loop; it goes round the Old Pit, leaves the boundary on Hill Pasture (down the hill's gentle east end and along its foot, as the west side is too steep), crosses the stream at the green lane's ford and the east brook in Low Ley by a ford of its own | perimeter track, ring road |
| headland | The 6 m strip of grass inside every arable field's edge on the new farm, where the crop is never drilled and you can ride | headland strip |
| farm bridge | The small bridge on the stone track south that crosses the head of the river: sleeper deck on stone abutments, steel tube rails | plank bridge |
| farm gate | The gate in the gravel pit's west fence on the new farm, from the stone track: tied open, the way in, where the girls wait just inside | pit gate, quarry gate, back gate |
| haul road | One of the two wide gravel roads that fork at the gravel pit's lip and wind down its wall, each way round, to the floor | access road, ramp road |
| pit climb | The timed run up the gravel pit's steep wall, from the cones on the floor to the cones over the lip | gravel climb, wall climb |
| cone course | Amy's timed slalom in the field west of the middle: four green START cones, six gates of orange cones numbered 1 to 6 on plates and ridden in order, four blue FINISH cones, and her board by the start | slalom course, cones course |
| slalom pole | The pole with an orange-and-white flag that stands in the next gate's cones while you run the cone course | marker pole, gate marker |
| mower | The Ridgeback Clipper 12, the little ride-on with the cutting deck and the sweeper and net collector behind; its job is mowing the lawns | lawnmower, lawn mower, lawn tractor, grass cutter |
| blade lever | The black-knobbed lever on the left of the mower's steering wheel that engages the blade (T), with the amber BLADE lamp on the dash | PTO lever, cutter lever, deck lever |
| snow chains | The ladder-pattern steel chains for the Tor's and Crag's wheels, one for each wheel, carried in a canvas bag in the back and fitted or taken off at a wheel by holding E: grip in snow, a clank and wear on the road | tyre chains, wheel chains |
| snow blade | The curved black blade on a push frame under the RB300's nose, fitted and taken off at the workbench: T from the seat lets it down or winds it up on the winch, and E at it on foot moves its angle pin (straight, left or right) | snowplough, snow plow, dozer blade |
| light bar | The black bar of six square lamps on a bodged quad's front rack, with its toggle in a little box by the bars (9). A previous owner wired it past the key, so it lights only with the key off | LED bar, work light bar |
| a previous owner's bodges | What someone did to one quad on each farm before you had it: the loud exhaust, the light bar and the odd tyre (not the bodged plastics, which you tie at the bench) | mods, modifications |
| cracked plastic | A quad's mudguard or front plastics cracked right across by a hard hit, a bad landing or a roll; there are no new ones to buy, so the workbench holds it with cable ties | cracked fender, cracked fairing |
| cable ties | The black plastic ties a cracked plastic is held with at the workbench, through holes drilled either side of the crack; they stay on | zip ties, zip-ties, tie wraps |
| chain harrows | The set of harrows on the little two-wheeled carrier: a mat of steel links with a tine at each joint that you lower with T and drag over the harrow field | drag harrows, disc harrows, harrow mat |
| harrow field | The marked rectangle of the grass field, east of the middle inside the Home Loop, that the harrowing job combs | harrow paddock, harrowing paddock |
| field name | What a field of the new farm is called, dealt to each farm from its own seed and kept in its save: a name of its kind, such as Top Field for arable, Brook Meadow for wet grazing, Hill Pasture for the hill. It is written on the map and the chalkboard, never spoken: the girls say the kind of field, "the barley field", "the hay meadow" | parcel name, plot name, paddock name |
| lawns | The yard lawn at the yard's east edge and the paddock's floor, the grass the mower stripes (on the new farm, the garden's lawn behind its wall) | lawn patches, mowing plots |
| cork board | The board on the barn's back wall where photos are pinned | corkboard, cork-board |
| money tin | The tin on the corner shelf in the barn that holds the farm's money | biscuit tin |
| Bev | The post's driver: a woman a little older than the girls, with copper hair always tied back, in the post's red polo, a zipped navy fleece or a red waterproof, shorts and black boots in any weather and a satchel. She brings the post up the drive once a day, takes the parcel out of the back door, leaves it at the barn door and waves as she drives by; she and Jess have a running joke about Jess's pink wellies | the postie, the postwoman, the post lady |
| boiler suit | The one-piece work suit Amy pulls on over her clothes for a job at the bench, navy (Jess's is green, but she never wears it) | coveralls |
| gilet | The sleeveless quilted layer a girl may wear on a cool day, navy, bottle green or dark olive, over her polo or plaid and under a jumper she fetches or her wax jacket | body warmer, bodywarmer |
| cardigan | The ribbed wool knit with a V neck and five horn buttons a girl may wear on a cool day in place of her usual top, buttoned or open, over her polo, a shirt or a buttoned plaid | cardi, cardy |
| rugby shirt | The heavy cotton shirt with broad hoops, a stiff white collar and two white rubber buttons a girl may wear in place of her polo | rugby top, rugger shirt, striped shirt |
| post van | Bev's red Crag with the Dales Post's logo on its doors, which she drives up to the barn door once a day | mail van, delivery van |
| snack tin | The round cream-and-blue tin of biscuits on its own shelf in the barn that the girls help themselves from | biscuit tin (the money tin's old nickname), cookie jar |
| lunch bag | The canvas tote a girl fetches from her car at lunchtime | picnic basket, lunch box |
| inspection pit | The trench in the big bay's floor, bought from the shed catalogue, that you and the girls step down into by its steps and work on a vehicle from; "the pit" in the barn | grease pit, service pit, mechanic's pit |
| pit cover | The inspection pit's roll-up chequer-plate cover, wound over or back at its drum | pit lid, pit shutter |
| workbench | The bench along the barn's east wall where jobs are done and the bay is | work bench |
| bench menu | The list of jobs that opens at the workbench: the full service at the top, then the jobs in four groups, engine, wheels and brakes, electrics and body | job menu |
| workshop manual | The fat paperback lying open on the workbench: a chapter for each vehicle and a page for each bench job, with its tools, its steps in order, its figures (clearances, torques, pressures) and a drawing. Older vehicles' copies are oil-stained with a corner torn off | Haynes, repair manual, workshop book |
| specifications | The first page of each vehicle's chapter in the workshop manual: every setting it has as it left the factory and its tolerance. A reading inside it is "in tolerance"; outside, how far out ("50 rpm high") | specs page, spec sheet |
| tolerance | How far a setting may be off the factory figure and still be right, as the specifications page gives it | leeway |
| steps on the card | The switch at the foot of the bench menu that shows a job's steps on the bench card and names them on a job by hand; off, the workshop manual is the only place they are | on-screen guide, step list |
| job by hand | A bench job done on the vehicle itself rather than in the bench menu: each step with the right tool on the right part (the Farm 300's plug first) | hands-on job, manual job |
| hold meter | The bar under the prompt while `E` is held on a step by hand, filling as you hold, with the green band where letting go is good and the hatched part past it too far; on a setting, where it is along its travel with its stock mark | hold bar, timing bar, progress bar |
| the guide | The lines under the crosshair during a job by hand naming the step, where its part is and what it wants, with the part glowing | the helper, the walkthrough |
| plug cap | The rubber cap on the end of the plug lead, pushed on over the spark plug's top | plug boot, HT cap, spark plug cap |
| magneto cover | The round alloy cover on the left of the old bike's crankcase, held on by three slotted screws, over its flywheel magneto and points | flywheel cover |
| points | The contact breaker under the old bike's magneto cover: two contacts the cam opens to make the spark, filed clean and gapped with the feeler gauge | contact points |
| drain plug | The bolt in the underside of an engine's crankcase that the oil is drained through | sump drain bolt, oil drain bolt |
| tappet covers | The round caps on a four-stroke's cylinder head that come off to get at the valves' clearances | tappet caps |
| chain adjuster | Where the back axle's carrier is slid back on a chain-driven quad to take up the chain's slack | chain tensioner |
| battery terminals | The battery's two posts under their red and black boots, where its leads are bolted on | battery clamps |
| red terminal, black terminal | The battery's positive and negative terminals, each done up with the 10 mm spanner: the black is undone first and done up last, so a spanner touching the frame can't short the red | positive post, negative post |
| hold-down | The bar bolted across the top of a battery that isn't a quad's, holding it in its tray; a quad's is held by a rubber strap | battery clamp bar |
| headlamp rim | The bright ring round the Tor's or the Crag's headlamp, held by one screw: off to change the bulbs | headlight bezel |
| spotlamp stalks | The two short posts a pair of spotlamps stands on, bolted on by the headlamps with the 13 mm spanner | spotlamp brackets |
| air box clips | The four clips holding the air box's lid on, under a quad's seat | airbox clips, air filter clips |
| tool slot | The box at the end of a job's step on the bench menu that names the tool the step needs: the spanner, screwdriver, plug spanner, feeler gauge, jack, hoist, compressor, parts washer, hammer, vice, drill, clamp, pump, wire brush, points file or valve core tool | tool space |
| toolbox | The red cantilever box you carry and open at a quad: its trays swing up and out on their arms, with the tools that live in it loose in them | tool box |
| scrap bin | The old oil drum with its top cut out on the barn floor at the workbench's back-wall end, where the old parts a job takes off are thrown | scrap drum, junk bin |
| old part | A part a job takes off and you look at (the old plug, the piston): it lies on the bench, or goes in your pocket in the yard, until it is thrown in the scrap bin | used part, spent part |
| tool board | The pegboard over the workbench where the tools that don't live in the toolbox hang, each on its painted outline, and while the toolbox stands on the workbench the toolbox's own as well | pegboard, peg board, tool wall, tool rack |
| the tools | The kit's hand tools, each living in the toolbox or on the tool board: the plug spanner, the 10 mm spanner and the 13 mm spanner, the feeler gauge, the pliers, the tyre gauge, the flat screwdriver and the wire brush in the box; the tyre levers, the foot pump, the socket set, the cross-head screwdriver, the hammer and the points file on the board. A job needs its tools to hand: at the bench what is in the box, on the board or in your hands, out in the field only what is in the box | toolkit |
| foot pump | The blue pump on the tool board you work with your foot: held on any tyre valve it pumps the tyre up, slowly (the compressor does it about four times quicker in the barn) | foot-pump, tyre pump, bike pump |
| cross-head screwdriver | The yellow screwdriver with the chewed handle, on the tool board; the red one in the box is the flat screwdriver | Phillips, crosshead screwdriver |
| rack | The rack over a quad's back wheels, where the girls leave their tea and where you can strap a jerry can or the toolbox | luggage rack |
| strap | The orange ratchet strap that holds a jerry can or the toolbox down on a quad's rack: hold E on the rack to do it up or undo it | tiedown |
| booster pack | The black and yellow jump-start pack on the back of the workbench: charged on the bench charger, carried to a flat vehicle | jump starter, jump pack, battery pack, power pack |
| tyre plug | The sticky rubber strip from the plug kit in the toolbox, pushed into a puncture | tire plug, puncture plug, tyre strip, rope plug |
| plug kit | The little kit in the toolbox for plugging a puncture where the vehicle stands: the reamer, the tyre plugs and the needle that pushes one in | puncture kit, repair kit |
| reamer | The T-handled spike in the plug kit, worked in and out of a puncture to clean the hole before a tyre plug goes in | reaming tool |
| wheel nuts | The nuts that hold a wheel on its hub, undone with the socket set to take the wheel off | lug nuts, wheel bolts, lugnuts |
| axle nut | The one big nut a bike's wheel is held on its spindle by, undone with the socket set to take the wheel out | spindle nut |
| idle screw | The slotted screw on the side of a carb (or at a diesel's injection pump) that sets the tickover, turned with the flat screwdriver | idle adjuster, idle speed screw |
| mixture screw | The slotted screw on the side of a carb that sets the mixture leaner (in) or richer (out) | pilot screw, air screw |
| main jet | The brass jet under a carb's float bowl that sets how much fuel it takes flat out; a two-stroke's is changed for a size up or down from the jet kit | main-jet |
| jet kit | The tin of main jets in the box, a size each way of the one the two-stroke came with | jetting kit |
| throttle stop | The screw at the throttle on the bars, held by its locknut, that stops it opening all the way; wound out, the vehicle goes faster | speed limiter screw, governor screw |
| rev limiter | The ignition's cut-out at a set number of revs, its plug in the loom by the plug lead with a dial on it | rev limit, limiter box |
| clutch springs | The springs that set where the clutch bites: under the clutch cover, or on a CVT's drive pulley under the belt cover, swapped from a set | clutch spring set |
| tyre valve | The stem on a wheel's rim that a tyre is pumped up through, with a valve core in it | tire valve, Schrader valve |
| bead sealer | The tin of black sealer and its brush with the compressor, brushed round a clean rim seat before a leaking bead is seated again | bead sealant, rim sealer |
| valve core tool | The little tool with the compressor that winds a tyre valve's core out and a new one in | valve tool |
| jerry can | The 20 litre can you carry and pour from | jerrycan, jerry-can |
| low range | The tractor's, the Tor's and the Crag's second set of gears, every one slower and stronger (`G`, stopped with the clutch down), and the L on the Bruin's, the Ursa's and the Yak's range lever (`G`, stopped with the brake held); the lever for it is the range lever on the tractor, the Bruin, the Ursa and the Yak, and the transfer lever in the Tor and the Crag | low box, crawler gear |
| diesel bowser | The squat dark green tank labelled RED DIESEL beside the farm's petrol tank, where a can is filled with diesel | diesel tank |
| seat belt | The belt in the Tor, the Crag and the UTV, on `;` | seatbelt |
| windscreen | The glass in front of you in the cars, the Tor, the Crag and the UTV | windshield, front screen |
| wipers | The blades that sweep the windscreen, worked by the wiper stalk on `X` | windshield wipers, wiper blades |
| mist | The fog of breath and wet clothes on the inside of a cab's glass; the heater, the wipers and a sleeve clear it | fog on the glass |
| your car | The Vauclair 39D, the silver-grey diesel you arrive in each morning, parked by the Dutch barn (the girls say "the Vauclair") | your saloon |
| tow rope | The rope on the Farm 300's and Bruin's racks | towrope, tow-rope |
| tank dip | Taking the filler cap off to look in and putting a stick down the filler, with `U` beside a vehicle, to see what is really in the tank by how far up the stick is wet, whatever its fuel gauge says | dip the fuel, fuel dipstick, tank stick |
| bonnet | The hinged panel over the engine of the Tor, the Crag or a car (the Finch, the Griffin, the Vauclair), lifted with `E` at the front onto its thin stay and dropped shut the same way: the dipstick, the coolant, the battery and the toolbox only get at the engine with it up. The Yak's covers only its cooling (the coolant needs it up), as its engine is under the bed | engine lid |
| seat catch | The lever that frees a four-wheeled quad's seat, under the rear rack (under the seat's tail on the Hornet, the Adder and the Asp): `E` at the back of the quad pulls it, lifts the seat off and sets it upside down on the ground beside it, over the battery and the air box | seat lock |
| dipstick | The engine oil's stick on a four-stroke, worked with `Y`: pulled, wiped on the rag, pushed home and pulled again to read the oil against its two marks | oil stick |
| tank cap | The screw cap on a vehicle's fuel tank (behind the fuel flap on a car, or bare on the Finch): a two-stroke's oil is poured in by it at the bench (#1461), and the wrong fuel pumped out by it (#1613) | fuel cap, petrol cap |
| oil filler cap | The cap on a car's rocker cover the engine oil is poured in by; on a quad, a bike and the mower the dipstick is on it (#1461) | oil cap |
| radiator cap | The pressure cap on a water-cooled vehicle's radiator, which won't come off a hot engine | rad cap |
| expansion tank cap | The cap on the Griffin's and the Vauclair's coolant expansion tank, where their coolant goes in | header tank cap |
| hose clip | The worm-drive clip round the top hose's end at the radiator, done up with the flat screwdriver | jubilee clip |
| snorkel pipe | The black pipe of a snorkel, up the screen's side from its base on the wing, clipped to the frame | snorkel tube |
| filter oil | The tacky oil worked into a washed foam air filter, a light coat, not dripping: too much and it chokes the engine | foam oil |
| lift pump | The little pump on the side of a diesel's block with a priming lever, worked by hand to push the air out of its fuel line after it has run dry (#1613) | priming pump, primer pump |
| bleed screw | The screw on a diesel's fuel filter head, slackened with the 10 mm spanner to let the air out while the lift pump is worked, and done up after (#1613) | bleed valve |
| fuel filter | A diesel's fuel filter on the side of its block: the bleed screw is on its head and a drain screw at its foot (#1613) | diesel filter |
| hand pump | The pump the wrong fuel is drawn out of a tank with, into a can, at its tank cap (#1613) | siphon pump, syphon |
| sediment bowl | The little glass bowl under a petrol vehicle's fuel tap that water settles in, drained by the drain screw at its foot (#1613) | sediment trap |
| silencer | The can at the end of an exhaust that quietens it, bolted on by its stay with the 10 mm spanner; a two-stroke's is packed with glass wool that burns out. The toolbox takes a petrol engine's off and puts it back by hand: louder and a bit stronger without it | exhaust can |
| analogue pod, digital pod | The two extra gauges kept in the toolbox, one fitted at a time to a quad's, a bike's, the mower's or the tractor's pod mount and held by the pod clamp, done up with the flat screwdriver | analog pod, gauge pod |
| pod clamp | The clamp holding a pod to its mount on the bars (or the tractor's post): snug, as past it the plastic cracks | pod bracket |
| silencer packing | The glass wool stuffed into a two-stroke's silencer when it is repacked: firm, not rammed | silencer wadding |
| exhaust joint | Where an exhaust's pipe slides into the silencer (or the tailpipe into its back), sealed with exhaust paste and held by a clamp done up with the 13 mm spanner | exhaust union |
| exhaust paste | The grey paste smeared round an exhaust joint before it is pushed home, which sets hard with the heat and seals it | exhaust putty, gun gum |
| exhaust bandage | The heat-proof bandage wrapped round a holed silencer to patch it, from the pit | exhaust wrap, exhaust tape |
| head nuts | The nuts on the studs that hold a two-stroke's cylinder head down, done up evenly across the corners with the socket set | head bolts |
| barrel | The finned cylinder a two-stroke's piston runs in, eased off and back over the rings in a top end or the big-bore kit | cylinder block |
| rocker cover | The cover over a four-stroke's valve gear on top of the engine, bolted on with the 10 mm spanner; a quad's and a bike's are its tappet covers | valve cover |
| valve adjusters | The screws on the rockers that set the valve clearance, turned with the flat screwdriver under a locknut done up with the 10 mm spanner | tappet screws |
| crank nut | The nut on the end of the crankshaft, turned with the socket set to bring the piston to the top before the valves are set | crankshaft bolt |
| sump | The bottom of the engine's crankcase, where its oil lies: the jack goes under it to take the engine's weight, and a four-stroke's pan is bolted on with the sump bolts over the sump gasket | oil pan, sump pan |
| engine mounts | The rubber-bushed mounts the engine sits on in the frame, their bolts done up snug with the socket set | engine rubbers, mount rubbers |
| starter motor | The electric motor low on an engine that turns it over on the key; one with worn brushes is freed with a tap of the 13 mm spanner on its body (#1614) | starter unit |
| chainguard | The cover bolted over a chain's top run, off with the 10 mm spanner to get at the chain | chain cover |
| rear axle nuts | The nuts that hold a chain-driven vehicle's rear axle in its carrier or a bike's in its swingarm, slackened with the socket set to draw the axle back and take up the chain's slack | axle carrier nuts |
| drive belt | The rubber belt round the pulleys of a twist-and-go vehicle's CVT, under the belt cover: it glazes, cracks and slips | variator belt |
| belt cover | The cover over a CVT's drive belt, held by a ring of small bolts done up with the socket set | variator cover |
| throttle cable | The cable from the throttle (a thumb throttle, a twist grip, a hand throttle or a pedal) to the carb or the pump: freed and oiled where it is undone, and its free play set on its adjuster | accelerator cable, gas cable |
| clutch cover | The cover on the right of a manual quad's or bike's crankcase, over its clutch, off with the 10 mm spanner | clutch case |
| clutch plates | The stack of friction and steel plates under the clutch cover, held together by its springs: they wear thin, and the clutch slips | friction discs |
| caliper | The brake's clamp behind a wheel, round its disc: bolted on with the 13 mm spanner, its piston worked back with the clamp | brake caliper, calliper |
| brake drum | The old bike's brake, a drum in its wheel's hub worked by a cam from the lever: freed with the 13 mm spanner on its cam | brake shoe drum |
| wheel bearing | The bearing in a wheel's hub it turns on: worn, it grumbles and wobbles; drifted out with the hammer and a new one pressed in at the vice | wheel race |
| hub nut | The big nut on the end of a wheel's axle that holds the hub on, undone with the socket set to take the wheel and hub off together (a bike's is its axle nut) | axle hub nut, castle nut |
| track rod | The rod from the steering to a front wheel's hub, behind the wheel: a hard hit bends it and the vehicle pulls; trued in the vice at the workbench with the wheel off | steering rod |
| tarp | The old sheet a barn find stands under, tied down with old ropes: undone and dragged off by hand at the workbench before anything else | tarpaulin, dust sheet |
| mount plate | The snow blade's plate bolted up under the RB300 between its front wheels with the socket set; the push frame hinges on it | mount bracket |
| push frame | The snow blade's frame from the mount plate's hinge forward to the blade, slid on and pinned at the hinge, and knocked off it with the hammer | push tube, blade frame |
| angle pin | The pin through the snow blade's turntable that holds it straight, left or right, its nut done up snug with the 13 mm spanner | swivel pin |
| lift strap | The strap from the winch's hook to the snow blade's frame that winds it up off the ground | winch strap |
| kickstart | The pedal on the right of the old bike, the Shepherd, the Hornet, the Adder and the mini moto, kicked down to start it (`O`); the old bike's shaft comes through the clutch cover, and a barn find's is seized until freed at the workbench | kick starter, kick-start |
| hoist | The engine hoist in the barn, hooked on the top of an engine to lift it out of the frame or let a spare down into it | engine crane, cherry picker |
| drain tray | The tray the oil is drained into under the engine, and poured back from | oil tray |
| intake boot | The rubber boot between the carb (or a throttle body) and the air box or the cylinder, held by a worm-drive clip at each end: it perishes and splits, and the engine sucks air past it | inlet rubber, carb rubber |
| snorkel base | The foot of a snorkel, bolted through a hole cut in a Tor's or a Crag's left wing with the 13 mm spanner | snorkel mount |
| snorkel joint | Where the snorkel's pipe meets its base on the wing, bedded in with sealant and held by a clip | snorkel foot |
| snorkel clamp | The clamp holding the hose from the snorkel on to the air cleaner, done up with the flat screwdriver | snorkel hose clip |
| thermostat housing | The cast cover where the top hose leaves the engine, with the thermostat under it, held by two 10 mm bolts | thermostat cover |
| rolling road | The tuner's trailer with two steel rollers that comes to the farm about once a week: ride a quad onto it and have a run to see how much power it makes | dyno, dynamometer, dyno trailer, power rig |
| run | One go on the rolling road: the engine held and swept up through its revs while the power is measured, for £15 from the money tin | dyno run, power run |
| tuner | The woman who brings the rolling road | dyno operator, dyno man |
| the vehicle mover | The woman in the white pickup with a tilt-bed trailer who brings a vehicle you bought, later the same day, and unloads it on the yard's turning circle, and collects one you sold | delivery driver, delivery man, low loader |
| results sheet | The sheet on the barn's back wall with a graph for each quad that has had a run | dyno sheet, power sheet, dyno chart |
| MOT | The test at Hollis Motors that goes over a Tor's or Crag's lights, brakes, wipers, horn, tyres, leaks and exhaust | M.O.T., roadworthiness test |
| MOT bay | The white-lined bay on the garage forecourt, in front of the northern roller door, where a Tor or Crag is parked square to be tested | test bay, inspection bay |
| MOT sheet | The card the garage hands you after a test, with a pass or a fail beside each item | test report, MOT report |
| certificate | What a pass earns: good for a couple of weeks, kept by the farm and worth a little more on the cork board | MOT pass, test certificate |
