import * as THREE from 'three';

// The look of the long bottoms' cloth (#183), on the garment shorts.js builds: a shader patch that runs before the mud's (effects/girlMud.ts,
// which keeps it). Jeans are mid-blue twill, faded on the fronts of her thighs and her knees; leggings black with a slight sheen; joggers
// grey marl, with a ribbed cuff gathered at the ankle. All of them crease across the front of her knee and deeper behind it, the creases
// always faintly there and deepening as she bends her knee (`trackBend`, each frame before the garment is drawn).
// docs/decisions/girls.md, "Bottoms for the weather (#183, was TODO 292)".

/** A long bottoms' cloth: how rough, faded, twilled, marled and creased it is, and its seam and grease if it has them. */
export interface BottomLook { roughness: number, fade: number, twill: number, marl: number, crease: number, seam?: number, grease?: number }

/** What bottomsMaterial takes besides the material: each point's place on her legs, and the cut's numbers. */
export interface BottomsOptions {
  legs: number[][], metre?: number, uHem?: number, cuffU?: number, tuckU?: number, flyX?: number | null, metal?: number[] | null,
}

/** The creases' uniform, which trackBend keeps up to date. */
export interface BendUniforms { uBend: { value: THREE.Vector2 } }

/** What the creases read of her rig: her leg bones by name. */
export interface LegsRig { bones: Partial<Record<string, THREE.Object3D>> }

export const BOTTOM_LOOKS: Record<string, BottomLook> = {
  jeans: { roughness: 0.9, fade: 0.6, twill: 0.09, marl: 0, crease: 0.6, seam: 0.3 },
  leggings: { roughness: 0.62, fade: 0, twill: 0, marl: 0, crease: 0.35 },
  joggers: { roughness: 0.95, fade: 0, twill: 0, marl: 0.12, crease: 0.45, seam: 0.15 },
  shorts: { roughness: 0.88, fade: 0, twill: 0, marl: 0, crease: 0 },
  // A boiler suit's legs (#185): drill with a faint twill, a seam down the outside, and oil and grease worst on the knees and the fronts
  // of the thighs, where hands get wiped.
  boiler: { roughness: 0.86, fade: 0, twill: 0.05, marl: 0, crease: 0.5, seam: 0.2, grease: 1 },
  // Dungarees (#870): the jeans' denim, worn in paler at the knees and faded on the thighs; their buttons and clasps metal (`metal`).
  dungarees: { roughness: 0.9, fade: 0.75, twill: 0.09, marl: 0, crease: 0.6, seam: 0.3 },
};

const glsl = /* glsl */ `
  float bkHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float bkNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(bkHash(i), bkHash(i + vec3(1, 0, 0)), f.x), mix(bkHash(i + vec3(0, 1, 0)), bkHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(bkHash(i + vec3(0, 0, 1)), bkHash(i + vec3(1, 0, 1)), f.x), mix(bkHash(i + vec3(0, 1, 1)), bkHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

/** Oil and grease ground into the cloth (a boiler suit's legs), `amount` 0..1. */
const oilGlsl = (amount: number): string => /* glsl */ `
        // Oil and grease (a boiler suit's, #185): black-brown and a little shiny, in blots over the knees where she kneels, and streaks down the
        // fronts of her thighs where hands are wiped, a few spots anywhere else. Ground in, so never washed out.
        float bKnee = exp(-pow((bu - 1.0) / 0.12, 2.0)) * smoothstep(-0.2, 0.4, bFace);
        float bWipe = exp(-pow((bu - 0.42) / 0.2, 2.0)) * smoothstep(0.1, 0.6, bFace);
        float bStreak = bkNoise(vec3(vClothPos.x * 70.0, vClothPos.y * 9.0, vClothPos.z * 70.0));
        float bBlot = bkNoise(vClothPos * 26.0) * 0.6 + bkNoise(vClothPos * 75.0) * 0.4;
        // Hard-edged, as grease is: soft edges read as a blur.
        float bOil = max(bKnee * smoothstep(0.46, 0.5, bBlot + 0.15), bWipe * smoothstep(0.62, 0.66, bStreak * 0.7 + bBlot * 0.4));
        bOil = max(bOil, step(0.9, bkNoise(vClothPos * 140.0)) * 0.6);
        // The knees worn and scrubbed paler round the grease, the grease itself black-brown.
        diffuseColor.rgb *= 1.0 + ${amount.toFixed(3)} * 0.35 * bKnee * smoothstep(0.2, 0.5, bBlot + 0.1);
        diffuseColor.rgb *= 1.0 - clamp(bOil, 0.0, 1.0) * ${amount.toFixed(3)} * 0.78; // darkened, not a colour of its own, which read pale on navy`;

/** A boiler suit's fly: a stitched flap down the front middle above the crotch (`x` her middle, in vClothPos's metres), with two press studs. */
const flyGlsl = (x: number): string => /* glsl */ `
        float bFlyX = vClothPos.x - ${x.toFixed(5)};
        float bFly = step(bu, 0.04) * smoothstep(0.2, 0.5, bFace) * (1.0 - smoothstep(0.012, 0.015, abs(bFlyX + 0.004)));
        float bFlyEdge = bFly * smoothstep(0.009, 0.012, abs(bFlyX + 0.004));
        float bStud = bFly * (1.0 - smoothstep(0.0035, 0.0048, length(vec2(bFlyX + 0.004, (fract(vClothPos.y / 0.055) - 0.5) * 0.055))));
        diffuseColor.rgb *= 1.0 - bFlyEdge * 0.45;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.06, 0.065), bStud);`;

/**
 * Gives a long bottoms' material its cloth and creases. `legs` is buildShorts' per point [u, facing, side, around]; `metre` the mesh's
 * own units in a metre (the model is scaled); `uHem` the hem's u (for the joggers' cuff); `tuckU` where it is drawn in at the welly's top, 0 untucked. Returns the uniforms, for trackBend.
 */
export function bottomsMaterial(
  material: THREE.MeshStandardMaterial, geometry: THREE.BufferGeometry, kind: string,
  { legs, metre = 1, uHem = 2, cuffU = 0, tuckU = 0, flyX = null, metal = null }: BottomsOptions,
): BendUniforms {
  const look = BOTTOM_LOOKS[kind] ?? BOTTOM_LOOKS.shorts;
  material.roughness = look.roughness;
  geometry.setAttribute('legAt', new THREE.Float32BufferAttribute(legs.flat(), 4));
  // Metal laid on the cloth in the same mesh (the dungarees' buttons and clasps, #870): its own colour, none of the cloth's pattern, and shiny.
  if (metal) geometry.setAttribute('metalAt', new THREE.Float32BufferAttribute(metal, 1));
  const m = !!metal;
  const uniforms = { uBend: { value: new THREE.Vector2(0, 0) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `attribute vec4 legAt;\nvarying vec4 vLegAt;\nvarying vec3 vClothPos;\n${m ? 'attribute float metalAt;\nvarying float vMetalAt;\n' : ''}void main() {`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vLegAt = legAt;\n  vClothPos = position * ${(1 / metre).toFixed(6)};${m ? '\n  vMetalAt = metalAt;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec2 uBend;\nvarying vec4 vLegAt;\nvarying vec3 vClothPos;\n${m ? 'varying float vMetalAt;\n' : ''}${glsl}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${m ? 'vec3 bBase = diffuseColor.rgb;' : ''}
        float bu = vLegAt.x;
        float bFace = vLegAt.y;
        float bAround = vLegAt.w;
        // Faded on the fronts of her thighs and over her knees, where denim wears pale.
        float bFade = smoothstep(0.15, 0.75, bFace) * max(exp(-pow((bu - 0.5) / 0.22, 2.0)) * 0.75, exp(-pow((bu - 1.02) / 0.1, 2.0)));
        bFade *= 0.8 + 0.4 * bkHash(floor(vClothPos * 160.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.5, 1.55, 1.45) + vec3(0.04, 0.05, 0.06), bFade * ${look.fade.toFixed(3)});
        // Twill: fine diagonal ribs, faded out as they shrink under a pixel so they don't shimmer.
        float bTw = sin((vClothPos.x + vClothPos.y + vClothPos.z) * 1500.0);
        float bTwFar = 1.0 - smoothstep(0.3, 0.8, length(fwidth(vClothPos * 1500.0)) / 6.2832);
        diffuseColor.rgb *= 1.0 + bTw * ${look.twill.toFixed(3)} * bTwFar;
        // Grey marl: light and dark fibres mixed, soft flecks a millimetre or so across and longer down the leg, two sizes over each other, faded
        // out as they shrink under a pixel.
        vec3 bMp = vClothPos * vec3(900.0, 260.0, 900.0);
        float bMarl = (bkNoise(bMp) - 0.5) * 0.7 + (bkNoise(bMp * 0.31 + 11.0) - 0.5) * 0.5;
        vec3 bMw = fwidth(bMp);
        float bMarlFar = 1.0 - smoothstep(0.6, 1.6, max(max(bMw.x, bMw.y), bMw.z));
        diffuseColor.rgb *= 1.0 + bMarl * ${(look.marl * 2).toFixed(3)} * bMarlFar;
        // A ribbed cuff gathered at the ankle: ribs down the leg, darker in the gathers.
        float bCuff = ${cuffU > 0 ? `smoothstep(${(uHem - cuffU - 0.01).toFixed(3)}, ${(uHem - cuffU + 0.01).toFixed(3)}, bu)` : '0.0'};
        diffuseColor.rgb *= 1.0 - bCuff * 0.18 * (0.5 + 0.5 * sin(bAround * 40.0));
        // Puckered just above the cuff where it gathers the leg in.
        float bGather = ${cuffU > 0 ? `exp(-pow((bu - ${(uHem - cuffU - 0.04).toFixed(3)}) / 0.035, 2.0))` : '0.0'};
        diffuseColor.rgb *= 1.0 - bGather * 0.22 * smoothstep(0.3, 1.0, sin(bAround * 9.0 + sin(bu * 60.0)));
        // The seam down the outside of her leg (around 0), a dark line with a paler stitched edge.
        float bSeamAt = abs(bAround) + smoothstep(1.35, 1.5, bu); // faded out down her shin, where the angle round her leg kinked it
        diffuseColor.rgb *= 1.0 - ${(look.seam ?? 0).toFixed(3)} * (1.0 - smoothstep(0.035, 0.06, bSeamAt)) * step(0.15, bu);
        diffuseColor.rgb *= 1.0 + ${((look.seam ?? 0) * 0.6).toFixed(3)} * smoothstep(0.06, 0.08, bSeamAt) * (1.0 - smoothstep(0.09, 0.11, bSeamAt)) * step(0.15, bu);
        // Tucked into her wellies, the cloth gathers in folds round her shin just above the welly's top.
        float bStack = ${tuckU > 0 ? `exp(-pow((bu - ${(tuckU - 0.07).toFixed(3)}) / 0.06, 2.0))` : '0.0'};
        diffuseColor.rgb *= 1.0 - bStack * 0.3 * pow(0.5 + 0.5 * sin(bu * 160.0 + sin(bAround * 4.0) * 2.0), 3.0);
${look.grease ? oilGlsl(look.grease) : ''}
${flyX != null ? flyGlsl(flyX) : ''}
        // Creases at her knee: a few across its front and more, deeper, behind it, wavering round her leg; always a little there, deeper
        // the more she bends.
        float bBend = vLegAt.z > 0.0 ? uBend.x : uBend.y;
        float bFront = exp(-pow((bu - 1.0) / 0.09, 2.0)) * smoothstep(-0.1, 0.5, bFace);
        float bBack = exp(-pow((bu - 1.03) / 0.13, 2.0)) * smoothstep(0.1, -0.5, bFace);
        float bWave = bu * 95.0 + sin(vClothPos.x * 70.0 + vClothPos.z * 45.0 + bu * 20.0) * 1.6;
        float bLines = pow(0.5 + 0.5 * sin(bWave), 5.0);
        float bDepth = (bFront * 0.55 + bBack) * (0.3 + 0.7 * bBend) * ${look.crease.toFixed(3)};
        diffuseColor.rgb *= 1.0 - bLines * bDepth * 0.7;
        diffuseColor.rgb *= 1.0 + (1.0 - bLines) * bDepth * 0.08;
        ${m ? 'diffuseColor.rgb = mix(diffuseColor.rgb, bBase, vMetalAt);' : ''}`,
      );
    if (m) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, vMetalAt);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, vMetalAt);');
    }
  };
  material.customProgramCacheKey = () => `bottoms-${kind}-${uHem.toFixed(3)}-${cuffU}-${tuckU}-${flyX?.toFixed(5) ?? null}-${m}`; // the fly as flyGlsl writes it: in full it differed by a hair as she turned, a new program each time (#1950)
  return uniforms;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

/** How far a knee is bent, 0 straight to 1 at a right angle and past: from her hip, knee and ankle as they are now. */
function kneeBend(rig: LegsRig, side: string): number {
  const hip = rig.bones[`${side}UpLeg`];
  const knee = rig.bones[`${side}Leg`];
  const foot = rig.bones[`${side}Foot`];
  if (!hip || !knee || !foot) return 0;
  hip.getWorldPosition(a);
  knee.getWorldPosition(b);
  foot.getWorldPosition(c);
  const up = a.sub(b).normalize();
  const down = c.sub(b).normalize();
  const angle = Math.PI - Math.acos(THREE.MathUtils.clamp(up.dot(down), -1, 1)); // 0 straight
  return THREE.MathUtils.clamp(angle / (Math.PI / 2), 0, 1);
}

/** Keeps the creases' bend up to date: worked out just before the garment is drawn, so it costs nothing when she's out of sight. */
export function trackBend(mesh: THREE.Object3D, rig: LegsRig, uniforms: BendUniforms): void {
  mesh.onBeforeRender = () => uniforms.uBend.value.set(kneeBend(rig, 'Left'), kneeBend(rig, 'Right'));
}
