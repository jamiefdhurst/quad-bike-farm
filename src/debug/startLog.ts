// One readable block per vehicle in the browser's console of everything dealt out at random at the start (#1890, from game.js's logStart): the
// lines are written by debug/startReport.ts. Tested on a stand-in game in tests/animalsLoadParts.test.js.

import { describeVehicle, type DealtVehicle } from './startReport.ts';

/** A vehicle, as the start's report reads it. */
interface StartUnit {
  id: string;
  name: string;
  where?: string;
  spec: { plateNumber?: number, tractor?: boolean };
  idleRpm: number;
  topRpm: number;
  engine: { params: { redlineRpm: number }, wear: number };
  variation: { roughness: number, litres: number };
  quad: {
    drivetrain: { worn: { gear: number, wear: number } | null };
    fuel: { tap: string };
    usage: { hours: number, odoMiles: number };
    tripMiles: number;
    quirks: { kinds: string[] };
    sump?: { level: number, burner: boolean } | null;
    tyres: DealtVehicle['tyres'];
    parkBrake: boolean;
    handSetting: number;
  };
}

/** A vehicle's history, as the report reads it (farm/history.js). */
interface History { faults?: { kind: string, level: number }[]; tinker?: { limiter: number, mixture: number } | null; lastRider?: string | null }

/** What the start's report reads of the game. */
export interface StartLogGame {
  units: StartUnit[];
  history: { quads: Record<string, History | undefined> };
  podRack: { podOn(id: string): string | null };
}

/** Writes the block for every vehicle. */
export function logStart(game: StartLogGame): void {
  for (const unit of game.units) {
    const h = game.history.quads[unit.id];
    const q = unit.quad;
    const worn = q.drivetrain.worn;
    console.info(
      describeVehicle({
        name: unit.name,
        where: unit.where,
        plate: unit.spec.plateNumber,
        idle: unit.idleRpm,
        top: unit.topRpm,
        redline: unit.engine.params.redlineRpm,
        roughness: unit.variation.roughness,
        litres: unit.variation.litres,
        tap: q.fuel.tap,
        hours: q.usage.hours,
        odo: q.usage.odoMiles,
        trip: q.tripMiles,
        pod: game.podRack.podOn(unit.id),
        wear: unit.engine.wear,
        faults: h?.faults ?? [],
        tinker: h?.tinker ?? null,
        lastRider: h?.lastRider ?? null,
        hasHistory: !!h,
        quirks: q.quirks.kinds,
        sump: q.sump ? { level: q.sump.level, burner: q.sump.burner } : null,
        tyres: q.tyres,
        parkBrake: q.parkBrake,
        wornGear: worn ? { gear: worn.gear, wear: worn.wear } : null,
        hand: unit.spec.tractor ? q.handSetting : null,
      }),
    );
  }
}
