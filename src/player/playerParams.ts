export const DEFAULT_PLAYER_PARAMS = {
  walkSpeed: 2.2, // m/s
  jogSpeed: 4.4, // m/s with Shift
  acceleration: 10, // 1/s, how quickly speed follows input
  gravity: 20, // m/s^2 (a little heavier than real for snappier landings)
  mouseSensitivity: 0.0022, // radians per pixel
  eyeHeight: 1.62, // above the feet
  headBobWalk: 0.03, // metres
  headBobJog: 0.055,
  headBobRate: 1.9, // steps per metre travelled
  interactRange: 3.2, // metres
  dismountSpeed: 1.4, // m/s, roughly walking pace; faster than this you jump off and the quad carries on
  mountSpeed: 3, // m/s; you can hop on a moving quad up to this, if you can catch it
  leapSideSpeed: 2.6, // m/s you push yourself out sideways jumping off at speed
  leapCarry: 0.5, // fraction of the quad's velocity you keep when you jump off
  leapHop: 1.6, // m/s upwards as you jump
  stumbleTime: 0.9, // seconds you're off balance after jumping off at full speed
  stumbleDecel: 9, // m/s^2 you slow down at while stumbling
  stumbleFullSpeed: 12, // m/s; jumping off at this speed or faster is the full stumble
  stumbleDip: 0.32, // metres the camera drops on landing at full stumble
  stumbleRoll: 14, // degrees the camera rolls as you jump at full stumble
  rideYawLimit: 160, // degrees either side when seated, enough to look back at a passenger
  ridePitchUp: 60,
  ridePitchDown: 65,
  rideCameraShake: 1.0, // multiplier on the vibration camera output
  bikeCameraLevel: 0.45, // how much of a two-wheeler's lean the view stays level against (0 leans with the bike, 1 stays level)
  lookBackYaw: 205, // degrees you turn round (past 180 to see back across the seat from out over your shoulder) holding C (or the middle mouse button) while riding
  lookBackPitch: -10, // degrees, a little down toward a passenger
  lookBackShift: 0.28, // metres your head moves out over the shoulder as you twist round
  lookBackTime: 0.35, // seconds to turn round, and back again
  lookBackFreedom: 35, // degrees the mouse can move the view while turned round
  dashZoomFov: 42, // field of view while holding V to look closely at the dash (and a pod, if one's fitted)
  dashZoomDistance: 0.44, // metres your eyes come in to, from the middle of the dash
  dashZoomTime: 0.3, // seconds to lean in or zoom in, and back again
  zoomFov: 25, // field of view while holding V in any seat to bring what you're looking at closer (75 is the normal view)
  zoomDashAim: 18, // degrees from where you look that the dash's middle must be, at the controls, for V to lean in to it instead
  seatMoveTime: 0.5, // seconds your view eases across moving to another seat without getting out (#917)
  seatLookAngle: 20, // degrees from the middle of your view a seat's cushion may be for E to move you to it
  zoomDashDown: 6, // degrees below the view you sit down with that you must be looking, too, for V to lean in to the dash (a car's dash is near the road)
};

export type PlayerParams = typeof DEFAULT_PLAYER_PARAMS;

export const PLAYER_PARAM_RANGES = {
  walkSpeed: [0.5, 5, 0.1],
  jogSpeed: [1, 10, 0.1],
  acceleration: [1, 40, 0.5],
  gravity: [5, 40, 0.5],
  mouseSensitivity: [0.0005, 0.006, 0.0001],
  eyeHeight: [1.2, 2, 0.01],
  headBobWalk: [0, 0.15, 0.005],
  headBobJog: [0, 0.2, 0.005],
  headBobRate: [0.5, 4, 0.05],
  interactRange: [1, 6, 0.1],
  dismountSpeed: [0.2, 5, 0.1],
  mountSpeed: [0, 8, 0.1],
  leapSideSpeed: [0, 8, 0.1],
  leapCarry: [0, 1, 0.05],
  leapHop: [0, 5, 0.1],
  stumbleTime: [0, 3, 0.05],
  stumbleDecel: [1, 30, 0.5],
  stumbleFullSpeed: [3, 25, 0.5],
  stumbleDip: [0, 1, 0.01],
  stumbleRoll: [0, 45, 1],
  rideYawLimit: [30, 170, 1],
  ridePitchUp: [10, 89, 1],
  ridePitchDown: [10, 89, 1],
  rideCameraShake: [0, 3, 0.05],
  bikeCameraLevel: [0, 1, 0.05],
  lookBackYaw: [60, 240, 1],
  lookBackPitch: [-60, 30, 1],
  lookBackShift: [0, 0.4, 0.01],
  lookBackTime: [0.05, 1.5, 0.05],
  lookBackFreedom: [0, 90, 1],
  dashZoomFov: [20, 75, 1],
  dashZoomDistance: [0.15, 0.8, 0.01],
  dashZoomTime: [0.05, 1.5, 0.05],
  zoomFov: [10, 60, 1],
  zoomDashAim: [0, 45, 1],
  zoomDashDown: [0, 30, 1],
  seatMoveTime: [0.1, 2, 0.05],
  seatLookAngle: [5, 45, 1],
};
