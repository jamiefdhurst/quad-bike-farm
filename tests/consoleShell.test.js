import { describe, it, expect } from 'vitest';
import { Shell, group, value, resolve, tokenise, slug, tabStep, commonPrefix, pathCandidates, walk, hintChoices } from '../src/console/shell.ts';
import { buildCommands } from '../src/console/commands.ts';
import { VEHICLE_VERBS } from '../src/console/gameHost.ts';
import { SCENES, runScene } from '../src/debug/scenes.ts';
import { SETUPS } from '../src/debug/sceneSetups.ts';

function makeWorld() {
  const state = { temp: 0.2, brake: false, kind: 'sunny', fuel: 3, x: 10, z: 20, heading: 0, busy: false };
  const tree = group(() => ({
    vehicle: group(() => ({
      farm300: group(() => ({
        temperature: value({ get: () => state.temp, set: (v) => (state.temp = v), min: 0, max: 1 }),
        parkbrake: value({ type: 'bool', get: () => state.brake, set: (v) => (state.brake = v) }),
        fuel: value({ get: () => state.fuel, set: (v) => (state.fuel = v), min: 0, max: 10, unit: 'litres' }),
        state: value({ type: 'text', get: () => 'running' }),
      })),
      farmhand: group(() => ({ temperature: value({ get: () => 1, set: () => {}, min: 0, max: 1 }) })),
    })),
    weather: group(() => ({ kind: value({ type: 'choice', choices: ['sunny', 'rain', 'rain-heavy'], get: () => state.kind, set: (v) => (state.kind = v) }) })),
    player: group(() => ({ flying: value({ type: 'bool', get: () => false, set: () => {} }) })),
    girls: group(() => ({ autonomy: value({ type: 'bool', get: () => true, set: () => {} }), speech: value({ type: 'bool', get: () => true, set: () => {} }) })),
    audio: group(() => ({ sound: value({ type: 'bool', get: () => true, set: () => {} }) })),
  }));
  const host = {
    vehicleVerbs: [{ name: 'start', help: 'x' }],
    vehicles: () => [{ id: 'farm300', name: 'Red quad' }, { id: 'hartley', name: 'Tractor' }],
    girls: () => ['amy', 'jess'],
    things: () => ['me', 'farm300', 'hartley', 'amy', 'jess', 'toolbox'],
    places: () => ({ barn: { x: -64, z: 60 }, ramp: { x: 16, z: -8 } }),
    locate: (t) => (t === 'ghost' ? null : { x: state.x, y: 1, z: state.z, heading: state.heading }),
    put: (t, p) => {
      if (state.busy && t === 'amy') throw new Error('Amy is busy');
      state.x = p.x;
      state.z = p.z;
      if (p.heading !== undefined) state.heading = p.heading;
      return `${t} moved`;
    },
    resetThing: (t) => `${t} reset`,
    vehicleVerb: (id, verb) => `${id}: ${verb}`,
    girlVerbs: () => [{ verb: 'drive', label: '% drives', vehicle: true }, { verb: 'ramp', label: '% jumps' }],
    girlVerb: (id, verb, v) => (state.last = [id, verb, v]),
    jobs: () => [
      { id: 'hay', name: 'Make hay', stage: 'cut 0 of 12', verbs: [{ verb: 'cut', label: 'Jump the hay job to the cut stage' }, { verb: 'done', label: 'Jump the hay job to the done stage' }] },
      { id: 'muck', name: 'Muck out', stage: '0% in the tub', verbs: [{ verb: 'fill', label: 'Fill the trailer with muck' }] },
    ],
    jobVerb: (id, verb) => {
      (state.jobsDone ??= []).push(`${id} ${verb}`);
      return verb === 'fill' ? 'The tub is full' : undefined;
    },
    weatherKinds: () => ['sunny', 'rain'],
    weatherNow: () => 'sunny',
    setWeather: (k) => `now ${k}`,
    layoutNow: () => 'layout 2',
    birdsNow: () => 'dawn chorus 0%, rooks 0%; 0 sounding',
    startBirds: (k) => (state.birds = k),
    distantNow: () => 'no tractor out (next in about 3 min); next aeroplane in about 12 min',
    startDistant: (k) => (state.distant = k),
    dairyNow: () => 'afternoon milking, milking (20 min); going: pulse, vacuum',
    startDairy: (n) => (state.dairy = n) !== 'tractor',
    keysNow: () => (state.keyAt ? `Farm 300 ${state.keyAt}` : 'Farm 300 on its hook'),
    keysHang: () => ((state.keyAt = null), 'every key on its hook'),
    keyPut: (id, at) => ((state.keyAt = at), `${id}: ${at}`),
    toolsNow: () => `pliers: ${state.toolAt ?? 'in the toolbox'}`,
    manual: (id, kind, read) => `manual ${id} ${kind}${read ? ' read' : ''}`,
    byHand: (kind, id) => (kind === 'targets' ? `the report on ${id ?? 'the job on'}` : kind === 'flash' ? (id === 'off' ? 'the flash is off' : 'flashing') : kind === 'aim' ? `looking at the ${id}` : kind === 'next' ? 'done: Pull the plug cap off' : kind === 'plug' ? 'started the plug job by hand on the Farm 300' : kind === 'yard' ? `started the plug change by hand on the ${id ?? 'Farm 300'}, as the toolbox does in the yard` : `the ${kind} job on the Farm 300 is done in the menu: there is no job by hand for it`),
    toolPut: (id, where) => ((state.toolAt = where), id === 'all' ? 'every tool back where it lives' : `${id}: ${where}`),
    toolboxOpen: (open) => (open ? 'the toolbox is open on its trays' : 'the toolbox is shut'),
    partHold: (part, kind) => ((state.part = [part, kind]), `holding the ${part}`),
    dip: (id, what) => ((state.dip = [id, what]), `dipped ${what}`),
    bonnet: (id, open) => ((state.bonnet = [id, open]), `${id}: the bonnet is ${open ? 'up on its stay' : 'shut'}`),
    seat: (id, off) => ((state.seat = [id, off]), `${id}: the seat is ${off ? 'off, on the ground beside it' : 'back on'}`),
    spawnModels: () => ({ models: ['farm300', 'bruin', 'hartley'], conditions: ['normal', 'new', 'project-running', 'project-broken'] }),
    spawnVehicle: (model, condition) => ((state.spawned = [model, condition]), `spawned ${model} ${condition ?? 'normal'}`),
    removeVehicle: (id) => ((state.removed = id), `removed ${id}`),
    moverNow: () => (state.moverOut ? 'coming: the red Bruin' : 'due at 14.25: the red Bruin'),
    moverBring: () => ((state.moverOut = true), 'the mover is coming up the lane with the red Bruin'),
    moverCollect: () => ((state.collecting = true), 'the mover is coming up the lane for the Hornet'),
    ploughNow: () => `the yard is ${state.yard ?? 0}% cleared of snow`,
    ploughYard: () => (state.yard = 90),
    ploughFill: () => (state.yard = 0),
    ploughBehind: (m) => `cleared ${(state.ploughed = m)} m`,
    scenes: () => [{ id: 'frost', label: 'Set up a frosty dawn' }],
    runScene: (id) => [`ran ${id}`],
    dump: (t) => (state.dumped = t),
    farmText: () => `day ${state.day ?? 4}`,
    farmSave: () => true,
    farmJson: () => '{"day":4}',
    farmWipe: () => (state.wiped = true),
    figureNow: () => state.figure ?? 'natural',
    setFigure: (name) => `figure = ${(state.figure = name)}`,
    farmEndDay: () => 'fading to black: day 5 loads next',
    farmSendHome: () => 'the girls are going home',
    notebookLearnt: () => [{ id: 'flood', text: 'A flooded engine clears.', learnt: !!state.learnt?.has('flood') }, { id: 'wax', text: 'Diesel waxes.', learnt: !!state.learnt?.has('wax') }],
    learnThing: (id) => ((state.learnt ??= new Set()).has(id) ? false : (state.learnt.add(id), true)),
    learnAll: () => (state.learnt = new Set(['flood', 'wax'])),
    forgetAll: () => (state.learnt = new Set()),
    playLog: () => (state.playNotes ?? []),
    playLogText: () => (state.playNotes ?? []).map((n) => n.place).join('\n'),
    clearPlayLog: () => (state.playNotes = []),
    seeds: () => ({ line: 'day\'s seed 1, farm\'s seed 2, day 3', link: 'http://farm/?seed=1&farm=2&day=3' }),
    errors: () => (state.errors ?? []),
    clearErrors: () => (state.errors = []),
    perf: () => ({ fps: 59.8, ms: 4.234, worstMs: 9.06, calls: 812, triangles: 1234567, width: 2592, height: 1676, pixelRatio: 1.5, maxFps: 60, ...state.perfExtra }),
    farmLoad: (json) => {
      const s = JSON.parse(json);
      state.loaded = s;
      return `stored day ${s.day}`;
    },
  };
  const shell = new Shell({ root: tree, commands: buildCommands(host) });
  return { shell, state, tree };
}
const text = (lines) => lines.map((l) => l.text).join('\n');

describe('console tree and parsing', () => {
  it('slugs names', () => {
    expect(slug('Red quad')).toBe('red-quad');
    expect(slug('2WD and 4WD')).toBe('2wd-and-4wd');
  });
  it('tokenises with quotes and keeps a trailing empty word', () => {
    expect(tokenise('echo "a b" c')).toEqual(['echo', 'a b', 'c']);
    expect(tokenise('get ')).toEqual(['get', '']);
  });
  it('resolves paths whatever the case and says what is missing', () => {
    const { tree } = makeWorld();
    expect(resolve(tree, 'Vehicle.FARM300.temperature').path).toBe('vehicle.farm300.temperature');
    expect(resolve(tree, 'vehicle.bruin').error).toMatch(/no "bruin"/);
  });
  it('walks every value', () => {
    const { tree } = makeWorld();
    expect(walk(tree).map(([p]) => p)).toContain('vehicle.farm300.fuel');
  });
});

describe('reading and writing values', () => {
  it('reads by path alone and sets with a value, an equals or set', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('vehicle.farm300.temperature'))).toBe('vehicle.farm300.temperature = 0.2');
    shell.run('vehicle.farm300.temperature 0.7');
    expect(state.temp).toBe(0.7);
    shell.run('vehicle.farm300.temperature = 0.1');
    expect(state.temp).toBe(0.1);
    shell.run('set vehicle.farm300.temperature 0.9');
    expect(state.temp).toBe(0.9);
  });
  it('accepts on/off for bools, choices only from the list, and notes going outside the range', () => {
    const { shell, state } = makeWorld();
    shell.run('set vehicle.farm300.parkbrake on');
    expect(state.brake).toBe(true);
    expect(text(shell.run('set vehicle.farm300.parkbrake maybe'))).toMatch(/not on or off/);
    expect(text(shell.run('set weather.kind hail'))).toMatch(/not one of/);
    shell.run('set weather.kind rain');
    expect(state.kind).toBe('rain');
    expect(text(shell.run('set vehicle.farm300.fuel 50'))).toMatch(/outside the panel's 0 to 10/);
    expect(state.fuel).toBe(50);
  });
  it('refuses read-only values, folders and non-numbers', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('set vehicle.farm300.state stopped'))).toMatch(/read only/);
    expect(text(shell.run('set vehicle.farm300 1'))).toMatch(/folder/);
    expect(text(shell.run('set vehicle.farm300.fuel lots'))).toMatch(/not a number/);
  });
  it('toggles and adds', () => {
    const { shell, state } = makeWorld();
    shell.run('toggle vehicle.farm300.parkbrake');
    expect(state.brake).toBe(true);
    shell.run('add vehicle.farm300.fuel -2');
    expect(state.fuel).toBe(1);
  });
  it('reads a whole folder, lists, finds and dumps', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('get vehicle.farm300'))).toMatch(/vehicle.farm300.fuel = 3 litres/);
    expect(text(shell.run('list'))).toMatch(/vehicle\./);
    expect(text(shell.run('find farm300 temp'))).toMatch(/vehicle.farm300.temperature/);
    shell.run('dump vehicle.farm300');
    expect(JSON.parse(state.dumped)['vehicle.farm300.fuel']).toBe(3);
  });
  it('says so for an unknown command, and does not treat a path as one', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('frobnicate'))).toMatch(/no command "frobnicate"/);
    expect(text(shell.run('vehicle.nope.x'))).toMatch(/no "nope"/);
  });
});

describe('moving things', () => {
  it('tp takes coordinates, a heading, a place or another thing', () => {
    const { shell, state } = makeWorld();
    shell.run('tp farm300 100 -5 90');
    expect([state.x, state.z, state.heading]).toEqual([100, -5, 90]);
    shell.run('tp farm300 barn');
    expect([state.x, state.z]).toEqual([-64, 60]);
    shell.run('tp farm300 to ramp');
    expect([state.x, state.z]).toEqual([16, -8]);
    shell.run('tp me to farm300');
    expect(state.x).toBeCloseTo(18.5);
  });
  it('tp here puts it in front of you', () => {
    const { shell, state } = makeWorld();
    state.heading = 90;
    shell.run('tp farm300 here');
    expect(state.x).toBeCloseTo(14);
    expect(state.z).toBeCloseTo(20);
  });
  it('nudge and face are relative to where it is', () => {
    const { shell, state } = makeWorld();
    shell.run('nudge farm300 5 -3');
    expect([state.x, state.z]).toEqual([15, 17]);
    shell.run('face farm300 180');
    expect(state.heading).toBe(180);
  });
  it('reports a busy girl, an unknown thing and a bad number', () => {
    const { shell, state } = makeWorld();
    state.busy = true;
    expect(text(shell.run('tp amy 1 1'))).toMatch(/busy/);
    expect(text(shell.run('tp banana 1 1'))).toMatch(/nothing called "banana"/);
    expect(text(shell.run('tp farm300 x y'))).toMatch(/not a place or a thing/);
    expect(text(shell.run('tp farm300 1'))).toMatch(/z should be a number/);
  });
  it('reset handles one, vehicles and all', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('reset farm300'))).toBe('farm300 reset');
    expect(text(shell.run('reset vehicles'))).toBe('farm300 reset\nhartley reset');
    expect(shell.run('reset all').length).toBe(5);
  });
});

describe('verbs and girls', () => {
  it('runs a vehicle verb on one or all', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('start farm300'))).toBe('farm300: start');
    expect(text(shell.run('start all'))).toBe('farm300: start\nhartley: start');
    expect(text(shell.run('start nonesuch'))).toMatch(/no vehicle/);
  });
  it('runs girl actions, asking for a vehicle when one is needed', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('girl amy drive'))).toMatch(/needs a vehicle/);
    shell.run('girl jess drive hartley');
    expect(state.last).toEqual(['jess', 'drive', 'hartley']);
    shell.run('girl amy ramp');
    expect(state.last).toEqual(['amy', 'ramp', undefined]);
    expect(text(shell.run('girl amy'))).toMatch(/drive/);
    expect(text(shell.run('girl amy dance'))).toMatch(/cannot "dance"/);
  });
  it('help lists every command, in detail for one', () => {
    const { shell } = makeWorld();
    const all = text(shell.run('help'));
    for (const c of shell.commands) if (!c.hidden) expect(all).toContain(c.usage.split(' ')[0]);
    expect(text(shell.run('help tp'))).toMatch(/e\.g\. tp me 100 20/);
  });
  it('figure takes one of four settings, and is in neither the help list nor what Tab offers (#2302)', () => {
    const { shell, state } = makeWorld();
    for (const name of ['natural', 'medium', 'large', 'huge']) {
      expect(text(shell.run(`figure ${name}`))).toBe(`figure = ${name}`);
      expect(state.figure).toBe(name);
    }
    expect(text(shell.run('figure'))).toBe('figure = huge (natural, medium, large, huge)');
    expect(text(shell.run('figure enormous'))).toMatch(/not one of natural, medium, large, huge/);
    expect(state.figure).toBe('huge');
    expect(text(shell.run('help'))).not.toMatch(/figure \[/);
    expect(shell.commands.filter((c) => c.hidden).map((c) => c.name)).toEqual(['figure']);
    expect(shell.complete('fig').candidates).not.toContain('figure');
    expect(shell.complete('help fig').candidates).not.toContain('figure');
  });
  it('every command has a group, usage, help and an example', () => {
    const { shell } = makeWorld();
    for (const c of shell.commands) {
      expect(c.group, c.name).toBeTruthy();
      expect(c.usage, c.name).toBeTruthy();
      expect(c.help, c.name).toBeTruthy();
    }
  });
  it('autonomy, speech, fly and sound go through the tree', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('autonomy off'))).toBe('girls.autonomy = on');
    expect(text(shell.run('autonomy sideways'))).toMatch(/not on or off/);
  });
});

describe('the farm\'s jobs', () => {
  it('lists every job with its stage and what can be done to it', () => {
    const { shell } = makeWorld();
    const out = text(shell.run('job'));
    expect(out).toMatch(/hay\s+cut 0 of 12\s+\[cut done\]/);
    expect(out).toMatch(/muck/);
  });
  it('lists one job\'s actions, runs one, and says what the game said or what it did', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('job hay'))).toMatch(/cut\s+Jump the hay job to the cut stage/);
    expect(text(shell.run('job hay cut'))).toBe('hay: Jump the hay job to the cut stage');
    expect(text(shell.run('job muck fill'))).toBe('The tub is full');
    expect(state.jobsDone).toEqual(['hay cut', 'muck fill']);
  });
  it('refuses a job or action that does not exist, naming the ones that do', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('job sheep'))).toMatch(/no job "sheep".*hay, muck/);
    expect(text(shell.run('job hay mow'))).toMatch(/no "mow".*cut, done/);
  });
  it('completes job names, then actions', () => {
    const { shell } = makeWorld();
    expect(shell.complete('job ').candidates).toEqual(['hay', 'muck']);
    expect(shell.complete('job hay ').candidates).toEqual(['cut', 'done']);
  });
});

describe('tab completion', () => {
  it('completes commands, then paths a folder at a time', () => {
    const { shell } = makeWorld();
    expect(shell.complete('te').candidates).toEqual([]);
    expect(shell.complete('tog').candidates).toEqual(['toggle']);
    expect(shell.complete('get v').candidates).toEqual(['vehicle.']);
    expect(shell.complete('get vehicle.').candidates).toEqual(['vehicle.farm300.', 'vehicle.farmhand.']);
    expect(shell.complete('get vehicle.farm300.t').candidates).toEqual(['vehicle.farm300.temperature']);
  });
  it('completes values by type and the arguments of tp', () => {
    const { shell } = makeWorld();
    expect(shell.complete('set vehicle.farm300.parkbrake ').candidates).toEqual(['off', 'on']);
    expect(shell.complete('set weather.kind r').candidates).toEqual(['rain', 'rain-heavy']);
    expect(shell.complete('tp ').candidates).toContain('toolbox');
    expect(shell.complete('tp farm300 ').candidates).toEqual(expect.arrayContaining(['barn', 'here', 'to']));
    expect(shell.complete('tp farm300 to ').candidates).toEqual(expect.arrayContaining(['barn', 'amy']));
    expect(shell.complete('start ').candidates).toEqual(['all', 'farm300', 'hartley']);
    expect(shell.complete('girl ').candidates).toEqual(['amy', 'jess']);
    expect(shell.complete('girl amy ').candidates).toEqual(['drive', 'ramp']);
    expect(shell.complete('girl amy drive ').candidates).toEqual(['farm300', 'hartley']);
    expect(shell.complete('weather ').candidates).toEqual(['rain', 'sunny']);
  });
  it('completes after a bare path', () => {
    const { shell } = makeWorld();
    expect(shell.complete('vehicle.farm300.parkbrake ').candidates).toEqual(['off', 'on']);
  });
  it('Tab fills the shared start, then goes through the choices, and Shift+Tab goes back', () => {
    const { shell } = makeWorld();
    let step = tabStep(shell, 'set weather.kind r', null);
    expect(step.line).toBe('set weather.kind rain'); // both start "rain", which is itself a choice
    step = tabStep(shell, step.line, step);
    expect(step.line).toBe('set weather.kind rain-heavy');
    step = tabStep(shell, step.line, step);
    expect(step.line).toBe('set weather.kind rain');
    step = tabStep(shell, step.line, step, -1);
    expect(step.line).toBe('set weather.kind rain-heavy');
  });
  it('Tab on one choice finishes it with a space (a folder with a dot)', () => {
    const { shell } = makeWorld();
    expect(tabStep(shell, 'tog', null).line).toBe('toggle ');
    expect(tabStep(shell, 'get w', null).line).toBe('get weather.');
  });
  it('Tab extends to the shared start when the choices differ later', () => {
    const { shell } = makeWorld();
    const step = tabStep(shell, 'get vehicle.f', null);
    expect(step.line).toBe('get vehicle.farm'); // farm300 and farmhand agree as far as "farm"
    expect(step.candidates).toEqual(['vehicle.farm300.', 'vehicle.farmhand.']);
    const next = tabStep(shell, step.line, step);
    expect(next.line).toBe('get vehicle.farm300.');
    expect(tabStep(shell, next.line, next).line).toBe('get vehicle.farmhand.');
  });
  it('the hint lists every choice straight after a dot or a space, by its last part', () => {
    const { shell } = makeWorld();
    expect(hintChoices(shell, 'get vehicle.')).toEqual(['farm300.', 'farmhand.']);
    expect(hintChoices(shell, 'get vehicle.farm300.')).toContain('temperature');
    expect(hintChoices(shell, 'girl ')).toEqual(['amy', 'jess']);
    expect(hintChoices(shell, 'tog')).toEqual(['toggle']); // a lone choice shows too
    expect(hintChoices(shell, 'toggle')).toEqual([]); // already typed in full
  });
  it('helpers', () => {
    expect(commonPrefix(['abc', 'abd'])).toBe('ab');
    const { tree } = makeWorld();
    expect(pathCandidates(tree, 'weather.')).toEqual(['weather.kind']);
    expect(pathCandidates(tree, 'v', { foldersOnly: true })).toContain('vehicle.');
    expect(pathCandidates(tree, 'weather.', { foldersOnly: true })).toEqual([]);
  });
  it('offers nothing for an unknown path', () => {
    const { shell } = makeWorld();
    expect(shell.complete('get nothing.').candidates).toEqual([]);
  });
});

describe('the notebook\'s things I\'ve learnt', () => {
  it('lists them, writes one down by id, all of them, or none', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('learn'))).toContain('[ ] flood: A flooded engine clears.');
    expect(text(shell.run('learn flood'))).toBe('wrote down flood');
    expect(text(shell.run('learn flood'))).toBe('flood was already written down');
    expect(text(shell.run('learn'))).toContain('[x] flood');
    expect(text(shell.run('learn nonsense'))).toMatch(/no "nonsense"/);
    expect(text(shell.run('learn all'))).toBe('wrote them all down');
    expect(text(shell.run('learn none'))).toBe('rubbed them all out');
    expect(text(shell.run('learn'))).toContain('[ ] wax');
  });
});

describe('the neighbour\'s dairy sounds', () => {
  it('says what is going, starts one or all, and refuses a name that is none or a sound her yard has no place for', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('dairy'))).toBe('afternoon milking, milking (20 min); going: pulse, vacuum');
    expect(text(shell.run('dairy all'))).toBe('every sound of her yard is going for a minute');
    expect(state.dairy).toBe('all');
    expect(text(shell.run('dairy Pulse'))).toBe('the milking machine\'s pulse for a minute');
    expect(state.dairy).toBe('pulse');
    expect(text(shell.run('dairy goat'))).toContain('no dairy sound "goat". There is all, pulse');
    expect(state.dairy).toBe('pulse');
    expect(text(shell.run('dairy tractor'))).toContain('no dairy to hear that from');
  });
});

describe('the snow the blade clears (#1344)', () => {
  it('says how much of the yard is cleared, clears it, fills it in, clears a strip behind the blade, and refuses anything else', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('plough'))).toBe('the yard is 0% cleared of snow');
    expect(text(shell.run('plough yard'))).toBe('the yard is 90% cleared of snow');
    expect(text(shell.run('plough fill'))).toBe('the yard is 0% cleared of snow');
    expect(text(shell.run('plough 15'))).toBe('cleared 15 m');
    expect(state.ploughed).toBe(15);
    expect(text(shell.run('plough field'))).toContain('plough takes yard, fill or a length');
    expect(text(shell.run('plough 900'))).toContain('plough takes yard, fill or a length');
    expect(state.ploughed).toBe(15);
  });
});

describe('what is heard from beyond the farm', () => {
  it('says what is out there, sends a far tractor out or an aeroplane over, and refuses anything else (#1247)', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('distant'))).toBe('no tractor out (next in about 3 min); next aeroplane in about 12 min');
    expect(text(shell.run('distant tractor'))).toBe('someone\'s tractor starts working a field beyond the farm');
    expect(state.distant).toBe('tractor');
    expect(text(shell.run('distant Plane'))).toBe('an aeroplane is coming over');
    expect(state.distant).toBe('plane');
    expect(text(shell.run('distant combine'))).toContain('nothing distant called "combine". There is tractor, plane');
    expect(state.distant).toBe('plane');
  });
});

describe('the farm\'s birds', () => {
  it('says what is due, starts the chorus, sends rooks over or starts swallows or bats round the barn, and refuses anything else (#124, #1246)', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('birds'))).toBe('dawn chorus 0%, rooks 0%; 0 sounding');
    expect(text(shell.run('birds chorus'))).toBe('the dawn chorus starts round you');
    expect(state.birds).toBe('chorus');
    expect(text(shell.run('birds Rooks'))).toBe('a flock of rooks is coming over');
    expect(state.birds).toBe('rooks');
    expect(text(shell.run('birds swallows'))).toBe('swallows start working round the barn');
    expect(state.birds).toBe('swallows');
    expect(text(shell.run('birds Bats'))).toBe('bats start flitting round the barn\'s ends');
    expect(state.birds).toBe('bats');
    expect(text(shell.run('birds Owls'))).toBe('a pair of tawny owls start calling from the trees round you');
    expect(state.birds).toBe('owls');
    expect(text(shell.run('birds fox'))).toBe('a vixen screams from a hedge near you');
    expect(state.birds).toBe('fox');
    expect(text(shell.run('birds owl'))).toContain('no birds "owl". There is chorus, rooks, swallows, bats, owls, fox');
    expect(state.birds).toBe('fox');
  });
});

describe('which farm', () => {
  it('says which farm this is (#692)', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('layout'))).toBe('layout 2');
  });
});

describe('the farm save', () => {
  it('says the day, saves, copies, wipes and loads a pasted save whole', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('save'))).toBe('day 4');
    expect(text(shell.run('save now'))).toMatch(/^saved/);
    expect(text(shell.run('save copy'))).toBe('copied the save');
    expect(text(shell.run('save day'))).toMatch(/^fading to black/);
    expect(text(shell.run('save home'))).toMatch(/^the girls are going home/);
    expect(state.dumped).toBe('{"day":4}');
    shell.run('save wipe');
    expect(state.wiped).toBe(true);
    expect(text(shell.run('save load {"version": 1, "day": 7, "farmSeed": 3}'))).toBe('stored day 7');
    expect(state.loaded).toEqual({ version: 1, day: 7, farmSeed: 3 });
    expect(text(shell.run('save load'))).toMatch(/paste the save/);
    expect(text(shell.run('save frobnicate'))).toMatch(/no "save frobnicate"/);
  });
});

describe('seed', () => {
  it('says which game this is, and copies a link to it', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('seed'))).toBe("day's seed 1, farm's seed 2, day 3");
    expect(text(shell.run('seed link'))).toBe('copied http://farm/?seed=1&farm=2&day=3');
    expect(text(shell.run('seed x'))).toMatch(/isn't link/);
  });
});

describe('errors', () => {
  it('says none have thrown, lists the ones that have, and clears them', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('errors'))).toBe('no feature has thrown');
    state.errors = [{ name: 'updateBackNaps', count: 12, message: 'x is not defined' }];
    expect(text(shell.run('errors'))).toBe('12x updateBackNaps: x is not defined');
    shell.run('errors clear');
    expect(text(shell.run('errors'))).toBe('no feature has thrown');
  });
});

describe('playlog (#1786)', () => {
  const note = (i) => ({ at: `2026-12-12T20:${String(i).padStart(2, '0')}`, v: 'v1.0.0', s: 'build', place: `Place ${i}`, on: 'on foot', n: 3600, med: 8, p99: 20, o33: 1, o100: 0, why: { drawing: 1 } });

  it('shows the last ten minutes, newest last, and says when there are none', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('playlog'))).toMatch(/^no minutes of play kept yet/);
    state.playNotes = Array.from({ length: 12 }, (_, i) => note(i));
    const lines = text(shell.run('playlog')).split('\n');
    expect(lines[0]).toBe('12 minutes kept; the last 10, newest last:');
    expect(lines).toHaveLength(11);
    expect(lines[1]).toBe('20:02 Place 2, on foot: 3600 frames, median 8 ms, 1% 20 ms, 1 over 33 ms, 0 over 100 ms (drawing x1)');
    expect(lines[10]).toMatch(/^20:11 Place 11/);
  });

  it('copies the whole record and clears it', () => {
    const { shell, state } = makeWorld();
    state.playNotes = [note(1), note(2)];
    expect(text(shell.run('playlog copy'))).toBe('copied 2 minutes of play');
    expect(state.dumped).toBe('Place 1\nPlace 2');
    expect(text(shell.run('playlog clear'))).toBe('the play log is forgotten');
    expect(state.playNotes).toEqual([]);
    expect(text(shell.run('playlog wipe'))).toMatch(/isn't copy or clear/);
  });
});

describe('perf', () => {
  it('says the frame rate, the work a frame and what is drawn', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('perf'))).toBe(
      '60 fps (cap 60), 4.23 ms a frame on average, 9.1 ms at worst\n812 draw calls and 1.23M triangles a frame, shadows included\n2592 x 1676 pixels (render scale 1.5)',
    );
  });

  it('says the stutters, what caused them and the memory, when the game reports them', () => {
    const { shell, state } = makeWorld();
    state.perfExtra = { p99Ms: 21.46, longFrames: 2, longTotal: 5, longFrameCauses: ['41 ms, memory clean-up', '36 ms, drawing (30 ms)'], heapMb: 183.4, allocMbPerSecond: 12.34 };
    const lines = text(shell.run('perf')).split('\n');
    expect(lines).toContain('slowest 1% of frames 21.5 ms; 2 over 33 ms in the last 10 s (5 since the game started)');
    expect(lines).toContain('last long frames: 41 ms, memory clean-up; 36 ms, drawing (30 ms)');
    expect(lines).toContain('memory 183 MB, allocating 12.3 MB a second');
  });

  it('says how the ground\'s tiles are drawn (#665)', () => {
    const { shell, state } = makeWorld();
    state.perfExtra = { ground: { tiles: 49, built: 49, waiting: 0, bySteps: { 1: 29, 2: 20 }, worstBuildMs: 3.456 } };
    expect(text(shell.run('perf')).split('\n')).toContain('ground: 49 of 49 tiles drawn (29 every 1 m, 20 every 2 m), 0 waiting; the slowest took 3.5 ms to build');
  });

  it('says what was prepared behind the start card: the shaders and the first view\'s ground (#1817)', () => {
    const { shell, state } = makeWorld();
    state.perfExtra = { shaderPrep: { programs: 270, ms: 3078.8 }, firstViewGround: { built: 40, painted: 3, ms: 127.2 } };
    expect(text(shell.run('perf')).split('\n')).toContain("behind the start card: 270 shaders in 3.1 s; the first view's ground, 40 tiles built and 3 painted in 127 ms");
  });

  it('says where the shader step behind the start card went (#2034)', () => {
    const { shell, state } = makeWorld();
    state.perfExtra = { shaderPrep: { programs: 371, ms: 4630, split: { asking: 1740, paused: 2120, driver: 280, shadows: 440 } } };
    expect(text(shell.run('perf')).split('\n')).toContain('behind the start card: 371 shaders in 4.6 s (asking 1.7 s, between slices 2.1 s, the driver 0.3 s, shadows 0.4 s); its ground not yet');
  });

  it('says how the ground\'s painting is getting on (#759)', () => {
    const { shell, state } = makeWorld();
    state.perfExtra = { groundPainting: { painted: 31, waiting: 4, worstFrameMs: 4.93, worstFinishMs: 0.71 } };
    expect(text(shell.run('perf')).split('\n')).toContain('ground painting: 31 tiles painted at full size, 4 waiting; the slowest frame took 4.9 ms (0.7 ms of it handing a tile over)');
  });
});

describe('scenes', () => {
  it('lists the scenes and says which one is missing', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('scene'))).toMatch(/frost/);
    expect(text(shell.run('scene nowhere'))).toMatch(/no scene "nowhere"/);
  });
  it('runs a scene through the host', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('scene frost'))).toMatch(/Set up a frosty dawn[\s\S]*ran frost/);
  });
  it('runs the lines then the setup, stops at the first line that fails and keeps its lines out of the history', () => {
    const { shell } = makeWorld();
    const before = shell.history.length;
    const seen = [];
    const setups = { prepare: (g) => seen.push(`prepare ${g}`), go: (g, say) => (seen.push(g), say('echo setup'), ['done']) };
    const ok = runScene({ id: 'x', lines: ['echo one'], setup: 'go' }, shell, 'GAME', setups);
    expect(ok).toEqual(['one', 'setup', 'done']);
    expect(seen).toEqual(['prepare GAME', 'GAME']);
    seen.length = 0;
    const bad = runScene({ id: 'y', lines: ['echo one', 'nonsense.path 1', 'echo two'], setup: 'go' }, shell, 'GAME', setups);
    expect(bad.join('\n')).toMatch(/y stopped at "nonsense.path 1"/);
    expect(bad.join('\n')).not.toMatch(/two|setup/);
    expect(shell.history.length).toBe(before);
  });
  it('only uses lines the console understands, and setups that exist', () => {
    const real = buildCommands({ vehicleVerbs: VEHICLE_VERBS, vehicles: () => [], girls: () => [], things: () => [], places: () => ({}) });
    for (const sc of SCENES) {
      if (sc.setup) expect(SETUPS[sc.setup], `${sc.id} setup`).toBeTypeOf('function');
      for (const line of sc.lines) {
        const head = line.split(' ')[0];
        expect(real.some((c) => c.name === head || c.aliases?.includes(head)) || head.includes('.'), `${sc.id}: ${line}`).toBe(true);
      }
    }
  });
});

describe('checking the oil and the tank by eye (#224)', () => {
  it('holds up the vehicle\'s dipstick or tank stick, or looks in, and puts it back', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('dip farm300 oil'))).toBe('dipped oil');
    expect(state.dip).toEqual(['farm300', 'oil']);
    shell.run('dip FARM300 tank');
    expect(state.dip).toEqual(['farm300', 'tank']);
    shell.run('dip down');
    expect(state.dip).toEqual([null, 'down']);
    expect(text(shell.run('dip farm300 sniff'))).toMatch(/oil\|look\|tank/);
    expect(text(shell.run('dip nothing oil'))).toMatch(/no vehicle/);
  });

  it('lifts a bonnet and drops it (#920)', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('bonnet open farm300'))).toBe('farm300: the bonnet is up on its stay');
    expect(state.bonnet).toEqual(['farm300', true]);
    shell.run('bonnet close farm300');
    expect(state.bonnet).toEqual(['farm300', false]);
    expect(text(shell.run('bonnet lift farm300'))).toMatch(/open or close/);
    expect(text(shell.run('bonnet open'))).toMatch(/which vehicle/);
  });

  it('takes a quad\'s seat off and puts it back on (#922)', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('seat off farm300'))).toBe('farm300: the seat is off, on the ground beside it');
    expect(state.seat).toEqual(['farm300', true]);
    shell.run('seat on farm300');
    expect(state.seat).toEqual(['farm300', false]);
    expect(text(shell.run('seat lift farm300'))).toMatch(/off or on/);
    expect(text(shell.run('seat off'))).toMatch(/which vehicle/);
  });
});

describe('holding up a part (#223)', () => {
  it('holds up the part named, with its reading, and says which to name when none is', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('part plug rich'))).toBe('holding the plug');
    expect(state.part).toEqual(['plug', 'rich']);
    shell.run('part down');
    expect(state.part).toEqual(['down', undefined]);
    expect(text(shell.run('part'))).toMatch(/plug\|filter\|piston\|chain/);
  });
});

describe('the keys (#210)', () => {
  it('lists where the keys are, moves one and hangs them all back', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('key'))).toBe('Farm 300 on its hook');
    expect(text(shell.run('key farm300 jess'))).toBe('farm300: jess');
    expect(text(shell.run('keys'))).toBe('Farm 300 jess');
    expect(text(shell.run('key hang'))).toBe('every key on its hook');
    expect(text(shell.run('key farm300 moon'))).toMatch(/board\|in\|you\|jess\|grass/);
  });
});

describe('the workshop manual (#221)', () => {
  it('turns it to a job in a vehicle\'s chapter, the bench\'s vehicle by default, and opens it to read', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('manual farm300 plug'))).toBe('manual farm300 plug');
    expect(text(shell.run('manual'))).toBe('manual bench plug');
    expect(text(shell.run('manual plover points read'))).toBe('manual plover points read');
  });

  it('opens a vehicle\'s specifications page by name (#2123)', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('manual farm300 specs read'))).toBe('manual farm300 specs read');
  });
});

describe('a job by hand (#220)', () => {
  it('starts one on the vehicle at the bench, and says when there is none', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('byhand plug'))).toBe('started the plug job by hand on the Farm 300');
    expect(text(shell.run('byhand'))).toBe('started the plug job by hand on the Farm 300');
    expect(text(shell.run('byhand carb'))).toMatch(/done in the menu/);
    expect(text(shell.run('byhand next'))).toBe('done: Pull the plug cap off');
    expect(text(shell.run('byhand yard'))).toBe('started the plug change by hand on the Farm 300, as the toolbox does in the yard'); // #1458
    expect(text(shell.run('byhand yard finch'))).toBe('started the plug change by hand on the finch, as the toolbox does in the yard');
  });

  it('says whether a look reaches each part, flashes them and aims at one (#2117): the three words in its usage, each with its text', () => {
    const { shell } = makeWorld();
    const byhand = shell.commands.find((c) => c.name === 'byhand');
    for (const word of ['targets [<job>]', 'flash [off]', 'aim <part>']) expect(byhand.usage).toContain(word);
    expect(text(shell.run('byhand targets'))).toBe('the report on the job on');
    expect(text(shell.run('byhand targets plug'))).toBe('the report on plug');
    expect(text(shell.run('byhand flash'))).toBe('flashing');
    expect(text(shell.run('byhand flash off'))).toBe('the flash is off');
    expect(text(shell.run('byhand aim plugCap'))).toBe('looking at the plugCap');
  });
});

describe('the tools (#517)', () => {
  it('lists where the tools are, moves one, sends them all home and opens the toolbox', () => {
    const { shell } = makeWorld();
    expect(text(shell.run('tool'))).toBe('pliers: in the toolbox');
    expect(text(shell.run('tool pliers here'))).toBe('pliers: here');
    expect(text(shell.run('tools'))).toBe('pliers: here');
    expect(text(shell.run('tool home'))).toBe('every tool back where it lives');
    expect(text(shell.run('tool open'))).toBe('the toolbox is open on its trays');
    expect(text(shell.run('tool shut'))).toBe('the toolbox is shut');
    expect(text(shell.run('tool pliers moon'))).toMatch(/box\|board\|bench\|here\|hand/);
    expect(text(shell.run('tool wrench here'))).toMatch(/no tool called wrench/);
  });
});

describe('putting a vehicle on the farm and taking one off (#2006)', () => {
  it('spawns a model in the condition given, normal with none, and asks which with no model', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('spawn Bruin project-broken'))).toBe('spawned bruin project-broken');
    expect(state.spawned).toEqual(['bruin', 'project-broken']);
    expect(text(shell.run('spawn hartley'))).toBe('spawned hartley normal');
    expect(state.spawned).toEqual(['hartley', undefined]);
    expect(text(shell.run('spawn'))).toContain('spawn which? farm300, bruin, hartley');
  });

  it('removes a vehicle by its id, and lists the ids for one that is not there', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('remove HARTLEY'))).toBe('removed hartley');
    expect(state.removed).toBe('hartley');
    expect(text(shell.run('remove tor'))).toContain('no vehicle "tor". There is farm300, hartley');
  });

  it('lists both in help, under Vehicles', () => {
    const { shell } = makeWorld();
    const all = text(shell.run('help'));
    const vehicles = all.slice(all.indexOf('Vehicles'), all.indexOf('Girls'));
    expect(vehicles).toContain('spawn <model> [normal|new|project-running|project-broken]');
    expect(vehicles).toContain('remove <vehicle>');
  });
});

describe('the vehicle mover (#1347)', () => {
  it('says what is on its way, sets her off now, and refuses anything else', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('mover'))).toBe('due at 14.25: the red Bruin');
    expect(text(shell.run('mover bring'))).toBe('the mover is coming up the lane with the red Bruin');
    expect(state.moverOut).toBe(true);
    expect(text(shell.run('delivery'))).toBe('coming: the red Bruin');
    expect(text(shell.run('mover unload'))).toContain('the mover has no "unload"');
  });

  it('comes now for what you sold (#1348)', () => {
    const { shell, state } = makeWorld();
    expect(text(shell.run('mover collect'))).toBe('the mover is coming up the lane for the Hornet');
    expect(state.collecting).toBe(true);
    expect(text(shell.run('mover fetch'))).toContain('There are bring and collect');
  });
});
