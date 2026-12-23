// The farm's animals (#1397): one procedural build for them, so the hens, the pig (#1398) and the sheep (#885) are made the same way and none
// is a set of balls. Each animal is a few moving parts (a body, a neck and head, wings, legs) baked from shaped primitives into one geometry a
// part, all on one painted atlas a breed (the feathers, the comb, the scaly legs, the beak and the eye in their own patches of it), so an animal
// is a handful of draw calls and one material. How it moves is a pose worked out from what it is doing (pure numbers, `henPose`), put on the
// model by `poseHen`; world/farmAnimals.ts says what it is doing and world/farmAnimalsView.ts draws it.
//
//   henModel(breed)          a British backyard hen, about 40 cm tall, facing +z with her feet on y = 0: a rust-red hybrid, a speckled one or a
//                            white Light Sussex (`HEN_BREEDS`), all hens (a small single comb, a short tail), no cockerel
//   henTexture(breed)        the hen's painted atlas: layered feathers brown with darker edges (white with a black-laced neck and black tail for
//                            the Sussex, white-tipped for the speckled), the red comb and wattles, yellow scaly legs, the beak, the eye
//   henPose(state)           where her parts go for what she is doing: the head held then jerked forward as she walks, dipped to the ground to
//                            peck, the legs stepping, the wings out when she runs
//   poseHen(model, pose)     puts a pose on a model

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { texturePanel, type Kit } from './catalogue.ts';

type Ctx = CanvasRenderingContext2D;
type Random = () => number;

/** A hen's breed: her feathers' colours, her legs' and her beak's. */
export interface HenBreed {
  /** What she is, in a line. */
  about: string;
  /** The body's feathers: each one's middle, its edge, and the shaft down it; `tip` a pale spot at the end of most (the speckled one's). */
  body: { base: string, edge: string, shaft: string, tip?: string };
  /** The neck's long pointed hackles: their middle, their edge (the Sussex's black laced with white), and how much of each the edge takes. */
  hackle: { base: string, edge: string, rim: number, toHead: number, throat: number };
  /** The head's small feathers. */
  head: string;
  /** The tail's feathers and their edge. */
  tail: { base: string, edge: string };
  /**
   * The folded wing: its coverts (the small feathers of its bow and the bar across it), its secondaries (the long feathers whose tips show
   * along its lower back edge) with the rim at their tips, and the primaries' tips just showing behind them.
   */
  wing: { coverts: string, flight: string, flightEdge: string, primaries: string };
  legs: string;
  beak: string;
}

/** The hens' breeds (#1397): what a British backyard keeps. */
export const HEN_BREEDS = {
  hybrid: {
    about: 'a rust-red hybrid layer (the commonest backyard hen): chestnut feathers with darker edges, a golden neck, pale in the tail and wing, yellow legs',
    body: { base: '#a2562b', edge: '#7c3c1c', shaft: '#c08550' },
    hackle: { base: '#9a4e22', edge: '#b8743a', rim: 0.2, toHead: 0.18, throat: 0 }, // ginger streaked lighter, richer than her body (the photographs): straw read as a lampshade
    head: '#b8743a',
    tail: { base: '#8a4520', edge: '#5c2c12' }, // chestnut close to her body, edged darker (Jamie, 23 December 2026)
    wing: { coverts: '#9a4e26', flight: '#8a4420', flightEdge: '#5e2c12', primaries: '#6e3418' }, // no cream: it read as stripes at the wing's end
    legs: '#d8a838',
    beak: '#d7b350',
  },
  speckled: {
    about: 'a speckled hybrid: near-black feathers each tipped with a white speckle, a bronze-flecked neck, pale legs',
    body: { base: '#31241e', edge: '#17110e', shaft: '#4a3a30', tip: '#eee8da' },
    hackle: { base: '#17110e', edge: '#9a7848', rim: 0.06, toHead: 0, throat: 0 }, // black, each edged thin gold (a quarter of it at most) // near-black, bronze only in a thin edge (a wide one read as a tan leopard collar)
    head: '#3a2c24',
    tail: { base: '#1e1714', edge: '#6a5a4c' },
    wing: { coverts: '#33251f', flight: '#2a201b', flightEdge: '#6e5c4a', primaries: '#1a1412' },
    legs: '#d9c79c',
    beak: '#c9ae78',
  },
  sussex: {
    about: 'a Light Sussex: white, her neck\'s hackles black laced with white, a black tail and black in her wing, pale legs',
    body: { base: '#efebe0', edge: '#cfc7b4', shaft: '#f8f6ef' },
    hackle: { base: '#1c1c1e', edge: '#e9e5d9', rim: 0.25, toHead: 0.18, throat: 0.5 }, // a black stripe down each, white either side; her throat white
    head: '#ece8dd',
    tail: { base: '#1c1d20', edge: '#5a5e62' }, // black with a green-grey sheen at the edges, so its feathers read and it is not a black slab
    wing: { coverts: '#ebe6da', flight: '#e4dfd2', flightEdge: '#2a2a2c', primaries: '#d8d3c6' }, // white, black only in thin lines at the tips
    legs: '#e8d6ae',
    beak: '#e2cc96',
  },
} satisfies Record<string, HenBreed>;

export type HenBreedName = keyof typeof HEN_BREEDS;
export const HEN_BREED_NAMES: readonly HenBreedName[] = ['hybrid', 'speckled', 'sussex'];

/** Each part's patch of the atlas, [u0, v0, u1, v1]: the body's runs the whole width so it wraps round her without a seam. */
const ATLAS = {
  body: [0, 0.5, 1, 1],
  wing: [0, 0.25, 0.5, 0.5],
  tail: [0.5, 0.25, 1, 0.5],
  hackle: [0, 0.125, 0.5, 0.25],
  comb: [0.5, 0.125, 0.75, 0.25],
  leg: [0.75, 0.125, 1, 0.25],
  beak: [0, 0, 0.25, 0.125],
  eye: [0.25, 0, 0.375, 0.125],
  head: [0.5, 0, 1, 0.125],
} as const satisfies Record<string, readonly [number, number, number, number]>;
type Patch = keyof typeof ATLAS;

const SIZE = 512;

/**
 * An #rrggbb colour lightened (f > 1) or darkened (f < 1), as #rrggbb again, so a tint can be tinted (an rgb() string here once came out
 * NaN when tinted again, which the canvas ignores, leaving the last colour: the black net over round three's heads).
 */
function tint(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

/** The patch's rectangle on the canvas in pixels: x, y (from the top), w, h. */
function px(patch: Patch): [number, number, number, number] {
  const [u0, v0, u1, v1] = ATLAS[patch];
  return [u0 * SIZE, (1 - v1) * SIZE, (u1 - u0) * SIZE, (v1 - v0) * SIZE];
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
 * One feather, its tip down: the whole shape in its edge colour, its middle over that drawn a little smaller and higher so the edge shows as a
 * darker rim round the tip, and its shaft. `long` stretches it (a hackle, a flight feather); `tip` a pale speckle at its end.
 */
type FeatherColours = { base: string, edge: string, shaft?: string, tip?: string, rim?: number };

function feather(g: Ctx, random: Random, cx: number, cy: number, rx: number, ry: number, c: FeatherColours): void {
  const f = 0.9 + random() * 0.2;
  const rim = c.rim ?? 0.2; // how much of the feather its edge takes: the lower part of each is all that shows below the row laid over it
  g.fillStyle = tint(c.edge, f);
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = tint(c.base, f);
  g.beginPath();
  g.ellipse(cx, cy - ry * rim * 0.8, rx * (1 - rim), ry * (1 - rim * 0.9), 0, 0, Math.PI * 2);
  g.fill();
  if (c.shaft) {
    g.strokeStyle = tint(c.shaft, f);
    g.lineWidth = Math.max(0.6, rx * 0.12);
    g.beginPath();
    g.moveTo(cx, cy - ry);
    g.lineTo(cx + (random() - 0.5) * rx * 0.3, cy + ry * 0.55);
    g.stroke();
  }
  if (c.tip && random() < 0.6) { // a speckle, small and uneven, not a polka dot on every feather (round two's read as a guinea fowl)
    const r = 0.14 + random() * 0.16;
    g.fillStyle = c.tip;
    g.beginPath();
    g.ellipse(cx + (random() - 0.5) * rx * 0.5, cy + ry * (0.5 + random() * 0.2), rx * r, ry * r * 0.7, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * Rows of feathers over a patch, tips down, the bottom row drawn first and each row above laid over the roots of the one below, so what
 * shows of each is its tip (its rim, its speckle), as on a bird; the rows staggered by half a feather. `wrap` draws them again a patch's
 * width either side, so a patch that wraps round her has no seam.
 */
function featherRows(
  g: Ctx, random: Random, patch: Patch, w: number, rowH: number, c: FeatherColours, wrap = false,
  band: readonly [number, number] = [-1, 2],
): void {
  // `band` keeps to rows whose middles lie that far down the patch (0 its top, 1 its bottom), so a band of them ends in whole tips
  inPatch(g, patch, (x, y, pw, ph) => {
    let row = 0;
    for (let cy = Math.min(y + ph + rowH, y + ph * band[1]); cy > Math.max(y - rowH * 2, y + ph * band[0]); cy -= rowH, row++) {
      for (let cx = x - w + (row % 2) * (w / 2); cx < x + pw + w; cx += w) {
        const jx = cx + (random() - 0.5) * w * 0.25;
        const jy = cy + (random() - 0.5) * rowH * 0.3;
        for (const dx of wrap ? [-pw, 0, pw] : [0]) feather(g, random, jx + dx, jy, w * 0.62, rowH * 1.25, c);
      }
    }
  });
}

/**
 * Long feathers lying side by side along a patch, pointing toward its left (the rear, on a wing) or down (a hackle, a tail feather), each
 * edged: the flight feathers of a wing, a tail's feathers, the neck's hackles.
 */
function longFeathers(g: Ctx, random: Random, patch: Patch, count: number, c: { base: string, edge: string }, along: 'down' | 'left'): void {
  inPatch(g, patch, (x, y, pw, ph) => {
    g.fillStyle = tint(c.edge, 0.9);
    g.fillRect(x, y, pw, ph);
    const across = along === 'down' ? pw : ph;
    const span = along === 'down' ? ph : pw;
    const step = across / count;
    // Each feather from its root (the patch's far end) toward its tip, a little shorter than the one beside it so their rounded ends step,
    // a thin rim of its edge colour round it and a dark line where it lies over the next.
    for (let k = -1; k <= count; k++) {
      const a = (k + 0.5) * step + (random() - 0.5) * step * 0.15;
      const len = span * (1.05 - 0.22 * ((k + 1) % 3) / 2 - random() * 0.06);
      const f = 0.88 + random() * 0.22;
      const vane = (w: number, inset: number, colour: string) => {
        g.fillStyle = colour;
        g.beginPath();
        if (along === 'down') g.ellipse(x + a, y + len / 2 - inset, w, len / 2 + span * 0.1, 0, 0, Math.PI * 2);
        else g.ellipse(x + pw - len / 2 + inset, y + a, len / 2 + span * 0.1, w, 0, 0, Math.PI * 2);
        g.fill();
      };
      vane(step * 0.62, 0, tint(c.edge, 0.45 * f));
      vane(step * 0.56, 1.2, tint(c.edge, f));
      vane(step * 0.44, 3.5, tint(c.base, f));
      if (along === 'down') { // its shaft, a paler line down its middle (round ten's black tails read flat)
        g.strokeStyle = tint(c.edge, 1.3 * f);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + a, y);
        g.lineTo(x + a, y + len * 0.92);
        g.stroke();
      }
    }
  });
}

/** Scales: rows of overlapping rounded plates in `colour`, darker between, for a hen's shanks and toes. */
function scales(g: Ctx, random: Random, colour: string): void {
  inPatch(g, 'leg', (x, y, pw, ph) => {
    g.fillStyle = tint(colour, 0.82); // the lines between them soft, small plates and not a corn cob's rows
    g.fillRect(x, y, pw, ph);
    const rowH = 5;
    for (let row = 0, cy = y; cy < y + ph + rowH; cy += rowH, row++) {
      for (let cx = x + (row % 2) * 3.5 + (random() - 0.5) * 2; cx < x + pw + 8; cx += 7 + random() * 1.5) {
        g.fillStyle = tint(colour, 0.94 + random() * 0.12);
        g.beginPath();
        g.ellipse(cx, cy, 3.3, 2.5, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/**
 * The neck's hackles (their third way, #955): long narrow pointed feathers in rows down her neck, each laid over the roots of the row below,
 * their tips toward her shoulders, each in its edge colour with its middle down it in its base (`rim` of its width the edge takes each side):
 * streaks down her neck as a hen's are, where rows of round-ended feathers read as a lattice.
 */
function hackles(g: Ctx, random: Random, c: { base: string, edge: string, rim: number, toHead: number, throat: number }): void {
  const lancet = (cx: number, tip: number, hw: number, len: number, colour: string) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(cx, tip);
    g.quadraticCurveTo(cx + hw * 1.7, tip - len * 0.45, cx + hw * 0.5, tip - len);
    g.lineTo(cx - hw * 0.5, tip - len);
    g.quadraticCurveTo(cx - hw * 1.7, tip - len * 0.45, cx, tip);
    g.fill();
  };
  inPatch(g, 'hackle', (x, y, pw, ph) => {
    g.fillStyle = tint(c.base, 0.7);
    g.fillRect(x, y, pw, ph);
    const w = 7;
    const rowH = 9;
    let row = 0;
    for (let tip = y + ph + rowH; tip > y - rowH; tip -= rowH, row++) { // the bottom row first, so each row above lies over its roots
      for (let cx = x - w + (row % 2) * (w / 2); cx < x + pw + w; cx += w) {
        const jx = cx + (random() - 0.5) * w * 0.3;
        const jt = tip + (random() - 0.5) * rowH * 0.3;
        const len = 34 * (0.85 + random() * 0.3);
        const f = 0.88 + random() * 0.24;
        for (const dx of [-pw, 0, pw]) { // the patch wraps round her neck
          lancet(jx + dx, jt, w * 0.6, len, tint(c.edge, f));
          // u 0 (and 1) is her throat and the cape's breast: its front third all edge where the breed's throat is (the Sussex's white)
          const front = Math.min(1, Math.max(0, (Math.cos((Math.PI * 2 * (jx + dx - x)) / pw) - 0.4) / 0.4));
          const rim = Math.min(0.5, c.rim + c.toHead * Math.max(0, 1 - (jt - y) / ph) + c.throat * front);
          // the middle running nearly to the tip, so the edge colour is a thin rim and not every tip
          lancet(jx + dx, jt - len * 0.02, w * 0.6 * (1 - 2 * rim), len * 0.96, tint(c.base, f));
        }
      }
    }
  });
}

/** Paints a breed's whole atlas. Draws from its own stream, so a breed's feathers are the same every time and move nothing else. */
function paintHen(g: Ctx, b: HenBreed, random: Random): void {
  g.fillStyle = b.body.base;
  g.fillRect(0, 0, SIZE, SIZE);
  featherRows(g, random, 'body', 13, 9, b.body, true); // small, so she reads as feathered and not as a pine cone (18 by 12 did, the critic said)
  // The folded wing (u back to front, v bottom to top), laid as on a hen: the primaries' tips at the very back, the secondaries over them
  // with their rounded tips stepping along the lower back edge, the wing bar's row of coverts over their roots, the bow's small coverts on top.
  inPatch(g, 'wing', (x, y, pw, ph) => {
    g.fillStyle = tint(b.wing.coverts, 0.8);
    g.fillRect(x, y, pw, ph);
    // a long feather from its root (off the patch's front) back to a rounded tip at `tipX`, centred at `cy`, `hh` half its width
    const quill = (tipX: number, cy: number, hh: number, colour: string, rim: string) => {
      const capsule = (tx: number, r: number, c: string) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x + pw + 4, cy - r);
        g.lineTo(tx + r, cy - r);
        g.arc(tx + r, cy, r, -Math.PI / 2, Math.PI / 2, true);
        g.lineTo(x + pw + 4, cy + r);
        g.closePath();
        g.fill();
      };
      capsule(tipX - 1, hh * 1.15, tint(colour, 0.5)); // the dark line where it lies over the next
      capsule(tipX, hh, rim); // the rim round its tip
      capsule(tipX + 3.5, hh * 0.86, colour);
      g.strokeStyle = tint(colour, 1.2);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(tipX + 6, cy + hh * 0.15);
      g.lineTo(x + pw, cy + hh * 0.3);
      g.stroke();
    };
    const n = 6;
    const band = ph * 0.62;
    const h = band / n;
    for (let k = 0; k < 3; k++) quill(x + pw * (0.01 + 0.04 * k), y + ph - h * (0.7 + 0.9 * k), h * 0.62, b.wing.primaries, tint(b.wing.primaries, 0.8));
    for (let k = 0; k < n; k++) { // the bottom one first, each above laid over its top edge, its tip a little further forward
      const tipX = x + pw * (0.08 + 0.075 * k + random() * 0.025);
      quill(tipX, y + ph - h * (k + 0.55), h * 0.68, tint(b.wing.flight, 0.94 + random() * 0.12), b.wing.flightEdge);
    }
    featherRows(g, random, 'wing', 24, 13, { base: b.wing.coverts, edge: b.body.edge, shaft: b.body.shaft }, false, [0.22, 0.4]); // the wing bar
    featherRows(g, random, 'wing', 16, 10, { base: b.wing.coverts, edge: b.body.edge, shaft: b.body.shaft, tip: b.body.tip }, false, [-0.5, 0.2]); // the bow
  });
  longFeathers(g, random, 'tail', 12, b.tail, 'down'); // six a side of the closed tail, round which the patch wraps
  hackles(g, random, b.hackle);
  featherRows(g, random, 'head', 9, 6, { base: b.head, edge: tint(b.head, 0.9), tip: b.body.tip });
  inPatch(g, 'comb', (x, y, pw, ph) => { // red, mottled, with a sheen
    g.fillStyle = '#b4241c';
    g.fillRect(x, y, pw, ph);
    for (let k = 0; k < 120; k++) {
      g.fillStyle = random() < 0.5 ? 'rgba(120,14,12,0.35)' : 'rgba(225,90,80,0.25)';
      g.beginPath();
      g.arc(x + random() * pw, y + random() * ph, 1 + random() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
  scales(g, random, b.legs);
  inPatch(g, 'beak', (x, y, pw, ph) => { // horn, darker toward its tip (the patch's top)
    const grad = g.createLinearGradient(0, y, 0, y + ph);
    grad.addColorStop(0, tint(b.beak, 0.62));
    grad.addColorStop(0.4, b.beak);
    grad.addColorStop(1, tint(b.beak, 1.08));
    g.fillStyle = grad;
    g.fillRect(x, y, pw, ph);
  });
  inPatch(g, 'eye', (x, y, pw, ph) => { // the pole of the eyeball (the patch's top) is the pupil, then the orange iris, then the lid's dark
    g.fillStyle = '#2a1c12';
    g.fillRect(x, y, pw, ph);
    g.fillStyle = '#d0782a';
    g.fillRect(x, y, pw, ph * 0.42);
    g.fillStyle = '#0c0a08';
    g.fillRect(x, y, pw, ph * 0.17);
  });
}

const atlases = new Map<HenBreedName, THREE.CanvasTexture>();
/** A breed's atlas (`HEN_BREEDS`), painted once and shared. */
export function henTexture(breed: HenBreedName): THREE.CanvasTexture {
  let t = atlases.get(breed);
  if (!t) {
    const random = streamFor(`hen feathers ${breed}`);
    t = canvasTexture(SIZE, SIZE, (g) => paintHen(g, HEN_BREEDS[breed], random));
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    atlases.set(breed, t);
  }
  return t;
}

const materials = new Map<HenBreedName, THREE.MeshStandardMaterial>();
/** A breed's one material: its atlas, matt, its parts shaded by their vertex colours (darker under her). One shared; never change or dispose of it. */
function henMaterial(breed: HenBreedName): THREE.MeshStandardMaterial {
  let m = materials.get(breed);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: henTexture(breed), roughness: 1, metalness: 0, vertexColors: true }); // fully matt: feathers have no sheen to catch (the critic saw vinyl at 0.93)
    m.name = `hen ${breed}`;
    materials.set(breed, m);
  }
  return m;
}

/** `geo`'s own uvs (0..1) squeezed into a patch of the atlas, a little inside its edges so the next patch never bleeds in (not across, for the body, which wraps). */
function onto(geo: THREE.BufferGeometry, patch: Patch): THREE.BufferGeometry {
  const [u0, v0, u1, v1] = ATLAS[patch];
  const mu = patch === 'body' ? 0 : 0.006;
  const mv = 0.006;
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + mu + uv.getX(i) * (u1 - u0 - mu * 2), v0 + mv + uv.getY(i) * (v1 - v0 - mv * 2));
  return geo;
}

/** Light reaching each vertex (as its colour): `shade(y)` of its height in the part's frame, 1 where the sky reaches. */
function shaded(geo: THREE.BufferGeometry, shade: (x: number, y: number, z: number) => number = () => 1): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const c: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const s = shade(pos.getX(i), pos.getY(i), pos.getZ(i));
    c.push(s, s - 0.03 * (1 - s), s - 0.1 * (1 - s)); // shade a little warm, so a white hen goes warm grey under her and not green-grey
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

/** Parts baked into one geometry: each made non-indexed with only position, normal, uv and colour, so any mix merges. */
function bake(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ready = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(ready);
  if (!merged) throw new Error('the hen\'s parts would not merge');
  return merged;
}

/** A sphere of radius 1 reshaped point by point by `shape` (given the unit sphere's point), its normals worked out again. */
function shapedSphere(ws: number, hs: number, shape: (x: number, y: number, z: number) => [number, number, number], poles?: THREE.Vector3): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, ws, hs);
  // `poles` turns the sphere first so its poles (where its uvs pinch) point that way and its uvs' rows run round that axis: the body's
  // poles go under her neck and under her tail, where they are hidden, and its feathers lie pointing back along her.
  if (poles) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), poles.clone().normalize()));
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = shape(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A tapered tube from `a` to `b` (each [x, y, z]), `ra` and `rb` its radii at each end, `sides` round and `rings` along, open at both ends:
 * the neck, a shank, a toe. Its uvs run round it (u) and from `a` to `b` (v).
 */
function tube(a: readonly number[], b: readonly number[], ra: number, rb: number, sides: number, rings = 1): THREE.BufferGeometry {
  const [ax = 0, ay = 0, az = 0] = a;
  const [bx = 0, by = 0, bz = 0] = b;
  const len = Math.hypot(bx - ax, by - ay, bz - az);
  const geo = new THREE.CylinderGeometry(rb, ra, len, sides, rings, true);
  geo.translate(0, len / 2, 0);
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  geo.translate(ax, ay, az);
  return geo;
}

/** Where the hen's moving parts hang from, in metres from her feet (her middle under her, facing +z). */
export const HEN = {
  /** her hip: the body pivots here to tip forward for a peck */
  hip: [0, 0.135, 0],
  /** the base of her neck, from the hip */
  neck: [0, 0.085, 0.085],
  /** her head's middle, from the base of her neck */
  head: [0, 0.132, 0.072],
  /** each leg's top, inside the fluff of her thigh, from her middle under her (and mirrored) */
  leg: [0.04, 0.135, 0.008],
  /** each wing's shoulder, from the hip (and mirrored) */
  wing: [0.074, 0.13, 0.07],
  /** the length of her leg from its top to the ground */
  legLength: 0.135,
} as const;

/** A hen as drawn: her root, and the parts that move: the body (tips to peck), the neck (dips), the head (jerks), the wings and the legs. */
export interface HenModel {
  group: THREE.Group;
  body: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  wings: Array<{ pivot: THREE.Group, side: number }>;
  legs: THREE.Group[];
}

/**
 * Her trunk's shape: the point of her body's surface in the direction (x, y, z) from its middle (a unit vector, +z forward), before it is
 * tipped forward and set on her hip (`trunkPoint`). Narrower toward the tail, full at the breast, the rear up, and her belly and thighs one
 * soft mass hanging low between her legs, so her legs come out of feathers (round one's thighs were a ball each and read as two eggs; round
 * two's belly a saucer stuck under her).
 */
function trunkShape(x: number, y: number, z: number): [number, number, number] {
  const rear = Math.max(0, -z);
  const front = Math.max(0, z);
  const w = 0.096 * (1 - 0.22 * rear ** 1.5) * (1 + 0.06 * front * Math.max(0, -y));
  const belly = Math.max(0, -y) * 0.042 * Math.max(0, 1 - 1.3 * z * z);
  const yy = y * 0.084 - belly + rear ** 1.6 * 0.055 * (y > 0 ? 1 : 0.55) + front * Math.max(0, -y) * -0.012;
  const zz = z * 0.158 + front * Math.max(0, -y) * 0.022;
  return [x * w, yy, zz];
}
/** How far her trunk is tipped forward, and where its middle sits from her hip. */
const TRUNK = { tip: 0.16, at: [0, 0.084, -0.008] } as const;
/** Her trunk's surface in direction (x, y, z) from its middle, pushed out by `lift` of its radius, from her hip. */
function trunkPoint(x: number, y: number, z: number, lift = 0): THREE.Vector3 {
  const [px, py, pz] = trunkShape(x, y, z);
  const p = new THREE.Vector3(px, py, pz).multiplyScalar(1 + lift);
  p.applyAxisAngle(new THREE.Vector3(1, 0, 0), TRUNK.tip);
  return p.add(new THREE.Vector3(TRUNK.at[0], TRUNK.at[1], TRUNK.at[2]));
}

/**
 * A fringe of feathers laid over her trunk round a point on it (`axis`, a direction from the trunk's middle before it is tipped), out to
 * `reach` radians from it, its edge cut into `tips` points that step in and out, standing `liftIn` of the trunk's radius proud at its middle
 * and `liftOut` at its edge: her hackle falling over her shoulders round the neck's root, her saddle's feathers round the tail's. Its uvs
 * run round it (u) and in from its edge (v 0 at the tips, so a patch's feathers point out from the middle).
 */
function fringe(axis: THREE.Vector3, reach: number, tips: number, liftIn: number, liftOut: number): THREE.BufferGeometry {
  const a = axis.clone().normalize();
  const e1 = new THREE.Vector3(1, 0, 0).cross(a).normalize();
  const e2 = a.clone().cross(e1).normalize();
  const N = tips * 2;
  const M = 5;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= N; i++) {
    const phi = (i / N) * Math.PI * 2;
    const edge = reach * (i % 2 ? 0.9 : 1); // a tip, then a shallow notch between two (deeper read as a paper-cut edge)
    for (let j = 0; j <= M; j++) {
      const f = j / M; // 0 at the middle, 1 at the edge
      const theta = edge * f;
      const d = a.clone().multiplyScalar(Math.cos(theta)).addScaledVector(e1, Math.cos(phi) * Math.sin(theta)).addScaledVector(e2, Math.sin(phi) * Math.sin(theta));
      const p = trunkPoint(d.x, d.y, d.z, liftIn + (liftOut - liftIn) * f);
      pos.push(p.x, p.y, p.z);
      uv.push(i / N, 1 - f);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const p = i * (M + 1) + j;
      const q = p + M + 1;
      index.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // facing out from her: check one triangle away from the middle against the way out from the trunk's middle, and turn them all if it faces in
  const at = (k: number) => new THREE.Vector3(pos[k * 3] ?? 0, pos[k * 3 + 1] ?? 0, pos[k * 3 + 2] ?? 0);
  const [k0 = 0, k1 = 0, k2 = 0] = index.slice(3, 6);
  const n = at(k1).sub(at(k0)).cross(at(k2).sub(at(k0)));
  const out = at(k0).sub(new THREE.Vector3(TRUNK.at[0], TRUNK.at[1], TRUNK.at[2]));
  if (n.dot(out) < 0) for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2] ?? 0, index[k + 1] ?? 0];
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Her body, from her hip: a round full body tipped forward with its rear up, her belly low between her legs and her tail's feathers up at the back. */
function bodyGeometry(): THREE.BufferGeometry {
  const [, hy] = HEN.hip;
  const shade = (_x: number, y: number) => 0.62 + 0.38 * Math.min(1, Math.max(0, (y + hy - 0.15) / 0.14)); // darker under her
  // its poles under her neck and straight under her between her legs (round three's under her tail showed from behind as a pinwheel)
  const trunk = shapedSphere(22, 16, trunkShape, new THREE.Vector3(0, 0.97, 0.25));
  trunk.rotateX(TRUNK.tip); // tipped forward
  trunk.translate(TRUNK.at[0], TRUNK.at[1], TRUNK.at[2]);
  onto(trunk, 'body');
  shaded(trunk, shade);
  const parts = [trunk];
  // Her hackle falling over her shoulders and breast round the neck's root, in points, so the neck grows out of feathers and not out of a
  // collar (the critic's lampshade); and her saddle's feathers round the tail's root, so the tail grows out from under them.
  const cape = fringe(new THREE.Vector3(0, 0.8, 0.6), 0.5, 20, 0.15, -0.012); // a mound the neck goes into, its points tucked under her surface (lying on her, they read as a hem and a bib)
  onto(cape, 'hackle');
  parts.push(shaded(cape, shade));
  // small and low, its edge all but into her: wider and prouder it read as a cap a third her size with a hard rim (the recheck)
  const saddle = fringe(new THREE.Vector3(0, 0.45, -0.89), 0.44, 10, 0.07, 0.004);
  onto(saddle, 'body');
  parts.push(shaded(saddle, shade));
  // The tail. The third way of building it (#955, Jamie agreed 23 December 2026): the first, ten flat blades splayed apart, read as cards
  // stuck on her rump; the second, one closed wedge, as a painted block from behind and a box from the side. A hen's tail is two fans of stiff
  // feathers, one each side, meeting low at her rump and opening upward into an upturned V with a gap between, each fan closed (its feathers
  // overlap) with their tips stepped. So each feather is a blade of its own, five a side fanned from 22 to 58 degrees up, their roots
  // together under the saddle's feathers. From behind the two fans are a tent (round ten's opened into a V and read as two card edges): the
  // upper feathers' tips meet over her middle, the lower ones' further out, and each feather lies in its fan's face, which slopes out and
  // down, so they overlap into one surface.
  for (const s of [-1, 1]) {
    const face = new THREE.Vector3(s, 0.3, 0).normalize();
    for (let k = 0; k < 5; k++) {
      const up = 0.38 + 0.16 * k;
      const length = [0.09, 0.1, 0.11, 0.118, 0.122][k] ?? 0.11; // the tips stepping up evenly to the top
      const from = new THREE.Vector3(s * 0.006, 0.124, -0.098);
      const tipX = s * (0.016 - 0.003 * k);
      const dir = new THREE.Vector3((tipX - from.x) / length, Math.sin(up), -Math.cos(up)).normalize();
      const across = new THREE.Vector3().crossVectors(dir, face).normalize();
      const out = new THREE.Vector3().crossVectors(across, dir).normalize();
      from.addScaledVector(out, 0.0015 * (4 - k)); // the lower feathers outside the upper, as they overlap
      const droop = (t: number) => new THREE.Vector3(0, -0.004 * t * t, 0);
      const blade = featherBlade((t) => ({ p: from.clone().addScaledVector(dir, t * length).add(droop(t)), out }), 0.03, 0.0035, s < 0 ? k : 11 - k, 12); // wide, so each lies half over the next and no sky shows between
      onto(blade, 'tail');
      parts.push(shaded(blade, (_x, y) => 0.78 + 0.2 * Math.min(1, Math.max(0, (y - 0.12) / 0.1))));
    }
  }
  return bake(parts);
}

/**
 * One stiff feather of her tail as a thin blade of its own (#955, the tail's third way): `centre(t)` gives its middle line from
 * its root (t 0) to its tip (t 1) and which way is out of its flat face; it is `half` wide either side, narrower at its root and rounded at its
 * tip, `thick` through. Its uvs take one feather's slot of `count` across a patch painted by `longFeathers` (v 1 at its root).
 */
function featherBlade(
  centre: (t: number) => { p: THREE.Vector3, out: THREE.Vector3 }, half: number, thick: number, slot: number, count: number,
): THREE.BufferGeometry {
  const geo = shapedSphere(6, 14, (x, y, z) => {
    const t = (1 - y) / 2;
    const r = Math.hypot(x, z);
    const nx = r > 1e-6 ? x / r : 0;
    const nz = r > 1e-6 ? z / r : 0;
    const { p, out } = centre(t);
    const along = centre(Math.min(1, t + 0.02)).p.sub(centre(Math.max(0, t - 0.02)).p).normalize();
    const across = new THREE.Vector3().crossVectors(out, along).normalize();
    const face = new THREE.Vector3().crossVectors(along, across).normalize();
    const end = t > 0.7 ? Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) : 1; // a broad rounded tip, as a hen's are
    p.addScaledVector(across, nx * half * (0.5 + 0.5 * Math.min(1, t / 0.3)) * end).addScaledVector(face, nz * thick * (1 - 0.5 * t) * Math.max(end, 0.3));
    return [p.x, p.y, p.z];
  });
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, (slot + 0.5 - 0.32 * Math.cos(Math.PI * 2 * uv.getX(i))) / count);
  }
  return geo;
}

/**
 * A wing folded against her side (`side` +1 her right, -1 her left), from its shoulder. The second way of building it (#955): the first, a
 * flattened ball laid on her side, stood off her like an ear from behind and read as a slab with painted stripes after three rounds. A hen's
 * folded wing lies flush on her side, its front tucked under her breast feathers and its top under her back's, and what shows is the bow's
 * small coverts, the wing bar across it and the secondaries' stepped tips along its lower back edge (the wing bay), the primaries' tips just
 * showing behind them. So it is a shell laid over her trunk's own surface: sunk into her at its top and front edges, standing a few
 * millimetres proud at its lower back edge, the trailing edge of the folded feathers. Its uvs run back (u 0) to front (u 1), bottom (v 0)
 * to top (v 1).
 */
function wingGeometry(side: number): THREE.BufferGeometry {
  const NU = 12;
  const NV = 8;
  const pivot = new THREE.Vector3(side * HEN.wing[0], HEN.wing[1], HEN.wing[2]);
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const un = i / NU;
    const z = -0.75 + 1.2 * un; // its back end the primaries' painted tips, beside the tail's root
    const low = -0.4 + 0.5 * (1 - un) ** 1.5; // its lower edge sweeping up toward the tips
    const high = 0.55 - 0.1 * (1 - un);
    // its back end rounds to the folded primaries' point, a little below its middle, not a straight cut across (the recheck)
    const tipEnd = Math.min(1, un / 0.3);
    const k = Math.max(0.06, Math.sqrt(1 - (1 - tipEnd) ** 2));
    for (let j = 0; j <= NV; j++) {
      const vn = j / NV;
      const y = low + (high - low) * (0.4 + (vn - 0.4) * k);
      const d = new THREE.Vector3(side * Math.sqrt(Math.max(0.04, 1 - y * y - z * z)), y, z).normalize();
      // a closed lobe: proudest in its middle and sunk into her all round its edge, so no daylight shows under it from behind (lifted at its
      // lower and back edges, it stood off her as a sheet), its edge rising steeply so the plate shows its thickness
      const g = Math.sqrt(Math.sin(Math.PI * vn) * Math.sin(Math.PI * un));
      const lift = 0.1 * (0.7 + 0.3 * k) * g - 0.05 * (1 - g);
      const p = trunkPoint(d.x, d.y, d.z, lift).sub(pivot);
      pos.push(p.x, p.y, p.z);
      uv.push(un, vn);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j;
      const b = a + NV + 1;
      const c = a + 1;
      const d = b + 1;
      index.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); // facing out from her
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  onto(geo, 'wing');
  return bake([shaded(geo, (_x, y) => 0.8 + 0.2 * Math.min(1, Math.max(0, (y + 0.08) / 0.1)))]);
}

/**
 * Her neck, from its base: a round full ruff of hackles that swells out over her shoulders and sinks well into her body (so no rim of it
 * shows), narrowing up to her head, its base swept back a little. Turned like a pot (a lathe), so its uvs run round it and up it.
 */
// The neck's root (sunk in her body) and its end (inside her head), from the neck's pivot. Built along +y from its root and turned and set
// there by its mesh, so stretching it for a peck lengthens it along itself only (scaling it in the pivot's frame opened its ruff into a cape).
const NECK_ROOT = new THREE.Vector3(0, 0, 0); // at the neck's pivot, so it turns about its root
const NECK_END = new THREE.Vector3(0, HEN.head[1] - 0.004, HEN.head[2] - 0.002);
const NECK_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), NECK_END.clone().sub(NECK_ROOT).normalize());

function neckGeometry(): THREE.BufferGeometry {
  const len = NECK_ROOT.distanceTo(NECK_END);
  // narrow well inside her head, so it never lies just under the skull's surface where it could show through
  const profile: Array<[number, number]> = [[0, -0.12], [0.03, -0.1], [0.05, -0.05]];
  for (let t = 0; t <= 1.0001; t += 0.05) profile.push([0.016 + 0.052 * Math.max(0, 1 - t) ** 1.1, Math.min(t, 1)]); // full at its root, narrowing fast toward her head
  const geo = new THREE.LatheGeometry(profile.map(([r, t]) => new THREE.Vector2(r, t * len)), 28); // 28 round: fewer showed facets on her back
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / len;
    if (t < 0.3) { // its lower part cut into fourteen points round it, so where it goes into her the line is ragged, not a hem
      const round = Math.atan2(pos.getX(i), pos.getZ(i)); // 0 at her breast, a half turn at her back
      const turn = (round / (Math.PI * 2)) * 14;
      const fade = 1 - Math.max(0, t) / 0.3;
      const breast = 0.5 + 0.5 * Math.cos(round);
      // notches cut in, never points out (out, a peck stood them off her breast as a ruff); its back half narrower and plain, so at a peck
      // it stays under her back's line (it rose over it as a fin)
      const zig = ((Math.abs(turn - Math.floor(turn) - 0.5) * 4 - 1) / 2 - 0.5) * 0.2 * breast * fade - 0.18 * (1 - breast) * fade;
      pos.setX(i, pos.getX(i) * (1 + zig));
      pos.setZ(i, pos.getZ(i) * (1 + zig));
    }
    pos.setZ(i, pos.getZ(i) - 0.018 * (1 - t) ** 2); // the base swept back over her shoulders
  }
  geo.computeVertexNormals();
  onto(geo, 'hackle');
  return bake([shaded(geo)]);
}

/** Her head, from its middle: the skull, a small single comb, the beak, wattles under it, the red lobes and the eyes. */
function headGeometry(): THREE.BufferGeometry {
  const skullShape = (x: number, y: number, z: number): [number, number, number] => [x * 0.03, y * 0.032 + Math.max(0, z) * 0.004, z * 0.041 + Math.max(0, y) * 0.004];
  const skull = shapedSphere(14, 10, skullShape);
  onto(skull, 'head');
  const parts = [shaded(skull)];
  // Her face: the bare red skin round her eye from her beak back to her ear lobe (a hen's crown and nape are feathered, her face is not). The
  // second way of building the head (#955): the first, feathers all over the skull, read as a ball with a net over it after three rounds (a
  // colour that came out invalid painted its feathers' rims black). A shell laid over the skull's own surface each side, sunk into it at its
  // edge so the feathers close round it, a little proud in the middle.
  for (const s of [-1, 1]) {
    const N = 8;
    const pos: number[] = [];
    const uv: number[] = [];
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const a = (i / N) * 2 - 1;
        const b = (j / N) * 2 - 1;
        const A = a * Math.sqrt(1 - (b * b) / 2); // the square drawn out to a disc
        const B = b * Math.sqrt(1 - (a * a) / 2);
        const z = 0.45 + 0.5 * A; // round her eye and forward to her beak's root, no further back than her ear lobe
        const y = 0.06 + 0.34 * B;
        const d = new THREE.Vector3(s * Math.sqrt(Math.max(0.05, 1 - y * y - z * z)), y, z).normalize();
        const lift = 1 - 0.03 + 0.07 * Math.sqrt(Math.max(0, 1 - A * A - B * B));
        const [px, py, pz] = skullShape(d.x, d.y, d.z);
        pos.push(px * lift, py * lift, pz * lift);
        uv.push((a + 1) / 2, (b + 1) / 2);
      }
    }
    const index: number[] = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const a = i * (N + 1) + j;
        const b = a + N + 1;
        const c = a + 1;
        const d = b + 1;
        index.push(...(s > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); // facing out from her
      }
    }
    const face = new THREE.BufferGeometry();
    face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    face.setIndex(index);
    face.computeVertexNormals();
    onto(face, 'comb');
    parts.push(shaded(face, () => 0.92));
  }
  // The comb: a hen's small single comb, five points rising from front to back along the top of her head.
  const comb = new THREE.Shape();
  const pts: Array<[number, number]> = [[0.034, 0.0], [0.036, 0.012], [0.026, 0.008], [0.022, 0.021], [0.012, 0.012], [0.006, 0.024], [-0.004, 0.012], [-0.011, 0.02], [-0.018, 0.008], [-0.026, 0.012], [-0.03, 0.0]];
  // its base well down into her skull, as the skull falls away at the front (at 6 mm its front stood clear of her head), and thick and
  // rounded at its edges, fleshy and not a cut-out
  comb.moveTo(pts[0]?.[0] ?? 0, -0.018);
  for (const [z, y] of pts) comb.lineTo(z, y);
  comb.lineTo(-0.03, -0.018);
  const combGeo = new THREE.ExtrudeGeometry(comb, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0016, bevelSegments: 3, steps: 1 });
  combGeo.rotateY(-Math.PI / 2); // the shape's x is along her (z), extruded across her
  combGeo.translate(0.0025, 0.028, 0.0);
  planar(combGeo, 'z', 'y', -0.035, 0.035, -0.01, 0.05);
  onto(combGeo, 'comb');
  parts.push(shaded(combGeo));
  // The beak: short, yellow, curved down at its tip.
  const beak = shapedSphere(8, 6, (x, y, z) => {
    const t = Math.max(0, z); // 0 at its root, 1 at its tip
    return [x * 0.011 * (1 - 0.85 * t), y * 0.009 * (1 - 0.6 * t) - t * t * 0.006, z * 0.02];
  });
  beak.translate(0, -0.004, 0.044);
  planar(beak, 'x', 'z', -0.011, 0.011, 0.024, 0.064);
  onto(beak, 'beak');
  parts.push(shaded(beak));
  // The wattles, two red lobes hanging under her beak, and a red lobe each side below her ear.
  for (const s of [-1, 1]) {
    const w = shapedSphere(8, 6, (x, y, z) => [x * 0.0048, y * 0.014 - Math.max(0, -y) * 0.003, z * 0.0095]);
    w.translate(s * 0.0072, -0.024, 0.033); // a pair, apart enough to read as two and not one pod
    planar(w, 'x', 'y', -0.02, 0.02, -0.04, -0.01);
    onto(w, 'comb');
    parts.push(shaded(w, () => 0.9));
    const lobe = shapedSphere(8, 6, (x, y, z) => [x * 0.0022, y * 0.008, z * 0.006]);
    lobe.translate(s * 0.0265, -0.006, -0.006); // flat on her cheek at the face's back edge, not a blob on it
    planar(lobe, 'z', 'y', -0.02, 0.0, -0.02, 0.01);
    onto(lobe, 'comb');
    parts.push(shaded(lobe));
    // The eye: its pole (the pupil) turned out to her side.
    const eye = new THREE.SphereGeometry(0.0072, 10, 7);
    eye.rotateZ(-s * Math.PI / 2);
    eye.translate(s * 0.0245, 0.009, 0.018);
    onto(eye, 'eye');
    parts.push(shaded(eye));
  }
  return bake(parts);
}

/** A leg, from its top: the shank (scaly), then three toes splayed forward along the ground and one back. */
function legGeometry(): THREE.BufferGeometry {
  const L = HEN.legLength;
  const parts: THREE.BufferGeometry[] = [];
  const shank = tube([0, 0, 0], [0, -L + 0.012, 0.004], 0.0095, 0.0078, 8, 3);
  parts.push(shank);
  const ankle = [0, -L + 0.012, 0.004];
  const claws: THREE.BufferGeometry[] = [];
  // A toe: scaly, thinning to its end, then a short dark claw curving down to the ground (round one's toes ended open, like cut sticks).
  const toe = (yaw: number, len: number, down: number) => {
    const end = [Math.sin(yaw) * len, -L + 0.004 + down, 0.004 + Math.cos(yaw) * len];
    parts.push(tube(ankle, end, 0.0056, 0.0026, 6, 2));
    const tip = [Math.sin(yaw) * (len + 0.009), -L + 0.0008, 0.004 + Math.cos(yaw) * (len + 0.009)];
    claws.push(tube(end, tip, 0.0027, 0.0004, 5, 1));
  };
  toe(-0.5, 0.052, 0);
  toe(0, 0.06, 0);
  toe(0.5, 0.052, 0);
  toe(Math.PI, 0.024, 0.004); // the back toe, short
  for (const p of parts) {
    onto(p, 'leg');
    shaded(p, (_x, y) => 0.85 + 0.15 * Math.min(1, (y + L) / L));
  }
  for (const c of claws) {
    onto(c, 'beak'); // horn, darker toward its tip like the beak's
    shaded(c, () => 0.45);
  }
  // The feathers of her thigh over the top of the shank: a short skirt from inside her belly, its lower edge in points, so the leg comes out
  // of feathers and not straight out of a ball (the critic). Its uvs run round it (u) and up it (v), on her body's feathers.
  const tips = 7;
  const N = tips * 2;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    for (const [j, y, r] of [[0, 0, 0.022], [1, -0.055 + (i % 2 ? 0.01 : 0), 0.012]] as const) { // down past her belly's lowest
      pos.push(Math.sin(a) * r, y, 0.004 + Math.cos(a) * r);
      uv.push(i / N, 1 - j);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); // facing out
  const thigh = new THREE.BufferGeometry();
  thigh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  thigh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  thigh.setIndex(index);
  thigh.computeVertexNormals();
  onto(thigh, 'body');
  shaded(thigh, () => 0.62);
  return bake([...parts, ...claws, thigh]);
}

/** A part's uvs set flat from two of its axes over the ranges given, for a part whose own uvs would smear (the comb, the beak, the wattles). */
function planar(geo: THREE.BufferGeometry, ua: 'x' | 'y' | 'z', va: 'x' | 'y' | 'z', u0: number, u1: number, v0: number, v1: number): void {
  const pos = geo.getAttribute('position');
  const read = (a: 'x' | 'y' | 'z', i: number) => (a === 'x' ? pos.getX(i) : a === 'y' ? pos.getY(i) : pos.getZ(i));
  const uv = geo.getAttribute('uv');
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, clamp01((read(ua, i) - u0) / (u1 - u0)), clamp01((read(va, i) - v0) / (v1 - v0)));
}

const geometries = new Map<string, THREE.BufferGeometry>();
/** Each part's geometry, built once and shared by every hen (the breeds differ only in their atlas). */
function shared(name: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geometries.get(name);
  if (!g) {
    g = make();
    geometries.set(name, g);
  }
  return g;
}

/**
 * A hen of `breed` (#1397), facing +z with her feet on the ground at her origin: a body, a neck, a head, two wings and two legs, each one mesh
 * in the breed's one material, built once and shared. Pose her with `poseHen`.
 */
export function henModel(breed: HenBreedName): HenModel {
  const material = henMaterial(breed);
  const mesh = (geo: THREE.BufferGeometry, name: string) => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const group = new THREE.Group();
  group.name = 'hen';
  const body = new THREE.Group();
  body.position.set(HEN.hip[0], HEN.hip[1], HEN.hip[2]);
  body.add(mesh(shared('body', bodyGeometry), 'hen body'));
  group.add(body);
  const neck = new THREE.Group();
  neck.position.set(HEN.neck[0], HEN.neck[1], HEN.neck[2]);
  const neckMesh = mesh(shared('neck', neckGeometry), 'hen neck');
  neckMesh.position.copy(NECK_ROOT);
  neckMesh.quaternion.copy(NECK_TURN);
  neck.add(neckMesh);
  body.add(neck);
  const head = new THREE.Group();
  head.position.set(HEN.head[0], HEN.head[1], HEN.head[2]);
  head.add(mesh(shared('head', headGeometry), 'hen head'));
  neck.add(head);
  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * HEN.wing[0], HEN.wing[1], HEN.wing[2]);
    pivot.add(mesh(shared(`wing ${side}`, () => wingGeometry(side)), 'hen wing'));
    body.add(pivot);
    return { pivot, side };
  });
  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * HEN.leg[0], HEN.leg[1], HEN.leg[2]);
    leg.add(mesh(shared('leg', legGeometry), 'hen leg'));
    group.add(leg);
    return leg;
  });
  const model = { group, body, neck, head, wings, legs };
  BUILT.set(group, model);
  return model;
}

/** What she is doing, for her pose: her mode (`walk`, `run`, `peck`), the time, her own phase so no two move together, and how fast she goes (m/s). */
export interface HenState { mode: string; t: number; phase: number; pace: number }

/** Where her parts go: radians forward (+) for the body, neck and head, metres for the head's jerk and each leg's lift, radians for each leg's swing and the wings. */
export interface HenPose {
  bodyPitch: number;
  bodyLift: number;
  neckPitch: number;
  /** how far her neck reaches, 1 as built: a hen stretches it out and down to peck */
  neckStretch: number;
  headPitch: number;
  headForward: number;
  legSwing: [number, number];
  legLift: [number, number];
  wingOpen: number;
}

/** How far forward a step carries her, m: what sets how fast her legs go for her pace. */
const STRIDE = 0.1;
/** How far her middle toe reaches forward of her leg's line, m (legGeometry's): what tips into the ground as the leg goes back. */
const TOE = 0.064;

const frac = (v: number): number => v - Math.floor(v);

/**
 * Her pose for what she is doing (#1397). Walking, her legs step in turn and her head is held still against the ground while her body goes on,
 * then jerked forward to catch up, once a step. Pecking, she pecks in bouts: her body tips and her neck dips her beak to the ground, quickly,
 * then up to look. Running, her body leans forward, her neck stretches out and her wings half open and flap.
 */
export function henPose({ mode, t, phase, pace }: HenState): HenPose {
  const steps = (pace / STRIDE) * t + phase; // footfalls so far
  const cycle = steps / 2; // each leg's own cycle: one step of each
  const swing = (k: number) => Math.sin(Math.PI * 2 * (cycle + k * 0.5));
  // Each leg up as it swings forward, and, as it goes back behind her, up by as much as its toes would otherwise tip into the ground.
  const lift = (k: number, swingBy: number, up: number) => {
    const back = Math.max(0, -swing(k) * swingBy);
    return Math.max(0, Math.cos(Math.PI * 2 * (cycle + k * 0.5))) * up + Math.max(0, TOE * Math.sin(back) - HEN.legLength * (1 - Math.cos(back)));
  };
  if (mode === 'run') {
    return {
      bodyPitch: 0.28, bodyLift: Math.abs(Math.sin(Math.PI * steps)) * 0.025, neckPitch: 0.55, neckStretch: 1.08, headPitch: 0.1 - 0.83, headForward: 0.012,
      legSwing: [swing(0) * 0.7, swing(1) * 0.7], legLift: [lift(0, 0.7, 0.05), lift(1, 0.7, 0.05)], wingOpen: 0.45 + Math.sin(t * 26 + phase * 5) * 0.4,
    };
  }
  if (mode === 'walk') {
    // Held while the body moves on (the head goes back against her), then a quick thrust forward over the last fifth of the step. Stood
    // still (blocked, or about to turn), she holds her head up and her feet down.
    const going = pace > 0.02;
    const s = frac(steps);
    const jerk = going ? (s < 0.78 ? 1 - (2 * s) / 0.78 : -1 + (2 * (s - 0.78)) / 0.22) : 0;
    return {
      bodyPitch: 0.05, bodyLift: going ? Math.abs(Math.sin(Math.PI * steps)) * 0.006 : 0, neckPitch: 0, neckStretch: 1, headPitch: -0.05, headForward: 0.02 * jerk,
      legSwing: going ? [swing(0) * 0.36, swing(1) * 0.36] : [0, 0], legLift: going ? [lift(0, 0.36, 0.022), lift(1, 0.36, 0.022)] : [0, 0], wingOpen: 0,
    };
  }
  // Pecking, in bouts: three quick pecks with her head held low between them, looking at the ground, then she straightens up to look about.
  // At the bottom of a peck she crouches a little, tips forward, stretches her neck down and points her beak at the ground, which it reaches.
  const bout = frac(t * 0.42 + phase * 0.37);
  const peck = bout < 0.6 ? Math.max(0, Math.sin(Math.PI * frac(bout * 5))) ** 0.7 : 0;
  const look = bout >= 0.6 ? Math.sin(Math.PI * (bout - 0.6) / 0.4) : 0;
  const mix = (low: number, full: number, up: number) => (low + (full - low) * peck) * (1 - look) + up * look;
  const bodyPitch = mix(0.25, 0.38, 0.05); // she tips well forward to peck, not only her neck (the critic)
  const neckPitch = mix(0.5, 1.16, -0.1);
  // the stretch is from the neck's root, so 1.06 to 1.33 puts the head about where a stretch from its pivot of 1.1 to 1.6 did
  return {
    bodyPitch, bodyLift: mix(-0.012, -0.03, 0), neckPitch, neckStretch: mix(1, 1.12, 1), headPitch: mix(0.9, 1.5, -0.05) - bodyPitch - neckPitch, headForward: 0,
    legSwing: [0, 0], legLift: [0, 0], wingOpen: 0,
  };
}

/** Puts `pose` on `model`. */
export function poseHen(model: HenModel, pose: HenPose): void {
  model.body.rotation.x = pose.bodyPitch;
  model.body.position.y = HEN.hip[1] + pose.bodyLift;
  model.neck.rotation.x = pose.neckPitch;
  model.neck.children[0]?.scale.set(1, pose.neckStretch, 1); // along itself only: its mesh is turned to lie along the neck
  model.head.rotation.x = pose.headPitch;
  // the head rides the neck's end, which the stretch moves out from the neck's root along the neck
  const s = pose.neckStretch;
  model.head.position.set(HEN.head[0], NECK_ROOT.y + (HEN.head[1] - NECK_ROOT.y) * s, NECK_ROOT.z + (HEN.head[2] - NECK_ROOT.z) * s + pose.headForward);
  for (const w of model.wings) w.pivot.rotation.z = w.side * pose.wingOpen;
  model.legs.forEach((leg, k) => {
    leg.rotation.x = -(pose.legSwing[k] ?? 0);
    leg.position.y = HEN.leg[1] + (pose.legLift[k] ?? 0);
  });
}

/** What the farm animals' kit holds (#1895, world/kits/catalogue.ts). */
/** The hens henModel has built, by their group, so the look bench can pose one it holds only as a model. */
const BUILT = new WeakMap<THREE.Object3D, HenModel>();

const benchPose = (name: string, state: HenState) => ({
  name,
  pose(model: THREE.Object3D): void {
    const hen = BUILT.get(model);
    if (!hen) throw new TypeError('the bench handed the hen\'s pose something henModel did not build');
    poseHen(hen, henPose(state));
  },
});

/** How the look bench poses a hen (#2155, debug/benchPieces.ts): mid-step walking, at the bottom of a peck, and stood still. */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  benchPose('walk', { mode: 'walk', t: 0.1, phase: 0, pace: 0.5 }),
  benchPose('peck', { mode: 'peck', t: 0.1 / 0.42, phase: 0, pace: 0 }), // the bottom of a bout's first peck
  benchPose('stand', { mode: 'walk', t: 0, phase: 0, pace: 0 }),
];

export const KIT: Kit = {
  name: 'Farm animals',
  about: 'The farm\'s animals built one way, each a few moving parts on one painted atlas: the hens (the pig, #1398, and the sheep, #885, join it)',
  pieces: [
    {
      name: 'henModel',
      about: 'A British backyard hen about 40 cm tall, facing +z: round body tipped forward, tail up, layered feathers, red comb and wattles, yellow beak, scaly legs with three toes forward; posed with henPose and poseHen',
      takes: 'breed', kinds: HEN_BREED_NAMES,
      sample: (kind?: string): THREE.Object3D => {
        const breed = HEN_BREED_NAMES.find((b) => b === kind) ?? 'hybrid';
        const hen = henModel(breed);
        poseHen(hen, henPose({ mode: 'walk', t: 0.1, phase: 0, pace: 0.5 }));
        return hen.group;
      },
    },
    {
      name: 'henTexture',
      about: 'A hen breed\'s painted atlas: layered body feathers, wing, tail, neck hackles, head, fluff, comb, scaly legs, beak and eye',
      takes: 'breed', kinds: HEN_BREED_NAMES,
      sample: (kind) => texturePanel(henTexture(HEN_BREED_NAMES.find((b) => b === kind) ?? 'hybrid')),
    },
  ],
  helpers: {
    henPose: 'returns numbers: where a hen\'s parts go for what she is doing',
    poseHen: 'puts a pose on a hen made by henModel',
  },
};
