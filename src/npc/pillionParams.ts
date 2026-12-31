// Her body language riding pillion (pillionPose.js, pillionDynamics.js).
export const DEFAULT_PILLION_PARAMS = {
  // Leaning with the quad
  leanPerAccel: 0.03, // radians of lean into a corner per m/s^2 of sideways acceleration
  leanMax: 0.3, // radians
  tuckPerAccel: 0.012, // radians forward per m/s^2 of acceleration
  brakePerAccel: 0.035, // radians forward per m/s^2 of braking
  pitchMax: 0.35, // radians
  bodyFreq: 1.6, // Hz, how quickly her upper body follows
  bodyDamping: 0.55, // below 1 she overshoots a little and settles
  accelSmoothing: 0.12, // seconds
  // Bumps
  bounce: 0.45, // how much of the seat's vertical jolting reaches her
  bounceFreq: 2.4, // Hz
  bounceDamping: 0.35,
  bounceMax: 0.05, // metres
  bounceSlump: 1.5, // radians forward per metre she's squashed down

  // Holding on
  hugLean: 0.26, // radians forward while her arms are round you
  hugSlide: 0.05, // metres she shuffles forward on the seat, up against your back
  hugAhead: 0.42, // metres ahead of the pillion seat her hands meet
  hugHeight: 0.13, // metres above it
  hugGap: 0.06, // metres either side of the middle for each hand
  gripBlendTime: 0.5, // seconds to move her hands between holds
  // Her friend driving, she holds her by the waist (friendHold.ts)
  waistUp: 0.03, // metres above the small of her friend's back that she holds her
  waistSkin: 0.036, // metres from her hand's bones to what her palm is on
  waistCurl: 0.6, // how much of the way round a circle that size her fingers bend
  waistSlideMax: 0.2, // metres she may slide forward on the seat to reach
  waistLeanMax: 0.7, // radians she may lean with it
  waistShoulderMax: 0.5, // radians each shoulder may come forward with it
  // Nobody in front, her hands lie on her thighs
  waistSideBack: 0.9, // radians behind her friend's side her hand goes when she sits side-saddle
  waistSideLean: 0.3, // radians she may lean over to her sat like that
  thighAlong: 0.55, // how far from her hip to her knee
  thighRound: 1, // radians round the outside of her thigh the far hand goes, side-saddle behind her friend
  thighSkin: 0.101, // metres above the middle of her thigh her hand's bones lie

  // Looking about while riding behind you
  glanceEveryMin: 2.5, // seconds
  glanceEveryMax: 7,
  glanceHoldMin: 1.2,
  glanceHoldMax: 3,
  headSpeed: 4, // 1/s
};

export const PILLION_PARAM_RANGES = {
  leanPerAccel: [0, 0.1, 0.002],
  leanMax: [0, 0.8, 0.01],
  tuckPerAccel: [0, 0.08, 0.002],
  brakePerAccel: [0, 0.1, 0.002],
  pitchMax: [0, 0.8, 0.01],
  bodyFreq: [0.3, 5, 0.05],
  bodyDamping: [0.1, 2, 0.05],
  accelSmoothing: [0.01, 0.5, 0.01],
  bounce: [0, 1.5, 0.01],
  bounceFreq: [0.5, 6, 0.1],
  bounceDamping: [0.05, 2, 0.05],
  bounceMax: [0, 0.15, 0.005],
  bounceSlump: [0, 5, 0.1],
  hugLean: [0, 0.7, 0.01],
  hugSlide: [0, 0.15, 0.005],
  hugAhead: [0.2, 0.7, 0.005],
  hugHeight: [-0.1, 0.4, 0.005],
  hugGap: [0, 0.2, 0.005],
  gripBlendTime: [0.05, 2, 0.05],
  waistUp: [-0.05, 0.12, 0.005],
  waistSkin: [0, 0.05, 0.001],
  waistCurl: [0, 1.2, 0.02],
  waistSlideMax: [0, 0.25, 0.005],
  waistLeanMax: [0, 1.2, 0.01],
  waistShoulderMax: [0, 0.8, 0.01],
  waistSideBack: [0, 1.5, 0.05],
  waistSideLean: [0, 0.8, 0.05],
  thighAlong: [0.2, 0.9, 0.01],
  thighRound: [0, 1.5, 0.05],
  thighSkin: [0.04, 0.15, 0.001],
  glanceEveryMin: [0.5, 20, 0.5],
  glanceEveryMax: [0.5, 40, 0.5],
  glanceHoldMin: [0.2, 10, 0.1],
  glanceHoldMax: [0.2, 15, 0.1],
  headSpeed: [0.5, 15, 0.1],
};
