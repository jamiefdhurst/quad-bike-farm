// What every vehicle is called in the game: the made-up maker and model on its badge, never a real make or model, and never its colour (a
// bought one can be repainted, and there can be two of a model one day). `full` is for panels, the FAQ and the wheel ("Kestrel Farm 300");
// `say` is what the girls and the toasts call it after "the" ("the Farm 300"). Pure; the specs, the girls' lines and the FAQ read it.

import { modelOf } from './unitIds.ts';

/** A vehicle's names: its maker and model on the badge, and what it is called after "the". */
export interface VehicleName { maker: string; model: string; say: string }

export const VEHICLE_NAMES = {
  farm300: { maker: 'Kestrel', model: 'Farm 300', say: 'Farm 300' },
  bruin: { maker: 'Tamura', model: 'Bruin 660', say: 'Bruin' },
  hornet: { maker: 'Tamura', model: 'Hornet 200', say: 'Hornet' },
  rb300: { maker: 'Ridgeback', model: 'RB300', say: 'RB300' },
  adder: { maker: 'Viper', model: 'Adder 250', say: 'Adder' },
  asp: { maker: 'Viper', model: 'Asp 50', say: "kids' quad" },
  tz65: { maker: 'Tamura', model: 'TZ 65', say: 'mini moto' },
  shepherd: { maker: 'Ridgeback', model: 'Shepherd 200', say: 'Shepherd' },
  clipper: { maker: 'Ridgeback', model: 'Clipper 12', say: 'mower' },
  t185: { maker: 'Kestrel', model: 'T185', say: 'old three-wheeler' },
  plover: { maker: 'Ashby', model: 'Plover 125', say: 'Plover' },
  ursa: { maker: 'Tamura', model: 'Ursa 450', say: 'loan quad' },
  hartley: { maker: 'Hartley', model: '35', say: 'tractor' },
  yak: { maker: 'Ridgeback', model: 'Yak 4010', say: 'Yak' },
  tor: { maker: 'Moorland', model: 'Tor', say: 'Tor' },
  crag: { maker: 'Moorland', model: 'Crag', say: 'Crag' },
  finch: { maker: 'Thorne', model: 'Finch', say: 'Finch' },
  griffin: { maker: 'Ashby', model: 'Griffin', say: 'Griffin' },
  vauclair: { maker: 'Vauclair', model: '39D', say: 'Vauclair' }, // your own car: "the Vauclair", as you'd say "the Kestrel"
};

/**
 * Vehicles that are scenery and not in the fleet (so they have no spec, and VEHICLE_NAMES stays one entry to a spec): the neighbour's loader tractor (#926), a Calder Dene 100, and the vehicle mover's pickup and trailer (#1345).
 * Same shape as VEHICLE_NAMES; nothing lends or sells them.
 */
export const SCENERY_NAMES = {
  dene: { maker: 'Calder', model: 'Dene 100', say: 'loader tractor' },
  drover: { maker: 'Thorne', model: 'Drover', say: 'pickup' }, // the vehicle mover's double-cab pickup (#1345)
  tb3: { maker: 'Fenwick', model: 'TB3', say: 'tilt-bed trailer' }, // and the trailer it tows
};

export const MAKER_NAMES = [...new Set(Object.values(VEHICLE_NAMES).map((n) => n.maker))];

// Each takes a model's id or a unit's (`bruin-2` is called what `bruin` is: the name comes from the model, #1340).
const BY_ID: Record<string, VehicleName> = VEHICLE_NAMES;
const namesOf = (id: string): VehicleName => BY_ID[modelOf(id)];

/** "Kestrel Farm 300": the panels, the FAQ, the wheel. */
export const fullName = (id: string): string => `${namesOf(id).maker} ${namesOf(id).model}`;

/** "Farm 300", "mini moto": after "the" in a sentence. */
export const sayName = (id: string): string => namesOf(id).say;

/** "the Farm 300", "the mini moto". */
export const thePhrase = (id: string): string => `the ${namesOf(id).say}`;

/** A full name without its maker ("Kestrel Farm 300" is "Farm 300"): the logbook's column and the lists where the maker is the same noise. */
export function modelOnly(name: unknown): string {
  const [first, ...rest] = String(name).split(' ');
  const model = rest.join(' ');
  return MAKER_NAMES.includes(first) && model && !/^\d+$/.test(model) ? model : String(name); // "Hartley 35" on its own is a name, "35" is not
}
