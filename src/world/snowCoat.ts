// Snow on everything that faces up, not only the ground (#95): roofs, the tops of walls, rails and posts, hedges, branches, props, the
// outer ring and a parked vehicle. The ground has its own in the terrain shader (terrain.ts); this is the same white laid over the
// world's other lit materials by a patch to their shader, so one weather value (`cover`, weather.ts) whitens all of it.
//
// Pure apart from the shader strings: `SnowLook` and `vehicleSnowAfter` take numbers, `coatable` takes a plain description of a mesh,
// and `coatMaterial` only edits the material it is given.

import type { Material } from 'three';

export const DEFAULT_SNOW_COAT_PARAMS = {
  topsRate: 1.45, // how much sooner roofs, hedge tops and branches whiten than the ground does (their cover is the ground's times this)
  holdEdge: 0.3, // how upright a surface can be, as the up-part of its normal, before snow stops lying on it (0 would hold it on walls)
  wetEase: 45, // seconds the damp look of melting takes to come and to go
  wetMeltRate: 0.0012, // cover lost a second that counts as a full melt (a mild day at 8 degrees loses 0.0025)
  carSettle: 90, // seconds of heavy snow to cover a vehicle standing in it
  carShedSpeed: 3, // m/s: faster than this and a vehicle's snow slides off at the full rate; half of it sheds at half the rate
  carShedSeconds: 6, // seconds at that speed to clear a vehicle
  carWarmSeconds: 150, // seconds for a vehicle standing indoors to lose its snow
  indoorRoof: 2.4, // m: a mesh under a roof and lower than this is indoors (a floor, a bench, a bale) and gets no snow
};

export const SNOW_COAT_PARAM_RANGES = {
  topsRate: [1, 2.5, 0.05],
  holdEdge: [0, 0.8, 0.01],
  wetEase: [5, 200, 1],
  wetMeltRate: [0.0002, 0.005, 0.0001],
  carSettle: [20, 400, 5],
  carShedSpeed: [0.5, 10, 0.1],
  carShedSeconds: [1, 30, 0.5],
  carWarmSeconds: [20, 600, 10],
  indoorRoof: [1.5, 4, 0.1],
};

export type SnowCoatParams = typeof DEFAULT_SNOW_COAT_PARAMS;

/** The snow shader's uniforms, shared by a group of meshes that whiten together. */
export interface SnowUniforms { uSnowTops: { value: number }; uSnowWet: { value: number }; uSnowEdge: { value: number } }

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How far the tops of things are under snow when the ground is under `cover`: they whiten sooner and are the last to go. */
export function topsCover(cover: number, p: SnowCoatParams = DEFAULT_SNOW_COAT_PARAMS): number {
  return clamp01(cover * p.topsRate);
}

/**
 * What the world's snow looks like now: `tops` (the shader's cover for roofs and the rest) and `wet`, how much the bare surfaces left by
 * a melt show dark and damp. It melts when the ground's cover is falling, fast on a mild day and faster in rain, and the damp fades once it stops.
 */
export class SnowLook {
  declare p: SnowCoatParams;
  declare tops: number;
  declare wet: number;
  declare lastCover: number | null;

  constructor(params: SnowCoatParams = DEFAULT_SNOW_COAT_PARAMS) {
    this.p = params;
    this.tops = 0;
    this.wet = 0;
    this.lastCover = null;
  }

  update(dt: number, cover: number): void {
    const p = this.p;
    this.tops = topsCover(cover, p);
    if (this.lastCover === null) this.lastCover = cover; // the first frame has nothing to compare with
    const lost = dt > 0 ? Math.max(0, this.lastCover - cover) / dt : 0;
    this.lastCover = cover;
    const target = cover > 0.02 ? clamp01(lost / p.wetMeltRate) : 0;
    this.wet += (target - this.wet) * (1 - Math.exp(-dt / Math.max(1, p.wetEase)));
    if (this.wet < 0.001) this.wet = 0;
  }
}

/**
 * A vehicle's own snow, 0..1. It settles while it snows and the vehicle is out in it, can't be more than the tops have, goes when the
 * snow melts, slides off as it moves, and thaws indoors. `c`: `snow` falling 0..1, `cover` the ground's, `speed` m/s, `indoors`.
 */
export function vehicleSnowAfter(level: number, dt: number, c: { snow: number, cover: number, speed: number, indoors?: boolean }, p: SnowCoatParams = DEFAULT_SNOW_COAT_PARAMS): number {
  const ceiling = topsCover(c.cover, p);
  let v = level;
  if (c.indoors) v -= dt / p.carWarmSeconds;
  else if (c.snow > 0.05) v += (c.snow * dt) / p.carSettle;
  v = Math.min(v, ceiling);
  const slide = clamp01((c.speed - p.carShedSpeed * 0.3) / (p.carShedSpeed * 0.7));
  v -= (slide * dt) / p.carShedSeconds;
  return clamp01(v);
}

/**
 * Whether a mesh should take snow. `mesh`: `{ skinned, owned, indoors }` and the material's `kind` ('standard', 'lambert', 'phong' or
 * other), `transparent`, `emissive` (it gives light). Glass, water, decals, lamps, the girls and the ground (which has its own) get none.
 */
export function coatable({ kind, skinned = false, owned = false, indoors = false, transparent = false, emissive = false }: {
  kind: string, skinned?: boolean, owned?: boolean, indoors?: boolean, transparent?: boolean, emissive?: boolean,
}): boolean {
  if (skinned || owned || indoors || transparent || emissive) return false;
  return kind === 'standard' || kind === 'lambert' || kind === 'phong';
}

/** The kind of material, for `coatable`. */
export function materialKind(m: object): 'standard' | 'lambert' | 'phong' | 'other' {
  if (Reflect.get(m, 'isMeshStandardMaterial')) return 'standard';
  if (Reflect.get(m, 'isMeshLambertMaterial')) return 'lambert';
  if (Reflect.get(m, 'isMeshPhongMaterial')) return 'phong';
  return 'other';
}

const FRAG_HEAD = `
uniform float uSnowTops;
uniform float uSnowWet;
uniform float uSnowEdge;
varying vec3 vSnowPos;
float snowHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float snowNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(snowHash(i), snowHash(i + vec3(1,0,0)), f.x), mix(snowHash(i + vec3(0,1,0)), snowHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(snowHash(i + vec3(0,0,1)), snowHash(i + vec3(1,0,1)), f.x), mix(snowHash(i + vec3(0,1,1)), snowHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** The fragment block: whitens what faces up (patchily at first), then darkens the rest where a melt has left it wet. */
function fragBlock(pbr: boolean): string {
  return `#include <normal_fragment_maps>
{
  vec3 snowN = inverseTransformDirection(normal, viewMatrix);
  float snowUp = smoothstep(uSnowEdge, uSnowEdge + 0.45, snowN.y);
  float n1 = snowNoise(vSnowPos * 0.8);
  float n2 = snowNoise(vSnowPos * 5.3);
  float snowPatch = n1 * 0.6 + n2 * 0.4;
  // The second part is for no cover at all: the first alone is above 0 wherever the noise is under 0.2, and left white spots once the snow had gone.
  float snowLay = smoothstep(0.0, 0.3, uSnowTops * 1.6 - (snowPatch - 0.2) * 1.0) * smoothstep(0.0, 0.05, uSnowTops);
  float snowAmt = snowLay * snowUp;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98) * (0.94 + 0.1 * n2), snowAmt * 0.94);
  float snowDamp = uSnowWet * (1.0 - snowAmt) * smoothstep(0.3, 0.7, n1 + 0.25 * (1.0 - snowN.y));
  diffuseColor.rgb *= 1.0 - 0.3 * snowDamp;${
    pbr
      ? `
  roughnessFactor = mix(roughnessFactor, 0.85, snowAmt * 0.7);
  roughnessFactor = mix(roughnessFactor, 0.35, snowDamp * 0.6);
  metalnessFactor *= 1.0 - snowAmt;`
      : ''
  }
}`;
}

/**
 * How snow lies on a plant whose normals are leaned up to light it evenly, or all point up (`snowPlant`). Such a
 * normal says nothing of which way a leaf faces, and read as one it turned the whole plant white. So the plant is asked three other things: whether
 * the card itself lies flat and is seen from above, whether there is nothing over this bit of the picture (the top rim of a leaf or a flower head,
 * where snow sits as a cap), and a patch of noise the size of a leaf. Stems have no rim over them and stay bare.
 */
export const PLANT_SNOW = {
  flat: [0.4, 0.85], // the up-part of the card's own face from which snow starts to lie on all of it, and where it does
  cap: [0.012, 0.04], // m of snow down from a leaf's top rim: the first dusting, and under full snow
  capKeep: [0.5, 1.3], // how many of the rims hold it, against the noise: thin, and under full snow
  patchKeep: [0.14, 0.38], // how much of the leaves' faces holds a patch, the same way
  flatKeep: [0.1, 0.6], // and how much of a card that lies flat
  edge: 0.12, // how soft a patch's edge is, in the noise
  far: [0.08, 0.36], // the share a plant takes evenly where it is too far off for patches to show
  leaf: 22, // patches a metre: a leaf or so each
} as const;

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * The share of snow, 0..1, on a bit of a plant: `tops` the cover, `faceUp` the up-part of the card's own face as it is seen, `lit` that of the normal
 * it is lit by, `rim` 1 where nothing is painted just over it, `noise` the leaf-sized noise there, 0..1. What `plantBlock` works out close to, for the tests.
 */
export function plantSnowShare({ tops, faceUp, lit, rim, noise }: { tops: number, faceUp: number, lit: number, rim: number, noise: number }): number {
  const P = PLANT_SNOW;
  const at = ([a, b]: readonly [number, number]): number => a + (b - a) * tops;
  const held = (keep: number): number => 1 - ramp(keep - P.edge, keep + P.edge, noise);
  const flat = ramp(P.flat[0], P.flat[1], faceUp) * held(at(P.flatKeep));
  const upright = ramp(0.15, 0.5, Math.abs(lit)) * Math.max(rim * held(at(P.capKeep)), held(at(P.patchKeep)));
  return Math.max(flat, upright) * ramp(0, 0.1, tops);
}

/**
 * Marks `material` for the coat as a plant's (`PLANT_SNOW`): for one whose normals were set to light it and do not say which way its leaves face, and for one
 * of thin blades that arch over (reeds, sedge, grass), which the plain coat turns white from end to end.
 * `leaf` is how many patches of snow lie to a metre: a few, for a plant that lies as one mat (the bracken, #2210), whose snow lies in drifts over its humps and not leaf by leaf.
 * `even` is for a dense one of crossing cards (the gorse, #2114): how far off it is goes by its cards' near way across, or one seen from along it took the far share of snow all over and stood out grey among the rest.
 */
export function snowPlant<T extends Material>(material: T, leaf: number = PLANT_SNOW.leaf, even = false): T {
  material.userData.snowPlant = true;
  if (leaf !== PLANT_SNOW.leaf) material.userData.snowLeaf = leaf;
  if (even) material.userData.snowEven = true;
  return material;
}

/** The fragment block for such a plant, in place of `fragBlock`. Nothing in it is worked out on a day without snow. */
function plantBlock(leaf: number = PLANT_SNOW.leaf, even = false): string {
  const P = PLANT_SNOW;
  const drifts = leaf < P.leaf; // ragged at a leaf's size and broken by the plant's own light and dark, so its hollows stay bare, with no caps on the rims, and seen from as much further off as they are bigger
  const edge = drifts ? P.edge / 3 : P.edge;
  const f = (v: number): string => v.toFixed(3);
  const at = ([a, b]: readonly [number, number]): string => `mix(${f(a)}, ${f(b)}, uSnowTops)`;
  return `#include <normal_fragment_maps>
if (uSnowTops > 0.0 || uSnowWet > 0.0) {
  vec3 snowPx = dFdx(vSnowPos);
  vec3 snowPy = dFdy(vSnowPos);
  vec3 snowFace = cross(snowPx, snowPy);
  snowFace /= max(length(snowFace), 1e-20);
  float snowLit = smoothstep(0.15, 0.5, abs(inverseTransformDirection(normal, viewMatrix).y));
  float n1 = ${drifts ? `0.66 * snowNoise(vSnowPos * ${f(leaf)}) + 0.34 * snowNoise(vSnowPos * ${f(P.leaf)}) + 1.2 * (0.16 - min(0.32, dot(diffuseColor.rgb, vec3(0.5))))` : `snowNoise(vSnowPos * ${f(P.leaf)})`};
  float snowRim = 0.0;
  #ifdef USE_MAP
  ${drifts ? 'if (false) ' : ''}{
    // The way up the card in the picture, in metres on the plant, whichever way the picture lies on it.
    vec3 snowUpCard = vec3(0.0, 1.0, 0.0) - snowFace * snowFace.y;
    float xx = dot(snowPx, snowPx); float yy = dot(snowPy, snowPy); float xy = dot(snowPx, snowPy);
    float ux = dot(snowPx, snowUpCard); float uy = dot(snowPy, snowUpCard);
    vec2 uvX = dFdx(vMapUv); vec2 uvY = dFdy(vMapUv);
    vec2 uvUp = (uvX * (ux * yy - uy * xy) + uvY * (uy * xx - ux * xy)) / max(xx * yy - xy * xy, 1e-20);
    snowRim = 1.0 - smoothstep(0.2, 0.5, textureGrad(map, vMapUv + uvUp * ${at(P.cap)}, uvX, uvY).a);
  }
  #endif
  float flatKeep = ${at(P.flatKeep)}${drifts ? ' - 0.1' : ''};
  float capKeep = ${at(P.capKeep)};
  float patchKeep = ${at(P.patchKeep)};
  float snowFlat = smoothstep(${f(P.flat[0])}, ${f(P.flat[1])}, snowFace.y) * (1.0 - smoothstep(flatKeep - ${f(edge)}, flatKeep + ${f(edge)}, n1));
  float snowCatch = max(snowRim * (1.0 - smoothstep(capKeep - ${f(edge)}, capKeep + ${f(edge)}, n1)), 1.0 - smoothstep(patchKeep - ${f(edge)}, patchKeep + ${f(edge)}, n1));
  // Far off, where a patch is smaller than a pixel, the plant takes an even share of it in place of a sparkle.
  snowCatch = mix(snowCatch, ${at(P.far)}, smoothstep(${drifts ? `${f((0.02 * P.leaf) / leaf)}, ${f((0.06 * P.leaf) / leaf)}` : '0.02, 0.06'}, ${even ? 'min' : 'max'}(length(snowPx), length(snowPy))));
  float snowAmt = max(snowFlat, snowCatch * snowLit) * smoothstep(0.0, 0.1, uSnowTops);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98) * (0.92 + 0.1 * n1), snowAmt * 0.94);
  diffuseColor.rgb *= 1.0 - 0.2 * uSnowWet * (1.0 - snowAmt);
}`;
}

/** The shader's three uniforms, for a group of meshes that whiten together: the cover on their tops, the damp of a melt and the steepest surface that holds snow. */
export function snowUniforms(p: SnowCoatParams = DEFAULT_SNOW_COAT_PARAMS): SnowUniforms {
  return { uSnowTops: { value: 0 }, uSnowWet: { value: 0 }, uSnowEdge: { value: p.holdEdge } };
}

/**
 * Lays the snow shader over `material`, after whatever patch it already has. `uniforms`: from `snowUniforms`, shared by
 * everything that should whiten together. Returns false (and leaves it alone) if it has already been coated or its shader isn't one we know.
 */
export function coatMaterial(material: Material, uniforms: SnowUniforms, _p: SnowCoatParams = DEFAULT_SNOW_COAT_PARAMS): boolean {
  if (material.userData?.snowCoat) return false;
  const kind = materialKind(material);
  if (kind === 'other') return false;
  material.userData = material.userData ?? {};
  material.userData.snowCoat = true;
  const plant = kind === 'lambert' && material.userData.snowPlant === true;
  const leaf = typeof material.userData.snowLeaf === 'number' ? material.userData.snowLeaf : undefined;
  const even = material.userData.snowEven === true;
  const prior = material.onBeforeCompile;
  // The cache key stands for every patch before ours (three's own default is the patch function's source, which ours would hide).
  const baseKey = material.customProgramCacheKey ? material.customProgramCacheKey() : '';
  material.onBeforeCompile = (shader, renderer) => {
    prior?.call(material, shader, renderer);
    const vs = shader.vertexShader;
    const fs = shader.fragmentShader;
    if (!vs.includes('#include <project_vertex>') || !fs.includes('#include <normal_fragment_maps>')) return;
    shader.uniforms.uSnowTops = uniforms.uSnowTops;
    shader.uniforms.uSnowWet = uniforms.uSnowWet;
    shader.uniforms.uSnowEdge = uniforms.uSnowEdge;
    shader.vertexShader = vs
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 snowWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  snowWp = instanceMatrix * snowWp;
  #endif
  vSnowPos = (modelMatrix * snowWp).xyz;
}`,
      );
    shader.fragmentShader = fs.replace('#include <common>', `#include <common>${FRAG_HEAD}`).replace('#include <normal_fragment_maps>', plant ? plantBlock(leaf, even) : fragBlock(kind === 'standard'));
  };
  material.customProgramCacheKey = () => `${baseKey}|snow${plant ? `plant${leaf ?? ''}${even ? 'even' : ''}` : ''}${kind}`;
  material.needsUpdate = true;
  return true;
}

// The ground's snow where the snow blade has been (#1344, snowClear.ts). The grid comes to the terrain's shader (terrain.ts) as a texture, a
// texel a cell: red how far the cell is cleared, green the ridge of pushed snow on it. These are the GLSL pieces that read it: the snow lying at
// a point (`snowHere`, which takes the place of the farm's one cover), ragged at the strip's edges, and the slope of its surface, which tilts
// the ground's normal so the ridge and the strip's edge are shaded as a bank of snow rather than drawn flat.

/** Metres deep the farm's full snow (a cover of 1) stands, for how steep the shading makes a ridge. */
export const SNOW_DEPTH = 0.3;

/** The uniforms the ground's shader declares for the cleared grid. */
export const CLEARED_GROUND_HEAD = `
uniform sampler2D snowClearMap;
uniform vec2 snowClearOrigin;
uniform vec2 snowClearSize;
uniform float snowClearCell;`;

/**
 * Works out `snowHere` (the snow at this point, in cover units) and `snowSlope` (its rise a metre along x and z) from `uSnow`, the grid and
 * `rag` (the ground's ragged-edge noise, -0.2 to 0.2). `ridgeMax`: RIDGE_MAX from snowClear.ts.
 */
export function clearedGroundBody(ridgeMax: number): string {
  const rm = ridgeMax.toFixed(2);
  return `
        // No snow lying, no strip to read (the grid is wiped once the snow has gone), so the five reads are skipped on every other day.
        vec4 clearS = vec4(0.0);
        float snowHere = uSnow;
        vec2 snowSlope = vec2(0.0);
        if (uSnow > 0.001) {
          vec2 clearUv = (vWorldXZ - snowClearOrigin) / snowClearSize;
          float clearIn = step(0.0, clearUv.x) * step(clearUv.x, 1.0) * step(0.0, clearUv.y) * step(clearUv.y, 1.0);
          vec2 clearStep = vec2(snowClearCell) / snowClearSize;
          clearS = texture2D(snowClearMap, clearUv) * clearIn;
          // A cell is a metre and the strip a little more, so read through the texture's blur the edge cells count for more than their share,
          // and the strip shows its full width with a ragged edge; a pass's dusting stays (0.85 of the snow off at most).
          float clearedHere = 0.85 * smoothstep(0.03, 0.5, clearS.r + rag * 0.6 * step(0.01, clearS.r));
          snowHere = uSnow * (1.0 - clearedHere) + clearS.g * ${rm};
          vec4 clearE = texture2D(snowClearMap, clearUv + vec2(clearStep.x, 0.0)) * clearIn;
          vec4 clearW = texture2D(snowClearMap, clearUv - vec2(clearStep.x, 0.0)) * clearIn;
          vec4 clearN = texture2D(snowClearMap, clearUv + vec2(0.0, clearStep.y)) * clearIn;
          vec4 clearSo = texture2D(snowClearMap, clearUv - vec2(0.0, clearStep.y)) * clearIn;
          snowSlope = vec2(
            (uSnow * (clearW.r - clearE.r) + (clearE.g - clearW.g) * ${rm}),
            (uSnow * (clearSo.r - clearN.r) + (clearN.g - clearSo.g) * ${rm})
          ) / (2.0 * snowClearCell);
        }`;
}

/** After the normal is worked out: tilts it by the snow's slope where there is snow, so a ridge catches the light on one side. */
export const CLEARED_GROUND_NORMAL = `
        if (snowAmt > 0.01) {
          vec3 snowTilt = vec3(-snowSlope.x, 0.0, -snowSlope.y) * ${SNOW_DEPTH.toFixed(2)} * 4.0 * snowAmt;
          normal = normalize(normal + (viewMatrix * vec4(snowTilt, 0.0)).xyz);
        }`;
