// The FAQ's "Keeping them running" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write
// an answer.

export const FIXING = {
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
          it up in front of you. The Shepherd's is shut in its case, so you only see it with the case off for a job: listen for it slapping instead.`,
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
      a: `Sit on the back of a parked quad (look at its back seat and press <kbd>Space</kbd>) and let one of them come and drive you. Most of her drives with you aboard go to see something when there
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
      a: `Pick up the red toolbox from the workbench, take it to a switched-off quad (or a running one with nobody on it, for the idle, the mixture, the throttle stop and the tyres) and press <kbd>E</kbd>: it goes down open at your feet beside it. There is no panel: every job is on the
          quad's own parts, and while it stands open every part it has a job on glows softly, so you can see where to look. Look at a part and the prompt names its job (<kbd>E</kbd> starts it), or, where a part has several (the pod mount, the battery), <kbd>E</kbd> opens a
          wheel of them with what the part reads now. Then the job is done by hand there, with the tools from the box. You can plug a puncture (with a tyre plug from the kit in the toolbox, or a spare inner tube if the kit is empty),
          swap the belt on a quad that has one rather than a gearbox (using a spare from the rack), oil the cable, clean the carb, nip up the engine mounts or put a chain back on and oil it. Servicing it, nipping up the mounts, cleaning the battery terminals, tapping the starter, stripping a nipped-up
          engine down, cleaning the air filter, bleeding a diesel, pumping out the tank and draining the water at the tap are each done by hand on the vehicle itself. "Clean the battery terminals" scrubs the posts with the wire brush and does clear the fault completely. The other quick fixes leave a mild fault behind; for a proper job, use the workbench, which has one for each: "Free and oil the throttle cable" and "Change the drive belt" for the cable and the belt. Each fix does its job if there is one and
          otherwise says all is well, so it doesn't give a fault away. On a four-wheeled quad the battery, its terminals and the air filter are under the seat:
          take the seat off first (<kbd>E</kbd> at the back of the quad), and their parts show once it is off; a car's engine jobs wait for its bonnet up, the Yak's for its bed tipped.`,
      tip: 'Put the toolbox down by a switched-off quad, then look at a part: E starts its job, or opens a wheel of them.',
    },
    {
      q: 'How do I find the parts the toolbox has a job on?',
      a: `Put the toolbox down open by the vehicle: every part it has a job on glows softly, pulsing in the same orange as a job's own part, right where it is. A small part
          on a bigger one lights up what it sits on: a tyre valve its tyre, the starter motor and the engine mounts the crankcase, the pod clamp the dash. The glow is never seen through the bodywork,
          so a part under the tank or the bonnet shows only from where you can see it: walk round, take the seat off or lift the bonnet. Holding something, only what you can
          still use glows (with the foot pump in your hands, the punctured tyre). The glow goes as soon as you pick the box up or shut it, get on, open the bench or start a job,
          when the job's own part glows instead.`,
      tip: 'Put the toolbox down open by a vehicle and every part it has a job on glows.',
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
      a: `Put the toolbox down by it, switched off, and look at the plug cap (a diesel's drain plug) for "Service it". It is done by hand on the engine, with a new spark plug you fetch off the parts rack in the barn and carry out, in your hands or in the toolbox (a car takes four, one at a time): <kbd>E</kbd> on the plug cap
          pulls it off, the plug spanner held on the plug undoes it and you look at the old one, the feeler gauge held on the new one sets its gap (let go at the click, or it closes up too
          far and runs rough), <kbd>E</kbd> screws it in and the plug spanner held nips it up. On a four-stroke you dip the oil at the end. A diesel's service is its oil change: the 13 mm
          spanner held on the drain plug under the sump lets the old oil out into the drain tray, held again does it back up (past the click it strips and the new oil weeps out), <kbd>E</kbd>
          held at the filler pours the new in to the top mark, and <kbd>E</kbd> on the dipstick checks it. A car's four plugs are done one after another. It clears the wear and leaves it as
          sweet as it gets. The bench's "Full service" is the bigger job.`,
      tip: 'Service it from the toolbox: a new plug, its gap set with the feeler gauge, and the oil dipped.',
    },
    {
      q: 'My two-stroke has nipped up. How do I strip it down?',
      a: `Put the toolbox down by it and look at the plug cap: "Strip it down" is on its wheel with the service and the plug change, done by hand on the engine: the socket set held on the head nuts takes the head off, <kbd>E</kbd> on the barrel eases it up
          off the piston, <kbd>E</kbd> held on the piston rubs the scuffing off with emery, <kbd>E</kbd> eases the barrel back down and the socket set does the head nuts up evenly (let go at
          the click, or a stud strips). Top the oil up before it goes again. One seized solid is refused: it wants a new piston and rings at the bench ("Rebuild the top end").`,
    },
    {
      q: 'Where are the tools, and why won\'t a job start?',
      a: `Every job needs its tools to hand. The toolbox holds the plug spanner, the 10 mm and 13 mm spanners, the feeler gauge, the pliers, the tyre gauge, the flat screwdriver and the wire brush,
          loose in its trays: they show when it stands open by a vehicle. While the toolbox is on the workbench they hang on the tool board over it instead, each on its own painted outline, so they are easy to take; pick the box up and they go back in it, put it back and they hang again. The rest live on the board, each on its painted outline: the tyre levers, the foot pump, the socket set, the
          cross-head screwdriver, the hammer and the points file. At the bench, what is in the box, on the board or in your hands is to hand; out in the field, only what is in the box you carried.
          So a puncture in the field wants the foot pump fetched from the board and put in the box first (and the socket set and the tyre levers too if it needs a tube rather than a plug) (<kbd>E</kbd> on one takes it down, <kbd>E</kbd> at the toolbox puts it in).
          A job without its tool says which one it wants and where it is, and the bench crosses that tool's name through. With the toolbox standing open, <kbd>E</kbd> on a tool in its trays
          takes it out into your hands (a board tool you put in the box lies in the well: <kbd>E</kbd> there, and a wheel if there are several; put the box back on the bench and it hangs on its outline again). A tool you put down (<kbd>G</kbd>) and leave is missing next time, and in long grass you have to nearly tread on it to see it.
          Amy puts a tool left lying back on its outline or in the box. Jess borrows one off the board now and then and keeps it till you ask her for it on her wheel; if you don't, she leaves it on the bench in the end, not on its outline.
          The farm remembers where every tool is.`,
      tip: 'A job won\'t start? It names the tool it wants: in the field it has to be in the toolbox.',
    },
    {
      q: 'Why is the toolbox shut on the workbench, and where are its tools?',
      a: `On the bench the toolbox is for carrying: its own tools hang on the tool board over it, each on its own painted outline beside the board's, the spanners by size with their sizes on tape under them. Take one down
          with <kbd>E</kbd> and hang it back with <kbd>E</kbd> at the board, as a board tool. Through a job by hand you began at the bench the box stays shut, and says so if you look at it. Pick it up when you go out and its
          tools go into its trays with it; put it back on the bench and they hang up again. A tool in your hands, left lying or borrowed by Jess stays where it is. Out in the yard it opens on its trays by the vehicle, as ever.`,
      tip: 'On the workbench the toolbox\'s tools hang on the board over it. Pick the box up and they go in it.',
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
      a: `First fetch the foot pump: it lives on the tool board over the workbench, not in the toolbox (<kbd>E</kbd> on it takes it down). Carry it in your hands, or put it in the box
          (<kbd>E</kbd> at the toolbox), and take the box to the vehicle. Put the toolbox down by it, switched off, and press <kbd>E</kbd> on the flat tyre for "Pump and patch the tyres"; without the pump to hand
          the tyre says where it is instead. Holding the pump, the tyre's valve tells you the same: it pumps the tyre up, but it won't hold until the puncture is mended. You plug it by hand on the punctured tyre, which glows:
          <kbd>E</kbd> on the tyre with empty hands runs a hand round the tread to find the hole, hold <kbd>E</kbd> to work the reamer from the plug kit in and out of it, <kbd>E</kbd> again pushes a tyre plug in,
          then take the foot pump and hold <kbd>E</kbd> on the tyre valve, letting go when it clicks: pump on past that and the plug blows back out. It leaves a puncture milder
          than a spare inner tube does, but it is still a quick fix, so the workbench does it properly. The kit is topped up each morning. With it empty the job has you put a spare inner tube in
          instead, the wheel off and on with the socket set and the tube in with the tyre levers, all of which must be in the box; that is left rough until the bench too.`,
      tip: 'Fetch the foot pump from the tool board, then "Pump and patch the tyres" on the flat tyre with the toolbox by it.',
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
      a: `Drive into the yellow bay in front of it, switch off (or leave it running and get off, for the idle, the mixture, the throttle stop and the tyres), look at the bench and press <kbd>E</kbd>. The full service is at the top, and the jobs are in four groups, engine, wheels and brakes, electrics and body: <kbd>W</kbd> and <kbd>S</kbd> walk through them all, <kbd>&larr;</kbd> and <kbd>&rarr;</kbd> jump a group, or point with the mouse, and <kbd>E</kbd> or a click starts one. There is a new plug,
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
      q: 'Does the game stop while the bench menu is open?',
      a: `No: the farm, the girls and the sound go on behind it, and the mouse is let go so you can point at a row. As the menu shuts, on <kbd>B</kbd> or as a job by hand
          starts from it, the game takes the mouse back without stopping, so a running engine's note carries straight on. Only if the browser won't give the mouse back does the
          card come up, to click and play on.`,
    },
    {
      q: 'What is the box at the end of a step on the bench?',
      a: `It names the tool that step needs: a spanner for nuts and bolts, a screwdriver for screws and hose clips, the plug spanner, the jack, the feeler gauge, the hoist and so on.
          The tool has to be to hand (in the toolbox, on the tool board or in your hands), or the job won't start and says where it is. A step done by hand has no box.`,
    },
    {
      q: 'How do I change a spark plug by hand?',
      a: `On every vehicle with a spark plug the plug job is done on the vehicle itself rather than in the bench menu: choose "Change the spark plug" and the menu goes. The line under
          the crosshair says the step, where its part is and what it wants, and the part glows (a look near it is enough). Look at the plug cap (on the Farm 300, on the left of the cylinder head) and press
          <kbd>E</kbd> to pull it off. Take the plug spanner (from the toolbox, or ask a girl for it), look at the plug and hold <kbd>E</kbd> until it is out:
          it comes out in your fingers to look at, and <kbd>E</kbd> lays it on the bench (<kbd>B</kbd> puts it back in and stops the job). Put the spanner down
          (<kbd>G</kbd>), fetch a new plug off the parts rack (it glows there; <kbd>E</kbd> on it takes one into your hands), press <kbd>E</kbd> on the hole to screw it in by hand, then the plug spanner again and hold <kbd>E</kbd> to nip it up,
          letting go when it clicks snug. While the job is on, the other parts of the quad a job works on (the drain plug, the tappet covers, the battery
          terminals and the air box clips with the seat off) are named when you look at them, but nothing you do there counts towards the plug. A car has four
          plugs under its bonnet, so lift the bonnet first and change them one after another, each with a new plug from the shelf; only the first old one is held
          up to look at, and on the Griffin the black engine cover comes off while you work. Out in the yard, the toolbox's "Change the spark plug" does the same
          job with what is in the box, and the old plug goes in your pocket. Other bench jobs are still done in the menu, and are being moved over a few at a time.`,
      tip: 'Every plug is changed by hand: cap off, the plug spanner on the plug, hold E. A car has four, under the bonnet.',
    },
    {
      q: 'On a job by hand, where does the new part come from?',
      a: `Off the spares shelf, fetched by you. When a step fits a new part (a spark plug, an inner tube, a drive belt, a main jet, a piston and rings, a sump gasket, a wheel bearing, a valve core or new tyres),
          <kbd>E</kbd> on its place with empty hands says to fetch one from the spares shelf, and the part glows on the parts rack (tyres on the tyre rack) until you have it.
          Look at it there and press <kbd>E</kbd> to take it into your hands, held in view as a tool is: it comes off the count then. <kbd>E</kbd> on the rack again puts it back and the count
          goes back up. Carry it to the vehicle and press <kbd>E</kbd> on the step's part to fit it. Where the step is done with a tool (the tyre levers, the hammer), <kbd>E</kbd> first lays the
          part ready by it, then the tool does the step. <kbd>G</kbd> puts it down at your feet; <kbd>E</kbd> on the toolbox puts it in, and <kbd>E</kbd> in the open box's well takes it out again,
          so it can go out to the yard with the box. Stop the job and you keep it in your hands; one laid ready goes back on the shelf. With none left the step says so and where to order one.
          A tyre plug for a tubeless puncture is the toolbox's own kit and is not fetched. The bench menu's own jobs and the girls' jobs take the part off the shelf at the step, as before.`,
      tip: 'A new part is fetched off the parts rack (it glows) and carried to the job. E on the rack puts it back.',
    },
    {
      q: 'On a job by hand, how long do I hold E?',
      a: `Watch the hold meter under the prompt while <kbd>E</kbd> is held. It fills as you hold, and the green band on it is where letting go is good: doing a screw or a
          bolt up, short of the band it is still loose (the fill is a thin strip and it says "Loose"), in the band the fill is full height and it says "Good", and the
          hatched part past the band is too tight, where the thread strips. Hold past the band and the step is spoilt there and then: the meter stays up a moment while
          you still hold, its fill striped into the hatched part and saying "Too tight", so you can see why. A pour or a soak says "Not yet" short of the band and its own
          words past it ("Left in too long").
          The bar and its band are the job's own: let go in the green and the step is done right, whatever the job. A step with no band (undoing something) just fills
          to its end. Setting the idle or the tyres, the meter shows where the setting is along its travel instead, with a dark mark where it came from and a hatched
          end where holding on forces it. The meter goes as you let go, and while a screen (the manual, the bench menu, the map, the help) is open.`,
      tip: 'On a job by hand, let go of E while the hold meter under the prompt is in its green band: before it is loose, past it too tight.',
    },
    {
      q: 'On a job by hand, can I hear when to let go?',
      a: `Yes. Each step sounds like what it is, from where the part is. A screw ticks round as the screwdriver turns it, the ticks slowing and ringing higher as it
          tightens, and gives a short creak as it comes into the meter's green band; a spanner goes on in quarter turns with a knock each time it goes back on the
          hex; the socket set drives and its ratchet clicks coming back, straining and clicking quicker once it is tight. So "good" is the creak, with the latch's
          click beside it. A stripped thread crunches and a rounded hex skids. A pour runs into the filler with its note rising as the level comes up, glugs from the
          bottle and drips when you stop (oil slower and lower than coolant). A cap pops off and twists back on, a plug cap or a rubber boot squeaks, and a part laid
          on the bench knocks for what it is made of. "Workshop sounds" in the Tune tab has each one's level, and the console's <code>byhand sound screw</code> (or
          any of them by name) plays one.`,
    },
    {
      q: 'On a job by hand, do I have to aim right at the part?',
      a: `No: a look near the part is enough. Point roughly at it and it is the part you get, not the vehicle it is on, and when two parts are close together the one the
          step is on wins. The step's part glows from across the bay, so you can see where to go, and once you are stood at it whatever it sits on under the bodywork
          shows too, and on every job the bodywork between you and the step's part goes see-through. A look near a part the toolbox offers, when it stands open by a
          vehicle, is enough too: each is its own target, no two sit inside each other, and a part several jobs are on (the engine, at its mounts) is one target with a
          wheel of them. With no job on, nothing is cut away, so a part under the tank is pointed at through it.`,
      tip: 'On a job by hand a look near the part is enough, and the part the step is on glows from across the bay.',
    },
    {
      q: "Why won't E get me on the vehicle while I'm working on it?",
      a: `While a job by hand is on a vehicle, or the toolbox stands open by it, <kbd>E</kbd> on its bodywork does nothing, so a look that misses a part can't put you on it and
          stop the job. Its seat, bonnet and bed still lift, and what you are holding (the jump leads, the can, the hose, a battery) still goes on it. To get on, look at it and
          press <kbd>B</kbd> to stop the job, or pick the toolbox up.`,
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
          it there, and hold the flat screwdriver on its pod clamp to do it up, letting go at the click, or the clamp cracks and the pod turns on its mount. "Take the pod off": the flat screwdriver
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
          cable ties tight, and the pliers snip the tails. "Take the tarp off" (a barn find's) is all by hand, looking anywhere on the tarp: <kbd>E</kbd> for the ropes, then hold <kbd>E</kbd> to drag it off, then <kbd>E</kbd> to fold it.
          "Fit the snow blade" (the RB300): the socket set held on the mount plate between the front wheels, <kbd>E</kbd> slides the push frame on its hinge, the 13 mm spanner held
          on the angle pin, and <kbd>E</kbd> hooks the lift strap on the winch; taking it off, the strap, the hammer on the hinge pin and the socket set on the plate. "Free the
          seized kickstart" (the old bike): the 10 mm spanner on the clutch cover, <kbd>E</kbd> soaks the kickstart, the hammer taps it, <kbd>E</kbd> held works it, <kbd>E</kbd>
          greases it, the 10 mm does the cover up and <kbd>E</kbd> kicks it through. The wrong spanner slips; a nut or bolt past the click strips, a forced rod kinks, a forced drill
          runs the crack on, a tie pulled too hard snaps and a forced pedal bends. A step out of turn doesn't go and says why.`,
      tip: 'The snow blade by hand: the socket set on the mount plate, the 13 mm on the angle pin.',
    },
    {
      q: 'How do I pull the tarp off the old bike or the rusty quad?',
      a: `Start "Take the tarp off" from the workbench's menu, then go to the tarp and look at it: anywhere on it will do, its side, its top or an end, and the whole
          tarp glows while the job is on. With empty hands, <kbd>E</kbd> unties the old ropes, hold <kbd>E</kbd> to drag it off (keep holding until it goes), then
          <kbd>E</kbd> folds it, and it slides off to lie on the floor beside it. Looking at what pokes out from under it tells you to look at the tarp instead.`,
      tip: 'A barn find\'s tarp: start the job at the bench, then look at the tarp itself and press E.',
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
      q: 'What pressure should each vehicle\'s tyres be?',
      a: `Each kind runs its own, front and rear, and its page in the workshop manual gives them in psi and bar with how far either way is still in tolerance. A quad's are 4 psi all
          round (half a psi either way); a bike's 22 front and 26 rear; the ride-on mower's 10 and 14 (a psi either way); the tractor's 20 front and 14 on its big rears; the Yak's 15 and 18; and a car's 28 front and 30 rear
          (the rest, 2 psi either way). A tyre a quarter under its own pressure grips, rolls and bounces as a quad's does a quarter under, whatever it is on, so soft for mud means the same on all of them, and Amy calls a tyre
          soft at the same share under on every one.`,
      tip: 'A quad runs 4 psi, a car 28 front and 30 rear, the tractor 20 and 14. The manual\'s first page for each vehicle has its own.',
    },
    {
      q: 'What should I set the idle or the tyres to?',
      a: `What the workshop manual's specifications page says. It is the first page of every vehicle's chapter, straight after the contents: each thing you
          can adjust as it left the factory and how far it may be off (its tolerance), only what that vehicle has. The warm tickover, the tyres and the fuel are on
          every vehicle; the mixture screw only on a petrol carb, the main jet and the pre-mix on a two-stroke, the throttle stop and the rev limiter only on
          petrol, and the rpm the clutch bites at only on an automatic, whose clutch bites by itself. Set a thing inside its tolerance and it is as the factory left it. Out in the yard the idle screw's reading and each tyre valve's say
          "in tolerance", or how far out they are ("50 rpm high", "1.0 psi low"), against the same figures.`,
      tip: 'The first page of each vehicle in the workshop manual is its specifications: what to set the idle and tyres to.',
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
          the next morning: the compressor on the back wall beside the barn find, the parts washer at the end of the workbench and the pit in the floor of the big bay: a real hole about a metre and a half deep, in poured concrete, with steps and a grab rail at one end and a roll-up steel cover that winds over it. You can walk down into it, and a vehicle driven into the open part drops in. Each one puts right faults that nothing else can.`,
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
      a: `With its cover. The steel cover rolls onto a drum in a housing just under the floor at the end of the pit away from the steps, under a chequer-plate lid with its crank folded on top: look at the drum and hold <kbd>E</kbd> to wind the cover back off the pit, and hold it again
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
      a: `The compressor sets tyre pressures (about four times quicker than the foot pump), seals a leaking bead, changes a dud valve core and evens up tyres that the cold has shrunk or that are lopsided. The parts washer cleans a carb gummed with varnish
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
      q: 'What happens to the old plug or piston after the job?',
      a: `It lies on the bench where you put it down until you deal with it, and the job never waits for it. The scrap bin, an old oil drum with its top
          cut out, stands on the floor at the bench's end by the back wall. <kbd>E</kbd> on an old part on the bench picks it up, <kbd>E</kbd> on the bin
          throws it in with a clatter, and <kbd>E</kbd> on the bench lays it back; <kbd>G</kbd> puts it down on the bench if you are by it, or in your
          pocket if not. A job done from the toolbox in the yard puts the old part in your pocket: <kbd>E</kbd> on the bin with your hands empty throws
          every one you have pocketed in at once. Three old parts show on the bench and the last three thrown in lie on the bin's scrap; nothing about them
          is kept when the farm is next loaded. While you hold an old part your hands are full, so lay it down or bin it before taking a new one off the rack.`,
      tip: 'Old parts go in the scrap bin at the end of the bench: E to pick one up, E on the bin to throw it in.',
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
      a: `With the foot pump, anywhere. Take it down from its outline on the tool board over the workbench (<kbd>E</kbd> on it), walk up to any vehicle standing still with nobody on it,
          and look at a tyre valve: it says the tyre's pressure. Hold <kbd>E</kbd> there and you pump, a stroke at a time (half a psi a stroke on a quad, 2 psi on a car, the strokes coming quicker on a bigger tyre so it
          fills in the time a quad's does), the gauge read under the crosshair; let go at the pressure
          you want (a tap does nothing). Hold on past what the tyre is rated for and it is blown up too hard, as on the compressor's line. To let one down you need nothing at all: with empty hands,
          hold <kbd>E</kbd> on its valve and your thumb lets the air out with a hiss, a click at a time. The engine can be running for either.
          The compressor from the shed catalogue (see "How do I buy a compressor, a parts washer or a pit?") does the same about four times quicker, with the vehicle in reach of its hose in the barn:
          put the toolbox down by it and <kbd>E</kbd> on a valve starts "Set the tyre pressures", done a valve at a time on its line: hold <kbd>E</kbd> to air it, <kbd>Shift</kbd> with it to let air out,
          and tap <kbd>E</kbd> when the gauge is right to go on to the next. Without the compressor it goes on the foot pump (fetched into the box or your hands first) and your thumb instead,
          and with the pump not to hand it starts by thumb, where <kbd>E</kbd> lets air out and <kbd>Shift</kbd> with it pumps. Softer tyres grip better in mud, harder ones roll easier on the track.`,
      tip: 'Foot pump in your hands, hold E on a tyre valve to pump it up; empty hands, hold E to let it down. The compressor is quicker.',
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
      a: `A tyre let down too far (to about half what it should be: under about 2 psi on a quad, 15 on a car, read at its valve) squashes off its rim: the bars pull towards it and it drags. Pump it
          back up with the foot pump on its valve, or at the compressor. A slow puncture does much the same, and the gauge's reading shows it going down.`,
    },
    {
      q: 'Why does it knock when it is cold and then go quiet?',
      a: `That is piston slap. On an old, worn engine the piston is loose in its bore and clacks against the wall at idle and when you pull away. It goes
          as the engine warms and the piston swells to fit. It does no harm; it is just the engine's age. A service doesn't cure it, because the wear is in the
          piston, but a new piston and rings do: on the two-strokes that is the top-end rebuild at the bench, and on the Hornet the big-bore kit.`,
    },
    {
      q: 'What can I tune with the toolbox?',
      a: `The idle screw, the carb mixture, the throttle stop (screw it out for more top speed), the rev limiter, the clutch springs and the tyre pressures (on the compressor, or the foot pump without one), plus
          the main jet on a two-stroke, from the jet kit. Each part reads its setting, its stock value and what it does, and has one job that turns it either way. Each is done by hand on its part of the vehicle: see the next question.
          The idle, the mixture, the throttle stop and the tyres can be done with the engine running; the rest want it switched off.
          Taking the silencer off makes it louder, rawer and a little stronger. "Put it back to stock" puts everything back as it came.`,
    },
    {
      q: 'How do I change the idle, the mixture, the jet, the throttle stop, the rev limiter, the clutch springs or the tyre pressures?',
      a: `By hand, on the part itself. With the toolbox down by the vehicle, <kbd>E</kbd> on the part starts its one job, "Set the idle" and the rest (or pick it under Tuning
          in the workbench's menu), and the guide under the crosshair names each step and where its part is. The setting itself moves on a step you hold:
          hold <kbd>E</kbd> with the tool on the part and it goes a click at a time, the setting read out under the crosshair; hold <kbd>Shift</kbd> as well and it goes the other way.
          Let go and the job stays on, the setting where you left it and its reading still under the crosshair, so you can listen to the tickover settle and go again either way.
          While it waits, a line under the prompt's words says what each way does ("In: a faster, steadier tickover. Out: a quieter, lazier one" on the idle screw), so that is where to read
          what a setting does; with the steps on the card turned off it is left out, like the rest of the guide.
          When it is right, tap <kbd>E</kbd> on the part: that says it is done, and the job carries on to its next step or finishes. <kbd>B</kbd> looking at the vehicle stops the job, leaving the setting as it is,
          and walking away from the vehicle once you have turned it counts as done.
          The idle and mixture screws are on the side of the carb (on a diesel, the idle screw is at the injection pump), turned with the flat screwdriver.
          A new main jet goes in under the float bowl, which comes off with the cross-head. The throttle stop is on the throttle's housing on the bars (a quad's thumb
          throttle, a bike's twist grip; on a petrol car or the mower, beside the cable at the throttle's end): its locknut against the housing on the 10 mm spanner, the stop screw out past it.
          The rev limiter's plug is in the loom by the plug lead: pull it apart and turn its dial. The clutch springs are under the clutch cover, or on a
          CVT's drive pulley under the belt cover, on the socket set. The tyres are aired one valve at a time on the compressor's line, reading its gauge, or without it on the foot pump, about four times slower, and let down with your thumb.
          Hold on against the end of a setting's travel and you force it: a screw's slot strips, the limiter's dial snaps back against its stop, a tyre is blown up too hard.
          The idle, the mixture, the throttle stop and the tyres can be set with the engine running, so you hear the tickover come up or down a click at a time and
          see it on the rev counter where it has one: start it, get off (it keeps running), then put the toolbox down by it or open the workbench. A part whose jobs want it off says
          so, and so does its row on the workbench, greyed; everything else wants it switched off first. Moving it or getting on stops the job, running or not.`,
      tip: 'Tuning by hand: hold E to turn it, Shift with E the other way, let go to listen, and tap E when it is right.',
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
};
