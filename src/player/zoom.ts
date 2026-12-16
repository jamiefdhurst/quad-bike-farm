// Holding V brings what you're looking at closer, from any seat (#620). At the controls with the dash in front of your eyes it leans you
// in to the dash, as it always has; anywhere else, and from the back or a bench seat, the field of view narrows and mouse look carries
// on, so you can pick something out down the lane. Pure: the Player hands in what it sees and sets the camera from what comes back.

import type { PlayerParams } from './playerParams.ts';

/** What the zoom brings closer: the dash, leaning in to it, or the view, narrowing the field of view. */
export type ZoomKind = 'dash' | 'view';
/** How far in the zoom is, 0..1, and what it brings closer. */
export interface ZoomState { amount: number, kind: ZoomKind }

/** Whether V holds the zoom this frame: riding, free to look about, and not turned round to look back (C wins over it). */
export function zoomHeld({ riding, lookEnabled, lookBack, v }: { riding: boolean, lookEnabled: boolean, lookBack: number, v: boolean }): boolean {
  return !!(riding && lookEnabled && lookBack === 0 && v);
}

/** Degrees down from level the view rests at as you sit down (the Player's mount). */
export const REST_PITCH = -12;

/**
 * What the zoom brings closer, picked as it starts: 'dash' at the controls when you are looking down (`lookDown`, degrees below the
 * resting view, at least `zoomDashDown`) and the dash's middle is within `zoomDashAim` degrees of where you are looking (`dashAngle`,
 * null where there is no dash), otherwise 'view'. Looking down matters in a car, whose dash is only 8 to 13 degrees under the resting
 * view, so looking along the road would otherwise always lean in.
 */
export function zoomKind(
  { seat, dashAngle, lookDown }: { seat: string, dashAngle: number | null, lookDown: number }, p: Pick<PlayerParams, 'zoomDashAim' | 'zoomDashDown'>,
): ZoomKind {
  return seat === 'rider' && dashAngle != null && dashAngle <= p.zoomDashAim && lookDown >= p.zoomDashDown ? 'dash' : 'view';
}

/**
 * One frame of the zoom. `state` is { amount 0..1, kind }; `pick` says what it would bring closer now, and is only asked as a zoom
 * starts from nothing, so the kind stays put while you look about with it held and while it eases back.
 */
export function stepZoom(state: ZoomState, held: boolean, dt: number, p: Pick<PlayerParams, 'dashZoomTime'>, pick: () => ZoomKind): ZoomState {
  const kind = held && state.amount === 0 ? pick() : state.kind;
  const step = dt / Math.max(0.01, p.dashZoomTime);
  const amount = Math.min(1, Math.max(0, state.amount + (held ? step : -step)));
  return { amount, kind };
}

/** How far in, eased at both ends. */
export function zoomEase(amount: number): number {
  return amount * amount * (3 - 2 * amount);
}

/** The field of view for a zoom state: from `baseFov` towards the dash's or the view's. */
export function zoomFov(baseFov: number, { amount, kind }: ZoomState, p: Pick<PlayerParams, 'dashZoomFov' | 'zoomFov'>): number {
  const to = kind === 'dash' ? p.dashZoomFov : p.zoomFov;
  return baseFov + (to - baseFov) * zoomEase(amount);
}
