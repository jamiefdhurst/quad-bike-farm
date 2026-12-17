import * as THREE from 'three';
import { PALETTE } from '../npc/outfit.ts';

// Mud and dust on a girl (npc/muddiness.ts says how much). A shader blend on her body material, like the quads' (mudCoat.js): mud splashed on
// her legs from the boots up, creeping higher as she gets muddier, and flecks on her face; dust dulls her hair, face and shirt. It is worked
// out from the body's own bind-pose position, so it stays put on her as she moves. Her clothes are separate garments (npc/outfit.ts) and get the
// same treatment, each by its own rule: wellies (and trainers and welly socks) caked at the foot and splashed higher, and the shorts or long
// bottoms, coat and tops sprayed on the back, the stripe from the back wheel, with the front much cleaner. Their vertices carry the same body-space position in a `girlPos` attribute
// (a welly hangs from a bone, so its own position is not in body space), made when she is dressed. The colour in her face (npc/complexion.ts)
// goes on her body's skin the same way, worked out in her Head bone's space.

const noiseGlsl = /* glsl */ `
  float gmHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float gmNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(gmHash(i), gmHash(i + vec3(1, 0, 0)), f.x), mix(gmHash(i + vec3(0, 1, 0)), gmHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(gmHash(i + vec3(0, 0, 1)), gmHash(i + vec3(1, 0, 1)), f.x), mix(gmHash(i + vec3(0, 1, 1)), gmHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

// The colour in her face, on her skin alone (found by its colour, so her hair and painted eyes and brows keep theirs), placed in her Head
// bone's space as faceShape.js measures it: her nose's tip at (0, 0.245, 0.394), her chin at y 0.035, her ears at |x| 0.27 from y 0.2 to
// 0.33 and z about 0, the back of her neck below y 0.05 and behind z 0 (a head unit is about a third of a metre).
const complexionGlsl = /* glsl */ `
        vec3 hp = (uGirlHead * vec4(vGirlPos, 1.0)).xyz;
        float isSkin = 1.0 - smoothstep(0.05, 0.12, distance(diffuseColor.rgb, uGirlSkinCol));
        float onFace = smoothstep(0.1, 0.2, hp.z) * smoothstep(0.0, 0.06, hp.y) * (1.0 - smoothstep(0.38, 0.46, hp.y));
        // Her cheeks: high, either side of her nose, the pink fading out further towards her ears than in towards her nose.
        float cx = abs(hp.x) - 0.14;
        float cheek = (1.0 - smoothstep(0.2, 1.0, length(vec2(cx / (cx > 0.0 ? 0.15 : 0.06), (hp.y - 0.235) / 0.06)))) * smoothstep(0.12, 0.2, hp.z);
        // The end of her nose, pinkest at the tip, and her ears.
        float nose = (1.0 - smoothstep(0.025, 0.065, abs(hp.x))) * smoothstep(0.18, 0.22, hp.y) * (1.0 - smoothstep(0.29, 0.33, hp.y))
          * smoothstep(0.31, 0.385, hp.z);
        // Her ears are only a low swelling on the side of her head, so a soft oval there, never a hard patch.
        float ear = smoothstep(0.235, 0.265, abs(hp.x)) * (1.0 - smoothstep(0.25, 1.0, length(vec2((hp.y - 0.26) / 0.075, (hp.z + 0.03) / 0.07))));
        float neckBack = smoothstep(-0.3, -0.2, hp.y) * (1.0 - smoothstep(0.05, 0.12, hp.y)) * (1.0 - smoothstep(-0.12, -0.02, hp.z));
        vec3 skinNow = diffuseColor.rgb;
        // The cold: the rest of her face paler and a little cooler, and the pink on her cheeks, nose and ears.
        float pink = max(cheek * 0.6, max(nose, ear * 0.55));
        float paleHere = uGirlPale * onFace * (1.0 - pink);
        skinNow = mix(skinNow, vec3(dot(skinNow, vec3(0.3, 0.5, 0.2))) * vec3(1.03, 1.02, 1.06) * 1.12, paleHere * 0.4);
        skinNow *= mix(vec3(1.0), vec3(1.0, 0.7, 0.72), clamp(uGirlFlush * pink, 0.0, 1.0));
        // The heat: an even warm flush over her face, a touch more on her cheeks, and the back of her neck.
        float warmHere = uGirlWarm * max(onFace * (0.6 + 0.3 * cheek), neckBack * 0.7);
        skinNow *= mix(vec3(1.0), vec3(1.03, 0.74, 0.68), clamp(warmHere, 0.0, 1.0));
        // Freckles: small light-brown dots, one at most to a cell about 5 mm across, across her nose and the tops of her cheeks, more in
        // the middle; uGirlFreckles (the season's amount) sets how many cells have one.
        float fZone = (1.0 - smoothstep(0.0, 1.0, length(vec2(hp.x / 0.21, (hp.y - 0.255) / 0.065)))) * smoothstep(0.2, 0.3, hp.z);
        vec3 fCell = floor(hp * 70.0);
        vec3 fAt = vec3(gmHash(fCell + 1.3), gmHash(fCell + 2.9), gmHash(fCell + 5.3)) - 0.5;
        float fDot = 1.0 - smoothstep(0.2, 0.32, length(fract(hp * 70.0) - 0.5 - fAt * 0.35));
        float freckle = step(1.0 - uGirlFreckles * fZone * 0.85, gmHash(fCell + 7.1)) * fDot * step(0.001, uGirlFreckles * fZone);
        // Faded out as a cell shrinks under a few pixels, so they don't twinkle from a few metres off as she moves.
        freckle *= 1.0 - smoothstep(0.15, 0.35, length(fwidth(hp * 70.0)));
        skinNow = mix(skinNow, skinNow * vec3(0.66, 0.52, 0.4), freckle * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, skinNow, isSkin);
`;

// Grease on her hands (#187): a grey film over all of them, and black worked in over it in hard-edged patches that join up the more
// there is, the fingers worst, her palm and the back of her hand patchier, fading out at her wrist (a hand black all over reads as a
// glove). vGirlHand is how much each point belongs to her hand (handWeights, from her skin weights).
const handsGlsl = /* glsl */ `
        float hNoise = gmNoise(gn * 180.0) * 0.6 + gmNoise(gn * 420.0) * 0.4;
        float hAmt = uGirlHands * vGirlHand;
        float gHandFilm = clamp(hAmt * 1.3, 0.0, 1.0) * (0.55 + 0.45 * gmNoise(gn * 70.0));
        float gHandOil = smoothstep(hNoise - 0.03, hNoise + 0.03, hAmt * 0.95 - 0.15);
`;

// The smear where she wipes her black hands down the front of each thigh (#187): a ragged palm's blot where they go on, and four finger
// streaks dragged down and a little in from it, each its own width and length, thinning and breaking up towards its end; longer and
// darker the more she has wiped. Hard-edged, and darkening the cloth it is on, so it reads as grease on any colour. In her own frame
// (side and depth from uGirlFwd, the heel to toe of her bind pose).
const smearGlsl = /* glsl */ `
        float hx0 = (abs(side) - 0.07) / 0.026;
        float hy = (0.5 - gh) / 0.11;
        float hx = hx0 + hy * 0.3;
        float across = hx * 2.0 + 2.0;
        float fHash = gmHash(vec3(floor(across), sign(side) * 3.0, 1.7));
        float st = (fHash - 0.5) * 0.3 + 0.12 * (gmNoise(gn * 50.0) - 0.5);
        float fw = mix(0.2, 0.34, fHash) + 0.08 * (gmNoise(vec3(gn.x * 90.0, gn.y * 40.0, gn.z * 90.0)) - 0.5);
        // Where the hand went on, the fingers' marks run together into one smudge.
        fw = mix(0.5, fw, smoothstep(0.0, 0.3, hy - st));
        float finger = 1.0 - smoothstep(fw - 0.03, fw + 0.02, abs(fract(across) - 0.5));
        float sLen = mix(0.4, 1.0, uGirlSmear) * (0.5 + 0.5 * fHash);
        float inHand = 1.0 - smoothstep(0.9, 1.1, abs(hx) + 0.15 * (gmNoise(gn * 60.0) - 0.5));
        float streak = finger * inHand * smoothstep(st - 0.05, st + 0.03, hy) * (1.0 - smoothstep(st + 0.25 * sLen, st + sLen, hy));
        float sCover = uGirlSmear * front * streak * 1.4;
        float sNoise = gmNoise(vec3(gn.x * 220.0, gn.y * 25.0, gn.z * 220.0)) * 0.55 + gmNoise(gn * 90.0) * 0.3 + 0.08;
        float sOil = smoothstep(sNoise - 0.02, sNoise + 0.02, sCover) * (1.0 - gMask);
        float sThick = clamp((sCover - sNoise) * 3.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.16 + vec3(0.02, 0.019, 0.017), sOil * mix(0.6, 0.92, sThick));
`;

const KINDS: Record<string, string> = {
  // The body: the colour in her face, then mud from the boots up, flecks on the face and shirt, dust on the head and shoulders.
  body: `${complexionGlsl}
        float blot = gmNoise(gn * 14.0) * 0.6 + gmNoise(gn * 38.0) * 0.28 + gmNoise(gn * 90.0) * 0.12;
        // Boots upward: the knee at light mud, the hips when she is plastered.
        float reach = mix(0.12, 0.5, uGirlMud);
        float cover = uGirlMud * (1.0 - smoothstep(reach * 0.35, reach, gh));
        float gMask = smoothstep(blot - 0.07, blot + 0.07, cover * 1.3);
        // Flecks on the face and shirt once she is badly splashed.
        float fleck = step(0.86 - 0.12 * uGirlMud, gmNoise(gn * 130.0)) * smoothstep(0.35, 0.8, uGirlMud) * smoothstep(0.6, 0.85, gh) * 0.9;
        gMask = max(gMask, fleck);
        diffuseColor.rgb = mix(diffuseColor.rgb, mudCol, gMask);
        // Dust: pale and patchy on the head and shoulders, a little over the rest.
        float dustHere = uGirlDust * mix(0.25, 0.75, smoothstep(0.62, 0.88, gh)) * (0.6 + 0.6 * gmNoise(gn * 45.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.52, 0.36), clamp(dustHere, 0.0, 0.85) * (1.0 - gMask));
        // Rain: the hair (the part of her head that is her hair's colour) goes dark and clumps into streaks, and her skin darkens a touch.
        float onHead = smoothstep(0.5, 0.62, gh);
        float isHair = 1.0 - smoothstep(0.04, 0.14, distance(diffuseColor.rgb, uGirlHairCol));
        float streak = 0.75 + 0.25 * gmNoise(vec3(gn.x * 90.0, gn.y * 5.0, gn.z * 90.0));
        gHair = onHead * isHair * uGirlHair;
        diffuseColor.rgb *= mix(1.0, 0.3 * streak, gHair);
        diffuseColor.rgb *= 1.0 - 0.1 * uGirlSoak * (1.0 - gHair);
        gSheen = uGirlSoak * (1.0 - isHair) * 0.5 + gHair * 0.4;
        ${handsGlsl}
        float hOil = gHandOil * isSkin;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * 0.45, gHandFilm * isSkin * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.12 + vec3(0.028, 0.026, 0.024), hOil * 0.94);
        gSheen = max(gSheen, hOil * 0.3);`,
  // A welly: caked thick round the foot as soon as she has any on her, splashed up the shin as she gets muddier.
  welly: `
        float blot = gmNoise(gn * 22.0) * 0.6 + gmNoise(gn * 60.0) * 0.4;
        float m = clamp(uGirlMud * uGirlBoots, 0.0, 1.0);
        float reach = mix(0.05, 0.3, m);
        float cover = smoothstep(0.02, 0.18, m) * (1.0 - smoothstep(reach * 0.4, reach, gh));
        float gMask = smoothstep(blot - 0.08, blot + 0.08, cover * 1.5);
        // Splashes up the shin above the caking, sparser the higher.
        float splash = step(0.8 - 0.25 * m, gmNoise(gn * 150.0)) * smoothstep(0.1, 0.5, m) * (1.0 - smoothstep(reach, reach * 2.2, gh));
        gMask = max(gMask, splash * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, mudCol, gMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.45, 0.36), clamp(uGirlDust * 0.5, 0.0, 0.5) * (1.0 - gMask));`,
  // Shorts, coat, tops: the spray from the back wheel hits the back and the backs of the legs, thickest low and in a stripe up the middle.
  cloth: `
        vec3 centre = uGirlMin + uGirlSize * 0.5;
        vec3 off = vGirlPos - centre;
        float height = dot(uGirlSize, uGirlUp);
        float depth = dot(off, uGirlFwd) / height;
        float side = dot(off, cross(uGirlUp, uGirlFwd)) / height;
        float back = smoothstep(-0.02, 0.05, -depth);
        float facing = mix(uGirlBack, 1.0, back);
        float stripe = mix(0.65, 1.0, exp(-side * side * 90.0));
        float reach = mix(0.45, 0.85, uGirlMud);
        float cover = uGirlMud * facing * stripe * (1.0 - smoothstep(reach * 0.2, reach, gh));
        float spots = gmNoise(gn * 55.0) * 0.55 + gmNoise(gn * 120.0) * 0.45;
        float gMask = smoothstep(spots - 0.06, spots + 0.06, cover * 1.15);
        diffuseColor.rgb = mix(diffuseColor.rgb, mudCol, gMask);
        // Grease from the bench (#185), on the front alone: black streaks down the fronts of her thighs where she wipes her hands, smudges
        // low on her top where she leans on the quad, spreading and joining up the more there is.
        float front = smoothstep(-0.01, 0.04, depth);
        float wipe = exp(-pow((gh - 0.47) / 0.07, 2.0)) * exp(-pow((abs(side) - 0.075) / 0.045, 2.0));
        float lean = exp(-pow((gh - 0.58) / 0.05, 2.0)) * exp(-side * side * 40.0) * 0.8;
        float gStreak = gmNoise(vec3(gn.x * 140.0, gn.y * 14.0, gn.z * 140.0)) * 0.6 + gmNoise(gn * 60.0) * 0.4;
        // Hard-edged and streaky, so it reads as smears and not a shadow.
        float gOil = smoothstep(gStreak - 0.015, gStreak + 0.015, uGirlGrease * front * max(wipe, lean) * 1.15) * (1.0 - gMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.036, 0.032), gOil * 0.85);
        ${smearGlsl}
        // Dust on dark cloth is a dull grey bloom, more on the back and shoulders.
        float dustHere = uGirlDust * mix(0.35, 0.8, smoothstep(0.55, 0.85, gh)) * mix(0.4, 1.0, back) * (0.6 + 0.6 * gmNoise(gn * 40.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.49, 0.44), clamp(dustHere, 0.0, 0.7) * (1.0 - gMask));
        // Rain: dark patches from the shoulders down that join up as she soaks; the hem and cuffs dry first. Not over mud.
        float patchy = gmNoise(gn * 18.0) * 0.6 + gmNoise(gn * 50.0) * 0.4;
        float wetCover = uGirlSoak * 1.5 - (1.0 - gh) * 0.5 - abs(side) * 0.25 * (1.0 - uGirlSoak);
        float wetMask = smoothstep(patchy - 0.12, patchy + 0.12, wetCover) * (1.0 - gMask);
        diffuseColor.rgb *= 1.0 - 0.62 * wetMask;
        gSheen = max(wetMask * 0.5, max(gOil, sOil) * 0.3); // grease has a dull shine`,
};
// Her gloves (#187): cloth, with the grease from her hands on them where it would be on her hands.
KINDS.glove = `${KINDS.cloth}
        ${handsGlsl}
        diffuseColor.rgb *= mix(1.0, 0.6, gHandFilm);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.16, 0.15, 0.14), gHandOil * 0.9);
        gSheen = max(gSheen, gHandOil * 0.2);`;

function patch(material: THREE.Material, uniforms: Record<string, THREE.IUniform>, kind: string): void {
  if (material.userData.girlMud) return; // wellies share one material between the two boots
  material.userData.girlMud = true;
  const before = material.onBeforeCompile; // the plaid has its own, which runs first
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    // Her hand's share of each point (#187) comes only on her body and her gloves; nothing else is on her hands.
    const hands = kind === 'body' || kind === 'glove';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        varying vec3 vGirlPos;\n        varying float vGirlHand;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vGirlPos = ${kind === 'body' ? 'position' : 'girlPos'};\n        vGirlHand = ${hands ? 'girlHand' : '0.0'};`)
      .replace('void main() {', `${kind === 'body' ? '' : 'attribute vec3 girlPos;'}\n${hands ? 'attribute float girlHand;' : ''}\nvoid main() {`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGirlMud;
        uniform float uGirlDust;
        uniform float uGirlGrease;
        uniform float uGirlHands;
        uniform float uGirlSmear;
        uniform float uGirlWet;
        uniform float uGirlSoak;
        uniform float uGirlHair;
        uniform vec3 uGirlHairCol;
        uniform vec3 uGirlMin;
        uniform vec3 uGirlSize;
        uniform vec3 uGirlUp;
        uniform vec3 uGirlFwd;
        uniform float uGirlBack;
        uniform float uGirlBoots;
        uniform mat4 uGirlHead;
        uniform vec3 uGirlSkinCol;
        uniform float uGirlFlush;
        uniform float uGirlPale;
        uniform float uGirlWarm;
        uniform float uGirlFreckles;
        varying vec3 vGirlPos;
        varying float vGirlHand;
        ${noiseGlsl}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 gn = (vGirlPos - uGirlMin) / uGirlSize;
        float gh = dot(gn, uGirlUp);
        float gTone = gmNoise(gn * 6.0 + 3.0);
        float crack = (1.0 - uGirlWet) * smoothstep(0.045, 0.0, abs(gmNoise(gn * 70.0) - 0.5)) * 0.3;
        vec3 wetMud = mix(vec3(0.085, 0.058, 0.034), vec3(0.045, 0.031, 0.019), gTone);
        vec3 dryMud = mix(vec3(0.3, 0.235, 0.155), vec3(0.2, 0.15, 0.095), gTone) * (1.0 - crack);
        vec3 mudCol = mix(dryMud, wetMud, uGirlWet);
        float gHair = 0.0;
        float gSheen = 0.0;
        ${KINDS[kind]}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.32), clamp(gSheen, 0.0, 1.0));`
      );
  };
  material.customProgramCacheKey = () => `${key.call(material)}girlMud-${kind}`;
}

/**
 * Which of her dressed parts take mud, and how: the wellies (welly socks are drawn with them) and trainers caked from the foot up, and the cloth of the shorts or
 * long bottoms, coat and tops; not buttons, stitching, logo or tie.
 */
export function mudKindOfPart(name: string, skinned: boolean): string | null {
  if (/(Welly|Trainer)(Foot)?$/.test(name)) return 'welly';
  if (!skinned || /Buttons|Placket|Logo|Vee|Groove|tie$/i.test(name)) return null;
  return /glove/i.test(name) ? 'glove' : 'cloth';
}

const FINGER = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)/;
const PALM = /(Left|Right)Hand$/;

/**
 * How much each point of a skinned mesh belongs to her hands (#187), 0..1, from its skin weights: her fingers wholly, her palm and the
 * back of her hand a little less, so the grease is worst on her fingers and fades out at her wrist. `boneNames` by bone index.
 */
export function handWeights(geometry: THREE.BufferGeometry, boneNames: readonly string[]): Float32Array {
  const idx = geometry.attributes.skinIndex;
  const wt = geometry.attributes.skinWeight;
  const out = new Float32Array(geometry.attributes.position.count);
  if (!idx || !wt) return out;
  const share = boneNames.map((n) => (FINGER.test(n) ? 1 : PALM.test(n) ? 0.8 : 0));
  for (let i = 0; i < out.length; i++) {
    let h = 0;
    for (let k = 0; k < 4; k++) h += (share[idx.getComponent(i, k)] ?? 0) * wt.getComponent(i, k);
    out[i] = Math.min(1, h);
  }
  return out;
}

/** Gives a skinned mesh its `girlHand` attribute (handWeights), unless it has one that fits. */
function markHands(mesh: THREE.SkinnedMesh): void {
  const g = mesh.geometry;
  if (g.attributes.girlHand?.count === g.attributes.position.count) return;
  g.setAttribute('girlHand', new THREE.Float32BufferAttribute(handWeights(g, mesh.skeleton.bones.map((b) => b.name)), 1));
}

/** What the mud reads of a girl's rig (npc/characterRig.ts): her model, her root, her bones, the clothes she has on, and its two hooks. */
export interface MuddyRig {
  model: THREE.Object3D;
  root: THREE.Object3D;
  bones?: { Head?: THREE.Bone } | null;
  outfitParts?: THREE.Object3D[] | null;
  onDressed?: (() => void) | null;
  mudAhead?: ((part: THREE.Object3D) => void) | null;
}

/** How muddy, dusty, wet and greasy she is, each 0..1 (npc/muddiness.ts). */
export interface GirlMudState { mud: number; dust: number; wet: number; grease?: number; hands?: number; smear?: number }

/** The mud shader's uniforms. */
interface GirlUniforms {
  [name: string]: THREE.IUniform;
  uGirlMud: THREE.IUniform<number>;
  uGirlDust: THREE.IUniform<number>;
  uGirlGrease: THREE.IUniform<number>;
  uGirlHands: THREE.IUniform<number>;
  uGirlSmear: THREE.IUniform<number>;
  uGirlWet: THREE.IUniform<number>;
  uGirlSoak: THREE.IUniform<number>;
  uGirlHair: THREE.IUniform<number>;
  uGirlHairCol: THREE.IUniform<THREE.Color>;
  uGirlMin: THREE.IUniform<THREE.Vector3>;
  uGirlSize: THREE.IUniform<THREE.Vector3>;
  uGirlUp: THREE.IUniform<THREE.Vector3>;
  uGirlFwd: THREE.IUniform<THREE.Vector3>;
  uGirlBack: THREE.IUniform<number>;
  uGirlBoots: THREE.IUniform<number>;
  uGirlHead: THREE.IUniform<THREE.Matrix4>;
  uGirlSkinCol: THREE.IUniform<THREE.Color>;
  uGirlFlush: THREE.IUniform<number>;
  uGirlPale: THREE.IUniform<number>;
  uGirlWarm: THREE.IUniform<number>;
  uGirlFreckles: THREE.IUniform<number>;
}

/** An image a canvas can draw from: what a texture loaded in the browser holds. */
const drawable = (img: unknown): img is HTMLImageElement | HTMLCanvasElement | ImageBitmap | HTMLVideoElement =>
  img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || img instanceof ImageBitmap || img instanceof HTMLVideoElement;

export class GirlMud {
  declare rig: MuddyRig;
  declare uniforms: GirlUniforms;
  declare body: THREE.SkinnedMesh | null;
  declare ok: boolean;

  constructor(rig: MuddyRig) {
    this.rig = rig;
    this.uniforms = {
      uGirlMud: { value: 0 },
      uGirlDust: { value: 0 },
      uGirlGrease: { value: 0 }, // grease from the bench, on her clothes alone (#185)
      uGirlHands: { value: 0 }, // grease on her hands, from the bench or the dipstick (#187)
      uGirlSmear: { value: 0 }, // and wiped down the fronts of her thighs
      uGirlWet: { value: 0 },
      uGirlSoak: { value: 0 },
      uGirlHair: { value: 0 },
      uGirlHairCol: { value: new THREE.Color(0.1, 0.1, 0.1) },
      uGirlMin: { value: new THREE.Vector3() },
      uGirlSize: { value: new THREE.Vector3(1, 1, 1) },
      uGirlUp: { value: new THREE.Vector3(0, 1, 0) },
      uGirlFwd: { value: new THREE.Vector3(0, 0, 1) },
      uGirlBack: { value: 0.15 },
      uGirlBoots: { value: 2.5 },
      // The colour in her face (npc/complexion.ts), and where her face is: body space to her Head bone's, and her skin's colour.
      uGirlHead: { value: new THREE.Matrix4().makeTranslation(0, 1e3, 0) },
      uGirlSkinCol: { value: new THREE.Color().setRGB(PALETTE.skin[0] / 255, PALETTE.skin[1] / 255, PALETTE.skin[2] / 255, THREE.SRGBColorSpace) },
      uGirlFlush: { value: 0 },
      uGirlPale: { value: 0 },
      uGirlWarm: { value: 0 },
      uGirlFreckles: { value: 0 },
    };
    const skinned: THREE.SkinnedMesh[] = [];
    rig.model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh && !skinned.length) skinned.push(o);
    });
    const body = skinned.length ? skinned[0] : null;
    this.body = body;
    const material = body ? body.material : null;
    this.ok = !!body && material instanceof THREE.MeshStandardMaterial;
    if (!body || !(material instanceof THREE.MeshStandardMaterial)) return; // (not ok)
    // The bind-pose box, and which way is up in it (the longest side of a standing figure).
    // (Box3.setFromBufferAttribute's own loop, which three types for a plain attribute alone; a model's may be interleaved.)
    const box = new THREE.Box3();
    const bindPos = body.geometry.attributes.position;
    const p0 = new THREE.Vector3();
    for (let i = 0; i < bindPos.count; i++) box.expandByPoint(p0.fromBufferAttribute(bindPos, i));
    const size = box.getSize(new THREE.Vector3());
    const axis = size.x > size.y && size.x > size.z ? 0 : size.z > size.y ? 2 : 1;
    this.uniforms.uGirlMin.value.copy(box.min);
    this.uniforms.uGirlSize.value.copy(size).max(new THREE.Vector3(1e-6, 1e-6, 1e-6));
    this.uniforms.uGirlUp.value.set(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0);
    this.uniforms.uGirlFwd.value.copy(this.forward(body));
    this.uniforms.uGirlHairCol.value.copy(this.hairColour(body, material, axis));
    const headBone = rig.bones?.Head;
    const head = headBone ? body.skeleton.bones.indexOf(headBone) : -1;
    if (head >= 0) this.uniforms.uGirlHead.value.copy(body.skeleton.boneInverses[head]).multiply(body.bindMatrix);
    markHands(body);
    patch(material, this.uniforms, 'body');
    material.needsUpdate = true;
    rig.onDressed = () => this.dressed();
    rig.mudAhead = (part) => this.dressPart(part); // a garment made for a change of clothes, before it goes on her (fitter.js, #1642)
  }

  /** Her hair's colour (linear): the body's texture at its highest vertex, the crown of her head. Dark if it can't be read. */
  hairColour(body: THREE.SkinnedMesh, material: THREE.MeshStandardMaterial, axis: number): THREE.Color {
    const out = new THREE.Color(0.1, 0.1, 0.1);
    try {
      const pos = body.geometry.attributes.position;
      const uv = body.geometry.attributes.uv;
      let top = 0;
      for (let i = 1; i < pos.count; i++) if (pos.getComponent(i, axis) > pos.getComponent(top, axis)) top = i;
      const map = material.map;
      const img: unknown = map?.image;
      if (!map || !img || !uv) return out;
      // (Anything else threw in drawImage below and was caught: the default, as now.)
      if (!drawable(img)) return out;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return out; // (no canvas: JavaScript threw here and was caught, the default)
      const w = img.width; // (every image a canvas draws from has its width and height)
      const h = img.height;
      const flip = map.flipY ? 1 - uv.getY(top) : uv.getY(top);
      ctx.drawImage(img, Math.min(w - 1, Math.floor(uv.getX(top) * w)), Math.min(h - 1, Math.floor(flip * h)), 1, 1, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      out.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    } catch {
      // a texture that can't be read (no canvas): the default, dark
    }
    return out;
  }

  /** Which way she faces in the body's own space: from her heel to her toe in the bind pose, flattened. */
  forward(body: THREE.SkinnedMesh): THREE.Vector3 {
    const { bones, boneInverses } = body.skeleton;
    const at = (name: string): THREE.Vector3 | null => {
      const i = bones.findIndex((b) => b.name === name);
      return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert());
    };
    const foot = at('LeftFoot');
    const toe = at('LeftToeBase') ?? at('LeftToe_End');
    const up = this.uniforms.uGirlUp.value;
    const fwd = foot && toe ? toe.sub(foot) : new THREE.Vector3(0, 0, 1);
    fwd.addScaledVector(up, -fwd.dot(up));
    return fwd.lengthSq() > 1e-8 ? fwd.normalize() : new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
  }

  /**
   * Called as her clothes have been fitted, in her rest pose: gives each garment its body-space position per vertex (a skinned one already
   * has it; a welly hangs from a bone, so its own is carried across) and the mud shader. A garment kept from her last fitting whose points
   * haven't moved is left as it is (#1642: every piece she had on was done again, its shader asked for afresh, at every change).
   */
  dressed(): void {
    const body = this.body;
    if (!this.ok || !body) return; // (an ok one has her body)
    const toBody = new THREE.Matrix4();
    this.rig.root.updateMatrixWorld(true);
    toBody.copy(body.matrixWorld).invert();
    for (const part of this.rig.outfitParts ?? []) this.dressPart(part, toBody);
  }

  /** One garment as dressed() does it: its body-space positions and the mud shader, unless it has them for its points as they are. */
  dressPart(part: THREE.Object3D, toBody: THREE.Matrix4 | null = null): void {
    if (!this.ok) return;
    const kind = mudKindOfPart(part.name, part instanceof THREE.SkinnedMesh);
    if (!kind || !(part instanceof THREE.Mesh)) return;
    const material = part.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    const pos = part.geometry.attributes.position;
    const stamp = `${part.geometry.uuid} ${pos.version}`;
    if (part.userData.girlMudFrom === stamp && part.geometry.attributes.girlPos && material.userData.girlMud) return;
    if (!(part instanceof THREE.SkinnedMesh) && !toBody) return; // hung from a bone: done at the fitting, where she stands at rest
    part.userData.girlMudFrom = stamp;
    if (part instanceof THREE.SkinnedMesh) {
      // A garment kept from her last fitting (outfit.js, #872) has its own already: brought up to date in place, its marks where they were.
      const had = part.geometry.attributes.girlPos;
      if (had?.count === pos.count) {
        had.array.set(pos.array);
        had.needsUpdate = true;
      } else part.geometry.setAttribute('girlPos', pos.clone());
      if (kind === 'glove') markHands(part);
    } else if (toBody) { // (always: one hung from a bone with no fitting's frame went back above)
      const m = toBody.clone().multiply(part.matrixWorld);
      const out = new THREE.Float32BufferAttribute(pos.count * 3, 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        out.setXYZ(i, v.x, v.y, v.z);
      }
      part.geometry.setAttribute('girlPos', out);
    }
    if (!material.userData.girlMud) {
      patch(material, this.uniforms, kind);
      material.needsUpdate = true;
    }
  }

  /** `state` 0..1 each; `p` how the back and the wellies take it; `soaked` the rain on her (npc/soaking.ts). */
  update(state: GirlMudState, p?: { backBias: number, wellyBoost: number } | null, soaked?: { soak: number, hair: number } | null): void {
    const body = this.body;
    if (!this.ok || !body) return; // (an ok one has her body)
    this.uniforms.uGirlMud.value = state.mud;
    this.uniforms.uGirlDust.value = state.dust;
    this.uniforms.uGirlGrease.value = state.grease ?? 0;
    this.uniforms.uGirlHands.value = state.hands ?? 0;
    this.uniforms.uGirlSmear.value = state.smear ?? 0;
    if ((state.hands ?? 0) > 0) markHands(body); // her body's geometry rebuilt since (a repaint): its hands marked afresh
    this.uniforms.uGirlWet.value = state.wet;
    this.uniforms.uGirlSoak.value = soaked?.soak ?? 0;
    this.uniforms.uGirlHair.value = soaked?.hair ?? 0;
    if (p) {
      this.uniforms.uGirlBack.value = p.backBias;
      this.uniforms.uGirlBoots.value = p.wellyBoost;
    }
  }

  /** `c` the colour in her face (npc/complexion.ts), 0..1 each. */
  complexion(c: { flush: number, pale: number, warm: number, freckles: number }): void {
    if (!this.ok) return;
    this.uniforms.uGirlFlush.value = c.flush;
    this.uniforms.uGirlPale.value = c.pale;
    this.uniforms.uGirlWarm.value = c.warm;
    this.uniforms.uGirlFreckles.value = c.freckles;
  }
}
