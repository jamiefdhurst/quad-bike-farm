// Where each registered tuning group goes on the debug panel's Tune tab. A group not listed here lands in "Other" at the bottom,
// and tests/tuneCategories.test.js fails until it is listed, so the tab stays ordered. Vehicles' own groups ("Red quad/Engine"...)
// are not here: they live under the Vehicles tab.

export const TUNE_CATEGORIES = {
  'Driving and towing': [
    '2WD and 4WD', 'Throttle key', 'Brake key', 'Gamepad', 'Gamepad rumble', 'Brakes', 'Frozen throttle cable', 'Diesel waxing', 'Bleeding a diesel', 'Sticky starter', 'Handbrake', 'Headlights', 'Vehicle lights', 'Yak lights', 'Spotlamps', 'Snorkel', 'Snow blade', 'Snow chains', 'Indicators', 'Wipers', 'Seat belts', 'Mirrors', 'Mud on the lens', 'Rain on the windscreen', 'Mist inside the cab', 'Two-wheeler lean', 'Three-wheeler rider lean', 'Tyres', 'Body wear', 'Quad strengths', 'Tyre squeal', 'Towing', 'Tow chain', 'Tow rope', 'Trailer', 'Tipping trailer', 'Trailer tub', 'Sprayer trailer', 'Harrows carrier',
    'Yak bed', 'Yak load', 'Tor load', 'Crag load', 'Tor tailgate', 'Crag back door', 'Bonnet', 'Quad seat', 'Finch hatch', 'Griffin hatch', 'Vauclair hatch', 'Bale trailer wear', 'Bale trailer mud', 'Tipping trailer wear', 'Tipping trailer mud', 'Sprayer trailer wear', 'Sprayer trailer mud', 'Harrows wear', 'Harrows mud', 'Yak riders', 'Tor riders', 'Crag riders', 'Crag back seats', 'Finch riders', 'Griffin riders', 'Vauclair riders', 'Trailer riders', 'Tractor creep', 'Tractor runaway',
  ],
  'Engines, fuel and faults': ['Quirks', 'Bulb check', 'A previous owner\'s bodges', 'Engine oil', 'Tank dip', 'Dripping carb', 'Carb icing', 'Water in the fuel', 'Barn find', 'Red diesel mistake', 'Two-stroke smoke'],
  'Items and workshop': ['Toolbox', 'Logbook', 'Workshop bench', 'Service', 'Battery charger', 'Booster pack', 'Generator', 'Spares shelf', 'Girl at the bench', 'Girl at the compressor and washer', 'Bale spike', 'Log splitter', 'Wood on a trailer', 'Phone calls', 'Jerry can', 'Pre-mix can', 'Diesel can', 'Oil bottle', 'Feed bucket', 'Things walk off', 'Things left lying', 'Keys', 'Tool kit', 'Toolbox in the yard', 'Jobs by hand', 'Workshop manual', 'Rack loads','Coolant bottle', 'Anti-gel bottle', 'Plug-saver', 'Hose', 'Jump leads', 'Winch', 'Loading ramps', 'Bell', 'Muck job', 'Haymaking', 'Spraying', 'Harrowing', 'Job board', 'Second-hand market', 'Projects off the cork board', 'Shed kit', 'Inspection pit cover', 'Money talk', 'Records', 'Challenges', 'Photos', 'Photo mode'],
  'World, weather and sound': ['Village', 'Time of day', 'Forecast', 'Thunderstorm', 'Wind', 'Surfaces', 'Pit climb', 'Pit remarks', 'Puddle ice', 'Pond ice', 'River ice', 'Dust', 'Ground wear', 'Grass tracks', 'Mowing', 'Road mud', 'Wet road', 'Snow coat', 'Snow clearing', 'Barn', 'Bonfire', 'Hut stove', 'Stream', 'River sound', 'Woods sound', 'Pit sound', 'Village sound', 'Sky', 'Autumn', 'Yard haze', 'Mist', 'Rainbows', 'Fumes in the barn', 'Map', 'Sound', 'Radio', 'Radio: stations', 'Radio: sound', 'Player', 'Sheep', 'Wildlife', 'Farm birds', 'Far sounds', 'Farm animals', 'Cat', 'Dog', 'Electric fence', 'Traffic', 'Post', 'Van sound', 'Tuner smoke', 'Kids on the lane', 'Turn round', 'Neighbour', 'Neighbour dairy', 'Gates', 'Girls and the grid gate', 'Rolling road', 'Vehicle mover', 'MOT', 'Farm that remembers', 'Show day', 'Graphics', 'Ground tiles'],
  'Girls: themselves': ['Outfits', 'Dressing for the weather', 'Ponytail', 'Body shake', 'Cloth in the wind', 'Changes of clothes', 'Blinking', 'Faces', 'Talking mouth', 'Eyes'], // each girl's own build and her riding pillion; named from the characters, see GIRL_GROUP
  'Girls: moving about': [
    'Amy walk-round', 'Girls at the controls', "Amy won't ride", 'Getting on and off', 'Standing about', 'Getting down to look', 'Waiting about', 'What catches the eye', 'Hearing a quad', 'Warming hands', 'Shelter in a cab', 'Girls carrying things', 'Home and jogging', 'Walking round buildings', 'Her walk on the ground', 'Over a gate', 'Hands on the controls',
    'Lining them up', 'Places', 'Tea on the rack', 'Flask at the top of the hill', 'Lunch and biscuits', 'Steam and mugs in the hand', 'Sitting by the bonfire', 'Staying in the hut', 'Jumpers', 'Wax jackets', 'Sleeves up', 'Helmets and goggles', 'L plates', 'Amy driving test', 'Quad names', 'Whose quad', 'Caring for her quad', 'Bodged plastics', 'The two as a pair', 'Asking you along', 'Learning the quads',
  ],
  'Girls: how they feel about you': [
    'Briefing', 'Favour', 'Favours asked', 'Girls at the pub', 'Girls calling back', 'Falling out', 'Making up', 'Romance', 'Talking about you', 'Pranks', 'Achievements', 'Who wore it out', 'Skills', 'Watching you', 'Nicking your quad', 'Sulking in the cab',
    'Left running', 'Ready and waiting', 'Waving', 'Shouting a fault', 'Reading the dash', 'Rev-offs', 'Drowning out', 'Horns', 'Head start', 'Sitting while it warms', 'Minding a fix', 'Numb bum', 'Comparing notes', 'Hand on the throttle', 'Asleep on the back', 'Girls coaching each other', 'Driving lessons',
  ],
  'Girls: things they do': [
    'Racing', 'Drag race', 'Drives that go somewhere', 'Far is far', 'Calling them', 'Taking you to see something', 'Hill climb', 'Cone course', 'Follow the leader', 'Doughnuts', 'Practising the clutch', 'Tarmac', 'Showing off', 'The jump', 'Hay ride', 'Hay ride seat', 'Mudguard ride', 'Muddy girls', 'Soaked girls', 'Getting dry', 'Colour in their faces', 'Breath in the cold',
    'Tractor remarks', 'River remarks', 'Mini moto nerve', 'Thrown off the moto', 'Tractor go', 'Tractor go drive', 'Tractor go start', 'Tractor go novice',
    'Yak go drive', 'Tor go drive', 'Tor go handle', 'Their cars', 'Going home', 'Arriving in your car', 'Girl pushing a start', 'Girl steering a tow', 'Girl calling for help', 'Keeping it alive', 'Lights to work by', 'Guiding a trailer back', 'Watching the mover', 'Starting the generator', 'Loading a Tor or Crag', 'Tidying up after you', 'Loading the hay', 'Dares', 'Radio: the girls',
  ],
};

/** The girls' own groups are registered under their names ("Amy", "Amy pillion"), so they're matched rather than listed. */
const GIRL_GROUP = /^(Amy|Jess)( pillion)?$/;

export const OTHER_CATEGORY = 'Other';

/** The categories in the order they show, with "Other" last. */
export const CATEGORY_ORDER = [...Object.keys(TUNE_CATEGORIES), OTHER_CATEGORY];

const lookup = new Map();
for (const [category, names] of Object.entries(TUNE_CATEGORIES)) for (const name of names) lookup.set(name, category);

export function categoryOf(name) {
  if (GIRL_GROUP.test(name)) return 'Girls: themselves';
  return lookup.get(name) ?? OTHER_CATEGORY;
}

/** Orders groups by category, then by name, so the tab reads the same whatever order the game registered them in. */
export function sortTuneGroups(groups) {
  const rank = (g) => CATEGORY_ORDER.indexOf(categoryOf(g.name));
  return [...groups].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
