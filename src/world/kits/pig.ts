// The orchard's pig (#1398), built the way the hens are (farmAnimals.ts, from the shapes in animalParts.ts): a Gloucestershire Old Spot, the
// orchard pig, pinkish white with a few big black spots, her lop ears hanging forward over her eyes. A few moving parts (her body, her head,
// each ear, each leg and her tail) on one painted atlas and one material, so she is nine draw calls. How she moves is a pose worked out from
// what she is doing (pure numbers, `pigPose`), put on the model by `posePig`; world/farmAnimals.ts says what she is doing.
//
//   pigModel()             a sow about 1.5 m from snout to rump and 0.8 m to the top of her back, facing +z with her feet on y = 0
//   pigTexture()           her painted atlas: pinkish white skin under white bristles, black spots, mud up her legs and along her belly,
//                          the pinker ears, the wet disc of her snout with its nostrils, pale horn trotters, the tassel of her tail
//   pigPose(state)         where her parts go for what she is doing: a short-stepped walk in diagonal pairs, her snout down rooting in
//                          nudges, her head up and round to look at you, lying flat on her side, the ears flopping with it, the tail swishing
//   posePig(model, pose)   puts a pose on a model

import * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { bake, curve, lathe, limb, shaded, shapedSphere, tint, type Ring } from './animalParts.ts';
import { texturePanel, type Kit } from './catalogue.ts';

type Ctx = CanvasRenderingContext2D;
type Random = () => number;

const W = 1024;
const H = 512;
/** Each part's patch of the atlas, [u0, v0, u1, v1]: the body's runs the whole width so it wraps round her, its seam under her belly. */
const ATLAS = {
  body: [0, 0.375, 1, 1],
  head: [0, 0.125, 0.5, 0.375],
  ear: [0.5, 0.125, 0.75, 0.375],
  leg: [0.75, 0.125, 1, 0.375],
  disc: [0, 0, 0.125, 0.125],
  hoof: [0.125, 0, 0.25, 0.125],
  tail: [0.25, 0, 0.5, 0.125],
  eye: [0.5, 0, 0.5625, 0.125],
} as const satisfies Record<string, readonly [number, number, number, number]>;
type Patch = keyof typeof ATLAS;

/** Her colours (the Old Spot photographs, .scratch/looks-1398.md): skin, spots, mud, horn and the snout's disc. */
const COLOUR = {
  skin: '#f2c8b6', pink: '#e3ada0', spot: '#29242a', spotEdge: '#3d3c44', mud: '#6b5138', mudDark: '#47372a',
  horn: '#6b5a48', disc: '#c98c86', nostril: '#4a2a2b', earIn: '#dca59a', eye: '#1c1412',
};

/** The patch's rectangle on the canvas in pixels: x, y (from the top), w, h. */
function px(patch: Patch): [number, number, number, number] {
  const [u0, v0, u1, v1] = ATLAS[patch];
  return [u0 * W, (1 - v1) * H, (u1 - u0) * W, (v1 - v0) * H];
}

/** Draw inside a patch only. */
function inPatch(g: Ctx, patch: Patch, draw: (x: number, y: number, w: number, h: number) => void): void {
  const [x, y, w, h] = px(patch);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  draw(x, y, w, h);
  g.restore();
}

/**
 * An irregular blotch round (cx, cy), `rx` by `ry` px: a closed outline whose radius wanders with three slow waves, as an Old Spot's spots are
 * rounded blotches with soft lobed edges. A burst of small ellipses (rounds 1 to 6) read as a starburst close to.
 */
function blotch(g: Ctx, r: Random, cx: number, cy: number, rx: number, ry: number, colour: string): void {
  const waves = [2, 3, 5].map((k) => ({ k, a: (0.16 / k) * (0.6 + r() * 0.8), p: r() * Math.PI * 2 }));
  const turn = r() * Math.PI;
  g.fillStyle = colour;
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const k = 1 + waves.reduce((n, w) => n + w.a * Math.sin(w.k * a + w.p), 0);
    const x = Math.cos(a) * k;
    const y = Math.sin(a) * k;
    const px = cx + (x * Math.cos(turn) - y * Math.sin(turn) * 0.6) * rx;
    const py = cy + (x * Math.sin(turn) * 0.6 + y * Math.cos(turn)) * ry;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.fill();
}

/** Short strokes along the patch's length: her bristles, pale on her skin (a haze from a few metres). */
function bristles(g: Ctx, r: Random, x: number, y: number, w: number, h: number, count: number, colour: string, len: number): void {
  g.strokeStyle = colour;
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < count; i++) {
    const bx = x + r() * w;
    const by = y + r() * h;
    g.moveTo(bx, by);
    g.lineTo(bx + (r() - 0.5) * 1.5, by + len * (0.6 + r() * 0.8));
  }
  g.stroke();
}

/** Mud: many small blobs of `colour` round (cx, cy) spread `sx` by `sy` px, thickest in the middle. */
function mud(g: Ctx, r: Random, cx: number, cy: number, sx: number, sy: number, count: number, alpha: number, colour: string): void {
  g.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    const gx = (r() + r() + r() - 1.5) / 1.5;
    const gy = (r() + r() + r() - 1.5) / 1.5;
    g.globalAlpha = alpha * (1 - Math.min(1, Math.hypot(gx, gy)) * 0.6) * (0.5 + r() * 0.5);
    g.beginPath();
    g.ellipse(cx + gx * sx, cy + gy * sy, 2 + r() * 6, 1.5 + r() * 4, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Her spots, as (round from under her belly, along her from the neck, size in metres): fewer and bigger on her rump and flanks. */
const SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.3, 0.76, 0.12], [0.21, 0.55, 0.07], [0.37, 0.3, 0.09], [0.17, 0.84, 0.07],
  [0.71, 0.8, 0.11], [0.78, 0.6, 0.08], [0.66, 0.2, 0.06], [0.53, 0.84, 0.09], [0.47, 0.47, 0.045],
];

/** Paints her whole atlas. Draws from its own stream, so she is the same every time and moves nothing else. */
function paintPig(g: Ctx, r: Random): void {
  g.fillStyle = COLOUR.skin;
  g.fillRect(0, 0, W, H);
  inPatch(g, 'body', (x, y, w, h) => {
    for (let i = 0; i < 260; i++) { // the skin's mottle: pinker here, greyer there
      g.globalAlpha = 0.05 + r() * 0.05;
      g.fillStyle = r() < 0.75 ? COLOUR.pink : '#d8b7aa';
      g.beginPath();
      g.ellipse(x + r() * w, y + r() * h, 8 + r() * 30, 5 + r() * 18, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(150, 105, 98, 0.3)'; // a fold or two over the top of her shoulder
    g.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const cx = x + w * (0.36 + r() * 0.28);
      const cy = y + h * (0.06 + i * 0.025);
      g.beginPath();
      g.moveTo(cx - 40, cy + 3);
      g.quadraticCurveTo(cx, cy - 4, cx + 40, cy + 3);
      g.stroke();
    }
    for (const [half, alpha] of [[0.16, 0.22], [0.11, 0.3], [0.06, 0.35]] as const) { // pinker along her back, where the sun would yellow her, fading out to her sides
      g.globalAlpha = alpha;
      g.fillStyle = '#e9a08c';
      g.fillRect(x + w * (0.5 - half), y, w * half * 2, h);
    }
    g.globalAlpha = 1;
    const mx = w / 1.55; // px a metre round her and along her
    const my = h / 1.2;
    for (const [u, s, size] of SPOTS) {
      for (const shift of [-w, 0, w]) { // wrapped round her, so one by the seam carries on past it
        blotch(g, r, x + u * w + shift, y + s * h, size * mx, size * my, COLOUR.spotEdge);
        blotch(g, r, x + u * w + shift, y + s * h, size * mx * 0.85, size * my * 0.85, COLOUR.spot);
      }
    }
    bristles(g, r, x, y, w, h, 9000, 'rgba(255, 246, 236, 0.1)', 5);
    g.fillStyle = '#d6958a'; // her teats, two rows along the bottom of her belly
    for (const u of [0.035, 0.965]) {
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(x + u * w, y + h * (0.3 + i * 0.065), 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (const shift of [0, w]) { // mud along her belly, thickest under her, wrapped over the seam there
      mud(g, r, x + shift, y + h * 0.55, w * 0.1, h * 0.42, 1400, 0.55, COLOUR.mud);
      mud(g, r, x + shift, y + h * 0.6, w * 0.05, h * 0.36, 500, 0.5, COLOUR.mudDark);
    }
    for (const [from, to] of [[0, 0.08], [1, 0.86]] as const) { // plain skin where the body closes at the neck and the rump, so nothing pinches to a star there
      const fade = g.createLinearGradient(0, y + from * h, 0, y + to * h);
      fade.addColorStop(0, COLOUR.skin);
      fade.addColorStop(0.55, COLOUR.skin);
      fade.addColorStop(1, 'rgba(239, 207, 193, 0)');
      g.fillStyle = fade;
      g.fillRect(x, Math.min(y + from * h, y + to * h), w, Math.abs(to - from) * h);
    }
    for (const u of [0.15, 0.85]) { // splashes on her hams and behind her forelegs
      mud(g, r, x + u * w, y + h * 0.82, w * 0.05, h * 0.08, 260, 0.5, COLOUR.mud);
      mud(g, r, x + u * w, y + h * 0.25, w * 0.04, h * 0.08, 160, 0.4, COLOUR.mud);
    }
  });
  inPatch(g, 'head', (x, y, w, h) => {
    const grad = g.createLinearGradient(0, y, 0, y + h); // pinker toward the snout (the patch's top)
    grad.addColorStop(0, COLOUR.pink);
    grad.addColorStop(0.4, COLOUR.skin);
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
    for (const [half, alpha] of [[0.16, 0.22], [0.11, 0.3], [0.06, 0.35]] as const) { // pinker over the top, as her back is, so her head and neck are one skin
      g.globalAlpha = alpha;
      g.fillStyle = '#e9a08c';
      g.fillRect(x + w * (0.5 - half), y + h * 0.35, w * half * 2, h * 0.65);
    }
    g.globalAlpha = 1;
    blotch(g, r, x + 0.68 * w, y + 0.7 * h, 30, 14, COLOUR.spot); // one over her left eye, as an Old Spot often has
    for (let i = 0; i < 120; i++) { // the skin's mottle, as on her body, so her head is not paler than she is (no wrinkles: rings across her snout read as a trunk)
      g.globalAlpha = 0.05 + r() * 0.05;
      g.fillStyle = r() < 0.75 ? COLOUR.pink : '#d8b7aa';
      g.beginPath();
      g.ellipse(x + r() * w, y + h * (0.3 + r() * 0.7), 8 + r() * 20, 5 + r() * 12, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    bristles(g, r, x, y, w, h, 1600, 'rgba(255, 250, 240, 0.18)', 4);
    mud(g, r, x, y + h * 0.12, w * 0.12, h * 0.12, 180, 0.45, COLOUR.mud); // mud on her chin from rooting
    mud(g, r, x + w, y + h * 0.12, w * 0.12, h * 0.12, 180, 0.45, COLOUR.mud);
  });
  inPatch(g, 'disc', (x, y, w, h) => {
    g.fillStyle = COLOUR.disc;
    g.fillRect(x, y, w, h);
    mud(g, r, x + w / 2, y + h / 2, w * 0.35, h * 0.35, 60, 0.15, '#8c5f5a');
    g.fillStyle = COLOUR.nostril;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + w / 2 + side * w * 0.18, y + h * 0.6, w * 0.1, h * 0.16, side * 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255, 255, 255, 0.35)'; // wet
    for (let i = 0; i < 12; i++) g.fillRect(x + w * (0.2 + r() * 0.6), y + h * (0.15 + r() * 0.3), 2 + r() * 3, 1);
    mud(g, r, x + w / 2, y + h * 0.95, w * 0.4, h * 0.12, 40, 0.5, COLOUR.mud);
  });
  inPatch(g, 'ear', (x, y, w, h) => {
    const half = w / 2;
    g.fillStyle = '#e9b09e'; // the outer side (left half): pink skin, mottled, with veins and bristles
    g.fillRect(x, y, half, h);
    mud(g, r, x + half / 2, y + h / 2, half * 0.5, h * 0.5, 120, 0.12, COLOUR.pink);
    g.strokeStyle = 'rgba(175, 120, 115, 0.35)';
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(175, 120, 115, 0.18)';
    for (let i = 0; i < 5; i++) { // faint veins along it from the root
      const from = x + half * (0.3 + i * 0.1);
      g.beginPath();
      g.moveTo(from, y);
      g.quadraticCurveTo(from + (r() - 0.5) * 8, y + h * 0.5, x + half * (0.15 + i * 0.17), y + h * (0.7 + r() * 0.2));
      g.stroke();
    }
    bristles(g, r, x, y, half, h, 500, 'rgba(255, 250, 240, 0.3)', 5);
    g.fillStyle = COLOUR.earIn; // the inner side (right half): pinker, freckled grey, darker toward the root
    g.fillRect(x + half, y, half, h);
    g.fillStyle = 'rgba(90, 80, 85, 0.3)';
    for (let i = 0; i < 70; i++) g.fillRect(x + half + r() * half, y + r() * h, 1.5, 1.5);
    const shade = g.createLinearGradient(0, y, 0, y + h);
    shade.addColorStop(0, 'rgba(120, 70, 70, 0)');
    shade.addColorStop(1, 'rgba(120, 70, 70, 0.35)');
    g.fillStyle = shade;
    g.fillRect(x + half, y, half, h);
  });
  inPatch(g, 'leg', (x, y, w, h) => {
    bristles(g, r, x, y, w, h, 700, 'rgba(255, 250, 240, 0.16)', 4);
    const top = g.createLinearGradient(0, y, 0, y + h * 0.2); // shaded and muddied up under her belly, as the belly is
    top.addColorStop(0, 'rgba(107, 81, 56, 0.55)');
    top.addColorStop(1, 'rgba(107, 81, 56, 0)');
    g.fillStyle = top;
    g.fillRect(x, y, w, h * 0.2);
    for (let i = 0; i < 500; i++) { // mud from the knee down in splashes, pink showing between, thicker lower down
      const d = Math.sqrt(r());
      mud(g, r, x + r() * w, y + h * (0.5 + d * 0.5), 3, 3, 1, 0.35 + d * 0.5, d > 0.7 ? COLOUR.mudDark : '#7a5e42');
    }
    const dark = g.createLinearGradient(0, y + h * 0.8, 0, y + h);
    dark.addColorStop(0, 'rgba(71, 55, 42, 0)');
    dark.addColorStop(1, 'rgba(71, 55, 42, 0.8)');
    g.fillStyle = dark;
    g.fillRect(x, y + h * 0.8, w, h * 0.2);
    mud(g, r, x + w / 2, y + h * 0.4, w * 0.6, h * 0.1, 120, 0.5, COLOUR.mud);
  });
  inPatch(g, 'hoof', (x, y, w, h) => {
    g.fillStyle = COLOUR.horn;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(120, 100, 70, 0.18)';
    g.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const sx = x + r() * w;
      g.beginPath();
      g.moveTo(sx, y);
      g.lineTo(sx + (r() - 0.5) * 3, y + h);
      g.stroke();
    }
  });
  inPatch(g, 'tail', (x, y, w, h) => {
    g.fillStyle = tint(COLOUR.skin, 0.95);
    g.fillRect(x, y, w, h * 0.75);
    g.fillStyle = '#f2ece0'; // the tassel of white bristles at its end
    g.fillRect(x, y + h * 0.75, w, h * 0.25);
    bristles(g, r, x, y + h * 0.7, w, h * 0.3, 300, 'rgba(200, 190, 175, 0.6)', 6);
  });
  inPatch(g, 'eye', (x, y, w, h) => {
    g.fillStyle = COLOUR.eye;
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255, 255, 255, 0.6)';
    g.fillRect(x + w * 0.6, y + h * 0.3, 4, 3);
  });
}

/** How rough each patch is (the material's roughness map, green): matt skin, the wet disc of her snout, a glint in her eye. */
function paintRoughness(g: Ctx): void {
  g.fillStyle = '#ebebeb';
  g.fillRect(0, 0, W, H);
  const [dx, dy, dw, dh] = px('disc');
  g.fillStyle = '#5a5a5a';
  g.fillRect(dx, dy, dw, dh);
  const [ex, ey, ew, eh] = px('eye');
  g.fillStyle = '#3a3a3a';
  g.fillRect(ex, ey, ew, eh);
}

let atlas: THREE.CanvasTexture | null = null;
/** Her atlas, painted once and shared. */
export function pigTexture(): THREE.CanvasTexture {
  if (!atlas) {
    const random = streamFor('pig skin');
    atlas = canvasTexture(W, H, (g) => paintPig(g, random));
    atlas.wrapS = THREE.RepeatWrapping;
    atlas.wrapT = THREE.ClampToEdgeWrapping;
  }
  return atlas;
}

let material: THREE.MeshStandardMaterial | null = null;
/** Her one material: her atlas, matt but for the wet disc of her snout, shaded by vertex colours (darker under her). Shared; never change or dispose of it. */
function pigMaterial(): THREE.MeshStandardMaterial {
  if (!material) {
    const rough = canvasTexture(W / 4, H / 4, (g) => {
      g.scale(0.25, 0.25);
      paintRoughness(g);
    });
    rough.colorSpace = THREE.NoColorSpace;
    rough.wrapT = THREE.ClampToEdgeWrapping;
    material = new THREE.MeshStandardMaterial({ map: pigTexture(), roughnessMap: rough, roughness: 1, metalness: 0, vertexColors: true });
    material.name = 'pig';
  }
  return material;
}

/** `geo`'s own uvs (0..1) squeezed into a patch of the atlas, a little inside its edges (not across, for the body, which wraps). */
function onto(geo: THREE.BufferGeometry, patch: Patch): THREE.BufferGeometry {
  const [u0, v0, u1, v1] = ATLAS[patch];
  const mu = patch === 'body' ? 0 : 0.004;
  const mv = 0.006;
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + mu + uv.getX(i) * (u1 - u0 - mu * 2), v1 - mv - uv.getY(i) * (v1 - v0 - mv * 2));
  return geo;
}

/** Where her moving parts hang from, in metres from her feet (her middle under her, facing +z), and her head's rest tilt down. */
export const PIG = {
  head: [0, 0.6, 0.45],
  headTilt: 0.45,
  ear: [0.14, 0.18, 0.06],
  frontLeg: [0.07, 0.33, 0.33],
  hindLeg: [0.075, 0.35, -0.38],
  /** Her eyes' middles in her head's frame, one side (the other is its mirror). */
  eye: [0.172, 0.045, 0.1], // on her face's skin: her fuller face (round 10) had grown over them
} as const;
/** How her ears hang at rest, in her head's frame: down over her face, splayed out, their outer edges drooping. */
const EAR = { pitch: 0.7, yaw: 0.4, roll: 0.2, length: 0.27, width: 0.11 }; // from clear of her skull's top (its root sunk into it), from the side of her crown, drooping past her eye toward her snout and out over it; set further in or hung from the top it went into her face (round 10) or stood up like a cap brim (round 11)

/** Her body from the neck (s 0) to the rump (1): half its width, the top of her back and the bottom of her belly, in metres from the ground. */
const BODY = {
  front: 0.52, back: -0.64, // her neck ends inside her head's back, so it shows no prow over her face as she roots
  w: [[0, 0.16], [0.1, 0.19], [0.2, 0.225], [0.3, 0.245], [0.55, 0.25], [0.8, 0.28], [0.92, 0.28], [1, 0.26]],
  top: [[0, 0.62], [0.1, 0.69], [0.2, 0.75], [0.3, 0.78], [0.32, 0.775], [0.6, 0.81], [0.8, 0.8], [0.92, 0.76], [1, 0.72]],
  bottom: [[0, 0.47], [0.1, 0.39], [0.22, 0.31], [0.5, 0.28], [0.68, 0.3], [0.82, 0.32], [0.92, 0.4], [1, 0.45]],
} as const;

/** Her body's ring at s: rounded closed at the neck (into her head) and blunt at the rump (her hams). */
function bodyRing(s: number): Ring {
  const top = curve(BODY.top, s);
  const bottom = curve(BODY.bottom, s);
  const front = s < 0.2 ? Math.sin((Math.PI / 2) * (s / 0.2)) ** 0.8 : 1; // her neck tapering smoothly over its last 0.25 m into her head: a dome (round 7) or a flat end (round 8) showed as a collar
  const back = s > 0.86 ? Math.max(0, 1 - ((s - 0.86) / 0.14) ** 2) ** 0.5 : 1; // a round rump over her hams
  const c = front * back;
  const mid = bottom + (top - bottom) * 0.52;
  return { z: BODY.front - s * (BODY.front - BODY.back), y: mid, w: curve(BODY.w, s) * c, up: (top - mid) * c, down: (mid - bottom) * c, n: 2.6, nd: 3.2 }; // fuller low on her flanks, so her legs come out of her belly
}

/** Where her tail sets on: the top of her rump. */
const TAIL_ROOT = (() => {
  const r = bodyRing(0.955);
  return [0, r.y + r.up - 0.01, r.z - 0.02] as const;
})();

/** Her body: a long deep barrel, level and round over the back, her belly low, the shoulder a swelling and the hams the bigger. */
function bodyGeometry(): THREE.BufferGeometry {
  const rings = Array.from({ length: 40 }, (_, i) => bodyRing(i / 39));
  const geo = onto(lathe(rings, 40), 'body');
  // A cleft down her back end between the hams, from under her tail to her udder, so from behind she is two rounds and not one egg (round 6).
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const behind = Math.max(0, (BODY.back + 0.2 - pos.getZ(i)) / 0.2);
    const below = Math.min(1, Math.max(0, (TAIL_ROOT[1] - 0.04 - pos.getY(i)) / 0.12)) * Math.min(1, Math.max(0, (pos.getY(i) - 0.36) / 0.08));
    pos.setZ(i, pos.getZ(i) + 0.07 * behind * below * Math.exp(-((pos.getX(i) / 0.05) ** 2)));
  }
  geo.computeVertexNormals();
  const mid = bodyRing(0.9).y;
  const hams = [-1, 1].map((side) => {
    const ham = new THREE.SphereGeometry(1, 14, 10);
    ham.scale(0.15, 0.16, 0.13);
    ham.translate(side * 0.11, 0.57, BODY.back + 0.15);
    const hp = ham.getAttribute('position');
    const huv = ham.getAttribute('uv');
    for (let i = 0; i < hp.count; i++) { // mapped as her body's skin there is, so her spots and mud run on over them
      const a = Math.atan2(hp.getX(i), -(hp.getY(i) - mid));
      huv.setXY(i, (a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2), Math.min(1, Math.max(0, (BODY.front - hp.getZ(i)) / (BODY.front - BODY.back))));
    }
    return onto(ham, 'body');
  });
  return bake([...[geo, ...hams].map((g) => shaded(g, (x, y, z) => (0.6 + 0.4 * Math.min(1, Math.max(0, (y - 0.28) / 0.45)) ** 0.7) * (z < BODY.back + 0.08 ? 0.82 + 0.18 * Math.min(1, Math.abs(x) / 0.06) : 1)))]);
}

/** Her head from the disc of her snout (s 0) back to her poll (1), in her head's frame (+z along it): half its width, its height above and below. */
const HEAD = {
  front: 0.38, length: 0.52,
  w: [[0, 0.06], [0.1, 0.063], [0.18, 0.075], [0.27, 0.115], [0.4, 0.155], [0.55, 0.172], [0.75, 0.19], [1, 0.2]], // a short straight snout, then her face broadening, her jowl as wide as her neck
  up: [[0, 0.05], [0.1, 0.052], [0.2, 0.062], [0.32, 0.09], [0.55, 0.125], [0.7, 0.14], [0.85, 0.135], [1, 0.11]], // her poll falling into her neck's top line // a brow rising off the snout
  down: [[0, 0.05], [0.1, 0.053], [0.2, 0.07], [0.38, 0.13], [0.62, 0.185], [0.85, 0.21], [1, 0.21]],
} as const;

function headRing(s: number): Ring {
  const c = (s > 0.9 ? Math.sqrt(Math.max(0, 1 - ((s - 0.9) / 0.1) ** 2)) : 1) * (1 + 0.07 * Math.min(1, s / 0.4)); // her face 7% fuller than first built, the snout as it was
  return {
    z: HEAD.front - s * HEAD.length, y: 0, w: curve(HEAD.w, s) * c, up: curve(HEAD.up, s) * c, down: curve(HEAD.down, s) * c,
    n: s < 0.4 ? 2.5 : 2.2, slant: 0.25 * Math.max(0, 1 - s / 0.1), // the disc faces a little up, so it stands near upright as her head hangs
  };
}

/** Her head: the long snout with its flat disc, the dished face, the wide cheeks and jowl, her eyes. */
function headGeometry(): THREE.BufferGeometry {
  const sides = 32;
  const rings = Array.from({ length: 32 }, (_, i) => headRing(i / 31));
  const skull = shaded(onto(lathe(rings, sides), 'head'), (_x, y) => 0.78 + 0.22 * Math.min(1, Math.max(0, (y + 0.12) / 0.2)));
  // The disc: a flat fan inside the snout's front ring, mapped flat onto its patch.
  const rim = skull.getAttribute('position');
  const disc: number[] = [];
  const duv: number[] = [];
  const r0 = headRing(0);
  const mid = [0, 0, r0.z];
  const at = (k: number) => [rim.getX(k), rim.getY(k), rim.getZ(k)];
  const flat = (p: number[]) => [0.5 + (p[0] ?? 0) / (r0.w * 2.2), 0.5 + (p[1] ?? 0) / ((r0.up + r0.down) * 1.1)];
  for (let j = 0; j < sides; j++) {
    const a = at(j);
    const b = at(j + 1);
    disc.push(...mid, ...a, ...b); // facing forward
    duv.push(...flat(mid), ...flat(a), ...flat(b));
  }
  const fan = new THREE.BufferGeometry();
  fan.setAttribute('position', new THREE.Float32BufferAttribute(disc, 3));
  fan.setAttribute('uv', new THREE.Float32BufferAttribute(duv, 2));
  fan.computeVertexNormals();
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.SphereGeometry(0.016, 10, 8);
    eye.translate(side * PIG.eye[0], PIG.eye[1], PIG.eye[2]);
    return shaded(onto(eye, 'eye'));
  });
  return bake([skull, shaded(onto(fan, 'disc')), ...eyes]);
}

/**
 * An ear from its root, along +z: a thin leaf, narrow at the root and broad toward its rounded tip, its edges curled down and its tip bent
 * down, mapped flat onto its patch, the outer side (up) on the patch's left half and the inner on its right.
 */
function earGeometry(): THREE.BufferGeometry {
  const geo = shapedSphere(24, 14, (x, y, z) => {
    const t = (z + 1) / 2;
    const X = x * EAR.width * (0.6 + 0.6 * t);
    const edge = (X / EAR.width) ** 2;
    const root = Math.max(0, 0.25 - t) * 0.3; // its root sunk into her poll, so no sky shows under it
    const slab = Math.sign(y) * Math.abs(y) ** 0.3; // squared off, so its edges are as thick as its middle and not a lens's knife edge
    return [X, slab * (0.005 + 0.006 * (1 - t)) - 0.045 * edge - 0.04 * t * t - root, t * EAR.length]; // a 1 cm edge, cupped across and curling down at its tip
  });
  const pos = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const colour: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const outer = normal.getY(i) >= 0;
    uv.setXY(i, (0.5 + pos.getX(i) / (EAR.width * 2.6)) * 0.5 + (outer ? 0 : 0.5), pos.getZ(i) / EAR.length);
    const s = outer ? 0.95 : 0.85;
    colour.push(s, s - 0.02, s - 0.05);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return onto(geo, 'ear');
}

/** Two short toes of a cloven trotter on a horn cap that closes the leg's end, their soles at `ground` in the leg's frame (no dew claws: lying down they read as more claws). */
function trotter(ground: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const toe = shapedSphere(10, 8, (x, y, z) => {
      const front = Math.max(0, z);
      const lean = y > 0 ? 0.35 * front : 0; // the top slopes a little to a blunt toe, not a point (a claw lying down, round 6)
      return [side * (0.011 + 0.002 * front) + x * 0.0115 * (1 - 0.15 * front), Math.max(ground, ground + 0.025 + y * 0.025 - lean * 0.03), 0.008 + z * 0.016]; // wider than long, no wider than her leg, a narrow V cleft between
    });
    parts.push(shaded(onto(toe, 'hoof'), () => 0.6)); // dark horn, so lying down they don't stand out of the mud as pale claws
  }
  const cap = new THREE.SphereGeometry(0.037, 10, 6); // the leg's end closed in horn over the toes, so lying down no open cuff shows
  cap.scale(1, 0.7, 1);
  cap.translate(0, ground + 0.04, 0.012);
  parts.push(shaded(onto(cap, 'hoof'), () => 0.6));
  return parts;
}

/**
 * A leg from just inside her belly down, the knee (fore) or the hock angled back (hind), on a cloven trotter. Her forearm and thigh are her
 * body's full lower flanks, so nothing of the leg stands on her side (a leg from inside her body showed its top as a slab through three rounds).
 */
function legGeometry(hind: boolean): THREE.BufferGeometry {
  const path: ReadonlyArray<readonly [number, number, number, number]> = hind
    ? [[0, 0.1, 0.01, 0.05], [0, 0.03, 0, 0.06], [0, -0.06, -0.025, 0.056], [0, -0.14, -0.05, 0.047], [0, -0.19, -0.04, 0.044], [0, -0.26, -0.01, 0.04], [0, -0.32, 0.012, 0.038]]
    : [[0, 0.1, 0, 0.045], [0, 0.03, 0, 0.055], [0, -0.07, 0.003, 0.054], [0, -0.14, 0.008, 0.049], [0, -0.18, 0.008, 0.051], [0, -0.22, 0.006, 0.044], [0, -0.28, 0.012, 0.04], [0, -0.3, 0.02, 0.038]];
  const ground = -(hind ? PIG.hindLeg[1] : PIG.frontLeg[1]);
  const belly = 0.02; // in the shade of her belly at the top, as her belly is, lit lower down
  const leg = shaded(onto(limb(path, 14), 'leg'), (_x, y) => (y > belly - 0.1 ? 0.7 + 0.22 * Math.min(1, (belly - y) / 0.1) : 0.92));
  return bake([leg, ...trotter(ground)]);
}

/** Her tail from its root: thin, hanging and curling loosely back on itself, with a tassel of white bristles at its end. */
function tailGeometry(): THREE.BufferGeometry {
  const path: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0.01, 0.02, 0.02], [0, 0, -0.05, 0.017], [0, -0.03, -0.11, 0.014], [0, -0.08, -0.14, 0.012], [0.01, -0.14, -0.145, 0.011],
    [0.03, -0.19, -0.12, 0.01], [0.04, -0.21, -0.085, 0.009],
  ];
  const tail = onto(limb(path, 8), 'tail');
  const tassel = new THREE.SphereGeometry(1, 8, 6);
  tassel.scale(0.01, 0.02, 0.01);
  tassel.rotateX(-1.2);
  tassel.translate(0.042, -0.218, -0.068);
  const uv = tassel.getAttribute('uv'); // all on the tassel's end of the patch
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.85 + uv.getY(i) * 0.15);
  return bake([shaded(tail, () => 0.92), shaded(onto(tassel, 'tail'), () => 0.95)]);
}

const geometries = new Map<string, THREE.BufferGeometry>();
/** Each part's geometry, built once and shared. */
function shared(name: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geometries.get(name);
  if (!g) {
    g = make();
    geometries.set(name, g);
  }
  return g;
}

/** The pig as drawn: her root, and the parts that move: the body (lies down), the head (roots, looks), the ears, the legs (fore, then hind) and the tail. */
export interface PigModel {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  ears: Array<{ pivot: THREE.Group, side: number }>;
  legs: THREE.Group[];
  tail: THREE.Group;
}

/** The pigs pigModel has built, by their group, so the look bench can pose one it holds only as a model. */
const BUILT = new WeakMap<THREE.Object3D, PigModel>();

/** A Gloucestershire Old Spot sow (#1398), facing +z with her feet on the ground at her origin: nine meshes in one material. Pose her with `posePig`. */
export function pigModel(): PigModel {
  const mat = pigMaterial();
  const mesh = (geo: THREE.BufferGeometry, name: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const group = new THREE.Group();
  group.name = 'pig';
  const body = new THREE.Group();
  body.add(mesh(shared('body', bodyGeometry), 'pig body'));
  group.add(body);
  const head = new THREE.Group();
  head.add(mesh(shared('head', headGeometry), 'pig head'));
  body.add(head);
  const ears = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * PIG.ear[0], PIG.ear[1], PIG.ear[2]);
    pivot.rotation.order = 'YXZ';
    pivot.add(mesh(shared('ear', earGeometry), 'pig ear')); // a leaf the same either side, turned each its own way
    head.add(pivot);
    return { pivot, side };
  });
  const legs = [PIG.frontLeg, PIG.frontLeg, PIG.hindLeg, PIG.hindLeg].map((at, k) => {
    const leg = new THREE.Group();
    leg.position.set((k % 2 ? 1 : -1) * at[0], at[1], at[2]);
    leg.add(mesh(shared(k < 2 ? 'front leg' : 'hind leg', () => legGeometry(k >= 2)), 'pig leg'));
    body.add(leg);
    return leg;
  });
  const tail = new THREE.Group();
  tail.position.set(TAIL_ROOT[0], TAIL_ROOT[1], TAIL_ROOT[2]);
  tail.add(mesh(shared('tail', tailGeometry), 'pig tail'));
  body.add(tail);
  const model = { group, body, head, ears, legs, tail };
  posePig(model, pigPose({ mode: 'walk', t: 0, phase: 0, pace: 0, look: 0, looking: false }));
  BUILT.set(group, model);
  return model;
}

/** What she is doing, for her pose: her mode (`rest`, `root`, `walk`), the time, her own phase, how fast she goes (m/s), and her look at you (radians, and whether she is). */
export interface PigState { mode: string; t: number; phase: number; pace: number; look: number; looking: boolean }

/**
 * Where her parts go: how far her body is let down (m, lying) and bobs, her head's pitch down and yaw (radians, beyond its rest tilt), how
 * far it is dropped and pushed forward (m), each ear's flop forward (radians), each leg's swing (radians, fore left, fore right, hind left, hind
 * right; + carries the foot back) and lift (m), and her tail's wag and lift (radians).
 */
export interface PigPose {
  drop: number; roll: number; bob: number; headPitch: number; headYaw: number; headDrop: number; headForward: number;
  earFlop: [number, number]; earSplay: [number, number]; earRoll: [number, number]; legSwing: [number, number, number, number]; legTuck: [number, number, number, number]; legLift: [number, number, number, number]; tailWag: number; tailLift: number;
}

/** How far she rolls onto her side to sleep (radians), and how high her middle then lies: half her width at the hams. */
const LIE = 1.45;
const LYING = 0.27;
/** How high her middle is stood, which she rolls about. */
const MIDDLE = 0.55;

/** Steps a second walking: short and quick, a trotting walk in diagonal pairs. */
const STEPS = 2.2;
/** How far her leg swings each way at her walking pace (radians): short steps. */
const SWING = 0.26;

/** Her pose for what she is doing (pure numbers). */
export function pigPose({ mode, t, phase, pace, look, looking }: PigState): PigPose {
  const walking = mode === 'walk' && pace > 0.02;
  const step = (t * STEPS + phase) * Math.PI * 2;
  const amp = walking ? SWING * Math.min(1, pace / 0.7) : 0;
  const pose: PigPose = {
    drop: 0, roll: 0, bob: 0, headPitch: 0, headYaw: 0, headDrop: 0, headForward: 0,
    earFlop: [0, 0], earSplay: [1, 1], earRoll: [0, 0], legSwing: [0, 0, 0, 0], legTuck: [0, 0, 0, 0], legLift: [0, 0, 0, 0], tailWag: 0, tailLift: 0,
  };
  // The tail swishes now and then as a content pig's does, in bouts.
  const bout = Math.max(0, Math.sin(t * 0.8 + phase * 3));
  pose.tailWag = 0.45 * Math.sin(t * 7 + phase) * bout;
  if (mode === 'rest') { // asleep flat on her side, legs out, as a sow sleeps; her head lifts off the ground to look at you
    pose.roll = LIE;
    pose.legSwing = [-0.25, -0.2, 0.25, 0.3];
    pose.legTuck = [-0.08, -0.3, -0.08, -0.3]; // the upper pair let down onto the lower
    pose.earFlop = [-0.2, -0.2]; // both ears laid forward along her face
    pose.earSplay = [0, 0];
    pose.earRoll = [1.4, 1.4]; // turned flat against it, the upper one on her cheek and the lower between her cheek and the ground, neither standing free
    pose.headPitch = looking ? -0.2 : 0.05;
    pose.headYaw = looking ? 0.2 : -0.28;
    pose.tailWag *= 0.3;
    return pose;
  }
  if (walking) {
    const s = Math.sin(step);
    const c = Math.cos(step);
    pose.legSwing = [amp * s, -amp * s, -amp * s, amp * s]; // near fore with off hind
    pose.legLift = [0.035 * Math.max(0, -c), 0.035 * Math.max(0, c), 0.035 * Math.max(0, c), 0.035 * Math.max(0, -c)];
    pose.bob = -0.008 * Math.cos(step * 2);
    pose.headPitch = 0.05 * Math.sin(step * 2);
    pose.headYaw = 0.06 * s;
    const bounce = 0.12 * Math.sin(step * 2 - 0.8); // her ears bounce a beat behind her steps
    pose.earFlop = [bounce, 0.12 * Math.sin(step * 2 - 1.1)];
    pose.tailLift = 0.25;
    pose.tailWag = 0.3 * Math.sin(step * 2);
  }
  if (mode === 'root') {
    const shove = Math.max(0, Math.sin(t * 4.5 + phase)); // her snout shoved forward and up through the ground in short nudges
    pose.headDrop = 0.19;
    pose.headForward = 0.05;
    pose.headPitch = 0.8 - 0.1 * shove;
    pose.headYaw = 0.25 * Math.sin(t * 1.3 + phase);
    pose.earFlop = [0.17 + 0.08 * Math.sin(t * 4.5 + phase - 0.5), 0.17 + 0.08 * Math.sin(t * 4.5 + phase - 0.8)]; // forward over her face, swinging with each shove
    const shuffle = 0.07 * Math.sin(t * 1.1 + phase);
    pose.legSwing = [shuffle, -shuffle, -shuffle, shuffle];
  }
  if (looking) { // head up and round to you, ears lifted a little
    pose.headDrop = 0;
    pose.headForward = 0;
    pose.headPitch = -0.22;
    pose.headYaw = look;
    pose.earFlop = [-0.1, -0.08]; // lifted a little, still over her eyes
  }
  return pose;
}

/** Puts a pose on a model made by `pigModel`. */
export function posePig(model: PigModel, pose: PigPose): void {
  model.body.rotation.z = pose.roll; // onto her side, her middle let down to lie on the ground
  model.body.position.set(MIDDLE * Math.sin(pose.roll), pose.bob - pose.drop + LYING * (1 - Math.cos(pose.roll)), 0);
  model.head.position.set(PIG.head[0], PIG.head[1] - pose.headDrop, PIG.head[2] + pose.headForward);
  model.head.rotation.set(PIG.headTilt + pose.headPitch, pose.headYaw, 0, 'YXZ');
  model.ears.forEach((e, k) => {
    const splay = pose.earSplay[k] ?? 1;
    e.pivot.rotation.set(EAR.pitch + (pose.earFlop[k] ?? 0), e.side * EAR.yaw * splay, -e.side * (EAR.roll * splay + (pose.earRoll[k] ?? 0)));
  });
  const base = [PIG.frontLeg[1], PIG.frontLeg[1], PIG.hindLeg[1], PIG.hindLeg[1]];
  model.legs.forEach((leg, k) => {
    leg.rotation.set(pose.legSwing[k] ?? 0, 0, pose.legTuck[k] ?? 0);
    leg.position.y = (base[k] ?? 0) + (pose.legLift[k] ?? 0);
  });
  model.tail.rotation.set(pose.tailLift, 0, pose.tailWag);
}

const benchPose = (name: string, state: PigState, turn = 0) => ({
  name,
  pose(model: THREE.Object3D): void {
    const pig = BUILT.get(model);
    if (!pig) throw new TypeError('the bench handed the pig\'s pose something pigModel did not build');
    posePig(pig, pigPose(state));
    model.rotation.y = turn; // turned, for the bench's sides to show her three-quarters
  },
});

/** How the look bench poses the pig (#2155, debug/benchPieces.ts): stood, mid-step, rooting, looking up at you, lying down, and stood turned an eighth. */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  benchPose('stand', { mode: 'walk', t: 0, phase: 0, pace: 0, look: 0, looking: false }),
  benchPose('walk', { mode: 'walk', t: 0.12, phase: 0, pace: 0.7, look: 0, looking: false }),
  benchPose('root', { mode: 'root', t: 0, phase: 0, pace: 0, look: 0, looking: false }),
  benchPose('look', { mode: 'walk', t: 0, phase: 0, pace: 0, look: 0.5, looking: true }),
  benchPose('rest', { mode: 'rest', t: 0, phase: 0, pace: 0, look: 0, looking: false }),
  benchPose('quarter', { mode: 'walk', t: 0, phase: 0, pace: 0, look: 0, looking: false }, Math.PI / 4),
];

/** What the pig's kit holds (#1895, world/kits/catalogue.ts): the farm animals' pig, built from the same parts as the hens. */
export const KIT: Kit = {
  name: 'Farm animals: the pig',
  about: 'The orchard\'s pig, built as the hens are (farmAnimals.ts) from the animal parts: a Gloucestershire Old Spot sow on one painted atlas',
  pieces: [
    {
      name: 'pigModel',
      takes: 'nothing',
      about: 'A Gloucestershire Old Spot sow about 1.5 m long and 0.8 m high, facing +z: deep round body, lop ears over her eyes, a short broad snout with a flat wet disc, short legs on cloven trotters, a curled tail, mud on her legs and belly; posed with pigPose and posePig',
      sample: (): THREE.Object3D => pigModel().group,
    },
    {
      name: 'pigTexture',
      takes: 'nothing',
      about: 'The pig\'s painted atlas: pinkish white skin, white bristles, black spots, mud, pink ears, the snout\'s disc and nostrils, horn trotters, the tail\'s tassel',
      sample: () => texturePanel(pigTexture()),
    },
  ],
  helpers: {
    pigPose: 'returns numbers: where the pig\'s parts go for what she is doing',
    posePig: 'puts a pose on a pig made by pigModel',
  },
};
