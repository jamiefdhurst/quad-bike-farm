// The detail layer laid over ground painted into the ground's texture (#1447, #1471): the stone tracks' hardcore (kits/stone.ts) and the drive's
// tarmac (kits/roads.ts) are each this material over a texture of their kit's, so neither draws its own copy (the rule of two, .claude/rules/looks.md).

import * as THREE from 'three';
import type { Kit } from './catalogue.ts';

/**
 * Snow lying on the farm, 0 to 1, as the ground has it (world.ts sets it with the terrain's): a detail layer fades under it, so the snow on a stone
 * track or the drive is the ground's own, smooth white.
 */
export const DETAIL_SNOW = { value: 0 };

/**
 * A detail layer over ground that is painted into the ground's texture (#1447, #1471): the ground keeps its paint, its light, its puddles, mud, frost
 * and snow, and this brings it up or down by how much lighter or darker each texel of `map` is than the texture's mean (its smallest mipmap), so a
 * track painted at the ground's resolution reads sharp from the seat. It fades out between `near` and `far` m, into the paint alone. It is laid on a
 * strip (groundDetail.ts) whose `uv.x` runs 0 to 1 across it, the sides fading in, the texture `repeat` times across it about its middle, with a
 * `fade` at each point (0 to 1) and a `mark`: a shade it brings the ground to as well (rgb), and the power of `map`'s lift (a: 1 on the strip). A mark
 * laid over the strip, such as a repair's sealed seam, multiplies the ground again on top of it, so its `a` is how much of `map` it leaves showing
 * less 1 (below 0, so the shader knows it): it brings the ground to its own shade with that share of the grain, divided by what the strip under it has
 * already done, so at -1 the old grain cancels at any fade and leaves its own flat shade (#1471; a mark that only darkened showed the old cracks
 * through it, and one whose fade was not the strip's showed them pale).
 */
export function detailLayerMaterial(map: THREE.Texture, { name = 'groundDetail', near = 35, far = 80, repeat = 1, hole = null }: { name?: string, near?: number, far?: number, repeat?: number, hole?: THREE.Vector4 | null } = {}): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    name,
    uniforms: { map: { value: map }, uSnow: DETAIL_SNOW, uNear: { value: near }, uFar: { value: far }, uRepeat: { value: repeat }, uHole: { value: hole ?? new THREE.Vector4(1e6, 1e6, 1e6 + 1, 1e6 + 1) } },
    vertexShader: `attribute float fade;
      attribute vec4 mark;
      varying vec2 vHoleXZ;
      varying float vFade;
      varying vec4 vMark;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vFade = fade;
        vHoleXZ = (modelMatrix * vec4(position, 1.0)).xz;
        vMark = mark;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D map;
      uniform float uSnow;
      uniform float uNear;
      uniform float uFar;
      uniform float uRepeat;
      uniform vec4 uHole;
      varying vec2 vHoleXZ;
      varying float vFade;
      varying vec4 vMark;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        if (vHoleXZ.x > uHole.x && vHoleXZ.x < uHole.z && vHoleXZ.y > uHole.y && vHoleXZ.y < uHole.w) discard; // a hole in the ground (terrainHeight.ts groundHoles)
        // In the screen's own encoding, as the ground it falls on has been written in.
        vec3 texel = pow(texture2D(map, vec2(0.5 + (vUv.x - 0.5) * uRepeat, vUv.y)).rgb, vec3(1.0 / 2.2));
        vec3 mean = pow(textureLod(map, vec2(0.5), 12.0).rgb, vec3(1.0 / 2.2));
        vec3 lift = clamp(texel / max(mean, vec3(0.02)), 0.45, 1.75);
        float side = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
        float amount = (1.0 - smoothstep(uNear, uFar, vDist)) * side * vFade * (1.0 - 0.9 * uSnow);
        vec3 strip = mix(vec3(1.0), lift, amount);
        vec3 f = vMark.a > 0.5 ? strip : mix(vec3(1.0), pow(lift, vec3(vMark.a + 1.0)) * vMark.rgb, amount) / strip;
        gl_FragColor = vec4(f * 0.5, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false,
  });
  // Its texture where a tool that reads a material's `map` looks for it (the bare-block check, the cost): a shader material's own defines only
  // name it, and this shader samples its `map` uniform, so it draws the same.
  return Object.assign(material, { map });
}

/** What the detail layer's kit holds (#1471, catalogue.ts). */
export const KIT: Kit = {
  name: 'Detail layer',
  about: 'The layer that sharpens ground painted into the ground\'s texture, by lightening and darkening its paint',
  pieces: [],
  noPieces: 'A look over the ground, not a thing: the stone kit\'s hardcore and the roads kit\'s drive tarmac show it',
  helpers: { detailLayerMaterial: 'The detail layer\'s material over a kit\'s texture, laid on a strip from groundDetail.ts' },
};
