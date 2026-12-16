// What the girls say about faults that develop (vehicle/faults.ts): faultPuncture (it pulls to
// one side), faultBelt (the revs flare and it doesn't go), faultCable (the throttle hangs
// open), faultCarb (it hunts and runs rough) and faultLeak (the idle hunts and it pops on the overrun), faultClutch (the revs flare and it smells hot), faultMounts (it shakes through and clonks), faultChain (a slack chain slapping) and faultChainOff (it has come off the sprocket). Amy works out what it is and notices sooner;
// Jess notices later and blames the quad. Merged into the main line sets (voiceLines.js,
// jessLines.js), so they're recorded with the rest.

const line = (cooldown: number, lines: string[]) => ({ cooldown, lines });

export const AMY_FAULT_LINES = {
  faultPuncture: line(60, ["It's pulling to one side. I think there's a tyre going down.", 'Hold on, one of the tyres is soft. It needs pumping up.', 'The steering is dragging. That is a slow puncture.']),
  faultBelt: line(60, ['The revs are going up but it is not going anywhere. That is the drive belt.', 'It is slipping. I think the belt is worn.', 'Listen to that. The engine is racing and nothing is happening.']),
  faultCable: line(60, ["The throttle's sticking. It keeps going after you let go.", 'It does not come back down. The throttle cable needs oiling.', 'Watch it, it is running on. The cable is catching.']),
  faultMounts: line(60, ['The engine is shaking the whole thing. I think the mounts have gone.', 'Listen to that clonk when you touch the throttle. The engine mounts are worn.', 'It is rattling right through the seat. Those rubbers are perished.']),
  faultChain: line(60, ['That slapping is the chain. It has stretched, it wants adjusting.', 'Listen to the chain slapping the guard. It is much too slack.', 'The chain is loose. It will jump off if you are not careful.']),
  faultValves: line(60, ['Can you hear that ticking from the top of the engine? The valve clearances have gone wide.', 'That tick tick tick is the tappets. They want setting with a feeler gauge.', 'It is ticking like a clock. The valves need adjusting.']),
  faultRod: line(60, ['The steering is pulling, and the wheel is pointing the wrong way. I think you have bent the track rod.', 'Look at the front wheel. It is toed out. That track rod is bent.', 'It will not track straight any more. It wants the track rod straightening.']),
  faultRim: line(60, ['One of the wheels is wobbling. I think the rim is bent.', 'Can you feel that shimmy? The rim must have bent when you hit it.', 'That wheel is out of true. It wants changing.']),
  faultChainOff: line(60, ['The chain has come off. The engine is turning and nothing is happening.', 'That is the chain off the sprocket. We will have to put it back.', 'It has stopped driving. The chain has jumped off.']),
  faultLeak: line(60, ['The idle is going up and down by itself. I think the intake boot has split.', 'Can you hear that hiss? It is sucking air in somewhere. The carb boot is cracked.', 'It pops every time you shut the throttle. There is a leak in the intake.']),
  faultClutch: line(60, ['The revs are flaring and it is not pulling. I think the clutch is worn.', 'Can you smell that? That is the clutch burning. It is slipping.', 'It will not hold on the hill. The clutch plate has had it.']),
  faultCarb: line(60, ['It will not idle properly. I think the carb is dirty.', 'It is hunting up and down. It needs the carb cleaning.', 'That is getting worse. Something is clogged.']),
};

export const JESS_FAULT_LINES = {
  faultPuncture: ['Why does it keep going left? Rubbish quad.', "It's pulling. It's fine, steer harder.", 'Is it me, or is it wonky?'],
  faultBelt: ['It is revving loads and going nowhere. Hilarious.', 'Faster! Why is it not faster?', "It's all noise, no go. Typical."],
  faultCable: ['It will not slow down! Wheee!', 'The throttle is stuck. Brilliant.', "It's got a mind of its own."],
  faultMounts: ['Wheee, it is a massage chair now.', "It's going clonk. It's fine, it's got character.", 'My teeth are rattling. Brilliant.'],
  faultChain: ['Is that the chain? It sounds like a drum kit.', "It's rattling. It's fine, it's meant to do that.", 'Clank clank clank. Very rock and roll.'],
  faultValves: ['It is ticking. I think it is counting down to something.', 'Tick tick tick. It is like riding a clock.', "It's got a tappety noise. It's fine, it's a sewing machine now."],
  faultRod: ['Why is it going sideways? I am not even steering.', 'Is the front wheel meant to point that way? Looks fine to me.', 'It wants to go left. It has opinions.'],
  faultRim: ['The wheel is wobbling. It is doing a little dance.', 'Wibble wobble. Is that meant to happen?', "It's fine, the wheel's just a bit wavy."],
  faultChainOff: ["It's gone all noisy and nothing's happening. The chain's off, isn't it.", 'Brilliant. The chain has fallen off. Again.', 'Did the chain come off? I think the chain came off.'],
  faultLeak: ['It keeps revving itself up and down. Spooky.', 'Pop! Again! Do it again!', "It's hissing at me. I think it likes me."],
  faultClutch: ['It smells like a burnt toastie. Brilliant.', 'The engine is shouting and nothing is happening. Typical.', 'Is the clutch meant to smell? It smells like the back of the night bus.'],
  faultCarb: ["It's coughing. It's just warming up.", 'Ugh, it keeps hunting. Come on, you rubbish thing.', "It's sulking again."],
};
