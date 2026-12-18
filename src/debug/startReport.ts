// What was dealt out at the start of a game, one block per vehicle, for the console: where it stands, its engine, meters, history,
// leftover tinkering, quirks and anything else that's random per vehicle, so it can be checked at a glance. Pure: it reads a
// plain description, so it's tested without the game.

const n = (v: unknown, digits = 1): string => Number(v).toFixed(digits);

/** A vehicle as it was dealt, as the console's start report describes it. */
export interface DealtVehicle {
  name: string;
  where?: string; // where it starts
  plate?: string; // the front plate digit(s) it wears
  idle?: number; // warm idle rpm
  top?: number; // full-throttle rpm
  redline: number;
  roughness: number;
  litres: number;
  tap: string; // starting fuel tap position
  hours: number; // the meters: hours,
  odo: number; // miles
  trip: number; // and the trip
  pod: string | null; // 'analogue' | 'digital' | null
  wear: number;
  faults: { kind: string, level: number }[];
  tinker: { limiter: number, mixture: number } | null;
  lastRider: string | null;
  parkBrake?: boolean; // whether its parking brake starts on
  tyres?: { gauge(): string, describe(): string } | null; // a TyreSet: pressures, brands and tread
  sump?: { level: number, burner: boolean } | null; // a four-stroke's engine oil level, and whether it burns oil
  quirks: string[];
  wornGear: { gear: number, wear: number } | null;
  hand: number | null; // the tractor's hand throttle at the start
  hasHistory?: boolean; // false for a vehicle that has no history dealt (the tractor)
}

export function describeVehicle(v: DealtVehicle): string {
  const lines = [`${v.name}${v.where ? ` (${v.where})` : ''}`];
  lines.push(`  engine:   idle ${v.idle} rpm, top ${v.top} rpm (redline ${v.redline}), roughness ${n(v.roughness, 2)}, ${n(v.litres)} L, tap ${v.tap}`);
  lines.push(`  meters:   ${n(v.hours)} h, ${n(v.odo)} mi, trip ${n(v.trip)}, pod: ${v.pod ?? 'none'}${v.plate ? `, plate ${v.plate}` : ''}`);
  if (v.hand != null) lines.push(`  hand throttle: ${n(v.hand, 2)}`);
  if (v.hasHistory === false) {
    lines.push(`  wear:     ${n(v.wear, 3)} (no history dealt)`);
  } else {
    lines.push(`  wear:     ${n(v.wear, 3)}`);
    lines.push(`  faults:   ${v.faults.length ? v.faults.map((f) => `${f.kind} ${n(f.level, 2)}`).join(', ') : 'none'}`);
    lines.push(`  tinkered: ${v.tinker ? [v.tinker.limiter ? `throttle stop out ${v.tinker.limiter} turn${v.tinker.limiter > 1 ? 's' : ''}` : '', v.tinker.mixture ? `mixture ${v.tinker.mixture} click${v.tinker.mixture > 1 ? 's' : ''} rich` : ''].filter(Boolean).join(', ') : 'no'}`);
    lines.push(`  last out: ${v.lastRider ?? 'nobody'}`);
  }
  if (v.tyres) lines.push(`  tyres:    ${v.tyres.gauge()}; ${v.tyres.describe()}`);
  if (v.parkBrake !== undefined) lines.push(`  parking brake: ${v.parkBrake ? 'on' : 'off'}`);
  if (v.sump) lines.push(`  oil:      sump ${n(v.sump.level, 2)}${v.sump.burner ? ', burns oil' : ''}`);
  lines.push(`  quirks:   ${v.quirks.length ? v.quirks.join(', ') : 'none'}`);
  if (v.wornGear) lines.push(`  gearbox:  jumps out of gear ${v.wornGear.gear} (worn ${n(v.wornGear.wear, 2)})`);
  return lines.join('\n');
}
