// Dipping the tank: a stick down the filler shows what is really in it, whatever the gauge says (quirks.js: a gauge that reads high or
// sticks). Pure logic, no Three.js. Amy does it before she rides a quad whose gauge she knows lies; you do it by eye with U (dipCheck.js).

export const DEFAULT_DIP_PARAMS = {
  readNoise: 0.03, // the most the stick is out by, as a share of the tank (about a third of a litre on 12)
  lieBy: 0.15, // how far the gauge has to be from the stick, as a share of the tank, before it is called a lie
  amyDips: 0.9, // chance Amy dips the tank before she rides a quad whose gauge she knows is wrong
  tankDepth: 0.2, // metres from the floor of a tank to the top of it, which the stick's wet line is measured against (#224)
  neckDepth: 0.05, // metres from the filler neck's lip down to the top of the tank, looking in
  slosh: 0.06, // radians the fuel slops either way as the cap comes off, dying away
  torchFrom: 0.45, // darkness at which a torch lights the stick and the inside of the tank
  dipSeconds: 1.2, // seconds the dipstick is out of view while it is pushed home and pulled again
  oilBlackAt: 0.35, // engine wear since a service at which the oil on the dipstick has gone black
  jessRocks: 0.8, // chance Jess rocks a quad with no gauge she trusts and listens to it slosh before she rides it
  jessLowBelow: 0.25, // share of the tank under which the slosh sounds to her like next to nothing
  rockImpulse: 18, // how hard she rocks it, as a roll impulse (N m s) each way
};

export const DIP_PARAM_RANGES = {
  readNoise: [0, 0.1, 0.005],
  lieBy: [0.05, 0.5, 0.01],
  amyDips: [0, 1, 0.05],
  tankDepth: [0.05, 0.5, 0.01],
  neckDepth: [0, 0.2, 0.01],
  slosh: [0, 0.3, 0.01],
  torchFrom: [0, 1, 0.05],
  dipSeconds: [0.3, 4, 0.1],
  oilBlackAt: [0.05, 1, 0.05],
  jessRocks: [0, 1, 0.05],
  jessLowBelow: [0, 1, 0.05],
  rockImpulse: [0, 100, 1],
};

/**
 * What the stick shows for a tank, in words. `noise` is -1..1 (the wet line is never read exactly). `reserve` is the litres only the
 * tap's RESERVE position reaches.
 * @returns `share` is the share of the tank read off the stick, `low` that it is down in the reserve
 */
export function readTank(
  { litres, capacity, reserve = 0, noise = 0 }: { litres: number; capacity: number; reserve?: number; noise?: number },
  P: typeof DEFAULT_DIP_PARAMS = DEFAULT_DIP_PARAMS,
): { share: number; text: string; low: boolean } {
  const share = Math.min(1, Math.max(0, litres / capacity + noise * P.readNoise));
  const low = reserve > 0 && share * capacity <= reserve;
  let text: string;
  if (share < 0.02) text = 'Dry. Nothing on the stick';
  else if (share < 0.12) text = 'Barely wet. Next to nothing in there';
  else if (share < 0.3) text = 'About a quarter of a tank';
  else if (share < 0.45) text = 'About a third of a tank';
  else if (share < 0.62) text = 'About half a tank';
  else if (share < 0.82) text = 'About three quarters of a tank';
  else if (share < 0.97) text = 'Nearly full';
  else text = 'Full to the neck';
  return { share, text, low };
}

/** Whether the gauge reads far enough off the stick to be called a lie (`shown` and `share` are shares of the tank). */
export function gaugeLies(shown: number, share: number, P: typeof DEFAULT_DIP_PARAMS = DEFAULT_DIP_PARAMS): boolean {
  return Math.abs(shown - share) >= P.lieBy;
}
