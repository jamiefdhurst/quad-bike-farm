import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { insideOf } from './facing.ts';
import { buildTop, buildInset, buttonShape, slitShape, layOnCloth, poloFields, tuckSleeves, hiddenUnder, logoThread, POLO, JUMPER, JUMPER_PUSHED, COAT, WATERPROOF, WORK_JACKET, FLEECE, SOFTSHELL, PLAID, PLAID_OVER, PLAID_OPEN, OVER_POLO, SHIRT, SHIRT_OVER, SHIRT_ROLLED, SHIRT_ROLLED_OVER, GILET, GILET_OVER_JUMPER, BOILER, cardiganCut, JUMPER_OVER_CARDIGAN, JUMPER_PUSHED_OVER_CARDIGAN, COAT_OVER_CARDIGAN, COAT_OVER_GILET, RIBS, RUGBY, frontMiddle } from './polo.ts';
import { buildTie } from './tie.ts';
import type { Tie } from './tie.ts';
import { shirtButtonsUndone } from './outfits.ts';
import { buildCropTop } from './crop.ts';
import { buildShorts, SHORTS, BOTTOM_CUTS, DUNGAREES } from './shorts.ts';
import { bottomsOf, feetOf, BOTTOM_COLOURS, TRAINER_COLOUR } from './bottoms.ts';
import { buildDungarees, DUNGAREE_PARTS } from './dungarees.ts';
import type { BuiltDungarees } from './dungarees.ts';
import type { DungareesCut } from './shorts.ts';
import { bottomsMaterial, trackBend } from './bottomsLook.ts';
import type { BottomsOptions, LegsRig } from './bottomsLook.ts';
import type { CollarMesh, CollarParams as CollarSpec } from './collar.ts';
import { buildCollar, COLLAR, COAT_COLLAR, SHIRT_COLLAR, SHIRT_UNDER_COLLAR, OVER_COLLAR, POINT_COLLAR, POLO_UNDER_SHIRT_COLLAR, GILET_COLLAR, ZIP_COLLAR, POST_COLLAR, RUGBY_COLLAR } from './collar.ts';
import { buildHood, lowerHood, intoHood, chestShare, tartan } from './hood.ts';
import { COAT_COLLAR_COLOUR } from './coats.ts';
import { measureHead, RIM_BELOW_CROWN } from './helmetView.ts';
import { buildTail, strand, merge, LOW_TAIL } from './ponytail.ts';
import { PonytailSwing } from './ponytailView.ts';
import { unskin, smoothNormals, blendWeights, vec } from './garmentMesh.ts';
import { bodyNormals, shapeFigure } from './figure.ts';
import type { CoverArrays, FigureAmounts } from './figure.ts';
import { accessoriesShown, onHead } from './accessories.ts';
import { layersOn, buildStraw, STRAW_COLOUR } from './gilet.ts';
import { buildTiedJumper } from './tiedJumper.ts';
import { BEANIE, SUNGLASSES, HAIR_BAND, beanieGeometry, bobbleGeometry, sunglassesFlat, layOnHead, hingeAt, hairBandGeometry, bandAxes, bandUnder, headDir, dirAngles, rimElevation, hash2 } from './headwear.ts';
import type { HeadFrame } from './headwear.ts';
import { isObjectLike } from '../core/saveData.ts';
import { drawHorn, HORN_RADIUS } from '../world/postHorn.ts';
import type { CompleteStyle } from './outfits.ts';
import type { AccessoryStyle } from './accessories.ts';
import type { GarmentMesh, GarmentVert, V3 } from './garmentMesh.ts';
import type { BuiltTop, LaidPoint, LogoCut, Patch, TopBody, TopCut } from './polo.ts';
import type { HoodHead, HoodMesh, HoodShape } from './hood.ts';
import type { HairAir } from './ponytailView.ts';
import type { DEFAULT_PONYTAIL_PARAMS, HairMesh } from './ponytail.ts';

/** A day's style as the fitting reads it (outfits.ts deals it): any of its fields, each of which an older one may not have. */
export type OutfitStyle = Partial<CompleteStyle> & AccessoryStyle & { low?: boolean };

/** What she has on, as the fitting reads it (OUTFITS, and the with* changes over the day): colours, or null for a piece she hasn't on. */
export interface Outfit {
  colors?: Record<string, string>;
  polo?: string;
  wellies?: string;
  shorts?: string;
  style?: OutfitStyle;
  jumper?: string | null;
  coat?: string | null;
  waterproof?: boolean; // the coat is the post's zipped waterproof, not the wax jacket (#1553)
  workJacket?: boolean; // or the vehicle mover's, the same without the post's horn
  levelCollar?: boolean; // her polo's collar levelled, as the post's is (POST_COLLAR)
  fleece?: boolean; // and the jumper its zipped fleece
  overalls?: string | null;
  jumperTied?: string | null;
  kneePockets?: string | null;
  boots?: string | null;
  sleevesUp?: boolean;
  softshell?: string | null;
  logo?: OutfitLogo | null;
  poloCut?: object | null;
  poloOpen?: number;
}

/** A logo of the outfit's own over her top's (a firm's name and its thread, or the post's horn and its size, logoOf). */
export interface OutfitLogo { text?: string, thread?: string, horn?: boolean, across?: number, down?: number, width?: number, height?: number, grid?: number, lift?: number }

/** Her body as plain data for the garments (bodyData): polo.ts's, with where it stands from her root and her points on the mirror line. */
export type DressBody = TopBody & { fromRoot: THREE.Matrix4, mirror?: boolean[], covered?: boolean, split?: boolean };

/** Her hair's points alone (freshBodyData's hairOnly), or her whole body in the worker: what her hair under a hood is worked from. */
export interface HairBody { verts: (GarmentVert | null)[], paint(i: number): string | undefined, fromRoot: THREE.Matrix4 }

/** One piece of her clothes as a fitting keeps it (wear): what it's made from, what later pieces need of it, and its meshes. */
export interface Garment { key: string, made: Made | null, parts: THREE.Object3D[], homes?: (THREE.Object3D | null)[], build?: number }

/**
 * What a piece hands later pieces: its build, and for a top its cloth as built, the tucks it has had and what it hides; a collar or a
 * bib its own cloth. Every field is one some piece has (wear keeps them all alike); what reads one of a kind asks for it (topOf).
 */
export interface Made {
  gen?: number;
  built?: BuiltTop | BuiltDungarees;
  pristine?: V3[][];
  applied?: Made[];
  wanted?: Made[];
  data?: DressBody;
  spec?: TopSpec | DungareesCut;
  fabric?(cut?: FabricCut): Recipe;
  tint?: THREE.Color;
  mesh?: THREE.Mesh;
  inset?: GarmentMesh & { shade?: number[] };
  placketMesh?: THREE.Mesh;
  studs?: Stud[];
  buttonsMesh?: THREE.Mesh;
  verts?: GarmentVert[];
  tris?: number[][];
  hiddenKey?: string | null;
  hiddenIn?: number;
  trainers?: boolean;
  pockets?: boolean;
  pocket?: boolean;
  tied?: boolean;
  boots?: boolean;
  hood?: Hood | null;
  hoodFrame?: HoodFrame | null;
  parts?: THREE.Object3D[];
  hair?: PressedHair;
  tuck?: { gap?: number, most?: number };
  hideEdges?: boolean;
  hideMemo?: Map<string, boolean[]>;
  tucked?: Map<string, { points: V3[][], shaped: (string | null)[] }>;
  run?: (string | null)[];
  shaped?: (string | null)[];
}

/** A fitting under way: her last one's pieces by name (`old`) and this one's (`next`), what was built and kept, and the coat's hood. */
export interface Fitting {
  old: Map<string, Garment>;
  next: Map<string, Garment>;
  pass: number;
  built: string[];
  kept: string[];
  hoodFor?: HoodFor | null;
}

/** What the coat's hood is fitted from: the coat's build, its frame and its tint. */
export interface HoodFor { coat: string, frame: HoodFrame | null, tint: { rgb: number[] } }

/** Her last fitting, for the panel: what was built and kept, and how long it took on the page and in the worker. */
export interface LastFitting { built: string[], kept: string[], ms?: number, workerMs?: number }

/** Her hood: up over her head, down her back, and her hair squashed in under it. */
export interface Hood { up: THREE.Object3D, down: THREE.Object3D, hair: PressedHair }

/** What she has on her head for the weather (each piece's own, or null). */
export interface Headwear { hat: Made | null, sunglasses: Made | null, hairBand: Made | null }

/** Her hair moved to lie under something on her head: each mesh's moved points (`index`), as they were and squashed (pressHair). */
export type PressedHair = { mesh: THREE.Mesh, index: number[], loose: number[], squashed: number[] }[] | null | undefined;

/** Her hair tied back: each mesh's moved points, and its points and skinning as they were, to let it down again. */
export interface TiedHair { mesh: THREE.SkinnedMesh, points: number[], aimed: V3[], loose: ArrayLike<number>, looseIndex: ArrayLike<number>, looseWeight: ArrayLike<number> }

/** Her ponytail: its pivot at the band, its loose strands, and how it swings. */
export interface Ponytail { pivot: THREE.Object3D, strands: THREE.Object3D, swing: PonytailSwing }

/** The fitting's frame for the hood (hoodFrame). */
export interface HoodFrame { neck: V3, y: number, radius: number, headAt: SkinAt, chestAt: SkinAt, fromRoot: number[], back: [number, number][] }

/** A point's skinning: its map to where it stands and its bone weights. */
export interface SkinAt { skin: number[], weights: number[][] }

/**
 * Her rig as her body garments are fitted on it: on the page her CharacterRig, in the worker a stand-in (fitter.ts) with her body data, her
 * bones' names and a model whose one mesh stands in for her body.
 */
export interface BodyRig {
  model: { traverse(fn: (o: object) => void): void };
  root: { updateMatrixWorld(force?: boolean): void };
  bones: Partial<Record<string, unknown>>;
  outfitParts: THREE.Object3D[];
  bodyData?: { own: DressBody, cover: DressBody } | null;
  fitting?: Fitting | null;
  wardrobe?: Map<string, Garment> | null;
  keptOff?: Map<string, Garment> | null;
}

/** Her rig as the rest of the fitting reads it (characterRig.ts), and what it leaves on her. */
export interface OutfitRig extends BodyRig {
  model: THREE.Object3D;
  root: THREE.Object3D;
  bones: Partial<Record<string, THREE.Object3D>>;
  withRestPose(fn: () => void): void;
  lastFitting?: LastFitting | null;
  hood?: Hood | null;
  hoodAhead?: { key: string, parts: THREE.Object3D[], hood: Hood | null | undefined } | null;
  hoodIsUp?: boolean;
  headwear?: Headwear | null;
  accessoryStyle?: OutfitStyle;
  ponytail?: Ponytail | null;
  ponytailParams?: typeof DEFAULT_PONYTAIL_PARAMS;
  hairAir?: (() => HairAir) | null;
  hairTied?: TiedHair[] | null;
  ownHead?: { head: HoodHead | null, hair: Map<THREE.Mesh, HairBody> } | null;
  posedBody?: { source: THREE.SkinnedMesh, readonly copy: THREE.Mesh } | null;
  underHelmet?: unknown;
  shadersAhead?: ((meshes: THREE.Mesh[]) => void) | null;
  drawAhead?: { take(o: THREE.Object3D): void } | null;
  onDressed?: (() => void) | null;
  bodyShake?: unknown;
}

/** Whether a thing is a skinned mesh, by three's own flag: the worker's stand-in for her body (fitter.ts) is one by it alone. */
export const isSkinned = (o: object): o is THREE.SkinnedMesh => 'isSkinnedMesh' in o && o.isSkinnedMesh === true;

/** A bone of hers by name: one the JavaScript read without asking whether she has it. */
function boneOf(rig: Pick<OutfitRig, 'bones'>, name: string): THREE.Object3D {
  const bone = rig.bones[name];
  if (!bone) throw new TypeError(`her rig has no ${name} bone`);
  return bone;
}

// Outfits for the companion. The Quaternius model is textured from a tiny palette (one flat colour per band), so her hair and the
// body under her clothes are recoloured by swapping palette entries. Her clothes are garments over the body: the polo, its collar,
// the jumper and the shorts are cut from her own mesh along smooth lines and skinned to her skeleton (polo.js, collar.js,
// shorts.js, on garmentMesh.js), and the wellies are shells fitted round her legs and attached to bones. See docs/decisions/girls.md, "The
// polo as a garment" and its follow-ups.

// Palette colours in the source texture.
export const PALETTE: Record<string, number[]> = {
  skin: [231, 189, 145],
  dark: [41, 41, 41],
  hair: [209, 194, 112],
  shirt: [231, 101, 92],
  trousers: [97, 135, 211],
  shoes: [240, 71, 47],
};

export const OUTFITS: Record<string, Outfit> = {
  original: {},
  farmPolo: {
    // Bare legs: the jeans band becomes skin, and shorts go on as a garment. The shirt band is painted the polo's colour under it.
    colors: { shirt: '#3a5690', shoes: '#2f4a2c', trousers: 'skin' },
    polo: '#3a5690', // her polo, and its colour (her favourite quad's, once she has one)
    wellies: '#2f4a2c',
    shorts: '#56739f',
  },
  // Jess: black hair, a burgundy polo, black wellies and darker shorts.
  jessPolo: {
    colors: { hair: '#2a221d', shirt: '#8e2238', shoes: '#262626', trousers: 'skin' },
    polo: '#8e2238',
    wellies: '#262626',
    shorts: '#3f4f6e',
  },
};

// Her body garments can be fitted in a worker (#1641, fitter.js): there, no material, texture or bound mesh can be made, so each garment
// names its material as a recipe (`['standard', options]`, `['plaid', colours, fromRoot, options, cut]`, ...) that makeMaterial turns into
// the material on the page, and anything done to a mesh that needs its material, its skeleton or its place under her is a finishing step
// (`finish`), done straight away on the page and when the mesh is made from its arrays after a fitting in the worker.
let recording = false; // true while fitBodyRecorded runs: meshes are bare geometry, materials stay recipes
let fitIds = 0;

/** A colour in a recipe: its numbers as they are (linear), so it comes back the very same colour. */
const rgb = (c: THREE.Color): { rgb: number[] } => ({ rgb: [c.r, c.g, c.b] });
const fromRootOf = (data: { fromRoot: THREE.Matrix4 }): number[] => data.fromRoot.elements.slice();
const dataFrom = (fromRoot: number[]): { fromRoot: THREE.Matrix4 } => ({ fromRoot: new THREE.Matrix4().fromArray(fromRoot) });

/** A material's options in a recipe: three's, its colour as its numbers (rgb) and its map by name (revive makes them). */
export type RecipeOptions = Omit<THREE.MeshStandardMaterialParameters, 'color' | 'map'> & {
  color?: THREE.ColorRepresentation | { rgb: number[] },
  map?: THREE.Texture | null | [string, unknown?],
};

/** A garment's material as a recipe the page makes (makeMaterial), so a fitting in the worker can name one. */
export type Recipe =
  | ['standard', RecipeOptions?]
  | ['plaid', string[], number[], RecipeOptions?, { along?: boolean }?]
  | ['hoop', string[], number | undefined, RecipeOptions?]
  | ['gilet', number[], string | undefined, RecipeOptions?]
  | ['suit', number[], RecipeOptions?]
  | ['rib', number[], RecipeOptions?];

/** A garment's finishing step (finish): kept with its mesh in the worker, done once it is made on the page. */
export type FinishStep = ['suit'] | ['quilt', number, number, number, number] | ['bottoms', string, BottomsFinish, number | null];

/** What a pair of bottoms is finished with (bottomsLook.ts bottomsMaterial), but its size, which is read off the mesh on the page. */
type BottomsFinish = Omit<BottomsOptions, 'metre' | 'flyX'>;

const isRgb = (c: unknown): c is { rgb: number[] } => isObjectLike(c) && Array.isArray(c.rgb);

function revive(options: RecipeOptions = {}): THREE.MeshStandardMaterialParameters {
  const { color, map, ...rest } = options;
  const o: THREE.MeshStandardMaterialParameters = rest;
  if ('color' in options) o.color = isRgb(color) ? new THREE.Color(color.rgb[0], color.rgb[1], color.rgb[2]) : color;
  if ('map' in options) {
    if (Array.isArray(map)) {
      const [kind, arg] = map;
      o.map = kind === 'stitches' ? placketStitches() : kind === 'hare' ? hareLogo() : kind === 'word' ? wordLogo(String(arg)) : kind === 'horn' ? hornLogo() : kind === 'zip' ? zipTape() : badgeMap(isStrings(arg) ? arg : []);
    } else o.map = map;
  }
  return o;
}

const isStrings = (a: unknown): a is string[] => Array.isArray(a) && a.every((x) => typeof x === 'string');

/** The material a recipe names (or a material as it is). */
export function makeMaterial(recipe: Recipe | THREE.Material): THREE.Material {
  if (!Array.isArray(recipe)) return recipe;
  switch (recipe[0]) {
    case 'standard': return new THREE.MeshStandardMaterial(revive(recipe[1]));
    case 'plaid': return plaidMaterial(recipe[1], dataFrom(recipe[2]), revive(recipe[3]), recipe[4]);
    case 'hoop': return hoopMaterial(recipe[1], recipe[2], revive(recipe[3]));
    case 'gilet': return giletMaterial(dataFrom(recipe[1]), recipe[2], revive(recipe[3]));
    case 'suit': return suitMaterial(dataFrom(recipe[1]), revive(recipe[2]));
    case 'rib': return ribMaterial(dataFrom(recipe[1]), revive(recipe[2]));
    default: throw new TypeError('makeMaterial: a recipe of no kind it knows');
  }
}

/** A finishing step for `mesh`: done now on the page, or kept with it in the worker for when it is made (runFinish). */
function finish(rig: BodyRig, mesh: THREE.Mesh, step: FinishStep): void {
  if (recording) {
    const steps: FinishStep[] = (mesh.userData.finish ??= []);
    steps.push(step);
  } else runFinish(pageRig(rig), mesh, step);
}

/** A finishing step (finish), once the mesh has its material and skeleton and stands under her body. */
export function runFinish(rig: LegsRig, mesh: THREE.Mesh, step: FinishStep): void {
  if (step[0] === 'suit') suitFrame(mesh);
  else if (step[0] === 'quilt') {
    const [, low, high, x, z] = step;
    const u: { giletLow: { value: number }, giletHigh: { value: number }, giletMiddle: { value: THREE.Vector2 } } = oneMaterial(mesh).userData.gilet;
    u.giletLow.value = low;
    u.giletHigh.value = high;
    u.giletMiddle.value.set(x, z);
  } else if (step[0] === 'bottoms') {
    const [, look, options, hipsX] = step;
    mesh.updateMatrixWorld(true);
    const metre = 1 / mesh.matrixWorld.getMaxScaleOnAxis();
    const uniforms = bottomsMaterial(standardOf(mesh), mesh.geometry, look, { ...options, metre, flyX: hipsX == null ? null : hipsX / metre });
    trackBend(mesh, rig, uniforms);
  }
}

/** A mesh's one material (the JavaScript read its userData without asking whether it had several). */
function oneMaterial(mesh: THREE.Mesh): THREE.Material {
  const m = mesh.material;
  if (Array.isArray(m)) throw new TypeError(`${mesh.name || 'a mesh'} has more than one material`);
  return m;
}

/** A 2D canvas's context (every canvas here is a plain one, which always has one). */
function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new TypeError('no 2D context for a canvas');
  return ctx;
}

/** A texture's sampling, copied onto one drawn from it. */
function copySampling(tex: THREE.Texture, texture: THREE.Texture): void {
  tex.flipY = texture.flipY;
  tex.colorSpace = texture.colorSpace;
  tex.wrapS = texture.wrapS;
  tex.wrapT = texture.wrapT;
  tex.magFilter = texture.magFilter;
  tex.minFilter = texture.minFilter;
  tex.generateMipmaps = texture.generateMipmaps;
}

/** A texture's picture, which her paint is read from (one with none was read by the JavaScript as it was, and failed). */
function pictureOf(texture: THREE.Texture): CanvasImageSource & { width: number, height: number } {
  const img: unknown = texture.image;
  if (!isPicture(img)) throw new TypeError('a texture with no picture to read');
  return img;
}

function recolourTexture(texture: THREE.Texture, colors: Record<string, string>): THREE.CanvasTexture {
  const img = pictureOf(texture);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = context2d(canvas);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // A colour is a hex, or the name of another palette band (e.g. 'skin' for bare legs). The shirt band is the colour as it is, to
  // match the polo over it; the others keep their old, darker reading (the linear value written as the pixel), which their
  // colours were chosen for.
  const swaps = Object.entries(colors).map(([band, hex]) => {
    if (PALETTE[hex]) return { from: PALETTE[band], to: PALETTE[hex] };
    const c = new THREE.Color(hex);
    if (band === 'shirt') {
      const h = c.getHex();
      return { from: PALETTE[band], to: [(h >> 16) & 255, (h >> 8) & 255, h & 255] };
    }
    return { from: PALETTE[band], to: [c.r * 255, c.g * 255, c.b * 255].map(Math.round) };
  });
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    for (const { from, to } of swaps) {
      if (Math.abs(d[i] - from[0]) < 3 && Math.abs(d[i + 1] - from[1]) < 3 && Math.abs(d[i + 2] - from[2]) < 3) {
        d[i] = to[0];
        d[i + 1] = to[1];
        d[i + 2] = to[2];
      }
    }
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  copySampling(tex, texture);
  tex.needsUpdate = true;
  return tex;
}

/** The character's skinned body mesh. */
export function bodyMesh(rig: Pick<BodyRig, 'model'>): THREE.SkinnedMesh | null {
  const found: { mesh: THREE.SkinnedMesh | null } = { mesh: null };
  rig.model.traverse((o) => {
    if (isSkinned(o) && !found.mesh) found.mesh = o;
  });
  return found.mesh;
}

/** A mesh's one material, as the standard material her body and clothes are drawn with: the JavaScript read its map and colour off it. */
export function standardOf(mesh: THREE.Mesh): THREE.MeshStandardMaterial {
  const m = mesh.material;
  if (!(m instanceof THREE.MeshStandardMaterial)) throw new TypeError(`${mesh.name || 'a mesh'} is not drawn with one standard material`);
  return m;
}

/** A texture's image a canvas can draw her paint from: anything with its size (an image in the browser, a stand-in in a test). */
export function isPicture(img: unknown): img is CanvasImageSource & { width: number, height: number } {
  return isObjectLike(img) && typeof img.width === 'number' && typeof img.height === 'number';
}

/** The texture her paint is read from: the one her body was loaded with (kept when the neckline strip replaced it), or its own. */
export function baseMapOf(mesh: THREE.Mesh): THREE.Texture | null {
  const m = oneMaterial(mesh);
  const kept: unknown = m.userData.baseMap;
  if (kept instanceof THREE.Texture) return kept;
  return 'map' in m && m.map instanceof THREE.Texture ? m.map : null;
}

/** Root-space position of a bone. */
function bonePos(rig: Pick<OutfitRig, 'root' | 'bones'>, name: string): THREE.Vector3 {
  return rig.root.worldToLocal(boneOf(rig, name).getWorldPosition(new THREE.Vector3()));
}

const raycaster = new THREE.Raycaster();

/**
 * A plain mesh of the body posed as it is now, for the fitting's rays. Casting at the skinned mesh itself re-poses every vertex of
 * every triangle on every ray (about 4 s of loading for the two girls); this poses them once. Same triangles, same transform and
 * material (so the same sides count), so every ray hits exactly where it would have.
 */
function posedCopy(mesh: THREE.SkinnedMesh): THREE.Mesh {
  const src = mesh.geometry;
  const pos = src.attributes.position;
  const posed = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    mesh.getVertexPosition(i, v);
    posed[i * 3] = v.x;
    posed[i * 3 + 1] = v.y;
    posed[i * 3 + 2] = v.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posed, 3));
  // The rest as they are: a hit's uv and normal come from these, as on the skinned mesh.
  for (const [name, attr] of Object.entries(src.attributes)) if (name !== 'position' && isAttribute(attr)) geo.setAttribute(name, attr);
  if (src.index) geo.setIndex(src.index);
  for (const g of src.groups) geo.addGroup(g.start, g.count, g.materialIndex);
  const copy = new THREE.Mesh(geo, mesh.material);
  copy.matrixAutoUpdate = false;
  copy.matrixWorld.copy(mesh.matrixWorld);
  return cullRays(copy);
}

/** An attribute of a geometry, as three keeps them (a plain one or interleaved). */
const isAttribute = (a: unknown): a is THREE.BufferAttribute | THREE.InterleavedBufferAttribute =>
  a instanceof THREE.BufferAttribute || a instanceof THREE.InterleavedBufferAttribute;

const toLocal = new THREE.Matrix4();
const localRay = new THREE.Ray();

/** Whether a ray (origin `o`, direction `d`, as far as `far`) crosses the box at `at` in `boxes` (min xyz, max xyz). */
function crossesBox(boxes: Float32Array, at: number, o: THREE.Vector3, d: THREE.Vector3, far: number): boolean {
  let near = 0;
  let out = Infinity;
  for (let axis = 0; axis < 3 && near <= out; axis++) {
    const lo = boxes[at + axis];
    const hi = boxes[at + 3 + axis];
    const origin = axis === 0 ? o.x : axis === 1 ? o.y : o.z;
    const dir = axis === 0 ? d.x : axis === 1 ? d.y : d.z;
    if (dir === 0) {
      if (origin < lo || origin > hi) out = -1;
    } else {
      const t1 = (lo - origin) / dir;
      const t2 = (hi - origin) / dir;
      near = Math.max(near, Math.min(t1, t2));
      out = Math.min(out, Math.max(t1, t2));
    }
  }
  return !(near > out || out < 0 || near > far * 1.0001);
}

const RUN = 16; // triangles boxed together, near each other, so a ray skips most of her at once

/**
 * Makes a ray at `mesh` test only the triangles whose box it crosses, then hand those to three's own test, so a hit is exactly what it was
 * and a ray no longer walks every triangle of the body (about 0.2 s of loading for the two girls). The triangles are put in order along a
 * curve through space and boxed in runs as well, so a ray tests a run's box before its triangles': with her body split at load
 * (smoothBody.js) there are four times as many. Needs one material and an index.
 */
export function cullRays<M extends THREE.Mesh>(mesh: M): M {
  const geo = mesh.geometry;
  const pos = geo.attributes.position.array;
  if (!geo.index || Array.isArray(mesh.material)) return mesh;
  const index = geo.index.array.slice(); // its own: the index is shared with the real body, which must keep every triangle
  const count = index.length / 3;
  const boxes = new Float32Array(count * 6);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < count; t++) {
    for (let axis = 0; axis < 3; axis++) {
      const a = pos[index[t * 3] * 3 + axis];
      const b = pos[index[t * 3 + 1] * 3 + axis];
      const c = pos[index[t * 3 + 2] * 3 + axis];
      boxes[t * 6 + axis] = Math.min(a, b, c) - 1e-5;
      boxes[t * 6 + 3 + axis] = Math.max(a, b, c) + 1e-5;
      lo[axis] = Math.min(lo[axis], boxes[t * 6 + axis]);
      hi[axis] = Math.max(hi[axis], boxes[t * 6 + 3 + axis]);
    }
  }
  // In order along a Morton curve through their middles, so each run of RUN is a small patch of her.
  const cell = (t: number, axis: number): number => Math.min(1023, Math.floor(((boxes[t * 6 + axis] + boxes[t * 6 + 3 + axis]) / 2 - lo[axis]) / (hi[axis] - lo[axis] || 1) * 1024));
  const spread = (x: number): number => {
    let k = 0;
    for (let bit = 0; bit < 10; bit++) k += ((x >> bit) & 1) * 2 ** (bit * 3);
    return k;
  };
  const order = Array.from({ length: count }, (_, t) => t);
  const code = order.map((t) => spread(cell(t, 0)) + 2 * spread(cell(t, 1)) + 4 * spread(cell(t, 2)));
  order.sort((a, b) => code[a] - code[b]);
  const runs = Math.ceil(count / RUN);
  const runBoxes = new Float32Array(runs * 6);
  for (let r = 0; r < runs; r++) {
    runBoxes.fill(Infinity, r * 6, r * 6 + 3);
    runBoxes.fill(-Infinity, r * 6 + 3, r * 6 + 6);
    for (let k = r * RUN; k < Math.min(count, (r + 1) * RUN); k++) {
      for (let axis = 0; axis < 6; axis++) {
        const v = boxes[order[k] * 6 + axis];
        runBoxes[r * 6 + axis] = axis < 3 ? Math.min(runBoxes[r * 6 + axis], v) : Math.max(runBoxes[r * 6 + axis], v);
      }
    }
  }
  const full = Uint32Array.from(index);
  geo.setIndex(new THREE.BufferAttribute(index, 1)); // the list three walks: the first `3 * kept` entries are the triangles in play
  const raycast = THREE.Mesh.prototype.raycast;
  mesh.raycast = function (this: THREE.Mesh, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]): void {
    toLocal.copy(this.matrixWorld).invert();
    localRay.copy(raycaster.ray).applyMatrix4(toLocal);
    const { origin: o, direction: d } = localRay;
    const far = raycaster.far;
    // Kept in their first order, so hits that tie come out as they did.
    const hit: number[] = [];
    for (let r = 0; r < runs; r++) {
      if (!crossesBox(runBoxes, r * 6, o, d, far)) continue;
      for (let k = r * RUN; k < Math.min(count, (r + 1) * RUN); k++) if (crossesBox(boxes, order[k] * 6, o, d, far)) hit.push(order[k]);
    }
    hit.sort((a, b) => a - b);
    hit.forEach((t, kept) => {
      index[kept * 3] = full[t * 3];
      index[kept * 3 + 1] = full[t * 3 + 1];
      index[kept * 3 + 2] = full[t * 3 + 2];
    });
    geo.setDrawRange(0, hit.length * 3);
    raycast.call(this, raycaster, intersects);
  };
  return mesh;
}

/** What the fitting casts at: the posed copy while one is in use (`withPosedBody`), otherwise the mesh. */
const castAt = (rig: OutfitRig, mesh: THREE.Mesh): THREE.Mesh => (rig.posedBody?.source === mesh ? rig.posedBody.copy : mesh);

/** Runs the garment fitting with the body posed once for all its rays. */
function withPosedBody(rig: OutfitRig, fn: () => void): void {
  const body = bodyMesh(rig);
  rig.root.updateMatrixWorld(true);
  // Made only when something fits by rays (the wellies, the ponytail): a fitting that keeps those doesn't need it (#872). Made later,
  // it holds her hair as it is then (tied back, or under a new hood), so anything fitted by rays near her head goes before those.
  const made: { copy: THREE.Mesh | null } = { copy: null };
  rig.posedBody = body ? { source: body, get copy() { return (made.copy ??= posedCopy(body)); } } : null;
  try {
    fn();
  } finally {
    made.copy?.geometry.dispose();
    rig.posedBody = null;
  }
}

/**
 * Distance from an axis point out to the body surface in a given direction,
 * found by casting a ray inward from `reach` away. By default the last hit
 * before the axis is used, so hair in front of the surface is ignored;
 * `outermost` takes the first hit instead, to wrap over loose clothing.
 */
function surfaceDistance(rig: OutfitRig, mesh: THREE.Mesh, centre: THREE.Vector3, dir: THREE.Vector3, reach = 0.3, outermost = false): number | null {
  const root = rig.root;
  const origin = root.localToWorld(centre.clone().addScaledVector(dir, reach));
  const target = root.localToWorld(centre.clone());
  raycaster.set(origin, target.clone().sub(origin).normalize());
  raycaster.far = origin.distanceTo(target);
  const hits = raycaster.intersectObject(castAt(rig, mesh), false);
  if (!hits.length) return null;
  return raycaster.far - hits[outermost ? 0 : hits.length - 1].distance;
}

/**
 * A closed ring's radii (the last repeats the first) with none more than `over` past the middle one of itself and the two either side of it:
 * where a ray passed over her ankle and met what is beyond, one or two points stood out of the ring as a spike. Nor more than RING_STEP past
 * the one beside it: where a shaft's foot goes from the width of her foot to her ankle in one point, that point was a barb.
 */
function evenRing(radii: number[], over: number): number[] {
  const n = radii.length - 1;
  const ring = radii.slice(0, n).map((r, i) => {
    const near = [-2, -1, 0, 1, 2].map((k) => radii[(i + k + n) % n]).sort((a, b) => a - b);
    return Math.min(r, near[2] + over);
  });
  // Twice round each way, as a low point holds down those after it past the join.
  for (let i = 1; i < 2 * n; i++) ring[i % n] = Math.min(ring[i % n], ring[(i - 1) % n] + RING_STEP);
  for (let i = 2 * n - 1; i > 0; i--) ring[(i - 1) % n] = Math.min(ring[(i - 1) % n], ring[i % n] + RING_STEP);
  return [...ring, ring[0]];
}

/**
 * A shell that follows the body around a line from `a` to `b` (root space).
 * At each fraction t in `rings`, rays find the body's outline around the line
 * and `offset(t, radius)` gives the shell's radius there. Angles in `skip`
 * (radians, 0 = the character's front) are left open. `ball` metres is the size of the last ring, a circle; `capStart` rounds the first off, closed.
 * Returns geometry in root space.
 */
function fittedShell(
  rig: OutfitRig,
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  rings: number[],
  offset: (t: number, r: number) => number,
  {
    segments = 20, skip = null, only = null, toward = null, capEnd = false, capStart = false, fallback = 0.04, reach = 0.3, outermost = false, even = null, ball = null,
  }: {
    segments?: number, skip?: number | null, only?: number | null, toward?: THREE.Vector3 | null, capEnd?: boolean, capStart?: boolean, fallback?: number, reach?: number,
    outermost?: boolean, even?: number | null, ball?: number | null,
  } = {},
): THREE.BufferGeometry {
  const axis = b.clone().sub(a).normalize();
  // Perpendicular basis with u pointing as close to the character's front (+Z) as possible, or to `toward` (an `only` patch's middle).
  const front = toward ? toward.clone().normalize() : new THREE.Vector3(0, 0, 1);
  const u = front.clone().addScaledVector(axis, -front.dot(axis));
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0).addScaledVector(axis, -axis.x);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(axis, u).normalize();

  const angles: number[] = [];
  for (let i = 0; i <= segments; i++) {
    // `only`: an open patch round the front alone, this far either side of it (a knee pocket), rather than the whole ring.
    const ang = only ? -only + (i / segments) * 2 * only : (i / segments) * Math.PI * 2;
    if (skip && Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) < skip) continue;
    angles.push(ang);
  }
  const positions: number[] = [];
  let starts: number[][] = [];
  const rows = rings.map((t, k) => {
    const centre = a.clone().lerp(b, t);
    const dirs = angles.map((ang) => u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang)));
    const radii = dirs.map((dir) => offset(t, surfaceDistance(rig, mesh, centre, dir, reach, outermost) ?? fallback));
    const ring = ball !== null && k === rings.length - 1 ? radii.map(() => ball) : even === null ? radii : evenRing(radii, even);
    if (capStart && k === 0) {
      starts = HEEL_ROUND.map(([size, back]) => dirs.map((dir, i) => {
        const p = centre.clone().addScaledVector(dir, ring[i] * size).addScaledVector(axis, -back);
        positions.push(p.x, p.y, p.z);
        return positions.length / 3 - 1;
      }));
    }
    return dirs.map((dir, i) => {
      const r = ring[i];
      const p = centre.clone().addScaledVector(dir, r);
      positions.push(p.x, p.y, p.z);
      return positions.length / 3 - 1;
    });
  });
  rows.unshift(...starts);
  // The last angle duplicates the first (0 and 2pi), so a full ring closes itself.
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let i = 0; i < angles.length - 1; i++) {
      const p0 = rows[r][i];
      const p1 = rows[r][i + 1];
      const q0 = rows[r + 1][i];
      const q1 = rows[r + 1][i + 1];
      index.push(p0, p1, q0, p1, q1, q0);
    }
  }
  if (capEnd) {
    const last = rows[rows.length - 1];
    const tip = b.clone().addScaledVector(axis, 0.002);
    positions.push(tip.x, tip.y, tip.z);
    const ti = positions.length / 3 - 1;
    for (let i = 0; i < last.length - 1; i++) index.push(last[i], last[i + 1], ti);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Adds a root-space mesh and hands it to a bone, keeping it where it is. */
function attachToBone(rig: OutfitRig, mesh: THREE.Object3D, boneName: string): void {
  mesh.castShadow = true;
  rig.root.add(mesh);
  boneOf(rig, boneName).attach(mesh);
  rig.outfitParts.push(mesh);
}

const NECK_SPAN = 0.14; // metres of height the neckline strip covers, half below the neckline and half above

/** Her covered body's arrays as paletteUv reads them (figure.ts coverBody): each point's own corner of hers, and a new point's uv. */
interface CoverPaint { source: ArrayLike<number>, uv: ArrayLike<number> }

/** Her paint, read point by point: whether a point of hers is painted a palette colour. */
interface PaletteRead { is(i: number, c: number[]): boolean }

/** Reads a body vertex's colour in the model's original texture: `is(i, rgb)` says whether vertex i is that palette colour. */
function paletteUv(body: THREE.Mesh, cover: CoverPaint | null = null, map: THREE.Texture | null = baseMapOf(body)): PaletteRead | null {
  const img: unknown = map?.image;
  if (!map || !img) return null;
  if (!isPicture(img)) throw new TypeError('paletteUv: her texture has no picture to read');
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = context2d(canvas);
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const uv = body.geometry.attributes.uv;
  // A covered body's corners read her paint as it is now (her neckline is cut into it after her figure is shaped): their own
  // corner's, or a new point's nearest of hers.
  const own = (i: number): number => {
    if (!cover) return i;
    const k = cover.source[i];
    return k >= 0 ? k : k <= -2 ? -2 - k : -1; // her own corner, or for a new point the nearest of hers
  };
  const coverUv = (i: number): number => {
    if (!cover) throw new TypeError('paletteUv: a point of no corner of hers, with no cover');
    return cover.uv[i];
  };
  const ux = (i: number): number => (own(i) >= 0 ? uv.getX(own(i)) : coverUv(i * 2));
  const uy = (i: number): number => (own(i) >= 0 ? uv.getY(own(i)) : coverUv(i * 2 + 1));
  const texel = (i: number): number => {
    const x = Math.min(canvas.width - 1, Math.floor(ux(i) * canvas.width));
    const y = Math.min(canvas.height - 1, Math.floor((map.flipY ? 1 - uy(i) : uy(i)) * canvas.height));
    return (y * canvas.width + x) * 4;
  };
  return {
    is: (i: number, c: number[]): boolean => {
      const k = texel(i);
      return Math.abs(px[k] - c[0]) < 3 && Math.abs(px[k + 1] - c[1]) < 3 && Math.abs(px[k + 2] - c[2]) < 3;
    },
  };
}

const hairMasks = new WeakMap<THREE.BufferGeometry, Uint8Array>(); // body geometry -> which of its points are painted hair

/** Which of a body's points are painted hair, read once for each geometry: a seat belt laid over her leaves her hair out (#305). */
export function hairMask(body: THREE.Mesh): Uint8Array {
  let mask = hairMasks.get(body.geometry);
  if (mask) return mask;
  const pal = paletteUv(body);
  const n = body.geometry.attributes.position.count;
  mask = new Uint8Array(n);
  if (pal) for (let i = 0; i < n; i++) mask[i] = pal.is(i, PALETTE.hair) ? 1 : 0;
  hairMasks.set(body.geometry, mask);
  return mask;
}

const strips = new WeakMap<THREE.Texture, THREE.CanvasTexture>(); // original texture -> a copy twice as wide, with the neckline strip in its right half
const stripOriginals = new WeakMap<THREE.Texture, THREE.Texture>(); // and back
// Each geometry already cut, with the UVs it was cut on: reshaping her (figure.js) can give her body new ones, which are cut again.
// Not a flag in geometry.userData: a cloned geometry shares that object with the one it came from.
const cutUvs = new WeakMap<THREE.BufferGeometry, unknown>();

/**
 * The texture with a strip added beside it: shirt colour in one half of its height and skin in the other. A triangle mapped
 * across the strip by height changes from shirt to skin exactly where the neckline crosses it, however coarse the triangle.
 * The colours are the original palette's, so recolouring the shirt recolours the strip too.
 */
function withNecklineStrip(texture: THREE.Texture): THREE.Texture {
  if (stripOriginals.has(texture)) return texture;
  const made = strips.get(texture);
  if (made) return made;
  const img = pictureOf(texture);
  const w = img.width;
  const h = img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h;
  const ctx = context2d(canvas);
  ctx.drawImage(img, 0, 0);
  // Below the neckline (v under 0.5) is shirt; which rows that is depends on flipY.
  const shirtRows = texture.flipY ? [Math.ceil(h / 2), h] : [0, Math.floor(h / 2)];
  ctx.fillStyle = `rgb(${PALETTE.skin.join(',')})`;
  ctx.fillRect(w, 0, w, h);
  ctx.fillStyle = `rgb(${PALETTE.shirt.join(',')})`;
  ctx.fillRect(w, shirtRows[0], w, shirtRows[1] - shirtRows[0]);
  const tex = new THREE.CanvasTexture(canvas);
  copySampling(tex, texture);
  tex.needsUpdate = true;
  strips.set(texture, tex);
  stripOriginals.set(tex, texture);
  return tex;
}

/**
 * The body's paint under the polo. The model's shirt comes up her neck like a roll neck, to within a few centimetres of her jaw,
 * and the model is too coarse for whole triangles to give a clean line lower down. So the texture gets a neckline strip
 * (withNecklineStrip), every other UV is squeezed into its left half, and each shirt triangle round her neck that reaches the
 * polo's neckline (`line.above(i)`, poloNeckPaint) is mapped across the strip by its height above it: shirt below, skin above,
 * so no paint shows above the polo. Once per geometry; each girl has her own.
 */
function cutNeckline(rig: OutfitRig, body: THREE.SkinnedMesh, line: NeckLine | null): void {
  const current = baseMapOf(body);
  const original = (current && stripOriginals.get(current)) ?? current;
  if (!original?.image || !line) return;
  const strip = withNecklineStrip(original);
  // Every mesh on that texture (her hair can be its own mesh on the same material), found before any is changed.
  const users: THREE.Mesh[] = [];
  rig.model.traverse((o) => {
    if (o instanceof THREE.Mesh && baseMapOf(o) === current) users.push(o);
  });
  for (const o of users) {
    const g = o.geometry;
    if (cutUvs.get(g) !== g.attributes.uv) {
      const uv = g.attributes.uv;
      // Which triangles to cut, read from the original texture and UVs.
      const cut: [number, number][] = [];
      if (o === body) {
        const pal = paletteUv(body, null, original);
        if (!pal) throw new TypeError('cutNeckline: her paint could not be read');
        const pos = g.attributes.position;
        const index = g.index ? g.index.array : [...Array(pos.count).keys()];
        for (let t = 0; t < index.length; t += 3) {
          const tri = [index[t], index[t + 1], index[t + 2]];
          if (!tri.every((i) => pal.is(i, PALETTE.shirt))) continue;
          // The polo's own neckline (`above(i)` is vertex i's height above it, worked out where she stands).
          const d = tri.map(line.above);
          if (tri.some(line.near) && Math.max(...d) > -0.01) tri.forEach((i, k) => cut.push([i, d[k]]));
        }
      }
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2);
      for (const [i, d] of cut) uv.setXY(i, 0.75, 0.5 + Math.max(-0.49, Math.min(0.49, d / NECK_SPAN)));
      uv.needsUpdate = true;
      cutUvs.set(g, uv);
    }
  }
  // Cut again after a reshape, she is already painted from the strip (and her shirt recoloured from it).
  if (current !== strip) {
    for (const o of users) {
      const m = oneMaterial(o);
      m.userData.baseMap = strip;
      Object.assign(m, { map: strip }); // (each is drawn from her texture, so has a map)
    }
  }
  dressing?.delete(body); // her paint as it now reads
}

/** The polo's neckline as her paint is cut to it (poloNeckPaint): a point's height above it, and whether it is near her neck. */
interface NeckLine { above(i: number): number, near(i: number): boolean }

/**
 * How far a welly's shaft stands off her shin at `t` (0 her knee, 1 her ankle) where she is `r` from its middle: a little fuller over the ankle, as the front
 * of her shin comes forward there when she sits with her toes down, and showed through it (#2344).
 */
const wellyShaft = (t: number, r: number): number => Math.min(r, 0.075) + 0.006 + (t > 0.5 && t < 0.95 ? 0.012 * Math.sin(((t - 0.5) / 0.45) * Math.PI) : 0) + (t < 0.32 ? 0.012 * (1 - (t - 0.24) / 0.08) : 0) + (t > 0.85 ? (0.018 * (t - 0.85)) / 0.15 : 0);

/**
 * A thick welly sock (#183), as geometry: come up out of the welly and folded down over its top, a ribbed band from just above its rim to a
 * hand below it, standing off the welly, its fold rounded over the rim. Non-indexed, with its colours and a `rough` of 1 (knit), to be drawn
 * with its welly's shaft (addWellies) rather than as a mesh of its own: the frame budget counts every girl's pieces.
 */
function sockGeometry(rig: OutfitRig, mesh: THREE.Mesh, knee: THREE.Vector3, end: THREE.Vector3, color: string): THREE.BufferGeometry {
  const knit = new THREE.Color(color);
  const rings = [0.205, 0.212, 0.222, 0.235, 0.25, 0.27, 0.29, 0.31, 0.33, 0.345];
  // Over the rim: at the fold's crown it turns in over the welly's top edge, then hangs down outside it a few millimetres off.
  const off = (t: number, r: number): number => wellyShaft(Math.max(t, 0.24), r) + 0.0055 - (t < 0.222 ? (0.222 - t) * 0.55 : 0) + (t > 0.33 ? -0.0015 : 0);
  const geo = fittedShell(rig, mesh, knee, end, rings, off, { segments: 48, fallback: 0.05, reach: 0.1, outermost: true });
  // Ribs down the band, the folded edge at its foot a shade darker, and the crown lighter where it turns over.
  const n = geo.attributes.position.count;
  const per = 49;
  const colors: number[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per);
    const rib = (i % per) % 2 ? 0.82 : 1;
    const k = rib * (row === rings.length - 1 ? 0.7 : row <= 1 ? 1.08 : 1);
    colors.push(knit.r * k, knit.g * k, knit.b * k);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const flat = geo.toNonIndexed();
  flat.setAttribute('rough', new THREE.Float32BufferAttribute(new Array(flat.attributes.position.count).fill(1), 1));
  return flat;
}

/** A welly's material with a per-point colour and roughness (`rough`), so a sock drawn with its shaft stays matte beside the rubber. */
function sockedWellyMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float rough;\nvarying float vRough;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRough = rough;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRough;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = vRough;');
  };
  mat.customProgramCacheKey = () => 'sockedWelly';
  return mat;
}

/**
 * White trainers going grey (#183), each a shoe of its own rather than fitted to her by rays (fitted, the heel was an open ring that flared
 * from behind and her ankle showed at the collar): measured from her foot's own points, lofted from heel to toe as rounded sections, with a
 * heel counter, a sole that stands proud of the upper all round, a top closed over her foot (her leg comes out of it, so nothing shows
 * between her bottoms and the shoe), a grey toe and five laces done up across the tongue. Stood on her Foot bone.
 */
function addTrainers(rig: OutfitRig): Made | null {
  const body = bodyMesh(rig);
  if (!body) return null;
  const data = bodyData(rig, body);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  for (const side of ['Left', 'Right']) {
    if (!rig.bones[`${side}Foot`]) continue;
    const toeName = rig.bones[`${side}Toe_End`] ? `${side}Toe_End` : `${side}ToeBase`;
    if (!rig.bones[toeName]) continue;
    const shoe = trainerGeometry(data, side, bonePos(rig, `${side}Foot`), bonePos(rig, toeName));
    if (!shoe) continue;
    const mesh = new THREE.Mesh(shoe, mat);
    mesh.name = `${side.toLowerCase()}Trainer`;
    attachToBone(rig, mesh, `${side}Foot`);
  }
  return { trainers: true };
}

/** One trainer's geometry in her root space, round her foot's points (her body's `data`), or null if her foot can't be found. */
function trainerGeometry(data: DressBody, side: string, ankle: THREE.Vector3, toe: THREE.Vector3): THREE.BufferGeometry | null {
  // Her foot, and her shin as far up as the shoe's collar comes (her leg goes down into the shoe, so it is measured round that too).
  const collarY = ankle.y + 0.03;
  const mine = new RegExp(`^${side}(Foot|ToeBase|Toe_End|Leg)$`);
  const pts = data.verts.filter((v) => v.weights.length && mine.test(data.boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0])[0]] ?? '')).map((v) => v.rest);
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = toe.clone().sub(ankle).setY(0).normalize();
  const across = new THREE.Vector3().crossVectors(up, fwd).normalize();
  const along = (p: number[]): number => fwd.x * p[0] + fwd.z * p[2];
  const aside = (p: number[]): number => across.x * p[0] + across.z * p[2];
  // Her foot and lower shin under the collar: how far they run heel to toe, their width and the ground under them.
  const low = pts.filter((p) => p[1] < collarY);
  if (low.length < 8) return null;
  const fs = low.map(along);
  const ss = low.map(aside);
  const f0 = Math.min(...fs) - 0.012;
  const f1 = Math.max(...fs) + 0.016;
  const sMid = (Math.min(...ss) + Math.max(...ss)) / 2;
  const W = (Math.max(...ss) - Math.min(...ss)) / 2 + 0.01;
  const bottom = Math.min(...low.map((p) => p[1])) - 0.006;
  const L = f1 - f0;
  const a0 = along(ankle.toArray());
  const tAnkle = (a0 - f0) / L;
  // Plan: rounded at the heel, widest across the ball, rounded at the toe.
  const width = (t: number): number => {
    const heel = t < 0.2 ? Math.sqrt(Math.max(0, 1 - ((0.2 - t) / 0.2) ** 2)) : 1;
    const toeEnd = t > 0.8 ? Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) : 1;
    const ball = 0.84 + 0.16 * Math.exp(-(((t - 0.68) / 0.22) ** 2));
    return Math.max(0.008, W * ball * Math.min(heel, toeEnd)); // never narrower than 8 mm, so the heel's back is rounded, not a strip
  };
  // Side view: the collar at the back a little over her ankle bone, the instep falling to the toe, a little toe spring.
  const top = (t: number): number => {
    const collar = collarY; // high enough that her bottoms' hem always comes down inside it
    const instep = bottom + 0.075;
    const toeTop = bottom + 0.038;
    if (t <= tAnkle) return collar;
    if (t < 0.72) return collar + (instep - collar) * ((t - tAnkle) / (0.72 - tAnkle));
    const k = (t - 0.72) / 0.28;
    return instep + (toeTop - instep) * Math.min(1, k * 1.2) - (t > 0.96 ? (t - 0.96) * 0.4 : 0);
  };
  const lift = (t: number): number => (t > 0.85 ? (t - 0.85) * 0.06 : 0); // the toe turned up off the ground
  const SOLE = 0.013; // the sole's depth, standing 3 mm proud of the upper
  const rings = 30;
  const segs = 36;
  const white = new THREE.Color(TRAINER_COLOUR);
  const soleCol = new THREE.Color('#c4c0b6');
  const greyToe = white.clone().multiplyScalar(0.8);
  const counter = white.clone().multiplyScalar(0.9);
  const tongue = white.clone().multiplyScalar(0.88);
  const positions: number[] = [];
  const colors: number[] = [];
  const put = (t: number, x: number, y: number, c: THREE.Color): void => {
    const p = new THREE.Vector3().addScaledVector(fwd, f0 + t * L).addScaledVector(across, sMid + x);
    p.y = y;
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
  };
  for (let r = 0; r <= rings; r++) {
    // Rings closer together at the rounded ends.
    const t = 0.5 - 0.5 * Math.cos((Math.PI * r) / rings);
    const w = width(t);
    const b = bottom + lift(t);
    const h = Math.max(0.01, top(t) - b);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      // A rounded box, square-shouldered on top and squarer still underneath, so the edges of her sole stay inside its lower corners.
      const n = sn < 0 || t < tAnkle + 0.15 ? 8 : 3; // and square-topped round her ankle, so her shin stays inside up to the collar
      let x = Math.sign(c) * Math.abs(c) ** (2 / n) * w;
      const y = b + h / 2 + Math.sign(sn) * Math.abs(sn) ** (2 / n) * (h / 2);
      const inSole = y < b + SOLE;
      if (inSole) x *= 1 + 0.003 / Math.max(0.01, w); // the sole proud of the upper
      let col = white;
      if (inSole) col = soleCol;
      else if (t > 0.86) col = greyToe;
      else if (t < 0.16 && y < b + h * 0.75) col = counter;
      else if (t > 0.4 && t < 0.76 && Math.abs(x) < w * 0.38 && y > b + h * 0.8) col = tongue;
      put(t, x, y, col);
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < segs; i++) {
      const a = r * segs + i;
      const b2 = r * segs + ((i + 1) % segs);
      const c = (r + 1) * segs + i;
      const d = (r + 1) * segs + ((i + 1) % segs);
      index.push(a, b2, c, b2, d, c); // facing out, as the end fans do (wound the other way, the heel's normals cancelled into a hard line)
    }
  }
  // Each end closed with a fan to its middle.
  for (const [r, flip] of [[0, true], [rings, false]] as const) {
    const mid = new THREE.Vector3();
    for (let i = 0; i < segs; i++) mid.add(new THREE.Vector3().fromArray(positions, (r * segs + i) * 3));
    mid.divideScalar(segs);
    positions.push(mid.x, mid.y, mid.z);
    colors.push(colors[(r * segs) * 3], colors[(r * segs) * 3 + 1], colors[(r * segs) * 3 + 2]);
    const m = positions.length / 3 - 1;
    for (let i = 0; i < segs; i++) {
      const a = r * segs + i;
      const b2 = r * segs + ((i + 1) % segs);
      index.push(...(flip ? [m, b2, a] : [m, a, b2]));
    }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shell.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shell.setIndex(index);
  shell.computeVertexNormals();
  // Five laces across the tongue, done up: flat white bars laid on the top at their place.
  const laces = [0.44, 0.5, 0.56, 0.62, 0.68].map((t) => {
    const g = new THREE.BoxGeometry(width(t) * 0.95, 0.0025, 0.007); // low, so they read as laces rather than steps
    g.deleteAttribute('uv'); // merged with the shell, which has none
    const centre = new THREE.Vector3().addScaledVector(fwd, f0 + t * L).addScaledVector(across, sMid);
    centre.y = top(t) + 0.001;
    const slope = Math.atan2(top(t + 0.02) - top(t - 0.02), 0.04 * L);
    g.applyMatrix4(new THREE.Matrix4().makeRotationX(-slope));
    g.applyMatrix4(new THREE.Matrix4().makeBasis(across, up, fwd).setPosition(centre));
    const lace: [THREE.BufferGeometry, string] = [g, '#f5f4f0'];
    return lace;
  });
  return mergeGeometries([shell.toNonIndexed(), painted(laces)]);
}

// How far down her shin (0 her knee, 1 her ankle) her own leg stops being drawn in wellies: well inside the top of a boot you can look down into with bare
// legs, and from just under her knee in long bottoms, which come up out of it as she bends and showed a band of her between the two.
const LEG_STOPS = { bare: 0.36, long: 0.1, boots: 0.62 };

/**
 * What of her is left undrawn inside what she has on, or all of her drawn again: her legs in her wellies, or bare in boots, from `legs` down her shin (null: in
 * neither) and her hands in `gloves`. The boots are stiff and her legs are not, so sat with her toes down her shins and ankles came through them in most
 * seats, and no boot full enough to hide that is a boot's shape; and in the fold of her thumb the glove, out along her skin's own normals, lies under it.
 * Her triangles are all kept, those not drawn put last in the list, as her clothes are fitted round every one of them.
 */
function drawBody(rig: OutfitRig, legs: number | null, gloves: boolean): void {
  const body = bodyMesh(rig);
  const index = body?.geometry.index;
  if (!body || !index) return;
  const geo = body.geometry;
  const was: { legs: number | null, gloves: boolean, of: THREE.BufferAttribute } | undefined = geo.userData.drawn;
  if (was?.of === index && was.legs === legs && was.gloves === gloves) return;
  geo.userData.drawn = { legs, gloves, of: index };
  geo.setDrawRange(0, Infinity);
  if (legs === null && !gloves) return;
  const data = bodyData(rig, body);
  const { verts, bones, boneNames } = data;
  const inside = verts.map(({ rest, weights }, i) => {
    if (gloves && weights.reduce((s, [bi, k]) => s + (/^(Left|Right)Hand/.test(boneNames[bi]) ? k : 0), 0) >= 0.5) return data.paint(i) === 'skin'; // as addGloves covers
    if (legs === null) return false;
    let most = weights[0];
    for (const w of weights) if (w[1] > most[1]) most = w;
    const side = /^(Left|Right)(Leg|Foot|Toe)/.exec(most ? boneNames[most[0]] : '')?.[1];
    const knee = side && bones[`${side}Leg`];
    const ankle = side && bones[`${side}Foot`];
    if (!knee || !ankle) return false;
    let along = 0;
    let long = 0;
    for (let k = 0; k < 3; k++) {
      along += (rest[k] - knee[k]) * (ankle[k] - knee[k]);
      long += (ankle[k] - knee[k]) ** 2;
    }
    return along / long > legs;
  });
  const [drawn, left]: [number[], number[]] = [[], []];
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    (tri.every((i) => inside[i]) ? left : drawn).push(...tri);
  }
  index.copyArray([...drawn, ...left]);
  index.needsUpdate = true;
  geo.setDrawRange(0, drawn.length);
}

const RING_EVEN = { shaft: 0.006, foot: 0.002 }; // m a point of a welly may stand out past those about it in its ring
const RING_STEP = 0.012; // m, and past the one beside it
const HEEL_ROUND = [[0, 0.018], [0.55, 0.015], [0.85, 0.008]]; // the back of a boot's foot, closed and rounded: each ring's share of the first one's size, and m behind it
const ANKLE_BALL = 0.053; // m round her ankle that a boot's foot carries a ball, for the shaft to end on: however she bends it, neither has an open end showing

/** Rubber boots: a shaft fitted round each shin and a chunky foot over the shoe. */
/** The ball round her ankle, without what of it is buried in the boot's foot (`shell`), which nothing ever shows. */
function ankleBall(ankle: THREE.Vector3, shell: THREE.BufferGeometry): THREE.BufferGeometry {
  const ball = new THREE.SphereGeometry(ANKLE_BALL, 14, 10).translate(ankle.x, ankle.y, ankle.z).deleteAttribute('uv');
  const foot = Array.from(shell.toNonIndexed().attributes.position.array);
  const { position, normal } = ball.attributes;
  const buried = Array.from({ length: position.count }, (_, i) => insideOf(
    [position.getX(i), position.getY(i), position.getZ(i)], [normal.getX(i) + 1.3e-4, normal.getY(i) + 0.7e-4, normal.getZ(i) - 0.9e-4], foot, -1, 0.5));
  const all = Array.from(ball.getIndex()?.array ?? []);
  ball.setIndex(all.filter((_, k) => !all.slice(k - (k % 3), k - (k % 3) + 3).every((i) => buried[i])));
  return ball;
}

function addWellies(rig: OutfitRig, color: string, socks: string | null | undefined = null): void {
  const mesh = bodyMesh(rig);
  if (!mesh) return;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, side: THREE.DoubleSide });
  const socked = socks ? sockedWellyMaterial() : null; // with socks folded over their tops (#183), drawn with the shaft
  for (const side of ['Left', 'Right']) {
    if (!rig.bones[`${side}Leg`] || !rig.bones[`${side}Foot`]) continue;
    const knee = bonePos(rig, `${side}Leg`);
    const ankle = bonePos(rig, `${side}Foot`);
    // Shaft from a little below the knee to the ankle, flared at the top so the jeans tuck in rather than poke out. It ends in a circle there, on the ball of the
    // boot's foot: it went 6.5 cm past and flared to hide the foot's open heel, and with her ankle bent as she rides both ends stood open behind it.
    const end = ankle.clone().addScaledVector(ankle.clone().sub(knee).normalize(), 0.065);
    const at = knee.distanceTo(ankle) / knee.distanceTo(end);
    // Short reach so the other leg isn't caught; outermost so the jeans hem tucks inside.
    let geo = fittedShell(rig, mesh, knee, end, [0.24, 0.3, 0.45, 0.6, 0.75, at], wellyShaft, { segments: 16, fallback: 0.05, reach: 0.1, outermost: true, even: RING_EVEN.shaft, ball: ANKLE_BALL * 0.99 });
    if (socks) {
      const rubber = geo.toNonIndexed();
      const c = new THREE.Color(color);
      const n = rubber.attributes.position.count;
      rubber.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
      rubber.setAttribute('rough', new THREE.Float32BufferAttribute(new Array(n).fill(0.42), 1));
      geo = mergeGeometries([rubber, sockGeometry(rig, mesh, knee, end, socks)]);
    }
    const shaft = new THREE.Mesh(geo, socked ?? mat); // (made when she has socks)
    shaft.name = `${side.toLowerCase()}Welly`;
    attachToBone(rig, shaft, `${side}Leg`);

    // Boot foot: from behind the heel to past the toe, a little proud of the shoe.
    const toeName = rig.bones[`${side}Toe_End`] ? `${side}Toe_End` : `${side}ToeBase`;
    if (!rig.bones[toeName]) continue;
    const toe = bonePos(rig, toeName);
    const along = toe.clone().sub(ankle);
    const heel = ankle.clone().addScaledVector(along, -0.28);
    heel.y = Math.min(heel.y, toe.y + 0.03);
    // Rounded toe: don't let the shell taper to a point at the front.
    const shell = fittedShell(rig, mesh, heel, toe, [0, 0.15, 0.4, 0.65, 0.85, 0.95, 1], (t, r) => Math.max(Math.min(r, 0.07), t > 0.6 ? 0.03 : 0) + 0.008 + (t < 0.3 ? 0.01 : 0) - (t > 0.95 ? 0.012 : 0), {
      segments: 14,
      capEnd: true,
      capStart: true,
      fallback: 0.035,
      even: RING_EVEN.foot,
    });
    const ball = ankleBall(ankle, shell);
    const foot = new THREE.Mesh(mergeGeometries([ball, shell]), mat);
    foot.name = `${side.toLowerCase()}WellyFoot`;
    attachToBone(rig, foot, `${side}Foot`);
  }
}

/**
 * Dresses her: recolours the body's palette and fits the garments. `garments: false` leaves the fitting for later (refitOutfit),
 * for a girl whose shirt colour and buttons are dealt straight after she's made, so they're only fitted once.
 */
/**
 * Whether a role's outfit (npc/roles.ts builds it loosely, as `RoleOutfit`) can be worn: its colours, if any, are every one a colour, as the recolouring
 * reads them. Checked where a role's outfit is put on a rig (the neighbour, Bev), rather than asserted.
 */
export const isOutfit = (o: object): o is Outfit =>
  !('colors' in o) || o.colors === undefined || (typeof o.colors === 'object' && o.colors !== null && Object.values(o.colors).every((c) => typeof c === 'string'));

export function applyOutfit(rig: OutfitRig, outfit: Outfit, options: { garments?: boolean } = {}): void {
  whileDressing(() => dressFor(rig, outfit, options));
}

function dressFor(rig: OutfitRig, outfit: Outfit, { garments = true }: { garments?: boolean } = {}): void {
  rig.root.updateMatrixWorld(true);
  rig.outfitParts = [];
  rig.wardrobe = null;
  dropKeptOff(rig);
  rig.ownHead = null;
  const body = bodyMesh(rig);
  if (body && outfit.polo) cutNeckline(rig, body, poloNeckPaint(rig, body));
  rig.model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = standardOf(o); // her model's own, as it was loaded
    if (outfit.colors && mat.map) {
      mat.userData.baseMap ??= mat.map; // kept so the shirt can be recoloured later
      mat.map = recolourTexture(mat.userData.baseMap, bodyColours(outfit));
    }
    // The FBX conversion left the clothes slightly metallic; fabric isn't.
    mat.metalness = 0;
    mat.roughness = 0.85;
    mat.needsUpdate = true;
  });
  if (garments) addGarments(rig, outfit);
  rig.model.traverse(ownShadowMaterial);
  rig.wardrobe = null; // dressed outside a refit, so the next one fits her afresh, as it always has
}

/** The outfit with the polo (and the shirt paint under it) in another colour, e.g. a number like a quad's 0xe9c21b. */
export function withShirt<O extends Outfit>(outfit: O, color: string | number): O {
  const hex = typeof color === 'number' ? `#${color.toString(16).padStart(6, '0')}` : color;
  return { ...outfit, colors: { ...outfit.colors, shirt: hex }, ...(outfit.polo ? { polo: hex } : {}) };
}

/**
 * The body's palette for an outfit: under a crop-top her shirt band is her skin (her top half is bare). Under anything worn over
 * or in place of the polo (a plaid buttoned or open, a second polo, a shirt and tie), it is the outer top's colour: where her
 * body comes through everything (round her armpits and the backs of her arms) that top is outermost, and wherever the polo
 * shows (down an open plaid's front, at the second polo's sleeves) the polo covers her.
 */
export function bodyColours(outfit: Outfit): Record<string, string> {
  // Under long bottoms her legs are painted, so nothing of her skin shows at a bend: their colour over trainers, and tucked into her wellies the
  // wellies' (her legs reach below the jeans inside them, and came through the welly at her ankle as specks of blue). In trainers her feet are white.
  const colors = outfit.colors;
  const long = bottomsOf(outfit.style) !== 'shorts' && colors?.trousers;
  const bottomColours: Record<string, string> = BOTTOM_COLOURS;
  const legs: Record<string, string> = long && colors ? { trousers: outfit.style?.trainers || !colors.shoes ? bottomColours[bottomsOf(outfit.style)] : colors.shoes } : {};
  const feet: Record<string, string> = outfit.style?.trainers && outfit.colors?.shoes ? { shoes: TRAINER_COLOUR } : {};
  // In a boiler suit (#185) her body is painted the suit's colour wherever it could come through: her top half and her legs.
  const suit: Record<string, string> = outfit.overalls ? { shirt: outfit.overalls, trousers: outfit.overalls } : {};
  return { ...topColours(outfit), ...legs, ...feet, ...suit };
}

/** A value the JavaScript read as there, failing as it did where it isn't. */
function there<T>(x: T | null | undefined, what: string): T {
  if (x == null) throw new TypeError(`${what} is missing`);
  return x;
}

function topColours(outfit: Outfit): Record<string, string> | undefined {
  const style = outfit.style;
  const kind = style?.kind;
  if (!style) return outfit.colors; // (no kind)
  if (kind === 'cropTop') return { ...outfit.colors, shirt: 'skin' };
  if (kind === 'plaid') return { ...outfit.colors, shirt: there(style.plaid, 'a plaid\'s colours')[0] };
  if (kind === 'doublePolo' && style.over) return { ...outfit.colors, shirt: style.over };
  if (kind === 'shirtTie') return { ...outfit.colors, shirt: style.shirt ?? '#f4f3ef' };
  if (kind === 'cardigan') return { ...outfit.colors, shirt: style.cardigan ?? '#d6c8a8' }; // outermost wherever her body could come through (#868)
  if (kind === 'rugby') return { ...outfit.colors, shirt: style.rugby?.[0] ?? '#1f2d4f' }; // its first hoop's colour (#869)
  return outfit.colors;
}

/** Puts her in the day's outfit (outfits.js: what she has on top), repainting the body under it and refitting. */
export function restyle<O extends Outfit>(rig: OutfitRig, outfit: O, style: OutfitStyle): O {
  const next = { ...outfit, style };
  repaint(rig, next);
  refitOutfit(rig, next);
  return next;
}

function repaint(rig: OutfitRig, outfit: Outfit): void {
  rig.model.traverse((o) => {
    const base: unknown = o instanceof THREE.Mesh && oneMaterial(o).userData.baseMap;
    if (!(o instanceof THREE.Mesh) || !base) return;
    if (!(base instanceof THREE.Texture)) throw new TypeError('repaint: her kept texture is not one');
    const mat = standardOf(o); // her body's, which has its baseMap
    if (!mat.map) throw new TypeError('repaint: her paint has no map to let go');
    mat.map.dispose();
    mat.map = recolourTexture(base, bodyColours(outfit));
    mat.needsUpdate = true;
  });
}

/** The outfit with a jumper over it (a colour), or with it taken off (null). */
export function withJumper<O extends Outfit>(outfit: O, color: string | null | undefined): Omit<O, 'jumper'> & { jumper?: string } {
  const { jumper: _jumper, ...rest } = outfit;
  return color ? { ...rest, jumper: color } : rest;
}

/** The outfit with a wax jacket over it (a colour), or with it taken off (null). */
export function withCoat<O extends Outfit>(outfit: O, color: string | null | undefined): Omit<O, 'coat'> & { coat?: string } {
  const { coat: _coat, ...rest } = outfit;
  return color ? { ...rest, coat: color } : rest;
}

/**
 * The outfit with her boiler suit on (a colour, #185), or taken off (null). While it is on, a jumper, gilet or wax jacket she has is hung
 * up rather than drawn (it comes back with the suit off), and her own bottoms are inside the suit's legs.
 */
export function withOveralls<O extends Outfit>(outfit: O, color: string | null | undefined): Omit<O, 'overalls'> & { overalls?: string } {
  const { overalls: _overalls, ...rest } = outfit;
  return color ? { ...rest, overalls: color } : rest;
}

/**
 * The outfit with her jumper tied round her waist (a colour, #186) rather than on, or untied (null). Not drawn under a wax jacket or a
 * boiler suit, which would cover it.
 */
export function withTiedJumper<O extends Outfit>(outfit: O, color: string | null | undefined): Omit<O, 'jumperTied'> & { jumperTied?: string } {
  const { jumperTied: _jumperTied, ...rest } = outfit;
  return color ? { ...rest, jumperTied: color } : rest;
}

/** The outfit with her sleeves pushed or rolled up (#186, sleeves.js), or down: a jumper's pushed up, a done-up shirt's rolled. */
export function withSleevesUp<O extends Outfit>(outfit: O, up: unknown): Omit<O, 'sleevesUp'> & { sleevesUp?: boolean } {
  const { sleevesUp: _sleevesUp, ...rest } = outfit;
  return up ? { ...rest, sleevesUp: true } : rest;
}

/**
 * Her coat's hood up over her head, or down her back (no refit: both are built with the coat, one shown). Up, her hair is
 * squashed in under it (the hair's points moved inside the hood), and let out again when it comes down.
 */
export function setHood(rig: OutfitRig, up: boolean): void {
  settleHead(rig, up);
}

/** Her hair's points and where each goes squashed inside the hood (`shape`, hood.js). */
function hairUnderHood(rig: OutfitRig, shape: HoodShape): PressedHair {
  return pressHair(rig, (q) => new THREE.Vector3().fromArray(intoHood(q.toArray(), shape)));
}

/** Puts her in the same outfit with a different shirt, once the colour is known. */
export function reshirt<O extends Outfit>(rig: OutfitRig, outfit: O, color: string | number): O {
  const next = withShirt(outfit, color);
  repaint(rig, next);
  refitOutfit(rig, next);
  return next;
}

/**
 * Her body as plain data for polo.js: each vertex's position as stored (`bind`, a T-pose turned a quarter round) and as she
 * stands (`rest`), both in root space, its normal, skin weights and `skin`, the map from one to the other. Needs her in her
 * rest pose. `cover`: her body as her tops are cut from it, one sheet over her bust bridged across her cleavage and falling from
 * under each breast (figure.js, bustPatch.js coverBust; #1143), where she has one.
 */
export function bodyData(rig: BodyRig, body: THREE.SkinnedMesh, { cover = false }: { cover?: boolean } = {}): DressBody {
  const key = cover ? 'cover' : 'own';
  if (rig.bodyData) return rig.bodyData[key]; // in the worker, as the page sent it (fitter.js)
  const kept = dressing?.get(body)?.[key];
  if (kept) return kept;
  const made = freshBodyData(pageRig(rig), body, cover);
  if (dressing) dressing.set(body, { ...dressing.get(body), [key]: made });
  return made;
}

/** Whether a rig is hers on the page rather than the worker's stand-in (fitter.ts), which holds her body data and bones' names alone. */
const isPageRig = (rig: BodyRig): rig is OutfitRig => rig.root instanceof THREE.Object3D && rig.model instanceof THREE.Object3D;

/** Her rig on the page: the worker's stand-in is never asked for more than it holds (the JavaScript would have failed on it). */
function pageRig(rig: BodyRig): OutfitRig {
  if (!isPageRig(rig)) throw new TypeError('the worker\'s stand-in rig was asked for what only her rig on the page has');
  return rig;
}

/** Her body data worked out while she is dressed: her own and covered, and her hair's points alone, by mesh. */
interface Dressing { own?: DressBody, cover?: DressBody }

// While she is being dressed, her body data worked out once and shared by every top, collar and trim (#1143): she doesn't move in
// between, and from the covered body it took about 0.1 s each time. What moves her points or repaints her (her hair tied back, her
// neckline cut) drops her from it.
let dressing: Map<THREE.Object3D, Dressing> | null = null;
function whileDressing<T>(fn: () => T): T {
  const was = dressing;
  dressing = new Map();
  try {
    return fn();
  } finally {
    dressing = was;
  }
}

/**
 * Her body data as bodyData has it. `hairOnly`: her points painted hair alone are worked out (the rest left out of `verts`; hairMask, read
 * once), with nothing that needs all of them (#1642: her hair under a hood, which needs a twentieth of her and took 50 ms worked out whole).
 */
function freshBodyData(rig: OutfitRig, body: THREE.SkinnedMesh, cover: boolean): DressBody;
function freshBodyData(rig: OutfitRig, body: THREE.SkinnedMesh, cover: boolean, hairOnly: true): HairBody;
function freshBodyData(rig: OutfitRig, body: THREE.SkinnedMesh, cover: boolean, hairOnly = false): DressBody | HairBody {
  rig.root.updateMatrixWorld(true);
  const only = hairOnly ? hairMask(body) : null;
  body.skeleton.update();
  const g = body.geometry;
  const c: CoverArrays | null = cover ? body.userData.cover : null;
  const arr = (a: ArrayLike<number>, n: number): PointReader => ({
    count: a.length / n, getComponent: (i, k) => a[i * n + k], getX: (i) => a[i * n], getY: (i) => a[i * n + 1], getZ: (i) => a[i * n + 2],
  });
  const pos = c ? arr(c.position, 3) : g.attributes.position;
  const nrm = c ? arr(c.normal, 3) : g.attributes.normal;
  const si = c ? arr(c.skinIndex, 4) : g.attributes.skinIndex;
  const sw = c ? arr(c.skinWeight, 4) : g.attributes.skinWeight;
  const toRoot = rig.root.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const fromRoot = toRoot.clone().invert();
  const bm = body.skeleton.boneMatrices;
  if (!bm) throw new TypeError('freshBodyData: her skeleton has no bone matrices (it was updated just now)');
  const v = new THREE.Vector3();
  const sum = new THREE.Matrix4();
  const verts: (GarmentVert | null)[] = [];
  for (let i = 0; i < pos.count; i++) {
    if (only && !only[i]) {
      verts.push(null);
      continue;
    }
    const bind = v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(toRoot).toArray();
    const normal = v.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).transformDirection(toRoot).toArray();
    const weights: number[][] = [];
    const acc = new Array(16).fill(0);
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (!w) continue;
      const b = si.getComponent(i, k);
      weights.push([b, w]);
      for (let e = 0; e < 16; e++) acc[e] += w * bm[b * 16 + e];
    }
    const e = sum.fromArray(acc).premultiply(body.bindMatrixInverse).multiply(body.bindMatrix).premultiply(toRoot).multiply(fromRoot).elements;
    const skin = [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
    // The matrices once, not per point; the covered body isn't her geometry, so it is carried by its own skin.
    const rest = c
      ? [0, 1, 2].map((r) => skin[r * 4] * bind[0] + skin[r * 4 + 1] * bind[1] + skin[r * 4 + 2] * bind[2] + skin[r * 4 + 3])
      : body.getVertexPosition(i, v).applyMatrix4(toRoot).toArray();
    verts.push({ bind, rest, normal, weights, skin });
  }
  if (only) return { verts, paint: (i) => (only[i] ? 'hair' : 'other'), fromRoot };
  const all = verts.filter((vert): vert is GarmentVert => vert !== null); // (every one of them: none is left out but by `only`)
  const named: Record<string, V3> = {};
  for (const name of Object.keys(rig.bones)) named[name] = bonePos(rig, name).toArray();
  if (!hasNeck(named)) throw new TypeError('freshBodyData: her rig has no Neck bone');
  const bones = named;
  // Each bone's own skin, as a point it carries alone has it: a top that leaves her arms bare is carried by her body alone (polo.js, `armless`).
  const boneSkins = body.skeleton.bones.map((_, b) => {
    const e = sum.fromArray(bm.slice(b * 16, b * 16 + 16)).premultiply(body.bindMatrixInverse).multiply(body.bindMatrix).premultiply(toRoot).multiply(fromRoot).elements;
    return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
  });
  const pal = paletteUv(body, c);
  const bands = Object.entries(PALETTE);
  const paint = (i: number): string => bands.find(([, c]) => pal?.is(i, c))?.[0] ?? 'other';
  // The top of the shorts as she stands: where the old shorts' top (1 cm above her spine bone, in the stored pose) comes to.
  const waist = (rig.bones.Spine ? bonePos(rig, 'Spine') : bonePos(rig, 'Hips')).y - 0.012;
  const split = !!g.userData.split; // already split and rounded at load (smoothBody.js)
  // The middle of her front as she stands: her points on the model's mirror line (stored, as a T-pose), wherever her pose has
  // carried them. She stands turned a little, so at her bust it is about 3 cm to her left of her neck: a placket laid straight
  // down from her neck ran over her right breast and cut an open V down its inner side (#1134).
  const bindBone = (name: string): THREE.Vector3 | null => {
    const i = body.skeleton.bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[i].clone().invert()).applyMatrix4(toRoot);
  };
  const [hipsAt, leftAt, rightAt] = ['Hips', 'LeftArm', 'RightArm'].map(bindBone);
  const across = hipsAt && leftAt && rightAt ? leftAt.clone().sub(rightAt).normalize() : null;
  const onMirror = across && hipsAt ? all.map((vert) => Math.abs(new THREE.Vector3().fromArray(vert.bind).sub(hipsAt).dot(across)) < 0.002) : [];
  const middle = frontMiddle(all, (i) => onMirror[i], bones.Neck);
  // `mirror` kept so the worker can draw `middle` again from the same points (#1641, packedBodyData).
  return { verts: all, covered: !!c, index: c ? [...c.index] : g.index ? [...g.index.array] : [...Array(pos.count).keys()], boneNames: body.skeleton.bones.map((b) => b.name), bones, boneSkins, paint, waist, fromRoot, split, middle, mirror: onMirror };
}

/** Whether her bones' places include her neck's, which her tops are cut from. */
const hasNeck = (b: Record<string, V3>): b is Record<string, V3> & { Neck: V3 } => Array.isArray(b.Neck);

/** An array read point by point as a geometry's attribute is (freshBodyData, for her covered body's arrays). */
interface PointReader { count: number, getComponent(i: number, k: number): number, getX(i: number): number, getY(i: number): number, getZ(i: number): number }

/** The body's paint under the polo garment: shirt up to a little below the garment's neckline, skin above, so none shows. */
function poloNeckPaint(rig: OutfitRig, body: THREE.SkinnedMesh): NeckLine | null {
  if (!rig.bones.Neck || !rig.bones.LeftArm || !rig.bones.RightArm) return null;
  const data = bodyData(rig, body);
  const { neckField } = poloFields(data);
  const neck = data.bones.Neck;
  return {
    above: (i) => neckField(data.verts[i]) + 0.006,
    near: (i) => {
      const r = data.verts[i].rest;
      return Math.hypot(r[0] - neck[0], r[2] - neck[2]) < 0.12 && r[1] > neck[1] - 0.1;
    },
  };
}

/** Stitching for the placket, drawn once: tonal thread down both long edges and a box across the bottom. */
let placketStitchMap: THREE.CanvasTexture | null = null;
const STITCH_BASE = 0.8; // the texture's ground (sRGB); the material colour is divided by its linear value so the fabric matches the shirt
function placketStitches(): THREE.CanvasTexture {
  if (placketStitchMap) return placketStitchMap;
  const w = 64;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = context2d(canvas);
  const ground = Math.round(255 * STITCH_BASE);
  ctx.fillStyle = `rgb(${ground},${ground},${ground})`;
  ctx.fillRect(0, 0, w, h);
  // A little shading towards the long edges, where it turns down.
  for (const [x, a] of [[0, 0.22], [2, 0.12], [w - 2, 0.12], [w - 1, 0.22]]) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.fillRect(x, 0, 1, h);
  }
  ctx.strokeStyle = 'rgb(250,250,250)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 2.5]);
  const edge = 7;
  ctx.beginPath();
  ctx.moveTo(edge, 0);
  ctx.lineTo(edge, h - 9);
  ctx.lineTo(w - edge, h - 9);
  ctx.lineTo(w - edge, 0);
  ctx.moveTo(edge, h - 16);
  ctx.lineTo(w - edge, h - 16);
  ctx.stroke();
  // A shadow along the bottom where it sits on the shirt.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, h - 2, w, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  placketStitchMap = tex;
  return tex;
}

let zipMap: THREE.CanvasTexture | null = null;
/** A zip up the front of a jacket (#1553): two dark woven tapes and the silver teeth between them, a repeat down it. In its own colours. */
function zipTape(): THREE.CanvasTexture {
  if (zipMap) return zipMap;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = context2d(canvas);
  ctx.fillStyle = '#25272b';
  ctx.fillRect(0, 0, 64, 512);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 0; y < 512; y += 4) ctx.fillRect(0, y, 64, 1);
  ctx.fillStyle = '#111214'; // the shadow the teeth stand in
  ctx.fillRect(19, 0, 26, 512);
  // About 5 mm a tooth on the jacket: finer, as a real one's are, they ran together into a line from two metres.
  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = '#b9bcc0';
    ctx.fillRect(22, y, 13, 4);
    ctx.fillStyle = '#9a9da2';
    ctx.fillRect(29, y + 4, 13, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = 8;
  zipMap = tex;
  return tex;
}

let hornMap: THREE.CanvasTexture | null = null;
/** The post's horn as a sewn badge (#1553), the roundel on her van's doors (world/postHorn.ts). */
function hornLogo(): THREE.CanvasTexture {
  if (hornMap) return hornMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  drawHorn(context2d(canvas), 64, 64, 62 / HORN_RADIUS);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  hornMap = tex;
  return tex;
}

/** A skinned mesh from polo.js's arrays (bind frame, root space), bound to her skeleton like her body. */
function skinnedFromArrays(
  rig: BodyRig,
  body: THREE.SkinnedMesh,
  data: { fromRoot: THREE.Matrix4 },
  name: string,
  { positions, normals, weights, colors, uvs, index }: GarmentArrays,
  material: Recipe | THREE.Material,
): THREE.Mesh {
  const P: number[] = [];
  const N: number[] = [];
  const SI: number[] = [];
  const SW: number[] = [];
  const v = new THREE.Vector3();
  positions.forEach((p, i) => {
    P.push(...v.fromArray(p).applyMatrix4(data.fromRoot).toArray());
    N.push(...v.fromArray(normals[i]).transformDirection(data.fromRoot).toArray());
    const w = weights[i];
    for (let k = 0; k < 4; k++) {
      SI.push(w[k]?.[0] ?? 0);
      SW.push(w[k]?.[1] ?? 0);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (uvs) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(index);
  if (recording) {
    // In the worker: its geometry alone, its material a recipe, made into her mesh on the page (fitter.js).
    const mesh = new THREE.Mesh(geo);
    mesh.name = name;
    mesh.userData.recipe = material;
    mesh.userData.fitId = ++fitIds;
    rig.outfitParts.push(mesh);
    return mesh;
  }
  const mesh = skinnedOn(body, geo, makeMaterial(material), name);
  parentOf(body).add(mesh);
  rig.outfitParts.push(mesh);
  return mesh;
}

/** A garment's arrays from polo.ts and the rest (bind frame, root space): each point, its normal and skinning, its colour or uv, and its triangles. */
interface GarmentArrays { positions: V3[], normals: V3[], weights: number[][][], colors?: number[] | null, uvs?: number[] | null, index: number[] }

/** Her body's parent, which her garments are put beside her body under (the JavaScript added them without asking whether she had one). */
function parentOf(body: THREE.Object3D): THREE.Object3D {
  if (!body.parent) throw new TypeError('her body is under nothing to put a garment beside it');
  return body.parent;
}

/** A garment's geometry as a mesh bound to her skeleton as her body is, not yet put under her (the caller adds it beside her body). */
export function skinnedOn(body: THREE.SkinnedMesh, geo: THREE.BufferGeometry, material: THREE.Material, name: string): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.position.copy(body.position);
  mesh.quaternion.copy(body.quaternion);
  mesh.scale.copy(body.scale);
  mesh.bind(body.skeleton, body.bindMatrix);
  return mesh;
}

/**
 * A knitted top as a garment (polo.js): her torso and arms rounded and cut along smooth lines. The polo (POLO) has a round neck
 * at the base of hers, short sleeves and its hem tucked into her shorts, with a stitched placket and three buttons; the jumper
 * (JUMPER) goes over it, to her wrists and over the shorts.
 */
/** A top's colour: one, or a plaid's or a rugby shirt's colours. */
type TopColour = string | string[];

/** A top's cut (polo.ts), and a quilted one's quilting. */
type TopSpec = TopCut & { quiltKind?: string };

/** How a piece cut from a top's cloth draws it: along its own uv (a collar), or plain (no hoops or suit's marks). */
interface FabricCut { along?: boolean, plain?: boolean }

/** Where a button or slit is on a top and its triangles, so one over it can hide those it covers (hideUnder). */
interface Stud { centre: V3, from: number, to: number, cuff: boolean }

/** A top as addTop made it: what later pieces cut against it read. */
export interface TopMade extends Made {
  data: DressBody;
  built: BuiltTop;
  spec: TopSpec;
  fabric(cut?: FabricCut): Recipe;
  tint: THREE.Color;
  mesh: THREE.Mesh;
}

/** A piece as a top (addTop made it): one built here on the page or in the worker, never one kept as its build alone (adoptGarment). */
const isTopMade = (m: Made): m is TopMade => !!(m.data && m.built && m.spec && m.fabric && m.tint && m.mesh);

/** A piece read as a top, failing as the JavaScript did on anything else. */
function topOf(m: Made | null | undefined): TopMade {
  if (!m || !isTopMade(m)) throw new TypeError('a top was wanted, and this piece is not one');
  return m;
}

/** The cloth a piece lies on: a top's as built, or a collar's or other piece's own. */
function shellOf(piece: Made): GarmentMesh {
  if (piece.built) return piece.built.shell;
  if (!hasCloth(piece)) throw new TypeError('a piece with no cloth to lie on');
  return piece;
}

/** Whether a piece is cloth itself (a collar, a bib): its own points and triangles. */
const hasCloth = (piece: Made): piece is Made & GarmentMesh => !!piece.verts && !!piece.tris;

/** A logo's cut on her top, and a badge's colours, a firm's word or its own thread (addLogo). */
type LogoSpec = Partial<LogoCut> & { colours?: string[], text?: string, thread?: string };

/** A piece laid on her cloth with its shading (a pocket, the straw on a gilet). */
interface ShadedPiece { verts: { bind: V3, weights: number[][] }[], tris: number[][], shade?: number[] }

/** A piece's shading, which every one drawn in shades has (the JavaScript read it without asking). */
const shadeOf = (piece: { shade?: number[] }): number[] => there(piece.shade, 'a piece\'s shading');

/** One colour for a top, which is the only kind a top not a plaid or hooped is given. */
function colourOf(c: TopColour | null | undefined): string | undefined {
  if (Array.isArray(c)) throw new TypeError('a plain top given a plaid\'s colours');
  return c ?? undefined; // (none: three's white)
}

/** A plaid's or a rugby shirt's colours. */
function coloursOf(c: TopColour | null | undefined): string[] {
  if (!Array.isArray(c)) throw new TypeError('a plaid or hooped top given one colour');
  return c;
}

function addTop(rig: BodyRig, name: string, color: TopColour | null | undefined, spec: TopSpec): TopMade | undefined {
  const body = bodyMesh(rig);
  const needs = ['Neck', 'Spine', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand'];
  if (!body || !needs.every((b) => rig.bones[b])) return;
  // Cut from her covered body: bridged across her cleavage and falling from under each breast, the same under every layer.
  const data = bodyData(rig, body, { cover: true });
  const built = buildTop(data, spec);
  const { shell, shade, placket, vee } = built;
  // The polo matches the shirt colour the body is painted under it; the jumper is its own colour, as before. A plaid's colour is
  // its check, drawn by its material, so its shading is all the vertices carry.
  // A rugby shirt's hoops are drawn by its material too (#869), and its collar, placket and cuffs are plain white twill.
  const tint = new THREE.Color(spec.plaid || spec.hoops ? '#ffffff' : colourOf(color));
  const shading: number[] = [];
  for (const k of shade) shading.push(tint.r * k, tint.g * k, tint.b * k);
  // Its material as a recipe (makeMaterial), so it can be fitted in the worker (#1641).
  const at = fromRootOf(data);
  const fabric = (cut: FabricCut = {}): Recipe =>
    spec.plaid
      ? ['plaid', coloursOf(color), at, { vertexColors: true, roughness: spec.roughness, side: THREE.DoubleSide }, cut]
      : spec.hoops && !cut.along && !cut.plain
        ? ['hoop', coloursOf(color), spec.hoop, { vertexColors: true, roughness: spec.roughness, side: THREE.DoubleSide }]
      : spec.quilt && !cut.along
        ? ['gilet', at, spec.quiltKind, { vertexColors: true, roughness: spec.roughness, side: THREE.DoubleSide }]
        : spec.suit && !cut.plain
          ? ['suit', at, { vertexColors: true, roughness: spec.roughness, side: THREE.DoubleSide }]
          : spec.rib
            ? ['rib', at, { vertexColors: true, roughness: spec.roughness, side: THREE.DoubleSide }]
            : ['standard', { vertexColors: true, roughness: spec.roughness ?? (spec === JUMPER ? 0.97 : 0.92), side: THREE.DoubleSide }];
  const made: TopMade = {
    data,
    built,
    spec,
    fabric,
    tint,
    mesh: skinnedFromArrays(
      rig,
      body,
      data,
      name,
      { positions: shell.verts.map((q) => q.bind), normals: shell.normals, weights: shell.verts.map((q) => q.weights), colors: shading, index: shell.tris.flat() },
      fabric(),
    ),
  };
  if (vee && spec.inset !== false) {
    // Her skin in the V of the open neck, her own flat faces in her skin's colour.
    // Cut from her real body, not the covered one: through the V you see her cleavage, behind the cloth bridged across it.
    const own = bodyData(rig, body);
    const inset = buildInset(own, vee, spec);
    made.inset = inset;
    const [r, g, b] = PALETTE.skin.map((c) => c / 255);
    const skin = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
    const shading: number[] = [];
    for (const k of there(inset.shade, 'the inset\'s shading')) shading.push(skin.r * k, skin.g * k, skin.b * k);
    const veeMesh = skinnedFromArrays(
      rig,
      body,
      own,
      'poloVee',
      { positions: inset.verts.map((q) => q.bind), normals: inset.verts.map((q) => q.normal), weights: inset.verts.map((q) => q.weights), colors: shading, index: inset.tris.flat() },
      // Smooth, with her own normals, as her body is drawn: flat, its facets and the line where her breasts meet in her cleavage
      // showed hard across the open V (#1497).
      // Drawn a hair nearer than its depth: at a crease its lift leans off her faces to a tenth of a millimetre, and her body under it,
      // painted the polo's colour, flickered through as she shook (#1687). Face on, far short of the 4 mm out to the polo's cloth.
      // Both sides: under the cloth, deep in the crease under her bust where you look down an open neck, a few of its pieces are
      // turned over by the lift, and drawn one side only they left a hole onto her body, painted the polo's colour (#1726).
      ['standard', { vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }],
    );
    // Her body under it is painted the polo's colour: it shakes with her body's own weights, blended across her faces as her body's
    // are, or a few millimetres' difference brought the colour through it (bodyShakeView.js, #1687).
    veeMesh.userData.shakeFrom = inset.verts.map((q) => q.from ?? []);
  }
  if (built.logo) {
    const logo = there(spec.logo, 'its logo'); // (a logo is built from it)
    addLogo(rig, body, data, built.logo, tint, logo.badge ? { ...logo, colours: coloursOf(color) } : logo, logo.badge || logo.horn ? `${name}Logo` : 'poloLogo');
  }
  if (built.pocket) {
    // A shirt's chest pocket, in the shirt's cloth, its edges and hem a shade darker.
    const pk = built.pocket;
    const shading: number[] = [];
    for (const k of shadeOf(pk)) shading.push(tint.r * k, tint.g * k, tint.b * k);
    const index = pk.tris.flat();
    const positions = pk.verts.map((q) => q.bind);
    skinnedFromArrays(rig, body, data, `${name}Pocket`, { positions, normals: smoothArrayNormals(positions, index), weights: pk.verts.map((q) => q.weights), colors: shading, index }, fabric());
  }
  if (built.pockets?.length && !spec.quilt) {
    // Patch pockets and their flaps (a boiler suit's, #185) in the top's own cloth, one mesh, their edges and hems a shade darker.
    const positions: V3[] = [];
    const weights: number[][][] = [];
    const colors: number[] = [];
    const index: number[] = [];
    for (const pk of built.pockets) {
      const base = positions.length;
      const shade = shadeOf(pk);
      pk.verts.forEach((q, k) => {
        positions.push(q.bind);
        weights.push(q.weights);
        colors.push(tint.r * shade[k], tint.g * shade[k], tint.b * shade[k]);
      });
      for (const t of pk.tris) index.push(...t.map((i) => i + base));
    }
    const pockets = skinnedFromArrays(rig, body, data, `${name}Pockets`, { positions, normals: smoothArrayNormals(positions, index), weights, colors, index }, fabric({ plain: true }));
    if (spec.rib) setRibAt(pockets, built.pockets.flatMap((pk) => pk.verts)); // knitted patches, ribbed as the cardigan is
  }
  if (spec.rib) setRibAt(made.mesh, shell.verts);
  if (spec.hoops) made.mesh.geometry.setAttribute('hoopAt', new THREE.Float32BufferAttribute(shell.verts.flatMap((v) => v.hoop ?? [0, 0]), 2)); // polo.js hoopCoords (#869)
  if (spec.suit) finish(rig, made.mesh, ['suit']);
  if (spec.quilt) {
    // Its dirt is measured from its own hem to its top, and its quilting about her middle (giletMaterial), in its axes as the material has them.
    const u = giletAxes(data);
    const at = (q: V3): number => new THREE.Vector3().fromArray(q).applyMatrix4(data.fromRoot).dot(u.up) * u.metre;
    const heights = shell.verts.map((q) => at(q.bind));
    const neck = new THREE.Vector3().fromArray(data.bones.Neck).applyMatrix4(data.fromRoot).multiplyScalar(u.metre);
    finish(rig, made.mesh, ['quilt', Math.min(...heights), Math.max(...heights), neck.dot(u.across), neck.dot(u.front)]);
    // Its pockets (welts in its own cloth, unquilted, their openings dark) and a few bits of straw caught on it (gilet.js), as one mesh, one draw.
    const straw = buildStraw(shell, { seed: [...there(color, 'a gilet\'s colour')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) });
    const hay = new THREE.Color(STRAW_COLOUR);
    const positions: V3[] = [];
    const weights: number[][][] = [];
    const colors: number[] = [];
    const index: number[] = [];
    const add = (piece: ShadedPiece, tone: THREE.Color): void => {
      const base = positions.length;
      const shade = shadeOf(piece);
      piece.verts.forEach((q, k) => {
        positions.push(q.bind);
        weights.push(q.weights);
        colors.push(tone.r * shade[k], tone.g * shade[k], tone.b * shade[k]);
      });
      for (const t of piece.tris) index.push(...t.map((i) => i + base));
    };
    for (const pk of built.pockets ?? []) add(pk, tint);
    add(straw, hay);
    skinnedFromArrays(rig, body, data, `${name}Pockets`, { positions, normals: smoothArrayNormals(positions, index), weights, colors, index }, ['standard', { vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }]);
  }
  if (!placket) return made;

  // The placket, stitched, and its buttons (a second mesh, the holes coloured in).
  const index = placket.tris.flat();
  made.placketMesh = skinnedFromArrays(
    rig,
    body,
    data,
    `${name}Placket`,
    { positions: placket.verts.map((q) => q.bind), normals: smoothArrayNormals(placket.verts.map((q) => q.bind), index), weights: placket.verts.map((q) => q.weights), uvs: placket.uv, index },
    spec.plaid
      ? ['plaid', coloursOf(color), at, { roughness: spec.roughness, side: THREE.DoubleSide }]
      : spec.rib
        ? ['rib', at, { color: rgb(tint.clone().multiplyScalar(spec.placketShade ?? 1)), roughness: spec.roughness ?? 0.9, side: THREE.DoubleSide }] // a knitted band, no sewn stitches (#868)
        : spec.zip
          ? ['standard', { color: '#ffffff', map: ['zip'], roughness: 0.75, side: THREE.DoubleSide }] // the zip and its tapes
        : ['standard', { color: rgb(tint.clone().multiplyScalar((spec.placketShade ?? 1) / new THREE.Color().setRGB(STITCH_BASE, 0, 0, THREE.SRGBColorSpace).r)), map: ['stitches'], roughness: spec.roughness ?? 0.9, side: THREE.DoubleSide }],
  );
  if (spec.rib) setRibAt(made.placketMesh, placket.verts); // a cardigan's bands, ribbed up and down as the rest of it
  const positions: V3[] = [];
  const weights: number[][][] = [];
  const colors: number[] = [];
  const tris: number[] = [];
  // A shade darker than the shirt, as a polo's are; a coat's studs are brass.
  const face = spec.buttonColour ? new THREE.Color(spec.buttonColour) : tint.clone().multiplyScalar(spec.buttonShade);
  const hole = tint.clone().multiplyScalar(0.35);
  // Each point laid on the cloth under it, with its skin (polo.js, layOnCloth).
  const add = (lay: (points: V3[]) => LaidPoint[], points: V3[], triangles: number[][], c: THREE.Color): void => {
    const base = positions.length;
    for (const q of lay(points)) {
      positions.push(q.bind);
      weights.push(q.weights);
      colors.push(c.r, c.g, c.b);
    }
    for (const t of triangles) tris.push(...t.map((i) => i + base));
  };
  // Where each button and slit is and its triangles, so a top over this one can hide those it covers (hideUnder, #1657).
  const studs: Stud[] = (made.studs = []);
  const stud = (centre: V3, from: number, cuff = false): number => studs.push({ centre, from, to: tris.length, cuff });
  for (const b of spec.zip ? placket.buttons.slice(spec.open, spec.open + 1) : [...placket.buttons, ...built.cuffButtons]) { // a zip has only its puller
    const from = tris.length;
    const { shape, lay } = layOnCloth(b, (centre, normal) => buttonShape(centre, normal, spec.buttonRadius));
    add(lay, shape.points, shape.tris, face);
    if (spec.buttonHoles !== false) add(lay, shape.holes, shape.holeTris, hole);
    stud(b.centre, from, built.cuffButtons.includes(b));
  }
  for (const h of spec.slits === false ? [] : placket.slits) {
    const from = tris.length;
    const { shape, lay } = layOnCloth(h, (centre, normal) => slitShape(centre, normal, spec.slitLength, spec.slitWidth)); // a cardigan's long enough for its big buttons
    add(lay, shape.points, shape.tris, hole);
    stud(h.centre, from);
  }
  made.buttonsMesh = skinnedFromArrays(
    rig,
    body,
    data,
    `${name}Buttons`,
    { positions, normals: smoothArrayNormals(positions, tris), weights, colors, index: tris },
    ['standard', { vertexColors: true, roughness: 0.32, metalness: spec.buttonMetal ?? (spec.buttonColour ? 0.6 : 0), side: THREE.DoubleSide }],
  );
  return made;
}

/**
 * The polo's logo: a leaping hare, embroidered (drawn here: the farm's own brand, not anyone's real one), in a coloured thread
 * that stands out from the shirt (polo.js, logoThread).
 */
let logoMap: THREE.CanvasTexture | null = null;
function hareLogo(): THREE.CanvasTexture {
  if (logoMap) return logoMap;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = context2d(canvas);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0): void => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };
  const limb = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  ellipse(62, 52, 27, 12, -0.18); // body, stretched out mid-leap
  ellipse(40, 56, 14, 13); // haunch
  ellipse(26, 47, 5, 5); // tail
  ellipse(92, 39, 11, 8, -0.3); // head
  ellipse(97, 19, 4, 14, 0.45); // ears, laid back
  ellipse(89, 21, 3.5, 13, 0.3);
  limb(96, 52, 118, 64, 5); // front legs reaching
  limb(90, 55, 112, 70, 4);
  limb(34, 64, 8, 74, 6); // hind leg kicking off
  ctx.globalCompositeOperation = 'destination-out';
  ellipse(96, 37, 1.8, 1.8); // the eye, left as shirt
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  logoMap = tex;
  return tex;
}

/**
 * A firm's name embroidered in place of the hare (the tuner's HARGREAVE, #1507): capitals in a plain bold face, filling the patch. One map a name.
 */
const wordMaps = new Map<string, THREE.CanvasTexture>();
function wordLogo(text: string): THREE.CanvasTexture {
  const drawn = wordMaps.get(text);
  if (drawn) return drawn;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = context2d(canvas);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 80px Georgia, serif';
  const w = ctx.measureText(text).width;
  ctx.setTransform(Math.min(1, 496 / w), 0, 0, 1, 256, 50);
  ctx.fillText(text, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  wordMaps.set(text, tex);
  return tex;
}

/**
 * A rugby shirt's embroidered badge (#869): a small shield edged in the shirt's first colour, cream inside, with a band of its second colour
 * across its top and the farm's hare leaping across it in the first. In its own colours, so it reads on either hoop. One map a pair.
 */
const badgeMaps = new Map<string, THREE.CanvasTexture>();
function badgeMap([main, second]: string[]): THREE.CanvasTexture {
  const key = `${main}|${second}`;
  const drawn = badgeMaps.get(key);
  if (drawn) return drawn;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 112;
  const ctx = context2d(canvas);
  const shield = (k: number): void => {
    // Scaled by k about its middle: square shoulders, straight sides, curving to a point.
    const at = (x: number, y: number): [number, number] => [48 + (x - 48) * k, 57 + (y - 57) * k];
    ctx.beginPath();
    ctx.moveTo(...at(6, 6));
    ctx.lineTo(...at(90, 6));
    ctx.lineTo(...at(90, 58));
    ctx.quadraticCurveTo(...at(88, 92), ...at(48, 108));
    ctx.quadraticCurveTo(...at(8, 92), ...at(6, 58));
    ctx.closePath();
  };
  shield(1);
  ctx.fillStyle = main;
  ctx.fill();
  shield(0.84);
  ctx.fillStyle = '#efe8d6';
  ctx.fill();
  ctx.save();
  shield(0.84);
  ctx.clip();
  ctx.fillStyle = second;
  ctx.fillRect(0, 0, 96, 30);
  ctx.restore();
  // The hare, in the first colour: the polo's drawing, tinted.
  const hare = document.createElement('canvas');
  hare.width = 128;
  hare.height = 96;
  const h = context2d(hare);
  h.drawImage(hareLogo().image, 0, 0);
  h.globalCompositeOperation = 'source-in';
  h.fillStyle = main;
  h.fillRect(0, 0, 128, 96);
  ctx.drawImage(hare, 16, 40, 64, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  badgeMaps.set(key, tex);
  return tex;
}

function addLogo(rig: BodyRig, body: THREE.SkinnedMesh, data: DressBody, logo: Patch, tint: THREE.Color, spec: LogoSpec = {}, name = 'poloLogo'): void {
  const shirt = tint.clone().convertLinearToSRGB();
  // A thread of its own (a firm's colours), or the one that stands out most from the shirt; a badge (#869) is in its own colours.
  const thread = spec.badge || spec.horn ? new THREE.Color('#ffffff') : new THREE.Color(spec.thread ?? logoThread([shirt.r, shirt.g, shirt.b]));
  const map: [string, unknown?] = spec.badge ? ['badge', spec.colours] : spec.horn ? ['horn'] : spec.text ? ['word', spec.text] : ['hare'];
  const index = logo.tris.flat();
  const positions = logo.verts.map((q) => q.bind);
  skinnedFromArrays(
    rig,
    body,
    data,
    name,
    { positions, normals: smoothArrayNormals(positions, index), weights: logo.verts.map((q) => q.weights), uvs: logo.uv, index },
    ['standard', { color: rgb(thread), map, alphaTest: 0.5, roughness: spec.badge ? 0.85 : 0.75, side: THREE.DoubleSide }],
  );
}

/**
 * A collar (collar.js) on a top's neck edge, lying over `over` (whatever is outside the top there, and any collar under it).
 * Returns what it built, for a collar over it to lie on.
 */
function addCollar(rig: BodyRig, top: Made | null, overAll: (Made | null | undefined)[], color: TopColour | null | undefined, collarSpec: CollarSpec = COLLAR, name = 'poloCollar'): Made | null {
  // Kept from her last fitting while its top, what it lies on, its colour and its cut are the same (#872).
  const over = overAll.filter((m): m is Made => !!m);
  return wear(rig, name, [sig(top), over.map(sig), color, collarSpec], () => makeCollar(rig, top, over.map(shellOf), color, collarSpec, name));
}

function makeCollar(rig: BodyRig, piece: Made | null, over: GarmentMesh[], color: TopColour | null | undefined, collarSpec: CollarSpec, name: string): CollarMesh | null {
  const body = bodyMesh(rig);
  const top = topOf(piece);
  const { data, built, spec } = top;
  const collar = buildCollar(built.shell, data, { vee: built.vee, placketWidth: spec.placketWidth, over }, collarSpec);
  if (!collar) return null;
  if (!body) throw new TypeError('makeCollar: her body has gone');
  const tint = spec.plaid ? new THREE.Color('#ffffff') : new THREE.Color(colourOf(color));
  const colors: number[] = [];
  for (const k of collar.shade) colors.push(tint.r * k, tint.g * k, tint.b * k);
  skinnedFromArrays(
    rig,
    body,
    data,
    name,
    { positions: collar.verts.map((q) => q.bind), normals: smoothNormals(collar), weights: collar.verts.map((q) => q.weights), colors, uvs: collar.uv, index: collar.tris.flat() },
    top.fabric ? top.fabric({ along: true }) : ['standard', { vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }],
  );
  return collar;
}

/**
 * A plaid flannel's check, drawn on the cloth from the stored (bind) shape the garment is skinned from: in that pose her arms are
 * straight out, so each of three flat projections, blended by which way the cloth faces, runs the check straight across her
 * body and along and round her arms. `colours`: [ground, check, line]. Vertex colours (if any) shade it. `along`: a piece cut
 * on its own (a collar), its check drawn from its uv (in metres) instead, so it runs along the piece.
 */
function plaidMaterial(
  colours: string[], data: { fromRoot: THREE.Matrix4 }, options: THREE.MeshStandardMaterialParameters = {}, { along = false }: { along?: boolean } = {},
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(options);
  const [ground, check, line] = colours.map((c) => new THREE.Color(c));
  // About 9 cm a repeat, in the mesh's own units.
  const perUnit = 11 / new THREE.Vector3().setFromMatrixScale(data.fromRoot).x;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { plaidGround: { value: ground }, plaidCheck: { value: check }, plaidLine: { value: line }, plaidScale: { value: perUnit }, plaidAlong: { value: 11 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaidPos;\nvarying vec3 vPlaidNormal;\nvarying vec2 vPlaidUv;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlaidPos = position;\nvPlaidNormal = normal;\nvPlaidUv = ${along ? 'uv' : 'vec2(0.0)'};`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPlaidPos;
varying vec3 vPlaidNormal;
varying vec2 vPlaidUv;
uniform vec3 plaidGround;
uniform vec3 plaidCheck;
uniform vec3 plaidLine;
uniform float plaidScale;
uniform float plaidAlong;
vec3 plaidAt(vec2 q) {
  vec2 f = fract(q);
  float bx = step(f.x, 0.42);
  float by = step(f.y, 0.42);
  vec3 c = mix(plaidGround, plaidCheck, 0.5 * (bx + by));
  float l = max(step(abs(f.x - 0.71), 0.022), step(abs(f.y - 0.71), 0.022));
  return mix(c, plaidLine, 0.8 * l);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
${
  along
    ? 'diffuseColor.rgb *= plaidAt(vPlaidUv * plaidAlong);'
    : `vec3 w = pow(abs(normalize(vPlaidNormal)), vec3(4.0));
  w /= (w.x + w.y + w.z);
  vec3 p = vPlaidPos * plaidScale;
  diffuseColor.rgb *= plaidAt(p.yz) * w.x + plaidAt(p.xz) * w.y + plaidAt(p.xy) * w.z;`
}
}`,
      );
  };
  mat.customProgramCacheKey = () => (along ? 'plaidAlong' : 'plaid');
  return mat;
}

/**
 * A rugby shirt's hoops (#869), drawn as the plaid's check is, by its material: broad bands `depth` deep in its two `colours` by turns,
 * each point's place in them (`hoopAt`, polo.js hoopCoords) worked out on the cloth as she stands, so they run level round her body and
 * round each arm whichever way she is turned when she is dressed. Where `hoopAt`'s second value is 1 (its cuffs) it is
 * plain white twill. Edges softened over a pixel, so they neither stair-step nor shimmer far off. Vertex colours shade it.
 */
function hoopMaterial(colours: string[], depth: number | undefined, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(options);
  const [a, b] = colours.map((c) => new THREE.Color(c));
  const uniforms = { hoopA: { value: a }, hoopB: { value: b }, hoopWhite: { value: new THREE.Color('#f1eee5') }, hoopDepth: { value: depth } };
  mat.userData.hoops = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 hoopAt;\nvarying vec2 vHoopAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoopAt = hoopAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHoopAt;\nuniform vec3 hoopA;\nuniform vec3 hoopB;\nuniform vec3 hoopWhite;\nuniform float hoopDepth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // Its place in a pair of hoops: the first colour over the first half, the second over the other; s is how far inside the first
  // (above 0) or the second (below 0) it is, in pairs, so an edge is softened over the pixel it falls in.
  float t = vHoopAt.x / (2.0 * hoopDepth);
  float s = 0.25 - abs(fract(t + 0.25) - 0.5);
  float m = clamp(0.5 + s / max(fwidth(t), 1e-4), 0.0, 1.0);
  diffuseColor.rgb *= mix(mix(hoopB, hoopA, m), hoopWhite, clamp(vHoopAt.y, 0.0, 1.0));
}`,
      );
  };
  mat.customProgramCacheKey = () => 'hoops';
  return mat;
}

/**
 * A cardigan's knit (#868), drawn as the plaid's check is, by its material: fine ribs running up her body and along her sleeves, each
 * point's place round her body or her arm (`ribAt`, polo.js ribCoords) worked out on the cloth as she stands, so no frame of the mesh's
 * own can turn them round her. The ribs shade the wool a little and stand a fraction of a millimetre proud; a few bobbles show paler; too
 * fine to see at a distance, they fade to the plain wool rather than shimmer. Where a face crosses from her body on to her sleeve (the
 * two have different counts of ribs round them) it is the sleeve's seam, a shade darker.
 */
function ribMaterial(data: { fromRoot: THREE.Matrix4 }, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(options);
  const scale = new THREE.Vector3().setFromMatrixScale(data.fromRoot).x;
  const uniforms = { ribMetre: { value: 1 / scale }, ribBody: { value: RIBS.body }, ribArm: { value: RIBS.arm } };
  mat.userData.rib = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 ribAt;\nvarying vec4 vRibAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRibAt = ribAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vRibAt;
uniform float ribMetre;
uniform float ribBody;
uniform float ribArm;
float ribHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// How far round the ribs a point is (in ribs), how much of the rib to draw there (0 where too fine to see), and the sleeve's seam.
vec3 ribPhase() {
  float n = vRibAt.z;
  float u = atan(vRibAt.y, vRibAt.x) / 6.2831853 * n;
  // How many ribs a pixel spans, from how fast the angle turns across it (not from u, which jumps once where the angle comes round).
  float per = length(fwidth(vRibAt.xy)) / max(length(vRibAt.xy), 1e-4) / 6.2831853 * n;
  float seam = smoothstep(0.5, 3.0, min(abs(n - ribBody), abs(n - ribArm))); // between the two counts: a face across the seam
  float fade = (1.0 - smoothstep(0.22, 0.5, per)) * (1.0 - seam);
  return vec3(u, fade, seam);
}
vec3 ribBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 ph = ribPhase();
  float rib = 0.5 + 0.5 * cos(6.2831853 * ph.x);
  diffuseColor.rgb *= 1.0 - 0.18 * ph.y * (1.0 - rib); // the hollows between the ribs a shade darker
  // A little uneven, and bobbled: now and then a small round fleck of paler fuzz on a rib.
  vec2 cell = vec2(floor(ph.x), floor(vRibAt.w / 0.005));
  diffuseColor.rgb *= 0.97 + 0.05 * ribHash(cell + 3.1) * ph.y;
  float bob = 1.0 - smoothstep(0.22, 0.42, length(vec2(fract(ph.x) - 0.5, fract(vRibAt.w / 0.005) - 0.5)));
  diffuseColor.rgb *= 1.0 + 0.1 * step(0.985, ribHash(cell)) * bob * ph.y;
  diffuseColor.rgb *= 1.0 - 0.18 * ph.z; // the sleeve's seam
}`,
      )
      // The ribs stand about half a millimetre proud of the hollows between them.
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n{\n  vec3 ph = ribPhase();\n  float hr = (0.5 + 0.5 * cos(6.2831853 * ph.x)) * ph.y * 0.0005 / ribMetre;\n  normal = ribBump(-vViewPosition, normal, vec2(dFdx(hr), dFdy(hr)) * 10.0, faceDirection);\n}',
      );
  };
  mat.customProgramCacheKey = () => 'rib';
  return mat;
}

/** Each point's place round her for the rib (polo.js ribCoords) as the `ribAt` attribute, on a mesh of a cardigan's pieces. */
function setRibAt(mesh: THREE.Mesh, verts: GarmentVert[]): void {
  const at = verts.flatMap((v) => v.rib ?? [1, 0, RIBS.body, 0]);
  mesh.geometry.setAttribute('ribAt', new THREE.Float32BufferAttribute(at, 4));
}

/** Jess's string crop-top (crop.js), on her bare top half. */
function addCrop(rig: BodyRig, color: string | undefined): undefined {
  const body = bodyMesh(rig);
  if (!body || !rig.bones.Neck) return;
  const data = bodyData(rig, body, { cover: true });
  const built = buildCropTop(data);
  if (!built) return;
  const tint = new THREE.Color(color);
  const colors: number[] = [];
  for (const k of built.shade) colors.push(tint.r * k, tint.g * k, tint.b * k);
  skinnedFromArrays(
    rig,
    body,
    data,
    'cropTop',
    { positions: built.shell.verts.map((q) => q.bind), normals: built.shell.normals, weights: built.shell.verts.map((q) => q.weights), colors, index: built.shell.tris.flat() },
    ['standard', { vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }],
  );
  const g = built.groove;
  if (g) {
    // Her cleavage, drawn on in her skin's colour as the open polo's is.
    const [r, gr, b] = PALETTE.skin.map((c) => c / 255);
    const skin = new THREE.Color().setRGB(r, gr, b, THREE.SRGBColorSpace);
    const shading: number[] = [];
    for (const k of g.shade) shading.push(skin.r * k, skin.g * k, skin.b * k);
    skinnedFromArrays(
      rig,
      body,
      data,
      'cropGroove',
      { positions: g.verts.map((q) => q.bind), normals: g.verts.map((q) => q.normal), weights: g.verts.map((q) => q.weights), colors: shading, index: g.tris.flat() },
      ['standard', { vertexColors: true, roughness: 0.85, flatShading: true }],
    );
  }
}

/**
 * The wax jacket (COAT) over everything else on top, its corduroy collar on its neck edge, and its hood: one up over her head
 * (on her head bone, as her helmet is) and one pushed back down her back (on her chest bone), only one of them shown (setHood).
 */
function addCoat(rig: BodyRig, color: string | null | undefined, under: Made | null = null, spec: TopSpec = COAT): Made | null {
  const coat = wearTop(rig, 'coat', color, spec);
  if (!coat) return null;
  // What's under it tucked inside it (#1143), as under a jumper, and what it hides left undrawn.
  if (under) tuckUnder(under, coat);
  hideUnder(under, coat);
  wear(rig, 'coatCollar', [sig(coat)], () => addCoatCollar(rig, coat));
  // Its hood is made on the page once she is fitted (wearHood), from where the coat's neck is and her head as measured then: what it needs
  // of the coat worked out here, once for each coat.
  const top = topOf(coat);
  coat.hoodFrame ??= hoodFrame(top.data, top.built.shell);
  fittingOf(rig).hoodFor = { coat: `${fittingTag}${coat.gen}`, frame: coat.hoodFrame, tint: rgb(top.tint) };
  return coat;
}

/** The fitting under way (wear's): there for everything fitted inside one, which is all this file fits but a hood made ahead. */
function fittingOf(rig: BodyRig): Fitting {
  if (!rig.fitting) throw new TypeError('no fitting under way');
  return rig.fitting;
}

/**
 * The coat's hood (#1641: on the page, after her body garments and feet, however they were fitted). It is sized to her head as measured
 * from her own head and hair (helmetView.js, measureHead), and squashes her hair as it is let out, so it is kept while what it takes of
 * the coat, that measure and what she has on her head are the same (#1642: keyed on the coat's build and all she had on, a polo collar's
 * top included, it was built again for any change under the coat, a button among them); kept, it is hers again (setHood).
 */
function wearHood(rig: OutfitRig, hoodFor: HoodFor | null | undefined): void {
  const ahead = rig.hoodAhead;
  rig.hoodAhead = null;
  // Off the stage it may be drawn ahead on (#1832), every setting as it was, whether it goes on her now or is let go.
  if (ahead) for (const part of ahead.parts) rig.drawAhead?.take(part);
  if (!hoodFor) {
    if (ahead) for (const part of ahead.parts) disposePart(part); // built for a coat she no longer has on
    rig.hood = null;
    return;
  }
  const key = hoodKey(rig, hoodFor, fittingOf(rig).next);
  const kept = wear(rig, 'hood', key, () => {
    if (ahead?.key === JSON.stringify(key)) {
      // Built before the swap from the same coat, head and hair (hoodAhead): the very same hood, put on her now.
      for (const part of ahead.parts) parentOf(there(bodyMesh(rig), 'her body')).add(part);
      rig.outfitParts.push(...ahead.parts);
      rig.hood = ahead.hood;
    } else addHood(rig, hoodFor.frame, colourFrom(hoodFor.tint.rgb), ownHead(rig).head);
    return { hood: rig.hood };
  });
  if (ahead && kept?.hood !== ahead.hood) for (const part of ahead.parts) disposePart(part);
  rig.hood = kept?.hood ?? null;
}

/**
 * What the hood is made from: the coat by what it takes of it (its neck edge, its back and its colour), not by its build, as one built
 * again for a button under it has the same neck and back; her own head; and what she has on her head (`worn`, her garments by name).
 */
function hoodKey(rig: OutfitRig, hoodFor: HoodFor, worn: Map<string, Garment>): unknown[] {
  return [hoodFor.frame, hoodFor.tint, ownHead(rig).head, HEAD_PIECES.map((name) => worn.get(name)?.key ?? null)];
}

/** A colour from its numbers (a recipe's rgb): three's from as many as it is given, as the JavaScript spread them. */
const colourFrom = (rgbs: number[]): THREE.Color => new THREE.Color(rgbs[0], rgbs[1], rgbs[2]);

/**
 * The coat's hood for a change of clothes fitted in a worker (`hoodFor`, its reply's), built before the swap in a turn of its own and
 * kept out of sight (#1642: about 12 ms in the swap's frame), so the swap only puts it on her; built as the swap would build it, from what
 * she has on her head now. Nothing to build if she has no coat, or her hood would be kept. Her hair is let out while it is measured and
 * settled again after, in the one turn, so nothing shows.
 */
export function hoodAhead(rig: OutfitRig, hoodFor: HoodFor | null | undefined): void {
  for (const part of rig.hoodAhead?.parts ?? []) {
    rig.drawAhead?.take(part); // off the stage first (#1832)
    disposePart(part);
  }
  rig.hoodAhead = null;
  if (!hoodFor || !rig.wardrobe) return;
  const key = JSON.stringify(hoodKey(rig, hoodFor, rig.wardrobe));
  if (rig.wardrobe.get('hood')?.key === key) return;
  const was = rig.hood;
  const from = rig.outfitParts.length;
  rig.withRestPose(() => {
    relaxHair(rig);
    try {
      addHood(rig, hoodFor.frame, colourFrom(hoodFor.tint.rgb), ownHead(rig).head);
      const parts = rig.outfitParts.splice(from);
      for (const part of parts) part.removeFromParent();
      if (rig.hood !== was) rig.hoodAhead = { key, parts, hood: rig.hood };
    } finally {
      rig.hood = was;
      settleHead(rig);
    }
  });
}

const HEAD_PIECES = ['ponytail', 'hat', 'sunglasses', 'hairBand']; // what she has on her head, fitted before the hood (wearHead)

/** A logo of the outfit's own (a firm's name, `{ text, thread }`) over a top's: none leaves the top's as it is. */
const logoOf = (spec: Pick<TopCut, 'logo' | 'wordLogo'>, logo: OutfitLogo | null | undefined): { logo?: LogoCut & OutfitLogo } =>
  (logo && spec.logo ? { logo: { ...spec.logo, ...(spec.wordLogo ?? {}), ...logo } } : {});

/**
 * The gilet (GILET, #184) over her top, or over her jumper further out: quilted by its material, its pockets and a chest pocket if it has
 * one in its own cloth, and a few bits of straw caught on it.
 */
function wearGilet(rig: BodyRig, style: OutfitStyle, jumper: Made | null): Made | null {
  const base = jumper ? GILET_OVER_JUMPER : GILET;
  const spec = { ...base, quiltKind: style.quilt ?? 'diamond', ...(style.giletChest ? { pockets: [...base.pockets, base.chestPocket] } : {}) };
  return wearTop(rig, 'gilet', style.gilet, spec);
}

/** A garment's axes as a gilet's material has them (giletAxes). */
interface GiletAxes { up: THREE.Vector3, across: THREE.Vector3, front: THREE.Vector3, metre: number }

/** Her up, across and front in a garment mesh's own space, and its units to metres, as a gilet's material has them. */
function giletAxes(data: { fromRoot: THREE.Matrix4 }): GiletAxes {
  const scale = new THREE.Vector3().setFromMatrixScale(data.fromRoot).x;
  const dir = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(data.fromRoot);
  return { up: dir(0, 1, 0), across: dir(1, 0, 0), front: dir(0, 0, 1), metre: 1 / scale };
}

/**
 * A quilted gilet's cloth, drawn by its material from the stored shape as the plaid's check is: the stitching (diamonds, or channels
 * across her) a dark line, the cloth puffed up between (shaded and bumped, so the light catches each puff), and the dirt of being worn
 * round the farm, thickest low down and on the front where she leans on things. Vertex colours shade it.
 */
function giletMaterial(data: { fromRoot: THREE.Matrix4 }, kind: string | undefined, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(options);
  const axes = giletAxes(data);
  const uniforms = {
    giletUp: { value: axes.up },
    giletAcross: { value: axes.across },
    giletFront: { value: axes.front },
    giletMetre: { value: axes.metre },
    giletLow: { value: 0 },
    giletHigh: { value: 1 },
    giletDiamond: { value: kind === 'channel' ? 0 : 1 },
    giletMiddle: { value: new THREE.Vector2() }, // her middle, across and front (m), set when it is made
  };
  mat.userData.gilet = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGiletPos;\nvarying vec3 vGiletNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGiletPos = position;\nvGiletNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGiletPos;
varying vec3 vGiletNormal;
uniform vec3 giletUp;
uniform vec3 giletAcross;
uniform vec3 giletFront;
uniform float giletMetre;
uniform float giletLow;
uniform float giletHigh;
uniform float giletDiamond;
uniform vec2 giletMiddle;
float giletHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float giletNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(giletHash(i), giletHash(i + vec3(1, 0, 0)), f.x), mix(giletHash(i + vec3(0, 1, 0)), giletHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(giletHash(i + vec3(0, 0, 1)), giletHash(i + vec3(1, 0, 1)), f.x), mix(giletHash(i + vec3(0, 1, 1)), giletHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
// x: how far up the puff each point is (0 on a seam, 1 in the middle of one); y: the stitch line.
vec2 giletQuilt() {
  vec3 q = vGiletPos * giletMetre;
  float up = dot(q, giletUp);
  float across = dot(q, giletAcross);
  float fore = dot(q, giletFront);
  // Round her: the angle about her middle, as a length at about her own girth, so the quilting runs on round her sides unbroken and
  // keeps its shape over her bust (blended between front and side projections by facing, it ran into rings there).
  float aroundHer = atan(across - giletMiddle.x, fore - giletMiddle.y) * 0.15;
  float h;
  float seam;
  if (giletDiamond > 0.5) {
    float s = 0.068; // a diamond about 7 cm across
    vec2 d = vec2(aroundHer + up, aroundHer - up) / s;
    vec2 f = fract(d);
    vec2 g = sin(3.14159 * f);
    h = sqrt(max(0.0, g.x * g.y));
    vec2 e = min(f, 1.0 - f) * s;
    seam = 1.0 - smoothstep(0.0012, 0.0026, min(e.x, e.y));
  } else {
    float s = 0.075; // channels about 7.5 cm deep
    float f = fract(up / s);
    h = sqrt(max(0.0, sin(3.14159 * f)));
    seam = 1.0 - smoothstep(0.0012, 0.0026, min(f, 1.0 - f) * s);
  }
  return vec2(h, seam);
}
vec3 giletBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 qz = giletQuilt();
  diffuseColor.rgb *= mix(0.62, 1.0, qz.x) * (1.0 - 0.5 * qz.y);
  // Dirt: brown and dull, in soft patches, thickest towards the hem and a little more on her front.
  vec3 q = vGiletPos * giletMetre;
  float low = 1.0 - clamp((dot(q, giletUp) - giletLow) / max(0.01, giletHigh - giletLow), 0.0, 1.0);
  float front = clamp(dot(normalize(vGiletNormal), giletFront), 0.0, 1.0);
  float blot = giletNoise(q * 22.0) * 0.6 + giletNoise(q * 70.0) * 0.4;
  // Mostly in its bottom quarter, at the hem and over her seat, little higher up.
  float dirt = smoothstep(0.6, 0.9, blot + low * 0.3 + front * 0.05) * (0.04 + 0.7 * smoothstep(0.65, 1.0, low));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.25, 0.18), dirt * 0.36);
  // Worn paler on the tops of the puffs, where it rubs, more on the front.
  diffuseColor.rgb *= 1.0 + 0.1 * smoothstep(0.75, 1.0, qz.x) * giletNoise(q * 60.0) * (0.5 + front);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float hq = giletQuilt().x * 0.0035 / giletMetre; // puffed about 3.5 mm proud between the seams, in the mesh's units
  normal = giletBump(-vViewPosition, normal, vec2(dFdx(hq), dFdy(hq)) * 10.0, faceDirection);
}`,
      );
  };
  mat.customProgramCacheKey = () => 'gilet';
  return mat;
}

/**
 * A boiler suit's cloth (#185): poly-cotton drill gone dull with wear, oil and grease in it (the worst low on the front, where hands are
 * wiped down its skirt, then round the cuffs and a few spots on the chest), and the elastic across the back at her waist, a band
 * gathered into fine ruches. Drawn from the stored shape, as the gilet's quilting is; vertex colours shade it.
 */
function suitMaterial(data: { fromRoot: THREE.Matrix4 }, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(options);
  const scale = new THREE.Vector3().setFromMatrixScale(data.fromRoot).x;
  const uniforms = {
    suitMetre: { value: 1 / scale }, // the mesh's units to metres
    suitLow: { value: 0 }, // its hem's height (m), set with its frame (suitFrame)
    suitWaist: { value: 0.5 }, // her waist's (m)
  };
  mat.userData.suit = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 suitAt;\nvarying vec3 vSuitPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSuitPos = suitAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSuitPos;
float suitOil = 0.0;
uniform float suitMetre;
uniform float suitLow;
uniform float suitWaist;
float suitHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// How far up a ruche each point of the elastic is (0 to 1), and how much of the band is there (0 off it): for the colour and the bump.
vec2 suitRuche() {
  float up = vSuitPos.x;
  float across = vSuitPos.y;
  // Behind her by where it is, not which way it faces: tested on its normal, the band came out on one side of her back alone.
  float behind = 1.0 - smoothstep(-0.1, -0.06, vSuitPos.z); // the back alone: further round, it showed at her hips from the front
  float band = (1.0 - smoothstep(0.022, 0.027, abs(up - suitWaist))) * behind;
  // Across her back, not round her: the angle about her middle ran wild behind her and the ruches averaged away there.
  return vec2(0.5 + 0.5 * sin(across * 6.2832 / 0.009 + sin(up * 300.0) * 0.6), band);
}
vec3 suitBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
float suitNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(suitHash(i), suitHash(i + vec3(1, 0, 0)), f.x), mix(suitHash(i + vec3(0, 1, 0)), suitHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(suitHash(i + vec3(0, 0, 1)), suitHash(i + vec3(1, 0, 1)), f.x), mix(suitHash(i + vec3(0, 1, 1)), suitHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 q = vSuitPos.yxz; // for the noise: any fixed frame on her will do
  float up = vSuitPos.x;
  float across = vSuitPos.y;
  float fore = vSuitPos.z;
  // Worn: the drill a little uneven, paler where it rubs.
  diffuseColor.rgb *= 0.94 + 0.1 * suitNoise(q * 40.0);
  // The elastic across the back at her waist: a band about 5 cm deep,
  // gathered into fine ruches round her, the ridges catching the light and the folds dark, stitched along each edge.
  vec2 rz = suitRuche();
  float stitch = (1.0 - smoothstep(0.0008, 0.0018, abs(abs(up - suitWaist) - 0.024))) * (1.0 - smoothstep(-0.1, -0.06, fore));
  diffuseColor.rgb *= 1.0 + rz.y * mix(-0.45, 0.3, rz.x) - stitch * 0.4;
  // Oil and grease: blots low on the front where hands are wiped down it, worst over the hips, and spots and smears anywhere else.
  float low = 1.0 - smoothstep(0.0, 0.32, up - suitLow);
  float blot = suitNoise(q * 24.0) * 0.6 + suitNoise(q * 70.0) * 0.4;
  float streak = suitNoise(vec3(q.x * 60.0, q.y * 8.0, q.z * 60.0));
  float wiped = low * smoothstep(0.0, 0.06, fore) * smoothstep(0.56, 0.6, streak * 0.6 + blot * 0.5); // hard-edged smears, not blur
  float spots = step(0.9, suitNoise(q * 120.0)) * 0.8 * (0.2 + 0.8 * max(low, smoothstep(0.0, 0.1, fore))); // a few, mostly low and on the front, not an even speckle
  float oil = clamp(max(wiped, max(spots, smoothstep(0.6, 0.76, blot) * 0.6)), 0.0, 1.0);
  // Darkening the cloth, not a colour of its own: a near-black of its own read as pale grey specks on navy.
  diffuseColor.rgb *= 1.0 - 0.75 * smoothstep(0.45, 0.9, oil);
  suitOil = oil;
}`,
      )
      // The ruches of the elastic stand about 1.5 mm proud, so the light catches them even in the shade of her back.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{\n  vec2 rz = suitRuche();\n  float hr = rz.x * rz.y * 0.0015 / suitMetre;\n  normal = suitBump(-vViewPosition, normal, vec2(dFdx(hr), dFdy(hr)) * 10.0, faceDirection);\n}')
      // Grease has a dull shine on the matt drill.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, smoothstep(0.5, 0.9, suitOil));');
  };
  mat.customProgramCacheKey = () => 'suit';
  return mat;
}

/**
 * A boiler suit's frame on her (#185), for its material: each point's height, how far across and how far forward of her middle (m),
 * as a `suitAt` attribute, and the height of its hem and of her waist (where the elastic goes). Taken from her skeleton's own bind pose,
 * in the space the points are in: from her stored shape's axes, they came out a quarter turn round her in the game (she was fitted
 * stood turned), and the elastic was drawn on one side of her back.
 */
function suitFrame(mesh: THREE.Mesh): void {
  const u: { suitMetre: { value: number }, suitLow: { value: number }, suitWaist: { value: number } } = oneMaterial(mesh).userData.suit;
  if (!(mesh instanceof THREE.SkinnedMesh)) throw new TypeError('suitFrame: a boiler suit is skinned to her');
  const { bones, boneInverses } = mesh.skeleton;
  const at = (name: string): THREE.Vector3 | null => {
    const i = bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert());
  };
  const [hips, neck, spine, left, right] = ['Hips', 'Neck', 'Spine', 'LeftArm', 'RightArm'].map(at);
  if (!hips || !neck || !left || !right) return;
  const up = neck.clone().sub(hips).normalize();
  const across = left.clone().sub(right);
  across.addScaledVector(up, -across.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(across, up).normalize();
  const mid = spine ?? hips.clone().lerp(neck, 0.3);
  const metre = u.suitMetre.value;
  const pos = mesh.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const h = p.dot(up) * metre;
    low = Math.min(low, h);
    p.sub(mid);
    out.set([h, p.dot(across) * metre, p.dot(front) * metre], i * 3);
  }
  mesh.geometry.setAttribute('suitAt', new THREE.BufferAttribute(out, 3));
  u.suitLow.value = low;
  u.suitWaist.value = mid.dot(up) * metre; // the elastic about her middle, above the model's waist line at her hips
}

/** The post's waterproof (WATERPROOF, #1553), or the vehicle mover's work jacket (WORK_JACKET), in the wax jacket's place over everything on top: a stand collar in its own cloth and no hood. */
function addWaterproof(rig: BodyRig, color: string | null | undefined, under: Made | null, spec: TopSpec = WATERPROOF): Made | null {
  const coat = wearTop(rig, 'coat', color, spec);
  if (!coat) return null;
  if (under) tuckUnder(under, coat);
  hideUnder(under, coat);
  addCollar(rig, coat, [coat], color, ZIP_COLLAR, 'coatCollar');
  return coat;
}

/** The softshell (SOFTSHELL, #1507) zipped up over everything on top, with the firm's name on its chest: no collar of cord, no hood. */
function addSoftshell(rig: BodyRig, color: string, logo: OutfitLogo | null | undefined, under: Made | null = null): void {
  const shell = wearTop(rig, 'softshell', color, { ...SOFTSHELL, ...logoOf(SOFTSHELL, logo) });
  if (!shell) return;
  if (under) tuckUnder(under, shell);
  hideUnder(under, shell);
}

/**
 * Work trousers' knee pockets (#1507): a patch of the trousers' cloth over each knee, a little proud of the leg and curved round its front, with a
 * flap across its top, on her shin's bone so it bends with her knee.
 */
/** Shells of one material in their own colours as one mesh (`[geometry, colour]` pairs), so a part of several pieces is one draw, not one a piece. */
function painted(parts: [THREE.BufferGeometry, THREE.ColorRepresentation][]): THREE.BufferGeometry {
  const geos = parts.map(([geo, colour]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(colour);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    return g;
  });
  return mergeGeometries(geos); // each keeps its own smooth normals (fittedShell's)
}

function addKneePockets(rig: OutfitRig, color: string): Made | undefined {
  const mesh = bodyMesh(rig);
  if (!mesh) return;
  const cloth = new THREE.Color(color);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  for (const side of ['Left', 'Right']) {
    if (!rig.bones[`${side}UpLeg`] || !rig.bones[`${side}Leg`] || !rig.bones[`${side}Foot`]) continue;
    const knee = bonePos(rig, `${side}Leg`);
    const ankle = bonePos(rig, `${side}Foot`);
    const hip = bonePos(rig, `${side}UpLeg`);
    const top = knee.clone().lerp(hip, 0.12);
    const bottom = knee.clone().lerp(ankle, 0.22);
    const shell = (rings: number[], out: number): THREE.BufferGeometry =>
      fittedShell(rig, mesh, top, bottom, rings, (t, r) => Math.min(r, 0.08) + out, { segments: 16, only: 0.62, fallback: 0.05, reach: 0.12, outermost: true });
    // The pocket clear of her knee as it bends (or the leg came through), and its flap a shade darker across its top: one mesh.
    const part = new THREE.Mesh(painted([[shell([0.08, 0.3, 0.55, 0.8, 1], 0.012), cloth], [shell([0.0, 0.16, 0.3], 0.016), cloth.clone().multiplyScalar(0.8)]]), mat);
    part.name = `${side.toLowerCase()}KneePocket`;
    attachToBone(rig, part, `${side}Leg`);
  }
  return { pockets: true };
}

/**
 * A boiler suit's rule pocket (#185): a long narrow patch down the outside of her right thigh, for a folding rule or a pencil, a hair off
 * the suit's leg, its top hem a shade paler; on her thigh's bone so it swings with her leg.
 */
function addRulePocket(rig: OutfitRig, color: string): Made | undefined {
  const mesh = bodyMesh(rig);
  if (!mesh || !rig.bones.RightUpLeg || !rig.bones.RightLeg) return;
  const hip = bonePos(rig, 'RightUpLeg');
  const knee = bonePos(rig, 'RightLeg');
  const top = hip.clone().lerp(knee, 0.36); // below her hip's widest: higher, on Jess its top corner stood off her as a fin
  const bottom = hip.clone().lerp(knee, 0.74);
  const out = new THREE.Vector3(-1, 0, 0.25); // her right is -x: the outside of her right thigh, turned a little to the front
  // As far off her as the suit's leg is there (shorts.js BOILER_LEGS, about 2 cm at mid-thigh), and a little more.
  const shell = (rings: number[], lift: number): THREE.BufferGeometry => fittedShell(rig, mesh, top, bottom, rings, (t, r) => r + 0.024 + lift, { segments: 8, only: 0.3, toward: out, fallback: 0.09, reach: 0.2, outermost: true }); // her thigh is wider than the knee pockets' 8 cm cap up here
  const cloth = new THREE.Color(color);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  // A shade paler than the suit (on navy a darker patch did not show), its doubled hem across the top paler still.
  const part = new THREE.Mesh(painted([[tuckEdges(shell([0, 0.12, 0.4, 0.7, 1], 0.003), top, bottom), cloth.clone().multiplyScalar(1.15)], [tuckEdges(shell([0, 0.05, 0.09], 0.0045), top, bottom), cloth.clone().multiplyScalar(1.35)]]), mat);
  part.name = 'rulePocket';
  attachToBone(rig, part, 'RightUpLeg');
  return { pocket: true };
}

/**
 * Her jumper tied round her waist by its sleeves (#186, tiedJumper.js): shaped round her hips as she stands, then skinned by her body
 * nearest each point (the four nearest, blended), so the band rides her hips and the body hanging behind follows her seat and thighs.
 */
function addTiedJumper(rig: OutfitRig, color: string): Made | null {
  const body = bodyMesh(rig);
  if (!body || !['Hips', 'LeftUpLeg', 'RightUpLeg'].every((b) => rig.bones[b])) return null;
  const data = bodyData(rig, body);
  const hips = bonePos(rig, 'Hips');
  // Her left, level: from her hip joints, or her root's own left if she is lying on her side (level, they are one above the other, and
  // normalising nothing gave NaN).
  const across = bonePos(rig, 'LeftUpLeg').sub(bonePos(rig, 'RightUpLeg')).setY(0);
  const left = across.lengthSq() > 1e-4 ? across.normalize() : new THREE.Vector3(1, 0, 0);
  const front = new THREE.Vector3().crossVectors(left, new THREE.Vector3(0, 1, 0)).normalize();
  // Her points round her hips and thighs, to skin it by (all of her if her pose takes them out of that box).
  const round = data.verts.filter((v) => v.rest[1] > data.waist - 0.7 && v.rest[1] < data.waist + 0.15 && Math.hypot(v.rest[0] - hips.x, v.rest[2] - hips.z) < 0.4);
  const near = round.length >= 4 ? round : data.verts;
  const nearest = (p: V3): { weights: number[][], skin: number[], own: number[] } => {
    const best: { v: GarmentVert, d: number }[] = [];
    for (const v of near) {
      const d = (v.rest[0] - p[0]) ** 2 + (v.rest[1] - p[1]) ** 2 + (v.rest[2] - p[2]) ** 2;
      if (best.length < 4 || d < best[3].d) {
        best.push({ v, d });
        best.sort((a, b) => a.d - b.d);
        if (best.length > 4) best.pop();
      }
    }
    const share = best.map(({ d }) => 1 / (Math.sqrt(d) + 0.005));
    let weights = best[0].v.weights;
    let skin = best[0].v.skin.slice();
    let sum = share[0];
    for (let k = 1; k < best.length; k++) {
      sum += share[k];
      const t = share[k] / sum;
      weights = blendWeights(weights, best[k].v.weights, t);
      skin = skin.map((m, e) => m + (best[k].v.skin[e] - m) * t);
    }
    return { weights, skin, own: best[0].v.skin };
  };
  const tint = new THREE.Color(color);
  const surface = (y: number, dir: V3): number | null => surfaceDistance(rig, body, new THREE.Vector3(hips.x, y, hips.z), new THREE.Vector3().fromArray(dir), 0.4);
  const built = buildTiedJumper({ frame: { centre: [hips.x, hips.z], front: front.toArray(), left: left.toArray() }, waist: data.waist, surface, nearest, tint: [tint.r, tint.g, tint.b] });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide });
  const mesh = skinnedFromArrays(rig, body, data, 'tiedJumper', built.tied, mat);
  mesh.userData.parts = built.tied.parts; // which points are the band, the knot and the cuffs
  const hanging = skinnedFromArrays(rig, body, data, 'tiedJumperBody', built.body, mat);
  hanging.userData.parts = built.body.parts;
  hanging.userData.satOn = true; // under her while she sits (sitOnTiedJumper)
  return { tied: true };
}

/**
 * Sat down (on a quad, a bale, a trailer), she is sitting on the body of the jumper tied round her waist: it is squashed under her, so it
 * isn't drawn, which keeps it out of the seat; stood up, it hangs behind her again (#186). Called by the companion every frame.
 */
export function sitOnTiedJumper(rig: { outfitParts?: THREE.Object3D[] }, sat: boolean): void {
  for (const part of rig.outfitParts ?? []) if (part.userData.satOn) part.visible = !sat;
}

/** A fitted patch's two long edges (the first and last of each ring of 9) and its top ring drawn in towards the limb's line, so they lie on the cloth rather than standing off it. */
function tuckEdges(geo: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3, by = 0.016): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const axis = b.clone().sub(a).normalize();
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (i % 9 !== 0 && i % 9 !== 8 && i >= 9) continue;
    p.fromBufferAttribute(pos, i);
    const along = a.clone().addScaledVector(axis, p.clone().sub(a).dot(axis));
    p.addScaledVector(along.sub(p).normalize(), by);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Safety boots (#1507): black leather to just over the ankle, a chunky sole and a steel toe cap under the leather, scuffed grey-brown where it has
 * been knelt on and kicked about. Their tops are `top` of the way down her shin: higher on bare legs, to cover where those stop (LEG_STOPS).
 * `laced`: laced up the front, where bare legs leave them on show (the post's); under trousers their laces are never seen.
 */
function addBoots(rig: OutfitRig, color: string, top = 0.7, laced = false): Made | undefined {
  const mesh = bodyMesh(rig);
  if (!mesh) return;
  const leather = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide });
  const footMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }); // the foot and its scuffed cap, one mesh, and its laces
  for (const side of ['Left', 'Right']) {
    if (!rig.bones[`${side}Leg`] || !rig.bones[`${side}Foot`]) continue;
    const knee = bonePos(rig, `${side}Leg`);
    const ankle = bonePos(rig, `${side}Foot`);
    // The collar: from a hand above her ankle down to just past it, padded at the top.
    const cuff = new THREE.Mesh(
      fittedShell(rig, mesh, knee, ankle.clone().addScaledVector(ankle.clone().sub(knee).normalize(), 0.06), [top, top + 0.04, 0.82, 0.9, 0.96, 1.0], (t, r) => Math.min(r, 0.06) + 0.007 + (t < top + 0.05 ? 0.004 : 0) + (t > 0.9 ? (0.016 * (t - 0.9)) / 0.1 : 0), {
        segments: 16,
        fallback: 0.045,
        reach: 0.1,
        outermost: true,
      }),
      leather,
    );
    cuff.name = `${side.toLowerCase()}Boot`;
    const laces = laced ? bootLaces(cuff, knee, ankle, rig.bones[`${side}ToeBase`] ? bonePos(rig, `${side}ToeBase`) : ankle.clone().setZ(ankle.z + 0.1), top, footMat) : null;
    if (laces) {
      laces.name = `${side.toLowerCase()}BootLaces`;
      attachToBone(rig, laces, `${side}Leg`);
    }
    attachToBone(rig, cuff, `${side}Leg`);
    const toeName = rig.bones[`${side}Toe_End`] ? `${side}Toe_End` : `${side}ToeBase`;
    if (!rig.bones[toeName]) continue;
    const toe = bonePos(rig, toeName);
    const along = toe.clone().sub(ankle);
    const heel = ankle.clone().addScaledVector(along, -0.28);
    heel.y = Math.min(heel.y, toe.y + 0.03);
    const foot = (rings: number[], extra: number, end = toe): THREE.BufferGeometry =>
      fittedShell(rig, mesh, heel, end, rings, (t, r) => Math.max(Math.min(r, 0.07), t > 0.6 ? 0.032 : 0) + 0.009 + extra + (t < 0.3 ? 0.01 : 0) - (t > 0.95 ? 0.012 : 0), { segments: 14, capEnd: true, fallback: 0.035, reach: 0.1 }); // a short reach: a long one caught her other foot and threw a spike
    // The toe cap's scuff: the worn leather over the steel, standing proud of the boot, its point a few millimetres past the boot's, or the boot's own came through it.
    const part = new THREE.Mesh(painted([[foot([0, 0.15, 0.4, 0.65, 0.85, 0.95, 1], 0), color], [foot([0.9, 0.94, 0.975, 1], 0.006, toe.clone().addScaledVector(along.clone().normalize(), 0.005)), '#3b3632']]), footMat);
    part.name = `${side.toLowerCase()}BootFoot`;
    attachToBone(rig, part, `${side}Foot`);
  }
  return { boots: true };
}

/**
 * A boot's laces: crossed up the front of its `cuff` between two rows of eyelets, from its ankle to near its top, and tied in a bow there. Laid on
 * the cuff by rays from in front, the way her toes point. One mesh, in its own colours.
 */
function bootLaces(cuff: THREE.Mesh, knee: THREE.Vector3, ankle: THREE.Vector3, toe: THREE.Vector3, top: number, material: THREE.Material): THREE.Mesh | null {
  // Square to her shin, which leans, or a row near its top went over the edge of one boot and not the other.
  const shin = ankle.clone().sub(knee).normalize();
  const ahead = toe.clone().sub(ankle).projectOnPlane(shin).normalize();
  const across = ahead.clone().cross(shin);
  const ray = new THREE.Raycaster();
  cuff.updateMatrixWorld(true);
  const on = (t: number, x: number, off: number): THREE.Vector3 | null => {
    ray.set(knee.clone().lerp(ankle, t).addScaledVector(across, x).addScaledVector(ahead, 0.2), ahead.clone().negate());
    const h = ray.intersectObject(cuff, false)[0];
    // (over its top edge a ray goes in and finds the inside of its back)
    return h && h.point.clone().sub(knee.clone().lerp(ankle, t)).dot(ahead) > 0 ? h.point.clone().addScaledVector(ahead, off) : null;
  };
  const rows = 6;
  // From just under its top edge at the front, which leans as her shin does.
  let first = top;
  while (first < 0.9 && !(on(first, -0.016, 0) && on(first, 0.016, 0))) first += 0.01;
  first += 0.03;
  const pairs: THREE.Vector3[][] = [];
  for (let i = 0; i < rows; i++) {
    const t = first + ((0.97 - first) * i) / (rows - 1);
    const pair = [on(t, -0.016, 0.0015), on(t, 0.016, 0.0015)].filter((p) => p !== null);
    if (pair.length === 2) pairs.push(pair);
  }
  if (pairs.length < rows) return null;
  const parts: [THREE.BufferGeometry, string][] = [];
  const lace = (points: THREE.Vector3[]): void => {
    parts.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 3, 0.0021, 5), '#8d7a55']);
  };
  const over = (a: THREE.Vector3, b: THREE.Vector3, lift: number): void => lace([a, a.clone().lerp(b, 0.5).addScaledVector(ahead, lift), b]);
  for (const p of pairs.flat()) parts.push([new THREE.TorusGeometry(0.0042, 0.0015, 5, 10).lookAt(ahead).translate(p.x, p.y, p.z), '#9c9c98']); // the eyelets
  for (let i = 0; i + 1 < pairs.length; i++) {
    over(pairs[i][0], pairs[i + 1][1], 0.003);
    over(pairs[i][1], pairs[i + 1][0], 0.006); // the one over the other
  }
  over(pairs[0][0], pairs[0][1], 0.004);
  // The bow, hanging from the middle of the top row: a loop and an end each way.
  const knot = pairs[0][0].clone().lerp(pairs[0][1], 0.5).addScaledVector(ahead, 0.006);
  const from = (x: number, y: number, z: number): THREE.Vector3 => knot.clone().addScaledVector(across, x).addScaledVector(ahead, z).setY(knot.y + y);
  parts.push([new THREE.SphereGeometry(0.0042, 6, 5).translate(knot.x, knot.y, knot.z), '#8d7a55']);
  for (const s of [-1, 1]) {
    lace([knot, from(s * 0.014, 0.004, 0.003), from(s * 0.027, -0.006, 0.002), from(s * 0.017, -0.013, 0.003), knot]);
    lace([knot, from(s * 0.008, -0.014, 0.003), from(s * 0.012, -0.03, 0.002)]);
  }
  return new THREE.Mesh(painted(parts), material);
}

function addCoatCollar(rig: BodyRig, coat: Made): CollarMesh | null {
  const body = bodyMesh(rig);
  const { data, built } = topOf(coat);
  const collar = buildCollar(built.shell, data, { vee: built.vee, placketWidth: COAT.placketWidth, over: [built.shell] }, COAT_COLLAR);
  if (collar) {
    const cord = new THREE.Color(COAT_COLLAR_COLOUR);
    const colors: number[] = [];
    for (const k of collar.shade) colors.push(cord.r * k, cord.g * k, cord.b * k);
    skinnedFromArrays(
      rig,
      there(body, 'her body'),
      data,
      'coatCollar',
      { positions: collar.verts.map((q) => q.bind), normals: smoothNormals(collar), weights: collar.verts.map((q) => q.weights), colors, index: collar.tris.flat() },
      ['standard', { vertexColors: true, roughness: 1, side: THREE.DoubleSide }],
    );
  }
  return collar;
}

/**
 * What the hood needs of the coat and her body (#1641, worked out where the coat is fitted): a point her head carries alone and one her
 * chest does, the coat's neck edge round the back and sides, and its back down her middle. Null if there is no hood to make.
 */
function hoodFrame(data: DressBody, shell: GarmentMesh): HoodFrame | null {
  const neck = data.bones.Neck;
  // A point of her body her head carries (near enough) alone, and one her chest does: the hood is skinned between the two.
  const anchor = (name: string): GarmentVert | null => {
    let best: GarmentVert | null = null;
    let most = 0;
    for (const v of data.verts) {
      const w = v.weights.reduce((s, [b, k]) => s + (data.boneNames[b] === name ? k : 0), 0);
      if (w > most) [best, most] = [v, w];
    }
    return best;
  };
  const headAt = anchor('Head');
  const chestAt = anchor('Spine2') ?? anchor('Spine1');
  if (!headAt || !chestAt) return null;
  // The coat's neck edge round the back and sides: how high it is and how far out from the middle of her neck.
  const edge = shell.verts.filter((v) => v.edge === 'neck' && !v.apart && v.rest[2] < neck[2] + 0.02);
  if (edge.length < 4) return null;
  const y = edge.reduce((s, v) => s + v.rest[1], 0) / edge.length;
  const radius = edge.reduce((s, v) => s + Math.hypot(v.rest[0] - neck[0], v.rest[2] - neck[2]), 0) / edge.length;
  // The coat's back down her middle, 1 cm at a time, for the hood lying on it.
  const back = new Map<number, number>();
  for (const v of shell.verts) {
    if (v.apart || Math.abs(v.rest[0] - neck[0]) > 0.07 || v.rest[2] > neck[2]) continue;
    const k = Math.round(v.rest[1] * 100);
    back.set(k, Math.min(back.get(k) ?? Infinity, v.rest[2]));
  }
  const pick = ({ skin, weights }: SkinAt): SkinAt => ({ skin, weights });
  return { neck, y, radius, back: [...back], headAt: pick(headAt), chestAt: pick(chestAt), fromRoot: fromRootOf(data) };
}

function addHood(rig: OutfitRig, frame: HoodFrame | null, tint: THREE.Color, head: HoodHead | null): void {
  if (!head || !frame) return;
  const { neck, y, radius, headAt, chestAt } = frame;
  const data = dataFrom(frame.fromRoot);
  const body = there(bodyMesh(rig), 'her body');
  // Up, it comes down over the collar on to her shoulders, just beyond the collar's fall, so it plainly joins the coat.
  const up = buildHood(head, { y: y - 0.01, radius: radius + COAT_COLLAR.out + 0.008, x: neck[0], z: neck[2] });
  const back = new Map(frame.back);
  const backAt = (yy: number): number => {
    const k = Math.round(yy * 100);
    for (let d = 0; d < 6; d++) {
      for (const j of [k - d, k + d]) {
        const at = back.get(j);
        if (at !== undefined) return at;
      }
    }
    return neck[2] - radius;
  };
  // Pushed back, it's the hood as it would be gathered inside the collar (the wide bottom of the one up would stand up behind
  // her head once turned over), lying on her back.
  const collarTop = y + COAT_COLLAR.stand * 0.6;
  const gathered = buildHood(head, { y: collarTop, radius: radius - COAT_COLLAR.lean - 0.012, x: neck[0], z: neck[2] });
  const down = lowerHood(gathered, [neck[0], collarTop, neck[2] - radius], backAt);
  const edgeTint = tint.clone().multiplyScalar(0.7);
  const mesh = (hood: HoodMesh, name: string, share: (pt: number[]) => number): THREE.Mesh => {
    const positions: V3[] = [];
    const weights: number[][][] = [];
    const colors: number[] = [];
    hood.points.forEach((pt, i) => {
      const k = share(pt);
      const skin = vec.lerp(headAt.skin, chestAt.skin, k);
      positions.push(unskin(skin, pt));
      weights.push(blendWeights(headAt.weights, chestAt.weights, k));
      const c = hood.kind[i] === 'wax' ? tint : hood.kind[i] === 'edge' ? edgeTint : null;
      colors.push(...(c ? [c.r, c.g, c.b] : tartan(hood.uv[i])));
    });
    const index = hood.tris.flat();
    return skinnedFromArrays(
      rig,
      body,
      data,
      name,
      { positions, normals: smoothArrayNormals(positions, index), weights, colors, index },
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: COAT.roughness, side: THREE.DoubleSide }),
    );
  };
  rig.hood = {
    up: mesh(up, 'hoodUp', (pt) => chestShare(pt[1], up.shape)),
    down: mesh(down, 'hoodDown', () => 1),
    hair: hairUnderHood(rig, up.shape),
  };
  // up or down as she has it once she is fitted (fitGarments, settleHead)
}

/** Her hair as it was before it was tied back (each mesh's own copy of its points and skin weights), put back for a refit. */
function letHairDown(rig: OutfitRig): void {
  for (const { mesh, loose, looseIndex, looseWeight } of rig.hairTied ?? []) {
    const position = plainAttribute(mesh, 'position');
    const skinIndex = plainAttribute(mesh, 'skinIndex');
    const skinWeight = plainAttribute(mesh, 'skinWeight');
    position.array.set(loose);
    skinIndex.array.set(looseIndex);
    skinWeight.array.set(looseWeight);
    position.needsUpdate = skinIndex.needsUpdate = skinWeight.needsUpdate = true;
    bodyNormals(mesh);
  }
  rig.hairTied = null;
  rig.ponytail = null;
}

/** One of a mesh's attributes as a plain array of its own (her body's are: loaded, never interleaved). */
function plainAttribute(mesh: THREE.Mesh, name: string): THREE.BufferAttribute {
  const a: unknown = mesh.geometry.attributes[name];
  if (!(a instanceof THREE.BufferAttribute)) throw new TypeError(`${mesh.name || 'a mesh'} has no plain ${name}`);
  return a;
}

/** The map from a mesh's stored points to where they stand (in root space, as bodyData's `skin`) for a point on one bone alone. */
function headSkin(mesh: THREE.SkinnedMesh, md: { fromRoot: THREE.Matrix4 }, boneIndex: number): number[] {
  mesh.skeleton.update();
  const toRoot = md.fromRoot.clone().invert();
  const e = new THREE.Matrix4().fromArray(there(mesh.skeleton.boneMatrices, 'her bone matrices'), boneIndex * 16).premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix).premultiply(toRoot).multiply(md.fromRoot).elements;
  return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
}

/**
 * A ponytail (ponytail.js): her hair pulled in tight to her head and up off the back of her neck, then a band and a tail on her head
 * bone, the tail bent each frame below its root to hang down her back (PonytailSwing), and a few loose strands at her temples and nape.
 * In the rest pose, with the posed body for rays.
 */
function addPonytail(rig: OutfitRig, style: OutfitStyle): undefined {
  const body = bodyMesh(rig);
  const b = rig.bones;
  const head = measureHead(rig);
  const headBone = b.Head;
  const chest = b.Spine2;
  if (!body || !head || !headBone || !b.Neck || !chest || !b.LeftToeBase || !b.RightToeBase) return;
  const root = rig.root;
  const data = bodyData(rig, body);
  const Hb = bonePos(rig, 'Head');
  const up = new THREE.Vector3(0, 1, 0);
  // Her frame from her feet: forward is where her toes point.
  const forward = bonePos(rig, 'LeftToeBase').add(bonePos(rig, 'RightToeBase')).sub(bonePos(rig, 'LeftFoot')).sub(bonePos(rig, 'RightFoot'));
  forward.y = 0;
  forward.normalize();
  const back = forward.clone().negate();
  const right = forward.clone().cross(up).normalize();
  const k = (head.top - Hb.y) / 0.22; // her head against the one this was measured on
  const C = Hb.clone().addScaledVector(up, 0.07 * k); // the middle of her skull
  // How far from C her scalp is that way (her skin, not her hair), in root space, or null where there's none (the top of her head).
  const toWorld = (pt: THREE.Vector3): THREE.Vector3 => root.localToWorld(pt.clone());
  const cWorld = toWorld(C);
  const scalp = (dir: THREE.Vector3): number | null => {
    const end = toWorld(C.clone().addScaledVector(dir, 0.3));
    raycaster.set(cWorld, end.clone().sub(cWorld).normalize());
    raycaster.far = cWorld.distanceTo(end);
    for (const h of raycaster.intersectObject(castAt(rig, body), false)) {
      if (data.paint(faceOf(h).a) === 'hair') continue;
      return root.worldToLocal(h.point.clone()).distanceTo(C);
    }
    return null;
  };
  const margin = 0.005 * k;
  // Below these heights her hair is lifted: the nape at the back, over her ears at the side, the hairline at the front.
  const floorAt = (dir: THREE.Vector3): number => {
    const h = dir.clone().addScaledVector(up, -dir.dot(up));
    const front = h.lengthSq() > 1e-8 ? h.normalize().dot(forward) : 0;
    // Over and behind her ears the line rises quickly from the nape, so her ears show.
    const lift = front < -0.4 ? THREE.MathUtils.lerp(0.045, -0.02, (-front - 0.4) / 0.6) : front < 0 ? THREE.MathUtils.lerp(0.1, 0.045, -front / 0.4) : THREE.MathUtils.lerp(0.1, 0.15, front);
    return Hb.y + lift * k;
  };

  // Her hair pulled in, in each of her meshes painted hair (her own copy of the geometry: the girls' clones share it). Pulled onto her
  // skull, it is skinned to her head bone alone: the loose hair at the back was partly on her neck and chest bones, so when she turned
  // her head the hair now on her skull stayed behind with her neck and tore across the back of her head, up to 10 cm off it (#1243).
  const tied: TiedHair[] = [];
  const meshes: THREE.SkinnedMesh[] = [];
  rig.model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && !rig.outfitParts.includes(o)) meshes.push(o);
  });
  const p = new THREE.Vector3();
  for (const mesh of meshes) {
    const md = mesh === body ? data : bodyData(rig, mesh);
    const headIndex = mesh.skeleton.bones.findIndex((bone) => bone.name === 'Head');
    if (headIndex < 0) continue;
    const onHead = headSkin(mesh, md, headIndex);
    const moves: [number, V3, V3][] = [];
    md.verts.forEach((q, i) => {
      if (md.paint(i) !== 'hair') return;
      p.fromArray(q.rest);
      const dir = p.clone().sub(C).normalize();
      p.y = Math.max(p.y, floorAt(dir));
      dir.copy(p).sub(C).normalize();
      const s = scalp(dir);
      if (s != null) p.copy(C).addScaledVector(dir, s + margin);
      moves.push([i, unskin(onHead, p.toArray()), p.toArray()]);
    });
    if (!moves.length) continue;
    if (!mesh.userData.ownGeometry) {
      mesh.geometry = mesh.geometry.clone();
      mesh.userData.ownGeometry = true;
    }
    const attr = plainAttribute(mesh, 'position');
    const skinIndex = plainAttribute(mesh, 'skinIndex');
    const skinWeight = plainAttribute(mesh, 'skinWeight');
    // `points` and `aimed` (where each was put, in root space as she stands) for the tests.
    tied.push({ mesh, points: moves.map(([i]) => i), aimed: moves.map(([, , at]) => at), loose: attr.array.slice(), looseIndex: skinIndex.array.slice(), looseWeight: skinWeight.array.slice() });
    for (const [i, at] of moves) {
      p.fromArray(at).applyMatrix4(md.fromRoot).toArray(attr.array, i * 3);
      skinIndex.setXYZW(i, headIndex, 0, 0, 0);
      skinWeight.setXYZW(i, 1, 0, 0, 0);
    }
    attr.needsUpdate = skinIndex.needsUpdate = skinWeight.needsUpdate = true;
    bodyNormals(mesh);
    dressing?.delete(mesh); // her hair has moved
  }
  rig.hairTied = tied;

  // Her hair's colour: the body's own texture at one of her hair's points, so it matches whatever colour hers is.
  const hairAt = data.verts.findIndex((_, i) => data.paint(i) === 'hair');
  const uv = body.geometry.attributes.uv;
  const hairUv = hairAt >= 0 ? [uv.getX(hairAt), uv.getY(hairAt)] : [0, 0];
  const hairMat = new THREE.MeshStandardMaterial({ map: standardOf(body).map, vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const geometryOf = (part: HairMesh): THREE.BufferGeometry => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(part.points.flat(), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(part.shade.flatMap((s) => [s, s, s]), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(part.points.flatMap(() => hairUv), 2));
    geo.setIndex(part.tris.flat());
    geo.computeVertexNormals();
    return geo;
  };

  // The band: high at the back of her crown.
  const bandAt = (el: number, out: number): THREE.Vector3 => {
    const dir = back.clone().multiplyScalar(Math.cos(el)).addScaledVector(up, Math.sin(el));
    const s = scalp(dir);
    return C.clone().addScaledVector(dir, (s != null ? s + margin : 0.145 * k) + out * k);
  };
  // Low (`style.low`, the tuner's, #1507): at the nape, just above where her hair meets her neck, and short, a work ponytail.
  const band = style.low ? bandAt(-0.3, 0.004) : bandAt(0.62, 0.004);
  // Under a helmet: just below its rim at the back.
  const rimY = head.top - RIM_BELOW_CROWN - 0.04 * k;
  const low = bandAt(Math.asin(THREE.MathUtils.clamp((rimY - C.y) / (0.11 * k), -0.9, 0.9)), 0.003);
  // Her back as the tail falls down it: how far back of the band her body is, `d` below it, down her middle.
  const backAt = (d: number): number | null => {
    const at = band.clone().addScaledVector(up, -d);
    const from = toWorld(at.clone().addScaledVector(back, 0.3));
    const to = toWorld(at.clone().addScaledVector(back, -0.15));
    raycaster.set(from, to.clone().sub(from).normalize());
    raycaster.far = from.distanceTo(to);
    for (const h of raycaster.intersectObject(castAt(rig, body), false)) {
      if (data.paint(faceOf(h).a) === 'hair') continue;
      return root.worldToLocal(h.point.clone()).sub(band).dot(back);
    }
    return null;
  };
  // Long enough to fall between her shoulder blades.
  const blades = data.bones.Spine2[1] + 0.25 * (data.bones.Neck[1] - data.bones.Spine2[1]);
  const tail = style.low ? buildTail(0.12 * k, backAt, LOW_TAIL) : buildTail(band.y - blades, backAt);
  const pivot = new THREE.Group();
  pivot.name = 'ponytail';
  pivot.position.copy(band);
  pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
  const hair = new THREE.Mesh(geometryOf(tail.hair), hairMat);
  hair.castShadow = true;
  const elastic = new THREE.Mesh(geometryOf(tail.band), new THREE.MeshStandardMaterial({ color: style.band ?? '#151515', vertexColors: true, roughness: 0.6 }));
  pivot.add(hair, elastic);
  root.add(pivot);
  headBone.attach(pivot);
  rig.outfitParts.push(pivot);
  const lowLocal = headBone.worldToLocal(toWorld(low));

  // A few loose strands: one at each temple falling beside her face, and two short wisps at her nape. Each kept off her skin.
  const off = (pt: V3, clear: number): V3 => {
    const at = new THREE.Vector3().fromArray(pt);
    const dir = at.clone().sub(C).normalize();
    const s = scalp(dir);
    const need = s == null ? 0 : s + clear - at.distanceTo(C);
    return need > 0 ? dir.multiplyScalar(need).toArray() : [0, 0, 0];
  };
  const down = up.clone().negate().toArray();
  const pieces: HairMesh[] = [];
  const weight: number[] = []; // how much of the wind's push each point takes (#129): none at the root, all at a temple strand's end
  const blowable = (piece: HairMesh, length: number): void => {
    pieces.push(piece);
    for (const u of there(piece.along, 'a strand\'s points along it')) weight.push(u * u * (length / (0.075 * k)));
  };
  for (const side of [1, -1]) {
    const dir = forward.clone().multiplyScalar(0.55).addScaledVector(right, side * 0.83).addScaledVector(up, 0.42).normalize();
    const rootPt = C.clone().addScaledVector(dir, (scalp(dir) ?? 0.1 * k) + margin + 0.002);
    blowable(strand(rootPt.toArray(), down, forward.clone().multiplyScalar(0.4).addScaledVector(right, side * 0.15).toArray(), 0.075 * k, { out: (pt) => off(pt, 0.004 * k) }), 0.075 * k);
  }
  for (const side of [1, -1]) {
    const at = C.clone().addScaledVector(right, side * 0.018 * k);
    at.y = floorAt(back);
    const dir = at.clone().sub(C).normalize();
    const rootPt = C.clone().addScaledVector(dir, (scalp(dir) ?? 0.09 * k) + margin);
    blowable(strand(rootPt.toArray(), down, right.clone().multiplyScalar(side * 0.3).addScaledVector(back, 0.2).toArray(), 0.035 * k, { r0: 0.0016, out: (pt) => off(pt, 0.003 * k) }), 0.035 * k);
  }
  const strandGeo = merge(pieces);
  const outward = Float32Array.from(strandGeo.points.flatMap((pt) => new THREE.Vector3().fromArray(pt).sub(C).normalize().toArray())); // away from her head's middle, in the mesh's own frame (its points stay in root space)
  const strands = new THREE.Mesh(geometryOf(strandGeo), hairMat);
  strands.name = 'ponytailStrands';
  attachToBone(rig, strands, 'Head');
  const blow = { mesh: strands, weight: Float32Array.from(weight), out: outward };
  const ponytail: Ponytail = { pivot, strands, swing: new PonytailSwing(pivot, { hair, low: lowLocal, chest, params: rig.ponytailParams, strands: blow, air: rig.hairAir }) };
  rig.ponytail = ponytail;
  ponytail.swing.underHelmet = !!rig.underHelmet;
}

/** The triangle a ray hit (every hit on a mesh has one). */
function faceOf(h: THREE.Intersection): THREE.Face {
  if (!h.face) throw new TypeError('a ray\'s hit on her with no face');
  return h.face;
}

// --- What she wears for the weather (accessories.js): a woolly hat, sunglasses pushed up, a hair band (on her head bone, her hair
// squashed under them while they show) and gloves (cut from her own hands). docs/decisions/girls.md, "Accessories by the weather (#182)".

/**
 * Her head as the headwear is fitted to it: the middle of her skull `C` and her frame (as the ponytail's), with rays out from C to the
 * outside of her hair (`hair`) and to her scalp under it (`scalp`, null where her hair is all there is). In the rest pose.
 */
function headFrame(rig: OutfitRig): HeadRays | null {
  const body = bodyMesh(rig);
  const b = rig.bones;
  const head = measureHead(rig);
  if (!body || !head || !b.Head || !b.LeftToeBase || !b.RightToeBase || !b.LeftFoot || !b.RightFoot) return null;
  const data = bodyData(rig, body);
  const up = new THREE.Vector3(0, 1, 0);
  const forward = bonePos(rig, 'LeftToeBase').add(bonePos(rig, 'RightToeBase')).sub(bonePos(rig, 'LeftFoot')).sub(bonePos(rig, 'RightFoot'));
  forward.y = 0;
  forward.normalize();
  const right = forward.clone().cross(up).normalize();
  const Hb = bonePos(rig, 'Head');
  const k = (head.top - Hb.y) / 0.22;
  const C = Hb.clone().addScaledVector(up, 0.07 * k);
  const root = rig.root;
  const cWorld = root.localToWorld(C.clone());
  const hair = (dir: THREE.Vector3): number | null => surfaceDistance(rig, body, C, dir, 0.3, true);
  const scalp = (dir: THREE.Vector3): number | null => {
    const end = root.localToWorld(C.clone().addScaledVector(dir, 0.3));
    raycaster.set(cWorld, end.clone().sub(cWorld).normalize());
    raycaster.far = cWorld.distanceTo(end);
    for (const h of raycaster.intersectObject(castAt(rig, body), false)) {
      if (data.paint(faceOf(h).a) === 'hair') continue;
      return root.worldToLocal(h.point.clone()).distanceTo(C);
    }
    return null;
  };
  return { C, forward, right, up, k, hair, scalp, head };
}

/** Her head's frame (headFrame) with its rays out to her hair and her scalp, and her head's measure. */
interface HeadRays extends HeadFrame {
  k: number;
  hair(dir: THREE.Vector3): number | null;
  scalp(dir: THREE.Vector3): number | null;
  head: HoodHead;
}

/** A grid of `value(phi, el)` over her head, smoothed so a lump in her hair doesn't show through, read back between its points. */
function headGrid(
  value: (phi: number, el: number) => number, elLow: number, elHigh: number, { phis = 48, els = 14, passes = 3 } = {},
): (phi: number, el: number) => number {
  let g: number[][] = [];
  for (let i = 0; i < phis; i++) {
    const row: number[] = [];
    for (let j = 0; j < els; j++) row.push(value((i / phis) * Math.PI * 2, elLow + ((elHigh - elLow) * j) / (els - 1)));
    g.push(row);
  }
  for (let n = 0; n < passes; n++) {
    g = g.map((row, i) =>
      row.map((v, j) => {
        const near = [g[(i + 1) % phis][j], g[(i - 1 + phis) % phis][j], row[Math.min(els - 1, j + 1)], row[Math.max(0, j - 1)]];
        return (v * 2 + near.reduce((s, x) => s + x, 0)) / 6;
      }),
    );
  }
  return (phi: number, el: number): number => {
    const u = ((((phi / (Math.PI * 2)) % 1) + 1) % 1) * phis;
    const w = THREE.MathUtils.clamp(((el - elLow) / (elHigh - elLow)) * (els - 1), 0, els - 1);
    const i0 = Math.floor(u) % phis;
    const i1 = (i0 + 1) % phis;
    const j0 = Math.min(els - 2, Math.floor(w));
    const fu = u - Math.floor(u);
    const fw = w - j0;
    const at = (i: number, j: number): number => g[i][j];
    return (at(i0, j0) * (1 - fu) + at(i1, j0) * fu) * (1 - fw) + (at(i0, j0 + 1) * (1 - fu) + at(i1, j0 + 1) * fu) * fw;
  };
}

/** Her hair's points (any of her own meshes painted hair) that `into(rest)` moves (a Vector3 where it goes, or null), loose and moved. */
function pressHair(rig: OutfitRig, into: (rest: THREE.Vector3) => THREE.Vector3 | null): NonNullable<PressedHair> {
  const out: NonNullable<PressedHair> = [];
  const meshes: THREE.SkinnedMesh[] = [];
  rig.model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && !rig.outfitParts.includes(o)) meshes.push(o);
  });
  const v = new THREE.Vector3();
  const q3 = new THREE.Vector3();
  for (const mesh of meshes) {
    const data: HairBody = (!rig.bodyData && dressing?.get(mesh)?.own) || hairData(rig, mesh);
    const index: number[] = [];
    const loose: number[] = [];
    const squashed: number[] = [];
    const position = mesh.geometry.attributes.position;
    data.verts.forEach((q, i) => {
      if (data.paint(i) !== 'hair' || !q) return; // (a point not painted hair is left out of her hair's data)
      const to = into(q3.fromArray(q.rest));
      if (!to || to.distanceTo(q3) < 1e-4) return;
      index.push(i);
      loose.push(...v.fromBufferAttribute(position, i).toArray());
      squashed.push(...v.fromArray(unskin(q.skin, to.toArray())).applyMatrix4(data.fromRoot).toArray());
    });
    if (!index.length) continue;
    // Her own copy of the geometry, so squashing her hair doesn't squash the other girl's (clones share it).
    if (!mesh.userData.ownGeometry) {
      mesh.geometry = mesh.geometry.clone();
      mesh.userData.ownGeometry = true;
    }
    out.push({ mesh, index, loose, squashed });
  }
  return out;
}

/**
 * Her own head and hair as what goes on her head is fitted to them (#1642): her head's measure and each of her meshes' hair points, kept
 * from one change of clothes to the next, as only a change to her hair or her figure moves them and that fits her afresh (refitOutfit).
 */
function ownHead(rig: OutfitRig): NonNullable<OutfitRig['ownHead']> {
  return (rig.ownHead ??= { head: measureHead(rig, { own: true }), hair: new Map() });
}

/** Her own head and hair (ownHead) worked out now, as she is before her hood or hat is settled on her, rather than at a later change's swap. */
function keepOwnHead(rig: OutfitRig): void {
  ownHead(rig);
  rig.model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && !rig.outfitParts.includes(o)) hairData(rig, o);
  });
}

/** Her hair's points of `mesh` alone as bodyData has them (in the worker, all of hers as the page sent them). */
function hairData(rig: OutfitRig, mesh: THREE.SkinnedMesh): HairBody {
  if (rig.bodyData) return bodyData(rig, mesh);
  const { hair } = ownHead(rig);
  const known = hair.get(mesh);
  if (known) return known;
  const fresh = freshBodyData(rig, mesh, false, true);
  hair.set(mesh, fresh);
  return fresh;
}

/** Puts a pressHair list's points loose or squashed. */
function placeHair(list: PressedHair, squash: boolean): void {
  for (const { mesh, index, loose, squashed } of list ?? []) {
    const pos = mesh.geometry.attributes.position;
    const from = squash ? squashed : loose;
    for (let k = 0; k < index.length; k++) pos.setXYZ(index[k], from[k * 3], from[k * 3 + 1], from[k * 3 + 2]);
    pos.needsUpdate = true;
  }
}

/** The woolly hat (headwear.js): the beanie and, on Jess's, its bobble, on her head bone; her hair pressed in under it. */
function addHat(rig: OutfitRig, style: OutfitStyle): Made | null {
  const f = headFrame(rig);
  if (!f) return null;
  // With her hair tied back it sits a little higher at the back, so the ponytail comes out under it.
  const p = { ...BEANIE, ...(style.ponytail ? { backEl: style.low ? 0.18 : 0.1 } : {}) };
  const clear = 0.0015;
  const keep = 0.008 * f.k; // her hair under it, squashed to this
  const lowest = p.backEl - 0.35;
  const snug = headGrid(
    (phi, el) => {
      const dir = headDir(f, phi, el);
      const out = f.hair(dir) ?? 0.11 * f.k;
      const s = f.scalp(dir);
      return (s != null ? Math.min(out, s + keep) : out - 0.003) + clear;
    },
    lowest,
    Math.PI / 2,
  );
  // The bobble merged into the hat: one draw for the lot (the frame budget counts every mesh on the girls).
  const hatColour = there(style.hat, 'a woolly hat\'s colour');
  const geos = [beanieGeometry(f, snug, hatColour, p)];
  if (style.bobble) {
    const bob = bobbleGeometry(hatColour);
    const at = f.C.clone().addScaledVector(f.up, snug(0, Math.PI / 2) + p.slack + p.bobble * 0.72);
    bob.translate(at.x, at.y, at.z);
    geos.push(bob);
  }
  const hat = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide }));
  hat.name = 'woollyHat';
  attachToBone(rig, hat, 'Head');
  const parts = [hat];
  const d = new THREE.Vector3();
  const hair = pressHair(rig, (q) => {
    d.copy(q).sub(f.C);
    const r = d.length();
    if (r < 1e-6) return null;
    d.divideScalar(r);
    const { phi, el } = dirAngles(f, d);
    const rim = rimElevation(phi, p);
    if (el < rim - 0.3) return null;
    // Above the fold, in under the knit; just below it, pulled in to come out from under the turn-up rather than through it.
    const below = THREE.MathUtils.clamp((rim + 0.02 - el) / 0.32, 0, 1);
    const limit = snug(phi, Math.max(el, rim)) - 0.003 + below * (p.turnOut + 0.04 * below);
    return r > limit ? f.C.clone().addScaledVector(d, limit) : null;
  });
  return { parts, hair };
}

/** The sunglasses (headwear.js) pushed up on her head, the frame laid over her hair and the arms tucked into it at her sides. */
function addSunglasses(rig: OutfitRig): Made | null {
  const f = headFrame(rig);
  if (!f) return null;
  const p = SUNGLASSES;
  const d0 = headDir(f, 0, p.el);
  const toCrown = headDir(f, 0, p.el + 0.01).sub(d0).normalize();
  const acrossAx = new THREE.Vector3().crossVectors(toCrown, d0).normalize();
  const r0 = f.hair(d0) ?? 0.11 * f.k;
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  // (x, y) on the flat glasses to a way out from C: y along towards her crown, then x across her head.
  const dirAt = (x: number, y: number): THREE.Vector3 => {
    q1.setFromAxisAngle(acrossAx, -y / r0);
    const along = d0.clone().applyQuaternion(q1);
    const crownNow = toCrown.clone().applyQuaternion(q1);
    q2.setFromAxisAngle(crownNow, x / r0);
    return along.applyQuaternion(q2);
  };
  const span = p.bridge / 2 + p.lensTop + p.rim + 0.006;
  const xs = 13;
  const ys = 5;
  const grid: number[][] = [];
  for (let i = 0; i < xs; i++) {
    const row: number[] = [];
    for (let j = 0; j < ys; j++) {
      const x = -span + (2 * span * i) / (xs - 1);
      const y = -0.03 + (0.06 * j) / (ys - 1);
      row.push(f.hair(dirAt(x, y)) ?? r0);
    }
    grid.push(row);
  }
  for (let n = 0; n < 2; n++) for (let i = 1; i < xs - 1; i++) for (let j = 0; j < ys; j++) grid[i][j] = (grid[i - 1][j] + 2 * grid[i][j] + grid[i + 1][j]) / 4;
  const radiusAt = (x: number, y: number): number => {
    const u = THREE.MathUtils.clamp(((x + span) / (2 * span)) * (xs - 1), 0, xs - 1.001);
    const w = THREE.MathUtils.clamp(((y + 0.03) / 0.06) * (ys - 1), 0, ys - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(w);
    const fu = u - i;
    const fw = w - j;
    return (grid[i][j] * (1 - fu) + grid[i + 1][j] * fu) * (1 - fw) + (grid[i][j + 1] * (1 - fu) + grid[i + 1][j + 1] * fu) * fw;
  };
  const place = (x: number, y: number): { at: THREE.Vector3, out: THREE.Vector3 } => {
    const out = dirAt(x, y);
    return { at: f.C.clone().addScaledVector(out, radiusAt(x, y) - p.sink), out };
  };
  const { frame, lenses } = sunglassesFlat(p);
  // A cheap dark tortoiseshell frame and smoky lenses with a shine, so they read apart from black hair; one mesh, coloured by point.
  const tint = (geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
    const c = new THREE.Color(hex);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    return geo;
  };
  const FRAME = '#3a2a22';
  const LENS = '#2e3d47';
  // The arms: from each hinge back along her head above her ears, going into her hair towards their ends.
  const h = hingeAt(p);
  const arms = [];
  for (const side of [1, -1]) {
    const hinge = place(side * h.x, h.y);
    const start = hinge.at.clone().addScaledVector(hinge.out, p.depth * 0.5);
    const { phi, el } = dirAngles(f, start.clone().sub(f.C).normalize());
    const pts = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const dir = headDir(f, phi + Math.sign(phi || side) * 1.05 * t, el - 0.42 * t);
      const r = s === 0 ? start.distanceTo(f.C) : (f.hair(dir) ?? r0) + p.armThick * 0.3 - p.tuck * t * t;
      pts.push(f.C.clone().addScaledVector(dir, r));
    }
    arms.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, p.armThick / 2, 6, false));
  }
  const armGeos = arms.map((g) => {
    const ng = g.toNonIndexed();
    ng.deleteAttribute('uv');
    return tint(ng, FRAME);
  });
  const glasses = new THREE.Mesh(
    mergeGeometries([tint(layOnHead(frame, place), FRAME), tint(layOnHead(lenses, place), LENS), ...armGeos]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35 }),
  );
  glasses.name = 'sunglasses';
  attachToBone(rig, glasses, 'Head');
  // Her hair under the frame pressed down under it, so none comes up through the lenses.
  const d = new THREE.Vector3();
  const hair = pressHair(rig, (q) => {
    d.copy(q).sub(f.C);
    const r = d.length();
    d.divideScalar(r);
    const c = d.dot(d0);
    if (c < 0.5) return null;
    const lx = Math.atan2(d.dot(acrossAx), c) * r0; // dirAt's x and y, back from the direction
    const ly = Math.atan2(d.dot(toCrown), c) * r0;
    if (Math.abs(lx) > span + 0.004 || Math.abs(ly) > p.lensHigh / 2 + p.rim + 0.008) return null;
    const limit = radiusAt(lx, ly) - p.sink - 0.0015;
    return r > limit ? f.C.clone().addScaledVector(d, limit) : null;
  });
  return { parts: [glasses], hair };
}

/** The hair band (headwear.js): over her hair from ear to ear and in under it at the back, the hair under it pressed in. */
function addHairBand(rig: OutfitRig, colour: string | null | undefined): Made | null {
  const f = headFrame(rig);
  if (!f) return null;
  const radius = (dir: THREE.Vector3, under: number): number => {
    const out = f.hair(dir) ?? 0.11 * f.k;
    const s = f.scalp(dir);
    const onHair = out - 0.0025;
    const onScalp = (s != null ? Math.min(out - 0.003, s + 0.0012) : out - 0.01);
    return onHair + (onScalp - onHair) * under;
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const geo = hairBandGeometry(f, radius, there(colour, 'a hair band\'s colour'));
  const band = new THREE.Mesh(geo, mat);
  band.name = 'hairBand';
  attachToBone(rig, band, 'Head');
  const { a, b, n } = bandAxes(f);
  const d = new THREE.Vector3();
  const half = HAIR_BAND.width / 2 / 0.1;
  // Pressed in under it to its own underside, and less so a little either side, so a big triangle of her hair can't stand over it.
  const hair = pressHair(rig, (q) => {
    d.copy(q).sub(f.C);
    const r = d.length();
    d.divideScalar(r);
    const across = d.dot(n) / half;
    if (Math.abs(across) > 2.4) return null;
    const t = Math.atan2(d.dot(b), d.dot(a));
    if (bandUnder(t) > 0.5) return null;
    const limit = geo.userData.radiusAt(t, THREE.MathUtils.clamp(across, -1, 1)) - 0.0012 + Math.max(0, Math.abs(across) - 1) * 0.006;
    return r > limit ? f.C.clone().addScaledVector(d, limit) : null;
  });
  return { parts: [band], hair };
}

/** Gloves: her hands and wrists a few millimetres out, a ribbed cuff a hand's width up her forearm, knitted and a bit bobbled. */
function addGloves(rig: OutfitRig, colour: string | null | undefined): Made | null {
  const body = bodyMesh(rig);
  if (!body) return null;
  const data = bodyData(rig, body);
  const base = new THREE.Color(colour ?? undefined);
  const CUFF = 0.05; // metres up her forearm from her wrist
  // Points that stand in one place (her mesh is split along its seams) go out along one normal between them, or the glove opens there.
  const groups = new Map<string, THREE.Vector3>();
  const keyOf = (i: number): string => data.verts[i].bind.map((x) => Math.round(x * 2e4)).join(',');
  const welded = (i: number): V3 => {
    const key = keyOf(i);
    let n = groups.get(key);
    if (!n) groups.set(key, (n = new THREE.Vector3()));
    return n.toArray();
  };
  for (let i = 0; i < data.verts.length; i++) {
    if (data.paint(i) !== 'skin') continue;
    const key = keyOf(i);
    let sum = groups.get(key);
    if (!sum) groups.set(key, (sum = new THREE.Vector3()));
    sum.add(new THREE.Vector3().fromArray(data.verts[i].normal));
  }
  for (const n of groups.values()) n.normalize();
  const positions: V3[] = [];
  const normals: V3[] = [];
  const weights: number[][][] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const side of ['Left', 'Right']) {
    const wrist = data.bones[`${side}Hand`];
    const elbow = data.bones[`${side}ForeArm`];
    if (!wrist || !elbow) continue;
    const axis = new THREE.Vector3().fromArray(wrist).sub(new THREE.Vector3().fromArray(elbow)).normalize();
    const ref = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = ref.clone().addScaledVector(axis, -ref.dot(axis)).normalize();
    const w = new THREE.Vector3().crossVectors(axis, u);
    const handBone = (bi: number): boolean | undefined => data.boneNames[bi]?.startsWith(`${side}Hand`);
    const foreBone = (bi: number): boolean => data.boneNames[bi] === `${side}ForeArm`;
    const map = new Map<number, number | null>();
    const at = new THREE.Vector3();
    const keep = (i: number): number | null | undefined => {
      if (map.has(i)) return map.get(i);
      const q = data.verts[i];
      const hw = q.weights.reduce((s, [bi, k]) => s + (handBone(bi) ? k : 0), 0);
      const fw = q.weights.reduce((s, [bi, k]) => s + (foreBone(bi) ? k : 0), 0);
      at.fromArray(q.rest).sub(new THREE.Vector3().fromArray(wrist));
      const along = at.dot(axis);
      if (hw + fw < 0.5 || (hw < 0.5 && along < -CUFF) || data.paint(i) !== 'skin') return map.set(i, null).get(i);
      const edge = along + CUFF; // 0 at the cuff's end
      const ang = Math.atan2(at.dot(w), at.dot(u));
      const rib = edge < CUFF * 0.7 ? 0.5 + 0.5 * Math.cos(ang * 26) : 0;
      const out = hw >= 0.5 && along > 0 ? 0.0024 : edge < 0.004 ? 0.0004 + (0.0046 * edge) / 0.004 : 0.005 + rib * 0.0011;
      const nrm = welded(i);
      positions.push([q.bind[0] + nrm[0] * out, q.bind[1] + nrm[1] * out, q.bind[2] + nrm[2] * out]);
      weights.push(q.weights);
      const fleck = hash2(i, 7) > 0.92 ? 1.22 : 1; // a bobble of pilled wool here and there
      const s = (0.97 + 0.05 * hash2(i, 3)) * fleck * (1 - 0.28 * (edge < CUFF * 0.7 ? 1 - rib : 0));
      colors.push(base.r * s, base.g * s, base.b * s);
      map.set(i, positions.length - 1);
      return map.get(i);
    };
    for (let t = 0; t < data.index.length; t += 3) {
      const tri = [data.index[t], data.index[t + 1], data.index[t + 2]];
      const sideOf = tri.every((i) => data.verts[i].weights.some(([bi]) => handBone(bi) || foreBone(bi)));
      if (!sideOf) continue;
      const ids = tri.map(keep);
      const kept = ids.filter((x): x is number => x != null);
      if (kept.length === ids.length) index.push(...kept);
    }
  }
  if (!index.length) return null;
  for (const n of smoothArrayNormals(positions.map((p) => p), index)) normals.push(n);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = skinnedFromArrays(rig, body, data, 'gloves', { positions, normals, weights, colors, index }, mat);
  return { parts: [mesh] };
}

/** Her hair loose again from under everything that squashes it (a hat, a band, the sunglasses, a hood), before she is measured. */
function relaxHair(rig: OutfitRig): void {
  const hw: Partial<Headwear> = rig.headwear ?? {};
  for (const piece of [rig.hood, hw.hat, hw.sunglasses, hw.hairBand]) placeHair(piece?.hair, false);
}

/**
 * Shows what is on her head as it should be now: her hood up or down, and the hat, sunglasses and hair band off under a helmet (the
 * hat under her hood too: accessoriesShown), with her hair squashed under whatever shows and her ponytail under a helmet's rim or the
 * hat's. `hoodUp` defaults to hers.
 */
export function settleHead(rig: OutfitRig, hoodUp = rig.hoodIsUp): ReturnType<typeof accessoriesShown> {
  relaxHair(rig);
  const hw: Partial<Headwear> = rig.headwear ?? {};
  const up = !!(rig.hood && hoodUp);
  const shown = accessoriesShown(rig.accessoryStyle ?? {}, { helmet: !!rig.underHelmet, hood: up });
  for (const key of ['hairBand', 'sunglasses', 'hat'] as const) {
    const piece = hw[key];
    if (!piece) continue;
    for (const m of there(piece.parts, `her ${key}'s parts`)) m.visible = shown[key];
    if (shown[key]) placeHair(piece.hair, true);
  }
  if (rig.hood) {
    rig.hood.up.visible = up;
    rig.hood.down.visible = !up;
    if (up) placeHair(rig.hood.hair, true); // down, her hair is as relaxHair and the rest left it (letting it out here undid a band's)
  }
  if (rig.ponytail) {
    rig.ponytail.pivot.visible = rig.ponytail.strands.visible = !up; // tucked in under the hood
    rig.ponytail.swing.underHelmet = !!rig.underHelmet || shown.hat;
  }
  return shown;
}

/** Her shin's length, knee to ankle (m): what one along her shin is in shortsFields' u. */
const shinLength = ({ bones }: { bones: Record<string, V3> }): number => (bones.LeftFoot ? Math.max(0.05, Math.hypot(...bones.LeftFoot.map((x, k) => x - bones.LeftLeg[k]))) : 0.4);

/**
 * The shorts as a garment (shorts.js), with the polo tucked into them; or, by `kind` (bottoms.js), jeans, leggings or joggers down to her
 * ankles, `tucked` into her wellies or over her trainers, with their cloth and creases (bottomsLook.js). Named for their kind.
 */
function addBottom(rig: BodyRig, color: string | null | undefined, coat = false, kind = 'shorts', tucked = true): Made | undefined {
  const body = bodyMesh(rig);
  if (!body || !['Spine', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].every((b) => rig.bones[b])) return;
  const data = bodyData(rig, body);
  const cut = BOTTOM_CUTS[kind] ?? SHORTS;
  // Under a coat the seat hangs no further off her than the coat does, or it shows through below the coat's back.
  const { shell, shade, legs } = buildShorts(data, coat ? { ...cut, seatMax: 0.018 } : cut, { tucked });
  const bottomColours: Record<string, string | undefined> = BOTTOM_COLOURS;
  const tint = new THREE.Color((kind === 'shorts' || kind === 'boiler' ? color : bottomColours[kind]) ?? undefined);
  const colors: number[] = [];
  for (const k of shade) colors.push(tint.r * k, tint.g * k, tint.b * k);
  const mesh = skinnedFromArrays(
    rig,
    body,
    data,
    kind,
    { positions: shell.verts.map((q) => q.bind), normals: shell.normals, weights: shell.verts.map((q) => q.weights), colors, index: shell.tris.flat() },
    ['standard', { vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }],
  );
  const made: Made = { mesh, verts: shell.verts, tris: shell.tris };
  if (kind === 'shorts') return made;
  const hemU = Math.max(...legs.map((l) => l[0]));
  // A boiler suit's fly (#185): down the front middle from its waist seam to the crotch, below the top's studs (runFinish).
  const hipsX = kind === 'boiler' ? data.bones.Hips?.[0] ?? 0 : null;
  finish(rig, mesh, ['bottoms', kind, { legs, uHem: hemU, cuffU: !tucked && 'cuff' in cut && cut.cuff ? cut.cuff / shinLength(data) : 0, tuckU: tucked ? ('tuckFrom' in cut ? cut.tuckFrom : undefined) : 0 }, hipsX]);
  return made;
}

// How far over a jumper's hem beside it (m) her bottoms are left undrawn (hideBottom). In front from just under it, as her thigh lifts them out
// through it there (from 3 cm over it they still showed); behind her only well over it, as the hem rides up when she leans and left a hole.
const UNDER_HEM = { front: -0.015, behind: 0.03 };

/** How high a hem's points are beside `p`: the nearest of them, looked at from above. */
function beside(hem: V3[], p: V3): number {
  let near = Infinity, at = Infinity;
  for (const h of hem) {
    const d = (h[0] - p[0]) ** 2 + (h[2] - p[2]) ** 2;
    if (d < near) (near = d), (at = h[1]);
  }
  return at;
}

/**
 * Her bottoms left undrawn above the hem of a jumper over them (#2302): leant over a quad's bars, they came out through it at her side as
 * her thigh lifted. The same mesh with fewer of its triangles, so putting a jumper on doesn't build them again.
 */
function hideBottom(bottom: Made | null, jumper: Made | null): void {
  if (!bottom?.mesh || !bottom.verts || !bottom.tris) return;
  const { verts, tris } = bottom;
  const key = jumper?.built ? sig(jumper) : null;
  if ((bottom.hiddenKey ?? null) === key) return;
  const hem = jumper?.built ? jumper.built.shell.verts.filter((v) => v.edge === 'hem').map((v) => v.rest) : [];
  const middle = hem.reduce((n, h) => n + h[2], 0) / hem.length; // her front is +z
  const above = verts.map(({ rest }) => rest[1] > beside(hem, rest) + (rest[2] > middle ? UNDER_HEM.front : UNDER_HEM.behind));
  bottom.mesh.geometry.setIndex(tris.filter((t) => !t.every((i) => above[i])).flat());
  bottom.hiddenKey = key;
}

const DUNGAREE_CLEAR = 0.005; // a bib stands at least this far out from the top under it (m)
// A plaid or a rugby shirt tucked in under dungarees as her polo is into her shorts: untucked, its tail stood out over their front below
// the bib and in behind it above (#870).
// Held to her under the bib, it hangs off her below her bust no further than her polo does.
const TUCKED_IN = { tucked: true, hemDrop: POLO.hemDrop, tuckEase: POLO.tuckEase, blouse: POLO.blouse, hemBand: 0, hemEase: null, clearShorts: 0, vent: null, hangSlope: POLO.hangSlope, hangMax: POLO.hangMax };

/**
 * Dungarees (#870, dungarees.js) over `under`, the top she has on: their bib stood clear of it, their straps laid over it, and their
 * clasps, buttons and pockets laid on them, all one mesh of her bottoms' cloth with the metal its own colour. Kept as a top is (wearTop),
 * so what goes over them can tuck them in and hide them where they are covered.
 */
function addDungarees(rig: BodyRig, style: OutfitStyle, unders: (LaidTop | null)[]): Made | null {
  const body = bodyMesh(rig);
  if (!body || !['Spine', 'Hips', 'Neck', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].every((b) => rig.bones[b])) return null;
  // From her covered body, as the tops are: bridged across her cleavage, so the bib is too.
  const data = bodyData(rig, body, { cover: true });
  // Clear of all she has on under it: her polo shows between an open plaid's fronts, over the bib's top.
  const shells = unders.filter((u): u is LaidTop => !!u).map((u) => u.shell());
  const top: GarmentMesh | null = shells.length ? { verts: shells.flatMap((s) => s.verts), tris: [] } : null;
  let base = 0;
  for (const s of shells) {
    top?.tris.push(...s.tris.map((t) => t.map((i) => i + base)));
    base += s.verts.length;
  }
  const built = buildDungarees(data, { top, sideOpen: style.sideOpen ? 1 : 0, strapDown: !!style.strapDown, gap: DUNGAREE_CLEAR });
  const cloth = new THREE.Color(style.dungareesColour ?? BOTTOM_COLOURS.dungarees);
  const metal = new THREE.Color(DUNGAREE_PARTS.metal);
  const thread = new THREE.Color(DUNGAREE_PARTS.thread);
  const colors: number[] = [];
  built.shade.forEach((k, i) => {
    const c: THREE.Color | undefined = [cloth, metal, thread][built.tone[i]];
    const tone = c ?? cloth;
    colors.push(tone.r * k, tone.g * k, tone.b * k);
  });
  const { shell } = built;
  const mat: Recipe = ['standard', { vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }];
  const mesh = skinnedFromArrays(rig, body, data, 'dungarees', { positions: shell.verts.map((q) => q.bind), normals: shell.normals, weights: shell.verts.map((q) => q.weights), colors, index: shell.tris.flat() }, mat);
  const uHem = Math.max(...built.legs.map((l) => l[0]));
  finish(rig, mesh, ['bottoms', 'dungarees', { legs: built.legs, uHem, tuckU: DUNGAREES.tuckFrom, metal: built.metal }, null]);
  // Under a jumper or a wax jacket the bib, which hangs off her below her bust, is drawn in under it as far as it needs.
  return { data, built, spec: DUNGAREES, mesh, pristine: shell.verts.map((v) => [v.rest, v.bind]), applied: [], wanted: [], tuck: { most: 0.035, gap: 0.005 }, hideEdges: true };
}

/**
 * The tops under dungarees as their bib and straps are laid over them (#1834): `outer` (a second polo if `outerButtoned`) and her `polo`,
 * each { key, shell() } or null. A polo with buttons undone is taken as done up, tucked as it is under the top over it. A button done or
 * undone cut its V again and moved its points all down her by a hair, so the dungarees laid over it were built again: 3.6 to 5.1 s over
 * them against 0.7 s over jeans. Laid over it done up, they are kept through its buttons, the same to the bit as a fresh fitting's. Its
 * V is above the bib, and what of it comes under the bib is tucked in behind it as before (tuckUnder).
 */
function bibUnders(outer: Made | null, outerButtoned: boolean, polo: Made | null): (LaidTop | null)[] {
  const over = laidAs(outer, outerButtoned, null);
  return [over, laidAs(polo, true, polo?.wanted?.length ? over : null)];
}

/** A top under dungarees as they are laid over it (laidAs): its key, and its shell as they see it. */
interface LaidTop { key: string, redone?: boolean, shell(): GarmentMesh }

/** One top under dungarees (bibUnders): as it is, or done up if `buttoned` and undone, and tucked again under `over` if that is done up. */
function laidAs(made: Made | null, buttoned: boolean, over: LaidTop | null): LaidTop | null {
  if (!made?.built) return null;
  const top = topOf(made);
  const undone = buttoned && (top.spec.open ?? 0) > 0;
  // Before the dungarees a top is tucked under the top over it at most (wearBody): her polo under a plaid or a second polo. A buttoned one
  // by its cut done up, which is all of it they are laid on: done up already, built as that cut is.
  const key = `${buttoned ? JSON.stringify({ ...top.spec, open: 0 }) : top.gen}${over ? `<${over.key}` : ''}`;
  if (!undone && !over?.redone) return { key, shell: () => top.built.shell };
  let shell: GarmentMesh | null = null;
  const make = (): GarmentMesh => {
    const from = undone ? buildTop(top.data, { ...top.spec, open: 0 }).shell : top.built.shell;
    const out = { ...from, verts: from.verts.map((v, i) => (undone ? { ...v } : { ...v, rest: there(top.pristine, 'a top\'s own shape')[i][0], bind: there(top.pristine, 'a top\'s own shape')[i][1] })) };
    if (over) tuckSleeves(out, over.shell(), top.data, top.tuck);
    return out;
  };
  return { key, redone: true, shell: () => (shell ??= make()) };
}

/** Per-vertex normals for plain arrays (each vertex the sum of its faces). */
function smoothArrayNormals(positions: V3[], index: number[]): V3[] {
  const sums = positions.map(() => new THREE.Vector3());
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(positions[index[t]]);
    b.fromArray(positions[index[t + 1]]);
    c.fromArray(positions[index[t + 2]]);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    for (let k = 0; k < 3; k++) sums[index[t + k]].add(n);
  }
  return sums.map((s) => s.normalize().toArray());
}

function addGarments(rig: OutfitRig, outfit: Outfit): void {
  withPosedBody(rig, () => fitGarments(rig, outfit));
}

/**
 * Everything she has on, in four parts (#1641): what goes on her head and hands and her body garments and feet, then the coat's hood.
 * The body garments are the part fitted in a worker in play (fitter.js, fitBodyRecorded); the rest needs her posed body or her hair.
 */
function addEachGarment(rig: OutfitRig, outfit: Outfit): void {
  wearHead(rig, outfit);
  (bodyInstead ?? wearBody)(rig, outfit);
  wearFeet(rig, outfit);
  wearHood(rig, fittingOf(rig).hoodFor);
}

function wearHead(rig: OutfitRig, outfit: Outfit): void {
  const style = outfit.style ?? {};
  // first: the hood squashes her hair as the ponytail leaves it (a change to it fits her afresh, refitOutfit)
  wear(rig, 'ponytail', ponytailKey(style), () => (style.ponytail ? addPonytail(rig, style) : null));
  // What she has on for the weather (accessories.js): what goes on her head fitted to her hair as the ponytail leaves it, and gloves.
  const hair = ponytailKey(style);
  const head = onHead(style);
  rig.accessoryStyle = style;
  rig.headwear = {
    hat: head.hat ? wear(rig, 'hat', [style.hat, !!style.bobble, hair], () => addHat(rig, style)) : null,
    sunglasses: head.sunglasses ? wear(rig, 'sunglasses', [hair], () => addSunglasses(rig)) : null,
    hairBand: head.hairBand ? wear(rig, 'hairBand', [style.hairBand, hair], () => addHairBand(rig, style.hairBand)) : null,
  };
  if (style.gloves) wear(rig, 'gloves', [style.gloves], () => addGloves(rig, style.gloves));
}

/** What goes round her waist and on her legs and feet that is fitted round her posed body (fittedShell's rays): on the page, always. */
function wearFeet(rig: OutfitRig, outfit: Outfit): void {
  const style = outfit.style ?? {};
  const suited = !!outfit.overalls;
  // Her jumper tied round her waist by its sleeves (#186), over her bottoms and the hem of her top; covered by a wax jacket or a suit.
  const { jumperTied, kneePockets, boots, overalls, wellies } = outfit;
  if (jumperTied && !suited && !outfit.coat) wear(rig, 'tiedJumper', [jumperTied], () => addTiedJumper(rig, jumperTied));
  if (kneePockets) wear(rig, 'kneePockets', [kneePockets], () => addKneePockets(rig, kneePockets));
  // Bare legs in boots (the post's, #1553) stop inside them: the model's legs are its jeans, whose flared hems, painted as her skin, came out as cuffs.
  const bareInBoots = !!boots && !!outfit.shorts && outfit.colors?.trousers === 'skin' && !suited;
  if (boots) wear(rig, 'boots', [boots, bareInBoots], () => addBoots(rig, boots, bareInBoots ? 0.58 : 0.7, bareInBoots));
  // The boiler suit's rule pocket down the outside of her right thigh.
  if (overalls) wear(rig, 'rulePocket', [overalls], () => addRulePocket(rig, overalls));
  const feet = feetOf(style);
  if (wellies && feet.trainers) wear(rig, 'trainers', [TRAINER_COLOUR], () => addTrainers(rig));
  else if (wellies) wear(rig, 'wellies', [wellies, feet.socks], () => addWellies(rig, wellies, feet.socks)); // socks drawn with the shaft
  drawBody(rig, wellies && !feet.trainers ? (suited || bottomsOf(style) !== 'shorts' ? LEG_STOPS.long : LEG_STOPS.bare) : bareInBoots ? LEG_STOPS.boots : null, !!style.gloves);
}

/** Her body garments (#1641): pure work on her body data and what is fitted on it, so it can be done in a worker (fitBodyRecorded). */
function wearBody(rig: BodyRig, outfit: Outfit): void {
  // The day's outfit (outfits.js): her polo; a plaid shirt buttoned or open over it; a second polo over hers; or a crop-top. Then
  // the jumper over whatever she has on, then the collars from the inside out, each lying over everything outside its top and the
  // collar under it; under a buttoned plaid, her polo's collar is worn out over the plaid's instead.
  const style = outfit.style ?? {};
  const kind = style.kind ?? 'polo';
  const open = outfit.poloOpen ?? 0;
  // Under a jumper an open collar keeps its done-up points: longer, they crumpled over the jumper's ribbed neck.
  const pop = (spec: CollarSpec): CollarSpec => ({ ...spec, ...(style.popped ? { popped: true } : {}), ...(outfit.jumper ? { openPoints: null } : {}) });
  let polo: Made | null = null;
  let outer: Made | null = null;
  const shirtTie = kind === 'shirtTie';
  fittingOf(rig).hoodFor = null;
  // Her sleeves pushed or rolled up when she's working or hot (#186, sleeves.js): not under a wax jacket's sleeves or in a boiler suit.
  const suited = !!outfit.overalls;
  const sleevesUp = !!outfit.sleevesUp && !outfit.coat && !suited;
  // A cardigan (#868) over her polo, a shirt (no tie) or a plaid buttoned over her polo; hung up in a boiler suit, as a jumper is.
  const beneath = kind === 'cardigan' ? style.cardiganOver ?? 'polo' : null;
  const cardiganOn = kind === 'cardigan' && !suited;
  const rugby = kind === 'rugby'; // a rugby shirt in place of her polo (#869)
  // Dungarees (#870) in place of her bottoms, over whatever she has on top, which is tucked into them: a plaid or a rugby shirt too.
  const dung = bottomsOf(style) === 'dungarees' && !suited && kind !== 'cropTop';
  const tuckedIn = dung ? TUCKED_IN : {};
  if (kind === 'cropTop') wear(rig, 'cropTop', [style.crop], () => addCrop(rig, style.crop));
  else if (rugby) outer = wearTop(rig, 'rugby', style.rugby ?? ['#1f2d4f', '#d8a93a'], { ...RUGBY, open: style.rugbyButtons ?? 0, ...tuckedIn });
  else if (outfit.polo && (!shirtTie || style.shirtOverPolo) && beneath !== 'shirt') polo = wearTop(rig, 'polo', outfit.polo, { ...POLO, ...logoOf(POLO, outfit.logo), ...(outfit.poloCut ?? {}), open: kind === 'doublePolo' ? style.underOpen ?? 0 : shirtTie ? 0 : open }); // done up under a shirt and tie, so its placket and collar show in the shirt's open neck
  if (kind === 'doublePolo') outer = wearTop(rig, 'overPolo', style.over, { ...OVER_POLO, open });
  const shut = { ...(polo ? PLAID_OVER : PLAID), open: shirtButtonsUndone(style), ...tuckedIn };
  if (kind === 'plaid' || beneath === 'plaid') {
    // Open all the way down and nothing over it, its fronts blow in the wind (clothWindView.js, #188): the shirt, its placket and buttons.
    // Not tucked into dungarees, whose bib holds them.
    const free = kind === 'plaid' && (style.plaidOpen || shut.open >= PLAID.studs) && !outfit.jumper && !style.gilet && !outfit.coat && !dung; // still under a gilet too, or its fronts swung out through it
    outer = wearTop(rig, 'plaid', style.plaid, style.plaidOpen && kind === 'plaid' ? { ...PLAID_OPEN, ...tuckedIn } : shut, { free }, (parts) => {
      if (free) for (const m of parts) m.userData.openFront = true;
    });
  }
  if (shirtTie) {
    // Done right up (cuffs at the wrist), or loosened: the top one or two undone and the sleeves rolled to the elbow (rolled too done up
    // with her sleeves up).
    const spec = style.tieLoose || sleevesUp ? (polo ? SHIRT_ROLLED_OVER : SHIRT_ROLLED) : polo ? SHIRT_OVER : SHIRT;
    outer = wearTop(rig, 'shirt', style.shirt ?? '#f4f3ef', { ...spec, open: shirtButtonsUndone(style) });
  } else if (beneath === 'shirt') {
    // A shirt with no tie under a cardigan: its cuffs at her wrists, or rolled under a cardigan's sleeves pushed up.
    const spec = sleevesUp || style.cardiganPushed ? { ...SHIRT_ROLLED, tieOver: false } : SHIRT;
    outer = wearTop(rig, 'shirt', style.shirt ?? '#f4f3ef', { ...spec, open: style.shirtButtons ?? 0 });
  }
  if (polo && outer) tuckUnder(polo, outer);
  // The dungarees over it, before anything goes over them: their bib stood clear of it and their straps laid on it, it tucked in behind them.
  const under = outer ?? polo;
  const laid = dung ? bibUnders(outer, kind === 'doublePolo', polo) : null;
  const dungarees = laid ? wear(rig, 'dungarees', [style.dungareesColour ?? null, !!style.strapDown, !!style.sideOpen, ...laid.map((u) => u?.key ?? '-')], () => addDungarees(rig, style, laid)) : null;
  if (dungarees && under) tuckUnder(under, dungarees);
  if (dungarees && polo && outer) tuckUnder(polo, dungarees);
  const cardigan = cardiganOn ? wearTop(rig, 'cardigan', style.cardigan, cardiganCut(style, sleevesUp)) : null;
  if (cardigan && (outer ?? polo)) tuckUnder(outer ?? polo, cardigan);
  if (cardigan && dungarees) tuckUnder(dungarees, cardigan);
  // The layers over her top from the inside out (gilet.js, TOP_LAYERS): a jumper, then a gilet (#184), then the wax jacket, each fitted
  // over the one before it.
  // In a boiler suit (#185) they are hung up: the suit goes over her top alone.
  const layers = suited ? [] : layersOn({ jumper: !!outfit.jumper, gilet: !!style.gilet, coat: !!outfit.coat });
  const jumperCut = outfit.fleece ? FLEECE : cardigan ? (sleevesUp ? JUMPER_PUSHED_OVER_CARDIGAN : JUMPER_OVER_CARDIGAN) : sleevesUp ? JUMPER_PUSHED : JUMPER; // roomier over a cardigan (#868)
  // It stands clear of her shorts at her hips: a rugby shirt's heavy cotton came 6 mm through it there (#869), and her jeans as she sat (#2302).
  // Not over a shirt's tail, which is between them and came out through it at the edge of where it was stood off.
  const jumper = layers.includes('jumper') ? wearTop(rig, 'jumper', outfit.jumper, (outer === null && !cardigan) || rugby ? { ...jumperCut, clearShorts: 0.022 } : jumperCut) : null;
  // The top under a jumper tucked inside it, as a polo is under a shirt: in the hollow under her bust, pushed further out, the
  // jumper crossed back inside it and the top showed through (#1143).
  const top = cardigan ?? outer ?? polo;
  if (jumper && top) tuckUnder(top, jumper);
  if (jumper && dungarees) tuckUnder(dungarees, jumper);
  const gilet = layers.includes('gilet') ? wearGilet(rig, style, jumper) : null;
  if (gilet && (jumper ?? top)) tuckUnder(jumper ?? top, gilet);
  if (gilet && dungarees) tuckUnder(dungarees, gilet);
  // Her polo under a second polo hidden as under a jumper: with her arms moving (driving, holding on), it came a few millimetres
  // out through the second one round her armpits, a split under the arm (#306). Under a gilet, as under any layer, but for her sleeves.
  hideUnder(polo, outer, dungarees, cardigan, jumper, gilet);
  hideUnder(outer, dungarees, cardigan, jumper, gilet);
  hideUnder(cardigan, jumper, gilet);
  hideUnder(jumper, gilet);
  // A collar lies on its own top and on the jumper over everything (its neck is low enough for collars to come out over it), never
  // on a shirt worn over its top: under that it's hidden but for where it shows at the neck and down the front. On a cardigan too, out
  // over its V (#868).
  const knit: (Made | null)[] = [...(cardigan ? [cardigan, topOf(cardigan).built.placket] : []), ...(jumper && !outfit.fleece ? [jumper] : [])]; // and its bands, which stand proud of it
  // A gilet's own stand collar, round its wide neck: her collar comes out inside it, lying on what she has on under the gilet.
  if (gilet) addCollar(rig, gilet, [gilet], style.gilet, GILET_COLLAR, 'giletCollar');
  if (jumper && outfit.fleece) addCollar(rig, jumper, [jumper], outfit.jumper, ZIP_COLLAR, 'jumperCollar'); // a fleece's the same (#1553)
  if (shirtTie && outer) {
    // The polo's collar lies close on the polo, under the shirt; the tie goes on the shirt (and in an open neck on what shows in
    // it); then the shirt's collar over the tie, so its points cover the knot's sides.
    const under = polo ? addCollar(rig, polo, [polo], outfit.polo, POLO_UNDER_SHIRT_COLLAR) : null;
    const tieColour = outfit.polo ?? outfit.colors?.shirt ?? '#3a5690';
    const tie = wear(rig, 'tie', [sig(outer), sig(polo), sig(under), tieColour, !!style.tieLoose, style.tieDrop ?? null], () => addTie(rig, outer, polo, under, tieColour, style));
    // On the polo's collar too, so where the polo's comes up under the shirt's neck at the back, the shirt's lies over it.
    addCollar(rig, outer, [outer, tie, under, ...knit], style.shirt, pop(POINT_COLLAR), 'shirtCollar');
  } else if (rugby && outer) {
    // A rugby shirt's white twill collar (#869), out over a jumper's neck as the polo's is.
    addCollar(rig, outer, [outer, ...knit], '#f1eee5', RUGBY_COLLAR, 'rugbyCollar');
  } else if (beneath === 'shirt' && outer) {
    // A shirt under a cardigan (#868): its point collar out over the cardigan's V.
    addCollar(rig, outer, [outer, ...knit], style.shirt, pop({ ...POINT_COLLAR, clear: 0.005 }), 'shirtCollar'); // a little further off, over its bands
  } else if ((kind === 'plaid' || beneath === 'plaid') && polo) {
    // Over her polo, buttoned or open: the plaid's collar first, a lower stand on its lower neck, then hers folded out over it and
    // the shirt (under an open plaid's, hers was hidden by its fronts and came through it in places). Popped, only hers stands up:
    // the plaid's popped too came up round the outside of hers and hid it.
    const shirt = addCollar(rig, outer, [outer, ...knit], style.over, SHIRT_UNDER_COLLAR, 'plaidCollar');
    addCollar(rig, polo, [polo, outer, ...knit, shirt], outfit.polo, pop({ ...COLLAR, clear: 0.005 })); // a little further off, over the plaid's collar's fold
  } else {
    // Under a second polo hers keeps its done-up points, and stands lower at the front: open, its longer points and the ends of its
    // stand came up through the ends of the second polo's collar.
    // Over a cardigan's bands a little further off, as over a plaid's collar (#868).
    const mine = kind === 'doublePolo' ? { ...COLLAR, openPoints: null, standFront: 0.006 } : cardigan ? { ...COLLAR, clear: 0.005 } : outfit.levelCollar ? POST_COLLAR : COLLAR;
    const under = polo ? addCollar(rig, polo, [polo, ...knit], outfit.polo, pop(mine)) : null;
    if (outer) addCollar(rig, outer, [outer, ...knit, under], style.over, pop(kind === 'plaid' ? SHIRT_COLLAR : { ...OVER_COLLAR, clear: 0.005 }), `${kind}Collar`);
  }
  // The boiler suit's top (#185) over her top, which is tucked inside it and hidden where it covers it, and a shirt collar of its own on it.
  const suit = suited ? wearTop(rig, 'boilerSuit', outfit.overalls, BOILER) : null;
  if (suit && top) {
    tuckUnder(top, suit);
    hideUnder(polo, outer, suit);
    hideUnder(outer, suit);
  }
  if (suit) addCollar(rig, suit, [suit], outfit.overalls, POINT_COLLAR, 'boilerCollar');
  const zipped = outfit.workJacket ? WORK_JACKET : outfit.waterproof ? WATERPROOF : null;
  const coat = layers.includes('coat') && zipped ? addWaterproof(rig, outfit.coat, jumper ?? top, zipped) : layers.includes('coat') ? addCoat(rig, outfit.coat, gilet ?? jumper ?? top, cardigan ? COAT_OVER_CARDIGAN : gilet ? COAT_OVER_GILET : COAT) : null; // roomier over a cardigan (#868)
  if (coat && gilet && (jumper ?? top)) {
    // Her sleeves come out of the gilet's armholes into the coat's sleeves: tucked inside them, and hidden where either covers them.
    tuckUnder(jumper ?? top, coat);
    hideUnder(jumper ?? top, gilet, coat);
  }
  // Dungarees under what goes over them (#870): tucked inside it, and not drawn where it covers them.
  if (coat && dungarees) tuckUnder(dungarees, coat);
  hideUnder(dungarees, cardigan, jumper, gilet, coat);
  // Her top's logo or badge, on her chest where the bib goes over it: drawn, it stood on the top through the bib's top edge.
  for (const part of rig.outfitParts) if (/^(polo|rugby)Logo$/.test(part.name)) part.visible = !dungarees;
  // The gilet's welts and straw lie on its cloth, wholly under a wax jacket over it: drawn, they came through the coat at her hips.
  for (const part of rig.outfitParts) if (part.name === 'giletPockets') part.visible = !layers.includes('coat');
  // A cardigan's patch pockets lie on it at her hips, wholly under any layer over it: drawn, they came through a jumper and the wax jacket (#868).
  for (const part of rig.outfitParts) if (part.name === 'cardiganPockets') part.visible = layers.length === 0;
  if (outfit.softshell) addSoftshell(rig, outfit.softshell, outfit.logo, jumper ?? top);
  // Her bottoms for the day (bottoms.js): her shorts, or long ones tucked into her wellies or down over trainers.
  const feet = feetOf(style);
  if (suit) {
    // The suit's legs in place of her own bottoms, which are inside them, hanging over the tops of her wellies (or her trainers).
    wear(rig, 'boiler', [outfit.overalls], () => addBottom(rig, outfit.overalls, true, 'boiler', false));
  } else if (outfit.shorts && !dungarees) {
    // Dungarees set over a crop-top from the panel or console aren't built (no top to lay them on): her jeans instead (#870).
    const kind = bottomsOf(style) === 'dungarees' ? 'jeans' : bottomsOf(style);
    const tucked = !(feet.trainers && outfit.wellies);
    // Under a coat or a jumper tied round her waist (#186), the seat hangs no further off her than they do.
    const covered = !!outfit.coat || !!outfit.jumperTied;
    hideBottom(wear(rig, 'shorts', [outfit.shorts, covered, kind, tucked], () => addBottom(rig, outfit.shorts, covered, kind, tucked)), gilet ? null : jumper); // (a gilet hides the jumper's tail, and they show under it)
  }
  settleTops(fittingOf(rig));
}

/**
 * Once every body garment is on: tucks asked of a kept top last time and not this (a jumper taken off) undone, and one with nothing over it
 * now drawn whole again.
 */
function settleTops(job: Fitting): void {
  for (const { made } of job.next.values()) {
    if (!made?.pristine) continue;
    settle(made);
    if (made.hiddenKey && made.hiddenIn !== job.pass) {
      there(made.mesh, 'a top\'s mesh').geometry.setIndex(there(made.built, 'a top\'s build').shell.tris.flat());
      // and its placket and buttons whole again (#1657)
      for (const m of [made.placketMesh, made.buttonsMesh]) if (m?.userData.shellIndex) showOnly(m, m.userData.shellIndex, m.userData.shellIndex);
      made.hiddenKey = null;
    }
  }
}

/**
 * The tie (tie.js) on a shirt, in her polo's colour: laid on the shirt and its placket, and in a loosened shirt's open neck on her
 * skin there or on the polo, its placket and its collar. Returns what it built, for the shirt's collar to lie on.
 */
function addTie(rig: BodyRig, shirtMade: Made, poloMade: Made | null, poloCollar: Made | null, color: string, style: OutfitStyle): Tie | null {
  const body = bodyMesh(rig);
  const shirt = topOf(shirtMade);
  const { data, built } = shirt;
  if (!built.placket) return null;
  const ground: GarmentMesh[] = [built.shell, built.placket];
  if (shirt.inset) ground.push(shirt.inset);
  if (poloMade) {
    const polo = topOf(poloMade);
    ground.push(polo.built.shell, ...(polo.built.placket ? [polo.built.placket] : []), ...(poloCollar ? [shellOf(poloCollar)] : []));
  }
  const tie = buildTie(data, { top: built.placket.top, ground, loose: !!style.tieLoose, drop: style.tieDrop ?? 0.025, vee: built.vee, placketWidth: shirt.spec.placketWidth, buttons: built.placket.buttons });
  if (!tie) return null;
  const tint = new THREE.Color(color);
  const colors: number[] = [];
  for (const k of tie.shade) colors.push(tint.r * k, tint.g * k, tint.b * k);
  skinnedFromArrays(
    rig,
    there(body, 'her body'),
    data,
    'tie',
    { positions: tie.verts.map((q) => q.bind), normals: smoothNormals(tie), weights: tie.verts.map((q) => q.weights), colors, index: tie.tris.flat() },
    ['standard', { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }], // woven silk has a little sheen
  );
  return tie;
}

/**
 * How high (rest frame) a layer's front is closed from, down its V: where the V has narrowed to its own placket's width, so the
 * placket's two halves laid along its edges meet over the opening. The cut itself runs on below that, under them. Null with no V, or
 * one that never closes (a plaid worn open).
 */
function closesAt(layer: Made): number | null {
  const built = there(layer.built, 'a layer\'s build');
  const vee = 'vee' in built ? built.vee : undefined; // (dungarees have none)
  if (!vee) return null;
  // A cardigan's bands lie outside its V's edges and only overlap below it (#868): it closes at the V's point.
  const spec = there(layer.spec, 'a layer\'s cut');
  const closedWidth = 'closedWidth' in spec ? spec.closedWidth : undefined;
  const placketWidth = 'placketWidth' in spec ? spec.placketWidth : undefined;
  const half = closedWidth != null ? 0 : (placketWidth ?? 0) / 2;
  for (let y = vee.top; y >= vee.bottom; y -= 0.001) if (vee.halfWidth(y) <= half) return y;
  return vee.halfWidth(vee.bottom) <= half ? vee.bottom : null;
}

const VEE_CLEAR = -0.011; // from this far above where a layer's front closes (m), the placket of the top under it is behind it (#1657;
// 3 mm until #2302: a shirt over a smaller bust narrows more slowly there, and a row of the placket showed through it)

// From how far under a gilet's hem what is inside it is left undrawn (a jumper over a cardigan ends 2 mm below it), to how far up (m): past its
// skirt, to where hiddenUnder has what is under it.
const IN_SKIRT = { under: 0.012, up: 0.12 };

/** Which points of a top are her sleeves': carried more than `most` by her arms. */
export function sleeved(top: GarmentMesh, data: DressBody | undefined, most = 0.5): boolean[] {
  const arm = (data?.boneNames ?? []).map((n) => /Arm|Hand/.test(n));
  return top.verts.map(({ weights }) => weights.reduce((s, [b, w]) => s + (arm[b] ? w : 0), 0) > most);
}

/**
 * Which points of a top's tail are inside a gilet's skirt: above its hem beside them (or only just below it), and not her sleeves', which
 * hang by it. Sat down the skirt goes some of the way with her thighs and the tail doesn't, so it came out through it all round, just above
 * the hem (after #2416). Stood further out for it, the gilet opened holes.
 */
function insideSkirt(tail: GarmentMesh, skirt: GarmentMesh, data: DressBody | undefined): boolean[] {
  const hem = skirt.verts.filter((v) => v.edge === 'hem').map((v) => v.rest);
  const sleeve = sleeved(tail, data, 0.3);
  return tail.verts.map(({ rest }, i) => {
    if (sleeve[i]) return false;
    const over = rest[1] - beside(hem, rest);
    return over > -IN_SKIRT.under && over < IN_SKIRT.up;
  });
}

/**
 * The triangles of a top worn under a jumper, a wax jacket or a second polo that it hides, left undrawn (polo.js, hiddenUnder):
 * wholly under any of the layers' cloth, they can't be seen, and where a corner pushed them a few millimetres through it they showed
 * (#1143; under a second polo, at her armpits with her arms moving, #306).
 */
function hideUnder(piece: Made | null, ...layers: (Made | null)[]): void {
  const over = layers.filter((l): l is Made & { built: BuiltTop | BuiltDungarees } => !!l?.built);
  const top = piece;
  if (!top?.mesh || !over.length) return;
  const mesh = top.mesh;
  // Both as a fresh fitting has them here: a second polo over hers may still be tucked under a jumper since taken off.
  for (const piece of [top, ...over]) settle(piece);
  top.hiddenIn = fittingPass;
  const key = `${sig(top)}|${over.map(sig).join()}`;
  if (top.hiddenKey === key) return; // the same layers over the same cloth as at her last fitting (#872)
  const built = there(top.built, 'a top\'s build');
  const shell = built.shell;
  // Dungarees' straps are edges all along (so what is under them stays drawn) but hide under a layer as the rest of them does (#870).
  const hidden = over.map((l) => hiddenOnce(top, 'shell', l, () => {
    const sleeve = sleeved(shell, top.data);
    // The line over a level hem band has the coat either side of it, as a cuff's has, and it hangs below the hem of what is under it: neither shows there (#1562).
    const seams = l.spec && 'levelHem' in l.spec && l.spec.levelHem ? { seams: ['cuffBand', 'hemBand'], hems: true } : {};
    const under = hiddenUnder(shell, l.built.shell, { ...(top.hideEdges ? { ownEdges: false } : { sleeve }), ...seams });
    if (!l.spec || !('armless' in l.spec) || !l.spec.armless) return under;
    // As she is fitted her arms hang against her sides, and the nearest of a gilet to the inside of a sleeve is its side: hidden by it, the sleeve
    // had holes at the inside of her elbow and her upper arm as soon as she lifted them. It has no sleeves to hide one in.
    return under.map((h, i) => h && !sleeve[i]);
  }));
  // (not dungarees': they are her bottoms too, with nothing under them to see instead)
  for (const l of over) if (l.spec && 'skirt' in l.spec && l.spec.quilt && !top.hideEdges) hidden.push(hiddenOnce(top, 'tail', l, () => insideSkirt(shell, l.built.shell, top.data)));
  const covered = (i: number): boolean => hidden.some((h) => h[i]);
  // In the strip turned in at a sleeve's edge, two of three covered is enough: a point alone in the crease between her arm and her side,
  // where the cloth nearest it is the layer's side rather than its sleeve, was left drawn among hidden ones, a sliver inside the
  // sleeve over it (#1644). Not on the cuff's face, which shows below a shorter sleeve over it: a notch of her arm showed in it.
  const lip = (i: number): boolean | undefined => shell.verts[i].apart && shell.verts[i].edge === 'sleeve';
  const gone = (t: number[]): boolean => t.every(covered) || (t.every(lip) && t.filter(covered).length >= 2);
  const index = shell.tris.filter((t) => !gone(t)).flat();
  mesh.geometry.setIndex(index);
  // Its placket and buttons as well: built on the cloth before it was tucked inside the layer, they stood where they were and came out
  // through the layer's closed front below its V (#1657). Gone where the layer covers them as it does the cloth, or below where its
  // front closes (`closesAt`): by the V its neck band's line counts as an edge, so what is under it there stays drawn, and its cut runs
  // on under its placket's halves. A triangle across that line goes with what is below (drawn, its lower part came through), as does a
  // button whose rim reaches below it: there the layer's halves meet over the placket, so nothing of it that shows in the V goes.
  const points = over.map(closesAt).filter((y): y is number => y != null);
  const shut = (y: number): boolean => points.some((p) => y < p - VEE_CLEAR);
  const placket = 'placket' in built ? built.placket : undefined; // (dungarees have none)
  if (placket && top.placketMesh) {
    // Below an open V the split down the layer's middle has its cloth either side, right over the placket.
    const under = over.map((l) => hiddenOnce(top, 'placket', l, () => hiddenUnder(placket, l.built.shell, { ownEdges: false, seams: ['cuffBand', 'middle'] })));
    const gone = (t: number[]): boolean => t.every((i) => under.some((h) => h[i])) || t.some((i) => shut(placket.verts[i].rest[1]));
    showOnly(top.placketMesh, placket.tris.filter((t) => !gone(t)).flat(), placket.tris.flat());
  }
  const { studs, buttonsMesh } = top;
  if (studs && buttonsMesh) {
    const all: number[] = buttonsMesh.userData.shellIndex ?? [...there(buttonsMesh.geometry.index, 'its buttons\' triangles').array];
    const under = over.map((l) => hiddenOnce(top, 'studs', l, () => hiddenUnder({ verts: studs.map((s) => ({ rest: s.centre })) }, l.built.shell, { ownEdges: false, seams: ['cuffBand', 'middle'] })));
    const spec = top.spec;
    const radius = (spec && 'buttonRadius' in spec ? spec.buttonRadius : undefined) ?? 0;
    const gone = (s: Stud, k: number): boolean => under.some((h) => h[k]) || (!s.cuff && shut(s.centre[1] - radius)); // a cuff's by its sleeve, not her front
    showOnly(buttonsMesh, studs.filter((s, k) => !gone(s, k)).flatMap((s) => all.slice(s.from, s.to)), all);
  }
  mesh.userData.shellIndex = shell.tris.flat(); // the whole of it, drawn or not, for the clothes tests
  top.hiddenKey = key;
}

/**
 * The shape a piece's cloth is in, as a key (#1761): which build it is and, in order, the shape of each layer a tuck under it moved any
 * of its points for (a tuck that moved none left it as it was). Two fittings that give a piece the same key give it the same points to
 * the bit, so what was worked out from them once can be kept. Null for a piece with no build number, which is never kept.
 */
function shapeKey(piece: Made | null | undefined): string | null {
  if (piece?.gen == null || piece.shaped?.includes(null)) return null;
  return piece.shaped?.length ? `${piece.gen}(${piece.shaped.join(';')})` : `${piece.gen}`;
}

const KEPT_SHAPES = 48; // the most a piece remembers of its tucks and of what it hides under each layer (four kinds each), the oldest let go first (#1761)

function remember<V>(map: Map<string, V>, key: string, value: V): void {
  map.set(key, value);
  const oldest = map.keys().next();
  if (map.size > KEPT_SHAPES && !oldest.done) map.delete(oldest.value);
}

/**
 * hiddenUnder for `what` of `top` (its cloth, placket or buttons) under one layer, kept on the top by both their shapes (#1761): over
 * dungarees a jumper put on or taken off hid her polo and shirt under them again, each time the same, and that was most of the change.
 */
function hiddenOnce(top: Made, what: string, layer: Made, work: () => boolean[]): boolean[] {
  const [mine, theirs] = [shapeKey(top), shapeKey(layer)];
  if (mine == null || theirs == null) return work();
  const key = `${what}:${mine}|${theirs}`;
  const memo = (top.hideMemo ??= new Map());
  let flags = memo.get(key);
  if (!flags) remember(memo, key, (flags = work()));
  return flags;
}

/** A trim drawn with only triangles `index` of `all` (kept for the clothes tests), and not drawn at all with none: all hidden (#1657). */
function showOnly(mesh: THREE.Mesh, index: number[], all: number[]): void {
  mesh.geometry.setIndex(index);
  mesh.userData.shellIndex = all;
  mesh.visible = index.length > 0;
}

/** Her polo's sleeves pulled back inside the top over it (polo.js, tuckSleeves), and its mesh moved to match. */
function tuckUnder(polo: Made | null, outer: Made | null): void {
  if (!polo?.mesh || !outer?.built) return;
  // The layer as a fresh fitting has it here (#1761): kept from her last fitting it may still be tucked under a jumper since taken off.
  settle(outer);
  there(polo.wanted, 'the tops over it').push(outer);
  settle(polo);
}

/**
 * A kept top's cloth brought to the tucks this fitting has asked of it so far (#872): nothing if they're the ones it has, the new ones
 * if they only add to them, else put back as it was built and tucked again in order, so it ends as a fresh fitting would leave it.
 */
function settle(top: Made | null | undefined): void {
  if (!top?.pristine) return;
  const pristine = top.pristine;
  const wanted = there(top.wanted, 'the tops over it');
  const built = there(top.built, 'its build');
  const applied = (): Made[] => there(top.applied, 'the tucks it has had');
  const same = (n: number): boolean => applied().slice(0, n).every((o, i) => o === wanted[i]);
  if (applied().length === wanted.length && same(wanted.length)) return;
  const verts = built.shell.verts;
  const tucked = (top.tucked ??= new Map());
  if (applied().length > wanted.length || !same(applied().length)) {
    verts.forEach((v, i) => ([v.rest, v.bind] = pristine[i]));
    top.applied = [];
    top.run = [];
    top.shaped = [];
  }
  top.run ??= [];
  top.shaped ??= [];
  const data = there(top.data, 'its body');
  for (const outer of wanted.slice(applied().length)) {
    // Each run of tucks kept by the layers' shapes as it was tucked under them (#1761), as a run made over several fittings may have had
    // one change since: a jumper taken off over dungarees tucked her polo under her shirt and both under the dungarees again, each time
    // the same, and a run met again is put back rather than tucked again.
    const run: (string | null)[] = [...there(top.run, 'its tucks'), shapeKey(outer)];
    const key = run.includes(null) ? null : run.join('>');
    const kept = key && tucked.get(key);
    if (kept) {
      verts.forEach((v, i) => ([v.rest, v.bind] = kept.points[i]));
      top.shaped = [...kept.shaped];
    } else {
      if (tuckSleeves(built.shell, there(outer.built, 'a layer\'s build').shell, data, top.tuck)) top.shaped = [...there(top.shaped, 'its shape'), run[run.length - 1]]; // dungarees' bib is drawn in further (#870)
      if (key) remember(tucked, key, { points: verts.map((v) => [v.rest, v.bind]), shaped: there(top.shaped, 'its shape') });
    }
    top.applied = [...applied(), outer];
    top.run = run;
  }
  const mesh = there(top.mesh, 'its mesh');
  const attr = plainAttribute(mesh, 'position');
  const v = new THREE.Vector3();
  built.shell.verts.forEach((q, i) => v.fromArray(q.bind).applyMatrix4(data.fromRoot).toArray(attr.array, i * 3));
  attr.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
}


/**
 * Reshapes her figure (figure.js, shapeFigure) and dresses her again, for her figure tuned live. Her hair is let down first, as tying
 * it back moved her body's own points, and her neckline is cut again into the new UVs a different number of corners gives her (the
 * bust patch's corners depend on its size, #1143).
 */
export function reshapeFigure(rig: OutfitRig, amounts: FigureAmounts, outfit: Outfit): void {
  relaxHair(rig);
  rig.hood = null;
  rig.headwear = null;
  letHairDown(rig);
  shapeFigure(rig, amounts);
  const body = bodyMesh(rig);
  if (body && outfit.polo) {
    rig.withRestPose(() => {
      rig.root.updateMatrixWorld(true);
      cutNeckline(rig, body, poloNeckPaint(rig, body));
    });
  }
  refitOutfit(rig, outfit, { fresh: true });
}

/**
 * Fits her clothes again for `outfit`, in the rest pose whatever she's doing. Only what changed is built again, with whatever lies on
 * it (#872): each piece is kept from her last fitting while what it is made from is the same (wear). `fresh` builds everything again,
 * for her body changed; so does a change to her hair, which every piece round her head is measured against.
 */
export function refitOutfit(rig: OutfitRig, outfit: Outfit, { fresh = false }: { fresh?: boolean } = {}): void {
  relaxHair(rig); // her hair let out before anything is measured again
  rig.hood = null;
  rig.headwear = null;
  if (fresh || !rig.wardrobe || rig.wardrobe.get('ponytail')?.key !== JSON.stringify(ponytailKey(outfit.style))) {
    for (const part of rig.outfitParts ?? []) disposePart(part);
    dropKeptOff(rig);
    letHairDown(rig);
    rig.wardrobe = null;
    rig.ownHead = null; // measured again once her hair is done (ownHead)
  }
  rig.outfitParts = [];
  const t = performance.now();
  rig.withRestPose(() => {
    whileDressing(() => addGarments(rig, outfit));
    rig.onDressed?.(); // mud and dust on what she has on (effects/girlMud.ts), while the clothes are at rest
  });
  rig.model.traverse(ownShadowMaterial);
  // What was made on the page has its programs asked for now, before it is drawn (#1805), and only what is new (readyGarmentShaders); one her
  // shake will patch is asked for once it has (bodyShakeView.js dress), or it would be a program she never draws with.
  const body = bodyMesh(rig);
  const shaken = (o: THREE.Object3D): boolean => !!rig.bodyShake && o instanceof THREE.SkinnedMesh && o.skeleton === body?.skeleton;
  if (rig.shadersAhead) {
    const fresh: THREE.Mesh[] = []; // all of her: her wellies and ponytail hang on her bones
    rig.model.traverse((o) => {
      if (o instanceof THREE.Mesh && !shaken(o)) fresh.push(o);
    });
    rig.shadersAhead(fresh);
  }
  if (rig.lastFitting) rig.lastFitting.ms = performance.now() - t;
}

/**
 * A mesh whose shadow needs a depth material of its own (one cut out by its map, as her hair's cards are) given it as it is built, where
 * three.js would make one in the shadow pass of the first frame it casts in (#1805). Three.js copies its map, cut-out and side over each draw.
 */
export function ownShadowMaterial(mesh: THREE.Object3D): void {
  if (!(mesh instanceof THREE.Mesh)) return;
  const m: unknown = mesh.material;
  if (!(m instanceof THREE.Material) || mesh.customDepthMaterial) return;
  const map = 'map' in m && !!m.map;
  const alphaMap = 'alphaMap' in m && !!m.alphaMap;
  const displaced = 'displacementMap' in m && !!m.displacementMap && 'displacementScale' in m && m.displacementScale !== 0;
  if (((map || alphaMap) && m.alphaTest > 0) || displaced || m.alphaToCoverage) mesh.customDepthMaterial = new THREE.MeshDepthMaterial();
}

/**
 * Garments made for a change of clothes, before she wears them (fitter.js): each one's shadow's material made and its program asked for, and the
 * snow coat's too while the snow could still come (`coatAhead(mesh)` lays it and gives back what takes it off), so the frame she first shows
 * in links none (#1805). Asked for, not waited on: where the browser compiles in parallel, three.js waits for it only when it first draws her.
 */
export function readyGarmentShaders(
  meshes: THREE.Object3D | THREE.Object3D[], renderer: ShaderRenderer, scene: THREE.Scene, camera: THREE.Camera,
  coatAhead: ((root: THREE.Object3D) => (() => void) | null | undefined) | null = null,
): void {
  const none: THREE.Object3D[] = [];
  const fresh = none.concat(meshes).filter((m) => {
    ownShadowMaterial(m);
    // One kept from her last fitting was asked for then. A garment's material is its own, so a program of it is the one it draws with.
    const material: unknown = 'material' in m ? m.material : undefined;
    return !Array.isArray(material) && !(renderer.properties ? programsOf(renderer.properties.get(material)) : undefined);
  });
  if (!fresh.length) return;
  // All of them in one compile, held by a group that isn't their parent: each compile walks the whole scene for its lights.
  const held = new THREE.Group();
  held.children = fresh;
  renderer.compile(held, camera, scene);
  const off = coatAhead?.(held);
  if (!off) return;
  try {
    renderer.compile(held, camera, scene);
  } finally {
    off();
  }
}

/** What readyGarmentShaders asks of the renderer: a compile, and what it has linked for a material (none in the tests). */
export interface ShaderRenderer {
  compile(root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene): unknown;
  properties?: { get(material: unknown): unknown };
}

/** The programs the renderer keeps for a material, from what `properties.get` gives (reading them off nothing threw before, and still does). */
function programsOf(props: unknown): unknown {
  if (props === undefined || props === null) throw new TypeError('the renderer has nothing kept for this material');
  return typeof props === 'object' ? Reflect.get(props, 'programs') : undefined;
}

/** Her last fitting in words, for the Girls tab and the console: what was built, what kept and how long it took. */
export function describeFitting(rig: { lastFitting?: LastFitting | null }): string {
  const f = rig.lastFitting;
  if (!f) return 'not fitted yet';
  // Fitted in a worker (#1641): its time off the frame as well as the page's for the swap.
  const ms = f.ms !== undefined && Number.isFinite(f.ms) ? `${Math.round(f.ms)} ms${f.workerMs !== undefined && Number.isFinite(f.workerMs) ? ` on the page, ${Math.round(f.workerMs)} in the worker` : ''}: ` : '';
  return `${ms}built ${f.built.join(', ') || 'nothing'}; kept ${f.kept.join(', ') || 'nothing'}`;
}

function disposePart(part: THREE.Object3D): void {
  part.removeFromParent();
  part.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      oneMaterial(o).dispose();
      o.customDepthMaterial?.dispose();
    }
  });
}

const ponytailKey = (style: OutfitStyle = {}): (string | boolean | null)[] => (style.ponytail ? ['ponytail', style.band ?? null, !!style.low] : ['loose']);

// The fitting under way (#872): her last one's pieces by name (`old`), taken off her while she is measured and fitted (her head for a
// hood is measured from all she has on), each put back as it's kept; and this one's as they are worn or built (`next`).
let fittingPass = 0;
let garmentGen = 0;
let bodyInstead: ((rig: BodyRig, outfit: Outfit) => void) | null = null; // her body garments as a worker fitted them, put on in place of wearBody (refitWithBody)
let fittingTag = ''; // 'w' in the worker, so its garments' numbers can't be taken for the page's in a key (wearHood)

function fitGarments(rig: OutfitRig, outfit: Outfit): void {
  const old = rig.wardrobe ?? new Map<string, Garment>();
  const job: Fitting = { old, next: new Map(), pass: ++fittingPass, built: [], kept: [] };
  for (const e of old.values()) {
    if (e.made?.pristine) e.made.wanted = [];
    e.homes = e.parts.map((p) => p.parent);
    for (const p of e.parts) p.removeFromParent();
  }
  rig.fitting = job;
  try {
    addEachGarment(rig, outfit);
    keepOwnHead(rig);
    letGo(rig, job);
    rig.wardrobe = job.next;
    rig.lastFitting = { built: job.built, kept: job.kept };
    settleHead(rig);
  } catch (e) {
    // Half fitted: everything taken off, old and new, so the next refit fits her afresh rather than keeping pieces left off her.
    const parts = new Set([...rig.outfitParts, ...[...old.values(), ...job.next.values()].flatMap((x) => x.parts)]);
    for (const part of parts) disposePart(part);
    dropKeptOff(rig);
    rig.outfitParts = [];
    rig.wardrobe = null;
    rig.ownHead = null;
    rig.hood = null;
    rig.headwear = null;
    throw e;
  } finally {
    rig.fitting = null;
  }
}

/**
 * The layers she puts on and takes off over the day (#1835): the last one of each kind she took off is kept built, off her, so the same one
 * put back on is kept rather than built again, and what was worked out against it (the tucks and hides of what is under it, kept by its
 * build, #1761) is met again. One of each kind: a different one built, or another taken off, lets the kept one go.
 */
const KEPT_OFF = ['jumper', 'gilet', 'coat'];

/** The end of a fitting: what her last one had and this one hasn't let go, but a layer taken off, which is kept (KEPT_OFF). */
function letGo(rig: BodyRig, job: Fitting): void {
  const keep = new Set(job.next.values());
  rig.keptOff ??= new Map();
  for (const [name, e] of job.old) {
    if (keep.has(e)) continue;
    if (KEPT_OFF.includes(name) && !job.next.has(name)) {
      const was = rig.keptOff.get(name);
      if (was && was !== e) for (const part of was.parts) disposePart(part);
      rig.keptOff.set(name, e);
    } else for (const part of e.parts) disposePart(part);
  }
  // One of each kind: a different one on her now lets the kept one go.
  for (const [name, e] of rig.keptOff) {
    if (!job.next.has(name)) continue;
    if (job.next.get(name) !== e) for (const part of e.parts) disposePart(part);
    rig.keptOff.delete(name);
  }
}

/** Every layer kept off her let go (a fresh fitting, one that failed, or the worker given her again). */
export function dropKeptOff(rig: { keptOff?: Map<string, Garment> | null }): void {
  for (const e of rig.keptOff?.values() ?? []) for (const part of e.parts) disposePart(part);
  rig.keptOff = null;
}

/** The meshes of the layers kept off her, so the page neither lets them go nor draws them ahead while they wait (fitter.js). */
export function keptOffParts(rig: { keptOff?: Map<string, Garment> | null }): Set<THREE.Object3D> {
  return new Set([...(rig.keptOff?.values() ?? [])].flatMap((e) => e.parts));
}

/**
 * One piece of her clothes by `name`: kept from her last fitting if `key` (what it's made from: colours, cut, and `sig` of what it
 * lies on) is the same, else built (`build` adds its meshes to rig.outfitParts and returns what later pieces need of it).
 */
function wear(rig: BodyRig, name: string, key: unknown, build: () => Made | null | undefined | void): Made | null {
  const job = rig.fitting;
  const k = JSON.stringify(key);
  let old = job?.old.get(name);
  const off = rig.keptOff?.get(name);
  if (job && old?.key !== k && off?.key === k) {
    // The same one she took off at an earlier fitting, put back on as it was kept (#1835).
    old = off;
    rig.keptOff?.delete(name);
    if (old.made?.pristine) old.made.wanted = [];
  }
  if (old && old.key === k && job) {
    const kept = old;
    kept.parts.forEach((p, i) => there(kept.homes, 'where a kept piece goes')[i]?.add(p));
    rig.outfitParts.push(...kept.parts);
    job.next.set(name, kept);
    job.kept.push(name);
    return kept.made;
  }
  // What a new piece is cut against is as a fresh fitting would have it at this point.
  if (job) for (const { made } of job.next.values()) settle(made);
  const from = rig.outfitParts.length;
  const made = build() ?? null;
  if (made && typeof made === 'object') made.gen = ++garmentGen;
  const entry = { key: k, made, parts: rig.outfitParts.slice(from) };
  if (job) {
    job.next.set(name, entry);
    job.built.push(name);
  }
  return made;
}

/** A top (addTop) through `wear`, remembering its cloth as built so its tucks can be undone. `then` gets a new one's meshes. */
function wearTop(
  rig: BodyRig, name: string, color: TopColour | null | undefined, spec: TopSpec, extra: object | null = null, then: ((parts: THREE.Object3D[]) => void) | null = null,
): Made | null {
  return wear(rig, name, [color, spec, extra], () => {
    const from = rig.outfitParts.length;
    const made = addTop(rig, name, color, spec);
    if (!made) return null;
    made.pristine = made.built.shell.verts.map((v) => [v.rest, v.bind]);
    made.applied = [];
    made.wanted = [];
    then?.(rig.outfitParts.slice(from));
    return made;
  });
}

/** What a later piece's key says of one it lies on: which build it is, and which tops it has been tucked under so far. */
function sig(piece: Made | null | undefined): string {
  if (!piece) return '-';
  return piece.wanted?.length ? `${piece.gen}<${piece.wanted.map((o) => o.gen).join(',')}` : `${piece.gen}`;
}


// ---- Fitting her body garments in a worker (#1641; fitter.js runs both ends) ----

/** Whether a refit for `outfit` has to fit her afresh, on the page: nothing fitted yet, or her ponytail changed (refitOutfit). */
export function needsFreshFit(rig: { wardrobe?: Map<string, Garment> | null }, outfit: Outfit): boolean {
  return !rig.wardrobe || rig.wardrobe.get('ponytail')?.key !== JSON.stringify(ponytailKey(outfit.style));
}

/** Her body painted for `outfit` under her clothes (bodyColours), as restyle and reshirt do before a refit. */
export function repaintBody(rig: OutfitRig, outfit: Outfit): void {
  repaint(rig, outfit);
}

/** Her body data as it is sent to the worker (packedBodyData): her palette as each point's band, and her frame as its numbers. */
export type PackedBody = Omit<DressBody, 'paint' | 'middle' | 'fromRoot'> & { paint: (string | undefined)[], middle: null, fromRoot: number[] };

/** Her own and covered body data and her bones' names, as the worker takes them. */
export interface PackedBodies { own: PackedBody, cover: PackedBody, bones: string[] }

/**
 * Her own and covered body data as the worker takes it: plain arrays, her palette as each point's band and `middle` drawn again there from
 * `mirror`. In her rest pose, after her hair is done, as a fitting would have it.
 */
export function packedBodyData(rig: OutfitRig): PackedBodies | null {
  const body = bodyMesh(rig);
  const pack = (d: DressBody): PackedBody => ({ ...d, paint: d.verts.map((_, i) => d.paint(i)), middle: null, fromRoot: fromRootOf(d) });
  const out: { packed: PackedBodies | null } = { packed: null };
  rig.withRestPose(() => {
    out.packed = { own: pack(freshBodyData(rig, there(body, 'her body'), false)), cover: pack(freshBodyData(rig, there(body, 'her body'), true)), bones: Object.keys(rig.bones) };
  });
  return out.packed;
}

/** Body data from packedBodyData, whole again (in the worker). */
export function unpackBodyData(d: PackedBody): DressBody {
  const bands = d.paint;
  return { ...d, paint: (i) => bands[i], fromRoot: new THREE.Matrix4().fromArray(d.fromRoot), middle: frontMiddle(d.verts, (i) => there(d.mirror, 'her mirrored points')[i], d.bones.Neck) };
}

/**
 * Fits her body garments in the worker (wearBody) on `rig`, a stand-in holding her body data (`bodyData`), her bones by name and her last
 * body fitting (`wardrobe`): meshes are bare geometry with their material's recipe and finishing steps, numbered (`userData.fitId`).
 * Returns the fitting (its `next` garments, `built`, `kept` and `hoodFor`). A fitting that fails leaves her to be fitted afresh.
 */
export function fitBodyRecorded(rig: BodyRig, outfit: Outfit): Fitting {
  const old = rig.wardrobe ?? new Map<string, Garment>();
  const job: Fitting = { old, next: new Map(), pass: ++fittingPass, built: [], kept: [], hoodFor: null };
  for (const e of old.values()) {
    if (e.made?.pristine) e.made.wanted = [];
    e.homes = [];
  }
  rig.fitting = job;
  rig.outfitParts = [];
  recording = true;
  fittingTag = 'w';
  try {
    wearBody(rig, outfit);
    letGo(rig, job);
    rig.wardrobe = job.next;
    return job;
  } catch (e) {
    dropKeptOff(rig);
    rig.wardrobe = null;
    throw e;
  } finally {
    recording = false;
    fittingTag = '';
    rig.fitting = null;
  }
}

/** A garment mesh made on the page from the worker's arrays (fitter.js): bound to her skeleton, not yet under her. */
export function meshFromArrays(rig: BodyRig, { name, attributes, index, recipe, userData, visible }: SentMesh): THREE.SkinnedMesh {
  const body = bodyMesh(rig);
  const geo = new THREE.BufferGeometry();
  for (const [key, [array, itemSize]] of Object.entries(attributes)) geo.setAttribute(key, new THREE.BufferAttribute(array, itemSize));
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = skinnedOn(there(body, 'her body'), geo, makeMaterial(recipe), name);
  Object.assign(mesh.userData, userData);
  mesh.visible = visible;
  return mesh;
}

/** A garment mesh as the worker sends it: its arrays, its material's recipe, and what it keeps in userData. */
export interface SentMesh {
  name: string;
  attributes: Record<string, [THREE.TypedArray, number]>;
  index?: THREE.TypedArray | null;
  recipe: Recipe;
  userData: Record<string, unknown>;
  visible: boolean;
}

/**
 * Refits her as refitOutfit does, with her body garments put on by `putOn(rig)` in place of fitting them (fitter.js: as the worker fitted
 * them). `putOn` calls wearFitted for each and sets `rig.fitting.hoodFor`.
 */
export function refitWithBody(rig: OutfitRig, outfit: Outfit, putOn: (rig: BodyRig, outfit: Outfit) => void): void {
  bodyInstead = putOn;
  try {
    refitOutfit(rig, outfit);
  } finally {
    bodyInstead = null;
  }
}

/**
 * One of her body garments as the worker fitted it: kept while it is the same build of it (`gen`, the worker's), else its `parts` put on her
 * beside her body and finished (runFinish). Only inside refitWithBody.
 */
export function wearFitted(rig: BodyRig, name: string, gen: number, parts: THREE.Object3D[]): Made | null {
  return wear(rig, name, ['fitted', gen], () => {
    const body = bodyMesh(rig);
    for (const part of parts) {
      parentOf(there(body, 'her body')).add(part);
      const steps: FinishStep[] = part.userData.finish ?? [];
      for (const step of steps) {
        if (!(part instanceof THREE.Mesh)) throw new TypeError(`${part.name} has finishing steps and is not a mesh`);
        runFinish(pageRig(rig), part, step);
      }
      delete part.userData.finish;
    }
    rig.outfitParts.push(...parts);
    return {};
  });
}

/**
 * A pair of bottoms the worker made given its cloth before anything else patches its shader (fitter.js ready): it takes the shader over whole,
 * so laid at the swap it came after her mud and her shake and wiped both off, and linked a program nothing had asked for (#1950). Stood under
 * her body while it is, as its size is read off it there.
 */
export function clothAhead(rig: BodyRig, part: THREE.Object3D): void {
  const steps: FinishStep[] = part.userData.finish ?? [];
  const cloth = steps.filter((s) => s[0] === 'bottoms');
  if (!cloth.length || !(part instanceof THREE.Mesh)) return;
  parentOf(there(bodyMesh(rig), 'her body')).add(part);
  for (const step of cloth) runFinish(pageRig(rig), part, step);
  part.removeFromParent();
  part.userData.finish = steps.filter((s) => s[0] !== 'bottoms');
}

/** Her garments as worn now, by name, and the meshes of each (for fitter.js to take up a fitting made on the page). */
export function wornGarments(rig: { wardrobe?: Map<string, Garment> | null }): Map<string, Garment> {
  return rig.wardrobe ?? new Map();
}

/** Marks a garment fitted on the page as the worker's build `gen` of it, so the next refitWithBody keeps it (fitter.js, adopting). */
export function adoptGarment(rig: { wardrobe?: Map<string, Garment> | null }, name: string, gen: number): void {
  const e = rig.wardrobe?.get(name);
  if (!e) return;
  e.key = JSON.stringify(['fitted', gen]);
  // Its cloth is the worker's to tuck from now on: kept on the page as its build alone, so a refit there never settles it back (settle).
  if (e.made && typeof e.made === 'object') e.made = { gen: e.made.gen };
}
