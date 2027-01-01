// The detail layer laid over ground painted into the ground's texture (#1447, #1471): the stone tracks' hardcore (kits/stone.ts) and the drive's
// tarmac (kits/roads.ts) are each this material over a texture of their kit's, so neither draws its own copy (the rule of two, .claude/rules/looks.md).

import * as THREE from 'three';
import type { Kit } from './catalogue.ts';

/**
 * Snow lying on the farm, 0 to 1, as the ground has it (world.ts sets it with the terrain's): a detail layer fades under it, so the snow on a stone
 * track or the drive is the ground's own, smooth white.
 */
export const DETAIL_SNOW = { value: 0 };

/** How a layer is drawn over the ground: `2 x what it draws x the ground`, so a half leaves it as it was, and with no depth of its own. */
const OVER_GROUND = {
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
} as const;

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
    ...OVER_GROUND,
  });
  // Its texture where a tool that reads a material's `map` looks for it (the bare-block check, the cost): a shader material's own defines only
  // name it, and this shader samples its `map` uniform, so it draws the same.
  return Object.assign(material, { map });
}

/** The size of a heap page (m), for its 1,024 pixels: 427 to the metre, so a 5 mm stone is two of them. */
export const HEAP_PAGE = { metres: 2.4, pixels: 1024 };
/** And of the turf's, 512 at the same scale. */
export const TURF_PAGE = { metres: 1.2, pixels: 512 };

/** How far past a heap's foot its last stones are spilt (m). */
export const HEAP_SPILL = 0.1;

/** The most grassed patches a heap has (pitGrowth.ts `heapPatches`). */
export const HEAP_PATCHES = 5;

/** The pages a heap's layer is drawn from (heapStone.ts): its gravel and its sand, `HEAP_PAGE` m a tile, and the turf on either, `TURF_PAGE` m. */
export interface HeapPages { gravel: THREE.Texture; sand: THREE.Texture; turf: THREE.Texture }

/**
 * The detail layer over a heap of stone painted into the ground (#1595), laid on a `groundPatch`. Like the strips' it only scales the ground's own paint.
 * Each point has a `heap` (where it is from the heap's middle in x and z, the heap's radius, and how much longer its slope is than it is seen from above)
 * and a `cover` (1 for sand and 0 for gravel; the heap's place in `patches`, from 0; and 1, or 0 where nothing is drawn). `patches` are the heaps' grassed patches,
 * `HEAP_PATCHES` to each heap in turn, each its middle from the heap's and its radius (m), or a radius of 0 for none. The page is laid down the slope in six sectors round the heap, each at its own place in it, so it isn't stretched
 * and doesn't repeat in an eyeful, and where two meet the higher stone is the one drawn. The paint says softly where grass and the tide are; the shader takes that
 * softness back out and puts a ragged edge a pixel sharp in its place, moss reaching out of it between the stones. It is gone under any snow that lies.
 */
export function heapLayerMaterial({ gravel, sand, turf }: HeapPages, patches: readonly THREE.Vector3[], { near = 35, far = 80 }: { near?: number, far?: number } = {}): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    name: 'heapLayer',
    uniforms: { map: { value: gravel }, sandMap: { value: sand }, turfMap: { value: turf }, patches: { value: patches }, uSnow: DETAIL_SNOW, uNear: { value: near }, uFar: { value: far } },
    vertexShader: `attribute vec4 heap;
      attribute vec3 cover;
      varying vec4 vHeap;
      varying vec3 vCover;
      varying float vDist;
      void main() {
        vHeap = heap;
        vCover = cover;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D map;
      uniform sampler2D sandMap;
      uniform sampler2D turfMap;
      uniform vec3 patches[${patches.length}];
      uniform float uSnow;
      uniform float uNear;
      uniform float uFar;
      varying vec4 vHeap;
      varying vec3 vCover;
      varying float vDist;
      const float SECTORS = 6.0;
      const float TURN = 6.2831853;
      const vec3 GREY = vec3(1.0 / 2.2);
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float lump(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      /** The page in sector k of the heap, down its slope, as how much lighter or darker than the page's mean it is. */
      vec3 page(float k, vec2 l, vec2 lx, vec2 ly, bool sandy) {
        float s = mod(k, SECTORS);
        float a = (s + 0.5) / SECTORS * TURN;
        vec2 down = vec2(cos(a), sin(a));
        mat2 lay = mat2(-down.y, -down.x * vHeap.w, down.x, -down.y * vHeap.w) / ${HEAP_PAGE.metres.toFixed(2)};
        vec2 at = lay * l + vec2(hash(vec2(s, vCover.y + 1.0)), hash(vec2(vCover.y + 8.0, s)));
        vec3 t;
        vec3 mean;
        if (sandy) { t = textureGrad(sandMap, at, lay * lx, lay * ly).rgb; mean = textureLod(sandMap, vec2(0.5), 12.0).rgb; }
        else { t = textureGrad(map, at, lay * lx, lay * ly).rgb; mean = textureLod(map, vec2(0.5), 12.0).rgb; }
        return pow(t, GREY) / max(pow(mean, GREY), vec3(0.02));
      }
      void main() {
        vec2 l = vHeap.xy;
        vec2 lx = dFdx(l);
        vec2 ly = dFdy(l);
        vec2 w = l + (vCover.y + 1.0) * 17.3;
        bool sandy = vCover.x > 0.5;
        float shown = (1.0 - smoothstep(uNear, uFar, vDist)) * vCover.z * (1.0 - smoothstep(0.02, 0.2, uSnow));
        if (shown <= 0.0) discard;
        float away = length(l);
        float broad = lump(w * 1.3) * 0.6 + lump(w * 4.1) * 0.4 - 0.5;
        float fine = lump(w * 13.0) - 0.5;
        // The stone, from this sector's place in the page and, by its edge, the next one's: the higher of the two stones.
        float turn = (atan(l.y, l.x) / TURN + 1.0) * SECTORS + broad * 0.4;
        float k = floor(turn);
        float f = turn - k;
        vec3 lift = page(k, l, lx, ly, sandy);
        float edge = min(f, 1.0 - f) * away * TURN / SECTORS;
        if (edge < 0.05) {
          vec3 next = page(f < 0.5 ? k - 1.0 : k + 1.0, l, lx, ly, sandy);
          lift = mix(next, lift, clamp(0.5 + edge * 10.0 + (lift.g - next.g) * 1.5 * (1.0 - edge * 20.0), 0.0, 1.0));
        }
        float high = lift.g - 1.0;
        // A stone narrower than a pixel, far off or seen along the slope, is not a bright point: what each lifts goes down to the page's mean as they shrink.
        float small = smoothstep(0.4, 3.0, max(length(lx), length(ly)) * ${(HEAP_PAGE.pixels / HEAP_PAGE.metres).toFixed(1)});
        lift = clamp(mix(lift, vec3(1.0), small * (sandy ? 0.35 : 0.7)), 0.3, mix(1.65, 1.15, small));
        // The crust: silt and lichen have bound the stones grey-brown, all but where the face has run since and is clean.
        float crust = smoothstep(-0.03, 0.03, lump(w * 0.85 + 5.0) * 0.7 + lump(w * 3.1) * 0.3 - 0.44 + fine * 0.12 - high * 0.08);
        lift = mix(lift * (sandy ? vec3(1.09, 1.09, 1.11) : vec3(1.07, 1.045, 1.0)), mix(vec3(1.0), lift, sandy ? 0.8 : 0.66) * vec3(1.02, 1.01, 0.97), crust); // about as light between them as the paint alone
        // The grass: what the paint has of it, softly (groundTexture.ts paintQuarry), and what there is, to the pixel.
        float up = vHeap.z - away;
        float from = 9.0; // how far it is from the nearest patch's middle, in that patch's radii
        int first = int(vCover.y + 0.5) * ${HEAP_PATCHES};
        for (int i = first; i < first + ${HEAP_PATCHES}; i++) if (patches[i].z > 0.0) from = min(from, distance(l, patches[i].xy) / patches[i].z);
        float soft = (1.0 - smoothstep(0.5, 0.85, from)) * 0.95 * smoothstep(0.1, 0.5, up);
        vec3 sod = pow(textureGrad(turfMap, w / ${TURF_PAGE.metres.toFixed(2)}, lx / ${TURF_PAGE.metres.toFixed(2)}, ly / ${TURF_PAGE.metres.toFixed(2)}).rgb, GREY) / pow(textureLod(turfMap, vec2(0.5), 12.0).rgb, GREY);
        float into = (0.93 - from) * vHeap.z * 0.33 + broad * 0.45 + fine * 0.14 - high * 0.05 + (sod.g - 1.0) * (sandy ? 0.3 : 0.14); // blades reach out over the stones
        float grass = smoothstep(-0.012, 0.012, into);
        float moss = (1.0 - grass) * smoothstep(0.02, 0.14, -high - 0.12 + into * 0.9) * step(-0.5, into);
        vec3 bare = sandy ? vec3(157.0, 143.0, 106.0) : vec3(117.0, 114.0, 100.0);
        vec3 green = vec3(90.0, 114.0, 50.0);
        vec3 old = vec3(94.0, 103.0, 56.0); // short, dry and grazed by rabbits: duller than the paint's
        lift = mix(lift, clamp(sod, 0.3, 1.9), grass) * mix(bare, old, max(grass, moss * 0.85)) / mix(bare, green, soft * mix(0.35, 1.0, grass)); // not all of it outside the grass: what the dabs blurred would come out pink
        // The tide: silt washed down the heap and stained dark, filling between the stones up to a wandering line, darkest along it.
        float line = (sandy ? 0.17 : 0.2) + (lump(w * 0.7 + 3.0) - 0.5) * 0.5 + broad * 0.16 + fine * 0.08 - high * (sandy ? 0.16 : 0.06) - up;
        float tide = smoothstep(-0.05, sandy ? 0.1 : 0.08, line) * (1.0 - 0.6 * grass);
        lift = mix(lift, mix(vec3(1.0), lift, sandy ? 0.55 : 0.75) * (sandy ? vec3(0.86, 0.845, 0.79) : vec3(0.79, 0.775, 0.71)) * (1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.09, line))), tide);
        // The foot: it thins out stone by stone, the last of them a hand past it, none further.
        // A sand heap's is a feather edge, grain by grain.
        float foot = smoothstep(0.0, sandy ? 0.16 : 0.05, up + 0.03 + fine * 0.1 + clamp(high, -0.5, 0.5) * (sandy ? 0.5 : 0.14)) * smoothstep(-${HEAP_SPILL.toFixed(2)}, -0.05, up);
        gl_FragColor = vec4(mix(vec3(1.0), lift, foot * shown) * 0.5, 1.0);
      }`,
    ...OVER_GROUND,
  });
  return Object.assign(material, { map: gravel });
}

/** What the detail layer's kit holds (#1471, catalogue.ts). */
export const KIT: Kit = {
  name: 'Detail layer',
  about: 'The layer that sharpens ground painted into the ground\'s texture, by lightening and darkening its paint',
  pieces: [],
  noPieces: 'A look over the ground, not a thing: the stone kit\'s hardcore and the roads kit\'s drive tarmac show it',
  helpers: { detailLayerMaterial: 'The detail layer\'s material over a kit\'s texture, laid on a strip from groundDetail.ts', heapLayerMaterial: 'The layer over a painted heap of gravel or sand: its stones, crust, turf and tide line, laid on a patch from groundDetail.ts' },
};
