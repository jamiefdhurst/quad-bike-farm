// The FAQ's "Secrets" section (#1886). faqContent.ts gathers the sections in the page's order, and its top says how to write an answer.

export const SECRETS = {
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
      a: `Every game there is a second tarp in the middle of the barn floor, over the Ashby Plover 125: a single from about 1950, pale green all over, with a leather
          saddle on coils, spoked wheels, a fishtail silencer, a kickstart on the right and a Smiths-style speedo behind the headlamp. Take the tarp off at the workbench (it is worked on where it
          stands), then do four or five of the seven jobs it needs: drain the varnished fuel, clean the carb, change the plug, clean and gap the points (hold the file, then the feeler
          gauge), free a seized front brake, deal with a flat tyre and free a seized kickstart. It will not catch until all of them are done, and it says what is stopping it when
          you try. It has no battery, so no charger job. It is not for sale.`,
    },
    {
      q: 'Do I have to put the old bike on its stand?',
      spoiler: true,
      a: 'No. Its centre stand folds up as you or a girl get on, or as it is pushed, towed or carried, and goes down again by itself once it is left standing.',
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
};
