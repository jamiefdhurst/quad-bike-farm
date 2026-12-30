// Where steam off a hot engine leaves the vehicle (#916). A water-cooled engine boils its coolant, so the steam comes out at the radiator:
// through the grille and from under the bonnet's front edge on a car, a tractor or a UTV, behind the front rack or out of the opening in the nose on a quad. An air-cooled
// quad's engine sits under the seat, so its hot metal steams from there. Pure: quadUnit.js turns the answer into a point in the world.

/** How far above the seat anchor an air-cooled engine's steam starts, in metres. */
export const SEAT_STEAM_RISE = 0.1;

interface XYZ { x: number; y: number; z: number }

/** What a spec tells it: whether its engine has a radiator, and where the radiator is. */
export interface SteamSpec { engine?: { waterCooled?: boolean }; radiatorAt?: XYZ }

export type SteamSource = Readonly<{ from: 'radiator'; at: XYZ }> | Readonly<{ from: 'seat'; rise: number }>;

/**
 * @param spec a vehicle spec from quadSpecs.ts
 * @param waterCooled whether the engine in it has a radiator (the engine's own params, as a swapped engine brings its own)
 * @returns the radiator's point in the model's own space, or the seat anchor with how far above it
 */
export function steamSource(spec: SteamSpec, waterCooled: boolean = !!spec.engine?.waterCooled): SteamSource {
  if (!waterCooled || !spec.radiatorAt) return SEAT;
  let s = RADIATORS.get(spec);
  if (!s) RADIATORS.set(spec, (s = Object.freeze({ from: 'radiator', at: spec.radiatorAt })));
  return s;
}

// Made once each, as quadUnit.js asks twice a frame for every vehicle.
const SEAT: SteamSource = Object.freeze({ from: 'seat', rise: SEAT_STEAM_RISE });
const RADIATORS = new WeakMap<SteamSpec, SteamSource>();
