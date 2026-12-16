// A vehicle's parts that were made the first time they were wanted, made ahead behind a card instead (#1801): what is under a quad's seat (shown
// when you lift it), the engine under the Yak's bed (shown when it tips), the tyres' worn looks (swapped as the tread wears) and the marks of a
// cracked plastic and its cable ties. Each was a frame's build in play: 60 geometries the first time a seat came off, 117 the first time the bed went
// up, 74 for a delivered quad's worn tyres. Made hidden, and shown by the same code that used to make them.

import type { BufferGeometry, Mesh, Object3D } from 'three';
import { buildUnderSeat } from './underSeat.js';
import { buildBedBay } from './yakBay.js';
import { wearLook, wornTyre } from './detail/tread.ts';

/** A mesh, told by Three.js's own flag (`isMesh`), as the JavaScript tested it. */
const isMesh = (o: Object3D): o is Mesh => 'isMesh' in o && o.isMesh === true;

/** The tyre geometries on `model`, each once (a model's tyres share theirs). */
export function tyresOf(model: Object3D): BufferGeometry[] {
  const out = new Set<BufferGeometry>();
  model.traverse((o) => {
    if (isMesh(o) && o.geometry?.userData.tyre) out.add(o.geometry);
  });
  return [...out];
}

/** What else makes its parts ahead: a vehicle's cracked plastics (plasticMarks.js). */
interface PreparesSteps { prepareSteps(): Iterable<unknown> }

/**
 * The steps that make `model`'s parts ahead, one a step. `looks(geometry)` is the worn looks to make for each tyre (detail/tread.ts `WEAR_LOOKS`'s
 * index): every one for a vehicle whose tread is not dealt yet, the next one for one whose is. `plasticMarks` is the vehicle's (plasticMarks.js),
 * or null. `tyres` is its tyres' new geometries if they are known (a tyre swapped for a worn look carries the same looks).
 */
export function* partsAheadSteps(
  model: Object3D,
  { looks = () => [1, 2, 3], plasticMarks = null, bedBay = false, tyres = null }: {
    looks?: (geometry: BufferGeometry) => number[]; plasticMarks?: PreparesSteps | null; bedBay?: boolean; tyres?: BufferGeometry[] | null;
  } = {},
): Generator<unknown, void, unknown> {
  const lift = model.userData.seatLift;
  if (lift && !lift.built) {
    lift.built = buildUnderSeat(lift);
    lift.built.visible = false;
    lift.root.add(lift.built);
    yield;
  }
  const root = model.getObjectByName('bodyRoot');
  if (bedBay && root && !model.getObjectByName('bedBay')) {
    buildBedBay(root).visible = false;
    yield;
  }
  for (const geo of tyres ?? tyresOf(model)) {
    for (const look of looks(geo)) {
      if (look > 0 && !geo.userData.tyre.variants[look]) {
        wornTyre(geo, look);
        yield;
      }
    }
  }
  if (plasticMarks) yield* plasticMarks.prepareSteps();
}

/** The next worn look of a tyre on a vehicle whose tread is `tread` (0..1 left): the one it would swap to next, if any. */
export const nextLook = (tread: number): number[] => {
  const look = wearLook(tread);
  return look < 3 ? [look, look + 1] : [look];
};
