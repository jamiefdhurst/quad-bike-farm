// Keeping a tree of cut-out leaves whole from far off (#765), for every tree whose leaves are cut from a picture.

import type * as THREE from 'three';

/**
 * GLSL for how much to raise a leaf picture's alpha by where it is drawn small, a quarter for each time it has been halved (Ben Golus's fix): its smaller
 * copies average the leaves with the clear round them, and a plain cut-out then drops most of the leaf and lets the sky through.
 */
export const LEAF_EASE = `float leafEase(vec2 uv, vec2 size) {
  vec2 leafDx = dFdx(uv * size);
  vec2 leafDy = dFdy(uv * size);
  return 1.0 + 0.25 * max(0.0, 0.5 * log2(max(dot(leafDx, leafDx), dot(leafDy, leafDy))));
}
`;

/** From how far off, in metres, a tree is filled out at all, and from how far off wholly. Nearer, its leaves are big enough to keep themselves, and filled out its sprays were solid slabs. */
const FILLED = [30, 100] as const;

/**
 * Keeps a tree of the plants' atlas as full and as green far off as near, and leaves it alone close up. The clear part of the atlas is black, so what its small
 * copies mix in is taken back out, by the cube root of the alpha: all of it out left the far ash trees lime, and none of it left them nearly black. Chained onto
 * whatever the material does already, and nothing for its bark, which is solid.
 */
export function keepsFullFarOff<T extends THREE.Material>(mat: T): T {
  const prior = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer): void => {
    prior.call(mat, shader, renderer);
    shader.fragmentShader = LEAF_EASE + shader.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 treeLeaf = texture2D(map, vMapUv);
  float filled = smoothstep(${FILLED[0].toFixed(1)}, ${FILLED[1].toFixed(1)}, length(vViewPosition));
  diffuseColor *= vec4(treeLeaf.rgb / pow(max(treeLeaf.a, 0.1), filled / 3.0), treeLeaf.a * mix(1.0, leafEase(vMapUv, vec2(textureSize(map, 0))), filled));
#endif`);
  };
  mat.customProgramCacheKey = (): string => `${key}|fullFarOff`;
  return mat;
}
