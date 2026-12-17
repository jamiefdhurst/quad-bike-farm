// The vehicle mover's way in and out (#1347): up the lane and the drive as every visitor comes (traffic.js planVisit), on into the yard, round the turning circle
// so the pickup faces back down the drive with the trailer behind it, stopped there while the vehicle comes off, then out the way it came. Pure; the steps are a
// `Visit`'s (traffic.js) and world/deliveryHost.js drives them. The circle is the one kept clear for the lorries (layout.js LORRY_PLAN, docs/farm-plan.md "Room to turn").

import { planVisit } from './traffic.js';

/** The rig's lengths behind the pickup's middle, in metres (pickupModel.js, plantTrailerModel.js): to its tow ball, from the ball to the trailer's axles, and the deck's tail behind them. */
export const RIG = { ball: 2.97, drawbar: 3.4, tail: 2.27 };

/** The turning circle: its middle and the radius it is driven round. */
export interface Circle { x: number; z: number; r: number }

/** A step of a visit (traffic.js `Visit`): its `type` and what that type reads. */
export interface VisitStep { type: string; [k: string]: unknown }

/**
 * Where the pickup stops on the circle and where the driver stands to work the tilt, in world metres: round the circle (`circle` { x, z, r }: its middle and the
 * radius it is driven round) and stopped `ahead` m past its southern point, facing east (the drive's way out), with the trailer straight behind. The tilt pump is
 * on the trailer's drawbar, so she stands beside the front of the trailer on the driver's side.
 */
export function deliveryStop(circle: Circle, ahead = 5): { stop: { x: number, z: number, yaw: number }, pump: { x: number, z: number }, tail: { x: number, z: number } } {
  const stop = { x: circle.x + ahead, z: circle.z + circle.r, yaw: Math.PI / 2 };
  const axles = stop.x - RIG.ball - RIG.drawbar;
  return { stop, pump: { x: axles + 2.4, z: stop.z + 1.4 }, tail: { x: axles - RIG.tail, z: stop.z } };
}

/**
 * The steps of the mover's visit (`Visit`'s shape): in along the lane from `from`'s end (+1 from the north, -1 from the south) and the drive as any visitor, round the
 * circle anticlockwise as seen from above (west along its north side, south down its west, east along its south), stopped; out of the cab to the pump, where she stays
 * (`unload`, or `stay` as given: a collection's) until the vehicle is off (or on); back in, up onto the drive and away along the lane to the end she came in at.
 */
export function planDelivery({ places, circle, from, farmSpeed, stay = 'unload', after = 'unloaded' }: {
  places: { road: { fromX: number, z: number } }, circle: Circle, from: number, farmSpeed: number, stay?: string, after?: string,
}): VisitStep[] {
  const visit = planVisit({ places, from, to: from, does: 'parcel', farmSpeed });
  const [driveIn] = visit;
  const driveOut = visit[visit.length - 1]; // along the drive's north side and out onto the lane
  const { road } = places;
  const { x: cx, z: cz, r } = circle;
  const { stop, pump } = deliveryStop(circle);
  const d = r * Math.SQRT1_2;
  const sp = (p: { x: number, z: number }, speed = farmSpeed): { x: number, z: number, speed: number } => ({ ...p, speed });
  return [
    driveIn,
    {
      type: 'drive',
      path: [
        sp({ x: road.fromX - 6, z: road.z + 1 }),
        sp({ x: cx + r + 10, z: road.z + 1 }, 5),
        { x: cx + 4, z: cz - r, speed: 3.5 },
        { x: cx - d, z: cz - d, speed: 3 },
        { x: cx - r, z: cz, speed: 3 },
        { x: cx - d, z: cz + d, speed: 3 },
        { x: cx, z: cz + r, speed: 3 },
        { ...stop, stop: true },
      ],
    },
    { type: 'event', event: 'arrived' },
    { type: 'exit' },
    { type: 'walk', to: [pump] },
    { type: 'stay', event: stay, at: pump },
    { type: 'event', event: after },
    { type: 'walk', to: [{ x: stop.x - 0.2, z: stop.z + 1.4 }] },
    { type: 'enter' },
    {
      type: 'drive',
      path: [
        { x: stop.x + 10, z: stop.z - 4, speed: 4 },
        sp({ x: Math.max(cx + r + 14, stop.x + 20), z: road.z - 1 }, 5),
        sp({ x: road.fromX + 6, z: road.z - 1 }),
      ],
    },
    driveOut,
  ];
}
