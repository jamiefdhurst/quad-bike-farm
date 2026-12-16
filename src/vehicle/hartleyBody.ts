// After a Massey Ferguson 35.
// The tractor's numbers (TODO 98): a three-cylinder diesel, the Hartley 35, after the photos in
// `.scratch/quads/tractor/` (a studio three-quarter, two side-ons, the front, the rear, and three from the seat looking down on the
// dash). Every point is in the model's own frame (ground at y 0, +z forward, +x the driver's left). Pure numbers, no materials, so a
// test can check them. Where the photos disagreed with the old model: the wheels are smaller (a 28 inch rear rim, a 16 inch front), the
// whole machine lower (the bonnet's ridge at 1.19 m, the steering wheel's centre at 1.2), the instruments set straight into the
// red metal of a sloping cowl, and the headlamps in red cups on the bonnet's sides, not on stalks.

/** The wheels: a big lugged 11.2-28 behind and a narrow ribbed 5.50-16 in front. */
export const MF_WHEELS = {
  rearR: 0.585, frontR: 0.355, rearX: 0.62, frontX: 0.58, frontZ: 0.915, rearZ: -0.915,
  rearW: 0.3, frontW: 0.14, rearRim: 0.356, frontRim: 0.2,
};

/** The sheet metal of the front: the bonnet's stations (z, width, bottom, top), the nose shell, and the face's grille. */
export const MF_BONNET = [
  { z: 0.36, w: 0.46, y0: 0.86, y1: 1.18 },
  { z: 0.7, w: 0.46, y0: 0.86, y1: 1.2 },
  { z: 1.05, w: 0.45, y0: 0.86, y1: 1.2 },
  { z: 1.18, w: 0.44, y0: 0.86, y1: 1.18 },
];
export const MF_NOSE = [
  { z: 1.1, w: 0.46, y0: 0.58, y1: 1.16 },
  { z: 1.28, w: 0.44, y0: 0.56, y1: 1.15 },
  { z: 1.4, w: 0.36, y0: 0.62, y1: 1.08 },
];
/** The grille follows the nose's own face (a superellipse of exponent `e`): it is the face's outline pulled in by `inset`, so it is the same shape. */
export const MF_GRILLE = { z: 1.4, slats: 10, inset: 0.84 };
export const MF_NOSE_FACE = { z: 1.4, cx: 0, cy: 0.85, hw: 0.18, hh: 0.23, e: 3.4 };
/** A round headlamp in a red cup on each side of the nose. */
export const MF_LAMP = { x: 0.27, y: 0.93, z: 1.33, r: 0.065, cup: 0.078, depth: 0.08 };

/** The cowl behind the bonnet, which is the fuel tank and the instrument panel: stations (z, width, bottom, top). The top slopes to the driver. */
export const MF_PANEL = { tilt: 1.2, at: [0, 1.13, 0.2], span: 0.34 }; // the panel's plane, as the dash group's tilt, a point on it and its length along z
export const panelY = (z: number): number => MF_PANEL.at[1] + Math.tan(Math.PI / 2 - MF_PANEL.tilt) * (z - MF_PANEL.at[2]);
export const MF_COWL = [
  { z: 0.4, w: 0.34, y0: 0.88, y1: panelY(0.4) - 0.006 },
  { z: 0.3, w: 0.44, y0: 0.88, y1: panelY(0.3) - 0.006 },
  { z: 0.1, w: 0.5, y0: 0.88, y1: panelY(0.1) - 0.006 },
  { z: -0.06, w: 0.5, y0: 0.9, y1: 1.07 },
  { z: -0.14, w: 0.44, y0: 0.92, y1: 1.02 },
];

/** Where the cowl's top is at (x, z): the loft's own section (a superellipse of exponent `e`) between its stations, so things standing on it sit on it. Returns { y, slope } (slope is dy/dz along the top at that x). */
export function cowlTop(x: number, z: number, e = 6): { y: number; slope: number } {
  const at = (zz: number): number => {
    for (let i = 0; i < MF_COWL.length - 1; i++) {
      const a = MF_COWL[i];
      const b = MF_COWL[i + 1];
      if (zz <= a.z && zz >= b.z) {
        const k = (zz - b.z) / (a.z - b.z);
        const w = b.w + (a.w - b.w) * k;
        const y0 = b.y0 + (a.y0 - b.y0) * k;
        const y1 = b.y1 + (a.y1 - b.y1) * k;
        const u = Math.min(1, Math.abs(x) / (w / 2)) ** e;
        return (y0 + y1) / 2 + ((y1 - y0) / 2) * (1 - u) ** (1 / e);
      }
    }
    return 0;
  };
  const d = 0.005;
  return { y: at(z), slope: (at(z + d) - at(z - d)) / (2 * d) };
}

/** The steering wheel's centre (a fixed point), the column's rake and the wheel's radius. The column's foot is on the cowl behind the panel. */
export const MF_STEERING = { column: [0, 1.08, -0.02], rake: 0.75, length: 0.164, r: 0.22 };

/** The seat, its pan and cushion, at the rider's anchor (a fixed point). */
export const MF_SEAT = { x: 0, y: 1.12, z: -0.8, r: 0.22 };

/** The mudguards: radius over the tyre, width, how far round they go. */
export const MF_GUARD = { r: 0.585 + 0.18, // (the body rides on springs and the wheel settles 9 cm up into it, then bounces: 18 cm clear of the tread, more than the old guards' 17)
  w: 0.37, from: -0.1, to: Math.PI + 0.2 };

/** The footplates either side of the transmission, the pedals and the gear levers. */
export const MF_FOOT = { y: 0.66, x0: 0.2, x1: 0.52, z0: -0.7, z1: -0.1 };
export const MF_PEDALS = { clutch: [0.3, 0.64, -0.36], brakes: [[-0.27, 0.64, -0.36], [-0.38, 0.64, -0.36]] };
export const MF_LEVERS = { gear: [-0.09, 0.93, -0.44], length: 0.27, range: [0.06, 1.0, -0.42], rangeLength: 0.16 }; // the range lever stands to the gear lever's right, on top of the tunnel cover (its top is at 1.005)
/** The foot accelerator and the hand brake lever beside the seat, both fixed to the footplate or the casting. */
export const MF_ACCEL = [-0.2, 0.64, -0.3];
export const MF_HANDBRAKE = [-0.2, 0.93, -0.62];

/** The upright exhaust, outside the bonnet on the left, and the air cleaner's red stack on the right. */
export const MF_EXHAUST = { x: 0.262, z: 0.62, manifold: [0.2, 0.9, 0.72], top: 1.92 };
export const MF_AIR = { x: -0.15, z: 0.5, base: 1.15, top: 1.33 };
