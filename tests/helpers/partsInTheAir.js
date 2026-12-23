// The parts whose target is further from anything the vehicle's model draws than a target is wide, at the bench or with the toolbox open in
// the yard, as they were when #1878 added the measure: none of them was moved by #1878, and most are parts the models don't draw (a caliper,
// a bearing, a track rod, the jacking point under a wheel), so the ball is in the air where the part would be. #2137 takes them. The
// list only shrinks: tests/helpers/partReach.js fails a part that is off and not on it, and a part on it that is now on what it is for.
// By part, the vehicles it is in the air on.

const ALL = ['adder', 'asp', 'bruin', 'clipper', 'crag', 'farm300', 'finch', 'griffin', 'hartley', 'hornet', 'plover', 'rb300', 'rusty', 'shepherd', 't185', 'tor', 'tz65', 'ursa', 'vauclair', 'yak'];

export const IN_THE_AIR = {
  wheel: ALL,
  trackRod: ALL,
  bearing: ALL,
  caliper: ALL.filter((id) => id !== 'plover'),
  brakeDrum: ['plover'],
  hubNut: ['hartley', 'yak'],
  wheelNuts: ['hartley', 'yak'],
  tyre: ['crag', 'hartley', 'plover', 'shepherd', 't185', 'tor', 'tz65'],
  valve: ['hartley', 'plover', 'shepherd', 't185', 'tz65'],
  valve_fl: ['plover', 'shepherd', 't185', 'tz65'],
  valve_rl: ['hartley', 'plover', 'shepherd', 'tz65'],
  valve_rr: ['hartley'],
  spotlamps: ['adder', 'bruin', 'clipper', 'crag', 'farm300', 'hornet', 'plover', 'shepherd', 't185', 'tor', 'ursa'],
  spotStalks: ['clipper', 'hornet', 'shepherd'],
  silencer: ['bruin', 'farm300', 'hornet', 'rb300', 'ursa'],
  'quick:silencer': ['rusty'],
  battery: ['crag', 'finch', 'tor', 'yak'],
  redTerminal: ['hartley', 'yak'],
  blackTerminal: ['hartley', 'yak'],
  holdDown: ['hartley', 'yak'],
  snorkelPipe: ['crag', 'tor'],
  snorkelJoint: ['crag', 'tor'],
  airFilter: ['clipper', 'hartley'],
  sump: ['plover', 't185'],
  drainPlug: ['crag', 'vauclair'],
  radiatorCap: ['adder'],
  hoseClip: ['hartley'],
  podClamp: ['hartley'],
  bleedScrew: ['yak'],
  tankFiller: ['yak'],
  engineTop: ['clipper'],
};

/** Whether part `key` on vehicle `id` is on the list. */
export function inTheAir(id, key) {
  return !!IN_THE_AIR[key]?.includes(id);
}
