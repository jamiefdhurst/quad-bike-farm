// The farm's water as it is drawn (#563): the river, the brook, the pasture's stream and the ponds are all this one surface. Green-brown and clear where it is
// shallow, so the bed shows through, darker as it deepens, a pale line where it meets the bank, ripples lying across the flow, and the sky in it: hardly any
// looking down, most of it looking across. What moves it (the drift, the rain on it) is shared, as the reeds' frost is.

import * as THREE from 'three';
import type { Kit } from './catalogue.ts';

/**
 * The order the see-through layers at the water are drawn in, one over the next. Left to three.js they sort by how far off their middles are, so a turn of the
 * head swapped the crossing's gravel with the water over it, and the gravel flashed on top of the river (#563). No two that overlap share a place, and
 * all are under 1, where the tyre tracks and the spray are, and 2, where the smoke and the breath are.
 */
export const WATER_ORDER = { gravel: -3, bars: -2, onBed: -1, water: 0, foam: 0.5, ice: 0.75 } as const;

/** The water's own colour: a lowland river over gravel, green-brown. */
export const WATER_COLOUR = 0x565a38;

/** What moves every water: seconds gone, metres the river has run, the rain falling on it (0 to 1) and metres it has risen after rain. The world sets them. */
export const WATER_MOVES = { uWaterTime: { value: 0 }, uWaterRun: { value: 0 }, uWaterRain: { value: 0 }, uWaterRise: { value: 0 } };
/** The sky it mirrors: its colour at the horizon and overhead, as the dome is drawn now. */
const WATER_SKY = { uSkyLow: { value: new THREE.Color(0xb9c6cf) }, uSkyHigh: { value: new THREE.Color(0x93a7b8) } };

/** The sky's colours and how much cloud there is, as the dome has them (sky.ts). */
export interface SkyColours { horizonColor: { value: THREE.Color }, zenithColor: { value: THREE.Color }, cloudColor: { value: THREE.Color }, cloudShadowColor: { value: THREE.Color }, cover: { value: number } }
const cloud = new THREE.Color();
/**
 * Gives the water the sky as it is now. The world's baked reflections are made once a weather and only dimmed since, for paint and puddles: in the rain they left
 * the river blacker than its banks under a pale sky, and at night brighter than the sky (#563).
 */
export function mirrorSky(sky: SkyColours): void {
  WATER_SKY.uSkyLow.value.copy(sky.horizonColor.value);
  cloud.copy(sky.cloudShadowColor.value).lerp(sky.cloudColor.value, 0.6);
  WATER_SKY.uSkyHigh.value.copy(sky.zenithColor.value).lerp(cloud, sky.cover.value * 0.8);
}

const RIPPLE_SIZE = 128;
let ripples: THREE.DataTexture | null = null;
/** The ripples' slopes, one tile, made once: waves of all directions on whole turns of the tile, so it meets itself; the red across its width, the green up it. */
function rippleTexture(): THREE.DataTexture {
  if (ripples) return ripples;
  const n = RIPPLE_SIZE;
  const waves = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.399963; // the golden angle, so no two run alike
    const k = 2 + i * 0.55;
    const [u, v] = [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k) || 1];
    return { u, v, by: 1 / (1 + 0.12 * k), at: i * 1.7 };
  });
  const all = Math.hypot(...waves.map((w) => w.by)) * 1.5;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let [sx, sy] = [0, 0];
      for (const w of waves) {
        const s = Math.cos(((w.u * x + w.v * y) / n) * Math.PI * 2 + w.at) * w.by;
        const long = Math.hypot(w.u, w.v);
        sx += (s * w.u) / long;
        sy += (s * w.v) / long;
      }
      const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(127.5 + (v / all) * 127.5)));
      data.set([byte(sx), byte(sy), 255, 255], (y * n + x) * 4);
    }
  }
  ripples = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.magFilter = THREE.LinearFilter;
  ripples.minFilter = THREE.LinearMipmapLinearFilter;
  ripples.generateMipmaps = true;
  ripples.anisotropy = 4;
  ripples.needsUpdate = true;
  return ripples;
}

/**
 * The water's material. Its geometry carries `water` at each point: how far across it is from the middle (m), how far out the north and the south edges are, and
 * how deep it is (`waterPoint`). `map` is the flow's streaks and `shaded` whether its colours carry a shade and how much shows; a pond has neither, and lies still.
 */
export function waterMaterial({ map = null, shaded = false, still = false }: { map?: THREE.Texture | null, shaded?: boolean, still?: boolean } = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: WATER_COLOUR, map, roughness: 0.1, transparent: true, opacity: 0.92, depthWrite: false, vertexColors: shaded });
  // How much of the sky it shows is the material's own `envMapIntensity`, which the ice turns down in a frost (waterIceView.ts).
  const mirror = { get value(): number { return material.envMapIntensity; } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, WATER_MOVES, WATER_SKY, { uMirror: mirror, uRipples: { value: rippleTexture() }, uStill: { value: still ? 1 : 0 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 water;\nvarying vec4 vWater;\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWater = water;\n  vAlong = position.x;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uRipples;
        uniform float uWaterTime;
        uniform float uWaterRun;
        uniform float uWaterRain;
        uniform float uWaterRise;
        uniform float uStill;
        uniform float uMirror;
        uniform vec3 uSkyLow;
        uniform vec3 uSkyHigh;
        varying vec4 vWater;
        varying float vAlong;
        float waterRim;`)
      .replace('#include <color_fragment>', `
        float waterShade = 1.0;
        float waterShows = 1.0;
        #ifdef USE_COLOR_ALPHA
          waterShade = vColor.r;
          waterShows = vColor.a;
        #endif
        // Two sheets of ripples, one over the other, their crests across the flow, run down it at their own speeds; on a pond the wind only stirs them.
        vec2 flowAt = vec2(vAlong, vWater.x);
        float run = mix(uWaterRun, uWaterTime * 0.06, uStill);
        vec2 drawnOut = mix(vec2(0.52, 0.3), vec2(0.4, 0.44), uStill);
        vec2 slopes = (texture2D(uRipples, flowAt * drawnOut - vec2(run * 0.52, 0.0)).rg - 0.5)
          + (texture2D(uRipples, flowAt.yx * drawnOut.yx * 1.9 + vec2(0.37, run * -0.8)).gr - 0.5) * 0.7;
        // And the small ones on them, that only show close to: the wind's, or the drops' in the rain.
        vec2 small = texture2D(uRipples, flowAt * vec2(2.3, 1.5) + vec2(run * -2.0 + uWaterTime * 0.05, uWaterTime * 0.09)).rg - 0.5;
        float broken = smoothstep(1.02, 1.4, waterShade); // over a riffle
        float edgeIn = min(vWater.x + vWater.y, vWater.z - vWater.x); // m in from the nearer edge
        waterShows *= mix(1.0, smoothstep(0.0, 0.35, edgeIn + slopes.x * 0.2), uStill); // a pond thins out to nothing at its rim, and not along the fan's straight sides
        float deep = 1.0 - exp(-mix(3.0, 9.0, uStill) * (max(vWater.w, 0.0) + uWaterRise) * smoothstep(0.0, 0.7, edgeIn));
        // Clear amber over the gravel, its own green-brown by half a metre, dark in the pools.
        diffuseColor.rgb *= mix(vec3(1.5, 1.3, 0.95), vec3(0.62, 0.7, 0.66), deep) * mix(1.0, waterShade, 0.5);
        diffuseColor.a *= mix(0.34, 1.0, deep);
        // The pale line where it meets the bank: along a cut bank a hand's breadth out from it, over a bar where it has all but run out, and broken by the ripples.
        float ragged = edgeIn + slopes.x * 0.16;
        waterRim = max(0.12 * smoothstep(0.0, 0.14, ragged) * (1.0 - smoothstep(0.14, 0.4, ragged)) * (1.0 - uStill), 0.6 * smoothstep(0.02, 0.2, waterShows) * (1.0 - smoothstep(0.2, 0.75, waterShows)));
        waterRim *= clamp(0.4 + slopes.x * 1.4 + slopes.y * 1.2, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.52, 0.47), waterRim);
        diffuseColor.a = max(diffuseColor.a, waterRim * 0.9);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 tilt = slopes * mix(mix(0.085, 0.3, broken), 0.04, uStill) + small * (mix(0.13, 0.05, uStill) + uWaterRain * 0.16);
        normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular = vec3(0.0); // the sky is put in below, as it is now')
      .replace('#include <opaque_fragment>', `
        // The sky in it, and the lower you look across the more: it hides the bed then, whatever the depth. A ripple's near side shows the dark of the bank instead.
        vec3 toEye = normalize(vViewPosition);
        float skyIn = 0.02 + 0.98 * pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 4.0);
        float skyUp = (vec4(reflect(-toEye, normal), 0.0) * viewMatrix).y;
        vec3 mirrored = mix(uSkyLow * vec3(0.34, 0.38, 0.32), mix(uSkyLow, uSkyHigh, pow(max(skyUp, 0.0), 0.6)), smoothstep(-0.12, 0.12, skyUp)) * 0.85;
        outgoingLight = mix(outgoingLight, mirrored * uMirror, skyIn);
        diffuseColor.a = mix(diffuseColor.a, 1.0, skyIn) * waterShows;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'water';
  return material;
}

/**
 * The broken water over a riffle, drawn on the water from `map`'s flecks. From far off or low down its flecks run together into a thin haze the sky in the water
 * drowned, where real broken water shows its crests, so the lower it is seen the more of it shows (#563).
 */
export function foamMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, map, roughness: 0.6, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      float low = 1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0);
      diffuseColor.a = min(0.9 * vColor.a + 0.05, diffuseColor.a * (1.0 + 2.2 * smoothstep(0.75, 0.97, low)));`);
  };
  material.customProgramCacheKey = () => 'foam';
  return material;
}

/** The `water` numbers of a point `across` m from the middle, the edges `north` and `south` m out from it, and the water `deep` m there. */
export const waterPoint = (across: number, north: number, south: number, deep: number): [number, number, number, number] => [across, north, south, Math.max(0, deep)];

/** And all of a still fan of water's, its middle first and then its rim, `reach` m out and `deep` m in the middle: nothing at the rim. */
export function fanWater(positions: readonly number[], reach: number, deep: number): THREE.Float32BufferAttribute {
  const out: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [z, edge] = [positions[i + 2], i ? 0 : reach];
    out.push(z, edge - z, 1e4, i ? 0 : deep); // the far edge out of the way, so the nearer is always how far in from the rim it is
  }
  return new THREE.Float32BufferAttribute(out, 4);
}

/** A metre of still water for the samples, with the numbers both materials read: on a plain ball the water was all rim, and nothing of it showed. */
function samplePool(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  const at = geo.getAttribute('position');
  geo.setAttribute('water', fanWater(Array.from(at.array), 0.5, 0.3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(at.count * 4).fill(1), 4));
  return geo;
}

/** What the water kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Water',
  about: 'The one surface the river, the brook, the stream and the ponds are drawn with, and the order what lies under and over it is drawn in',
  helpers: {
    mirrorSky: 'hands the water the sky\'s colours',
    waterPoint: 'the numbers the material reads at a point, for a ribbon\'s builder',
    fanWater: 'those numbers for a pond\'s whole fan, an attribute',
  },
  pieces: [
    { name: 'waterMaterial', about: 'Water: clear and green-brown over a shallow bed, dark where it is deep, pale at its edge, rippled along its flow or still, with the sky in it', takes: '{ map, shaded, still }', sample: () => new THREE.Mesh(samplePool(), waterMaterial({ still: true })) },
    { name: 'foamMaterial', about: 'The broken water of a riffle, from a picture of its flecks: more of it shows the lower it is seen', takes: 'map', sample: () => new THREE.Mesh(samplePool(), foamMaterial(rippleTexture())) },
  ],
};
