// The village's window glass (#1517): one page of painted rooms every pane looks into, each at its own, and the shader that sets a room a hand's breadth
// behind the glass and lays the sky and the roofs opposite over it. Every pane shares it, so a window costs no triangle and no call of its own.

import * as THREE from 'three';
import { canvasTexture, paintPixels, worldBox } from './outbuildingProps.ts';

/** The rooms on the page: how many across and up, and a room's size in pixels. */
export const ROOMS = { across: 4, up: 2, w: 256, h: 320 } as const;
export const ROOM_COUNT = ROOMS.across * ROOMS.up;
const SHOWN = 0.78; // how much of a room's picture its window shows seen straight on; the rest comes into sight from the side
const NOT_WIDE = [1, 3, 5]; // the rooms a wide pane doesn't get: two whose nets hang right across, which it would stretch, and the plain one, which looks empty
const WIDE = 1.1; // m: a pane wider than this has more of the far wall in it, not a wider room

type Rgb = [number, number, number];
/** What a pixel of a room is given: x and y in window widths and heights from its middle (the window's own edges at 0.5). */
type Layer = (c: Rgb, x: number, y: number) => void;

const over = (c: Rgb, [r, g, b]: Readonly<Rgb>, a: number, shade = 1): void => {
  c[0] += (r * shade - c[0]) * a;
  c[1] += (g * shade - c[1]) * a;
  c[2] += (b * shade - c[2]) * a;
};
/** 1 inside, 0 outside, over a soft edge about two pixels wide; `d` is how far inside. */
const inside = (d: number): number => Math.max(0, Math.min(1, 0.5 + d * 110));
const noise = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The back of a room: its far wall paler low down where the window's light falls, its side walls and ceiling, and something dark standing against it. */
const room = (wall: Rgb, furniture: number): Layer => (c, x, y) => {
  over(c, wall, 1, 0.74 + 0.8 * Math.max(0, 0.35 - Math.abs(y + 0.02)) - 0.1 * Math.abs(x));
  over(c, [168, 158, 138], inside(0.009 - Math.abs(y - 0.23)) * 0.55); // its picture rail, and the ceiling's edge over it
  const back = inside(0.33 - Math.abs(x)) * inside(0.33 - y);
  over(c, wall, 1 - back, y > 0.33 && y - 0.33 > (Math.abs(x) - 0.33) * 0.9 ? 0.72 : 0.42);
  over(c, [46, 37, 30], Math.max(0, Math.min(1, 0.5 + (furniture - y) * 24)) * Math.max(0, Math.min(1, 0.5 + (0.2 - Math.abs(x - 0.08)) * 24)) * 0.7);
};
/** A picture in its frame on the far wall. */
const picture = (x0: number, y0: number, hue: Rgb): Layer => (c, x, y) => {
  over(c, [104, 84, 50], inside(0.095 - Math.abs(x - x0)) * inside(0.075 - Math.abs(y - y0)));
  over(c, hue, inside(0.075 - Math.abs(x - x0)) * inside(0.057 - Math.abs(y - y0)), y > y0 ? 1.2 : 0.8);
};
/** A curtain on `side` (-1 left, 1 right), `wide` at its head and foot and held back by a band at its waist, printed with `sprig` if it has one. */
const curtain = (side: number, wide: number, cloth: Rgb, sprig: Rgb | null = null): Layer => (c, x, y) => {
  const w = wide * (1 - 0.42 * Math.exp(-(((y + 0.14) / 0.17) ** 2)));
  const in0 = side * x - (0.5 - w);
  const fold = Math.sin(((side * x - 0.5) / w) * 17 + y * 2) * 0.5 + 0.5;
  const a = inside(in0);
  over(c, cloth, a, 0.6 + 0.42 * fold);
  if (sprig) {
    const row = Math.floor(y * 17);
    const along = x * 20 + (row % 2) * 0.5; // every other row half a sprig along
    const d = Math.hypot(along - Math.floor(along) - 0.5, (y * 17 - row - 0.5) * 1.4);
    over(c, sprig, a * Math.max(0, Math.min(1, (0.34 - d) * 5)) * 0.45, 0.7 + 0.3 * fold);
  }
  over(c, cloth, a * inside(0.014 - Math.abs(y + 0.14)), 0.45);
};
/** Net curtain from `top` down, the room showing faintly through it. */
const net = (top: number, a: number): Layer => (c, x, y) => {
  const fold = Math.sin(x * 74 + Math.sin(x * 23) * 2.4) * 0.5 + 0.5;
  const hem = -0.47 + 0.012 * Math.abs(Math.sin(x * 40));
  const m = inside(top - y) * inside(y - hem);
  over(c, [206, 205, 194], m * (a - 0.16 + 0.24 * fold), 0.74 + 0.2 * fold);
  over(c, [214, 212, 202], m * 0.5 * inside(0.02 - Math.abs(y - hem - 0.035)));
  over(c, [150, 128, 74], inside(0.008 - Math.abs(y - top)) * (top < 0.4 ? 1 : 0)); // the café rod
};
/** A roller blind down to `foot`, its batten and its cord's ring below it. */
const blind = (foot: number, cloth: Rgb): Layer => (c, x, y) => {
  over(c, [20, 18, 16], inside(y - foot + 0.05) * inside(0.47 - Math.abs(x)) * 0.45); // its shade on the room
  over(c, cloth, inside(y - foot) * inside(0.475 - Math.abs(x)), 0.86 + 0.1 * (0.5 - y));
  over(c, cloth, inside(0.012 - Math.abs(y - foot - 0.012)) * inside(0.475 - Math.abs(x)), 0.6);
  const r = Math.hypot(x - 0.3, (y - foot + 0.05) * 1.2); // to one side, clear of what a wide pane draws out
  over(c, [196, 186, 160], inside(0.006 - Math.abs(r - 0.022)));
  over(c, [196, 186, 160], inside(0.003 - Math.abs(x - 0.3)) * inside(foot - y) * inside(y - foot + 0.03));
};
/** A lamp on a table in the window, its shade `x0` along. */
const lamp = (x0: number, shade: Rgb): Layer => (c, x, y) => {
  const d = Math.abs(x - x0);
  over(c, [98, 70, 46], inside(0.17 - d) * inside(-0.4 - y), y > -0.42 ? 1.15 : 0.6); // the table it stands on
  over(c, [92, 66, 40], inside(0.028 + 0.03 * Math.sin((y + 0.5) * 16) - d) * inside(-0.24 - y) * inside(y + 0.405), 1.1 - 2 * Math.abs(d));
  over(c, shade, inside(0.07 + (0.02 - y) * 0.32 - d) * inside(0.02 - y) * inside(y + 0.25), 1.05 - 2.4 * d);
};
/** A plant in a pot on the sill: `blooms` on it when it flowers. */
const plant = (x0: number, tall: number, leaf: Rgb, blooms: Rgb | null = null): Layer => {
  const leaves = Array.from({ length: 26 }, (_, i) => {
    const up = noise(i, 3) * tall;
    const lean = (noise(i, 7) - 0.5) * (0.12 + up * 1.1);
    return { x: x0 + lean, y: -0.36 + up, a: Math.atan2(up + 0.05, lean) + (noise(i, 9) - 0.5), l: 0.035 + 0.03 * noise(i, 5), s: 0.6 + 0.6 * noise(i, 11), bloom: !!blooms && i % 3 === 0 && up > tall * 0.45 };
  });
  return (c, x, y) => {
    if (Math.abs(x - x0) > 0.3 || y > tall) return;
    over(c, [150, 84, 52], inside(0.06 + (y + 0.44) * 0.18 - Math.abs(x - x0)) * inside(-0.37 - y) * inside(y + 0.52), 1 - 3 * (x - x0));
    for (const q of leaves) {
      const dx = x - q.x;
      const dy = (y - q.y) * 1.2;
      const along = dx * Math.cos(q.a) + dy * Math.sin(q.a);
      const across = -dx * Math.sin(q.a) + dy * Math.cos(q.a);
      const d = 1 - Math.hypot(along / q.l, across / (q.l * 0.42));
      if (d > 0) over(c, leaf, Math.min(1, d * 5), q.s);
      if (q.bloom && blooms) over(c, blooms, inside(0.022 - Math.hypot(dx, dy)), 0.8 + 0.3 * q.s);
    }
  };
};
/** A jug on the sill, blue bands on cream. */
const jug = (x0: number): Layer => (c, x, y) => {
  const d = Math.abs(x - x0);
  const body = inside(0.05 + 0.018 * Math.sin((y + 0.5) * 20) - d) * inside(-0.29 - y) * inside(y + 0.52);
  over(c, Math.abs(y + 0.4) < 0.02 ? [70, 92, 132] : [216, 208, 190], body, 1 - 4 * Math.max(0, x - x0));
  over(c, [190, 182, 166], inside(0.009 - Math.abs(Math.hypot(x - x0 - 0.06, (y + 0.38) * 1.1) - 0.038)) * inside(x - x0 - 0.045));
};

/** The eight rooms, from the page's foot, left to right. No two next to each other in the deal (`roomAt`) are alike. */
const PICTURES: ReadonlyArray<readonly Layer[]> = [
  [room([112, 96, 74], -0.2), picture(-0.1, 0.1, [92, 112, 104]), lamp(0.18, [206, 178, 128]), curtain(-1, 0.2, [128, 52, 44]), curtain(1, 0.2, [128, 52, 44])],
  [room([88, 86, 78], -0.25), net(0.6, 0.72)],
  [room([104, 104, 84], -0.15), picture(0.12, 0.02, [120, 104, 74]), blind(0.14, [206, 194, 160]), jug(-0.2)],
  [room([96, 78, 66], -0.1), picture(0.14, 0.14, [130, 120, 96]), curtain(-1, 0.11, [92, 104, 84]), curtain(1, 0.11, [92, 104, 84])],
  [room([92, 98, 104], -0.22), plant(0.2, 0.12, [62, 104, 50], [196, 62, 58]), curtain(-1, 0.19, [74, 92, 124], [176, 178, 168]), curtain(1, 0.19, [74, 92, 124], [176, 178, 168])],
  [room([106, 92, 66], -0.3), picture(0.14, 0.2, [98, 84, 96]), net(0.02, 0.86)],
  [room([110, 88, 80], -0.24), lamp(-0.18, [188, 196, 176]), blind(0.3, [140, 158, 150]), curtain(1, 0.17, [186, 164, 112], [128, 84, 62])],
  [room([90, 96, 78], -0.18), plant(-0.2, -0.02, [88, 118, 62]), jug(0.2), curtain(-1, 0.15, [196, 182, 148]), curtain(1, 0.15, [196, 182, 148])],
];

/** Paints the page of rooms, `data` its RGBA bytes from the top row down. */
export function paintRooms(data: Uint8ClampedArray, w: number, h: number): void {
  const c: Rgb = [0, 0, 0];
  for (let i = 0, py = 0; py < h; py++) {
    const v = (1 - (py + 0.5) / h) * ROOMS.up;
    const y = (v - Math.floor(v) - 0.5) / SHOWN;
    for (let px = 0; px < w; px++, i += 4) {
      const u = ((px + 0.5) / w) * ROOMS.across;
      const x = (u - Math.floor(u) - 0.5) / SHOWN;
      for (const layer of PICTURES[Math.floor(v) * ROOMS.across + Math.floor(u)] ?? []) layer(c, x, y);
      const grain = 1 + (noise(px, py) - 0.5) * 0.05;
      data[i] = c[0] * grain;
      data[i + 1] = c[1] * grain;
      data[i + 2] = c[2] * grain;
      data[i + 3] = 255;
    }
  }
}

/** The sash's glazing bars, as `sashTexture` draws them lit: the middles and widths, in shares of the window, of the uprights and the rails. */
const BAR = { uprights: [2.5 / 128, 0.5, 125.5 / 128], half: 2.5 / 128, rails: [2.5 / 160, 1 / 3, 2 / 3, 157.5 / 160], halfRail: 2.5 / 160 } as const;

/**
 * Paints what lies on the glass, one tile a window: in red the bars, bright where a bead catches the light; in green the dirt in each small pane's corners; and
 * in blue the light left on the glass by the shadow lines under and beside the bars.
 */
export function paintSash(data: Uint8ClampedArray, w: number, h: number): void {
  for (let i = 0, py = 0; py < h; py++) {
    const y = (py + 0.5) / h; // down from the head
    for (let px = 0; px < w; px++, i += 4) {
      const x = (px + 0.5) / w;
      let side = Infinity; // how far to the nearest upright on the left, and on the right
      let right = Infinity;
      for (const u of BAR.uprights) { if (x > u) side = Math.min(side, x - u - BAR.half); else right = Math.min(right, u - x - BAR.half); }
      let above = Infinity;
      let below = Infinity;
      for (const r of BAR.rails) { if (y > r) above = Math.min(above, y - r - BAR.halfRail); else below = Math.min(below, r - y - BAR.halfRail); }
      const bar = Math.min(side, right, above, below) < 0;
      // A bead's upper and left edges catch the light and its lower and right ones are in shade.
      const bead = right < 0 && right > -0.008 || below < 0 && below > -0.0065 ? 255 : side < 0 && side > -0.009 || above < 0 && above > -0.007 ? 196 : 234;
      const shadow = 0.62 * Math.max(0, 1 - Math.max(0, above) / 0.022) + 0.45 * Math.max(0, 1 - Math.max(0, side) / 0.02);
      const cx = Math.min(Math.max(0, side), Math.max(0, right)); // the nearest corner, along and down: dirt lies into it and along the beads, more at the foot
      const cy = Math.min(Math.max(0, above) * 1.7, Math.max(0, below) * 0.8);
      const dirt = Math.max(0, 1 - (Math.sqrt(cx) + Math.sqrt(cy)) ** 2 / 0.11) * (0.6 + 0.4 * noise(px >> 1, py >> 1));
      data[i] = bar ? bead : 0;
      data[i + 1] = bar ? 0 : 255 * dirt;
      data[i + 2] = bar ? 255 : 255 * (1 - Math.min(0.75, shadow));
      data[i + 3] = 255;
    }
  }
}

const paint = (w: number, h: number, fill: (data: Uint8ClampedArray, w: number, h: number) => void): THREE.CanvasTexture =>
  canvasTexture(w, h, (ctx) => paintPixels(ctx, w, h, (data) => fill(data, w, h)));

let pages: { rooms: THREE.CanvasTexture, sash: THREE.CanvasTexture } | null = null;
/** The rooms and what lies on the glass, painted once for the village and the lane's cottages alike. */
export function windowPages(): { rooms: THREE.CanvasTexture, sash: THREE.CanvasTexture } {
  if (pages) return pages;
  const rooms = paint(ROOMS.across * ROOMS.w, ROOMS.up * ROOMS.h, paintRooms);
  const sash = paint(256, 320, paintSash);
  sash.colorSpace = THREE.NoColorSpace; // amounts, not colours
  overPane(sash);
  return (pages = { rooms, sash });
}

/** Lays a picture of one window over each pane whole, whichever room its uvs are at: a room is one tile of it. */
export function overPane<T extends THREE.Texture>(picture: T): T {
  picture.repeat.set(ROOMS.across, ROOMS.up);
  return picture;
}

/** The room of the `n`th pane made in a building's frame at (x, z), turned `yaw`, `w` m wide: three on from the one before, or the next that will do and isn't in `near`. */
export function roomAt(x: number, z: number, yaw: number, n: number, w = 1, near: readonly number[] = []): number {
  const first = Math.floor(noise(Math.round(x * 4) + yaw, Math.round(z * 4)) * ROOM_COUNT) + n * 3;
  for (let k = 0; k < ROOM_COUNT; k++) {
    const room = (first + k) % ROOM_COUNT;
    if (!near.includes(room) && !(w > WIDE && NOT_WIDE.includes(room))) return room;
  }
  return first % ROOM_COUNT;
}

/** Which part of its room a pane shows: the whole of it, or, narrow and at the side of a bay, only what is by its left or its right edge. */
export type PanePart = 'whole' | 'left' | 'right';
const PARTS: readonly PanePart[] = ['whole', 'left', 'right'];

/**
 * A pane `w` by `h` and `d` thick, looking into `room`. Its uvs run once over the room's tile of the page, and carry two more things as whole numbers, which
 * every picture on the glass repeats at and so ignores: its width in tenths of a metre along u, and which part of the room it shows along v.
 */
export function paneBox(w: number, h: number, d: number, room: number, part: PanePart = 'whole'): THREE.BoxGeometry {
  const geo = worldBox(w, h, d, w, h);
  const uv = geo.getAttribute('uv');
  const inset = (t: number): number => 0.002 + 0.996 * Math.min(1, t); // a hair inside its room, so an edge never falls into the next
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      Math.round(w * 10) + ((room % ROOMS.across) + inset(uv.getX(i))) / ROOMS.across,
      PARTS.indexOf(part) + (Math.floor(room / ROOMS.across) + inset(uv.getY(i))) / ROOMS.up,
    );
  }
  return geo;
}

// The room, slipped sideways and up by where the eye is, as something a hand's breadth behind the glass is; then the bars, which are on the glass.
const ROOM_GLSL = `vec3 paneUp = normalize( viewMatrix[ 1 ].xyz );
  vec3 paneFace = normalize( vNormal );
  vec3 paneSide = cross( paneUp, paneFace );
  vec2 paneCells = vec2( ${ROOMS.across}.0, ${ROOMS.up}.0 );
  vec2 paneSize = floor( vMapUv ); // its width in tenths of a metre, and which part of the room it shows (paneBox)
  vec2 paneCell = floor( fract( vMapUv ) * paneCells );
  vec2 paneAt = fract( vMapUv ) * paneCells - paneCell;
  vec4 sash = texture2D( roughnessMap, vRoughnessMapUv );
  float bars = min( 1.0, sash.r * 1.35 );
  {
    vec3 toEye = normalize( vViewPosition );
    vec2 slip = vec2( dot( toEye, paneSide ), dot( toEye, paneUp ) ) / max( dot( toEye, paneFace ), 0.35 );
    float across = paneSize.x * 0.1;
    vec2 behind = ( paneAt - 0.5 ) * vec2( across, 1.0 ) - slip * 0.13; // metres along, a room's own window being one wide
    vec2 flatAt = behind * ${SHOWN} / paneCells; // before anything is left out, so no seam shows where it is
    if ( paneSize.y > 0.5 ) { // the side of a bay: the curtain by the wall, then the bare middle of the far wall, as the front pane has the lamp
      float side = paneSize.y > 1.5 ? 1.0 : - 1.0;
      behind.x -= side * ( across - 1.0 ) * 0.5;
      if ( behind.x * side < 0.34 ) behind.x = 0.0;
    } else behind.x = sign( behind.x ) * max( abs( behind.x ) - max( across - 1.0, 0.0 ) * 0.5, 0.0 ); // a wide one has more wall in its middle
    vec2 seen = clamp( 0.5 + behind * ${SHOWN}, 0.008, 0.992 );
    vec3 roomLit = textureGrad( map, ( paneCell + seen ) / paneCells, dFdx( flatAt ), dFdy( flatAt ) ).rgb * sash.b * 0.75; // dimmer than the day outside, however bright its curtains
    roomLit = mix( roomLit, vec3( 0.15, 0.138, 0.11 ), sash.g * 0.55 );
    diffuseColor.rgb *= mix( roomLit, vec3( 0.84, 0.82, 0.75 ) * sash.r, bars );
  }`;
// Old glass: each of the six panes is set a hair out of true and none is quite flat, so what they reflect breaks from one to the next.
const RIPPLE_GLSL = `#include <normal_fragment_maps>
  {
    vec2 small = floor( paneAt * vec2( 2.0, 3.0 ) ) + paneCell * vec2( 2.0, 3.0 );
    vec2 tilt = fract( sin( vec2( dot( small, vec2( 12.99, 78.23 ) ), dot( small, vec2( 39.35, 11.14 ) ) ) ) * 43758.5 ) - 0.5;
    tilt = tilt * 0.026 + 0.004 * sin( paneAt.yx * vec2( 13.0, 17.0 ) + small * 2.1 );
    normal = normalize( normal + ( 1.0 - bars ) * ( paneSide * tilt.x + paneUp * tilt.y ) );
  }`;
// The village's glass gives back about a quarter of what is in front of it, two faces of old glass against a dark room.
const SHINE_GLSL = `#include <lights_physical_fragment>
  material.specularColor = material.specularColorBlended = mix( vec3( PANE_SHINE * ( 1.0 - 0.4 * sash.g ) ), vec3( 0.04 ), bars );`;
// The sky's own map (sky.ts) has nothing standing on the ground, so the roofs and trees opposite are cut out of it, by the way the glass looks
// back: they slide across the panes as you pass. Upstairs panes look over them.
const OPPOSITE_GLSL = `#include <lights_fragment_maps>
  {
    vec3 back = transformNormalByInverseViewMatrix( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
    float round8 = atan( back.z, back.x ) * 1.27324; // eight roofs to the full circle
    float roof = - 0.01 + 0.15 * ( 1.0 - abs( fract( round8 ) * 2.0 - 1.0 ) ) + 0.03 * sin( round8 * 14.1372 );
    float sky = smoothstep( -0.02, 0.02, back.y - roof );
    vec3 walls = iblIrradiance * RECIPROCAL_PI * vec3( 0.62, 0.57, 0.48 ) * ( 0.55 + 0.9 * paneAt.y ); // what stands opposite, lit as this wall is
    radiance = mix( mix( walls, radiance * ( 0.7 + 0.45 * paneAt.y ), sky ), radiance, bars );
    reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.7 ) ); // the sun in a pane, not a pane burnt white
  }`;

/** Makes a material the windows' glass: the rooms behind it and the sky over it. Only its uniforms and maps differ, so the lit and the unlit are alike by day. */
export function glaze(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const { rooms, sash } = windowPages();
  m.map = rooms;
  m.roughnessMap = sash;
  m.roughness = 1;
  m.metalness = 0;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n#define PANE_SHINE 0.28')
      .replace('#include <map_fragment>', ROOM_GLSL)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * mix( mix( 0.05, 0.07, sash.g ), 0.55, bars );')
      .replace('#include <normal_fragment_maps>', RIPPLE_GLSL)
      .replace('#include <lights_physical_fragment>', SHINE_GLSL)
      .replace('#include <lights_fragment_maps>', OPPOSITE_GLSL);
  };
  m.customProgramCacheKey = () => 'villageGlass';
  return m;
}
