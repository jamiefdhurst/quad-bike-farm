// The workshop's kit (#738): the surfaces the barn's machines and racks are made of, so the generator, the compressor, the jack, the racks and the
// cones are worn the same way and no model paints its own. Each texture is drawn once from its own stream (propStreams.ts `streamFor`), so taking
// one moves no builder's draws, and each material is made once for its settings and shared: never change or dispose of one taken from here.
//
//   workshopMaterial(stuff, { colour, chips, oil, dust }):
//     paint     painted steel: the paint mottled, chipped through to dark steel at the edges and rusting in the chips, scratched, oil run down it,
//               grime at the foot and, with `dust`, dust settled over it
//     steel     bare steel worn bright in streaks, scratched, with oil and a dark bloom
//     heat      steel that has been hot: blued and browned in bands, sooty (an exhaust and its guard)
//     rubber    black moulded rubber, scuffed grey, with dust in it
//     plastic   moulded plastic in `colour`, satin with scuffs, a scratch or two and dust
//     cone      a road cone's orange (or `colour`) with mud thrown up from the foot and scrapes, foot to top; `fade` bleaches it in the sun
//     mesh      a woven steel mesh, cut out (a parts washer's tray)
//   handLabelTexture(text, { ground, ink })   a label written by hand in the barn's hand font on card, tape or a brown tag, a smudge on it
//   tyreWallTexture(text, { inner, dust })    a tyre's sidewall seen square on, its size moulded round it twice, for a RingGeometry from `inner` to 1
//   labelMaterial, tyreWallMaterial           those two as shared materials, plain with no page to draw on
//   sleeveMaterial(word)                      a road cone's reflective sleeve, scuffed at its edges, with START or FINISH on it or nothing
//   paintedBoardMaterial(colour, rubs, l, h)  a painted board worn at its edges with a rubbed patch where each thing hangs on it
//   slottedAngleMaterial(colour)              a leg of slotted steel angle, painted, punched along with slots and holes
//   ventedGuardMaterial()                     a perforated guard's heat-darkened steel, see-through at its holes
//   stainMaterial(kind)                       a fuel or oil spill's stain with a tide line and runs, for a plane laid on a face, or feed spilt round
//                                             a bin's foot (#1358)
//   dripsMaterial()                           solvent run down a side from the rim above it, a dark tide and drips
//   gardenHoseMaterial(), brassMaterial()     a ribbed green hose with its maker's stripe, and worn brass fittings (#1358: the hose and its reels)
//   mouldedPlasticMaterial(colour, dust)      a big matt polyethylene moulding, faded at the top and scuffed low down (#1358: the feed bin)
//   tiledUVs(geometry, u, v)                  stretches a geometry's 0..1 UVs to metres of its texture, as worldBox does a box's
//
// Its texture's scale is a quarter of a metre a tile: a box takes it as `worldBox(w, h, d, 0.25)`, a cylinder as `tiledUVs`.

import * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { boardFont } from '../boardFont.ts';
import { reflectiveTapeTexture } from '../villageTextures.ts';
import { timberTexture } from './timber.ts';
import { oilStainTexture } from './ground.ts';
import { materialBall, sampleMesh, texturePanel, type Kit } from './catalogue.ts';
import { Parts } from '../parts.ts';

export const WORKSHOP_STUFFS = ['paint', 'steel', 'heat', 'rubber', 'plastic', 'cone', 'mesh'] as const;
export type WorkshopStuff = typeof WORKSHOP_STUFFS[number];

/** How a stuff is set: its colour, how chipped, how oily and how dusty, each 0 to 1 and taken in tenths. */
export interface WorkshopSettings {
  colour?: string;
  chips?: number;
  oil?: number;
  dust?: number;
}

/** A metre of a texture's tile, for the models that lay it out by hand. */
export const WORKSHOP_TILE = 0.25;

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number) => void;

const textures = new Map<string, THREE.CanvasTexture>();
const materials = new Map<string, THREE.MeshStandardMaterial>();

/** A texture of `key`, drawn once from its own stream. */
function drawn(key: string, size: number, draw: Draw, height = size): THREE.CanvasTexture {
  const old = textures.get(key);
  if (old) return old;
  const random = streamFor(`workshop ${key}`);
  const t = canvasTexture(size, height, (ctx, w, h) => draw(ctx, w, h, random));
  textures.set(key, t);
  return t;
}

const tenth = (v = 0): number => Math.round(Math.min(1, Math.max(0, v)) * 10) / 10;

/** Soft blots of light and dark over the whole tile, so no surface is one flat colour. */
function mottle(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, n: number, strength: number): void {
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const r = w * (0.05 + random() * 0.2);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = random() < 0.5 ? '0,0,0' : '255,255,255';
    g.addColorStop(0, `rgba(${c},${strength})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Thin scratches in `colour`, short and mostly one way. */
function scratches(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, n: number, colour: string): void {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const a = (random() < 0.6 ? 0.2 : 1.4) + (random() - 0.5) * 0.6;
    const len = 4 + random() * w * 0.18;
    ctx.strokeStyle = colour.replace('A', (0.25 + random() * 0.45).toFixed(2));
    ctx.lineWidth = 0.6 + random() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (random() - 0.5) * 3, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

/** A ragged blob: a ring of points at `r` give or take, filled. */
function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, random: () => number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  const n = 7 + Math.floor(random() * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.55 + random() * 0.6);
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Oil: dark soft blots with a run or two down from each (canvas y down is the foot of a face). */
function oilStains(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h * 0.8;
    const r = w * (0.03 + random() * 0.08);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(22,16,8,${0.35 + random() * 0.3})`);
    g.addColorStop(0.6, 'rgba(30,22,10,0.18)');
    g.addColorStop(1, 'rgba(30,22,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    for (let k = 0; k < 2; k++) {
      const rx = x + (random() - 0.5) * r;
      const len = r + random() * h * 0.25;
      const run = ctx.createLinearGradient(0, y, 0, y + len);
      run.addColorStop(0, 'rgba(26,18,8,0.4)');
      run.addColorStop(1, 'rgba(26,18,8,0)');
      ctx.fillStyle = run;
      ctx.fillRect(rx, y, 1 + random() * 2.5, len);
    }
  }
}

/** Grime at the foot of the tile and, with `dust`, a pale dust laid over it and speckled. */
function footAndDust(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, grime: number, dust: number): void {
  const foot = ctx.createLinearGradient(0, h * 0.7, 0, h);
  foot.addColorStop(0, 'rgba(40,32,22,0)');
  foot.addColorStop(1, `rgba(40,32,22,${grime})`);
  ctx.fillStyle = foot;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);
  if (dust <= 0) return;
  ctx.fillStyle = `rgba(196,186,166,${0.16 * dust})`;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 400 * dust; i++) {
    ctx.fillStyle = `rgba(206,196,176,${0.08 + random() * 0.16})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5);
  }
}

/** Paint on steel: mottled, chipped through at random with rust in the deeper chips, scratched, run with oil, grimy at the foot, dusty if asked. */
function paintTexture(colour: string, chips: number, oil: number, dust: number): THREE.CanvasTexture {
  return drawn(`paint ${colour} ${chips} ${oil} ${dust}`, 256, (ctx, w, h, random) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 40, 0.07);
    for (let i = 0; i < 160; i++) { // the paint's own orange peel, fine
      ctx.fillStyle = `rgba(${random() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`;
      ctx.fillRect(random() * w, random() * h, 2, 2);
    }
    scratches(ctx, w, h, random, Math.round(14 + chips * 30), 'rgba(196,192,184,A)');
    const n = Math.round(chips * 46);
    for (let i = 0; i < n; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 1.5 + random() * random() * 9;
      blob(ctx, x, y, r * 1.25, random, 'rgba(255,255,255,0.18)'); // the paint lifted round the chip
      blob(ctx, x, y, r, random, random() < 0.6 ? '#4b4a47' : '#6a4428');
      if (r > 4 && random() < 0.6) blob(ctx, x + 1, y + 1, r * 0.5, random, 'rgba(120,64,26,0.75)');
    }
    oilStains(ctx, w, h, random, Math.round(oil * 7));
    footAndDust(ctx, w, h, random, 0.25 + oil * 0.25, dust);
  });
}

/** Bare steel: grey worn bright in streaks one way, scratched, with oil spots and a dark bloom. */
function steelTexture(oil: number, dust: number): THREE.CanvasTexture {
  return drawn(`steel ${oil} ${dust}`, 256, (ctx, w, h, random) => {
    ctx.fillStyle = '#7c8084';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '210,214,218' : '40,42,44'},${0.04 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 6 + random() * 50, 1);
    }
    mottle(ctx, w, h, random, 24, 0.1);
    scratches(ctx, w, h, random, 40, 'rgba(224,226,228,A)');
    oilStains(ctx, w, h, random, Math.round(oil * 6));
    footAndDust(ctx, w, h, random, 0.2, dust);
  });
}

/** Steel that has been hot: bands of straw, brown and blue, a black soot over the middle and rust spots. */
function heatTexture(): THREE.CanvasTexture {
  return drawn('heat', 256, (ctx, w, h, random) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#6f6a60');
    g.addColorStop(0.25, '#8a6a3a');
    g.addColorStop(0.45, '#4a3a4e');
    g.addColorStop(0.6, '#2e3446');
    g.addColorStop(0.8, '#6a5236');
    g.addColorStop(1, '#6f6a60');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 50, 0.16);
    const soot = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
    soot.addColorStop(0, 'rgba(18,16,14,0.55)');
    soot.addColorStop(1, 'rgba(18,16,14,0)');
    ctx.fillStyle = soot;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) blob(ctx, random() * w, random() * h, 1 + random() * 4, random, `rgba(128,62,24,${0.3 + random() * 0.4})`);
  });
}

/** Black rubber: a faint mottle and grain, grey scuffs and the dust that settles in it. */
function rubberTexture(dust: number): THREE.CanvasTexture {
  return drawn(`rubber ${dust}`, 128, (ctx, w, h, random) => {
    ctx.fillStyle = '#222220';
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 20, 0.08);
    scratches(ctx, w, h, random, 18, 'rgba(110,108,102,A)');
    footAndDust(ctx, w, h, random, 0.1, dust);
  });
}

/** Moulded plastic in `colour`: a satin mottle, scuffs, a scratch or two and dust. */
function plasticTexture(colour: string, dust: number): THREE.CanvasTexture {
  return drawn(`plastic ${colour} ${dust}`, 128, (ctx, w, h, random) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 18, 0.06);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.06 + random() * 0.1})`;
      ctx.fillRect(random() * w, random() * h, 3 + random() * 14, 1 + random() * 2);
    }
    scratches(ctx, w, h, random, 10, 'rgba(255,255,255,A)');
    footAndDust(ctx, w, h, random, 0.18, dust);
  });
}

/**
 * A road cone's moulding in `colour`, bleached towards the sun's by `fade`: scrapes, and mud thrown up from the foot, a band heaviest at the
 * bottom going ragged upwards with splashes above it. Canvas y down is down the cone, the whole canvas from its foot to its top; twice as wide as
 * high, as a cone is about a metre round its foot and half a metre tall, so a splash stays round.
 */
function coneTexture(colour: string, fade: number): THREE.CanvasTexture {
  return drawn(`cone ${colour} ${fade}`, 512, (ctx, w, h, random) => {
    ctx.fillStyle = `#${new THREE.Color(colour).lerp(SUN, fade * 0.45).getHexString()}`; // faded, but still an orange
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 40, 0.06);
    scratches(ctx, w, h, random, 40, 'rgba(255,236,214,A)');
    scratches(ctx, w, h, random, 16, 'rgba(90,60,40,A)');
    // Dried mud: a crust round the foot with a ragged top edge where the spray stopped, wetter and darker at the very bottom, and splashes
    // thrown up above it.
    const edge = (x: number): number => h * (0.8 + 0.04 * Math.sin(x * 0.05) + 0.03 * Math.sin(x * 0.13 + 1.7));
    // Thin at its ragged top and built up to a crust at the foot, a dry brown rather than a pale wash (#738's critic: a flat beige band with a
    // hard top read as the cone gone see-through).
    const crust = ctx.createLinearGradient(0, h * 0.74, 0, h);
    crust.addColorStop(0, 'rgba(126,106,78,0.3)');
    crust.addColorStop(0.45, 'rgba(120,100,72,0.62)');
    crust.addColorStop(1, 'rgba(104,86,60,0.9)');
    ctx.fillStyle = crust;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, edge(x) + (random() - 0.5) * 6);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    const wet = ctx.createLinearGradient(0, h * 0.86, 0, h);
    wet.addColorStop(0, 'rgba(96,78,54,0)');
    wet.addColorStop(1, 'rgba(96,78,54,0.7)');
    ctx.fillStyle = wet;
    ctx.fillRect(0, h * 0.86, w, h * 0.14);
    for (let i = 0; i < 220; i++) {
      const y = h * (1 - Math.pow(random(), 2) * 0.6); // most near the foot
      const r = 1.5 + random() * 5;
      blob(ctx, random() * w, y, r, random, `rgba(${112 + random() * 26},${94 + random() * 18},${68 + random() * 12},${0.45 + random() * 0.4})`);
      if (random() < 0.3) blob(ctx, random() * w, y - r * 2.5, r * 0.4, random, 'rgba(118,98,72,0.6)'); // a fleck thrown off it
    }
  }, 256);
}

/** A woven steel mesh, square holes and round wires, on a clear ground (alpha-tested). */
function meshTexture(): THREE.CanvasTexture {
  return drawn('mesh', 128, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    const step = w / 8;
    for (let i = 0; i < 8; i++) {
      for (const along of [true, false]) {
        const g = along ? ctx.createLinearGradient(0, i * step, 0, i * step + 5) : ctx.createLinearGradient(i * step, 0, i * step + 5, 0);
        g.addColorStop(0, '#5d6064');
        g.addColorStop(0.5, '#b4b8bc');
        g.addColorStop(1, '#4a4d50');
        ctx.fillStyle = g;
        if (along) ctx.fillRect(0, i * step, w, 5);
        else ctx.fillRect(i * step, 0, 5, h);
      }
    }
    for (let i = 0; i < 18; i++) blob(ctx, random() * w, random() * h, 2 + random() * 4, random, `rgba(28,22,12,${0.4 + random() * 0.4})`); // old oil caught in it
  });
}

const LOOKS: Record<WorkshopStuff, { roughness: number, metalness: number }> = {
  paint: { roughness: 0.62, metalness: 0.2 },
  steel: { roughness: 0.45, metalness: 0.65 },
  heat: { roughness: 0.7, metalness: 0.45 },
  rubber: { roughness: 0.92, metalness: 0 },
  plastic: { roughness: 0.55, metalness: 0 },
  cone: { roughness: 0.6, metalness: 0 },
  mesh: { roughness: 0.5, metalness: 0.6 },
};

/** The texture a stuff is drawn on, for its settings. */
function textureFor(stuff: WorkshopStuff, colour: string, chips: number, oil: number, dust: number, fade: number): THREE.CanvasTexture {
  if (stuff === 'paint') return paintTexture(colour, chips, oil, dust);
  if (stuff === 'steel') return steelTexture(oil, dust);
  if (stuff === 'heat') return heatTexture();
  if (stuff === 'rubber') return rubberTexture(dust);
  if (stuff === 'plastic') return plasticTexture(colour, dust);
  if (stuff === 'cone') return coneTexture(colour, fade);
  return meshTexture();
}

/** What a stuff looks like with no page to draw on (a test that doesn't stand one in): its colour, plain. */
const PLAIN: Record<WorkshopStuff, string | null> = { paint: null, steel: '#7c8084', heat: '#5a4c44', rubber: '#222220', plastic: null, cone: null, mesh: '#9a9ea2' };

/** The sun's bleach a faded stuff goes towards. */
const SUN = new THREE.Color(0xf0c49a);

/**
 * The shared material of the workshop's `stuff` with its settings: the same one for the same settings. Its texture is a quarter of a metre a
 * tile, so lay it on with `worldBox(..., WORKSHOP_TILE)` or `tiledUVs`. A cone's `fade` bleaches its colour towards the sun's.
 * Plain colour where there is no page to draw on. Never change or dispose of it.
 */
export function workshopMaterial(
  stuff: WorkshopStuff, { colour = '#a8281c', chips = 0.5, oil = 0.2, dust = 0, fade = 0 }: WorkshopSettings & { fade?: number } = {},
): THREE.MeshStandardMaterial {
  const c = tenth(chips);
  const o = tenth(oil);
  const d = tenth(dust);
  const f = tenth(fade);
  const key = `${stuff} ${colour} ${c} ${o} ${d} ${f}`;
  const old = materials.get(key);
  if (old) return old;
  const look = LOOKS[stuff];
  const page = typeof document !== 'undefined';
  const tint = page ? new THREE.Color(0xffffff) : new THREE.Color(PLAIN[stuff] ?? colour).lerp(SUN, f * 0.6);
  const m = new THREE.MeshStandardMaterial({ color: tint, map: page ? textureFor(stuff, colour, c, o, d, f) : null, roughness: look.roughness, metalness: look.metalness });
  if (stuff === 'mesh') {
    m.alphaTest = 0.5;
    m.side = THREE.DoubleSide;
  }
  m.name = `workshop ${key}`;
  materials.set(key, m);
  return m;
}

/** What a label is written on: a white card, a strip of masking tape or a brown luggage tag. */
const GROUNDS: Record<string, { fill: string, edge: string }> = {
  card: { fill: '#ebe4cf', edge: 'rgba(120,100,70,0.5)' },
  tape: { fill: '#dccd9a', edge: 'rgba(150,130,80,0.45)' },
  tag: { fill: '#c49c62', edge: 'rgba(90,62,30,0.55)' },
};

/**
 * A label written by hand in the barn's hand font (boardFont 'board'): `text` on `ground` (card, tape or tag) in `ink`, fitted to the label, a
 * little crooked, with a thumb smudge and dirty edges. `aspect` is its width over its height. Drawn once for each text and look.
 */
export function handLabelTexture(text: string, { ground = 'card', ink = '#1d2a4a', aspect = 4 }: { ground?: string, ink?: string, aspect?: number } = {}): THREE.CanvasTexture {
  const look = GROUNDS[ground] ?? GROUNDS.card;
  const h = 64;
  const w = Math.round(h * aspect);
  return drawn(`label ${text} ${ground} ${ink} ${aspect}`, w, (ctx, cw, ch, random) => {
    ctx.fillStyle = look?.fill ?? '#ebe4cf';
    ctx.fillRect(0, 0, cw, ch);
    mottle(ctx, cw, ch, random, 8, 0.05);
    ctx.strokeStyle = look?.edge ?? 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, cw, ch);
    let px = 44;
    ctx.font = boardFont('board', px);
    while (px > 14 && ctx.measureText(text).width > cw * 0.86) ctx.font = boardFont('board', --px);
    ctx.save();
    ctx.translate(cw / 2, ch / 2 + 2);
    ctx.rotate((random() - 0.5) * 0.06);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
    const r = 10 + random() * 8;
    const x = random() * cw;
    const sm = ctx.createRadialGradient(x, ch * 0.7, 0, x, ch * 0.7, r);
    sm.addColorStop(0, 'rgba(40,30,20,0.22)');
    sm.addColorStop(1, 'rgba(40,30,20,0)');
    ctx.fillStyle = sm;
    ctx.fillRect(x - r, ch * 0.7 - r, r * 2, r * 2);
  }, h);
}

/**
 * A tyre's sidewall seen square on, for a `THREE.RingGeometry(inner * R, R)` (its UVs are flat across the ring): dull black rubber, the rim's
 * bead a ring darker, `text` moulded twice round it in raised letters that catch the light, a made-up maker's name between, and with `dust`
 * a pale dust settled on it.
 */
export function tyreWallTexture(text: string, { inner = 0.55, dust = 0.5 }: { inner?: number, dust?: number } = {}): THREE.CanvasTexture {
  return drawn(`tyre wall ${text} ${tenth(inner)} ${tenth(dust)}`, 512, (ctx, w, h, random) => {
    const c = w / 2;
    ctx.fillStyle = '#242422';
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 30, 0.07);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(c, c, c * (inner + 0.04), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,118,112,0.35)'; // a moulded rib round the wall
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, c * (inner + (1 - inner) * 0.72), 0, Math.PI * 2);
    ctx.stroke();
    const words = [text, 'MOORGRIP', text, 'TUBELESS'];
    const r = c * (inner + (1 - inner) * 0.42);
    const px = Math.round(c * (1 - inner) * 0.26);
    ctx.font = boardFont('label', px, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    words.forEach((word, k) => {
      const span = ctx.measureText(word).width / r; // the angle the word covers
      let a = (k / words.length) * Math.PI * 2 - span / 2;
      for (const ch of word) {
        const cw = ctx.measureText(ch).width / r;
        ctx.save();
        ctx.translate(c + Math.cos(a + cw / 2 - Math.PI / 2) * r, c + Math.sin(a + cw / 2 - Math.PI / 2) * r);
        ctx.rotate(a + cw / 2);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; // the shadow under the raised letter
        ctx.fillText(ch, 1, 1.5);
        ctx.fillStyle = k % 2 ? '#5c5b56' : '#8a8882';
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        a += cw;
      }
    });
    footAndDust(ctx, w, h, random, 0, dust);
  });
}

/**
 * A cone's reflective sleeve (#738): white prismatic tape, scuffed and dirtied at its top and bottom edges where it is handled and stacked, and
 * with `word` lettered twice round it on opposite faces (START, FINISH). Canvas y down is down the sleeve.
 */
function sleeveTexture(word: string | null): THREE.CanvasTexture {
  return drawn(`sleeve ${word ?? ''}`, 512, (ctx, w, h, random) => {
    // The farm's white reflective tape (villageTextures.ts), its prismatic weave and all, laid round the sleeve, then worn here.
    const tape = reflectiveTapeTexture('white').image;
    for (let x = 0; x < w; x += 128) ctx.drawImage(tape, x, 0, 128, h);
    ctx.fillStyle = 'rgba(232,230,222,0.25)'; // a touch off the tape's clean white, from a season in a field
    ctx.fillRect(0, 0, w, h);
    if (word) {
      ctx.fillStyle = '#1d1d1d';
      ctx.font = '700 70px Arial Narrow, Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const x of [128, 384]) ctx.fillText(word, x, h / 2 + 3, word.length > 5 ? 168 : 140); // under half way round, so a face reads from the side
    }
    for (const edge of [0, h]) {
      const g = ctx.createLinearGradient(0, edge, 0, edge === 0 ? h * 0.14 : h * 0.86);
      g.addColorStop(0, 'rgba(120,108,90,0.45)');
      g.addColorStop(1, 'rgba(120,108,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, edge === 0 ? 0 : h * 0.86, w, h * 0.14);
      for (let i = 0; i < 40; i++) { // the tape lifted and rubbed away along the edge
        const y = edge === 0 ? random() * h * 0.1 : h - random() * h * 0.1;
        blob(ctx, random() * w, y, 1 + random() * 3, random, `rgba(${150 + random() * 40},${120 + random() * 30},${96},${0.3 + random() * 0.4})`);
      }
    }
    scratches(ctx, w, h, random, 16, 'rgba(160,154,144,A)');
  }, 96);
}

const flat = new Map<string, THREE.MeshStandardMaterial>();

/** A flat material on a texture `make` draws, once for `key`, drawn a little towards the camera so it never fights what it lies on; plain `plain` with no page. */
function onTexture(key: string, make: () => THREE.CanvasTexture, plain: string, roughness: number): THREE.MeshStandardMaterial {
  const old = flat.get(key);
  if (old) return old;
  const page = typeof document !== 'undefined';
  const m = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : plain, map: page ? make() : null, roughness, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = `workshop ${key}`;
  flat.set(key, m);
  return m;
}

/** A hand-written label's material (`handLabelTexture`), shared for the same text and look. */
export function labelMaterial(text: string, opts: { ground?: string, ink?: string, aspect?: number } = {}): THREE.MeshStandardMaterial {
  return onTexture(`label ${text} ${JSON.stringify(opts)}`, () => handLabelTexture(text, opts), '#ebe4cf', 0.9);
}

/** A tyre's sidewall material (`tyreWallTexture`), for a ring laid on the tyre's face. */
export function tyreWallMaterial(text: string, opts: { inner?: number, dust?: number } = {}): THREE.MeshStandardMaterial {
  return onTexture(`tyre wall ${text} ${JSON.stringify(opts)}`, () => tyreWallTexture(text, opts), '#242422', 0.9);
}

/** A cone's reflective sleeve's material, `word` lettered on it or none: white tape scuffed at its edges. */
export function sleeveMaterial(word: string | null = null): THREE.MeshStandardMaterial {
  return onTexture(`sleeve ${word ?? ''}`, () => sleeveTexture(word), '#f2f2ee', 0.45);
}

/** The Timber kit's painted wood in `colour` turned on its side, so its brush marks run along a board, and the paint worn back to the grain along its edges. */
function paintedWood(ctx: CanvasRenderingContext2D, cw: number, ch: number, random: () => number, colour: string): void {
  const wood = timberTexture(random, 'painted', colour).image;
  for (let x = 0; x < cw; x += ch * 3) {
    ctx.save();
    ctx.translate(x, ch);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(wood, 0, 0, ch, ch * 3);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 40; i++) { // long brush strokes along the board
    const y = random() * ch;
    ctx.lineWidth = 1 + random() * 2;
    ctx.beginPath();
    ctx.moveTo(random() * cw * 0.3, y);
    ctx.lineTo(cw * (0.6 + random() * 0.4), y + (random() - 0.5) * 2);
    ctx.stroke();
  }
  for (const edge of [0, ch]) {
    for (let i = 0; i < 40; i++) blob(ctx, random() * cw, edge + (edge ? -1 : 1) * random() * 4, 1 + random() * 3, random, `rgba(${120 + random() * 30},${92 + random() * 20},60,0.7)`);
  }
}

/** A part of a sheet texture as [u0, v0, u1, v1], v running up as three's UVs do. */
export type SheetCell = readonly [number, number, number, number];

/** How the course's signs sheet is laid out, in its canvas's pixels: the board across the top, then a row of plates, then the flag. */
const SHEET = { w: 1024, h: 768, board: 512, plate: 160, plateGap: 8, plateY: 520, flag: [120, 80] as const, flagY: 688, plates: 6 };

/** A rectangle of the sheet, from its pixels (y down) to a cell (v up). */
const sheetCell = (x: number, y: number, w: number, h: number): SheetCell => [x / SHEET.w, 1 - (y + h) / SHEET.h, (x + w) / SHEET.w, 1 - y / SHEET.h];

/** Where each sign lies on `courseSignsMaterial`'s sheet: the board, plate `n` (1 to 6) and the flag. */
export const COURSE_SHEET = {
  board: sheetCell(0, 0, SHEET.w, SHEET.board),
  plate: (n: number): SheetCell => sheetCell(SHEET.plateGap + (n - 1) * (SHEET.plate + SHEET.plateGap), SHEET.plateY, SHEET.plate, SHEET.plate),
  flag: sheetCell(SHEET.plateGap, SHEET.flagY, SHEET.flag[0], SHEET.flag[1]),
};

/**
 * A course's signs in one sheet (#831), so the plates, the board and the flags are one material: across the top a rules board of painted wood in
 * `board`, `lines` lettered on it by hand in the barn's hand font in `ink` (the first bigger, as its heading) with mud splashed along its foot
 * and a dark ring and rust weep at each of its `fixings` (across and down the board, 0 to 1, where its screws go);
 * under it six plates in `colour`, each with a white rim and its number big in near-black, scuffed and dirtier towards its foot; and a flag in
 * `colour` with two white stripes and its hems. `COURSE_SHEET` says where each lies.
 */
export function courseSignsMaterial(
  colour: string, board: string, ink: string, lines: readonly string[], fixings: readonly (readonly [number, number])[] = [],
): THREE.MeshStandardMaterial {
  const key = `course signs ${colour} ${board} ${ink} ${lines.join('|')} ${fixings.join(' ')}`;
  return onTexture(key, () => drawn(key, SHEET.w, (ctx, cw, ch, random) => {
    ctx.fillStyle = '#5a5a52';
    ctx.fillRect(0, 0, cw, ch);
    // The board: the painted board's wood, the lines painted by hand, each a little off level.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cw, SHEET.board);
    ctx.clip();
    paintedWood(ctx, cw, SHEET.board, random, board);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      const style = 'bold'; // painted with a broad brush, to read from the saddle
      let px = Math.round(SHEET.board * (i === 0 ? 0.28 : 0.17));
      ctx.font = boardFont('board', px, style);
      while (px > 10 && ctx.measureText(line).width > cw * 0.92) ctx.font = boardFont('board', --px, style);
      const y = SHEET.board * (i === 0 ? 0.24 : 0.56 + (0.26 * (i - 1)) / Math.max(1, lines.length - 2));
      ctx.save();
      ctx.translate(cw / 2, y);
      ctx.rotate((random() - 0.5) * 0.025);
      ctx.fillStyle = ink;
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
    for (let i = 0; i < 60; i++) blob(ctx, random() * cw, SHEET.board - random() * random() * SHEET.board * 0.25, 1 + random() * 3, random, 'rgba(70,58,40,0.25)');
    // Where it is screwed to its stakes: the paint gone dark round each head and a rust weep run down from it, so the fixings show.
    for (const [u, v] of fixings) {
      const x = u * cw;
      const y = v * SHEET.board;
      const weep = ctx.createLinearGradient(0, y, 0, y + 40);
      weep.addColorStop(0, 'rgba(110,62,30,0.55)');
      weep.addColorStop(1, 'rgba(110,62,30,0)');
      ctx.fillStyle = weep;
      ctx.fillRect(x - 3, y, 6, 40);
      ctx.fillStyle = 'rgba(60,44,30,0.7)';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // The plates.
    for (let n = 1; n <= SHEET.plates; n++) {
      const x0 = SHEET.plateGap + (n - 1) * (SHEET.plate + SHEET.plateGap);
      const y0 = SHEET.plateY;
      const s = SHEET.plate;
      ctx.save();
      ctx.translate(x0, y0);
      ctx.beginPath();
      ctx.rect(0, 0, s, s);
      ctx.clip();
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, s, s);
      mottle(ctx, s, s, random, 6, 0.06);
      ctx.strokeStyle = '#f2f1ea';
      ctx.lineWidth = 11;
      ctx.strokeRect(15, 15, s - 30, s - 30);
      ctx.fillStyle = '#1b1a18';
      ctx.font = 'bold 100px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), s / 2, s / 2 + 5);
      scratches(ctx, s, s, random, 6, 'rgba(230,226,214,A)');
      const dirt = ctx.createLinearGradient(0, s * 0.55, 0, s); // splashed up from the grass
      dirt.addColorStop(0, 'rgba(70,56,36,0)');
      dirt.addColorStop(1, 'rgba(70,56,36,0.35)');
      ctx.fillStyle = dirt;
      ctx.fillRect(0, s * 0.55, s, s * 0.45);
      ctx.restore();
    }
    // The flag, as the pit's gate flags are: its colour, two white stripes, a pale hem at the top and a darker one at the foot.
    const [fw, fh] = SHEET.flag;
    ctx.save();
    ctx.translate(SHEET.plateGap, SHEET.flagY);
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, fw, fh);
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(0, fh * 0.29, fw, fh * 0.09);
    ctx.fillRect(0, fh * 0.62, fw, fh * 0.09);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(0, 0, fw, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, fh - 4, fw, 4);
    ctx.restore();
  }, SHEET.h), colour, 0.7);
}

/**
 * A painted board's material, for a box whose front face takes the whole texture (UVs 0..1 across it): the Timber kit's painted wood in
 * `colour`, its brush marks along the board, the paint worn back to the grain along its edges, and a darker rubbed patch under each of `rubs`
 * (0..1 along the board) where something hung there rubs it. `length` over `height` is the board's shape, so the patches stay round.
 */
export function paintedBoardMaterial(colour: string, rubs: readonly number[], length: number, height: number): THREE.MeshStandardMaterial {
  return onTexture(`board ${colour} ${rubs.join(',')} ${length.toFixed(2)}`, () => {
    const w = 512;
    const h = Math.max(32, Math.round((w * height) / length));
    return drawn(`board ${colour} ${rubs.join(',')} ${length.toFixed(2)}`, w, (ctx, cw, ch, random) => {
      paintedWood(ctx, cw, ch, random, colour);
      for (const at of rubs) { // where a helmet rests: greyed and darkened, the paint polished thin
        const x = at * cw;
        const g = ctx.createRadialGradient(x, ch * 0.75, 0, x, ch * 0.75, ch * 0.8);
        g.addColorStop(0, 'rgba(70,58,44,0.7)');
        g.addColorStop(0.55, 'rgba(70,58,44,0.35)');
        g.addColorStop(1, 'rgba(70,58,44,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - ch, 0, ch * 2, ch);
        for (let i = 0; i < 10; i++) {
          ctx.strokeStyle = `rgba(30,24,18,${0.2 + random() * 0.2})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          const sx = x + (random() - 0.5) * ch;
          const sy = ch * (0.5 + random() * 0.4);
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (random() - 0.5) * 10, sy + random() * 6);
          ctx.stroke();
        }
      }
    }, h);
  }, colour, 0.75);
}

/**
 * Slotted steel angle's material, for one 40 mm leg of it: chipped paint in `colour` punched along its length with a long slot and a round
 * hole in turn, the way shelving angle comes. The texture is the leg's width across (u 0..1) and a quarter of a metre along (v), so a leg
 * `l` long takes it as `worldBox(0.04, l, t, 0.04, 0.25)`.
 */
export function slottedAngleMaterial(colour: string): THREE.MeshStandardMaterial {
  return onTexture(`slotted ${colour}`, () => drawn(`slotted ${colour}`, 64, (ctx, w, h, random) => {
    ctx.fillStyle = colour; // the paint as paintTexture's, without its grimy foot, which banded a long post every tile
    ctx.fillRect(0, 0, w, h);
    mottle(ctx, w, h, random, 30, 0.07);
    scratches(ctx, w, h, random, 30, 'rgba(196,192,184,A)');
    for (let i = 0; i < 26; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 1 + random() * random() * 5;
      blob(ctx, x, y, r * 1.25, random, 'rgba(255,255,255,0.18)');
      blob(ctx, x, y, r, random, random() < 0.6 ? '#4b4a47' : '#6a4428');
    }
    const pitch = h / 3;
    const hole = (draw: (grow: number) => void): void => {
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; // the pressed edge, catching the light
      draw(2);
      ctx.fillStyle = 'rgba(110,62,30,0.7)'; // rust on the cut edge
      draw(1);
      ctx.fillStyle = '#121110';
      draw(0);
    };
    for (let i = 0; i < 3; i++) {
      const y = pitch * i + pitch * 0.12;
      const x = w * (0.42 + (random() - 0.5) * 0.02);
      hole((g) => {
        ctx.beginPath();
        ctx.roundRect(x - 6.5 - g, y - g, 13 + g * 2, pitch * 0.48 + g * 2, 6.5 + g);
        ctx.fill();
      });
      hole((g) => {
        ctx.beginPath();
        ctx.arc(w * 0.58, y + pitch * 0.75, 7 + g, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, 384), '#56606a', 0.6);
}

/** `t` not repeated past its edges: a decal whose dark top edge, wrapped, drew a line along its foot. */
function clamped(t: THREE.CanvasTexture): THREE.CanvasTexture {
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A material made once for its key and shared, with no page to draw on its `plain` colour. */
function sharedOn(key: string, make: () => THREE.CanvasTexture, plain: string, settings: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const old = flat.get(key);
  if (old) return old;
  const page = typeof document !== 'undefined';
  const m = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : plain, map: page ? make() : null, ...settings });
  m.name = `workshop ${key}`;
  flat.set(key, m);
  return m;
}

let cutOutDepth: THREE.MeshDepthMaterial | null = null;

/**
 * Gives every mesh under `root` drawn with a cut-out kit stuff (the mesh, the vented guard: alpha-tested over a map) the one
 * shadow material they share, made once here. Without it three.js makes each such material a shadow material of its own the first frame it
 * casts, and again in a frame after anything frees the stuff: the smoke's play part caught the parts washer's tray doing so in the barn
 * (#831). Three.js copies the map, the cut-out and the side over at each draw, so one serves them all, as a girl's cut-out garments' do.
 */
export function cutOutShadows(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.customDepthMaterial) return;
    const m: unknown = o.material;
    if (!(m instanceof THREE.MeshStandardMaterial) || !(m.alphaTest > 0) || !(m.map || m.alphaMap)) return;
    o.customDepthMaterial = cutOutDepth ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  });
}

/**
 * A perforated guard's steel, gone straw, brown and blue with heat and sooted (the heat texture), punched through with staggered round
 * holes you see the hot part through: alpha-tested and drawn on both sides, for an open shell round a silencer. A quarter of a metre a tile.
 */
export function ventedGuardMaterial(): THREE.MeshStandardMaterial {
  return sharedOn('vented guard', () => drawn('vented guard', 256, (ctx, w, h) => {
    ctx.drawImage(heatTexture().image, 0, 0, w, h);
    const step = w / 10;
    const ring = (x: number, y: number) => {
      for (const dx of [0, -w]) {
        ctx.fillStyle = 'rgba(20,16,12,0.5)'; // a dark ring where the punch pressed it
        ctx.beginPath();
        ctx.arc(x + dx, y, step * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const hole = (x: number, y: number) => {
      for (const dx of [0, -w]) {
        ctx.beginPath();
        ctx.arc(x + dx, y, step * 0.27, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const at = (fn: (x: number, y: number) => void) => {
      for (let row = 0; row < 10; row++) for (let col = 0; col < 10; col++) fn((col + 0.5 + (row % 2) * 0.5) * step, (row + 0.5) * step);
    };
    at(ring);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    at(hole);
    ctx.globalCompositeOperation = 'source-over';
  }), '#5a4c44', { roughness: 0.7, metalness: 0.45, alphaTest: 0.5, side: THREE.DoubleSide });
}

/**
 * A spill's stain, for a plane laid a millimetre off a face round where it was spilt: `fuel` a brown tide-marked patch with runs out to
 * its edges, `oil` the ground kit's black blot, `feed` dust and spilt pellets round a bin's foot, thickest where the scoop comes out at the
 * canvas's foot (#1358). See-through where there is none.
 */
export function stainMaterial(kind: 'fuel' | 'oil' | 'feed'): THREE.MeshStandardMaterial {
  const [r, g, b] = [52, 32, 12];
  const settings = { transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  // Oil is the ground kit's soft blot, the farm's one oil stain, so no second one is drawn here (#738's recheck); fuel is its own, tide-marked.
  if (kind === 'oil') return sharedOn('stain oil', () => oilStainTexture(null, 'blot'), '#120e0a', settings);
  if (kind === 'feed') {
    return sharedOn('stain feed', () => drawn('stain feed', 256, (ctx, w, h, random) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { // pale meal dust, a ragged ring round the foot, heaviest at the front
        const a = random() * Math.PI * 2;
        const front = Math.max(0, Math.sin(a));
        const at = w * (0.3 + random() * 0.08 + front * 0.08);
        const x = w / 2 + Math.cos(a) * at;
        const y = h / 2 + Math.sin(a) * at;
        const rad = w * (0.05 + random() * 0.06 + front * 0.05);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, `rgba(196,172,120,${0.5 + front * 0.3})`);
        grad.addColorStop(1, 'rgba(196,172,120,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 420; i++) { // the pellets: short brown cylinders lying every way, most in front
        const a = random() < 0.6 ? Math.PI * (0.2 + random() * 0.6) : random() * Math.PI * 2;
        const at = w * (0.3 + random() * 0.17);
        const x = w / 2 + Math.cos(a) * at;
        const y = h / 2 + Math.sin(a) * at;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(random() * Math.PI);
        ctx.fillStyle = 'rgba(40,28,14,0.45)';
        ctx.fillRect(-2.2, -0.6, 5, 2.6);
        ctx.fillStyle = `rgb(${150 + random() * 40},${116 + random() * 30},${60 + random() * 20})`;
        ctx.fillRect(-2.5, -1.2, 5, 2.4);
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'destination-in'; // faded out before the plane's edge, so it never shows as a square
      const edge = ctx.createRadialGradient(w / 2, h / 2, w * 0.4, w / 2, h / 2, w * 0.5);
      edge.addColorStop(0, 'rgba(0,0,0,1)');
      edge.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }), '#b89a62', { ...settings, roughness: 0.9 });
  }
  return sharedOn(`stain ${kind}`, () => drawn(`stain ${kind}`, 128, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { // the soaked patch, ragged, round the middle where the cap or the spout stands
      const a = random() * Math.PI * 2;
      const at = w * (0.12 + random() * 0.18);
      const x = w / 2 + Math.cos(a) * at;
      const y = h / 2 + Math.sin(a) * at;
      const rad = w * (0.07 + random() * 0.1);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${r},${g},${b},0.75)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ctx.strokeStyle = `rgba(${r * 0.6},${g * 0.6},${b * 0.6},0.22)`; // the tide line where a spill dried, soft
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.2) {
      const rr = w * (0.27 + 0.05 * Math.sin(a * 3 + 1) + random() * 0.03);
      const x = w / 2 + Math.cos(a) * rr;
      const y = h / 2 + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < 6; i++) { // runs out from it, the way the tank's top sheds it
      const a = random() * Math.PI * 2;
      const len = w * (0.2 + random() * 0.25);
      ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
      ctx.lineWidth = 2 + random() * 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * w * 0.2, h / 2 + Math.sin(a) * h * 0.2);
      ctx.lineTo(w / 2 + Math.cos(a) * (w * 0.2 + len), h / 2 + Math.sin(a) * (h * 0.2 + len));
      ctx.stroke();
    }
  }), '#5c3c16', settings);
}

/**
 * A green garden hose's reinforced PVC (#1358), for a tube or a torus whose u runs along the hose and v round it: fine moulded ribs round it,
 * a yellow maker's stripe along it with its name printed in it, the green dulled and scuffed with dirt in places. The ribs repeat 40 times
 * over u, about every 5 cm on a two metre length. Shared; never change it.
 */
export function gardenHoseMaterial(): THREE.MeshStandardMaterial {
  return sharedOn('garden hose', () => {
    const t = drawn('garden hose', 128, (ctx, w, h, random) => {
      ctx.fillStyle = '#2f7a3a';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 4) { // the ribs, a dark line and a lit one round the hose
        ctx.fillStyle = 'rgba(10,40,16,0.35)';
        ctx.fillRect(x, 0, 1, h);
        ctx.fillStyle = 'rgba(150,210,150,0.18)';
        ctx.fillRect(x + 1, 0, 1, h);
      }
      ctx.fillStyle = '#d8b62a'; // the stripe along it, with the maker's mark in it, a quarter of the way round from where u starts
      ctx.fillRect(0, h * 0.19, w, h * 0.12);
      ctx.fillStyle = 'rgba(40,60,20,0.7)';
      for (let x = 6; x < w; x += 30) ctx.fillRect(x, h * 0.22, 14, h * 0.06);
      for (let i = 0; i < 30; i++) { // dirt and scuffs
        ctx.fillStyle = `rgba(${random() < 0.5 ? '70,58,40' : '180,190,170'},${0.1 + random() * 0.2})`;
        ctx.fillRect(random() * w, random() * h, 2 + random() * 8, 1 + random() * 4);
      }
    }, 32);
    t.repeat.set(40, 1);
    return t;
  }, '#2f7a3a', { roughness: 0.5 });
}

/**
 * A big moulding in matt polyethylene (#1358), for a bin's side whose v runs from its foot (0) to its top (1) and whose u goes twice round it:
 * the colour sun-faded towards the top, the faint swirl of the moulding, scuffed grey and grimed low down where boots and the barrow knock it,
 * and with `dust` a pale film of feed dust and chaff over all of it (for a lid). Shared for each colour and dust; never change it.
 */
export function mouldedPlasticMaterial(colour: string, dust = 0): THREE.MeshStandardMaterial {
  return sharedOn(`moulded ${colour} ${dust}`, () => drawn(`moulded ${colour} ${dust}`, 256, (ctx, w, h, random) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    const sun = ctx.createLinearGradient(0, 0, 0, h * 0.6); // faded towards the top
    sun.addColorStop(0, 'rgba(214,214,186,0.22)');
    sun.addColorStop(1, 'rgba(214,214,186,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h * 0.6);
    mottle(ctx, w, h, random, 26, 0.05);
    for (let i = 0; i < 36; i++) { // scuffs low down, short and mostly sideways
      const y = h * (1 - Math.pow(random(), 1.6) * 0.35);
      ctx.fillStyle = `rgba(${random() < 0.6 ? '150,150,140' : '46,40,30'},${0.12 + random() * 0.22})`;
      ctx.fillRect(random() * w, y, 3 + random() * 16, 1 + random() * 2);
    }
    footAndDust(ctx, w, h, random, 0.3, dust);
    for (let i = 0; i < 60 * dust; i++) { // chaff
      ctx.fillStyle = `rgba(${170 + random() * 40},${140 + random() * 30},${80 + random() * 20},${0.4 + random() * 0.4})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 4, 1);
    }
  }), colour, { roughness: 0.78 });
}

/**
 * Brass fittings (#1358): a dull brown tarnish worn back to bright yellow brass in streaks and at the edges where hands and threads rub it,
 * with green verdigris in a few pits. A quarter of a metre a tile. Shared; never change it.
 */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return sharedOn('brass', () => drawn('brass', 64, (ctx, w, h, random) => {
    ctx.fillStyle = '#8a6a30';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { // worn bright
      ctx.fillStyle = `rgba(226,190,100,${0.25 + random() * 0.4})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 14, 1 + random() * 3);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = `rgba(80,130,100,${0.2 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
  }), '#b08a3c', { roughness: 0.35, metalness: 0.8 });
}

/** The made-up oil firm whose drums end up as the barn's scrap bin (#2190): its name and lines, never a real make (tools/realMakes.json). */
export const DRUM_LABEL = { name: 'FELLSIDE', lines: ['MULTIGRADE MOTOR OIL', '20W-50', '25 L'] };

/**
 * An old oil drum's side (#2190), for a cylinder whose u goes once round it from +z towards +x and whose v runs from its foot (0) to its top
 * (1): its maker's colour faded by the sun, more towards the top, chalky and scuffed, the ghost of its label at `labelU` round from +z with the
 * name and lines rubbed half away, rust creeping up from the foot and freckling higher, and a dark grime where it stands. Shared for each
 * colour and place; never change it.
 */
export function drumPaintMaterial(colour = '#2d6a4c', labelU = 0.15): THREE.MeshStandardMaterial {
  const key = `drum ${colour} ${labelU}`;
  return sharedOn(key, () => drawn(key, 512, (ctx, w, h, random) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    const sun = ctx.createLinearGradient(0, 0, 0, h); // faded most at the top, where the light falls
    sun.addColorStop(0, 'rgba(226,214,180,0.34)');
    sun.addColorStop(0.7, 'rgba(226,214,180,0.12)');
    sun.addColorStop(1, 'rgba(226,214,180,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { // chalky blooms and darker patches
      const x = random() * w;
      const y = random() * h;
      const r = 6 + random() * 40;
      const c = random() < 0.55 ? '235,228,206' : '20,30,22';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${c},${0.06 + random() * 0.1})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // The ghost of the label: a paler panel and its lettering, worn away in strokes, as if years of hands and rain had rubbed it.
    const lx = labelU * w;
    const lw = w * 0.15;
    const top = h * 0.28;
    const lh = h * 0.42;
    ctx.fillStyle = 'rgba(232,222,190,0.13)';
    ctx.fillRect(lx - lw / 2, top, lw, lh);
    ctx.strokeStyle = 'rgba(232,222,190,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - lw / 2 + 4, top + 4, lw - 8, lh - 8);
    ctx.fillStyle = 'rgba(150,52,32,0.2)';
    ctx.fillRect(lx - lw / 2 + 4, top + lh * 0.2, lw - 8, lh * 0.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244,236,212,0.3)';
    ctx.font = `bold ${Math.round(lh * 0.15)}px sans-serif`;
    ctx.fillText(DRUM_LABEL.name, lx, top + lh * 0.3, lw - 12);
    ctx.fillStyle = 'rgba(30,40,32,0.24)';
    DRUM_LABEL.lines.forEach((line, i) => {
      ctx.font = `bold ${Math.round(lh * (i ? 0.13 : 0.075))}px sans-serif`;
      ctx.fillText(line, lx, top + lh * (0.55 + i * 0.15), lw - 12);
    });
    for (let i = 0; i < 110; i++) { // rubbed away: strokes of the faded paint over the label, mostly across
      const x = lx - lw / 2 + random() * lw;
      const y = top + random() * lh;
      ctx.strokeStyle = `rgba(${random() < 0.5 ? '72,118,92' : '88,130,104'},${0.25 + random() * 0.45})`;
      ctx.lineWidth = 1 + random() * 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.3) * 40, y + (random() - 0.5) * 10);
      ctx.stroke();
    }
    for (let i = 0; i < 60; i++) { // scratches to the steel's grey
      const x = random() * w;
      const y = random() * h;
      ctx.strokeStyle = `rgba(170,168,160,${0.15 + random() * 0.3})`;
      ctx.lineWidth = 0.6 + random();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 30, y + (random() - 0.5) * 8);
      ctx.stroke();
    }
    // Rust from the foot (the canvas's foot is the drum's), ragged and bubbling up, and freckles of it higher up.
    // A ragged front, higher in places, solid under it and breaking up into a scatter of fine grains above it, never round blots.
    let walk = 0; // the front's height wanders as a walk, smoothed, so no two stretches of it are alike
    let front = h * 0.8;
    for (let x = 0; x < w; x += 2) {
      walk = walk * 0.9 + (random() - 0.5) * 0.06;
      const target = h * (0.8 + walk - (random() < 0.04 ? random() * 0.1 : 0)); // now and then a blister of it reaching higher
      front += (target - front) * 0.35;
      const run = ctx.createLinearGradient(0, front, 0, h);
      run.addColorStop(0, 'rgba(126,62,26,0.35)');
      run.addColorStop(0.4, 'rgba(118,58,24,0.7)');
      run.addColorStop(1, 'rgba(84,42,20,0.95)');
      ctx.fillStyle = run;
      ctx.fillRect(x, front, 2, h - front);
    }
    for (let i = 0; i < 2600; i++) {
      const x = random() * w;
      const y = h * (0.98 - random() ** 1.8 * 0.4);
      ctx.fillStyle = `rgba(${random() < 0.5 ? '142,72,28' : '96,48,20'},${0.15 + random() * 0.35})`;
      ctx.fillRect(x, y, 1 + random() * 2, 1 + random() * 1.5);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(130,64,26,${0.3 + random() * 0.4})`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h * 0.75, 0.8 + random() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const grime = ctx.createLinearGradient(0, h * 0.9, 0, h); // the floor's dirt where it stands
    grime.addColorStop(0, 'rgba(28,22,16,0)');
    grime.addColorStop(1, 'rgba(28,22,16,0.6)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
  }, 256), colour, { roughness: 0.72, metalness: 0.25 });
}

/** How wide the square that `footRingMaterial` is drawn on is, in metres, for a drum 0.3 m across standing in its middle. */
export const FOOT_RING_SIZE = 0.75;

/**
 * The dark ring of old oil on the floor round a drum's foot (#2190), for a square `FOOT_RING_SIZE` across laid flat a few millimetres up with
 * the drum in its middle: darkest just outside the foot, ragged, and fading out about 14 cm beyond it, see-through elsewhere. Shared.
 */
export function footRingMaterial(): THREE.MeshStandardMaterial {
  return sharedOn('foot ring', () => drawn('foot ring', 256, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    const c = w / 2;
    const foot = (0.15 / FOOT_RING_SIZE) * w; // the drum's radius on the canvas
    for (let i = 0; i < 260; i++) { // soft blots round the foot, thickest against it, thinning outward
      const a = random() * Math.PI * 2;
      const r = 4 + random() * 14;
      const d = foot + random() ** 1.8 * (w * 0.46 - foot - r); // every blot inside the square, so no edge of it ever shows on the floor
      const x = c + Math.cos(a) * d;
      const y = c + Math.sin(a) * d;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const k = 0.3 + 0.3 * (1 - (d - foot) / (w * 0.27));
      g.addColorStop(0, `rgba(22,16,10,${k})`);
      g.addColorStop(1, 'rgba(22,16,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const ring = ctx.createRadialGradient(c, c, foot * 0.9, c, c, foot + w * 0.12); // and a darker band hard against the foot
    ring.addColorStop(0, 'rgba(18,13,8,0.9)');
    ring.addColorStop(0.4, 'rgba(18,13,8,0.6)');
    ring.addColorStop(1, 'rgba(18,13,8,0)');
    ctx.fillStyle = ring;
    ctx.fillRect(0, 0, w, h);
  }), '#ffffff', { transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // its colour all the canvas's, fully matte so only its darkening shows, not a square of other sheen
}

/**
 * A workshop rag (#2190): a cut of old cotton sheet gone grey-brown with use, its weave showing, with a few broad soft stains of black oil
 * soaked into it (darkest at their middles, feathering out through the weave, never a hard stroke), dirtier towards the hem (the canvas's
 * foot), which hangs nearest the oil. Its outline is cut out of the canvas: corners rounded off and a hem that sags a little and is softly
 * frayed, so a plain sheet of triangles reads as cloth. Two-sided, for a cloth hung over something. Shared, for each `colour`: a rag of another
 * cloth (the pit's red one, #2238) is the same cotton dyed, its colour multiplying the canvas, so it shares the one texture. `pattern` 'check'
 * is a cut of old checked shirt (the rag you wipe the dipstick on, #2238): a faded red and cream check woven in under the same weave, grime,
 * stains and fray, on a texture of its own.
 */
function ragMaterial(colour: string | null = null, pattern: RagPattern = 'plain'): THREE.MeshStandardMaterial {
  const cut = pattern === 'plain' ? 'rag' : `rag ${pattern}`;
  return sharedOn(colour ? `${cut} ${colour}` : cut, () => drawn(cut, 256, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    // The cloth's outline: rounded corners, the hem's line sagging and wandering gently, frayed in short soft threads.
    const corner = w * 0.26;
    const hemAt = (x: number): number => h - 14 - 7 * Math.sin((x / w) * Math.PI) - 6 * Math.abs(Math.sin((x / w) * Math.PI * 2.5)); // in soft lobes
    ctx.beginPath();
    ctx.moveTo(corner, 2);
    ctx.lineTo(w - corner, 2);
    ctx.quadraticCurveTo(w - 2, 2, w - 2, corner);
    ctx.lineTo(w - 2, hemAt(w) - corner);
    ctx.quadraticCurveTo(w - 2, hemAt(w - 2), w - corner, hemAt(w - corner));
    for (let x = w - corner; x > corner; x -= 4) ctx.lineTo(x, hemAt(x));
    ctx.quadraticCurveTo(2, hemAt(2), 2, hemAt(0) - corner);
    ctx.lineTo(2, corner);
    ctx.quadraticCurveTo(2, 2, corner, 2);
    ctx.closePath();
    ctx.fillStyle = pattern === 'check' ? '#c9bc9f' : '#a29b8e';
    ctx.fill();
    ctx.save();
    ctx.clip(); // everything else is drawn inside the cloth
    if (pattern === 'check') { // a shirt's check: red bands both ways over the cream, darker where they cross, faded with washing
      const step = w / 13;
      ctx.fillStyle = 'rgba(128,46,38,0.5)';
      for (let x = 0; x < w; x += step) ctx.fillRect(x, 0, step / 2, h);
      for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, step / 2);
      ctx.fillStyle = 'rgba(70,20,18,0.25)'; // a dark thread down the middle of each band
      for (let x = step / 4; x < w; x += step) ctx.fillRect(x - 0.5, 0, 1, h);
      for (let y = step / 4; y < h; y += step) ctx.fillRect(0, y - 0.5, w, 1);
    }
    for (let x = 0; x < w; x += 3) { // the weave, both ways
      ctx.fillStyle = `rgba(60,56,50,${0.07 + random() * 0.07})`;
      ctx.fillRect(x, 0, 1, h);
    }
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = `rgba(240,236,226,${0.05 + random() * 0.05})`;
      ctx.fillRect(0, y, w, 1);
    }
    const grime = ctx.createLinearGradient(0, 0, 0, h); // dirtier towards the hem
    grime.addColorStop(0, 'rgba(46,38,26,0.05)');
    grime.addColorStop(1, 'rgba(46,38,26,0.42)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 0, w, h);
    // Four broad stains where oil soaked in, one on the part that hangs inside: each a cluster of soft blots round a middle, darkest there and feathering out, a paler tide-line
    // of thinner oil just outside it, as oil wicks through cotton.
    for (const [sx, sy, size] of [[0.3, 0.62, 0.22], [0.72, 0.42, 0.16], [0.55, 0.85, 0.13], [0.6, 0.16, 0.15]]) { // the last on the fall inside
      const cx = sx * w;
      const cy = sy * h;
      const reach = size * w;
      const tide = ctx.createRadialGradient(cx, cy, reach * 0.7, cx, cy, reach * 1.35);
      tide.addColorStop(0, 'rgba(92,70,40,0.18)');
      tide.addColorStop(1, 'rgba(92,70,40,0)');
      ctx.fillStyle = tide;
      ctx.fillRect(cx - reach * 1.4, cy - reach * 1.4, reach * 2.8, reach * 2.8);
      for (let i = 0; i < 22; i++) {
        const a = random() * Math.PI * 2;
        const d = random() ** 1.5 * reach * 0.6;
        const x = cx + Math.cos(a) * d;
        const y = cy + Math.sin(a) * d * 0.8;
        const r = reach * (0.25 + random() * 0.35);
        const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
        blot.addColorStop(0, `rgba(26,19,12,${0.16 + random() * 0.12})`);
        blot.addColorStop(0.6, 'rgba(34,25,15,0.08)');
        blot.addColorStop(1, 'rgba(34,25,15,0)');
        ctx.fillStyle = blot;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 300; i++) { // fine grime caught in the weave, more in its lower half
      ctx.fillStyle = `rgba(30,24,16,${0.06 + random() * 0.12})`;
      ctx.fillRect(random() * w, h * random() ** 0.6, 1 + random() * 1.5, 1 + random() * 1.5);
    }
    if (pattern === 'check') { // the dipstick's wiped on its middle, over and over: dark streaks of old oil along one way
      for (let i = 0; i < 14; i++) {
        const y = h * (0.38 + random() * 0.24);
        const x = w * (0.3 + random() * 0.2);
        ctx.fillStyle = `rgba(28,20,12,${0.2 + random() * 0.18})`;
        ctx.fillRect(x, y, w * (0.15 + random() * 0.25), 3 + random() * 5);
      }
    }
    ctx.restore();
    for (let x = corner * 0.7; x < w - corner * 0.7; x += 2 + random() * 3) { // short frayed threads off the hem, the cloth's own colour
      ctx.fillStyle = `rgba(110,102,90,${0.6 + random() * 0.4})`;
      ctx.fillRect(x, hemAt(x) - 1, 1, 2 + random() * 4);
    }
  }), pattern === 'check' ? '#a8705e' : '#8a8476', { roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5, ...(colour ? { color: colour } : {}) });
}

/** What a rag was cut from: the workshop's plain cotton sheet, or an old checked shirt. */
export type RagPattern = 'plain' | 'check';

/**
 * A rag (#2190, #2227), the one the bench top and the scrap bin share: a sheet of the rag's cotton (ragMaterial), `across` by `along` cells,
 * each point put where `lay(u, s, out)` says, `u` across it from -0.5 to 0.5 and `s` along it from 0 (the canvas's top) to 1 (its hem), so how
 * it lies is the caller's: crumpled flat on the bench, or draped over the scrap bin's rim. Laid flat with `s` along +z, it faces up. It takes
 * shadow but casts none: a cut-out sheet's shadow stood the bin's rag off the side on a square of its own (#2190). `colour` dyes the cotton,
 * and `pattern` 'check' cuts it from an old checked shirt instead. `part` lays only that piece of the sheet, [u from, u to, s from, s to] of it
 * from 0 to 1, with `u` and `s` still running over the whole sheet: a corner of a bunched rag hanging loose, laid on its own (#2238).
 */
export function ragMesh(
  lay: (u: number, s: number, out: THREE.Vector3) => void,
  { across = 16, along = 30, colour = null, pattern = 'plain', part = [0, 1, 0, 1] }:
    { across?: number, along?: number, colour?: string | null, pattern?: RagPattern, part?: [number, number, number, number] } = {},
): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const at = new THREE.Vector3();
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const u = part[0] + (part[1] - part[0]) * (i / across);
      const s = part[2] + (part[3] - part[2]) * (j / along);
      lay(u - 0.5, s, at);
      pos.push(at.x, at.y, at.z);
      uv.push(u, 1 - s); // the canvas's top at s 0, its hem at s 1
    }
  }
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      const b = a + across + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1); // its material is two-sided: an underside that shows is cloth too
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const rag = new THREE.Mesh(geo, ragMaterial(colour, pattern));
  rag.name = 'rag';
  rag.castShadow = false;
  rag.receiveShadow = true;
  return rag;
}

/** How long the kit's spark plug is standing up, from the foot of its thread to the top of its terminal, in metres. */
export const SPARK_PLUG_LENGTH = 0.0935;

/**
 * A spark plug standing up (#2227), the one the parts rack stands in its bin, a job by hand takes off it into your hands, and the scrap bin's
 * bed has two old ones of: the thread with its electrode, the hex, the insulator and the terminal on top, from y 0 to `SPARK_PLUG_LENGTH`. A
 * third over a real plug's size, as the rack drew it first; the rack draws it 2.2 times that to be seen across the barn and the bin 0.75, a
 * real 16 mm hex. One mesh for each material, so an old one whose terminal is the steel's is two.
 */
export function sparkPlug({ steel, ceramic, terminal }: { steel: THREE.Material, ceramic: THREE.Material, terminal: THREE.Material }): THREE.Group {
  const p = new Parts();
  p.add(steel, new THREE.CylinderGeometry(0.0075, 0.0075, 0.022, 8), 0, 0.011, 0); // the thread
  p.add(steel, new THREE.BoxGeometry(0.003, 0.006, 0.001), 0, 0.024, 0); // the electrode
  p.add(steel, new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 6), 0, 0.028, 0); // the hex
  p.add(ceramic, new THREE.CylinderGeometry(0.0085, 0.0095, 0.045, 10), 0, 0.0565, 0); // the insulator
  p.add(terminal, new THREE.CylinderGeometry(0.0035, 0.0035, 0.014, 6), 0, 0.0865, 0); // the terminal
  const g = p.build();
  g.name = 'sparkPlug';
  return g;
}

/**
 * Old engine oil run down a painted side (#2190), for a patch of it whose u goes across the run and whose v runs from the foot (0) to just
 * under the rim (1), with `pools` the v of each place the run met a ridge and beaded along it: one tongue of oil straight down under its own
 * weight from where it came over the rim, widest there (about 40 per cent of the patch) and thinning to a sixth of it, see-through amber at
 * its edges and near black down its middle, a short second tongue split off at the first bead, and a drop where each stops. Wet and glossy,
 * see-through elsewhere, laid a millimetre off the side. Shared for each set of pools.
 */
export function oilDribbleMaterial(pools: readonly number[] = [0.33, 0.69]): THREE.MeshStandardMaterial {
  const key = `dribble ${pools.map((p) => p.toFixed(3)).join(' ')}`;
  return sharedOn(key, () => drawn(key, 128, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    const rowOf = (v: number): number => (1 - v) * h; // the canvas's top is the patch's top
    const poolRows = pools.map(rowOf);
    /** One row of a tongue at canvas `y`: `half` wide either side of `x`, darkest down its middle, amber and fading over its outer third. */
    const row = (x: number, y: number, half: number, dark: number): void => {
      const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
      g.addColorStop(0, 'rgba(110,70,24,0)');
      g.addColorStop(0.18, `rgba(96,60,20,${0.3 * dark})`);
      g.addColorStop(0.5, `rgba(48,28,10,${0.5 * dark})`);
      g.addColorStop(0.82, `rgba(96,60,20,${0.3 * dark})`);
      g.addColorStop(1, 'rgba(110,70,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - half, y, half * 2, 1.5);
    };
    /** A tongue from canvas row `from` to `to`, `wide` to `narrow` across (as fractions of the patch), beading at each pool it passes. */
    const tongue = (x0: number, from: number, to: number, wide: number, narrow: number): void => {
      for (let y = from; y < to; y++) {
        const t = (y - from) / (to - from);
        const bead = poolRows.reduce((s, p) => s + Math.exp(-(((y - p + 4) / 9) ** 2)), 0); // where it sat on a hoop's top and spread along it
        const half = (w / 2) * (wide + (narrow - wide) * t ** 0.8) * (1 + 0.35 * bead / (wide + (narrow - wide) * t ** 0.8)) * (1 + 0.04 * Math.sin(y * 0.21));
        row(x0 + 2.5 * Math.sin(y * 0.031) + 1.2 * Math.sin(y * 0.083 + 1), y, half, Math.min(1, 0.85 + 0.25 * bead)); // wavering a little as it runs
      }
      const drop = (w / 2) * narrow * 1.5; // the drop where it stopped, rounded
      const g = ctx.createRadialGradient(x0, to, 0, x0, to, drop);
      g.addColorStop(0, 'rgba(20,12,5,0.85)');
      g.addColorStop(0.6, 'rgba(60,36,12,0.5)');
      g.addColorStop(1, 'rgba(96,60,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x0, to, drop, drop * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const x0 = w * (0.46 + (random() - 0.5) * 0.04);
    const over = ctx.createRadialGradient(x0, 0, 0, x0, 0, w * 0.32); // where it came over the rim: a wider, thinner smear under the edge
    over.addColorStop(0, 'rgba(30,18,8,0.6)');
    over.addColorStop(1, 'rgba(96,60,20,0)');
    ctx.fillStyle = over;
    ctx.fillRect(0, 0, w, w * 0.32);
    tongue(x0, 0, h * 0.9, 0.36, 0.09);
    const split = Math.max(...poolRows); // the lower edge of the first bead it met, coming down
    tongue(x0 + w * 0.17, Math.min(...poolRows) + 3, split - 14, 0.13, 0.08);
  }, 512), '#2a1a0c', { transparent: true, depthWrite: false, roughness: 0.18, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/**
 * Solvent and oil run down a painted side from the rim above it: a dark tide just under the edge and drips down from it, see-through
 * elsewhere. For a plane laid a millimetre off the side with its top at the rim (the canvas's top is the plane's top), twice as wide as tall.
 */
export function dripsMaterial(): THREE.MeshStandardMaterial {
  return sharedOn('drips', () => clamped(drawn('drips', 256, (ctx, w, h, random) => {
    ctx.clearRect(0, 0, w, h);
    const band = ctx.createLinearGradient(0, 0, 0, h * 0.3);
    band.addColorStop(0, 'rgba(34,26,14,0.6)');
    band.addColorStop(1, 'rgba(34,26,14,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h * 0.3);
    for (let i = 0; i < 18; i++) {
      const x = random() * w;
      const len = h * (0.15 + random() * random() * 0.8);
      const wide = 1.5 + random() * 3;
      const run = ctx.createLinearGradient(0, 0, 0, len);
      run.addColorStop(0, 'rgba(30,22,12,0.65)');
      run.addColorStop(1, 'rgba(30,22,12,0.3)');
      ctx.fillStyle = run;
      ctx.fillRect(x, 0, wide, len);
      ctx.beginPath(); // the bead at its foot
      ctx.arc(x + wide / 2, len, wide * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 128)), '#2a2216', { transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/**
 * Lays a cylinder's UVs (CylinderGeometry's, 0..1) in metres of this kit's tile with u along its `len` and v round its radius `r`: the
 * paint's grimy foot then runs round a tube rather than ringing it at every tile, and on a thin one never shows. Its end caps (their normals
 * along the axis) are laid flat across in metres instead: given the side's mapping, a cap's paint was drawn out into streaks like grain (#738).
 */
export function tubeUVs<G extends THREE.BufferGeometry>(geo: G, r: number, len: number): G {
  const uv = geo.getAttribute('uv');
  const normal = geo.getAttribute('normal');
  const capped = geo instanceof THREE.CylinderGeometry; // a torus's normals point along y in places too, but it has no caps
  for (let i = 0; i < uv.count; i++) {
    if (capped && Math.abs(normal.getY(i)) > 0.99) uv.setXY(i, (uv.getX(i) * 2 * r) / WORKSHOP_TILE, (uv.getY(i) * 2 * r) / WORKSHOP_TILE);
    else uv.setXY(i, (uv.getY(i) * len) / WORKSHOP_TILE, (uv.getX(i) * 2 * Math.PI * r) / WORKSHOP_TILE);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Stretches a geometry's UVs, 0..1 across, to `u` by `v` tiles: a cylinder of radius r and height h as `tiledUVs(geo, 2πr / tile, h / tile)`. */
export function tiledUVs<G extends THREE.BufferGeometry>(geo: G, u: number, v: number): G {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  uv.needsUpdate = true;
  return geo;
}

/** Where a clamp lies: the middle of its pivot on the surface (y its underside) and its turn, its jaws towards -z before the turn. */
export interface ClampSpot { x: number; y: number; z: number; ry?: number }

/** Oil run down a side (#1411): dark amber, wet and glossy, only a little see-through, for a run down a can or a bottle laid a hair off it. */
export function wetOilMaterial(): THREE.MeshStandardMaterial {
  const old = flat.get('wetOil');
  if (old) return old;
  const m = new THREE.MeshStandardMaterial({ color: '#3a2205', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'workshop wetOil';
  flat.set('wetOil', m);
  return m;
}

/**
 * A run of oil down a surface (#1411): a flat bead along `path` (each point with the surface's outward normal there), `wide` across at its start
 * narrowing to `narrow`, a hair off the surface at its edges and swelling a little along its middle, so it reads as a wet streak, not a cord.
 */
export function oilRunGeometry(path: ReadonlyArray<readonly [THREE.Vector3, THREE.Vector3]>, wide: number, narrow: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const last = path.length - 1;
  path.forEach(([p, n], i) => {
    tangent.subVectors(path[Math.min(last, i + 1)][0], path[Math.max(0, i - 1)][0]).normalize();
    side.crossVectors(tangent, n).normalize();
    const half = ((wide + (narrow - wide) * (i / last)) / 2) * (1 + 0.14 * Math.sin(i * 1.9));
    for (const [across, lift] of [[-1, 0.0003], [0, 0.0003 + half * 0.32], [1, 0.0003]]) {
      pos.push(p.x + n.x * lift + side.x * across * half, p.y + n.y * lift + side.y * across * half, p.z + n.z * lift + side.z * across * half);
    }
    if (i > 0) {
      const a = (i - 1) * 3;
      const b = i * 3;
      index.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1); // wound to face out along the normals
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); // none drawn, but a merge wants one
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The clamps' metal (#1411): a crocodile clamp's copper-plated jaws and its steel pin and spring in one material, told apart by vertex colour. */
function clampMetal(): THREE.MeshStandardMaterial {
  const old = flat.get('clampMetal');
  if (old) return old;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 });
  m.name = 'workshop clampMetal';
  flat.set('clampMetal', m);
  return m;
}

/** Gives every corner of `geo` the colour `hex`, for a material drawn in its vertex colours. */
function tinted<G extends THREE.BufferGeometry>(geo: G, hex: string): G {
  const c = new THREE.Color(hex);
  const n = geo.getAttribute('position').count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) rgb.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return geo;
}

const CLAMP_COPPER = '#c98250';
const CLAMP_FOLD = '#9a5c30';
const CLAMP_STEEL = '#b4b7ba';

/**
 * A crocodile clamp lying on its side (#1411), as on jump leads, a booster pack and a battery charger: two halves on a steel pivot pin, each a
 * copper-plated jaw with a row of teeth cut along its inner edge and a fold along its back, and a moulded handle in `handle` flaring out behind
 * the pivot, opened by `open` radians so the gap between the teeth shows; a steel spring coiled round the pin over the halves, its legs pressing
 * on the handles. `size` is its length (0.15 m for jump leads, about 0.08 for a charger's). Its parts go into `parts`, the metal in one material
 * by vertex colour, so a model's clamps cost its handle's material and that one. The cable meets the handles' end at +z, about size / 2 behind
 * the pivot. `upright` stands it on the edge of its handles, as one dropped on a bench mostly lies, its jaws opening upwards: the teeth and
 * the gap between them then show from the side as well as from above.
 */
export function crocClamp(parts: Parts, handle: THREE.Material, at: ClampSpot, size = 0.15, open = 0.12, upright = false): Parts {
  const k = size / 0.15;
  const metal = clampMetal();
  const handleT = 0.024 * k;
  const jawT = 0.014 * k;
  // A flat profile (x across, v along the clamp, +v to the handle) laid flat: v becomes z and its thickness y, its foot `lift` off y = 0.
  const slab = (points: ReadonlyArray<readonly [number, number]>, t: number, lift: number): THREE.BufferGeometry => {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, v]) => new THREE.Vector2(x * k, v * k))), { depth: t, bevelEnabled: false, steps: 1 });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, t + lift, 0);
    return geo;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, sides: number): THREE.BufferGeometry => {
    const d = new THREE.Vector3().subVectors(b, a);
    const geo = new THREE.CylinderGeometry(r, r, d.length(), sides);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    return geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const base = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y + (upright ? 0.025 * k : 0), at.z), new THREE.Quaternion().setFromAxisAngle(up, at.ry ?? 0), new THREE.Vector3(1, 1, 1));
  if (upright) base.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -handleT / 2, 0));
  const pivotZ = -0.008 * k;
  const small = k < 0.8; // a charger's or a pack's: fewer teeth and turns, no fold, as they are seen from further off
  const springY = handleT + 0.0015 * k;
  for (const s of [-1, 1]) {
    const turn = new THREE.Matrix4().makeRotationY((-s * open) / 2); // the jaws part, the handles close in
    const place = (geo: THREE.BufferGeometry): THREE.BufferGeometry => geo.applyMatrix4(turn).applyMatrix4(base);
    // The jaw: its back edge from the tip to the pivot, then its inner edge back to the tip cut into ten teeth.
    const jaw: Array<[number, number]> = [[s * 0.009, -0.08], [s * 0.015, -0.062], [s * 0.017, -0.014], [s * 0.016, -0.002], [s * 0.0045, -0.002]];
    const teeth = small ? 6 : 10;
    for (let i = 0; i < teeth; i++) {
      const v = -0.01 - (i * 0.068) / teeth;
      jaw.push([s * 0.0062, v], [s * 0.0002, v - 0.034 / teeth]); // the points all but touch when the jaws are shut
    }
    jaw.push([s * 0.0025, -0.08]);
    parts.add(metal, tinted(place(slab(jaw, jawT, (handleT - jawT) / 2)), CLAMP_COPPER));
    // The fold along the jaw's back, where the plate is turned over: a raised rib, darker.
    if (!small) parts.add(metal, tinted(place(new THREE.BoxGeometry(0.004 * k, 0.003 * k, 0.056 * k).translate(s * 0.0118 * k, (handleT + jawT) / 2 + 0.0012 * k, -0.042 * k)), CLAMP_FOLD));
    // The handle: a plain moulded lever behind the pivot, easing out a little to its rounded end.
    parts.add(handle, place(slab([[s * 0.003, -0.012], [s * 0.012, -0.012], [s * 0.016, 0.03], [s * 0.017, 0.068], [s * 0.014, 0.076], [s * 0.008, 0.076], [s * 0.005, 0.03]], handleT, 0)));
    // The spring's leg, from the coil back along the handle, pressing it out.
    parts.add(metal, tinted(place(rod(new THREE.Vector3(s * 0.0075 * k, springY + 0.002 * k, pivotZ), new THREE.Vector3(s * 0.011 * k, handleT + 0.0012 * k, 0.03 * k), 0.0016 * k, small ? 3 : 5)), CLAMP_STEEL));
  }
  // The pin through both halves, riveted over at its top, and the spring coiled round it three turns.
  parts.add(metal, tinted(new THREE.CylinderGeometry(0.0032 * k, 0.0032 * k, handleT + 0.012 * k, 6).translate(0, (handleT + 0.012 * k) / 2 - 0.0005, pivotZ).applyMatrix4(base), CLAMP_STEEL));
  if (!small) parts.add(metal, tinted(new THREE.CylinderGeometry(0.0052 * k, 0.0056 * k, 0.002 * k, 10).translate(0, handleT + 0.012 * k, pivotZ).applyMatrix4(base), CLAMP_STEEL));
  const coil: THREE.Vector3[] = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * 3 * Math.PI * 2;
    coil.push(new THREE.Vector3(0.0085 * k * Math.cos(a), springY + 0.017 * k * (i / 36), pivotZ + 0.0085 * k * Math.sin(a)));
  }
  parts.add(metal, tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), small ? 14 : 42, 0.0016 * k, small ? 3 : 4).applyMatrix4(base), CLAMP_STEEL));
  return parts;
}

/** What the workshop kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Workshop',
  about: 'The barn\'s machines\' and racks\' worn paint, bare and heated steel, rubber, plastic, a cone\'s orange, mesh, hand-written labels, a course\'s signs and tyre walls',
  pieces: [
    {
      name: 'workshopMaterial', about: 'One workshop stuff\'s shared material, worn by its settings, its texture a quarter of a metre a tile',
      takes: 'stuff, { colour, chips, oil, dust }', kinds: WORKSHOP_STUFFS,
      sample: (kind = 'paint') => materialBall(workshopMaterial(WORKSHOP_STUFFS.find((s) => s === kind) ?? 'paint', { oil: 0.5, dust: 0.3 })),
    },
    {
      name: 'handLabelTexture', about: 'A label written by hand on card, tape or a tag, a little crooked and smudged', takes: 'text, { ground, ink, aspect }',
      kinds: Object.keys(GROUNDS), sample: (kind = 'card') => texturePanel(handLabelTexture('PLUGS', { ground: kind }), 0.4, 0.1),
    },
    {
      name: 'tyreWallTexture', about: 'A tyre\'s sidewall square on, its size moulded round it, for a ring', takes: 'text, { inner, dust }',
      sample: () => texturePanel(tyreWallTexture('25x10-12'), 0.6, 0.6),
    },
    {
      name: 'labelMaterial', about: 'A hand-written label\'s material, shared for the same text and look', takes: 'text, { ground, ink, aspect }',
      sample: () => sampleMesh(new THREE.PlaneGeometry(0.4, 0.1).translate(0, 0.05, 0), labelMaterial('PLUGS')),
    },
    {
      name: 'tyreWallMaterial', about: 'A tyre\'s sidewall material, for a ring laid on the tyre\'s face', takes: 'text, { inner, dust }',
      sample: () => sampleMesh(new THREE.RingGeometry(0.17, 0.3, 32).translate(0, 0.3, 0), tyreWallMaterial('25x10-12', { inner: 0.57 })),
    },
    {
      name: 'paintedBoardMaterial', about: 'A painted board worn at its edges, with a darker rubbed patch where each thing hangs', takes: 'colour, rubs, length, height',
      sample: () => sampleMesh(new THREE.BoxGeometry(0.8, 0.16, 0.03).translate(0, 0.3, 0), paintedBoardMaterial('#5d7458', [0.25, 0.75], 0.8, 0.16)),
    },
    {
      name: 'courseSignsMaterial', about: 'A course\'s signs in one sheet: a rules board lettered by hand, six numbered plates and a striped flag',
      takes: 'colour, board, ink, lines',
      sample: () => sampleMesh(new THREE.PlaneGeometry(1, 0.75).translate(0, 0.5, 0), courseSignsMaterial('#e8541a', '#e6e1d2', '#20301f', ['Amy\'s course', 'Weave through in order', 'Mind the cones'])),
    },
    {
      name: 'slottedAngleMaterial', about: 'A leg of slotted steel angle in chipped paint, punched along with slots and round holes', takes: 'colour',
      sample: () => sampleMesh(new THREE.BoxGeometry(0.04, 0.5, 0.003).translate(0, 0.3, 0), slottedAngleMaterial('#5d6a72')),
    },
    {
      name: 'ventedGuardMaterial', about: 'A perforated guard\'s heat-darkened steel, see-through at its staggered holes', takes: 'nothing',
      sample: () => sampleMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.3, 0), ventedGuardMaterial()),
    },
    {
      name: 'stainMaterial', about: 'A fuel or oil spill\'s stain with a tide line and runs, or feed spilt round a bin\'s foot, see-through round it',
      takes: 'kind', kinds: ['fuel', 'oil', 'feed'],
      sample: (kind = 'fuel') => sampleMesh(new THREE.PlaneGeometry(0.3, 0.3).translate(0, 0.3, 0), stainMaterial(kind === 'oil' || kind === 'feed' ? kind : 'fuel')),
    },
    {
      name: 'drumPaintMaterial', about: 'An old oil drum\'s side: a made-up maker\'s colour faded by the sun, the ghost of its label, rust from the foot', takes: 'colour, labelU',
      sample: () => sampleMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.45, 32, 1, true).translate(0, 0.25, 0), drumPaintMaterial()),
    },
    {
      name: 'footRingMaterial', about: 'The dark ring of old oil on the floor round a drum\'s foot, see-through round it', takes: 'nothing',
      sample: () => sampleMesh(new THREE.PlaneGeometry(FOOT_RING_SIZE, FOOT_RING_SIZE).translate(0, 0.3, 0), footRingMaterial()),
    },
    {
      name: 'ragMesh',
      about: 'A workshop rag: grey-brown cotton, or cut from an old checked shirt, with broad soft oil stains and rounded corners, laid flat, crumpled or draped as its caller lays it',
      takes: 'lay(u, s, out), { across, along, colour, pattern, part }', kinds: ['plain', 'check'],
      sample: (kind = 'plain') => ragMesh((u, s, out) => out.set(u * 0.3, 0.45 - s * 0.3, 0.02 * Math.sin(u * 14)), { pattern: kind === 'check' ? 'check' : 'plain' }),
    },
    {
      name: 'sparkPlug', about: 'A spark plug standing up: the thread and its electrode, the hex, the insulator and the terminal, a mesh for each material',
      takes: '{ steel, ceramic, terminal }',
      sample: () => sparkPlug({ steel: workshopMaterial('steel'), ceramic: workshopMaterial('plastic', { colour: '#efece4' }), terminal: brassMaterial() }),
    },
    {
      name: 'oilDribbleMaterial', about: 'Old oil run straight down a side, glossy and see-through, beaded along each ridge it met', takes: 'pools',
      sample: () => sampleMesh(new THREE.PlaneGeometry(0.06, 0.42).translate(0, 0.3, 0), oilDribbleMaterial()),
    },
    {
      name: 'dripsMaterial', about: 'Solvent run down a painted side from the rim above it: a dark tide under the edge and drips', takes: 'nothing',
      sample: () => sampleMesh(new THREE.PlaneGeometry(0.4, 0.2).translate(0, 0.3, 0), dripsMaterial()),
    },
    {
      name: 'gardenHoseMaterial', about: 'A green garden hose, ribbed, with a yellow maker\'s stripe along it, for a tube whose u runs along it', takes: 'nothing',
      sample: () => sampleMesh(new THREE.TorusGeometry(0.2, 0.03, 10, 32).translate(0, 0.3, 0), gardenHoseMaterial()),
    },
    {
      name: 'crocClamp', about: 'A crocodile clamp lying on its side: copper jaws with teeth, moulded handles, a pivot and its spring, into a set of parts',
      takes: 'parts, handle, { x, y, z, ry }, size, open', sample: () => crocClamp(new Parts(), workshopMaterial('plastic', { colour: '#b51f1a' }), { x: 0, y: 0, z: 0 }).build(),
    },
    { name: 'wetOilMaterial', about: 'Oil run down a side: dark amber, wet and glossy, a little see-through', takes: 'nothing', sample: () => materialBall(wetOilMaterial()) },
    {
      name: 'oilRunGeometry', about: 'A run of oil down a surface: a flat wet bead along a path, narrowing to its end, for wetOilMaterial', takes: 'path of [point, normal], wide, narrow',
      sample: () => sampleMesh(oilRunGeometry([0, 1, 2, 3, 4, 5].map((i) => [new THREE.Vector3(Math.sin(i) * 0.01, 0.3 - i * 0.05, 0), new THREE.Vector3(0, 0, 1)] as const), 0.012, 0.005), wetOilMaterial()),
    },
    { name: 'brassMaterial', about: 'Brass fittings, tarnished and worn bright where they are handled', takes: 'nothing', sample: () => materialBall(brassMaterial()) },
    {
      name: 'mouldedPlasticMaterial', about: 'A big matt polyethylene moulding, sun-faded at the top and scuffed low down, dusty if asked', takes: 'colour, dust',
      sample: () => sampleMesh(new THREE.CylinderGeometry(0.3, 0.27, 0.8, 32).translate(0, 0.4, 0), mouldedPlasticMaterial('#4c6a3c')),
    },
    {
      name: 'sleeveMaterial', about: 'A road cone\'s reflective sleeve, white tape scuffed at its edges, a word on it or none', takes: 'word',
      sample: () => sampleMesh(new THREE.CylinderGeometry(0.08, 0.11, 0.16, 20, 1, true).translate(0, 0.08, 0), sleeveMaterial('START')),
    },
  ],
  helpers: {
    tiledUVs: 'only stretches a geometry\'s texture coordinates to metres, as worldBox does a box\'s: nothing of its own to show',
    tubeUVs: 'only lays a cylinder\'s texture coordinates along it in metres: nothing of its own to show',
    cutOutShadows: 'only gives a model\'s cut-out meshes the shadow material they share, so none is made in play: nothing of its own to show',
  },
};
