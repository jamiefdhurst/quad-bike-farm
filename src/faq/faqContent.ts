// The hand-written half of the FAQ page (faq.html): questions and answers, a note for every vehicle and girl, and the tips the start
// screen shows. The other half is generated from the game's own data (the controls, the vehicles' specs, the bucket list and the
// recent commits), so it can't go stale. tests/faq.test.js fails if a vehicle or girl has no note here.
//
// Keep it for a player: what to do and what happens, not how it's built. British English, no em dashes, and the girls call the
// player "you". Answers are HTML (keys in <kbd>). `spoiler: true` folds an answer away behind a click; `tip` is a short line
// (under 140 characters) the start screen can show.
//
// The answers are in sections/, a file for each section of the page, so a pull request adding an answer changes only its own section;
// this file gathers them in the page's order.

import { BASICS } from './sections/basics.ts';
import { STARTING } from './sections/starting.ts';
import { RIDING } from './sections/riding.ts';
import { FUEL } from './sections/fuel.ts';
import { MUD } from './sections/mud.ts';
import { FIXING } from './sections/fixing.ts';
import { GIRLS } from './sections/girls.ts';
import { FARM } from './sections/farm.ts';
import { BIG } from './sections/big.ts';
import { CARS } from './sections/cars.ts';
import { SECRETS } from './sections/secrets.ts';
import { TINKERERS } from './sections/tinkerers.ts';

/** An answer: the question, the answer's HTML, and if it has one the start screen's tip and whether it is folded away. */
export interface FaqEntry { q: string, a: string, tip?: string, spoiler?: boolean }
/** A section of the page, a file in sections/. */
export interface FaqSection { id: string, title: string, intro?: string, entries: FaqEntry[] }
/** What the page says of a vehicle, beyond its facts strip. */
export interface VehicleNote { blurb: string, tips: string[] }
/** What the page says of a girl. */
export interface GirlNote { blurb: string, traits: string[] }

export const FAQ_SECTIONS: FaqSection[] = [BASICS, STARTING, RIDING, FUEL, MUD, FIXING, GIRLS, FARM, BIG, CARS, SECRETS, TINKERERS];

// A note for every vehicle, keyed by spec id (QUAD_SPECS, EXTRA_SPECS and the tractor, Yak and Moorland specs). The facts strip
// (engine, gearbox, tank, reverse) is generated from the spec; this is what a spec can't say.
export const VEHICLE_NOTES: Record<string, VehicleNote> = {
  farm300: {
    blurb: 'The Kestrel Farm 300, a 1990s-style farm quad: soft, steady and the smoothest of the lot, with a low warm idle, red mudguards edged in black, a grey seat, racks with tie-down hooks front and back, a pillion seat and a tow hitch on the back.',
    tips: ['Starts every game in 2WD: G for 4WD.', 'Reverse wants the bars turned as you press B.', 'Has an OIL lamp on its grey dash, and its speedo stands on a stalk ahead of the bars.'],
  },
  bruin: {
    blurb: 'The Tamura Bruin 660, a big farm quad: idles fast and keen, revs harder and higher, and has an LCD dash with a speed readout and fuel and temperature warnings, broad mudguards, round lamps set deep in its nose, a bright steel bumper, flat racks and a switch pod on the left bar.',
    tips: ['Floods if you leave the choke on once it’s warming, so ease it off early.', 'U is the diff lock, which pulls hardest in the mud.'],
  },
  hornet: {
    blurb: 'The Tamura Hornet 200, a two-stroke sport quad: a one-piece yellow nose and mudguards with a mesh grille, a long black seat, an open silver frame with the engine and its fat exhaust in plain view, and one square lamp on the bars. Weak low down, then comes on hard around 6,000 rpm and revs past 10,000, trailing blue smoke.',
    tips: ['Loads up its plug if left idling: blip the throttle.', 'Pre-mix only: its white oil tank, under the left back mudguard, feeds nothing now.', 'Room for one on a slim pad at the back.', 'The choke knob and the fuel tap are on the left, by the carb: stop to reach the choke.', 'Only a key on the bars and no gauges: the red OIL light on the back of the headlamp never comes on, as it runs on pre-mix.', 'P is a plain lights switch (the left bar); the kickstart, on the right, is O.'],
  },
  rb300: {
    blurb: 'The Ridgeback RB300, the workhorse: older, heavier and slower, with a big lazy four-stroke that idles low and lumpy and pulls hard low down, green mudguards edged in wide black extensions, two square lamps in a grey steel guard, a black tank cover and seat, steel pegs and a winch on the front.',
    tips: ['Has the winch: E at the hook to take it.', 'Takes an age to warm up and wants plenty of choke.', 'The choke slides on the switch housing on the left bar.', 'Always four-wheel drive.'],
  },
  adder: {
    blurb: 'The Viper Adder 250, a two-stroke race quad: orange over a blue frame and engine, with a blue nose with three meshed openings in it and a seat that widens to the back, lighter and lower than the Hornet. It revs to 11,500 and smokes like a chimney.',
    tips: ['Single race seat: nobody on the back.', 'Water-cooled, so it stays cooler, unless the hose is weeping.', 'The lights switch (P) is by the left grip, with the tall choke lever and the red tether cut-out inboard of it.', 'The kickstart, on the right, is O.'],
  },
  asp: {
    blurb: 'The Viper Asp 50, a 50cc kids’ quad, two thirds the size of the others: a steep little pink nose, a scooped blue seat and its engine in the open. Jess insists on riding it anyway.',
    tips: ['One seat, no reverse.', 'Pull-start (O) as well as the key.', 'No lights at all: the key is on the clamp of the bars, and the choke knob and the fuel tap are on the left under the tank.'],
  },
  tz65: {
    blurb: 'The Tamura TZ 65, a sun-faded blue small motocross bike with gold forks, a high front fender and a silver silencer. Two wheels, one seat, and it leans into corners like a proper bike.',
    tips: ['Lean it to turn it.', 'Grab the brake mid-corner and the front tucks.', 'T picks it up when it goes down.', 'It has no starter: kick it (hold O, then let go). The choke knob and the fuel tap are by the carb.'],
  },
  shepherd: {
    blurb: 'The Ridgeback Shepherd 200, a blue hill-farm trail bike: tall and narrow, a deep tank with big slanting letters down it, long forks in blue rubber gaiters, high mudguards with black flaps, a seat for two that rises to a pleated hump, steel racks front and back with a bit of baler twine on one, a loop of tube round each hand, a finned engine in the open, a high silencer in a slotted guard and the chain shut in its own case. The first bike with room on the back.',
    tips: ['Lean it to turn it, and with someone on the back it leans a little slower.', 'A clutch (Shift) and a four-speed box.', 'The key starts it, or kick it over (O).', 'The choke plunger and the fuel tap are by the carb.', 'P switches the lamp on and off.', 'It has a stand each side: they drop as you get off and fold as you get on.'],
  },
  clipper: {
    blurb: 'The Ridgeback Clipper 12, a faded green ride-on mower: small wheels in front and fat turf tyres behind, a long square bonnet with a black nose and two lamps, a tall dash, ribbed footboards, a moulded seat with a back, a cutting deck underneath with grass caked round it, and a sweeper and a net collector on the back. Slow and simple.',
    tips: ['One seat, no reverse, and it is slow: about 7 mph flat out.', 'Key start, or pull the cord under the bonnet’s edge on the right (O) when the battery is flat.', 'T engages the blade (the long lever by the steering wheel, and the amber BLADE lamp on the dash). It only cuts with the engine running and the mower moving forward, and it loads the engine in long grass.', 'Mowing a lawn is a job on the chalkboard: stripes appear in the grass and grow back over a few days.', 'Do not mow gravel or concrete with the blade engaged: it throws grit and dulls the blade.'],
  },
  t185: {
    blurb: 'The neighbour’s worn-out old Kestrel T185 three-wheeler: one front wheel in heavy red forks, three balloon tyres on silver rims, one wide red mudguard with black rubber flaps over the back two, a long pleated seat, an oblong headlamp in a chrome rim and a silver drum on the engine’s left for its cord.',
    tips: ['Pull-start only: the black T handle over the silver drum.', 'The key is in the middle of the bars, and the lights’ switch on the left grip.', 'Tips over in a fast tight turn.', 'Lumpy and smoky at idle, and hard to start.', 'The choke knob and the fuel tap are by the carb.'],
  },
  plover: {
    blurb: 'The Ashby Plover 125, an old green single that stands under a tarp at the back of the barn: a slim tank with cream panels, a leather saddle on coils, spoked wheels, a fishtail silencer and a kickstart, with a Smiths-style speedo behind the headlamp.',
    tips: ['Under a tarp until you take it off at the bench.', 'Starts the old way: tickle the carb, set the advance-retard lever, kick it.', 'A clutch and a three-speed foot-change gearbox.'],
  },
  ursa: {
    blurb: 'The dealer’s loan quad, a silver Tamura Ursa 450: fuel injected, starts on the button, idles smooth and quiet, and has almost no wear.',
    tips: ['Fuel injected: no choke and no fuel tap, even on a frosty morning.', 'Full tank and a bit more power than the old farm quads.', 'The dealer’s sticker is on the left rear fender.'],
  },
  hartley: {
    blurb: 'An old red-and-grey Hartley 35 on red diesel: heavy, slow and strong, with three gears, a hand throttle and a lot of hours.',
    tips: ['Wait for the GLOW lamp before cranking.', 'T swings the back door out.', 'The stop knob (O) stops it, not the key.', 'P switches its lights; the tail lamps follow and brighten on the brake.', 'Pulls the bale trailer and the tow chain.'],
  },
  yak: {
    blurb: 'A dark green Ridgeback Yak 4010, a side-by-side on red diesel: a bench seat with proper buckled belts, a roll cage with door nets and a tipping bed.',
    tips: ['Reverse is the dash lever: B when stopped.', 'T tips the bed.', 'Belts: ; clicks the buckle. The door nets swing out when it is stopped.', 'The key stops it, unlike the tractor.'],
  },
  tor: {
    blurb: 'The Moorland Tor, an old 88-inch pick-up in Bronze Green with a white roof: a 2.25 litre petrol four with a lot of miles on it, doors that swing open and a drop tailgate.',
    tips: ['First and second crunch on the move: nearly stop first.', 'A starting handle for a flat battery.', 'T drops the tailgate.', '] and [ work the hand throttle.'],
  },
  crag: {
    blurb: 'The Moorland Crag, an early-90s station wagon in Atlantic Blue with a white roof: a rattly 2.5 litre turbo diesel, a back door that swings out on T with the spare on it, and a square box of dials beside an open shelf with a radio on it.',
    tips: ['Wait for the GLOW lamp before cranking.', 'Every gear has synchromesh: no crunching.', 'The belt lamp flashes and it bongs until you do your belt up.', 'Listen for the turbo whistling as it pulls, and chattering when you lift off.'],
  },
  finch: {
    blurb: "Amy's car, the Thorne Finch: a late-70s hatchback in 70s brown with tan houndstooth seats inside, a 1.1 with a choke and four gears, clean, careful and on L plates. Its doors swing open and its hatch lifts on T. It lives on the tarmac by the Dutch barn.",
    tips: ['A cold start wants the choke (Q).', 'T lifts the hatch.', 'Front-wheel drive on road tyres: stay on the road and the yard if it is wet.', 'Take it without Amy and she will not be pleased.'],
  },
  griffin: {
    blurb: "Jess's car, the Ashby Griffin: a 1990s hatchback, red gone pink on the roof and bonnet, a grey primer wing, a wheel trim missing and a big exhaust. A 1.2 with fuel injection and five gears that sounds much faster than it is. Its doors swing open and its hatch lifts on T.",
    tips: ['T lifts the hatch.', 'No choke: the injection sorts out a cold start itself.', 'There is rarely much petrol in it.', 'Jess minds less if you borrow it, as long as you do not dawdle.'],
  },
  vauclair: {
    blurb: "Your own car, the Vauclair 39D: a late-80s three-door in silver-grey with grey cloth inside, a 1.9 diesel and five gears. A few dents, two bottles of pop in your door pocket and some CDs on the dash. You arrive in it every morning, parked up by the Dutch barn with the engine still running. Its doors swing open and its hatch lifts on T.",
    tips: ['Wait for the glow plug lamp to go out before you crank it.', 'Diesel, so it waxes on a hard frost and needs bleeding if you run it dry.', 'T lifts the hatch.', 'Only you drive it. The girls will sit in it, and either will start it for you.'],
  },
};

// A note for each girl, keyed by character id (characters.js).
export const GIRL_NOTES: Record<string, GirlNote> = {
  amy: {
    blurb: 'Blonde, the taller of the two, in a polo the colour of her favourite quad, usually done right up. Careful, kind with an edge, and the one who knows what she’s doing with an engine.',
    traits: ['Checks the oil and walks round a quad before she rides it.', 'Won’t ride a quad she knows is faulty.', 'Hates two-stroke smoke.',
      'Keeps a true logbook of every fault on the bench.', 'Corners better than Jess.'],
  },
  jess: {
    blurb: 'Black hair, shorter and curvier than Amy, in a polo the colour of her favourite quad, often with a few buttons undone. Cheeky, competitive and braver behind the bars, and gets bored sooner.',
    traits: ['Takes quads off on her own, and yours if you leave it running.', 'Names the quads.', 'Loves the smoke, the noise and the mud.',
      'Better in mud than Amy, and never checks the oil.', 'Blames the quad.'],
  },
};

/** Every tip in the hand-written answers, for the start screen. */
export function faqTips(sections: FaqSection[] = FAQ_SECTIONS): string[] {
  return sections.flatMap((s) => s.entries.filter((e): e is FaqEntry & { tip: string } => !!e.tip && !e.spoiler).map((e) => e.tip));
}
