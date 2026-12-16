// The hum of a wheel bearing running dry (#326): a low drone that rises with road speed, louder the worse the bearing, heard from the wheel it is in.
// Pure, so a test can hold the pitch, the level and the place; rideAudio.ts plays it.

export const DEFAULT_BEARING_HUM_PARAMS = {
  baseHz: 70, // the hum at a crawl
  hzPerMetre: 11, // Hz it rises per m/s of road speed
  maxHz: 260, // where it stops climbing
  minSpeed: 0.4, // m/s under which the wheel is not turning enough to hum
  fullSpeed: 8, // m/s at which it reaches its full level
  minLevel: 0.15, // how bad the bearing is when it starts (faults.js), which the hum is quiet at
};

/**
 * The hum's pitch and level, 0 gain when the fault isn't there or the wheel isn't turning.
 * @param state  road speed (m/s), the fault's level (0..1), whether it has started
 * @param volume  the Sound tuning's bearingVolume
 */
export function bearingHum(state: { speed?: number, level: number, started: boolean }, volume = 1, params = DEFAULT_BEARING_HUM_PARAMS): { freq: number, gain: number } {
  const speed = Math.abs(state.speed ?? 0);
  if (!state.started || !(state.level > 0) || speed < params.minSpeed) return { freq: params.baseHz, gain: 0 };
  const freq = Math.min(params.maxHz, params.baseHz + params.hzPerMetre * speed);
  const turning = Math.min(1, speed / params.fullSpeed);
  const worse = Math.min(1, Math.max(0, state.level));
  return { freq, gain: volume * worse * worse * (0.3 + 0.7 * turning) * turning };
}

/**
 * Where the hum comes from: the faulty wheel's place on the ground, so it is loudest on its side and at its end.
 * @param wheel  the wheel's place in the vehicle's layout (x positive is the rider's left, z forward)
 * @param position  the vehicle's
 * @param yaw  heading, as the vehicle's yaw: forward is (sin yaw, cos yaw)
 */
export function humSource(wheel: { x: number, z: number }, position: { x: number, y: number, z: number }, yaw: number): { x: number, y: number, z: number } {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: position.x + wheel.z * s + wheel.x * c, y: position.y, z: position.z + wheel.z * c - wheel.x * s };
}
