// The registrations dealt to the vehicles you buy, are brought or spawn (#2301): which models go on the road, how old each can be, and every registration
// already spoken for. Pure; the market deals them (classifieds.ts) as an ad goes up, so an ad's picture, the vehicle and the save all say the same.

import { dealRegistration, THIS_YEAR, type Years } from '../world/registrations.ts';
import { LAYOUT } from '../world/layout.ts';
import { VISITOR_KINDS, LANE_KINDS, A_ROAD_KINDS } from '../world/traffic.ts';
import { CAR_PARK_REGS, SMALL_FARM_PARKED } from '../world/villagePlaces.ts';
import { OWN_PLATES } from '../vehicle/ownPlates.ts';
import type { Random } from '../core/saveData.ts';

/** The road vehicles, by model, and the years its body was sold new in: the ones sold on their miles. Nothing else has a plate. */
export const PLATE_YEARS: Record<string, Years> = {
  tor: { from: 1971, to: 1983 },
  crag: { from: 1990, to: 1993 },
  finch: { from: 1976, to: 1982 },
  griffin: { from: 1993, to: 1996 },
  vauclair: { from: 1987, to: 1989 },
  plover: { from: 1949, to: 1952 },
};

/** Every registration on the farm or its roads that isn't dealt: the farm's own, the girls', yours, the visitors' and the ones parked for good. */
export const KNOWN_REGISTRATIONS: readonly string[] = [
  ...Object.values(OWN_PLATES), ...Object.values(VISITOR_KINDS).flatMap((k) => k.regs), ...LAYOUT.neighbourFarm.parked.flatMap((p) => ('reg' in p && p.reg ? [p.reg] : [])),
  SMALL_FARM_PARKED.reg, ...CAR_PARK_REGS, ...new Set([LANE_KINDS, A_ROAD_KINDS].flatMap((kinds) => Object.values(kinds).flatMap((k) => k.regs))),
];

/** A registration for one of `model`, right for its age and in nobody else's hands (`dealt` is the ones dealt before), or undefined for one with no plate. */
export function registrationFor(random: Random, model: string, brandNew: boolean, dealt: readonly (string | undefined)[]): string | undefined {
  if (!Object.hasOwn(PLATE_YEARS, model)) return undefined;
  const years = brandNew ? { from: THIS_YEAR, to: THIS_YEAR } : PLATE_YEARS[model]; // one never registered goes on this year's plates
  return dealRegistration(random, years, [...KNOWN_REGISTRATIONS, ...dealt.filter((r) => r !== undefined)]);
}
