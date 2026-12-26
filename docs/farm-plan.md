# The farm plan

Where everything on the farm goes and what each place is for, and the order the work is done in. `docs/what-the-game-is.md` says what each part of the game is for; this says where it is. A new thing you'd see in the world is placed on this plan before it is built: if no place fits, the plan changes first, in its own PR.

Settled with Jamie on 7 November 2026 and extended on 8 November. The map is `docs/farm-plan.svg`, drawn by `docs/farm-plan-map.html` (open it in a browser to click any place for what it is for) and rendered with `node tools/farmPlanSvg.mjs`. These files are the plan: nothing outside the repo is.

## The farm

A mixed upland-edge farm of about 68 ha (870 by 830 m), about seven times today's: sheep on the hill, suckler cattle on the river meadow, six arable fields in rotation, grass for hay and silage. The farmstead is in the middle at the head of a drive off the lane. The neighbour and Nether Thornby are across the lane. Back Lane, an old single-track road, loops round the farm's north, west and south, and crosses the Moor, the open common beyond it where the flock summers. One A-road runs down the valley to the east; beyond every edge is far landscape you see but never reach. Field names are dealt per farm from the `farmSeed`; the names below are examples.

| Place | What it is for | Today | Issues |
| --- | --- | --- | --- |
| **The farmstead** | The house, a concrete yard and every building you use daily, all within about 80 m of each other | Moves: the barn and yard are in the far south-west corner, the Dutch barn and cars 250 m away | |
| Farmhouse, garden, orchard | Outside only at first: kitchen door, lit windows, washing line, kennel. Hens and pig in the orchard | New | |
| The barn | The workshop: bench, boards, bell, toolbox. Bigger, one pair of doors | Moves | #613, #503, #465, #329, #246, #212, #169, #171 |
| Machinery shed | Trailers, mower, harrows, sprayer, splitter, nose-out | New | #617 |
| Dutch barn and stackyard | Hay and straw, where they're used | Moves from the lane gate | |
| Cattle shed, silage clamp, muck heap | Winter housing; the muck job's source and the silage job's destination | New | #145 |
| Grain store | Where the harvest goes | New, with the crops | |
| Sheep pens | Gathering, sorting, shearing, on the way to the hill | New | #91, #139 |
| Where the cars park | Beside the farmhouse | Moves from the Dutch barn | #601, #304 |
| The scrap corner | Behind the machinery shed: dead machines, tin, tyres, nettles; somewhere to find a part | New | |
| Room to turn | A clear circle 25 m across in the yard for an articulated lorry (16.5 m): the livestock wagon, grain lorry, feed lorry and fuel tanker. Its middle is at plan (478, 355), the drive's line its north side; the lorry comes up the lane, turns in at the drive's 12 m bellmouth, turns round on the circle and backs to the sheep pens' ramp (the tail at plan (460, 383), facing north) or the grain store's door (plan (582, 367), facing west) | New | #816 |
| **Home Ground** | The field for messing about: the Home Loop, jump, cones, line-up, bonfire | Changes: the grass field stops being the yard and job field too | #616 |
| **Hollow Wood** (north-west) | The Hollow Run, the Fern Trail, the log yard at its gate | Moves as a piece | #231, #232, #560, #561 |
| **The Old Pit** (north-east) | The farm's disused gravel pit and the pit climb, with its own gate onto the lane and one from the stone track | Moves from behind the barley | #558 |
| **Six arable fields**: North Field, Top Field, Lane Field, Long Piece, Far Field, South Field | Cereals, beans and rape in rotation through the year, with grass headlands to ride. Far Field has a small field pond about 14 m across with two alders on its low east side (willows until #955), at plan (160, 530), with an uncropped margin round it (#815) | Today two stubble fields, stubble all year | Crops phase |
| **Hay Meadow** | Shut up in spring, mown and baled in summer, grazed after | Moves out of the play field's corner | #323, #324 |
| **Low Ley** | Grass for silage, cut twice a summer; the wrapped bales the silage job fetches stand in it at plan (700, 545), and the harrowing is done on it until the crop year says otherwise (#691) | New | #93, #172 |
| **Brook Meadow** | Permanent pasture with the river through it; the cattle in summer | Changes: today's small hedged riverside meadow | #565, #563, #564 |
| **Wet Meadow** | The pond, the oaks, the reeds (its own pond: Far Field's is a different, smaller one) | Moves as a piece | #147 |
| **Sheep Field** | The in-bye: walled, better grass by the yard where the ewes lamb and come into the pens. Terraces, stile, field barn | Moves as a piece | #622, #623, #624, #625 |
| **The Moor** | Common grazing beyond Back Lane up to the ridge wall: heather, bracken, rocks, the spring the river rises from, the trig pillar. The flock goes up through the moor gate in summer. Back Lane crosses it unfenced between cattle grids; a ladder stile in the ridge wall leads to Upper Thornby (crossing it turns you round) | New | |
| **Hill Pasture** | The flock's rough grazing all summer, too steep to plough or cut. The electric fence splits it so they graze one half then the other. The banks, the climb, the flask rock, the shepherd's hut | Moves as a piece | |
| The green lane and the ford | From Home Ground down to the stream and the hill. The lane is a field of its own, a 9.2 m strip between Far Field and the Sheep Field (corners `pe` and `re`), hedged either side and open at its foot to the ford | Moves | |
| **The drive** | Old tarmac patched and broken to gravel at the edges, about 290 m, open to the fields either side, a cattle grid at the lane, the farm sign | Changes: today's hedged farm road with the grid in the middle | #568, #570, #214 |
| **Footpaths and the bridleway** | A public footpath from the village bridge along the river, over the hill and across the Moor to Upper Thornby; a bridleway from Back Lane past the wood. Stiles, kissing gates, bridle gates, waymarks, fingerposts | New | |
| **Water and drainage** | A spring tank on the hill feeding a trough in every grazed field; ditches on the low ground, culverts, drain outfalls | New | #163 |
| **The 11 kV line** | Poles across Lane Field to a transformer by the farmhouse; telegraph poles along the lane | New | |
| **Tracks** | A stone track north to the pit and south to the river bridge; a grass track round the inside of the boundary, outside the Old Pit's fence, which leaves the boundary on Hill Pasture too: the banks on the hill's west side are 33 to 39 degrees, too steep for a track, so it comes down the gentle east end at about plan x 398, beside the climb, and runs west along the foot to the green lane's ford, leaving the hill's west side and the west half of its top without a track (Jamie, 25 November 2026, #1061); headlands round the arable | New | #1061 |
| **Back Lane** | The old road over the hill: single-track tarmac with passing places, a ford, about 3 km, a loop that leaves the lane at the north and rejoins it below the village. A footpath off it climbs to Upper Thornby | New | |
| **The lane** | A two-lane road other people use (Jamie, 19 November 2026: not single track, so it differs from Back Lane): a dashed centre line, other gateways, a pair of cottages, a postbox and bin stand at our drive. It meets the A-road in the north; in the south it runs straight on out of the valley towards Haddon. A footway on its east side from Nether Thornby's sign to the street, broken at the bridge. The neighbour's cows walk it to milking | Changes: today shut by invisible walls | #122, #1520 |
| **The A-road** (the A6847) | One main road down the valley east of the village, curving. The lane in the north and the village street meet it; pull out onto it and the picture fades and turns you round facing home, with a girl's line if she's with you | New | |
| **The neighbour's** | A dairy farm across the lane: parlour, collecting yard, bulk tank, the milk tanker each morning, her herd walking the lane twice a day. Her gateway a little up from our drive, her fields behind | Moves from our side of the lane | #569, #315, #122 |
| **Nether Thornby** | Across the lane at a junction where the brook runs under a bridge, on past the north of the village and into a pipe under the A-road at (1286, 662). It builds up as you arrive: a small farm, 80 m of fields, the 30 signs at plan z 562, three houses in a row (z 569 to 640), the bridge, then the garage at the back of the corner of the street, facing the lane over its forecourt (x 910 to 931, z 668 to 711), with a way in off the lane and a way out onto the street. The street runs east to the A-road in easy bends, 10.6 m south of a straight line at x 1042 and 7 m north of it at x 1156, past the pub, the green with its war memorial, the shop, the cottages and the hall, with the playing field behind and the church at the end; its tower is seen from the farm and its bells heard across it | Moves from a dead end on our side. Since the move: the houses and signs 81 m south, and the garage from z 592 to the corner (#1520). To come: the street's bends, with the shop, the green and the houses moved to them (#1537) | #361, #362, #536 to #544, #1520, #1537 |

## Rules the plan keeps

- **Daily walks stay short.** Everything the girls walk to every day is within about 80 m of the yard, however big the fields get.
- **One job per field.** A job happens on the field whose job it is (hay on the hay meadow, spraying on whichever crop needs it), never on a patch of a field that does something else.
- **Places are on the plan before they're built.** An issue that puts something in the world names its place here. If none fits, change the plan first.
- **No invisible walls.** Every way off the map turns you round where it leaves: at the A-road's junctions (the lane north, the village street), where the lane runs on south out of the valley towards Haddon, and at the ladder stile in the ridge wall. Each road visibly carries on into the far landscape. A field edge is a hedge, wall, fence or gate.
- **Boundaries say what they keep in.** Hedges round the arable, drystone walls on the hill and the sheep field, post-and-rail round Home Ground, wire where stock graze.
- **Every field has a landmark** of its own (a lone oak, old gateposts, a roller in the corner), and something tall is seen from every gate: the church tower, the Dutch barn's roof, the trig pillar, the power line.
- **Every place names its sound**: what you hear there (birds, water, the road, stock, wind, the church bells).
- **The animals have a year as the crops do**: where the flock and the herd are, and what needs doing, follows the calendar.
- **We see far and never see the edge.** On a clear day the view reaches about 1.5 km; beyond every edge is far landscape. The view distance is a setting.
- **The frame holds at any size.** The ground is drawn in tiles, fine near you and coarse far off; hedges and set pieces have far versions; every area has a budget spot in the smoke test.

## The phases

Each phase is a GitHub milestone, kept in `.github/settings.yml`. `/todo` takes a `🔜 next` issue first, then the lowest-numbered issue in the earliest open milestone whose `Depends on:` line names only closed issues. Work that doesn't depend on where things are (the girls, the vehicles, the engine, sound, items) is in the **alongside** milestones, 6 to 12, grouped by what it is about. `/todo alongside` takes the earliest of those while the map's phases run, and plain `/todo` runs on into them once 5 is done; then 13 · Polish, and Ready for players comes after them all, as 14. A find or an idea goes in a map phase only when that phase's work fails without it; otherwise it goes in the alongside milestone it is about, or in Polish. The vehicle reviews are the exception: they are a phase of their own, 4 · The vehicles, so they come before the cohesion passes. Milestones run by the number their title starts with. An issue that puts something in the world isn't started before its phase.

### 0 · Foundations

Nothing new to see; everything after this depends on it. **Closed on 9 November 2026,** after three reviews.

New:

- #661 Place everything in a building or yard from its building, so a piece moves as one
- #662 Make fields shapes, not boxes
- #663 Keep a layout version in the save, so a new map resets where things were and keeps everything else
- #664 One road network: the lane, Back Lane, the village street and the drive
- #665 Build the ground in tiles, sized from the layout: fine near you, coarse far off
- #666 Keep wear, mud, ruts, frost and snow working over a bigger farm
- #667 Give hedges and walls a cheap far version
- #759 Paint the ground sharp at full size, and build the tarmac map only near roads
- #760 Stop the smoke test timing out on CI while the game loads
- #764 Let the girls choose again, stop the radio throwing, and make the checks able to see both
- #767 Run far more of the game in the smoke test, fail if that share falls, and check the methods the hosts call

Existing: #126 (split up `game.js`), #219 (old saves keep loading), #360 (rewritten: the farm map drawn from the layout, with the key clear of it; #319 folded in), #384 (bare-block test and shot tool), #597 (a steady draw-call count).

### 0 · Running well

Not a phase of the map: how fast and how smoothly the game runs, taken before the map's phases because everything built after it costs what this leaves unfixed (`docs/decisions/performance.md`, "After the spike"). Opened on 10 December 2026.

- The waste the measurements of that day found: #1781 (the seat belts built every frame), #1782 (the smoke asking the whole terrain), #1783 (a vehicle built for the lane in one frame), #1784 (materials' programs worked out every frame, and the mirrors)
- Nothing built in a frame of play: #1429, #1641, #1642, #1761
- The checks that keep it so: #1785 (allocation in the perf tool), #1786 (a record of each play), #1787 (the smoke test fails on anything built in play), #1788 (a `Cost:` line on issues)
- The target: #1779 (an ordinary laptop, measured on the Mac with its CPU slowed) and #1780 (a report anyone can run on their own machine)
- The closing check: #1799 (the game measured against the target, with a minute of play, and go or stop from Jamie on a second round)
- The second round, from that check (each with a kill line): #1817 (shaders and the spawn's ground tiles before play), #1818 (the girls' belts laid before play), #1819 (the still merge in slices), #1820 (the mirrors), then #1429 (the car whole and its sound steady from the click)

### 1 · The moved places

Was "1 · The new map". The moves are done and the new farm is the default (#692), so what is left is bringing each moved place up to the bar: the bugs its walk found, filed here as they are found. It closes when every walk of its places passes, and stays apart from 2 so the fixes come before anything new is built beside them (#1795).

How it began: a review of each existing area first, then the moves. A review walks the area, lists what to change, optimise or fix, gathers that area's open issues and its testing issue, and measures the frame there. Its findings go into that area's move, so each area is rebuilt once. A plain bug that would survive the move is fixed straight away.

New reviews:

- #668 Review the barn and yard before the move
- #669 Review the grass field (Home Ground) before the move
- #670 Review the stubble fields, the farm road and the Dutch barn before the move
- #671 Review Hollow Wood before the move
- #672 Review the gravel pit before the move
- #673 Review the wet meadow and pond before the move
- #674 Review the sheep field before the move
- #675 Review the green lane, the ford and the stream before the move
- #676 Review the hill pasture and the shepherd's hut before the move
- #677 Review the river and its meadow before the move
- #678 Review the lane and its traffic before the move
- #679 Review the neighbour's farm before the move
- #680 Review Nether Thornby before the move

New moves:

- #681 Lay out the new farm: its outline and fields, with names dealt per farm
- #682 Move the farmstead to the middle of the farm
- #683 Move Hollow Wood to the north-west corner
- #684 Move the hill side as one: the hill pasture, the sheep field, the wet meadow, the green lane and the ford
- #685 Move the gravel pit to the lane, with its own gate onto it
- #686 Back Lane: a winding single-track loop round the farm
- #687 The A-road down the valley: pull out onto it and you're turned round
- #688 Move Nether Thornby across the lane to a junction on the brook
- #689 Lay the stone track, the boundary track and the headlands
- #690 The girls on the bigger farm: routes, how far they walk, where they wait
- #691 Put the jobs on the new fields
- #713 The Moor: open common grazing beyond Back Lane, up to the ridge wall
- #708 See further on a clear day, with a far landscape beyond the map's edges
- #692 Open the new farm: make it the default (the breaking release; until then the new map is built behind `?layout=2`, with a piece not yet moved left at today's numbers)

Existing: #565 (rewritten: Brook Meadow), #568 (rewritten: the drive), #569 (the neighbour across the lane), #616 (drag races on the drive), #615 (girls stuck behind the Dutch barn), #614 (the fuel bowsers), #558, #311, and the village fixes #386, #536, #537, #539, #542.

### 2 · The farmstead and the missing parts

New:

- #693 Build the farmhouse and garden, with the orchard, hens and pig
- #694 Build a cattle shed, a silage clamp and the muck heap behind them
- #695 Build the sheep pens on the way to the hill
- #696 Give each field the boundary that keeps its stock in: hedges, walls, rails and wire
- #709 Public footpaths and a bridleway across the farm, with stiles, kissing gates and waymarks
- #710 Water for the stock and drains for the land: troughs, a spring tank, ditches and culverts
- #711 An 11 kV line across the fields to the farmstead, and telegraph poles along the lane
- #712 The scrap corner behind the machinery shed, where a part can be found before it's bought
- #715 Build Nether Thornby's church, its tower seen from the farm and its bells heard across it
- #716 Nether Thornby's village hall, playing field and war memorial

Existing: #613 (bigger barn), #617 (machinery shed), #145 (cattle), #622, #624 (the sheep field's wall and barn). Moved in from 1, as they add new things rather than fix what is there: #832, #1421, #1538, #1549, #1551. #835 (the texture of the fences, gates and grid) and #845 (gaps where a gate meets a hedge) moved in from 1 on 25 December, as both wait for #696.

### 3 · Crops

New:

- #697 The crop year: each arable field ploughed, drilled, growing and ripe through the seasons, the rotation dealt per farm and saved
- #698 Plough and drill the arable fields behind the tractor
- #699 Harvest: the contractor's combine, carting grain to a new grain store, and the straw baled
- #707 The animal year: the flock and the suckler herd move through the seasons as a real farm's do

Existing: #323 (haymaking by the season), #324, #148 (scarecrow), #216 (hedge cutting), #143 (topper), #234 (more of the farm seasonal).

### 4 · The vehicles

Each vehicle reviewed in turn, critically, with what's wrong fixed in its own PR or filed. The location reviews in The new map are the pattern; these fix rather than hand over. Before the cohesion passes, so those include the fixes (#777).

New:

- #778 to #797: one review for each vehicle, the Farm 300 first as the detail kit's yardstick, then the Bruin, RB300, Hornet, Adder, Shepherd, Asp 50, TZ 65, T185, Clipper 12, Ursa 450, Plover, the rusty barn find, Hartley 35, Yak, Tor, Crag, Finch, Griffin and Vauclair
- #798 The trailers and implements

### 5 · Pulled together

The cohesion passes, on the finished map.

New:

- #714 The neighbour's dairy herd walks the lane to milking twice a day

Existing: #412, #413, #414, #415 (with #252 folded in or first), #423, #424, #425, #589, #218.

### 13 · Polish

Finds and ideas that no phase's work fails without and that no alongside theme takes: a recheck's small finds, a walk's niggles, a nicer way to do something that already works. Added on 25 November 2026 (#1181), when the map's phases were filling with them faster than they closed. Plain `/todo` takes it after 12; `/todo alongside` doesn't.

### 14 · Ready for players

New:

- #700 Pick the graphics quality for the machine on the first run
- #701 A settings screen: sound levels, mouse, quality and subtitles
- #702 Subtitles for what the girls say
- #703 A crash screen that says what happened and keeps the farm
- #704 The first ten minutes for a new player
- #705 Make sure it runs on the browsers and machines people have
- #706 A smaller download and a faster first load

Existing: #173 (more than one farm, and export), #237 (the version in the game), #175 (smaller voice banks).

### 6 to 12 · Alongside

Everything else open that doesn't depend on where things are, split from the one Alongside milestone on 15 November 2026. Taken with `/todo alongside` in this order, or by number. Held back as now: the `💤 later` issues.

### 6 · Engines and sound

How each engine sounds as it revs (#852 to #859) and how it heats (#860 to #865), new faults you hear, footsteps and voices under a helmet.

### 7 · More from the vehicles

What the vehicles can do and how they wear over days: trailers, more than one of a model, snow chains and a blade, rust, cracked plastics and a previous owner's bodges. Fixes a review in 4 finds that are already here are ticked off there, not filed again.

### 8 · The workshop

The tool kit, the bench menu, spare parts, the manual, and working on a vehicle with your own hands.

### 9 · How the girls move

Their bodies, faces and hands: walking, riding, climbing and signalling, and nothing poking through a seat, a floor, a belt or a polo.

### 10 · What the girls wear

Their clothes and layers (#868 to #874 among them), and how being cold or soaked shows on them.

### 11 · The girls' days

What they do, remember and decide: birthdays, running jokes, days only one comes, games and treats, and the bugs in how they act.

### 12 · The world and you

The dog and the cat, a hot day, low sun, the days of the week, and you getting wet and muddy.

## How work stays joined up

- **Milestones** decide the order, not issue numbers.
- **Every issue has a "Where it fits" section**: its place on this plan (or "not placed"), and the systems it ties into: the girls, jobs and money, the save, the map, and how a player finds it. `/idea` writes it and `/todo` reads it in its plan step.
- **`/idea` checks this plan** for anything placed in the world, and puts each new issue in a milestone.
- **`/tidy check` compares the layout with this plan** and files what has drifted.
- **This plan changes in its own PR**, with a line in `docs/decisions/world.md`, before work that needs the change. The PR changes this file and the map page's numbers together and re-renders `docs/farm-plan.svg`.

## The issues

The plan was filed as 57 new issues on 7 and 8 November 2026: #660 for this plan and its process, 8 in Foundations, 26 in The new map (13 reviews, 12 moves and opening the new farm), 10 in The farmstead, 4 in Crops, 1 in Pulled together, 7 in Ready for players. Ten of them (the view, the Moor, footpaths, water, the power line, the scrap corner, the church, the village hall, the animal year and the dairy herd) were added on 8 November.

Four were rewritten: #360, #565, #568, #569. #122, #145, #569, #681, #682, #687, #688, #690, #692, #696, #697, #699 and every review were added to on 8 November (each review names its landmark and its sound).

#708 moved from Foundations to The new map on 9 November: the far landscape starts at the new map's edge, and #692 now depends on it. The review of Foundations added #759 and #760 the same day. Its second review added #764 and #767, and Foundations closes after them.

On 15 November the 124 issues in Alongside were split into 6 to 12 (Alongside was renamed 6 · Engines and sound, and 6 · Ready for players became 13). Five that fix places the new map rebuilds moved to 1 · The new map: #828, #829, #837, #846 and #847.

On 25 November 13 · Polish was added for what no phase waits on, and Ready for players became 14 (#1181). 32 issues moved out of 1 · The new map and 65 out of 2 · The farmstead, to Polish or the alongside milestone each is about, as the sort on #1181 lists them; the rest of 2's old existing list (#570, #601, #623, #625, #404, #465, #503, #329, #246, #212, #169, #171, #161, #166, #213, #214, #215, #167, #168, #146, #147, #172, #124, #163, #337, #338, #340, #341, #342, #230, #232, #560, #315, #122, #331, #393, #361, #362, #544, #547, #548) and #392, #540, #541, #543, #561, #563 and #564 from 1's are among them.

On 10 December 1 · The new map was renamed 1 · The moved places, as its moves were done and what was left was the walks' fixes (#1795). It was kept apart from 2 rather than folded in: `/todo` takes the lowest number in the earliest milestone, so merged, the new buildings would have come before the fixes. #845 and #615 moved to 1, #993 to 0 · Running well, and #832, #1421, #1538, #1549 and #1551 to 2.

Turned down on 8 November: a pheasant shoot, or any shooting (`docs/decisions/ideas-turned-down.md`).

Closed: #319 (folded into #360), and the testing issues #388, #389, #390 and #553 (Nether Thornby is tested again after its move).
