// The girls' knitted tops, the polo and the barn jumper, as garments over her body rather than colour painted on it (see
// docs/decisions/girls.md, "The polo as a garment"). Pure: it takes her body as plain data (garmentMesh.js) and gives back arrays.
//
// A top is her torso and arms, rounded (subdivided) and cut along smooth lines: a round neck at the base of her neck, the
// sleeves square across the arm, and a hem. The edges finish in bands a shade darker, turned in so they have some thickness.
// The polo's sleeves are short and its hem is tucked into her shorts, with a stitched placket and five buttons down the front;
// the jumper reaches her wrists and hangs over her shorts.

import { cleavageShade } from './cleavage.ts';
import { buildShorts, SHORTS } from './shorts.ts';
import {
  weld,
  subdivide,
  compact,
  smoothSkinning,
  cut,
  openEdges,
  smoothNormals,
  rayHit,
  rayCaster,
  inTriangle,
  applySkin,
  applySkinDir,
  unskin,
  unskinDir,
  drape,
  unfold,
  blendWeights,
  vec,
  type BodyData,
  type GarmentMesh,
  type GarmentVert,
  type V3,
} from './garmentMesh.ts';

const { sub, add, scale, dot, norm, cross, lerp } = vec;
const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

// Where a cut without one of the fields only some cuts have was counted as undefined (NaN in a sum), it counts as NaN here: `?? NaN`.

/** A pocket laid on a top (buildPocket): across from her middle, down from the neck or (`up`) up from the hem, and how it looks. */
export interface PocketCut {
  across: number, up?: number, down?: number, width: number, height: number, slant?: number, lift: number, shade: number, hem: number,
  slit?: boolean, nudge?: boolean, offArms?: boolean,
}

/** An embroidered logo or badge on her left chest (buildLogo). */
export interface LogoCut { across: number, down: number, width: number, height: number, lift: number, badge?: boolean, horn?: boolean, grid?: number }

/** What sets one top apart from another (POLO and the rest below): POLO's fields, which every cut has, and those only some have. */
export interface TopCut {
  ease: number, sideEase: number, offsetStep: number, round: number, armRound: number, skinSmoothing: number, bare: RegExp,
  neckBack: number, neckSide: number, neckFront: number, neckRing: number, neckSlope: number, neckCap: number, neckBand: number, neckEase: number,
  sleeveFrom: string, sleeveLength: number, sleeveEase: number, sleeveFlare: number, cuff: number, cuffEase: number | null,
  hemDrop: number, tucked: boolean, tuckEase: number, blouse: number, hemBand: number, hemEase: number | null,
  hangSlope: number, hangMax: number, hangReach: number, drape: number, bustDepth: number, drapeSplit: number,
  bandShade: number, insideShade: number, lips: string[],
  placket: boolean, placketLength: number, placketPastBust: number | null, placketWidth: number, placketLift: number,
  buttons: number[], topButtonOpen: number, topButtonSink: number,
  logo: LogoCut | null, wordLogo: { width: number, height: number, grid: number, lift: number },
  buttonRadius: number, buttonShade: number, open: number, veeWidths: number[], veeBows: number[], veeStop: number,
  cleavage: number, veeShadow: number, insetReach: number, insetStrip: number, insetPast: number, insetUnder: number,
  cleavageWidth: number, bustRound: number, bustRadius: number,
  roughness?: number, skirt?: number, skirtWhole?: boolean, levelHem?: boolean, skirtFlare?: number, skirtLeg?: number, placketToHem?: number | null, studs?: number,
  buttonColour?: string, buttonMetal?: number, placketShade?: number, buttonHoles?: boolean, slits?: boolean, veeMeasured?: boolean,
  inset?: boolean, quilt?: boolean, unfoldRounds?: number, armless?: number, pockets?: PocketCut[], chestPocket?: PocketCut,
  suit?: boolean, plaid?: boolean, clearShorts?: number, veeNeck?: number, veeDrop?: number, veeFloor?: number, veeEase?: number,
  elbowEase?: number, cuffButtons?: boolean, pocket?: PocketCut | null, tieOver?: boolean, vent?: { height: number, width: number },
  hoops?: boolean, hoop?: number, closedWidth?: number, bandsFollow?: boolean, veeToBust?: number, veeAlways?: boolean,
  slitLength?: number, slitWidth?: number, rib?: boolean, zip?: boolean,
}

/** Her body as a top is cut from it (outfit.js bodyData): with the top of her shorts, whether it was split and its bust covered, and each bone's own skin. */
export type TopBody = BodyData & { waist: number, split?: unknown, covered?: unknown, boneSkins?: number[][] };

/** Down one sleeve (see topFields). */
export interface SleeveFields {
  field(v: GarmentVert): number;
  s(v: GarmentVert): number;
  armness(v: GarmentVert): number;
  limb(v: GarmentVert): number;
  at: number;
}

/** The lines a top is cut along (see topFields); buildTop moves the neck's down an open V. */
export interface TopFields {
  neckField: (v: GarmentVert) => number;
  left: SleeveFields;
  right: SleeveFields;
  hemField(v: GarmentVert): number;
  forearm(v: GarmentVert): number;
}

/** An open neck's V (see openNeck). */
export interface Vee {
  top: number;
  bottom: number;
  halfWidth(y: number): number;
  field(v: { rest: V3 }): number;
  mid(y: number): number;
  front(v: { rest: V3 }): number;
  end: number;
}

/** A button or buttonhole's place: on the cloth `on` (or none, on a collar's stand), facing `normal`, with `anchor`'s skin. */
export interface LayBase { centre: V3, normal: V3, anchor: GarmentVert, on?: GarmentMesh | null }

/** A shape for layOnCloth to lay: its points and triangles in the rest frame. */
export interface LaidShape { points: V3[], tris: number[][] }

/** A point of a shape laid on the cloth: carried by the cloth's skin there, and where it is as she stands (where it was found on the cloth). */
export interface LaidPoint { bind: V3, weights: number[][], skin: number[], rest?: V3 }

/** A placket (see buildPlacket): its strips, their stitching's uv, its buttons and buttonholes, and the top of the shirt there. */
export interface Placket { verts: GarmentVert[], tris: number[][], uv: number[], buttons: LayBase[], slits: LayBase[], top: number }

/** A patch laid on the cloth, with its shading or its drawing's uv. */
export interface Patch { verts: GarmentVert[], tris: number[][], shade?: number[], uv?: number[] }

/** What buildTop makes (see it). */
export interface BuiltTop {
  shell: GarmentMesh & { normals: V3[] };
  shade: number[];
  vee: Vee | null;
  placket: Placket | null;
  logo: Patch | null;
  pocket: Patch | null;
  pockets: Patch[];
  cuffButtons: LayBase[];
}

// What sets one knitted top apart from another; POLO and JUMPER below.
export const POLO = {
  ease: 0.004, // how far the shirt stands off her body (m): close, as a fitted polo is (#1636; 7 mm before)
  sideEase: 0.007, // and easing out to this round her sides, as at a side seam: closer, smoothing the crease between her breast and
  // her arm pulled it on to her there (#1636). A top already roomier than this is left as it is.
  offsetStep: 0.0012, // it stands off along her facing averaged over one ring of neighbours for each this much of its ease (#1143)
  round: 0.75, // how far the subdivided shirt rounds out between the body's corners (0 flat, 1 full)
  armRound: 0.25, // less on the arms, whose few long triangles would balloon
  skinSmoothing: 4, // passes evening out its bone weights between neighbours, so it bends without creasing
  bare: /Leg|Foot|Toe|Hand/, // bones whose skin it never covers
  // The neck: a line round her neck where it meets her shoulders, as heights above her neck bone at the back, the sides and the
  // front (where the placket starts), for points `neckRing` out from the middle of her neck. Further out counts as lower by
  // `neckSlope` per metre, so the line sits in the angle between neck and shoulders rather than climbing either.
  neckBack: 0.016,
  neckSide: 0.014,
  neckFront: -0.008,
  neckRing: 0.045,
  neckSlope: 1.2,
  neckCap: 0.04, // nothing higher than this above her neck bone is inside, however far out (her jaw is wide)
  neckBand: 0.011, // depth of the band round the neck
  neckEase: 0.0045, // how close the band sits to her neck at the edge
  // Short sleeves: the hem square across the upper arm (from the Arm bone towards the ForeArm), this fraction of the way down.
  sleeveFrom: 'Arm',
  sleeveLength: 0.66,
  sleeveEase: 0.005, // the sleeve at the shoulder
  sleeveFlare: 0.008, // and at the hem
  cuff: 0.016, // depth of the band at the sleeve's hem
  cuffEase: null, // how close the cuff is drawn in (null: as the sleeve)
  // Tucked in: the hem this far below the top of the shorts, the shirt drawn close to her below their waistband (inside the
  // shorts) and blousing out a little over it.
  hemDrop: 0.035,
  tucked: true,
  tuckEase: 0.0025,
  blouse: 0.004,
  hemBand: 0,
  hemEase: null,
  // Below the bust the front falls towards the waist instead of following her in under it.
  hangSlope: 0.32, // metres back per metre down from the bust's furthest-forward point
  hangMax: 0.035,
  hangReach: 2, // bins (2 cm) either side it looks for her furthest-forward point, so it bridges between her breasts
  drape: 8, // passes bridging the hollow under her bust on her front, so the cloth doesn't fold in there (garmentMesh.js, drape)
  bustDepth: 0.05, // the drawn cleavage ends where her front near either breast's middle is this far back from its fullest
  drapeSplit: 160, // on her split body, whose drawn bust is fine: enough to reach across her cleavage and the fold under each breast (#1143)
  bandShade: 0.84, // the neck band and cuffs, ribbed, a shade darker
  insideShade: 0.55, // the turned-in edge
  lips: ['neck', 'sleeve'], // which edges are turned in
  // The placket: a strip down the front from the neck with five buttons, ending `placketPastBust` below the bottom of her bust
  // (placketLength is for a body without one), the buttons spread evenly down it.
  placket: true,
  placketLength: 0.215,
  placketPastBust: 0.015,
  placketWidth: 0.024,
  placketLift: 0.0022, // how far it stands proud of the shirt
  // How far down the placket each button is (m), from where the shirt meets her neck. The top one is above it, on the collar's
  // stand (buttoned right up); the rest are spaced evenly down from it.
  buttons: [-0.005, 0.0459, 0.0968, 0.1476, 0.1985],
  topButtonOpen: 0.006, // undone, a top button that sits on the placket (not the collar's stand) is at least this far below its top
  topButtonSink: 0.0038, // one on the collar's stand sits this far back from the shirt's face, as the stand leans in towards her neck
  // A little embroidered logo on her left chest, as a brand's would be: centred this far across from her middle and down from
  // where the shirt meets her neck, this wide and high.
  logo: { across: 0.07, down: 0.072, width: 0.025, height: 0.018, lift: 0.0007 },
  wordLogo: { width: 0.07, height: 0.013, grid: 11, lift: 0.0015 }, // a firm's name in place of the hare (outfit.js `wordLogo`): long and low
  buttonRadius: 0.0052,
  buttonShade: 0.72, // buttons a shade darker than the shirt
  open: 0, // how many buttons from the top are undone (dealt for each farm between the girl's limits)
  veeWidths: [0, 0.018, 0.026, 0.035, 0.045, 0.055], // an open neck's V: half its width at the neckline, by buttons undone (wider
  // well undone, her bust pushing its fronts apart: Jamie, on #1143, all undone "doesn't look open enough")
  veeBows: [1, 1, 0.9, 0.72, 0.52, 0.4], // and how its sides curve out (below 1), opening round her bust the further it's undone
  veeStop: 0.009, // and where it stops, this far above the first button done up (all undone: the bottom of the placket)
  cleavage: 0.5, // with the neck open down to her bust, how dark the soft shadow down the middle is
  veeShadow: 0.18, // and the shadow along the V's edges, where the shirt's fronts stand over her skin
  // Her skin carried on under the cloth past the V, as from above or the side you see past its edges into the gap between the
  // cloth and her, and down between her breasts behind the cloth bridged across them: her body there is painted the top's colour (#1726).
  insetReach: 0.025, // this far past the V's edges
  insetStrip: 0.035, // and down her middle below its point to the bottom of the placket, that far either side of it (looking down a
  // two-button V on Jess you see 16 cm below its point, between her breasts and under them)
  insetPast: 0.04, // and this far past the bottom of the placket, seen down the channel under her bust
  insetUnder: 0.35, // and that much darker under the cloth, in its shadow (by the V's outline alone, so none of it in plain view at the throat)
  cleavageWidth: 0.007, // either side of her middle
  bustRound: 0.38, // and each breast shaded darker away from its fullest point (towards her middle and underneath), so the two
  bustRadius: 0.075, // read as rounded shapes rather than flat faces with a line down them; over about this far
};

// The barn jumper, a size too big: down to the wrist and over the shorts, a crew neck low enough at the front to show the
// polo's top button, ribbed bands at the neck, cuffs and hem, and falling straight from the bust.
export const JUMPER = {
  ...POLO,
  ease: 0.026,
  bare: /Leg|Foot|Toe|Hand[A-Z]/, // the hand itself may carry the wrist
  neckBack: 0.018,
  neckSide: 0.015,
  neckFront: -0.036,
  neckRing: 0.055,
  neckBand: 0.022,
  neckEase: 0.022,
  sleeveFrom: 'ForeArm',
  sleeveLength: 0.86,
  sleeveEase: 0.021,
  sleeveFlare: 0.021,
  cuff: 0.03,
  cuffEase: 0.009,
  hemDrop: 0.09,
  tucked: false,
  hemBand: 0.03,
  hemEase: 0.016,
  hangSlope: 0.18,
  hangMax: 0.05,
  hangReach: 3,
  bandShade: 0.76,
  lips: ['neck', 'sleeve', 'hem'],
  placket: false,
};

// The jumper with its sleeves pushed up to just below her elbows when she's working or hot (#186, sleeves.js): the rib and the slack
// of the sleeve bunched into a thick, loose turn-up round her forearm, a shade darker than the knit.
export const JUMPER_PUSHED = {
  ...JUMPER,
  roughness: 0.97,
  sleeveLength: 0.3,
  sleeveFlare: 0, // no flare: pushed up, it is gathered, not hanging open
  cuff: 0.07,
  cuffEase: 0.009, // the knit bunched tight round her forearm, narrower than the sleeve over her upper arm (fuller, it read as a short sleeve)
  bandShade: 0.6,
};

// The wax jacket from the barn, over the polo and the jumper: roomy, to the wrist, done up two thirds of the way with studs down
// a storm flap so the V at the top shows what she has on under it, and below her hips a skirt of its own (her body's triangles
// there are her legs'). Its corduroy collar is collar.js on its neck edge (COAT_COLLAR); the hood is hood.js.
export const COAT = {
  ...JUMPER,
  ease: 0.034, // just clear of the jumper (2.6 cm), so it hangs rather than balloons
  bare: /(Left|Right)Leg$|Foot|Toe|Hand[A-Z]/, // the tops of her thighs are kept: the bottom of her backside is theirs, and left out it notched the hem
  // Rounded as the jumper is: rounded less, its faces lie flatter between her corners than the jumper's and it comes through.
  neckBack: 0.022,
  neckSide: 0.02,
  neckFront: -0.01,
  neckRing: 0.06,
  neckCap: 0.045,
  neckBand: 0.012,
  neckEase: 0.03,
  sleeveLength: 0.95,
  sleeveEase: 0.026,
  sleeveFlare: 0.025,
  cuff: 0.04,
  cuffEase: 0.016,
  hemDrop: 0.08,
  hemBand: 0,
  hangSlope: 0.18, // as the jumper's (any less and the jumper would come through under the bust)
  hangMax: 0.05,
  bandShade: 0.9,
  insideShade: 0.4,
  lips: ['neck', 'sleeve', 'hem'],
  skirt: 0.05, // below the body's hem, straight down this far: hip length, a Bedale rather than a long Beaufort
  skirtFlare: 0, // and out this much at the bottom
  skirtLeg: 0.45, // how much of the skirt's bottom moves with her thighs, so it rides up over her lap when she sits
  placket: true,
  placketToHem: 0.025, // the storm flap runs down to this far above the hem, however long she is
  placketWidth: 0.034,
  placketLift: 0.004,
  studs: 7, // spaced evenly from the first down to near the bottom of the flap
  buttons: [0.02], // the first stud, from the top of the neck
  topButtonOpen: 0.02,
  buttonRadius: 0.0085,
  buttonColour: '#c9a95c', // brass studs
  placketShade: 0.62, // the storm flap a shade darker than the coat, so the line down the front shows
  buttonHoles: false,
  slits: false,
  veeMeasured: true,
  inset: false, // what shows in the V is what she has on under it, not her skin
  open: 2, // done up two thirds: the top two studs undone
  veeWidths: [0, 0.035, 0.055, 0.065, 0.07, 0.075, 0.08, 0.085],
  veeBows: [1, 1, 0.85, 0.8, 0.75, 0.7, 0.7, 0.7],
  veeStop: 0.015,
  logo: null,
  skirtWhole: true, // no slit at her left hip, where the hem runs through points of her own (addSkirt)
  roughness: 0.42, // waxed cotton has a dull sheen
};

// A work softshell over the polo (the tuner's, #1507): the wax jacket's cut, a little closer and matt, zipped right up the middle (the zip's teeth
// a close run of tiny dark studs down a narrow flap), with a firm's name on the left chest. No hood and no cord collar.
export const SOFTSHELL = {
  ...COAT,
  ease: 0.026,
  skirt: 0.03,
  placketWidth: 0.012,
  placketLift: 0.0025,
  placketShade: 0.7,
  studs: 44,
  buttons: [0.012],
  buttonRadius: 0.0019,
  buttonColour: '#26282a',
  buttonMetal: 0.4,
  open: 0, // zipped right up
  logo: { across: 0.075, down: 0.1, width: 0.026, height: 0.018, lift: 0.0012 },
  wordLogo: { width: 0.07, height: 0.013, grid: 11, lift: 0.002 },
  roughness: 0.78, // a matt brushed face
};

// The post's red waterproof (#1553): the wax jacket's loose cut in a matt shell, not waxed cotton, zipped up the front with the top of the zip open
// so her polo's collar shows inside its stand collar (ZIP_COLLAR in collar.ts); cuffs drawn in at her wrists, two hip pockets under flaps, and
// the post's horn on her chest. The zip is drawn along its tape (outfit.ts `zipTape`), its puller where it is done up to.
export const WATERPROOF = {
  ...COAT,
  neckBack: 0.012,
  neckSide: 0.008,
  neckFront: -0.016,
  neckRing: 0.07, // wide, so her polo's collar comes out inside its own
  neckBand: 0.01,
  neckEase: 0.026,
  sleeveLength: 0.97, // any longer and the cuff caught her hand's cloth and trailed a thread to her leg
  cuff: 0.045,
  cuffEase: 0.01, // drawn in at the wrist
  skirt: 0.085, // longer than the wax jacket, down over the tops of her shorts
  hemBand: 0.02,
  hemEase: 0.034, // turned up, hanging as loose as the rest of it
  levelHem: true,
  bandShade: 0.6,
  placketWidth: 0.02,
  placketLift: 0.003,
  zip: true,
  studs: 8,
  buttonRadius: 0.0045, // the puller
  buttonColour: '#c4c6c8',
  open: 1,
  veeWidths: [0, 0.034],
  veeBows: [1, 0.8],
  veeStop: 0.004,
  logo: { across: -0.085, down: 0.085, width: 0.06, height: 0.06, lift: 0.002, horn: true, grid: 13 }, // on her right, where her satchel's strap never crosses it
  pockets: [
    { across: 0.098, up: 0.035, width: 0.105, height: 0.12, lift: 0.004, hem: 0.006, shade: 0.45, offArms: true },
    { across: 0.098, up: 0.12, width: 0.114, height: 0.042, lift: 0.008, hem: 0, shade: 0.36, offArms: true },
    { across: -0.098, up: 0.035, width: 0.105, height: 0.12, lift: 0.004, hem: 0.006, shade: 0.45, offArms: true },
    { across: -0.098, up: 0.12, width: 0.114, height: 0.042, lift: 0.008, hem: 0, shade: 0.36, offArms: true },
  ],
  roughness: 0.9, // a matt woven shell, as matt as the girls' polos: the wax jacket's 0.42, in the post's red, shone like vinyl
};

// The vehicle mover's work jacket: the same cut in hi-vis orange, with no badge, and the wax jacket's length, or it came through her jeans astride. In
// it the wax jacket shone as the post's red one had.
export const WORK_JACKET = { ...WATERPROOF, logo: null, skirt: 0.05, neckRing: 0.064 };

// And her navy fleece, to the same standard: closer, soft and wholly matt, zipped, its cuffs and hem bound, welted hand pockets, the horn on it too.
export const FLEECE = {
  ...WATERPROOF,
  ease: 0.026,
  cuff: 0.03,
  cuffEase: 0.008,
  hemBand: 0.024,
  hemEase: 0.018,
  levelHem: false, // thin enough to need none of it
  skirt: 0.02,
  bandShade: 0.62,
  placketWidth: 0.016,
  placketLift: 0.0025,
  pockets: [
    { across: 0.095, up: 0.06, width: 0.095, height: 0.022, slant: 0.7, lift: 0.0024, hem: 0, shade: 0.7, slit: true, offArms: true },
    { across: -0.095, up: 0.06, width: 0.095, height: 0.022, slant: -0.7, lift: 0.0024, hem: 0, shade: 0.7, slit: true, offArms: true },
  ],
  roughness: 1,
};

// A quilted farm gilet over her polo or plaid (#184): the softshell's cut without sleeves, the armholes cut round her shoulders and bound
// with a narrow band, as are the neck and the hem; press studs down a storm flap, the top one undone so her collar shows in the V; a stand collar of
// its own (GILET_COLLAR in collar.js); the quilting, dirt and straw are drawn on it (outfit.js), and the pockets laid on it (buildPocket).
export const GILET = {
  ...SOFTSHELL,
  ease: 0.034, // padded, so it stands well off her polo
  bare: /(Left|Right)Leg$|Foot|Toe|Hand|ForeArm/, // no sleeves: her hand hanging by her hip, inside its lines, was kept as a scrap of it
  sleeveFrom: 'Arm',
  sleeveLength: -0.18, // the armhole: cut round her shoulder, in from the top of her arm, so none of it lies over her arm
  sleeveEase: 0.024,
  sleeveFlare: 0.024,
  cuff: 0.011, // the binding round the armhole
  cuffEase: 0.01, // drawn in to her there, so the armhole hugs her shoulder rather than standing off it as a cap
  neckBack: 0.012,
  neckSide: 0.008,
  neckFront: -0.016,
  neckRing: 0.07, // wide, so her collar comes out inside its stand collar
  neckBand: 0.01,
  neckEase: 0.026,
  hemDrop: 0.06,
  hemBand: 0.011, // bound at the hem
  hemEase: 0.03, // as the rest of it: flared further, its sides took in her hands hanging by her hips
  skirt: 0.05, // to her hips, over the tail of a plaid or a jumper, riding up over her lap as the wax jacket's does when she sits
  bandShade: 0.72,
  insideShade: 0.7, // its lining, seen inside the armhole over her shoulder: darker, it read as a gap
  // Press studs down a storm flap, the top one undone so her collar shows in the V: a zip's teeth, as the softshell's run of tiny studs,
  // read as a dotted line from any distance.
  placketWidth: 0.026,
  placketLift: 0.003,
  placketShade: 0.82,
  studs: 6,
  buttons: [0.02],
  buttonRadius: 0.0052,
  buttonColour: '#2b2c2e', // dull black metal
  buttonMetal: 0.5,
  open: 1,
  veeWidths: [0, 0.03],
  veeBows: [1, 0.75],
  veeStop: 0.006,
  logo: null,
  hangSlope: 0.25, // closer under her bust than the wax jacket, its front pushed into her when she leant to the bars
  hangMax: 0.03,
  quilt: true, // quilted by its material (outfit.js giletMaterial)
  skinSmoothing: 1, // once: evened out more, her belly came through it as she leant to the bars
  unfoldRounds: 60, // and its folds smoothed out longer: in 25 rounds one under her bust stayed turned over
  clearShorts: 0.022, // clear of her jeans at her hips, as a jumper is: sat down, her seat came out through its back above the hem
  armless: 0.35, // carried a little more by her body and shoulders than her arms (unarm): her arm's whole pull lifted the armhole with it, and none brought her side out through it
  roughness: 0.66, // a nylon shell, with a soft sheen that breaks up on the puffs (at 0.5 it shone like vinyl)
  // Two hip pockets, slanted welts low on her front either side, and sometimes a chest pocket on her left (`chestPocket`).
  pockets: [
    { across: 0.075, up: 0.07, width: 0.085, height: 0.018, slant: 0.22, lift: 0.0025, shade: 0.62, hem: 0.006, slit: true },
    { across: -0.075, up: 0.07, width: 0.085, height: 0.018, slant: -0.22, lift: 0.0025, shade: 0.62, hem: 0.006, slit: true },
  ],
  chestPocket: { across: 0.07, down: 0.045, width: 0.07, height: 0.016, slant: 0, lift: 0.0015, shade: 0.62, hem: 0.006, slit: true },
};

// Over a jumper it stands out further, clear of the knit, and the wax jacket's 3.4 cm clears it.
export const GILET_OVER_JUMPER = { ...GILET, ease: 0.036, sleeveEase: 0.03, sleeveFlare: 0.03, cuffEase: 0.016, neckEase: 0.032, hemEase: 0.036 };

// A work boiler suit's top half (#185): over whatever she has on top, the wax jacket's roomy cut a little closer, press studs down a flap
// from the collar to the top of her legs, its sleeves pushed up her forearms in a rucked turn-up, two chest pockets with flaps (patch and
// flap each a pocket, the flap laid further out), ending at a waist seam over the suit's legs (shorts.js BOILER_LEGS) in the same cloth, so
// the two read as one piece. A shirt collar of its own (POINT_COLLAR); its grease and the elastic across its back are its material (outfit.js suitMaterial).
export const BOILER = {
  ...COAT,
  ease: 0.028, // roomy over a polo or a shirt, closer than the wax jacket
  neckBack: 0.018,
  neckSide: 0.016,
  neckFront: -0.022,
  neckRing: 0.065, // wide enough for her own collar to come out inside its collar, as in the gilet's
  neckBand: 0.008,
  neckEase: 0.022,
  sleeveFrom: 'ForeArm',
  sleeveLength: 0.38, // pushed up her forearms
  sleeveEase: 0.026,
  sleeveFlare: 0.028,
  cuff: 0.05, // the pushed-up sleeve rucked into a thick turn-up
  cuffEase: 0.022, // at 3 cm the turn-up stood open as a wide tube
  bandShade: 0.82,
  hemDrop: 0.06,
  hemBand: 0.03, // a waistband where top and legs are sewn together
  hemEase: 0.02, // drawn in over the legs there, or the top's hem stood off them like a jacket's
  skirt: 0, // none: it ends over the legs' waist at the top of her seat, the suit's waist seam (with a skirt over her seat, sat down, its
  // back went 7 cm into the legs')
  lips: ['neck', 'sleeve'], // no turned-in hem: its dark inside showed as a line round her hips, as if top and legs were two things
  placketToHem: 0.008, // the studs run on down to the waist seam, and the legs' fly on down to the crotch (bottomsLook.js)
  placketWidth: 0.026,
  placketLift: 0.003,
  placketShade: 0.84,
  studs: 8,
  buttons: [0.02],
  topButtonOpen: 0.012,
  buttonRadius: 0.0048,
  buttonColour: '#3a3b3d', // dull gunmetal press studs
  buttonMetal: 0.5,
  open: 1, // the top stud undone
  veeWidths: [0, 0.03],
  veeBows: [1, 0.8],
  veeStop: 0.01,
  insideShade: 0.7, // inside the turn-up; darker, it read as a hole
  hangSlope: 0.2,
  hangMax: 0.04,
  // Two chest patch pockets, each with its flap across the top laid further out, pointed at the bottom: their stitched edges a shade paler
  // (on navy, darker edges did not show).
  pockets: [
    { across: 0.072, down: 0.075, width: 0.075, height: 0.085, lift: 0.0016, hem: 0.006, shade: 1.25 },
    { across: 0.072, down: 0.068, width: 0.081, height: 0.03, lift: 0.0034, hem: 0, shade: 1.3 },
    { across: -0.072, down: 0.075, width: 0.075, height: 0.085, lift: 0.0016, hem: 0.006, shade: 1.25 },
    { across: -0.072, down: 0.068, width: 0.081, height: 0.03, lift: 0.0034, hem: 0, shade: 1.3 },
  ],
  suit: true, // its grease, wear and the elastic back drawn by its material (outfit.js suitMaterial)
  roughness: 0.86, // poly-cotton drill: matt
};

// A plaid flannel shirt buttoned up in place of the polo: a proper shirt, untucked over the shorts, its long sleeves rolled to just
// below the elbow in a thick turn-up, buttons all the way down its front to the hem with the top few undone as her polo's would be.
// The check is drawn by the material (outfit.js), laid on her stored shape so it runs straight across her and along her arms.
export const PLAID = {
  ...POLO,
  ease: 0.009,
  neckBack: 0.018,
  neckSide: 0.016,
  neckFront: -0.006,
  neckBand: 0.006,
  neckEase: 0.006,
  sleeveFrom: 'ForeArm',
  sleeveLength: 0.3, // rolled to just below the elbow
  sleeveEase: 0.012,
  sleeveFlare: 0.016,
  cuff: 0.055, // the rolled-up turn-up
  cuffEase: 0.017, // thick, but inside the jumper's sleeve (2.1 cm off her) when she has one on
  bandShade: 0.86,
  tucked: false,
  hemDrop: 0.07,
  hemBand: 0,
  hemEase: null,
  hangSlope: 0.25,
  hangMax: 0.04,
  lips: ['neck', 'sleeve', 'hem'],
  placket: true,
  placketToHem: 0.015,
  placketWidth: 0.026,
  placketShade: 1,
  studs: 8,
  buttons: [-0.008], // done right up, the top button is on the collar's stand, as the polo's
  topButtonOpen: 0.006,
  buttonRadius: 0.0055,
  buttonColour: '#e6e0d0', // pale shirt buttons
  veeWidths: [0, 0.02, 0.03, 0.04, 0.045, 0.05, 0.055, 0.06, 0.065],
  veeBows: [1, 1, 0.9, 0.8, 0.7, 0.6, 0.6, 0.6, 0.6],
  veeStop: 0.01,
  logo: null,
  plaid: true,
  roughness: 0.95,
  clearShorts: 0.008, // untucked, at least this far out from her shorts at her hips (m), wherever they are (#1660; at 5 mm stood, they still came through)
};


// The plaid shirt buttoned over her polo: roomier than the polo under it, as the over-polo is, and its neck a little lower so her
// polo's neck band and collar stand up out of it (her collar is laid out over the plaid's, outfit.js). The polo shows in its V.
export const PLAID_OVER = {
  ...PLAID,
  ease: 0.0135,
  neckBack: 0.01,
  neckSide: 0.008,
  neckFront: -0.03, // low enough at the front that her polo's top button shows above it
  neckEase: 0.012, // clear of the polo's neck band (0.45 cm off her, 1.1 cm deep)
  sleeveEase: 0.015, // over the polo's sleeves
  buttons: [0.008], // done right up, the top button is on its placket just below the polo's collar, not up on its own low stand
  inset: false, // what shows in the V is her polo
};

// The plaid shirt worn open over her polo: a little roomier, its fronts hanging apart all the way down so the polo shows.
export const PLAID_OPEN = {
  ...PLAID,
  ease: 0.018,
  sleeveEase: 0.015,
  sleeveFlare: 0.016,
  cuffEase: 0.017, // inside the jumper's sleeve (2.1 cm off her) when she has one on
  neckEase: 0.016,
  neckFront: -0.02, // its fronts' tops a little lower, so its collar's ends lie under the ends of her polo's rather than up through them
  open: 99, // every button undone
  veeWidths: [0.075],
  veeBows: [0.55],
  veeNeck: 0.022, // at the collar the fronts are this far either side of her middle, so the collar sits round her neck
  veeDrop: 0.14, // and they fall open over this far down
  veeFloor: 0.055, // to this far either side of her middle, all the way to the hem
  veeMeasured: true, // its fronts laid along the edge as cut on the finished shirt (a wide V moves as the shirt is pushed out)
  inset: false, // what shows between the fronts is her polo
};

// A second polo over her own, white or black, a size bigger: its sleeves a little shorter and its neck a little lower, so her own
// polo's sleeves, neck band and collar show under it. Tucked in over hers.
export const OVER_POLO = {
  ...POLO,
  ease: 0.0135,
  neckBack: 0.01,
  neckSide: 0.008,
  neckFront: -0.014,
  sleeveLength: 0.58,
  sleeveEase: 0.015, // roomy, so hers doesn't come through when her arms go up
  sleeveFlare: 0.017,
  tuckEase: 0.0042,
  blouse: 0.006,
  // Down its open V its fronts stand off as the rest of it does: hugging her as a polo's neck does, they went inside the polo under it
  // where that bridges her cleavage, and it showed through along both edges as a saw-toothed line (#1602).
  veeEase: 0.018,
};

// A plain cotton work shirt for a shirt and tie, white or pale blue: tucked in as the polo is, seven small white buttons down a
// placket to the waistband, a chest pocket on her left. Done right up, its long sleeves end in cuffs buttoned at her wrists; its
// collar is a stiff point collar (POINT_COLLAR in collar.js) with the tie (tie.js) under it.
export const SHIRT = {
  ...POLO,
  ease: 0.005, // close, as the polo (#1636; was 8 mm; at 4.5 Jess's collar wing started 2.5 cm off the V's corner at 4 undone, tests/shirtCollar.test.js)
  bare: /Leg|Foot|Toe|Hand[A-Z]/, // the hand itself may carry the wrist, under the cuff
  neckBack: 0.018,
  neckSide: 0.016,
  neckFront: -0.006,
  neckBand: 0.006,
  neckEase: 0.006,
  sleeveFrom: 'ForeArm',
  sleeveLength: 0.9, // to the wrist
  sleeveEase: 0.016, // roomy enough that her forearm doesn't come through at the elbow when she bends it (sat on a bale)
  sleeveFlare: 0.017,
  cuff: 0.05, // a shirt's cuff, stiff and close round her wrist
  cuffEase: 0.013,
  elbowEase: 0.007, // and more round the elbow, where bending it (sat on a bale) brought her forearm through
  cuffButtons: true, // one button on the outside of each cuff
  bandShade: 0.94, // a cuff is the same cloth, only doubled
  hangSlope: 0.25,
  hangMax: 0.04,
  placket: true,
  placketToHem: 0.045, // down to just above the waistband
  placketWidth: 0.024,
  placketShade: 1,
  studs: 7,
  buttons: [-0.008], // done right up, the top button is on the collar's stand, under the knot
  topButtonOpen: 0.006,
  buttonRadius: 0.0045,
  buttonColour: '#f6f4ee', // small white shirt buttons
  buttonMetal: 0,
  // Undone all the way down (#1497), the fronts open wider with each, round her bust, as a polo's do.
  veeWidths: [0, 0.019, 0.026, 0.032, 0.04, 0.048, 0.055, 0.06],
  veeBows: [1, 1, 0.9, 0.8, 0.7, 0.55, 0.45, 0.4],
  veeStop: 0.01,
  logo: null,
  pocket: { across: 0.07, down: 0.07, width: 0.08, height: 0.09, lift: 0.0012, hem: 0.014, shade: 0.9 },
  roughness: 0.8,
};

// Loosened: the top one or two undone and the sleeves rolled to the elbow in a turn-up.
// The tie's loop runs round her neck over where its top button and buttonhole are, undone, so they aren't drawn (`tieOver`).
export const SHIRT_ROLLED = { ...SHIRT, sleeveLength: 0.06, sleeveFlare: 0.017, cuff: 0.045, cuffEase: 0.016, cuffButtons: false, bandShade: 0.9, tieOver: true };

// The shirt over her polo: roomier, as the plaid over it is, its neck as high as on its own so its collar stands over the polo's.
const OVER = { ease: 0.012, neckEase: 0.013, inset: false, veeEase: 0.018 }; // veeEase: as OVER_POLO's, beside the polo's placket (#1602)
export const SHIRT_OVER = { ...SHIRT, ...OVER, sleeveEase: 0.019, sleeveFlare: 0.019, cuffEase: 0.015 };
export const SHIRT_ROLLED_OVER = { ...SHIRT_ROLLED, ...OVER, sleeveEase: 0.019, cuffEase: 0.018 };

// A classic cotton rugby shirt in place of her polo (#869): the shirt's cut in heavier cloth, a little boxy, untucked with its hem a little
// below her shorts' waistband and a short vent at each side, long sleeves pushed up to mid forearm ending in white twill cuffs, a white
// twill placket about 14 cm long with two white rubber buttons, a stiff white collar (RUGBY_COLLAR in collar.js) and a small embroidered
// badge on her left chest. Its broad hoops are drawn by its material along `hoop` (outfit.js hoopMaterial), level round her body and
// round each arm; its cuffs plain white.
export const RUGBY = {
  ...SHIRT,
  ease: 0.008, // heavy cotton, a little boxier than the shirt
  sideEase: 0.011,
  sleeveLength: 0.45, // pushed up to mid forearm
  sleeveEase: 0.018,
  sleeveFlare: 0, // no flare: pushed up, it is gathered, not hanging open (as JUMPER_PUSHED; at 2 cm the cuff read as a three-quarter sleeve)
  cuff: 0.035, // a white twill cuff, showing at the end of the pushed-up sleeve
  cuffEase: 0.012, // drawn in round her forearm
  cuffButtons: false,
  bandShade: 0.96,
  tucked: false, // untucked over her shorts
  hemDrop: 0.06, // a little below their waistband
  hemBand: 0,
  hemEase: null,
  lips: ['neck', 'sleeve', 'hem'],
  clearShorts: 0.008, // clear of her shorts at her hips, as the plaid is (#1660)
  vent: { height: 0.045, width: 0.07 }, // a short vent at each side: the hem this much higher at her side, narrowing over this many radians
  // round her (cut on her triangles and eased out with the rest of the cloth, its top comes out 2 to 3 cm up)
  placketToHem: null, // a short placket, as a polo's
  placketPastBust: null,
  placketLength: 0.14,
  placketWidth: 0.03,
  placketShade: 1,
  buttons: [0.04, 0.095], // two buttons down it
  topButtonOpen: 0.012,
  buttonRadius: 0.0065,
  buttonColour: '#f2f0e8', // white rubber
  buttonMetal: 0,
  slits: false, // no buttonholes drawn: on its narrow undone halves they were laid off the placket, a grey bar and a white fleck on the hoop
  veeWidths: [0, 0.022, 0.032],
  veeBows: [1, 1, 0.9],
  veeStop: 0.01,
  pocket: null,
  // A small embroidered shield on her left chest (outfit.js `badgeMap`).
  logo: { across: 0.075, down: 0.085, width: 0.032, height: 0.038, lift: 0.0007, badge: true },
  hoops: true, // drawn by its material (outfit.js hoopMaterial)
  hoop: 0.08, // each hoop this deep
  roughness: 0.9,
};

// A plain wool cardigan on a cool day (#868), over her polo, a shirt or a plaid buttoned over her polo: the jumper's cut a little closer,
// opening down the front to the hem, a V neck to the bottom of her bust with the collar of what's under it laid out over it, a ribbed
// band 3 cm wide round the neck and up both fronts (the shirt's placket on the bands: its halves along the V, and below it the bands
// overlapped and buttoned), five big horn buttons on her left band with a buttonhole for each in the right, ribbed cuffs at her wrists and
// a ribbed band at her hips, and two patch pockets. The rib is drawn by its material along `rib` (outfit.js ribMaterial), round her body
// and round each arm.
export const CARDIGAN = {
  ...JUMPER,
  ease: 0.019, // over a plaid buttoned over her polo (1.35 cm off her), inside a jumper (2.6) and a wax jacket (3.4)
  neckBack: 0.004, // low enough at her back and sides that the collar of what's under it falls out over its neck band
  neckSide: 0,
  neckFront: -0.006, // its V starting as high as the polo's neck, under the collar's points
  neckRing: 0.065, // wide, so the collar of what's under it comes out inside its neck band, as a gilet's
  neckBand: 0.03, // the ribbed band round the neck and down the V's edges
  neckEase: 0.02,
  sleeveLength: 0.86, // to her wrist
  sleeveEase: 0.019,
  sleeveFlare: 0.019,
  cuff: 0.04,
  cuffEase: 0.014, // ribbed close at her wrist, over a shirt's cuff
  hemDrop: 0.1, // at her hips, over a plaid's tail
  hemBand: 0.035,
  hemEase: 0.019,
  clearShorts: 0.012, // untucked, clear of her shorts at her hips, as the plaid is (#1660)
  hangSlope: 0.2,
  hangMax: 0.045,
  bandShade: 0.8,
  insideShade: 0.6,
  placket: true,
  placketToHem: 0.016, // the bands run on down to the hem (to its very edge, the flat band stood out below the hem band drawn in under it)
  placketWidth: 0.06, // each half along the V 3 cm wide
  closedWidth: 0.03, // and overlapped below it, one band's width
  bandsFollow: true, // its halves lying on it rather than flat across (buildPlacket)
  placketLift: 0.003,
  placketShade: 0.8, // the bands a shade darker than the body, as its cuffs and hem band, so they read without sewn edges
  studs: 5,
  buttons: [0.2], // the first, where the V ends done up: moved to the bottom of her bust as measured (`veeToBust`)
  veeToBust: 0.035, // its first button this far below the bottom of her bust, on her front below it: right at it, it lay on the cloth turning in under her bust, facing down
  veeAlways: true, // a V neck even done right up
  topButtonOpen: 0.02,
  buttonRadius: 0.008, // big round buttons, about 1.6 cm across
  buttonColour: '#5e3d24', // brown horn
  buttonMetal: 0,
  slitLength: 0.018, // a buttonhole the size of its button, worked into the band
  slitWidth: 0.0028,
  open: 0, // dealt: buttons undone from the top
  veeWidths: [0.018, 0.021, 0.024, 0.027, 0.03, 0.033], // narrow at the neck, so the collar of what's under it lies out over its bands
  veeBows: [1, 1, 0.95, 0.9, 0.85, 0.8],
  veeStop: 0.012, // its first button done up this far below the V's point, wholly on the band there, and an undone one above it wholly on its half
  veeEase: 0.019, // down the V its edges stand off as the rest of it, over what she has on under it
  inset: false, // what shows in the V is what she has on under it
  logo: null,
  rib: true, // drawn by its material (outfit.js ribMaterial)
  roughness: 0.97,
  // Two patch pockets at her hips, measured up from the hem, their tops a shade darker as a ribbed welt.
  pockets: [
    { across: 0.07, up: 0.02, width: 0.085, height: 0.095, lift: 0.0022, hem: 0.018, shade: 0.68, nudge: true, offArms: true },
    { across: -0.07, up: 0.02, width: 0.085, height: 0.095, lift: 0.0022, hem: 0.018, shade: 0.68, nudge: true, offArms: true },
  ],
};

// Worn open: every button undone, the fronts falling straight from the neck and parting over her bust.
export const CARDIGAN_OPEN = {
  ...CARDIGAN,
  open: 99,
  veeWidths: [0.065],
  veeBows: [0.6],
  veeNeck: 0.02, // at the top of the V the fronts are this far either side of her middle
  veeDrop: 0.12, // falling apart over this far
  veeFloor: 0.03, // to this far either side, all the way to the hem: measured on the finished cardigan, further over her bust
  veeMeasured: true, // laid along the edge as found on the finished cardigan, as an open plaid's
  veeToBust: 0.05, // its buttons start lower, clear of where its open front turns in under her bust
  // Its pockets outside its bands.
  pockets: [
    { across: 0.1, up: 0.02, width: 0.056, height: 0.09, lift: 0.0022, hem: 0.018, shade: 0.68, nudge: true, offArms: true },
    { across: -0.1, up: 0.02, width: 0.056, height: 0.09, lift: 0.0022, hem: 0.018, shade: 0.68, nudge: true, offArms: true },
  ],
};

// Its sleeves pushed up her forearms into rucks, as the jumper's are (Jess always, and either girl working or hot).
// Round her forearm the rucks stand clear of a shirt's sleeve rolled under them (1.6 cm off her).
const PUSHED = { sleeveLength: 0.3, sleeveFlare: 0, cuff: 0.07, cuffEase: 0.024, bandShade: 0.66 };
export const CARDIGAN_PUSHED = { ...CARDIGAN, ...PUSHED };
export const CARDIGAN_OPEN_PUSHED = { ...CARDIGAN_OPEN, ...PUSHED };

// A jumper over a cardigan stands out further, clear of its bands and buttons (3 mm proud of it), as a gilet does over a jumper; its hem
// band no tighter than the cardigan's. The wax jacket's 3.4 cm and a gilet are fitted over it as over any jumper.
// At her hips it stands clear of her shorts further than the cardigan does (CARDIGAN clearShorts), or her seat brought the cardigan out through it.
// And a little longer, over its hem band (1 cm below a jumper's own hem), which showed under it as a second, paler band.
const OVER_CARDIGAN = { ease: 0.031, sleeveEase: 0.026, sleeveFlare: 0.026, cuffEase: 0.018, neckEase: 0.028, hemEase: 0.036, clearShorts: 0.03, hemDrop: 0.112 };
export const JUMPER_OVER_CARDIGAN = { ...JUMPER, ...OVER_CARDIGAN };
export const JUMPER_PUSHED_OVER_CARDIGAN = { ...JUMPER_PUSHED, ...OVER_CARDIGAN, sleeveFlare: 0, cuffEase: 0.026 };
// The wax jacket over a cardigan (and anything over that) the same: roomier, and clear of her shorts by more than a cardigan over a plaid is.
export const COAT_OVER_CARDIGAN = { ...COAT, ease: 0.04, sleeveEase: 0.03, sleeveFlare: 0.029, clearShorts: 0.036 };

// Over a gilet, which stands clear of her bottoms at her hips (GILET clearShorts), further out again, or the gilet came out through its back.
export const COAT_OVER_GILET = { ...COAT, clearShorts: 0.036 };

// Over a plaid's untucked tail, which stands clear of her shorts at her hips (PLAID clearShorts), it stands clear of them further.
// Its bands too, down its fronts and round its neck: at 1.9 cm the plaid's front came out through an open one's bands at her waist.
const OVER_PLAID = { ease: 0.022, hemEase: 0.03, clearShorts: 0.024, veeEase: 0.025, neckEase: 0.022 };

/** The cardigan's cut for a style: open, or buttoned with that many undone; its sleeves down or pushed up; roomier over a plaid. */
export function cardiganCut(
  style: { cardiganPushed?: unknown, cardiganOver?: unknown, cardiganOpen?: unknown, cardiganButtons?: number | null } = {},
  sleevesUp = false,
): TopCut {
  const pushed = !!style.cardiganPushed || sleevesUp;
  const plaid = style.cardiganOver === 'plaid' ? OVER_PLAID : {};
  if (style.cardiganOpen) return { ...(pushed ? CARDIGAN_OPEN_PUSHED : CARDIGAN_OPEN), ...plaid };
  return { ...(pushed ? CARDIGAN_PUSHED : CARDIGAN), ...plaid, open: Math.max(0, Math.min(CARDIGAN.studs - 1, style.cardiganButtons ?? 1)) };
}

/**
 * Keeps a top's sleeves inside the top worn over it, as she stands. Skinned down from the stored pose (arms out) to her arms
 * hanging, the inside of a sleeve is squeezed, and the outer top, further out, is squeezed more, so the under one's sleeve can
 * come through it there. Each point of `inner` carried by an arm is checked along the line out from the arm's bone through it;
 * if the outer top is nearer than it plus `gap`, it is pulled back in to there (by at most `most`); so is the cloth her body
 * carries, along the line out from her middle. Changes `inner`'s points
 * (bind and rest) in place and returns how many moved. `body` as for topFields.
 */
export function tuckSleeves(
  inner: GarmentMesh,
  outer: GarmentMesh,
  body: Pick<BodyData, 'bones' | 'boneNames'>,
  { gap = 0.002, most = 0.008 }: { gap?: number, most?: number } = {},
): number {
  const { bones, boneNames } = body;
  let moved = 0;
  for (const side of ['Left', 'Right']) {
    const arm = new RegExp(`^${side}(Arm|ForeArm|Hand)$`);
    const armBone = boneNames.map((n) => arm.test(n)); // each bone tried once, not for every weight of every point (#1761)
    const share = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (armBone[b] ? w : 0), 0);
    const from = bones[`${side}Arm`];
    const to = bones[`${side}Hand`];
    const axis = sub(to, from);
    const len2 = dot(axis, axis);
    const onAxis = (p: V3) => add(from, scale(axis, Math.max(0, Math.min(1, dot(sub(p, from), axis) / len2))));
    // Only the outer top's faces near this arm, so each ray tries a few hundred triangles rather than all of them.
    const near = (p: V3) => Math.hypot(...sub(p, onAxis(p))) < 0.12;
    const local = outer.tris.filter((t) => t.some((i) => near(outer.verts[i].rest)));
    const boxes = local.map((t) => [0, 1, 2].map((a) => Math.min(...t.map((i) => outer.verts[i].rest[a]))).concat([0, 1, 2].map((a) => Math.max(...t.map((i) => outer.verts[i].rest[a])))));
    for (const v of inner.verts) {
      if (share(v) < 0.3) continue;
      const c = onAxis(v.rest);
      const out = sub(v.rest, c);
      const d = Math.hypot(...out);
      if (d < 1e-6) continue;
      const dir = scale(out, 1 / d);
      // Only faces whose box meets the stretch of the ray a hit counts on, up to `gap` past her point (#1761), in the same order.
      const end = add(c, scale(dir, d + gap));
      const lo = c.map((x, a) => Math.min(x, end[a]) - 1e-9);
      const hi = c.map((x, a) => Math.max(x, end[a]) + 1e-9);
      const tris = local.filter((t, k) => boxes[k].every((x, a) => (a < 3 ? x <= hi[a] : x >= lo[a - 3])));
      const hit = rayHit({ verts: outer.verts, tris }, c, dir);
      // A point already tucked sits at exactly hit.t - gap, so allow for rounding or it is moved again on another machine.
      if (!hit || hit.t >= d + gap - 1e-9) continue;
      const rest = add(c, scale(dir, Math.max(d - most, hit.t - gap)));
      v.rest = rest;
      v.bind = unskin(v.skin, rest);
      moved++;
    }
  }
  // Her body, where the body, not an arm, carries the cloth (round her armpits, under her bust): the outer top is squeezed in the
  // same way there. Each point is checked along the line straight out from the middle of her through it, against the outer
  // top's faces near it, found from just outside.
  const [cx, , cz] = bones.Neck;
  const around = faceGrid(outer, 0.04);
  const anyArm = boneNames.map((n) => /^(Left|Right)(Arm|ForeArm|Hand)$/.test(n));
  const tucked = new Set<GarmentVert>();
  for (const v of inner.verts) {
    if (v.weights.reduce((s, [b, w]) => s + (anyArm[b] ? w : 0), 0) >= 0.3) continue;
    const c = [cx, v.rest[1], cz];
    const out = sub(v.rest, c);
    const d = Math.hypot(...out);
    if (d < 1e-6) continue;
    const dir = scale(out, 1 / d);
    const from = add(v.rest, scale(dir, 0.03));
    // Only faces whose box meets the stretch of the ray a hit counts on (#1761): one further along is passed over below whatever it is.
    const end = add(from, scale(dir, -(0.03 + most)));
    const lo = from.map((x, a) => Math.min(x, end[a]));
    const hi = from.map((x, a) => Math.max(x, end[a]));
    if (!around.meetsAny(lo, hi)) continue; // nowhere near the layer: dungarees' legs under a jumper
    const near = new Set<number>();
    around(v.rest, (t) => around.meets(t, lo, hi) && near.add(t));
    if (!near.size) continue;
    const hit = rayHit({ verts: outer.verts, tris: [...near].map((t) => outer.tris[t]) }, from, scale(dir, -1));
    if (!hit || hit.t > 0.03 + most) continue;
    const there = d + 0.03 - hit.t; // how far out from her middle the outer top is
    if (there >= d + gap - 1e-9) continue;
    const rest = add(c, scale(dir, Math.max(d - most, there - gap)));
    v.rest = rest;
    v.bind = unskin(v.skin, rest);
    tucked.add(v);
    moved++;
  }
  smoothTuck(inner, tucked, bones.Neck[2]);
  return moved;
}

/**
 * Smooths what tucking folded down her front (#2302): points taken in by different amounts passed each other in the opening of the layer
 * over them, and a piece between them turned over. Only the points it moved and those next to them are eased. In place.
 */
function smoothTuck(inner: GarmentMesh, tucked: Set<GarmentVert>, front: number): void {
  if (!tucked.size) return;
  // The points next to them ease too, and those past that are held: with only the moved ones free, slivers down Jess's cleavage stayed over.
  const free = new Set(tucked);
  for (const t of inner.tris) if (t.some((i) => tucked.has(inner.verts[i]))) for (const i of t) free.add(inner.verts[i]);
  const ids = new Map<number, number>();
  const verts: { rest: V3, bind: V3, skin: GarmentVert['skin'], held: boolean, of: GarmentVert }[] = [];
  const tris: number[][] = [];
  for (const t of inner.tris) {
    if (!t.some((i) => free.has(inner.verts[i])) || t.some((i) => inner.verts[i].rest[2] < front)) continue;
    tris.push(t.map((i) => {
      let at = ids.get(i);
      if (at === undefined) {
        at = verts.length;
        ids.set(i, at);
        const v = inner.verts[i];
        verts.push({ rest: v.rest, bind: v.bind, skin: v.skin, held: !free.has(v) || !!v.edge, of: v });
      }
      return at;
    }));
  }
  unfold({ verts, tris }, { rounds: 25 });
  for (const v of verts) {
    v.of.rest = v.rest;
    v.of.bind = v.bind;
  }
}

/**
 * Each point's normal averaged with its neighbours', `rounds(v)` times for point v (points at one place moved together), for
 * buildTop to push it out along. Returns one unit direction per point.
 */
function offsetNormals(mesh: GarmentMesh, rounds: (v: GarmentVert) => number): V3[] {
  const key = (v: GarmentVert) => v.bind.map((x) => Math.round(x * 1e5)).join();
  const id = new Map<string, number>();
  const of = mesh.verts.map((v) => {
    const k = key(v);
    let at = id.get(k);
    if (at === undefined) id.set(k, (at = id.size));
    return at;
  });
  const n = id.size;
  const near = Array.from({ length: n }, () => new Set<number>());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (of[a] !== of[b]) near[of[a]].add(of[b]);
  let dir: V3[] = Array.from({ length: n }, () => [0, 0, 0]);
  const most = new Array(n).fill(0);
  mesh.verts.forEach((v, i) => {
    dir[of[i]] = add(dir[of[i]], v.normal);
    most[of[i]] = Math.max(most[of[i]], rounds(v));
  });
  dir = dir.map((d) => norm(d));
  const top = Math.max(0, ...most);
  for (let r = 0; r < top; r++) {
    dir = dir.map((d, g) => {
      if (r >= most[g] || !near[g].size) return d;
      let sum = d;
      for (const h of near[g]) sum = add(sum, dir[h]);
      return norm(sum);
    });
  }
  return mesh.verts.map((_, i) => dir[of[i]]);
}

/** Lines a top is cut along that have its cloth on both sides: not edges where what is under it shows (hiddenUnder). */
const SEAMS = ['cuffBand'];

const UNDER_CUFF = 0.002; // no further than this past a cuff's end (m), a sleeve's end under it is inside it (hiddenUnder)
const BESIDE = 0.014; // this near a layer's neck edge (m), what is under it stays drawn (hiddenUnder, #2302)

/** The nearest face found so far: its point nearest, the square of how far that is, its index and its corners. */
interface NearFace { q: V3, d2: number, t: number, a: V3, b: V3, e: V3 }

/**
 * Which points of a top worn under `outer` (a jumper, a wax jacket) it hides (#1143): over each, within `reach`, the nearest of the
 * outer top's faces is in the body of it (none of its corners on an edge: its neck, cuffs or hem, where what is under shows), and the
 * point is behind that face or less than `through` in front of it. Pushed out of a tight corner a top can come a few millimetres
 * through a layer (the polo showed through Jess's jumper under her bust, from below); drawn only where it can be seen, it can't. One
 * flag per point of `inner`. `ownEdges` false for a piece laid on the top (its placket, #1657), whose points carry the edges of the
 * cloth they were copied from without being edges themselves; `seams`, the lines of `outer` that count as cloth rather than edges;
 * `sleeve`, which points of `inner` are its sleeves': its hem's line runs on across them, hanging beside it, and is no edge there; `hems`, that its
 * hem is hidden as the rest of it is, under a coat that hangs below it (#1562).
 */
export function hiddenUnder(
  inner: { verts: Pick<GarmentVert, 'rest' | 'edge' | 'lipOf'>[] },
  outer: GarmentMesh,
  { reach = 0.04, through = 0.01, ownEdges = true, seams = SEAMS, sleeve, hems = false }: { reach?: number, through?: number, ownEdges?: boolean, seams?: string[], sleeve?: boolean[], hems?: boolean } = {},
): boolean[] {
  const seam = new Set<string | null | undefined>(seams);
  const around = faceGrid(outer, 0.04);
  const reach2 = reach * reach;
  // Only the faces on its neck's edge, on a grid of their own: looked for among all of the layer's, they took 80 ms of a jumper going on.
  const neck: GarmentMesh = { ...outer, tris: outer.tris.filter((t) => t.some((n) => outer.verts[n].edge === 'neck')) };
  const atNeck = ownEdges && neck.tris.length ? faceGrid(neck, 0.04) : null;
  const besideNeck = (p: V3): boolean => {
    if (!atNeck || atNeck.further(p, BESIDE)) return false;
    let beside = false;
    atNeck.within(p, () => (beside ? 0 : BESIDE * BESIDE), (t) => {
      if (beside) return;
      const [a, b, e] = neck.tris[t].map((n) => neck.verts[n].rest);
      closestInto(p, a, b, e, spot);
      beside = Math.hypot(p[0] - spot[0], p[1] - spot[1], p[2] - spot[2]) < BESIDE;
    });
    return beside;
  };
  const flags = inner.verts.map((v, i) => {
    if (ownEdges && v.edge && !/^(sleeve|cuffBand)$/.test(v.edge) && !((hems || sleeve?.[i]) && /^hem/.test(v.edge))) return false; // its neck (under its collar) and hem always drawn; its cuffs hidden as the rest (#1644)
    if (around.further(v.rest, reach)) return false; // further than `reach` from all of the layer: dungarees' legs under a jumper (#1761)
    const p = v.rest;
    const best = ((): NearFace | null => {
      let found: NearFace | null = null;
      let place = Infinity;
      around.nearFirst(p, () => (found ? found.d2 : reach2), (t, order) => {
        const tri = outer.tris[t];
        const [a, b, e] = [outer.verts[tri[0]].rest, outer.verts[tri[1]].rest, outer.verts[tri[2]].rest];
        closestInto(p, a, b, e, spot);
        const [dx, dy, dz] = [p[0] - spot[0], p[1] - spot[1], p[2] - spot[2]];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (!found || d2 < found.d2 || (d2 === found.d2 && order < place)) (found = { q: [spot[0], spot[1], spot[2]], d2, t, a, b, e }), (place = order);
      });
      return found;
    })();
    if (!best || best.d2 > reach * reach) return false;
    const corners = outer.tris[best.t].map((n) => outer.verts[n]);
    // A cuff's line is a seam in the colour with the sleeve either side of it, not an edge (#1644). The neck band's stays one: it runs
    // down an open V beside its edge, and what is under it there shows in the opening.
    // A sleeve's end squarely under the cuff over it is hidden too; past the cuff's end it isn't, and shows.
    const cuff = !!sleeve?.[i] && corners.every((c) => !c.edge || c.edge === 'sleeve' || seam.has(c.edge));
    if (corners.some((c) => (c.edge && !seam.has(c.edge) && !cuff) || !c.normal)) return false;
    // Nor within a few millimetres of its neck's edge, whichever of its faces is nearest: beside a front worn open, what is under it is
    // seen past the edge from in front (#2302).
    if (ownEdges && besideNeck(p)) return false;
    let n = norm(cross(sub(best.b, best.a), sub(best.e, best.a)));
    if (dot(n, corners.reduce((sum, c) => add(sum, applySkinDir(c.skin, c.normal)), [0, 0, 0])) < 0) n = scale(n, -1);
    const off = sub(v.rest, best.q);
    const out = dot(off, n);
    if (cuff && corners.some((c) => c.edge === 'sleeve') && Math.sqrt(Math.max(0, best.d2 - out * out)) > UNDER_CUFF) return false;
    return out < through;
  });
  // A turned-in edge's strip folds in from the edge, so it shows only where the edge does: each copy as the point it was copied from.
  // Judged on its own, the copy turned in at a sleeve's edge was left drawn where the cuff over it stood further off (#1644).
  return inner.verts.map((v, i) => (v.lipOf != null ? flags[v.lipOf] : flags[i]));
}

/**
 * Stands a top's cloth below `from` (rest-frame height) at least `gap` out from `under` (another garment's shell, her shorts), by at
 * most `most`: each of its points out from the face of `under` nearest it, then the corners of the face of it nearest each point of
 * `under` still within `gap` of it, out along that face (its flat faces cut inside the curve of what is under them). Only cloth her
 * body carries: her forearms hang by her hips. Changes `mesh`'s points (bind and rest) in place and returns how many moved. `body` as
 * for topFields. (`most` was 15 mm: one point pushed the whole of it by neighbours that moved 6 stuck out through a jumper, #2302.)
 */
export function clearOf(
  mesh: GarmentMesh,
  under: GarmentMesh,
  body: Pick<BodyData, 'boneNames'>,
  { gap, from, most = 0.012, reach = 0.05, rounds = 5 }: { gap: number, from: number, most?: number, reach?: number, rounds?: number },
): number {
  const arm = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (/Arm|Hand/.test(body.boneNames[b]) ? w : 0), 0);
  const mine = (v: GarmentVert) => v.rest[1] <= from && arm(v) <= 0.3;
  const pushed = new Map<GarmentVert, number>(); // point -> how far it has been moved out so far
  // The points in one place move as one: where a band is cut from the cloth above it each has its own, and one pushed without the other left a slit.
  const place = (v: GarmentVert) => v.rest.map((x) => Math.round(x * 1e5)).join();
  const twins = new Map<string, GarmentVert[]>();
  for (const v of mesh.verts) {
    if (!mine(v)) continue;
    const at = twins.get(place(v));
    if (at) at.push(v);
    else twins.set(place(v), [v]);
  }
  const together = new Map<GarmentVert, GarmentVert[]>();
  for (const at of twins.values()) for (const v of at) together.set(v, at);
  const push = (v: GarmentVert, n: V3, by: number) => {
    const room = most - (pushed.get(v) ?? 0);
    if (by <= 0 || room <= 0) return;
    const d = Math.min(by, room);
    for (const w of together.get(v) ?? [v]) {
      w.bind = add(w.bind, unskinDir(w.skin, scale(n, d)));
      w.rest = applySkin(w.skin, w.bind);
      pushed.set(w, (pushed.get(w) ?? 0) + d);
    }
  };
  // Each point out from the shorts' face nearest it: their outside, not the strips turned in at their edges, which face up at the
  // waistband and pushed the cloth up rather than out.
  const outside = (u: GarmentVert) => !u.apart;
  const shorts = facesNear(under, reach, (t) => t.every((i) => outside(under.verts[i])));
  for (const v of mesh.verts) {
    if (!mine(v)) continue;
    const f = shorts(v.rest);
    if (f) push(v, f.n, gap - dot(sub(v.rest, f.q), f.n));
  }
  // Then the shorts' points against the top's faces, a few rounds, as moving one face moves its neighbours'.
  const low = under.verts.filter((u) => u.rest[1] <= from && outside(u)).map((u) => u.rest);
  for (let r = 0; r < rounds; r++) {
    // Any face reaching below `from`: a long one from her waistband up to her belly cut in behind the band's top (an open plaid's front).
    const top = facesNear(mesh, reach, (t) => t.some((i) => mine(mesh.verts[i])) && t.every((i) => arm(mesh.verts[i]) <= 0.3));
    let any = false;
    for (const u of low) {
      const f = top(u);
      if (!f) continue;
      const short = gap - dot(sub(f.q, u), f.n);
      if (short <= 0) continue;
      for (const i of mesh.tris[f.t]) push(mesh.verts[i], f.n, short);
      any = true;
    }
    if (!any) break;
  }
  return pushed.size;
}

/**
 * The face of a shell nearest a point, within `reach`, among the triangles `keep` allows: { q, n, t }, its nearest point, its normal
 * turned outward (with its corners' facing) and its index; null if none. Built once for the shell's points as they are now.
 */
function facesNear(shell: GarmentMesh, reach: number, keep: (t: number[]) => boolean = () => true): (p: V3) => { q: V3, n: V3, t: number } | null {
  const around = faceGrid(shell, 0.04, keep);
  return (p) => {
    const best = ((): NearFace | null => {
      let found: NearFace | null = null;
      around.within(p, () => (found ? found.d2 : reach * reach), (t) => {
        const [a, b, e] = shell.tris[t].map((n) => shell.verts[n].rest);
        const q = closestOnTriangle(p, a, b, e);
        const d2 = dot(sub(p, q), sub(p, q));
        if (!found || d2 < found.d2) found = { q, d2, t, a, b, e };
      });
      return found;
    })();
    if (!best || best.d2 > reach * reach) return null;
    const corners = shell.tris[best.t].map((n) => shell.verts[n]);
    let n = norm(cross(sub(best.b, best.a), sub(best.e, best.a)));
    if (dot(n, corners.reduce((sum, c) => add(sum, applySkinDir(c.skin, c.normal)), [0, 0, 0])) < 0) n = scale(n, -1);
    return { q: best.q, n, t: best.t };
  };
}

/** The 27 cubes round a point in faceGrid's order, its own (13) brought to the front, then those that share a side with it. */
const HOME_FIRST = [13, 4, 10, 12, 14, 16, 22, ...Array.from({ length: 27 }, (_, n) => n).filter((n) => ![13, 4, 10, 12, 14, 16, 22].includes(n))];

/**
 * A shell's faces by the cube of side `size` each of its corners is in, among those `keep` allows: returns `around(p, visit)`, which
 * visits each face listed in the 27 cubes round p's, cube by cube in the same order every time (a face in several of them once from
 * each). Keyed by number (#1761): built and looked up with string keys for every point of a garment, the keys were much of what
 * tucking and hiding one under a layer cost. `around.within(p, d2, visit)` leaves out, in the same order, each face whose box is further
 * than the square root of d2() from p, and a whole cube's at once where the box round them all is: they can't be nearer than what gave
 * that distance, so a search for the nearest comes to the same face. `around.meets(t, lo, hi)` says face t's
 * box meets the box from lo to hi (with room for rounding); `meetsAny(lo, hi)` and `further(p, reach)` the same of all its faces at once.
 */
function faceGrid(shell: GarmentMesh, size: number, keep: (t: number[]) => boolean = () => true) {
  const key = (i: number, j: number, k: number) => ((i + 32768) * 65536 + (j + 32768)) * 65536 + (k + 32768);
  const at = (q: V3) => key(Math.floor(q[0] / size), Math.floor(q[1] / size), Math.floor(q[2] / size));
  const grid = new Map<number, { faces: number[], box: Float64Array }>(); // each cube's faces, and the box round all of them
  const box = new Float64Array(shell.tris.length * 6);
  const all = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; // every kept face's box in one
  shell.tris.forEach((t, n) => {
    if (!keep(t)) return;
    for (let a = 0; a < 3; a++) {
      const xs = t.map((v) => shell.verts[v].rest[a]);
      box[n * 6 + a] = Math.min(...xs);
      box[n * 6 + 3 + a] = Math.max(...xs);
      all[a] = Math.min(all[a], box[n * 6 + a]);
      all[3 + a] = Math.max(all[3 + a], box[n * 6 + 3 + a]);
    }
    const seen: number[] = [];
    for (const v of t) {
      const c = at(shell.verts[v].rest);
      if (seen.includes(c)) continue;
      seen.push(c);
      let cube = grid.get(c);
      if (!cube) grid.set(c, (cube = { faces: [], box: new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]) }));
      cube.faces.push(n);
      for (let a = 0; a < 3; a++) {
        cube.box[a] = Math.min(cube.box[a], box[n * 6 + a]);
        cube.box[3 + a] = Math.max(cube.box[3 + a], box[n * 6 + 3 + a]);
      }
    }
  });
  const cubesRound = (p: V3, visit: (cube: { faces: number[], box: Float64Array }) => void) => {
    const [i0, j0, k0] = [Math.floor(p[0] / size), Math.floor(p[1] / size), Math.floor(p[2] / size)];
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let k = k0 - 1; k <= k0 + 1; k++) {
      const cube = grid.get(key(i, j, k));
      if (cube) visit(cube);
    }
  };
  const around = (p: V3, visit: (t: number) => unknown) => cubesRound(p, (cube) => cube.faces.forEach((t) => visit(t)));
  around.within = (p: V3, d2: () => number, visit: (t: number) => unknown) => cubesRound(p, (cube) => {
    if (outside(cube.box, 0, p, d2())) return;
    for (const t of cube.faces) if (!outside(box, t, p, d2())) visit(t);
  });
  /**
   * As `within`, but p's own cube first, where the nearest face mostly is, so with that to beat most of the others are passed over (#2302).
   * `visit` is given each face's place in the order `within` goes, to settle a tie as it would.
   */
  around.nearFirst = (p: V3, d2: () => number, visit: (t: number, order: number) => unknown) => {
    const [i, j, k] = [Math.floor(p[0] / size), Math.floor(p[1] / size), Math.floor(p[2] / size)];
    for (const n of HOME_FIRST) {
      const cube = grid.get(key(i + Math.floor(n / 9) - 1, j + (Math.floor(n / 3) % 3) - 1, k + (n % 3) - 1));
      if (!cube || outside(cube.box, 0, p, d2())) continue;
      for (let f = 0; f < cube.faces.length; f++) if (!outside(box, cube.faces[f], p, d2())) visit(cube.faces[f], n * 1e6 + f);
    }
  };
  around.meets = (t: number, lo: V3, hi: V3) => {
    for (let a = 0; a < 3; a++) if (box[t * 6 + a] > hi[a] + 1e-9 || box[t * 6 + 3 + a] < lo[a] - 1e-9) return false;
    return true;
  };
  around.meetsAny = (lo: V3, hi: V3) => [0, 1, 2].every((a) => all[a] <= hi[a] + 1e-9 && all[3 + a] >= lo[a] - 1e-9);
  around.further = (p: V3, reach: number) => {
    let out = 0;
    for (let a = 0; a < 3; a++) out += Math.max(all[a] - p[a], 0, p[a] - all[3 + a]) ** 2;
    return out > reach * reach * (1 + 1e-9) + 1e-15;
  };
  return around;
}

/** Whether box `n` of `boxes` (its least x, y, z, then its most) is further than the square root of d2 from p. */
function outside(boxes: Float64Array, n: number, p: V3, d2: number): boolean {
  let out = 0;
  for (let a = 0; a < 3; a++) {
    const d = Math.max(boxes[n * 6 + a] - p[a], 0, p[a] - boxes[n * 6 + 3 + a]);
    out += d * d;
  }
  return out > d2 * (1 + 1e-9) + 1e-15; // with room for rounding, so a face as near as the best is never skipped
}

const spot = [0, 0, 0]; // closestInto's answer, reused

/**
 * closestOnTriangle written out on numbers into `out` (#1761), the same arithmetic in the same order so the point is the same to the bit:
 * hiding a garment under a layer runs it for hundreds of faces for every one of its points, and the arrays were much of what that cost.
 */
function closestInto(p: V3, a: V3, b: V3, c: V3, out: number[]): number {
  const set = (x: number, y: number, z: number) => ((out[0] = x), (out[1] = y), (out[2] = z));
  const [abx, aby, abz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [acx, acy, acz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [apx, apy, apz] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return set(a[0], a[1], a[2]);
  const [bpx, bpy, bpz] = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(b[0], b[1], b[2]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const s = d1 / (d1 - d3);
    return set(a[0] + abx * s, a[1] + aby * s, a[2] + abz * s);
  }
  const [cpx, cpy, cpz] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(c[0], c[1], c[2]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const s = d2 / (d2 - d6);
    return set(a[0] + acx * s, a[1] + acy * s, a[2] + acz * s);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const s = (d4 - d3) / (d4 - d3 + d5 - d6);
    return set(b[0] + (c[0] - b[0]) * s, b[1] + (c[1] - b[1]) * s, b[2] + (c[2] - b[2]) * s);
  }
  const denom = 1 / (va + vb + vc);
  const [v, w] = [vb * denom, vc * denom];
  return set(a[0] + (abx * v + acx * w), a[1] + (aby * v + acy * w), a[2] + (abz * v + acz * w));
}

/** The point of triangle a, b, c nearest p (Ericson, Real-Time Collision Detection, 5.1.5). */
function closestOnTriangle(p: V3, a: V3, b: V3, c: V3): V3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, scale(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, scale(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, scale(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
  const denom = 1 / (va + vb + vc);
  return add(a, add(scale(ab, vb * denom), scale(ac, vc * denom)));
}

/** How many of a girl's polo buttons are undone on this farm: a whole number from `lo` to `hi`, both included. */
export function dealPoloOpen([lo, hi]: number[] = [0, 0], random: () => number): number {
  return lo + Math.min(hi - lo, Math.floor(random() * (hi - lo + 1)));
}

/**
 * The lines a top is cut along, as fields (below 0 is inside). `body` is her body as plain data: `verts[i]` is { bind, rest,
 * normal, weights, skin } (garmentMesh.js), `index` its triangles, `boneNames` the skeleton's bone names by index, `bones`
 * rest-frame positions of the bones by name, `paint(i)` the palette band the original texture gives vertex i ('skin', 'shirt',
 * 'trousers', 'hair' ...), `waist` the height of the top of the shorts as she stands.
 */
/**
 * The middle of her front at each height as she stands, from her points on the model's mirror line (`onMirror(i)`): a function of
 * height giving x, averaged over 1 cm bands, evened out between neighbours and held at the ends. Without any, her neck's x. Pure.
 */
export function frontMiddle(verts: { rest: V3 }[], onMirror: (i: number) => unknown, neck: V3): (y: number) => number {
  const bands = new Map<number, number[]>();
  verts.forEach((v, i) => {
    if (!onMirror(i) || v.rest[2] < neck[2]) return; // her front only
    const k = Math.round(v.rest[1] * 100);
    const b = bands.get(k) ?? [0, 0];
    bands.set(k, [b[0] + v.rest[0], b[1] + 1]);
  });
  if (!bands.size) return () => neck[0];
  const sorted = [...bands.entries()].sort((a, b) => a[0] - b[0]); // by height, each once
  const keys = sorted.map(([k]) => k);
  const raw = sorted.map(([, b]) => b[0] / b[1]);
  const xs = raw.map((x, j) => (raw[Math.max(0, j - 1)] + 2 * x + raw[Math.min(raw.length - 1, j + 1)]) / 4);
  const ys = keys.map((k) => k / 100);
  return (y) => {
    if (y <= ys[0]) return xs[0];
    if (y >= ys[ys.length - 1]) return xs[xs.length - 1];
    let j = 1;
    while (ys[j] < y) j++;
    const t = (y - ys[j - 1]) / (ys[j] - ys[j - 1]);
    return xs[j - 1] + (xs[j] - xs[j - 1]) * t;
  };
}

/** Her front's middle at a height (`body.middle`, bodyData), or her neck's x for a body without one. */
const middleOf = (body: Pick<BodyData, 'middle' | 'bones'>) => body.middle ?? (() => body.bones.Neck[0]);

export function topFields(body: TopBody, p: TopCut = POLO): TopFields {
  const { bones, boneNames, waist } = body;
  const neck = bones.Neck;
  const neckField = (v: GarmentVert) => {
    const r = v.rest;
    const dx = r[0] - neck[0];
    const dz = r[2] - neck[2];
    const rad = Math.hypot(dx, dz);
    const c = rad > 1e-6 ? dz / rad : 0; // 1 at her front, -1 at the back
    const lineY = neck[1] + p.neckSide + (c > 0 ? (p.neckFront - p.neckSide) * c * c : (p.neckBack - p.neckSide) * c * c);
    return Math.max(r[1] - lineY - p.neckSlope * (rad - p.neckRing), r[1] - (neck[1] + p.neckCap));
  };
  const sleeve = (side: string): SleeveFields => {
    const next = p.sleeveFrom === 'Arm' ? 'ForeArm' : 'Hand';
    const joint = bones[`${side}${p.sleeveFrom}`];
    const end = bones[`${side}${next}`];
    const axis = sub(end, joint);
    const length = Math.hypot(...axis);
    const along = norm(axis);
    const mine = new RegExp(`^${side}(${p.sleeveFrom}|${next})$`);
    const limb = new RegExp(`^${side}(Arm|ForeArm|Hand)$`);
    const share = (re: RegExp) => (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (re.test(boneNames[b]) ? w : 0), 0);
    const armness = share(mine);
    const s = (v: GarmentVert) => dot(sub(v.rest, joint), along);
    const at = length * p.sleeveLength;
    // Blended by how much that part of the arm carries the vertex, so nothing nearer her body is ever cut by it.
    const field = (v: GarmentVert) => {
      const a = armness(v);
      return a * (s(v) - at) - (1 - a) * 0.05;
    };
    return { field, s, armness, limb: share(limb), at };
  };
  // A short vent at each side (a rugby shirt's, #869): the hem lifted in a narrow notch where her side is, round her middle, on cloth her
  // body carries rather than her arms.
  const left = sleeve('Left');
  const right = sleeve('Right');
  const mid = bones.Spine ?? neck;
  const vent = (v: GarmentVert) => {
    if (!p.vent) return 0;
    const a = Math.atan2(v.rest[0] - mid[0], v.rest[2] - mid[2]);
    const off = Math.min(Math.abs(a - Math.PI / 2), Math.abs(a + Math.PI / 2));
    // Her arm hangs against her side there and carries much of the cloth at her hip, so only a sleeve's end (her forearm's) is left alone.
    return forearm(v) > 0.5 ? 0 : p.vent.height * Math.max(0, 1 - off / p.vent.width);
  };
  const forearm = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (/(ForeArm|Hand)/.test(boneNames[b]) ? w : 0), 0);
  const hemField = (v: GarmentVert) => waist - p.hemDrop + vent(v) - v.rest[1];
  return { neckField, left, right, hemField, forearm };
}

/** The polo's lines; see topFields. */
export const poloFields = (body: TopBody): TopFields => topFields(body, POLO);

/**
 * Builds a knitted top (POLO, JUMPER) and, for the polo, its placket. Positions and normals are in the bind frame (root space):
 * skin them with `weights`.
 */
export function buildTop(body: TopBody, p: TopCut = POLO): BuiltTop {
  const { verts, index, boneNames, paint, waist } = body;
  if (p.placketToHem != null) {
    // A coat's flap and studs are as long as she is: from the neck to just above the hem.
    const placketLength = body.bones.Neck[1] + p.neckFront - (waist - p.hemDrop - (p.skirt ?? 0)) - p.placketToHem;
    const studs = p.studs ?? NaN;
    const gap = (placketLength - 0.03 - p.buttons[0]) / (studs - 1);
    const first = p.buttons[0];
    p = { ...p, placketLength, buttons: Array.from({ length: studs }, (_, i) => first + gap * i) };
  }
  const F = topFields(body, p);
  const fields = [F.neckField, F.left.field, F.right.field, F.hemField];
  const inside = (v: GarmentVert) => fields.every((f) => f(v) <= 0);
  const cloth = new Set<string | undefined>(['skin', 'shirt', 'trousers']);
  const dominant = (v: GarmentVert) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '';
  const bare = p.bare;
  const keepTri = (...tri: number[]) =>
    tri.every((i) => cloth.has(paint(i)) && !bare.test(dominant(verts[i]))) && tri.some((i) => inside(verts[i]));

  // Below the waistband a tucked shirt is inside the shorts, which are her flat faces pushed out: don't round it out there.
  let mesh = weld(verts, index, keepTri);
  const onArm = (v: GarmentVert) => F.left.limb(v) + F.right.limb(v) > 0.5;
  const flatBelow = p.tucked ? waist + 0.03 : -Infinity;
  // On a body already split and rounded at load (smoothBody.js) there are points enough, and a second split only costs time.
  if (!body.split) mesh = subdivide(mesh, (A, B) => (Math.min(A.rest[1], B.rest[1]) < flatBelow ? 0 : onArm(A) || onArm(B) ? p.armRound : p.round));
  // Even out its skinning, so it doesn't crease across her shoulders when her arms reach forward (smoothSkinning).
  if (p.skinSmoothing) smoothSkinning(mesh, p.skinSmoothing, 0.5);
  // A placket down past her bust, measured on her (the V is cut to its buttons, so this comes first).
  if (p.placket && p.placketPastBust != null && p.placketToHem == null) p = pastBust(mesh, body, p, F.neckField);
  // A cardigan's buttons from the bottom of her bust down (#868).
  if (p.placket && p.veeToBust != null && p.placketToHem != null) p = toBust(mesh, body, p, F.neckField);
  // A rugby shirt's hoops are placed off the bottom of her bust (hoopPhase, #869), measured before the neck is cut, as the cardigan's buttons are.
  const bust = p.hoops ? bustBottom(mesh, body, p, F.neckField) : null;
  // An open neck: a V cut into the front of the neckline, down to just above the first button done up (a cardigan's even done right up).
  const vee = p.open || p.veeAlways ? openNeck(mesh, body, p, F.neckField) : null;
  const round = F.neckField;
  if (vee) {
    F.neckField = (v: GarmentVert) => Math.max(round(v), vee.field(v));
    // Split down her middle first: either side of it the V's edge is a straight line, which a cut follows exactly. Across it,
    // where the V is narrower than the shirt's triangles, a triangle straddling the middle couldn't be cut along both sides.
    // A cardigan's split runs down her front's middle, under its band (#868): straight down from her neck it came out beside the band at
    // her waist, where standing it clear of her shorts parted its two sides.
    const splitX = p.closedWidth ? middleOf(body) : () => body.bones.Neck[0];
    mesh = cut(mesh, (v) => v.rest[0] - splitX(v.rest[1]), 'middle', { keep: 'split' });
  }
  mesh = cut(mesh, F.neckField, 'neck');
  mesh = cut(mesh, F.left.field, 'sleeve');
  mesh = cut(mesh, F.right.field, 'sleeve');
  if (p.vent) {
    // A side vent's notch is narrower than her triangles, so lines are drawn in first down each side's middle and either edge of the notch,
    // low on her body only: the hem's cut then has points to turn at (without them it cut across, the notch 5 mm high, not 3.5 cm).
    const mid = body.bones.Spine ?? body.bones.Neck;
    const low = waist - p.hemDrop + p.vent.height + 0.01;
    for (const a0 of [Math.PI / 2, Math.PI / 2 + p.vent.width, Math.PI / 2 - p.vent.width]) {
      // sin is 0 at a0 and half a turn on from it, at her other side. Kept smooth where it stops (above `low`, on her arms): a field that
      // jumped to 1 there laid slivers along her waist, and one opened as a slit at her side.
      const line = (v: GarmentVert) => Math.max(Math.sin(Math.atan2(v.rest[0] - mid[0], v.rest[2] - mid[2]) - a0), v.rest[1] - low, F.forearm(v) - 0.5);
      mesh = cut(mesh, line, null, { keep: 'split' });
    }
    // And rings round her up the vent's height, so those lines have points along them for the notch's top to fall between (without
    // them it came out 1.6 cm high on Amy's left, with them 2.3).
    for (let h = 0.012; h < p.vent.height; h += 0.012) mesh = cut(mesh, (v) => v.rest[1] - (waist - p.hemDrop + h), null, { keep: 'split' });  }
  mesh = cut(mesh, F.hemField, 'hem');
  // The bands are drawn into the knit (both sides kept), each side its own copy of the points on the line, so the colour
  // changes sharply there.
  const bands: [(v: GarmentVert) => number, string][] = [
    [(v) => F.neckField(v) + p.neckBand, 'neckBand'],
    [(v) => F.left.field(v) + p.cuff, 'cuffBand'],
    [(v) => F.right.field(v) + p.cuff, 'cuffBand'],
  ];
  if (p.hemBand) bands.push([(v) => F.hemField(v) + p.hemBand, 'hemBand']);
  for (const [field, tag] of bands) mesh = cut(mesh, field, tag, { keep: 'both' });
  const inBand = (v: GarmentVert) => bands.some(([field]) => field(v) > 0);

  // How far out each point stands.
  const sleeveOf = (v: GarmentVert) => (F.left.limb(v) > F.right.limb(v) ? F.left : F.right);
  const ease = (v: GarmentVert) => {
    const sl = sleeveOf(v);
    const a = sl.limb(v);
    const flare = smooth01((sl.s(v) - (sl.at - 0.06)) / 0.06);
    let arm = p.sleeveEase + (p.sleeveFlare - p.sleeveEase) * flare;
    const cuffEase = p.cuffEase;
    if (cuffEase !== null) arm += (cuffEase - arm) * smooth01((sl.field(v) + p.cuff) / p.cuff);
    // A long sleeve is squeezed on the inside of a bent elbow, so it has a little more room there (from the elbow, `s` 0).
    if (p.elbowEase && p.sleeveFrom === 'ForeArm') arm += p.elbowEase * Math.exp(-((sl.s(v) / 0.05) ** 2));
    let e = p.ease * (1 - a) + arm * a;
    // Round her sides, where the cloth faces across rather than forward.
    if (p.sideEase > p.ease) e += (p.sideEase - p.ease) * (1 - a) * smooth01((Math.abs(norm(applySkinDir(v.skin, v.normal))[0]) - 0.45) / 0.35);
    // The neck band hugs her neck towards its edge; down an open V, a top worn over another stands off it by `veeEase` (#1602).
    const n = F.neckField(v);
    // Only above its point, and only where its V is wider than the placket of the polo under it: over that placket its edges hug her
    // as a polo's do, and the placket shows in front of them; stood off as far as the placket, the two crossed in a saw-tooth.
    const over = vee && p.veeEase != null && vee.field(v) > round(v);
    const down = over ? smooth01((v.rest[1] - vee.bottom) / 0.01) * smooth01((Math.abs(v.rest[0] - vee.mid(v.rest[1])) - POLO.placketWidth / 2 + 0.008) / 0.008) : 0;
    const hug = p.neckEase + ((p.veeEase ?? 0) - p.neckEase) * down;
    e += (hug - e) * smooth01((n + p.neckBand) / p.neckBand);
    const y = v.rest[1];
    if (p.tucked) {
      // Close to her below the waistband, blousing a little over it.
      e += (p.tuckEase - e) * smooth01((waist + 0.025 - y) / 0.02);
      e += p.blouse * Math.max(0, 1 - Math.abs(y - (waist + 0.04)) / 0.03) * (1 - a);
    } else if (p.hemBand) {
      // A snug ribbed hem (none counted as 0).
      e += (Number(p.hemEase) - e) * smooth01((F.hemField(v) + p.hemBand) / p.hemBand) * (1 - a);
    }
    return e;
  };
  // Each point stands off along her facing there averaged over her surface about as far round as it stands off (on her split body):
  // along its own, where her front turns a tighter corner than that (under each breast, where the cloth under it comes back onto
  // her belly), a thick layer's points crossed, it folded and the top under it showed through (#1143). Bridging the corner instead,
  // as knit does, it changes nothing where she is flat or gently curved.
  // Not on her arms: averaged across from her side on to her arm, a sleeve stood off crooked, creased round her upper arm.
  const away = body.split ? offsetNormals(mesh, (v) => (onArm(v) ? 0 : Math.round(ease(v) / p.offsetStep))) : mesh.verts.map((v) => v.normal);
  // A thick coat's hem band stands straight out from her (`levelHem`, #1562): along her own facing, the top of her hip lifted it there into a pale lump. By how much of
  // each point her body carries, as her sleeve hanging beside it goes on standing off her arm: switched from one to the other, the cloth tore between them.
  const level = (v: GarmentVert, n: V3): V3 => {
    const k = p.levelHem ? smooth01((F.hemField(v) + Number(p.hemBand) + 0.03) / 0.03) * Math.max(0, 1 - F.left.limb(v) - F.right.limb(v)) : 0;
    if (!k) return n;
    const [x, y, z] = applySkinDir(v.skin, n);
    return unskinDir(v.skin, norm([x, Math.min(y, y * (1 - k)), z]));
  };
  mesh.verts.forEach((v, i) => {
    v.bind = add(v.bind, scale(level(v, away[i]), ease(v)));
    v.rest = applySkin(v.skin, v.bind);
  });
  hang(mesh, body, p, F);
  for (const v of mesh.verts) v.rest = applySkin(v.skin, v.bind);
  // Over the hollow under her bust rather than in under it, where hanging alone doesn't reach.
  const neck = body.bones.Neck;
  // A layer drapes as far as the top under it, or the top stood out further under her bust and showed through it.
  drape(mesh, body.split ? (p.drapeSplit ?? POLO.drapeSplit) : p.drape, (v) => v.rest[2] > neck[2] && v.rest[1] < neck[1] - 0.1 && v.rest[1] > body.waist + 0.02);
  // Last, any fold smoothed out, standing and in her stored pose: pushed straight out from a tight hollow, such as the crease between
  // her breast and her arm, a thick layer crossed itself (#1143). 25 rounds clear her bust; a few folds elsewhere never clear.
  // Not where it's tucked or bloused over her waistband, whose folds are meant: pulled apart, they tore.
  // (A top worn loose, a jumper or a wax jacket, has no tuck: down to its hem, which is held.)
  const aboveTuck = p.tucked ? (v: GarmentVert) => v.rest[1] > body.waist + 0.06 : () => true;
  unfold(mesh, { rounds: p.unfoldRounds ?? 25, where: aboveTuck });
  unfold(mesh, { rounds: p.unfoldRounds ?? 25, stored: true, where: aboveTuck });
  // Worn untucked over her shorts, it stands clear of them at her hips, by as much as each spot needs: at a fixed distance off her,
  // the shorts still came through lower down, or it came out through a jumper over it (#1660).
  if (p.clearShorts) clearOf(mesh, buildShorts(body, SHORTS).shell, body, { gap: p.clearShorts, from: waist + 0.02 });
  if (p.skirt) addSkirt(mesh, body, p);
  // A sleeveless top (a gilet) is carried by her body and shoulders alone: skinned to her arms as her body there is, its armhole rode up
  // with them when she lifted them (#184).
  if (p.armless) unarm(mesh, body, p.armless);
  // A knit's rib (#868): where round her body or round her arm each point is, for its material to draw the ribs along her and along her
  // sleeves. Carried by everything laid on it (its placket's bands, its pockets) from the cloth under them.
  if (p.rib) ribCoords(mesh, body, F);

  // Shade: the bands a shade darker. A point on a band's line belongs to the side its triangle is on; colours are per vertex,
  // and the copies on the band side are marked by `cut`.
  const bandTags = new Set<string | null | undefined>(bands.map(([, tag]) => tag));
  const band = (v: GarmentVert) => {
    if (bandTags.has(v.edge)) return !!v.outside;
    if (v.edge === 'neck' || v.edge === 'sleeve' || (v.edge === 'hem' && p.hemBand)) return true;
    return inBand(v);
  };
  const shade = mesh.verts.map((v) => (band(v) ? p.bandShade : 1));
  // A rugby shirt's hoops (#869): where down her body or along her arm each point is, and its cuffs plain white.
  // The crease under her bust where the cloth leaves it is a little below where bustBottom puts its bottom (about 3 cm on both girls).
  // Plain white at its cuffs only: its neck band is under the collar and the placket, and white down the V's edges and past its point it
  // showed as a white fleck below the placket on Jess, undone.
  if (p.hoops) hoopCoords(mesh, body, F, (v) => band(v) && F.left.limb(v) + F.right.limb(v) > 0.5,hoopPhase(p.hoop ?? NaN, bust ? body.bones.Neck[1] - bust.y + 0.03 : null));

  // The turned-in edges: a strip from the edge back in towards her body, so it has some thickness.
  const tris = mesh.tris.slice();
  const allVerts = mesh.verts.slice();
  const outer = new Map<number, number>();
  const inner = new Map<number, number>();
  const copy = (map: Map<number, number>, i: number, depth: number) => {
    let at = map.get(i);
    if (at === undefined) {
      const v = mesh.verts[i];
      at = allVerts.length;
      map.set(i, at);
      const bind = sub(v.bind, scale(v.normal, depth));
      allVerts.push({ ...v, bind, rest: applySkin(v.skin, bind), apart: true, lipOf: i });
      shade.push(depth ? p.insideShade : shade[i]);
    }
    return at;
  };
  const lips = new Set<string | null | undefined>(p.lips);
  for (const [a, b] of openEdges(mesh)) {
    const A = mesh.verts[a];
    const B = mesh.verts[b];
    if (!lips.has(A.edge) || !lips.has(B.edge)) continue;
    // Not down an open neck's V: the placket's halves cover that edge, and turned in there they'd fill the opening.
    if (vee && Math.min(A.rest[1], B.rest[1]) < vee.top - 0.004 && A.rest[2] > 0) continue;
    const [oa, ob] = [copy(outer, a, 0), copy(outer, b, 0)];
    const [ia, ib] = [copy(inner, a, ease(A) - 0.0012), copy(inner, b, ease(B) - 0.0012)];
    tris.push([ob, oa, ia], [ob, ia, ib]);
  }
  const shell: GarmentMesh & { normals: V3[] } = { verts: allVerts, tris, normals: [] };
  shell.normals = smoothNormals(shell);
  const placket = p.placket ? buildPlacket({ verts: mesh.verts, tris: mesh.tris }, body, p, vee) : null;
  const logo = placket && p.logo ? buildLogo({ verts: mesh.verts, tris: mesh.tris }, body, p.logo, placket.top) : null;
  const pocket = placket && p.pocket ? buildPocket({ verts: mesh.verts, tris: mesh.tris }, body, p.pocket, placket.top) : null;
  // A gilet's pockets (#184): welts at her hips, measured up from the hem, and a chest pocket's down from the neck.
  const hemAt = waist - p.hemDrop - (p.skirt ?? 0);
  // A cardigan's (`nudge`, #868) moved a little in or out until it lies wholly on her front: worn open, how far apart its fronts hang at
  // her hips depends on her figure and on what is under it.
  const pocketAt = (pk: PocketCut, top: number) => {
    const shifts = pk.nudge ? [0, 0.004, -0.004, 0.008, -0.008, 0.012, -0.012, 0.016, -0.016] : [0];
    for (const d of shifts) {
      const made = buildPocket({ verts: mesh.verts, tris: mesh.tris }, body, { ...pk, across: pk.across + Math.sign(pk.across) * d }, top, hemAt);
      if (made) return made;
    }
    return null;
  };
  const pockets = placket && p.pockets ? p.pockets.map((pk) => pocketAt(pk, placket.top)).filter((m): m is Patch => !!m) : [];
  const cuffButtons = p.cuffButtons ? buildCuffButtons(mesh, body, p, F) : [];
  return { shell, shade, vee, placket, logo, pocket, pockets, cuffButtons };
}

/**
 * A button on the outside of each cuff, as she stands with her arms down: on the cuff's middle, on the side of her wrist away
 * from her body. Each { centre, normal, anchor, on } as the placket's, `on` the sleeve's faces round it.
 */
function buildCuffButtons(mesh: GarmentMesh, body: TopBody, p: TopCut, F: TopFields): LayBase[] {
  const x0 = body.bones.Neck[0];
  const out: LayBase[] = [];
  // Only points of the sleeve itself: a cut leaves the points it cut away in the list, and a button on one stood off the cuff.
  const used = new Set(mesh.tris.flat());
  const sides: [number, SleeveFields][] = [[1, F.left], [-1, F.right]];
  for (const [side, sl] of sides) {
    // her left is +x as she stands
    const sleeve = [...used].filter((i) => sl.limb(mesh.verts[i]) >= 0.8);
    if (!sleeve.length) continue;
    // Measured from where the sleeve really ends: her right sleeve stops about 4 cm short of the cuff's line, and from the line
    // there was nothing of it to sit on (only a point the cut had left behind, so that button stood off the cuff).
    const end = Math.max(...sleeve.map((i) => sl.field(mesh.verts[i])));
    let found: { v: GarmentVert, reach: number } | null = null;
    for (const i of sleeve) {
      const v = mesh.verts[i];
      const f = sl.field(v) - end;
      if (f > -p.cuff * 0.3 || f < -p.cuff * 0.7) continue;
      const reach = side * (v.rest[0] - x0);
      if (!found || reach > found.reach) found = { v, reach };
    }
    if (!found) continue;
    const best = found;
    const normal = norm(applySkinDir(best.v.skin, best.v.normal));
    const near = (i: number) => Math.hypot(...sub(mesh.verts[i].rest, best.v.rest)) < 0.03;
    out.push({ centre: add(best.v.rest, scale(normal, 0.0003)), normal, anchor: best.v, on: { verts: mesh.verts, tris: mesh.tris.filter((t) => t.some(near)) } });
  }
  return out;
}

/**
 * A shirt's chest pocket: a patch laid on the finished shirt on her left chest (rays from in front, as she stands), a hair off
 * it, with a pointed bottom and a turned-down hem along its top. `shade` per point: its stitched edges and hem a shade darker.
 */
export function buildPocket(mesh: GarmentMesh, body: Pick<BodyData, 'bones' | 'boneNames' | 'middle'>, pk: PocketCut, top: number, hem: number | null = null): Patch | null {
  const neck = body.bones.Neck;
  // Down from the neck, or (`up`) up from the hem; `slant` rises this much across its width towards her side, as a hand-warmer welt does.
  const cy = pk.up != null && hem != null ? hem + pk.up + pk.height / 2 : top - (pk.down ?? NaN) - pk.height / 2;
  const slant = pk.slant ?? 0;
  const cx = middleOf(body)(cy) + pk.across; // her left
  // Not on her sleeve (`offArms`): her arms hang beside her hips as she stands, and a cardigan's pocket there was laid partly on its cuff (#868).
  const arm = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (/(Arm|Hand)/.test(body.boneNames[b] ?? '') ? w : 0), 0);
  const near = (v: GarmentVert) =>
    Math.abs(v.rest[0] - cx) < pk.width && v.rest[2] > neck[2] - 0.08 && Math.abs(v.rest[1] - cy) < pk.height + Math.abs(slant) * pk.width + 0.04 && (!pk.offArms || arm(v) < 0.5);
  const front = { verts: mesh.verts, tris: mesh.tris.filter((t) => t.some((i) => near(mesh.verts[i]))) };
  const cast = rayCaster(front);
  const cols = 7;
  const rows = 9;
  const verts = [];
  const shade = [];
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1); // 0 at the top
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1) - 0.5;
      // The bottom comes to a shallow point, as a work shirt's does.
      const x = cx + u * pk.width;
      const y = cy + pk.height / 2 - t * pk.height + (t === 1 && !pk.up ? Math.abs(u) * 0.02 : 0) + u * slant * pk.width;
      const h = cast([x, y, neck[2] + 0.6], [0, 0, -1]);
      if (!h) return null;
      const v = inTriangle(front, h.tri, h.bary);
      const rest = add(v.rest, scale(norm(applySkinDir(v.skin, v.normal)), pk.lift));
      verts.push({ ...v, bind: unskin(v.skin, rest), rest });
      const edge = r === rows - 1 || c === 0 || c === cols - 1;
      // A welt (`slit`): its two bound lips in the cloth's colour and the opening between them dark; a patch pocket: its edges and hem darker.
      if (pk.slit) shade.push(Math.abs(t - 0.5) < 0.14 && c > 0 && c < cols - 1 ? 0.2 : edge ? pk.shade + 0.15 : 0.92);
      else shade.push(edge || pk.height * t < pk.hem ? pk.shade : 1);
    }
  }
  const tris = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      tris.push([a, a + cols, a + 1], [a + 1, a + cols, a + cols + 1]);
    }
  }
  return { verts, tris, shade };
}

/** How many ribs a knit has round her body and round each arm (#868): about 6 mm apart round her, 5 mm round her arm. */
export const RIBS: { body: number, arm: number } = { body: 160, arm: 48 };

/**
 * Where round her each point of a knit is, for its rib (#868), as `v.rib`: [cos, sin] of its angle round her body's upright axis (through
 * her Spine bone) or, on a sleeve, round that arm's own axis from shoulder to wrist; how many ribs go round there (RIBS); and how far
 * along the rib it is (her height, or along the arm). Worked out as she stands, on the cloth's own points, so the ribs run up her body and
 * along her sleeves whichever way she is turned when she is dressed. An angle as its cos and sin, so a face across where it comes round
 * to its start doesn't run through every rib between.
 */
export function ribCoords(mesh: GarmentMesh, body: Pick<BodyData, 'bones'>, F: Pick<TopFields, 'left' | 'right'>): void {
  const { bones } = body;
  const middle = bones.Spine ?? bones.Neck;
  const arm = (side: string) => {
    const from = bones[`${side}Arm`];
    const along = norm(sub(bones[`${side}Hand`], from));
    const e1 = norm(cross(along, [0, 0, 1]));
    return { from, along, e1, e2: cross(along, e1) };
  };
  const arms = { left: arm('Left'), right: arm('Right') };
  for (const v of mesh.verts) {
    const r = v.rest;
    const [l, rt] = [F.left.limb(v), F.right.limb(v)];
    if (l + rt > 0.5) {
      const { from, along, e1, e2 } = l > rt ? arms.left : arms.right;
      const d = sub(r, from);
      const s = dot(d, along);
      const out = sub(d, scale(along, s));
      const a = Math.atan2(dot(out, e2), dot(out, e1));
      v.rib = [Math.cos(a), Math.sin(a), RIBS.arm, s];
    } else {
      const a = Math.atan2(r[0] - middle[0], r[2] - middle[2]);
      v.rib = [Math.cos(a), Math.sin(a), RIBS.body, r[1]];
    }
  }
}

/**
 * Where in a rugby shirt's hoops each point is (#869), as `v.hoop`: [how far down it is (m), 1 where it is plain white (a cuff,
 * `plain(v)`), else 0]. Down her body it is her height below her Neck bone, so each hoop is level round her; along a sleeve,
 * how far down the arm it is from her shoulder (the Arm bone), so each goes round the arm, counted on from her shoulder's height so the
 * sleeve's hoops carry on from the body's where the two meet, blended between them by how much her arm carries the point. Worked out as
 * she stands, on the cloth's own points, as the cardigan's rib is (ribCoords): no frame of the mesh can turn them round her. All moved on
 * by `phase` (hoopPhase), so no edge between two hoops lies along the crease under her bust.
 */
/**
 * Where the hoops start (#869): how far to move them down her so the bottom of her bust, `down` metres below her Neck bone (bustBottom),
 * falls in the middle of a hoop of depth `depth`, not on an edge between two. Her top bridges from under each breast there, and an edge
 * across that crease ran jagged along it, a ragged band of the other colour. 0 on a body with no bust to measure (`down` null).
 */
export function hoopPhase(depth: number, down: number | null | undefined): number {
  if (down == null) return 0;
  return (((depth / 2 - down) % depth) + depth) % depth;
}

export function hoopCoords(
  mesh: GarmentMesh,
  body: Pick<TopBody, 'bones' | 'boneSkins'>,
  F: Pick<TopFields, 'left' | 'right'>,
  plain: (v: GarmentVert) => boolean = () => false,
  phase = 0,
): void {
  const { bones, boneSkins } = body;
  const drawnAt = (v: GarmentVert) => {
    if (!boneSkins) return v.rest;
    const s: number[] = new Array(12).fill(0);
    for (const [b, w] of v.weights) boneSkins[b].forEach((x, k) => (s[k] += w * x));
    return applySkin(s, v.bind);
  };
  const top = bones.Neck[1];
  const arm = (side: string) => {
    const from = bones[`${side}Arm`];
    return { from, along: norm(sub(bones[`${side}Hand`], from)), start: top - from[1] };
  };
  const arms = { left: arm('Left'), right: arm('Right') };
  for (const v of mesh.verts) {
    // Where it is drawn as she stands: its stored place carried by its own bone weights, as the skinned mesh is. Its `rest` (and `skin`,
    // blended along with the cloth) is up to a centimetre off that over her bust, and hoops from it ran that much lower at her front.
    const r = drawnAt(v);
    const [l, rt] = [F.left.limb(v), F.right.limb(v)];
    const { from, along, start } = l > rt ? arms.left : arms.right;
    const t = smooth01((l + rt - 0.2) / 0.6);
    const down = (top - r[1]) * (1 - t) + (start + dot(sub(r, from), along)) * t;
    v.hoop = [down + phase, plain(v) ? 1 : 0];
  }
}

/**
 * Each point of a top carried less by her arm bones: `share` of their weight given to the rest of its weights (or to her shoulder, for a
 * point her arm carried alone), each point kept where it is as she stands and its stored place and facing worked out again for its new skin.
 * Needs the body's own bone skins (`boneSkins`); without them it does nothing.
 */
export function unarm(mesh: GarmentMesh, body: Pick<TopBody, 'boneNames' | 'boneSkins'>, share = 1): void {
  const { boneNames, boneSkins } = body;
  if (!boneSkins) return;
  const arm = /^(Left|Right)(Arm|ForeArm|Hand)/;
  const shoulder = (side: string) => boneNames.indexOf(`${side}Shoulder`);
  for (const v of mesh.verts) {
    if (!v.weights.some(([b]) => arm.test(boneNames[b]))) continue;
    let kept = v.weights.map(([b, w]) => [b, arm.test(boneNames[b]) ? w * (1 - share) : w]);
    if (!v.weights.some(([b]) => !arm.test(boneNames[b]))) {
      const side = boneNames[v.weights[0][0]].startsWith('Left') ? 'Left' : 'Right';
      if (shoulder(side) >= 0) kept.push([shoulder(side), share]);
    }
    kept = kept.filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 4); // four at most, as a skinned mesh takes
    const total = kept.reduce((s, [, w]) => s + w, 0);
    if (!total) continue;
    const weights = kept.map(([b, w]) => [b, w / total]);
    const skin: number[] = new Array(12).fill(0);
    for (const [b, w] of weights) boneSkins[b].forEach((x, k) => (skin[k] += w * x));
    const facing = applySkinDir(v.skin, v.normal);
    v.weights = weights;
    v.skin = skin;
    v.bind = unskin(skin, v.rest);
    v.normal = norm(unskinDir(skin, facing));
  }
}

/**
 * The points of a coat's hem the cut left unmarked (`skirtWhole`, #1553): points of her own the hem runs through, which passed over left a slit up the
 * skirt at her hip, her shorts showing in it. Each run of them along the open edge from one marked point to another, near the hem's height `at`
 * (stood clear of her shorts, a coat's can be moved a little up or down), and never another edge that comes by there, as her sleeve's cut does.
 */
function wholeHem(mesh: GarmentMesh, open: number[][], at: number): Set<number> {
  const next = new Map<number, number[]>();
  for (const [a, b] of open) for (const [i, j] of [[a, b], [b, a]]) next.set(i, [...(next.get(i) ?? []), j]);
  const found = new Set<number>();
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start) || mesh.verts[start].edge) continue;
    const run = [start];
    const ends = new Set<number>();
    let near = true;
    seen.add(start);
    for (const i of run) {
      if (Math.abs(mesh.verts[i].rest[1] - at) > 0.04) near = false;
      for (const j of next.get(i) ?? []) {
        if (mesh.verts[j].edge === 'hem') ends.add(j);
        else if (mesh.verts[j].edge) near = false;
        else if (!seen.has(j)) {
          seen.add(j);
          run.push(j);
        }
      }
    }
    if (near && ends.size > 1) for (const i of run) found.add(i);
  }
  return found;
}

const SKIRT_MIDDLE = 0.06; // m each side of her middle over which a skirt goes from one thigh to the other

/**
 * A coat's skirt: the cloth carried on down from the hem as she stands, flaring a little, so it reaches below her hips where her
 * body's triangles are her legs'. Each column keeps the skinning of the hem point it hangs from, blended towards her thigh's
 * further down (`skirtLeg`), so when she sits the front rides up over her lap rather than her thighs coming through it. The new
 * bottom edge is the hem now.
 */
function addSkirt(mesh: GarmentMesh, body: TopBody, p: TopCut): void {
  const { boneNames, bones } = body;
  const neck = bones.Neck;
  const open = openEdges(mesh);
  const hem = p.skirtWhole ? wholeHem(mesh, open, body.waist - p.hemDrop) : new Set<number>();
  const edges = open.filter((e) => e.every((i) => mesh.verts[i].edge === 'hem' || hem.has(i)));
  if (!edges.length) return;
  // The point each thigh carries most, for each side: its skin is as near as any to the thigh's alone. (Asked for 95% of one, her right had
  // none and her left just had: only the left half of a skirt went with her as she sat, and its hem had a step in it at her back.)
  const onThigh = (v: Pick<GarmentVert, 'weights'>, of = /UpLeg$/) => v.weights.reduce((s, [b, k]) => s + (of.test(boneNames[b]) ? k : 0), 0);
  const thigh = [/^LeftUpLeg$/, /^RightUpLeg$/].map((of) => {
    let most = 0;
    let at: GarmentVert | undefined;
    for (const v of body.verts) {
      const w = onThigh(v, of);
      if (w > most) [most, at] = [w, v];
    }
    return at;
  });
  const [left, right] = thigh;
  const rows = 3;
  const skirt = p.skirt ?? NaN;
  const columns = new Map<number, number[]>();
  const column = (i: number) => {
    const made = columns.get(i);
    if (made) return made;
    const v = mesh.verts[i];
    const dx = v.rest[0] - neck[0];
    const dz = v.rest[2] - neck[2];
    const r = Math.hypot(dx, dz) || 1;
    // Her left is +x as she stands. Across her middle one hands over to the other, or the hem steps there.
    const toLeft = smooth01((dx / SKIRT_MIDDLE + 1) / 2);
    // A sleeve's cuff hanging as low as the hem comes in here too, and it goes with her arm.
    const onArm = v.weights.reduce((s, [b, k]) => s + (/Arm|Hand/.test(boneNames[b]) ? k : 0), 0) > 0.5;
    const leg = !onArm && left && right && { skin: lerp(right.skin, left.skin, toLeft), weights: blendWeights(right.weights, left.weights, toLeft) };
    // Her thighs' part is brought up to the share, not added to what her body gives them there, which is more on her right than on her left.
    const has = onThigh(v);
    const all = leg ? onThigh(leg) : 0;
    const ids = [i];
    for (let k = 1; k <= rows; k++) {
      const t = k / rows;
      const flare = (p.skirtFlare ?? NaN) * t * t;
      const rest = [v.rest[0] + (dx / r) * flare, v.rest[1] - skirt * t, v.rest[2] + (dz / r) * flare];
      const want = (p.skirtLeg ?? NaN) * t;
      const share = leg && want > has && all > want ? (want - has) / (all - has) : 0;
      // (share is only ever something with a thigh to blend towards)
      const skin = share && leg ? lerp(v.skin, leg.skin, share) : v.skin;
      const weights = share && leg ? blendWeights(v.weights, leg.weights, share) : v.weights;
      mesh.verts.push({ ...v, bind: unskin(skin, rest), rest, skin, weights, edge: k === rows ? 'hem' : undefined, outside: undefined });
      ids.push(mesh.verts.length - 1);
    }
    columns.set(i, ids);
    return ids;
  };
  for (const [a, b] of edges) {
    const A = column(a);
    const B = column(b);
    for (let k = 0; k < rows; k++) mesh.tris.push([B[k], A[k], A[k + 1]], [B[k], A[k + 1], B[k + 1]]);
  }
  for (const i of columns.keys()) mesh.verts[i].edge = undefined;
}

/**
 * The placket made long enough to end `placketPastBust` below the bottom of her bust, its buttons spread evenly down it from the
 * top one: the bottom of her bust is the lowest 1 cm band, below its fullest point, where her front still stands more than halfway
 * out from her chest to that point (across the middle of either breast). A body without a bust keeps `placketLength`.
 */
function pastBust(mesh: GarmentMesh, body: TopBody, p: TopCut, neckField: (v: GarmentVert) => number): TopCut {
  const at = bustBottom(mesh, body, p, neckField);
  if (!at) return p;
  const placketLength = at.top - at.y + Number(p.placketPastBust); // (none counted as 0)
  const [first] = p.buttons;
  const last = p.buttons[p.buttons.length - 1];
  const stretch = (placketLength - (p.placketLength - last) - first) / (last - first);
  return { ...p, placketLength, buttons: p.buttons.map((d) => first + (d - first) * stretch) };
}

/**
 * A cardigan's buttons (#868): the first where its V ends done up, `veeToBust` below the bottom of her bust as measured, and the rest
 * spread evenly from it down to near the hem.
 */
function toBust(mesh: GarmentMesh, body: TopBody, p: TopCut, neckField: (v: GarmentVert) => number): TopCut {
  const at = bustBottom(mesh, body, p, neckField);
  if (!at) return p;
  const first = at.top - at.y + (p.veeToBust ?? NaN);
  const studs = p.studs ?? NaN;
  const gap = (p.placketLength - 0.03 - first) / (studs - 1);
  return { ...p, buttons: Array.from({ length: studs }, (_, i) => first + gap * i) };
}

/**
 * The bottom of her bust in the middle of her front, measured on her: `top`, the round neckline's height there, and `y`, the height
 * below her bust's fullest point where her front has come halfway back to her chest under it. Null on a body with no bust to measure.
 */
function bustBottom(mesh: GarmentMesh, body: TopBody, p: TopCut, neckField: (v: GarmentVert) => number): { top: number, y: number } | null {
  const neck = body.bones.Neck;
  const mid = middleOf(body);
  const bands = new Map<number, number>();
  for (const { rest: [x, y, z] } of body.verts) {
    const dx = Math.abs(x - mid(y));
    if (dx < 0.03 || dx > 0.09 || z < neck[2]) continue;
    const k = Math.round((neck[1] - y) * 100);
    bands.set(k, Math.max(bands.get(k) ?? -Infinity, z));
  }
  const near = [...bands.entries()].filter(([k]) => k >= 8 && k <= 20);
  const chest = [...bands.entries()].filter(([k]) => k >= 24 && k <= 30).map(([, z]) => z);
  if (!near.length || !chest.length) return null;
  const [tipBand, tip] = near.reduce((a, b) => (b[1] > a[1] ? b : a));
  const back = Math.min(...chest);
  if (tip - back < 0.03) return null;
  const bottom = Math.max(...[...bands.entries()].filter(([k, z]) => k >= tipBand && k <= 28 && z > (tip + back) / 2).map(([k]) => k));
  const top = neckTop(mesh, body, p, neckField);
  if (top === null) return null;
  return { top, y: neck[1] - bottom / 100 };
}

/** The round neckline's height at the middle of her front, found by rays from in front on the rounded shirt before it's cut. */
function neckTop(mesh: GarmentMesh, body: TopBody, p: TopCut, neckField: (v: GarmentVert) => number): number | null {
  const neck = body.bones.Neck;
  const mid = middleOf(body);
  const near = (v: GarmentVert) => Math.abs(v.rest[0] - mid(v.rest[1])) < 0.05 && v.rest[2] > neck[2] && v.rest[1] > neck[1] - 0.15;
  const front = { verts: mesh.verts, tris: mesh.tris.filter((t) => t.some((i) => near(mesh.verts[i]))) };
  const cast = rayCaster(front);
  for (let y = neck[1] + p.neckCap + 0.005; y > neck[1] - 0.1; y -= 0.001) {
    const h = cast([mid(y), y, neck[2] + 0.6], [0, 0, -1]);
    if (h && neckField(inTriangle(front, h.tri, h.bary)) <= 0) return y;
  }
  return null;
}

/**
 * The V of an open neck, worked out on the rounded shirt before it's cut: `top`, the round neckline's height at the middle of
 * her front; `bottom`, just above the first button done up; `halfWidth(y)`, how far either side of the middle it reaches at a
 * height; `field`, above 0 inside the V (only on her front, so her back is never cut by it).
 */
function openNeck(mesh: GarmentMesh, body: TopBody, p: TopCut, neckField: (v: GarmentVert) => number): Vee | null {
  const neck = body.bones.Neck;
  const mid = middleOf(body);
  const top = neckTop(mesh, body, p, neckField);
  if (top === null) return null;
  const open = Math.min(p.open, p.buttons.length);
  const bottom = top - (open === p.buttons.length ? p.placketLength - 0.004 : p.buttons[open] - p.veeStop);
  const width = p.veeWidths[Math.min(open, p.veeWidths.length - 1)];
  const bow = p.veeBows[Math.min(open, p.veeBows.length - 1)];
  // Below its point the field carries on falling as a straight V would, so nothing there sits on the edge of being cut.
  const closing = (y: number) => (y <= bottom ? (width * (y - bottom)) / (top - bottom) : width * ((y - bottom) / (top - bottom)) ** bow);
  // An overshirt worn open: nearly together at the collar (`veeNeck`), falling open over `veeDrop` to `veeFloor` either side of her
  // middle, and staying that far apart all the way down to the hem rather than meeting at the bottom.
  const { veeNeck, veeFloor } = p;
  const veeDrop = p.veeDrop ?? NaN;
  const hanging = (neckAt: number, floor: number) => (y: number) => neckAt + (floor - neckAt) * smooth01((top - y) / veeDrop);
  const halfWidth = veeFloor ? (veeNeck != null ? hanging(veeNeck, veeFloor) : (y: number) => Math.max(veeFloor, closing(y))) : closing;
  const field = (v: { rest: V3 }) => Math.min(halfWidth(v.rest[1]) - Math.abs(v.rest[0] - mid(v.rest[1])), v.rest[2] - neck[2] - 0.03);
  const front = (v: { rest: V3 }) => v.rest[2] - neck[2]; // her front, not her back (deep between her breasts she is less than 3 cm in front of her neck)
  const end = top - p.placketLength; // the bottom of the placket, below which the shirt is closed
  return { top, bottom, halfWidth, field, mid, front, end };
}

// The logo's embroidery threads, all coloured; the one that stands out most from the shirt is used.
export const LOGO_THREADS = ['#22335e', '#1e4a33', '#7a1f2b', '#d1a93a']; // navy, bottle green, burgundy, gold

/** The logo's thread for a shirt of colour `[r, g, b]` (0 to 1, as displayed): the one furthest from it, weighted as the eye is. */
export function logoThread([r, g, b]: number[]): string {
  const rgb = (hex: string) => [0, 2, 4].map((k) => parseInt(hex.slice(1 + k, 3 + k), 16) / 255);
  const far = (hex: string) => {
    const [R, G, B] = rgb(hex);
    return 2 * (R - r) ** 2 + 4 * (G - g) ** 2 + 3 * (B - b) ** 2;
  };
  return LOGO_THREADS.reduce((a, c) => (far(c) > far(a) ? c : a));
}

/**
 * Below the bust the shirt falls towards the waist rather than following her in under it. Worked out in the rest frame (her
 * front is +z) and carried back to the bind frame through each point's skin.
 */
function hang(mesh: GarmentMesh, body: TopBody, p: TopCut, F: Pick<TopFields, 'hemField'>): void {
  // A drawn bust is hung over by the body her tops are cut from (bustPatch.js, coverBust): hung again here, the cloth stood out in a
  // skirt below it (#1143).
  if (body.covered) return;
  const { bones, boneNames } = body;
  const neck = bones.Neck;
  const mid = middleOf(body);
  const torso = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (/Spine|Hips/.test(boneNames[b]) ? w : 0), 0);
  const step = 0.02;
  const front = new Map<number, { z: number, y: number }>(); // bin across her from her middle -> the furthest-forward point of her chest in it
  for (const v of mesh.verts) {
    const r = v.rest;
    if (torso(v) < 0.6 || r[2] <= neck[2] || r[1] > neck[1] - 0.06 || r[1] < neck[1] - 0.3 || Math.abs(r[0] - mid(r[1])) > 0.14) continue;
    const k = Math.round((r[0] - mid(r[1])) / step);
    const f = front.get(k);
    if (!f || r[2] > f.z) front.set(k, { z: r[2], y: r[1] });
  }
  const ledge = (x: number, y: number) => {
    const k = Math.round((x - mid(y)) / step);
    let best: { z: number, y: number } | null = null;
    for (let d = -p.hangReach; d <= p.hangReach; d++) {
      const f = front.get(k + d);
      if (f && (!best || f.z > best.z)) best = f;
    }
    return best;
  };
  for (const v of mesh.verts) {
    const r = v.rest;
    if (torso(v) < 0.6 || r[2] <= neck[2]) continue;
    const f = ledge(r[0], r[1]);
    if (!f || r[1] >= f.y) continue;
    // Easing back into the tuck at the waist, or into a ribbed hem.
    const toHem = p.tucked ? 0 : 0.012 * smooth01((F.hemField(v) + p.hemBand) / Math.max(p.hemBand, 1e-3));
    const want = f.z - p.hangSlope * (f.y - r[1]) - toHem;
    if (r[2] >= want) continue;
    // Not at her sides, which are already upright.
    const sides = 1 - smooth01((Math.abs(r[0] - mid(r[1])) - 0.09) / 0.05);
    const tuck = p.tucked ? smooth01((v.rest[1] - (body.waist + 0.01)) / 0.06) : 1;
    const dz = Math.min(p.hangMax, want - r[2]) * sides * tuck;
    if (dz > 0) v.bind = add(v.bind, unskinDir(v.skin, [0, 0, dz]));
  }
}

/**
 * The placket: a strip down the middle of her front from the neck, standing a little proud of the shirt, its edges turned down
 * to the shirt, stitching drawn on it (`uv`: across 0 to 1, down 0 to 1) and its buttons. With the top `p.open` buttons undone
 * (`vee`, from buildTop) it splits above the first one done up: its two halves lie along the edges of the V, the undone buttons
 * on her left half and their buttonholes on her right. Laid out as she stands on the finished shirt, then carried back to the
 * stored pose through the skin of the shirt where each point lies.
 */
function buildPlacket(mesh: GarmentMesh, body: TopBody, p: TopCut, vee: Vee | null): Placket | null {
  const neck = body.bones.Neck;
  const X = middleOf(body); // her front's middle at a height: the placket follows it down her, not a straight line from her neck
  const w = p.placketWidth;
  // Only the front of her chest can be hit; the rest is skipped for speed.
  const reach = Math.max(0.3, p.placketLength + 0.05);
  // A cardigan's wide bands, worn open, lie further out still (#868).
  const wide = 0.07 + (vee ? Math.max(0, vee.halfWidth(vee.top)) : 0) + (p.closedWidth ? Math.max(p.veeFloor ?? 0, w / 2) : 0);
  // Her sides too: a wide open front's edges come round towards them at the waist.
  const near = (v: GarmentVert) => Math.abs(v.rest[0] - X(v.rest[1])) < wide && v.rest[2] > neck[2] - (vee ? 0.08 : 0) && v.rest[1] > neck[1] - reach;
  const front = { verts: mesh.verts, tris: mesh.tris.filter((t) => t.some((i) => near(mesh.verts[i]))) };
  const cast = rayCaster(front); // many rays down her front, at the same cloth
  const hitAt = (x: number, y: number) => {
    // A hair off her middle: split down it, a ray exactly there can fall between the triangles either side.
    const h = cast([x + 1e-6, y, neck[2] + 0.6], [0, 0, -1]);
    const v = h && inTriangle(front, h.tri, h.bary);
    // Only cloth facing forward or to her sides: at the V's edge a ray could go through the opening on to the back of the shirt,
    // and the half-plackets' rows were laid there, a strip through her (at the top of the V, through her throat, showing at her
    // collarbone; #1497). A miss steps out and down to the front instead.
    return v && norm(applySkinDir(v.skin, v.normal))[2] > -0.7 ? v : null;
  };
  // Where the neckline is at the middle of her front (or at the top of the V): walk down until a ray from in front hits.
  const found = vee ? vee.top : frontTop(hitAt, X, neck[1] + p.neckCap + 0.005, neck[1] - 0.1);
  if (found === null) return null;
  const top = found - 0.0003; // right up to where the shirt meets her neck
  if (p.placketToHem != null) {
    // A coat's flap runs from here to just above its hem, its studs spread down it from the first done up (at the V's point).
    const placketLength = top - (body.waist - p.hemDrop - (p.skirt ?? 0)) - p.placketToHem;
    const studs = p.studs ?? NaN;
    const allOpen = vee && p.open >= studs;
    const open = vee && !allOpen ? Math.min(p.open, studs - 1) : 0;
    const first = vee && !allOpen ? top - vee.bottom + p.veeStop : p.buttons[0];
    const below = (placketLength - 0.03 - first) / Math.max(1, studs - 1 - open);
    const above = open ? (first - p.buttons[0]) / open : 0;
    const start = p.buttons[0];
    const buttons = Array.from({ length: studs }, (_, i) => (i < open ? start + above * i : first + below * (i - open)));
    p = { ...p, placketLength, buttons };
  }
  // How far either side of the middle the V's edge is. A coat stands so far off her that pushing it out widens the V it was cut
  // with, so its edge is found on the finished coat (`veeMeasured`); the polo's barely moves and keeps the V it was cut to.
  const edgeCache = new Map<string, number>();
  // Each side on its own: her body isn't quite symmetrical, and a wide V shows it.
  const measured = (v: Vee, y: number, side: number) => {
    const k = `${Math.round(y * 1e4)},${side}`;
    let edge = edgeCache.get(k);
    if (edge === undefined) {
      let d = Math.max(0, v.halfWidth(y));
      while (d < 0.2 && !hitAt(X(y) + side * d, y)) d += 0.0005;
      edge = d + 0.001;
      edgeCache.set(k, edge);
    }
    return edge;
  };
  const split = (y: number, side = 1) => (!vee ? 0 : p.veeMeasured && vee.halfWidth(y) > 0 ? measured(vee, y, side) : Math.max(0, vee.halfWidth(y)));
  const restNormal = (v: GarmentVert) => norm(applySkinDir(v.skin, v.normal));
  // A row across the strip at height y from xL to xR: the shirt under it, and how far forward the strip lies (flat across, so
  // it bridges any dip in the shirt).
  const rowAt = (y: number, xL: number, xR: number, n: number, follow = false) => {
    const xAt = (k: number) => (n === 1 ? xL : xL + ((xR - xL) * k) / (n - 1));
    const under: GarmentVert[] = [];
    for (let k = 0; k < n; k++) {
      const x = xAt(k);
      // At the V's edge or the very top a ray can just miss the shirt: step out, then down, a little until it hits (the point
      // stays where it is; only what's under it is looked for further off).
      let v: GarmentVert | null = null;
      for (let down = 0; !v && down <= 0.012; down += 0.001) {
        for (let out = 0; !v && out < 0.006; out += 0.001) v = hitAt(x + Math.sign(x - X(y)) * out, y - down);
      }
      if (!v) return null;
      under.push(v);
    }
    const z = Math.max(...under.map((v) => v.rest[2])) + p.placketLift;
    return { under, z, zs: under.map((v) => (follow ? v.rest[2] + p.placketLift : z)), xs: under.map((_, k) => xAt(k)) };
  };

  const verts: GarmentVert[] = [];
  const tris: number[][] = [];
  const uv: number[] = [];
  const put = (v: GarmentVert, rest: V3, u: number, d: number) => {
    verts.push({ ...v, bind: unskin(v.skin, rest), rest, normal: v.normal });
    uv.push(u, d / p.placketLength);
    return verts.length - 1;
  };
  // One strip: rows from y0 down to y1, its edges at `edges(y)` ([xL, xR]), its u from u0 to u1; `caps` says which ends get a
  // turned-down end ('top', 'bottom').
  const strip = (y0: number, y1: number, edges: (y: number) => number[], u0: number, u1: number, n: number, caps: string[], follow = false) => {
    const count = Math.max(2, Math.ceil((y0 - y1) / 0.0075));
    const face: number[][] = [];
    const foot: number[][] = [];
    for (let r = 0; r <= count; r++) {
      const y = y0 - ((y0 - y1) * r) / count;
      const [xL, xR] = edges(y);
      const row = rowAt(y, xL, xR, n, follow);
      if (!row) return false;
      const d = top - y;
      face.push(row.under.map((v, k) => put(v, [row.xs[k], y, row.zs[k]], u0 + ((u1 - u0) * k) / (n - 1), d)));
      // Following the cloth, the sides come straight down under the face: down to where a ray first met the cloth (stepped out and
      // down off the V's edge), they stood as flaps in the bottom of an open V (#1497).
      const footAt = (k: number) => (follow ? [row.xs[k], y, row.zs[k] - p.placketLift + 0.0004] : add(row.under[k].rest, scale(restNormal(row.under[k]), 0.0004)));
      foot.push([0, n - 1].map((k) => put(row.under[k], footAt(k), k ? u1 : u0, d)));
    }
    for (let r = 0; r < count; r++) {
      for (let k = 0; k < n - 1; k++) {
        const [a, b, c, d] = [face[r][k], face[r][k + 1], face[r + 1][k], face[r + 1][k + 1]];
        tris.push([a, c, b], [b, c, d]);
      }
      // The two long sides, down to the shirt.
      tris.push([foot[r][0], foot[r + 1][0], face[r][0]], [face[r][0], foot[r + 1][0], face[r + 1][0]]);
      tris.push([face[r][n - 1], face[r + 1][n - 1], foot[r][1]], [foot[r][1], face[r + 1][n - 1], foot[r + 1][1]]);
    }
    if (caps.includes('bottom')) tris.push([face[count][0], foot[count][0], face[count][n - 1]], [face[count][n - 1], foot[count][0], foot[count][1]]);
    if (caps.includes('top')) tris.push([face[0][0], face[0][n - 1], foot[0][0]], [face[0][n - 1], foot[0][1], foot[0][0]]);
    return true;
  };
  const bottom = top - p.placketLength;
  const vBottom = vee ? vee.bottom : top;
  // All undone, the halves run to the bottom of the placket, each with its own end.
  const closed = !(vee && p.open >= p.buttons.length) && vBottom - bottom > 0.008;
  // A cardigan's bands overlap below its V, so the strip there is one band wide (`closedWidth`) and every piece has its own ends (#868).
  const cw = p.closedWidth ?? w;
  const narrow = cw < w;
  const halfCaps = closed && !narrow ? ['top'] : ['top', 'bottom'];
  // Each half lies on the cloth under it, not flat across at the highest of it: where her skin shows in the V, the fronts slope
  // down round her bust into the opening, and a flat half stood a centimetre off them on its inner side, a second edge from
  // three-quarter (#1497). A layer's halves, over what she has on under it, stay flat.
  // A cardigan's 3 cm bands follow it too (`bandsFollow`, #868): flat across at the highest of a curve as wide, they stood a centimetre
  // off it at the sides of her bust and came out through a jumper over it.
  const half = !!vee && (p.inset !== false || !!p.bandsFollow);
  const ok =
    // Below a cardigan's V its overlapped band lies on it too: flat across, it stood off her belly as a tab.
    (!closed || strip(vBottom, bottom, (y) => [X(y) - cw / 2, X(y) + cw / 2], 0, 1, 5, vee && !narrow ? ['bottom'] : ['top', 'bottom'], !!p.bandsFollow)) &&
    (!vee ||
      (strip(top, closed ? vBottom : bottom, (y) => [X(y) + split(y), X(y) + split(y) + w / 2], 0.5, 1, 3, halfCaps, half) &&
        strip(top, closed ? vBottom : bottom, (y) => [X(y) - split(y, -1) - w / 2, X(y) - split(y, -1)], 0, 0.5, 3, halfCaps, half)));
  if (!ok) return null;

  // The buttons, and for the undone ones the buttonhole on the other half. Those on the strip lie on it (`on`, onCloth).
  const strips = { verts, tris };
  const buttons: LayBase[] = [];
  const slits: LayBase[] = [];
  p.buttons.forEach((d0, i) => {
    const undone = vee && i < p.open;
    if (d0 < 0) {
      // On the collar's stand, which stands straight up from the shirt's top edge here (collar.js): just off the shirt's face.
      // Undone, it stays at the height it has done up, on its own half's end of the stand, with its buttonhole on the other
      // (or, with no shirt under that end, down on its half of the placket as before).
      const on = (x: number): LayBase | null => {
        const at = rowAt(top, x, x, 1);
        return at && { centre: [x, top - d0, at.under[0].rest[2] - 0.0005 - (p.topButtonSink ?? 0)], normal: norm([0, 0.35, 1]), anchor: at.under[0] };
      };
      // Under a loosened tie the undone one and its buttonhole are hidden by the tie's loop round her neck, so there are none.
      if (undone && p.tieOver) return;
      const b = undone ? on(X(top) + split(top) + w / 4) : on(X(top));
      if (b || !undone) {
        if (b) buttons.push(b);
        const h = undone && on(X(top) - split(top, -1) - w / 4);
        if (h) slits.push(h);
        return;
      }
    }
    const d = undone ? Math.max(d0, p.topButtonOpen) : d0;
    const y = top - d;
    const open = undone && (y > vBottom || !closed);
    // On the strip's own face (which bridges the shirt's dips), not on the shirt under it.
    const at = (x: number, [xL, xR, n]: number[]): LayBase | null => {
      const face = rowAt(y, xL, xR, n);
      const under = rowAt(y, x, x, 1);
      return face && under && { centre: [x, y, face.z], normal: restNormal(under.under[0]), anchor: under.under[0], on: strips };
    };
    const x0 = X(y);
    const b = open ? at(x0 + split(y) + w / 4, [x0 + split(y), x0 + split(y) + w / 2, 3]) : at(x0, [x0 - cw / 2, x0 + cw / 2, 5]);
    if (b) buttons.push(b);
    const h = open && at(x0 - split(y, -1) - w / 4, [x0 - split(y) - w / 2, x0 - split(y), 3]);
    if (h) slits.push(h);
  });
  return { verts, tris, uv, buttons, slits, top };
}

/**
 * The logo's patch: a small grid laid on the finished shirt on her left chest (rays from in front, as she stands), lifted a hair
 * off it and carried back to the stored pose through the shirt's skin where each point lies. `uv` maps the drawing on to it.
 */
function buildLogo(mesh: GarmentMesh, body: TopBody, logo: LogoCut, top: number): Patch | null {
  const neck = body.bones.Neck;
  const { across, down, width, height, lift } = logo;
  const cy = top - down;
  const cx = middleOf(body)(cy) + across; // her left is +x as she stands
  const near = (v: GarmentVert) => Math.abs(v.rest[0] - cx) < 0.05 && v.rest[2] > neck[2] && Math.abs(v.rest[1] - cy) < 0.05;
  const front = { verts: mesh.verts, tris: mesh.tris.filter((t) => t.some((i) => near(mesh.verts[i]))) };
  const n = logo.grid ?? 5; // points a side: a long name wants more, to follow her shape under it
  const verts: GarmentVert[] = [];
  const uv: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = cx - width / 2 + (width * c) / (n - 1);
      const y = cy + height / 2 - (height * r) / (n - 1);
      const h = rayHit(front, [x, y, neck[2] + 0.6], [0, 0, -1]);
      if (!h) return null;
      const v = inTriangle(front, h.tri, h.bary);
      const rest = add(v.rest, scale(norm(applySkinDir(v.skin, v.normal)), lift));
      verts.push({ ...v, bind: unskin(v.skin, rest), rest });
      uv.push(c / (n - 1), 1 - r / (n - 1));
    }
  }
  const tris = [];
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const a = r * n + c;
      tris.push([a, a + n, a + 1], [a + 1, a + n, a + n + 1]);
    }
  }
  return { verts, tris, uv };
}

/**
 * Walks down the middle of her front until a ray from in front hits the shirt, then narrows it down to a tenth of a millimetre:
 * the top of the shirt there, where it meets her neck.
 */
function frontTop(hitAt: (x: number, y: number) => unknown, X: (y: number) => number, from: number, to: number): number | null {
  for (let y = from; y > to; y -= 0.001) {
    if (!hitAt(X(y), y)) continue;
    let [lo, hi] = [y, y + 0.001]; // lo hits, hi doesn't
    while (hi - lo > 0.0001) {
      const mid = (lo + hi) / 2;
      if (hitAt(X(mid), mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  return null;
}

/**
 * A button or a buttonhole laid on the cloth it sits on (`b.on`, a { verts, tris } of the placket or the sleeve). `make(centre,
 * normal)` builds its shape (buttonShape, slitShape) facing the way the cloth's face under its middle does, and `lay(points)`
 * carries each of the shape's points down on to the cloth straight under it, at its own height off it, with the skin and weights
 * of that spot: so its whole underside sits on the cloth and bends and moves as the cloth does. Facing the shirt under it (or
 * her body), a flat button stood a few millimetres clear of the placket or cuff on one side. Without cloth under it (on the
 * collar's stand) it keeps `b.anchor`'s skin, as before. `lay` returns { bind, weights, rest } for each point (`rest` as she stands).
 */
export function layOnCloth<S extends LaidShape>(
  b: LayBase,
  make: (centre: V3, normal: V3) => S,
  lift = 0.0003,
  { flat = false }: { flat?: boolean } = {},
): { shape: S, lay: (points: V3[]) => LaidPoint[] } {
  const on = b.on;
  const down = (from: V3, n: V3) => {
    if (!on) return null; // no cloth under it
    const hit = rayHit(on, add(from, scale(n, 0.01)), scale(n, -1));
    if (!hit) return null;
    const [p0, p1, p2] = hit.tri.map((i) => on.verts[i].rest);
    const v = inTriangle(on, hit.tri, hit.bary);
    // `flat`: on the face the ray met rather than where her blended skin carries that spot (a few tenths of a millimetre off it where
    // her bones change across a large face, as at her hips: dungarees' buttons, #870).
    if (flat) v.rest = add(from, scale(n, 0.01 - hit.t));
    return { v, face: norm(cross(sub(p1, p0), sub(p2, p0))) };
  };
  const mid = down(b.centre, b.normal);
  if (!mid) {
    return { shape: make(b.centre, b.normal), lay: (points: V3[]) => points.map((pt) => ({ bind: unskin(b.anchor.skin, pt), weights: b.anchor.weights, skin: b.anchor.skin })) };
  }
  const normal = dot(mid.face, b.normal) < 0 ? scale(mid.face, -1) : mid.face;
  const centre = add(mid.v.rest, scale(normal, lift));
  const lay = (points: V3[]) =>
    points.map((pt) => {
      const h = dot(sub(pt, centre), normal);
      const under = down(sub(pt, scale(normal, h)), normal)?.v;
      // A point past the cloth's edge (a rim over a turned-down side) keeps the skin of the cloth under its middle.
      const at = under ?? mid.v;
      const rest = under ? add(under.rest, scale(normal, h + lift)) : pt;
      return { bind: unskin(at.skin, rest), weights: at.weights, rest, skin: at.skin };
    });
  return { shape: make(centre, normal), lay };
}

/**
 * A buttonhole: a thin dark slit up and down the placket, standing just off it. Rest-frame points and triangles at `centre`,
 * facing `normal`.
 */
export function slitShape(centre: V3, normal: V3, length = 0.009, width = 0.0016): LaidShape {
  const n = norm(normal);
  const across = norm(cross([0, 1, 0], n));
  const along = cross(n, across);
  const c = add(centre, scale(n, 0.0003));
  const corner = (a: number, b: number) => add(c, add(scale(across, (a * width) / 2), scale(along, (b * length) / 2)));
  return { points: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], tris: [[0, 1, 2], [0, 2, 3]] };
}

/** At each point of a mesh (rest frame), the faces within `reach` of it summed by area, as a unit direction out of it. */
function areaNormalsNear(mesh: GarmentMesh, reach: number): V3[] {
  const faces = mesh.tris.map((t) => {
    const [a, b, c] = t.map((i) => mesh.verts[i].rest);
    return { centre: scale(add(add(a, b), c), 1 / 3), n: cross(sub(b, a), sub(c, a)) }; // twice the area, along the face's normal
  });
  // Only the faces in the cells round each point are tried, in the order of the whole list, so the sums come out as they did when
  // every face was tried against every point (a second each for a polo open all the way, #872).
  const cell = (q: V3) => q.map((x) => Math.floor(x / reach));
  const grid = new Map<string, number[]>();
  faces.forEach((f, k) => {
    const key = cell(f.centre).join();
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push(k);
  });
  return mesh.verts.map((v) => {
    const [cx, cy, cz] = cell(v.rest);
    const near: number[] = [];
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) near.push(...(grid.get(`${x},${y},${z}`) ?? []));
    near.sort((a, b) => a - b);
    let sum = [0, 0, 0];
    for (const k of near) if (Math.hypot(...sub(faces[k].centre, v.rest)) < reach) sum = add(sum, faces[k].n);
    return norm(sum);
  });
}

/**
 * Her skin inside the V of an open neck, as a patch of her own (flat-shaded) triangles cut to the V and lifted a hair off her,
 * because the body's paint can't follow a V across its coarse triangles. `vee` comes from buildTop.
 * Only the points it draws are kept: the cuts leave two in three to four in five behind, sent to the GPU for nothing (#1858).
 */
export function buildInset(body: TopBody, vee: Vee, p: TopCut = POLO): GarmentMesh & { shade?: number[] } {
  return compact(insetPatch(body, vee, p));
}

/** buildInset before it is compacted, with the points its cuts left behind, to test that compacting moves nothing. */
export function insetPatch(body: TopBody, vee: Vee, p: TopCut = POLO): GarmentMesh & { shade?: number[] } {
  const { verts, index } = body;
  const X = middleOf(body); // her front's middle, which the V is cut either side of
  // Where her skin goes: the V, carried on under the cloth past its edges and down her middle below its point (#1726).
  const strip = (v: { rest: V3 }) => Math.min(p.insetStrip - Math.abs(v.rest[0] - X(v.rest[1])), v.rest[1] - (vee.end - p.insetPast), vee.top - 0.03 - v.rest[1], vee.front(v));
  // Not at the neckline: there the cloth's round neck curls away from her up to the collar, so past the V's top corners she has none
  // over her: the reach closes in over 2 cm to nothing in its top centimetre.
  // Below the V's point, only down her middle (`strip`): the V's own field runs on falling far below a deep one's point.
  const past = (v: { rest: V3 }) => Math.min(vee.field(v) + p.insetReach * smooth01((vee.top - v.rest[1] - 0.01) / 0.02), v.rest[1] - vee.bottom + p.insetReach);
  const reach = (v: { rest: V3 }) => Math.max(past(v), strip(v));
  const ids = new Map<number, number>();
  const mesh: GarmentMesh = { verts: [], tris: [] };
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    // Generous: the V's point can lie inside a triangle, and a big one can span its narrow bottom with every corner outside it
    // (left out, her body under it showed there in the shirt's colour, #1497), so its edges' middles and its centre are tried too.
    const [ra, rb, rc] = tri.map((i) => verts[i].rest);
    const probes = [ra, rb, rc, lerp(ra, rb, 0.5), lerp(rb, rc, 0.5), lerp(rc, ra, 0.5), scale(add(add(ra, rb), rc), 1 / 3)];
    if (!probes.some((r) => reach({ rest: r }) > -0.03)) continue;
    // Only her outside: the model has a second shell inside her throat, facing in, which the V's top reaches now it is centred.
    // Lower down, her bust's faces turned down and in towards her cleavage are kept: left out, her body under them, painted the
    // shirt's colour, showed in the bottom of the V (#1497).
    const [a, b, c] = tri.map((i) => verts[i].rest);
    if (cross(sub(b, a), sub(c, a))[2] <= 0 && Math.max(a[1], b[1], c[1]) > vee.top - 0.04) continue;
    mesh.tris.push(
      tri.map((i) => {
        let at = ids.get(i);
        if (at === undefined) {
          at = mesh.verts.length;
          ids.set(i, at);
          mesh.verts.push({ ...verts[i], from: [[i, 1]] }); // which of her points it is, so it shakes as she does (#1687)
        }
        return at;
      }),
    );
  }
  // Split flat (each triangle into four in its own plane, so it still matches her facets) and down her middle, so the cut can
  // follow the V to its point: her chest's triangles are 5 cm across, and cut whole they stopped the patch well short of it.
  let patch: GarmentMesh & { shade?: number[] } = subdivide(mesh, 0);
  patch = cut(patch, (v) => v.rest[0] - X(v.rest[1]), 'middle', { keep: 'split' });
  // And either side of it, so the shadow down her cleavage stays narrow.
  for (const side of [-1, 1]) patch = cut(patch, (v) => v.rest[0] - X(v.rest[1]) - side * p.cleavageWidth, 'middle', { keep: 'split' });
  patch = cut(patch, (v) => -reach(v), 'vee');
  patch = cut(patch, (v) => v.rest[1] - (vee.top + 0.01), 'vee');
  // Lifted a hair off her along her surface's way out, averaged over the faces within `liftReach` of each point (by area): the same
  // for points in the same place, so the faces stay joined, and turning slowly across her, so the cuts' thin pieces move as one.
  // Along the faces at each corner alone, a piece across one of her creases had its corners pushed apart and turned over (#1134).
  const lift = areaNormalsNear(patch, 0.015);
  patch.verts.forEach((v, i) => {
    // Half as far under the cloth beside the V's top, where a fully open polo hugs her: on a smaller bust it came level with the cloth (#2302).
    const under = smooth01((-vee.field(v) - 0.001) / 0.001) * smooth01((v.rest[1] - vee.top + 0.06) / 0.02);
    // And let in 1 mm further out past its edge: there the cloth lies on a smaller bust, and her skin stood in front of it (#2302).
    const past = smooth01((-vee.field(v) - 0.006) / 0.01) * smooth01((v.rest[1] - vee.top + 0.08) / 0.02) * smooth01((vee.top - v.rest[1] - 0.015) / 0.01);
    v.rest = add(v.rest, scale(lift[i], 0.0008 * (1 - 0.5 * under) - 0.002 * past));
    v.bind = unskin(v.skin, v.rest);
  });
  // A piece under two millimetres across that is turned over all the same faces out as her skin round it does (#2302): it is drawn on both
  // sides, so only its light was wrong.
  patch.tris = patch.tris.map((t) => {
    const [a, b, c] = t.map((i) => patch.verts[i].rest);
    const n = cross(sub(b, a), sub(c, a));
    const longest = Math.max(...[[a, b], [b, c], [c, a]].map(([u, w]) => Math.hypot(...sub(u, w))));
    if (Math.hypot(...n) > 0.002 * longest) return t;
    const skin = t.map((i) => applySkinDir(patch.verts[i].skin, patch.verts[i].normal)).reduce((s, x) => add(s, x));
    return dot(n, skin) < 0 ? [t[0], t[2], t[1]] : t;
  });
  // Her cleavage, drawn on: her body is a few flat faces there with no dip of its own to show. A soft shadow down her middle,
  // fading in from a little above the fullest part of her bust (the furthest-forward point of her chest either side).
  let apex: V3 | null = null;
  const tips: Record<number, V3 | undefined> = {}; // each breast's fullest point, by side
  for (const v of verts) {
    const r = v.rest;
    const dx = Math.abs(r[0] - X(r[1]));
    if (!(dx > 0.04 && dx < 0.12 && r[1] < vee.top && r[1] > vee.top - 0.25)) continue;
    if (!apex || r[2] > apex[2]) apex = r;
    const side = Math.sign(r[0] - X(r[1]));
    const tip = tips[side];
    if (!tip || r[2] > tip[2]) tips[side] = r;
  }
  const from = apex ? apex[1] + 0.09 : -Infinity;
  // And ended at the bottom of her bust: the lowest of her front near either breast's middle still standing well forward, so the
  // shadow doesn't run on down her front below it (#1143).
  let bottom = -Infinity;
  if (apex) {
    bottom = apex[1];
    for (const v of verts) {
      const r = v.rest;
      const dx = Math.abs(r[0] - X(r[1]));
      if (dx > 0.03 && dx < 0.12 && r[1] < apex[1] && r[2] > apex[2] - p.bustDepth) bottom = Math.min(bottom, r[1]);
    }
  }
  // Rounded: darker with distance from her fullest point on that side, below a little above it (her upper chest stays light).
  const round = (r: V3) => {
    const tip = tips[Math.sign(r[0] - X(r[1]))] ?? apex;
    if (!tip || !p.bustRound) return 1;
    const d = Math.hypot(r[0] - tip[0], r[1] - tip[1]);
    return 1 - p.bustRound * smooth01((d - 0.015) / p.bustRadius) * smooth01((tip[1] + 0.05 - r[1]) / 0.04);
  };
  patch.shade = patch.verts.map((v) => {
    const across = v.rest[0] - X(v.rest[1]);
    const cleft = 1 - (1 - cleavageShade(across, from - v.rest[1], { strength: p.cleavage, width: p.cleavageWidth, fade: 0.04 })) * smooth01((v.rest[1] - bottom) / 0.02);
    return cleft * round(v.rest) * (1 - p.veeShadow * (1 - smooth01(vee.field(v) / 0.008))) * (1 - p.insetUnder * smooth01(-(vee.halfWidth(v.rest[1]) - Math.abs(v.rest[0] - vee.mid(v.rest[1]))) / 0.012));
  });
  return patch;
}

/**
 * A button as a turned profile (radius, height) round an axis: a raised rim, a dished face with four holes, and a bevel
 * underneath. Returns rest-frame points and triangles for one button at `centre`, facing `normal`, with `holes` (triangles for
 * the four dark holes, drawn separately).
 */
export function buttonShape(centre: V3, normal: V3, radius: number, segments = 18): { points: V3[], tris: number[][], holes: V3[], holeTris: number[][] } {
  const n = norm(normal);
  const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(up, n));
  const w = cross(n, u);
  const at = (r: number, h: number, a: number) => add(add(centre, scale(n, h)), add(scale(u, r * Math.cos(a)), scale(w, r * Math.sin(a))));
  // The profile from the middle out and down: dish, rim, outer edge, underside.
  const R = radius;
  const profile = [
    [0, 0.0016],
    [0.45 * R, 0.0017],
    [0.72 * R, 0.0022],
    [0.86 * R, 0.0026],
    [0.97 * R, 0.0022],
    [R, 0.0012],
    [0.92 * R, 0],
  ];
  const points = [];
  const tris = [];
  for (let s = 0; s < segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    for (const [r, h] of profile) points.push(at(r, h, a));
  }
  const P = profile.length;
  for (let s = 0; s < segments; s++) {
    const s2 = (s + 1) % segments;
    for (let k = 0; k < P - 1; k++) {
      const a = s * P + k;
      const b = s * P + k + 1;
      const c = s2 * P + k;
      const d = s2 * P + k + 1;
      tris.push([a, b, c], [b, d, c]);
    }
  }
  // Four holes, as small dark discs just above the dish.
  const holes = [];
  const holeTris = [];
  for (let q = 0; q < 4; q++) {
    const a = Math.PI / 4 + (q * Math.PI) / 2;
    const c = add(centre, add(scale(n, 0.00175), add(scale(u, 0.3 * R * Math.cos(a)), scale(w, 0.3 * R * Math.sin(a)))));
    const base = holes.length;
    holes.push(c);
    for (let s = 0; s < 6; s++) {
      const b = (s / 6) * Math.PI * 2;
      holes.push(add(c, add(scale(u, 0.12 * R * Math.cos(b)), scale(w, 0.12 * R * Math.sin(b)))));
    }
    for (let s = 0; s < 6; s++) holeTris.push([base, base + 1 + s, base + 1 + ((s + 1) % 6)]);
  }
  return { points, tris, holes, holeTris };
}
