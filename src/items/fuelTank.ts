import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRandom } from '../core/random.ts';
import { canvasTexture, worldBox } from '../world/outbuildingProps.ts';
import { Parts } from '../world/parts.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { oilStainTexture } from '../world/kits/ground.ts';
import { rustedGalvanised, rustRunsMaterial } from '../world/kits/metal.ts';
import { tiledUVs } from '../world/kits/workshop.ts';
import { addBolts, addPadlock } from '../world/entranceKit.ts';
import { hoseGeometry } from '../vehicle/detail/cables.ts';
import { buildGaugeBezel, buildVent } from '../vehicle/detail/switchgear.ts';
import { buildHinge } from '../vehicle/detail/fittings.ts';
import { drawDecal, type DecalLayout } from '../vehicle/detail/decals.ts';
import type { ItemWorld, ItemPhysics, ItemRapier } from './itemShapes.ts';

/** The slab a bowser stands on, in metres: its size, how far it rises above the ground it is highest on, and how far it is sunk below the lowest. */
export const STAND = { x: 2.7, z: 1.7, rise: 0.1, sink: 0.3, lip: 0.07 };

/**
 * Where a bowser's slab sits on the ground at (x, z) turned `yaw`: sampled at its corners, edges and middle, `top` is the highest ground under it plus the slab's rise
 * (the tank stands on that) and `bottom` the lowest ground less the sink, so a slope has the slab buried at its high side and standing out at its low, never floating (#614).
 */
export function bowserStand(heightAt: (x: number, z: number) => number, x: number, z: number, yaw: number, scale = 1): { top: number, bottom: number, lo: number, hi: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let lo = Infinity;
  let hi = -Infinity;
  for (const u of [-1, 0, 1]) {
    for (const v of [-1, 0, 1]) {
      const lx = u * (STAND.x / 2) * scale;
      const lz = v * (STAND.z / 2) * scale;
      const h = heightAt(x + lx * c + lz * s, z - lx * s + lz * c);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }
  return { top: hi + STAND.rise * scale, bottom: lo - STAND.sink * scale, lo, hi };
}

/** The bund and its dispenser cabinet in the tank's own frame (the slab's top at y 0, the cabinet at +x, the boards facing +z), in metres. */
const BUND = { x0: -1.15, x1: 0.6, z: 0.5, y0: 0.1, y1: 1.27 };
const CAB = { x0: 0.6, x1: 1.1, z: 0.45, y1: 1.38, door: 0.83 };
/** Where the nozzle hangs: its holster's cup on the cabinet's east end, behind the hook its hose hangs over. */
const HOLSTER = { x: 1.17, y: 0.95, z: -0.22 };
/** The spill kit's bin, on the yard beside the slab's west end. */
const BIN = { x: -STAND.x / 2 - 0.38, z: 0.3, w: 0.5, d: 0.4, h: 0.5 };

/** What a tank's grade board says: its words, its ground and ink, and whether it carries the flammable triangle. */
export interface SignWords { text: string; sub: string; paper: string; ink: string; flammable: boolean }

/** The two boards on a tank's front as the decal kit draws them: the grade's (512 by 256) and the no smoking one (256 by 320). Pure, so a test reads their words. */
export function signLayouts({ text, sub, paper, ink, flammable }: SignWords): { grade: DecalLayout, noSmoking: DecalLayout } {
  const left = flammable ? 150 : 0; // room for the triangle
  const grade: DecalLayout = {
    w: 512,
    h: 256,
    ops: [
      { op: 'rect', x: 0, y: 0, w: 512, h: 256, fill: ink, r: 18 },
      { op: 'rect', x: 8, y: 8, w: 496, h: 240, fill: paper, r: 14 },
      { op: 'text', text, x: left + (512 - left) / 2, y: 104, size: 92, maxW: 512 - left - 40, fill: ink, weight: '900' },
      { op: 'text', text: sub, x: left + (512 - left) / 2, y: 190, size: 44, maxW: 512 - left - 40, fill: ink, weight: 'bold' },
    ],
  };
  const noSmoking: DecalLayout = {
    w: 256,
    h: 320,
    ops: [
      { op: 'rect', x: 0, y: 0, w: 256, h: 320, fill: '#b3261e', r: 14 },
      { op: 'rect', x: 6, y: 6, w: 244, h: 308, fill: '#f4f2ea', r: 10 },
      { op: 'text', text: 'NO SMOKING', x: 128, y: 214, size: 36, maxW: 226, fill: '#b3261e', weight: '900' },
      { op: 'text', text: 'SWITCH OFF', x: 128, y: 254, size: 30, maxW: 226, fill: '#1e1e1e', weight: 'bold' },
      { op: 'text', text: 'ENGINE', x: 128, y: 288, size: 30, maxW: 226, fill: '#1e1e1e', weight: 'bold' },
    ],
  };
  return { grade, noSmoking };
}

/** A region of the tank's atlas, in pixels from its top left. */
interface Region { x: number, y: number, w: number, h: number }
const ATLAS = { w: 1024, h: 512 };
const R = {
  grade: { x: 0, y: 0, w: 512, h: 256 },
  noSmoking: { x: 512, y: 0, w: 256, h: 320 },
  dial: { x: 768, y: 0, w: 256, h: 256 },
  counter: { x: 0, y: 256, w: 256, h: 96 },
  spill: { x: 256, y: 256, w: 256, h: 128 },
};

/** The yellow flammable triangle with its flame, centred at (x, y), `s` along a side. */
function flameTriangle(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const tri = (side: number, dy: number, fill: string): void => {
    const h = side * 0.866;
    g.beginPath();
    g.moveTo(x, y + dy - h / 2);
    g.lineTo(x + side / 2, y + dy + h / 2);
    g.lineTo(x - side / 2, y + dy + h / 2);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  tri(s, 0, '#111111');
  tri(s * 0.78, s * 0.04, '#f2c200');
  // The flame: a teardrop with a lick to one side, over a bar.
  const fy = y + s * 0.09;
  g.fillStyle = '#111111';
  g.beginPath();
  g.moveTo(x, fy - s * 0.24);
  g.bezierCurveTo(x + s * 0.16, fy - s * 0.06, x + s * 0.13, fy + s * 0.14, x, fy + s * 0.16);
  g.bezierCurveTo(x - s * 0.15, fy + s * 0.14, x - s * 0.14, fy - s * 0.02, x - s * 0.05, fy - s * 0.1);
  g.bezierCurveTo(x - s * 0.04, fy - s * 0.02, x - s * 0.01, fy - s * 0.04, x, fy - s * 0.24);
  g.fill();
  g.fillRect(x - s * 0.17, fy + s * 0.19, s * 0.34, s * 0.04);
}

/** The no smoking roundel: a smoking cigarette under a red ring and bar, centred at (x, y), radius r. */
function noSmokingRoundel(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = '#1e1e1e';
  g.fillRect(x - r * 0.6, y - r * 0.08, r * 1.0, r * 0.16);
  g.fillStyle = '#c9862f';
  g.fillRect(x + r * 0.4, y - r * 0.08, r * 0.22, r * 0.16);
  g.strokeStyle = 'rgba(80,80,80,0.6)';
  g.lineWidth = r * 0.05;
  for (const k of [0, 1, 2]) {
    g.beginPath();
    g.moveTo(x - r * 0.6 + k * 0.08 * r, y - r * 0.15);
    g.quadraticCurveTo(x - r * 0.7, y - r * 0.4 - k * r * 0.05, x - r * 0.55, y - r * 0.55);
    g.stroke();
  }
  g.strokeStyle = '#c8241b';
  g.lineWidth = r * 0.17;
  g.beginPath();
  g.arc(x, y, r * 0.88, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(x - r * 0.62, y - r * 0.62);
  g.lineTo(x + r * 0.62, y + r * 0.62);
  g.stroke();
}

/** The contents gauge's face: empty to full round its top, a red band near empty, and the needle where the farm left it. */
function dialFace(g: CanvasRenderingContext2D, { w, h }: Region, needle: number): void {
  const x = w / 2;
  const y = h / 2;
  const r = w * 0.48;
  g.fillStyle = '#efece2';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  const from = Math.PI * 0.8;
  const span = Math.PI * 1.4;
  g.strokeStyle = '#c8241b';
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.arc(x, y, r * 0.78, from, from + span * 0.15);
  g.stroke();
  g.strokeStyle = '#1e1e1e';
  for (let i = 0; i <= 8; i++) {
    const a = from + (span * i) / 8;
    const inner = i % 4 ? 0.8 : 0.7;
    g.lineWidth = i % 4 ? r * 0.03 : r * 0.06;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * inner, y + Math.sin(a) * r * inner);
    g.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    g.stroke();
  }
  g.fillStyle = '#1e1e1e';
  g.font = `bold ${r * 0.24}px Helvetica, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [label, t] of [['E', 0], ['½', 0.5], ['F', 1]] as const) {
    const a = from + span * t;
    g.fillText(label, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
  }
  g.font = `bold ${r * 0.13}px Helvetica, Arial, sans-serif`;
  g.fillText('CONTENTS', x, y + r * 0.55);
  const a = from + span * needle;
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75);
  g.stroke();
  g.beginPath();
  g.arc(x, y, r * 0.08, 0, Math.PI * 2);
  g.fill();
}

/** The flow meter's counter: its number wheels behind the window, what was last drawn in litres, the last wheel the tenths. */
function counterFace(g: CanvasRenderingContext2D, { w, h }: Region, digits: string): void {
  g.fillStyle = '#3c3f42';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9d6cc';
  g.font = 'bold 16px Helvetica, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('LITRES', w / 2, 14);
  const cw = (w - 40) / digits.length;
  digits.split('').forEach((d, i) => {
    const cx = 20 + cw * i;
    const last = i === digits.length - 1;
    g.fillStyle = last ? '#e8e2cf' : '#141414';
    g.fillRect(cx + 2, 30, cw - 4, h - 40);
    g.fillStyle = last ? '#141414' : '#f0ede4';
    g.font = `bold ${h * 0.5}px Helvetica, Arial, sans-serif`;
    g.fillText(d, cx + cw / 2, 30 + (h - 40) / 2 + 2);
  });
}

/** The spill kit's label: what is in the bin, on a black band. */
function spillLabel(g: CanvasRenderingContext2D, { w, h }: Region): void {
  g.fillStyle = '#151515';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2c200';
  g.font = '900 52px Helvetica, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SPILL KIT', w / 2, h * 0.38);
  g.font = 'bold 24px Helvetica, Arial, sans-serif';
  g.fillText('OIL & FUEL', w / 2, h * 0.78);
}

/** The tank's one texture of faces: its two boards, the gauge's dial, the meter's counter and the spill kit's label. */
function atlasTexture(words: SignWords, random: () => number): THREE.CanvasTexture {
  const { grade, noSmoking } = signLayouts(words);
  const tex = canvasTexture(ATLAS.w, ATLAS.h, (g) => {
    const into = (r: Region, draw: () => void): void => {
      g.save();
      g.translate(r.x, r.y);
      draw();
      g.restore();
    };
    into(R.grade, () => {
      drawDecal(g, grade);
      if (words.flammable) flameTriangle(g, 84, 128, 130);
    });
    into(R.noSmoking, () => {
      drawDecal(g, noSmoking);
      noSmokingRoundel(g, 128, 96, 76);
    });
    into(R.dial, () => dialFace(g, R.dial, 0.35 + random() * 0.4));
    into(R.counter, () => counterFace(g, R.counter, String(Math.floor(100 + random() * 800)).padStart(5, '0')));
    into(R.spill, () => spillLabel(g, R.spill));
    // Weather over the lot, so the boards are years old: faded by the sun, dirt run down from their top edges and specks of grime.
    g.fillStyle = 'rgba(235,230,215,0.12)';
    g.fillRect(0, 0, ATLAS.w, ATLAS.h);
    for (const r of [R.grade, R.noSmoking]) {
      for (let i = 0; i < 14; i++) {
        const x = r.x + random() * r.w;
        const run = g.createLinearGradient(0, r.y, 0, r.y + r.h * (0.3 + random() * 0.6));
        run.addColorStop(0, 'rgba(80,70,50,0.22)');
        run.addColorStop(1, 'rgba(80,70,50,0)');
        g.fillStyle = run;
        g.fillRect(x, r.y, 2 + random() * 6, r.h);
      }
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(110,100,80,${0.06 + random() * 0.1})`;
      g.fillRect(random() * ATLAS.w, random() * ATLAS.h, 2 + random() * 8, 1 + random() * 3);
    }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** `geo` (its texture coordinates 0 to 1) showing only `r` of the atlas. */
function inRegion<T extends THREE.BufferGeometry>(geo: T, r: Region): T {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (r.x + uv.getX(i) * r.w) / ATLAS.w, (ATLAS.h - r.y - r.h + uv.getY(i) * r.h) / ATLAS.h);
  return geo;
}

/** A plane `w` by `h` facing +z showing `r` of the atlas. */
const atlasPlane = (w: number, h: number, r: Region): THREE.PlaneGeometry => inRegion(new THREE.PlaneGeometry(w, h), r);

/** The tank's paint: its colour with streaks running down it, scuffs, small chips down to rust, and road dirt splashed up its foot (v up, one tile its height). */
function paintTexture(colour: number, random: () => number): THREE.CanvasTexture {
  const base = new THREE.Color(colour);
  const rgb = (k: number): string => `rgb(${Math.round(base.r * 255 * k)},${Math.round(base.g * 255 * k)},${Math.round(base.b * 255 * k)})`;
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = rgb(1);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${random() > 0.6 ? '0,0,0' : '255,255,255'},${0.015 + random() * 0.035})`;
      ctx.fillRect(random() * w, random() * h * 0.6, 2 + random() * 6, 30 + random() * 140);
    }
    for (let i = 0; i < 24; i++) { // the paint faded in soft patches where the sun gets it
      const x = random() * w;
      const y = random() * h;
      const r = 20 + random() * 50;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255,255,240,${0.04 + random() * 0.05})`);
      grad.addColorStop(1, 'rgba(255,255,240,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(${130 + random() * 40},${64 + random() * 24},28,${0.3 + random() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 0.6 + random() * 1.8, 0.5 + random() * 1.2, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faded and chalky towards the top where the sun gets it, green-grey bloom in patches, and road dirt splashed up the foot.
    const sun = ctx.createLinearGradient(0, 0, 0, h * 0.4);
    sun.addColorStop(0, 'rgba(215,215,195,0.22)');
    sun.addColorStop(1, 'rgba(215,215,195,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h * 0.4);
    for (let i = 0; i < 10; i++) {
      const x = random() * w;
      const y = h * (0.3 + random() * 0.7);
      const r = 10 + random() * 30;
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, r);
      bloom.addColorStop(0, `rgba(96,104,70,${0.12 + random() * 0.12})`);
      bloom.addColorStop(1, 'rgba(96,104,70,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const foot = ctx.createLinearGradient(0, h * 0.7, 0, h);
    foot.addColorStop(0, 'rgba(92,78,58,0)');
    foot.addColorStop(1, 'rgba(92,78,58,0.7)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
    for (let i = 0; i < 60; i++) { // the splashes
      ctx.fillStyle = `rgba(88,74,52,${0.2 + random() * 0.3})`;
      ctx.fillRect(random() * w, h * (0.8 + random() * 0.2), 1 + random() * 3, 1 + random() * 3);
    }
  });
}

/**
 * A kit piece built as its own group (a hinge, a vent) merged into the tank's parts, each mesh taking the material `pick` gives its name, so it
 * draws with the tank's steel rather than adding draw calls of its own.
 */
function mergeKitPiece(p: Parts, piece: THREE.Group, pick: (name: string) => THREE.Material, x: number, y: number, z: number, rz = 0): void {
  piece.updateMatrixWorld(true);
  for (const child of piece.children) {
    if (!(child instanceof THREE.Mesh) || !(child.geometry instanceof THREE.BufferGeometry)) continue;
    const geo = child.geometry.clone().applyMatrix4(child.matrix);
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
    p.add(pick(child.name), geo, x, y, z, 0, 0, rz);
  }
}

/** Where a tank stands and how it is painted and labelled. */
interface TankOptions {
  scene: THREE.Object3D;
  physics: ItemPhysics;
  RAPIER: ItemRapier;
  world: ItemWorld;
  position: { x: number, z: number };
  yaw?: number;
  text?: string;
  /** The grade board's second line. */
  sub?: string;
  /** Whether the grade board carries the flammable triangle (petrol does, diesel doesn't). */
  flammable?: boolean;
  colour?: number;
  paper?: string;
  ink?: string;
  scale?: number;
}

/** The skids' rusting galvanised steel, drawn once for the fuel tank and the bowser both. */
let sharedSkidSteel: THREE.Material | null = null;

/**
 * The bund's welds and its rust (#1358): a bead up each corner where the angle meets the skin and along the foot where the skin meets the base, in
 * the paint over them, and the metal kit's rust laid a couple of millimetres off the front, back and west end, blooming along the seam under the
 * flange and up from the foot, run down between.
 */
function weldsAndRust(p: Parts, paint: THREE.Material, height: number): void {
  const bead = 0.0055;
  for (const x of [BUND.x0, BUND.x1 - 0.02]) {
    for (const s of [-1, 1]) {
      const inward = x === BUND.x0 ? 1 : -1;
      p.rod(paint, [x + inward * 0.026, BUND.y0 + 0.01, s * (BUND.z + 0.002)], [x + inward * 0.026, BUND.y1 - 0.01, s * (BUND.z + 0.002)], bead, bead, 6);
      if (x === BUND.x0) p.rod(paint, [x - 0.002, BUND.y0 + 0.01, s * (BUND.z - 0.026)], [x - 0.002, BUND.y1 - 0.01, s * (BUND.z - 0.026)], bead, bead, 6);
    }
  }
  for (const s of [-1, 1]) p.rod(paint, [BUND.x0 + 0.03, BUND.y0 + 0.004, s * (BUND.z + 0.002)], [BUND.x1 - 0.05, BUND.y0 + 0.004, s * (BUND.z + 0.002)], bead, bead, 6);
  const rust = rustRunsMaterial();
  const lenX = BUND.x1 - BUND.x0;
  const sheet = (w: number): THREE.PlaneGeometry => tiledUVs(new THREE.PlaneGeometry(w, height - 0.02), w, 1);
  for (const s of [-1, 1]) p.add(rust, sheet(lenX - 0.04).rotateY(s > 0 ? 0 : Math.PI), (BUND.x0 + BUND.x1) / 2 - 0.01, BUND.y0 + height / 2 - 0.01, s * (BUND.z + 0.002));
  p.add(rust, sheet(BUND.z * 2 - 0.04).rotateY(-Math.PI / 2), BUND.x0 - 0.002, BUND.y0 + height / 2 - 0.01, 0);
}

/**
 * A sight gauge on the bund's front by its west corner, where it is read from the yard (#1358): a glass tube between two galvanised brackets
 * with a valve at each, the fuel standing in it to the tank's level, and a guard rod either side.
 */
function sightGauge(p: Parts, galv: THREE.Material, dark: THREE.Material): void {
  const x = -1.02;
  const z = BUND.z + 0.05;
  const [y0, y1] = [0.3, 1.1];
  for (const y of [y0, y1]) {
    p.add(galv, worldBox(0.05, 0.03, 0.06, 0.2), x, y, BUND.z + 0.03); // the bracket off the front
    p.add(dark, new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), x, y + (y === y0 ? 0.03 : -0.03), z); // its valve
  }
  p.add(paletteMaterial('glass'), new THREE.CylinderGeometry(0.013, 0.013, y1 - y0 - 0.1, 10, 1, true), x, (y0 + y1) / 2, z);
  p.add(paletteMaterial('plastic', { colour: 0x8a5c18 }), new THREE.CylinderGeometry(0.009, 0.009, 0.42, 8), x, y0 + 0.05 + 0.21, z); // the fuel, a bit over half
  for (const s of [-1, 1]) p.rod(galv, [x + s * 0.03, y0 + 0.02, z + 0.005], [x + s * 0.03, y1 - 0.02, z + 0.005], 0.004, 0.004, 6);
}

/**
 * A farm's bunded fuel tank on a slab, where the jerry can is refilled. Never runs out. The red diesel bowser is the same thing, smaller, darker and
 * labelled for it. A steel bund round the tank (its top flange the seam where the outer skin meets the inner tank) stands on skids on a concrete slab
 * with a lip that follows the ground under it (`bowserStand`); a contents gauge, the fill point and a vent stand on its top; on its end is a lockable
 * dispenser cabinet, its door hung open with the padlock on the staple to show the pump, with a flow meter on its face and the automatic nozzle in a
 * holster beside it, its hose over a hook. A spill kit's bin stands on the ground by the slab's west end, and the slab under the nozzle has a drip (#614).
 */
export class FuelTank {
  declare model: THREE.Group;
  declare stand: { top: number, bottom: number, lo: number, hi: number };
  declare proxy: THREE.Mesh;

  constructor({
    scene, physics, RAPIER, world, position, yaw = 0, text = 'PETROL', sub = 'HIGHLY FLAMMABLE', flammable = true,
    colour = 0x4a8a50, paper = '#f2c200', ink = '#151515', scale = 1,
  }: TankOptions) {
    const g = new THREE.Group();
    g.name = 'fuelTank';
    const random = createRandom(0x0fe1 + Math.round(position.x * 7 + position.z * 13));
    const paint = new THREE.MeshStandardMaterial({ map: paintTexture(colour, random), roughness: 0.65, metalness: 0.05 });
    const faces = new THREE.MeshStandardMaterial({ map: atlasTexture({ text, sub, paper, ink, flammable }, random), roughness: 0.55 });
    const galv = paletteMaterial('galvanised', { wear: 0.3 });
    const dark = paletteMaterial('castIron');
    const rubber = paletteMaterial('rubber');
    const grey = paletteMaterial('paintedSteel', { colour: 0x5d6266, wear: 0.3 });
    const motorBlue = paletteMaterial('paintedSteel', { colour: 0x2f5480, wear: 0.4 });
    const concrete = paletteMaterial('concrete', { wear: 0.4 });
    const p = new Parts();

    // The slab, its top at the group's origin and buried below by however far the ground falls away, with its lip round the edge in the same mesh.
    const stand = bowserStand((px, pz) => world.heightAt(px, pz), position.x, position.z, yaw, scale);
    const depth = (stand.top - stand.bottom) / scale;
    const slabParts = [worldBox(STAND.x, depth, STAND.z, 1).translate(0, -depth / 2, 0)];
    const lips: [number, number, number, number][] = [[STAND.x, STAND.lip, 0, -1], [STAND.x, STAND.lip, 0, 1], [STAND.lip, STAND.z - STAND.lip * 2, -1, 0], [STAND.lip, STAND.z - STAND.lip * 2, 1, 0]];
    for (const [sx, sz, px, pz] of lips) {
      slabParts.push(worldBox(sx, 0.08, sz, 1).translate(px * (STAND.x / 2 - STAND.lip / 2), 0.04, pz * (STAND.z / 2 - STAND.lip / 2))); // the ends between the sides
    }
    const slab = new THREE.Mesh(mergeGeometries(slabParts.map((s) => s.toNonIndexed()), false), concrete);
    slab.name = 'slab';
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab);

    // The bund on its skids: the outer skin, the dark line of weld under its top flange (the seam), and the inner tank's lid above it.
    const midX = (BUND.x0 + BUND.x1) / 2;
    const lenX = BUND.x1 - BUND.x0;
    const height = BUND.y1 - BUND.y0;
    const skidSteel = (sharedSkidSteel ??= rustedGalvanised(0.7, 11)); // the skids sit in the wet on the slab, so they rust first (#1358)
    for (const z of [-0.36, 0.36]) p.box(skidSteel, CAB.x1 - BUND.x0, 0.1, 0.08, (BUND.x0 + CAB.x1) / 2, 0.05, z, 0, 1);
    p.add(paint, worldBox(lenX, height, BUND.z * 2, 1.2, height), midX, BUND.y0 + height / 2, 0);
    p.add(dark, worldBox(lenX, 0.008, BUND.z * 2 + 0.02, 1), midX - 0.01, BUND.y1 - 0.002, 0); // from 1 cm proud of the west end to 1 cm short of the cabinet
    p.add(paint, worldBox(lenX + 0.02, 0.04, BUND.z * 2 + 0.04, 1.2, 0.3), midX - 0.01, BUND.y1 + 0.02, 0);
    p.add(paint, worldBox(lenX - 0.06, 0.05, BUND.z * 2 - 0.06, 1.2, 0.3), midX, BUND.y1 + 0.065, 0);
    const top = BUND.y1 + 0.09;
    // Its pressed ribs and the angles on its corners, so no face is a plain sheet.
    for (const x of [-0.88, 0.3]) for (const s of [-1, 1]) p.add(paint, worldBox(0.06, height - 0.04, 0.026, 0.3, height), x, BUND.y0 + height / 2, s * (BUND.z + 0.011));
    for (const z of [-0.22, 0.22]) p.add(paint, worldBox(0.026, height - 0.04, 0.06, 0.3, height), BUND.x0 - 0.011, BUND.y0 + height / 2, z);
    for (const x of [BUND.x0, BUND.x1 - 0.02]) for (const s of [-1, 1]) p.add(paint, worldBox(0.05, height, 0.05, 0.3, height), x, BUND.y0 + height / 2, s * BUND.z);
    weldsAndRust(p, paint, height);
    sightGauge(p, galv, dark);
    // On the lid: four lifting eyes, a bolted manhole, the fill point and its cap, and a vent pipe with its mushroom head.
    for (const x of [BUND.x0 + 0.1, BUND.x1 - 0.12]) {
      for (const z of [-0.38, 0.38]) {
        p.add(galv, worldBox(0.08, 0.02, 0.03, 0.2), x, top + 0.005, z);
        p.add(galv, new THREE.TorusGeometry(0.03, 0.009, 6, 12), x, top + 0.04, z);
      }
    }
    p.add(paint, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), -0.45, top + 0.01, -0.05);
    const manholeBolts: [number, number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      manholeBolts.push([-0.45 + Math.cos(a) * 0.17, top + 0.021, -0.05 + Math.sin(a) * 0.17]); // the heads bedded a little into the lid
    }
    addBolts(p, galv, manholeBolts, [0, 1, 0], 0.012, { washer: false });
    p.add(galv, new THREE.CylinderGeometry(0.045, 0.05, 0.1, 14), -0.92, top + 0.045, 0.22);
    p.add(dark, new THREE.CylinderGeometry(0.062, 0.062, 0.035, 16), -0.92, top + 0.11, 0.22);
    p.add(dark, worldBox(0.07, 0.02, 0.016, 0.2), -0.92, top + 0.135, 0.22);
    p.rod(galv, [-0.98, top - 0.01, -0.3], [-0.98, top + 0.38, -0.3], 0.024, 0.024, 10);
    p.add(galv, new THREE.ConeGeometry(0.06, 0.05, 14).rotateX(Math.PI), -0.98, top + 0.39, -0.3);
    p.add(galv, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), -0.98, top + 0.43, -0.3);
    p.add(dark, new THREE.CylinderGeometry(0.035, 0.035, 0.012, 12), -0.98, top + 0.448, -0.3);
    // The contents gauge: a dial on a boss, tipped up to be read from the yard.
    const gaugeAt = new THREE.Vector3(-0.12, top + 0.07, 0.28);
    p.add(dark, new THREE.CylinderGeometry(0.05, 0.06, 0.05, 14), gaugeAt.x, top + 0.02, gaugeAt.z);
    p.add(dark, new THREE.CylinderGeometry(0.065, 0.065, 0.035, 20).rotateX(Math.PI / 2), gaugeAt.x, gaugeAt.y, gaugeAt.z, -Math.PI / 4);
    p.add(faces, inRegion(new THREE.CircleGeometry(0.056, 24), R.dial).translate(0, 0, 0.019), gaugeAt.x, gaugeAt.y, gaugeAt.z, -Math.PI / 4);
    const bezel = buildGaugeBezel({ r: 0.056, depth: 0.014 });
    bezel.position.copy(gaugeAt);
    bezel.rotation.x = -Math.PI / 4;
    bezel.translateZ(0.017);
    g.add(bezel);

    // The boards on the bund's front, between its ribs: the grade's and the no smoking one.
    p.add(faces, atlasPlane(0.54, 0.27, R.grade), -0.56, 0.95, BUND.z + 0.003);
    p.add(faces, atlasPlane(0.26, 0.325, R.noSmoking), -0.05, 0.92, BUND.z + 0.003);

    // The dispenser cabinet on the east end: its floor, end, back and lid, the panel above the doorway the meter is on, and its jamb; inside, a
    // galvanised lining that the pump stands out against.
    const cabMid = (CAB.x0 + CAB.x1) / 2;
    const cabW = CAB.x1 - CAB.x0;
    const inside = CAB.door - BUND.y0 - 0.03;
    p.add(galv, worldBox(cabW - 0.04, 0.03, CAB.z * 2 - 0.04, 0.5), cabMid, BUND.y0 + 0.015, 0);
    p.add(galv, worldBox(cabW - 0.06, inside, 0.006, 0.5), cabMid, BUND.y0 + 0.03 + inside / 2, -CAB.z + 0.023);
    p.add(galv, worldBox(0.006, inside, CAB.z * 2 - 0.06, 0.5), CAB.x0 + 0.005, BUND.y0 + 0.03 + inside / 2, -0.01);
    p.add(galv, worldBox(0.006, inside, CAB.z * 2 - 0.06, 0.5), CAB.x1 - 0.023, BUND.y0 + 0.03 + inside / 2, -0.01);
    p.add(paint, worldBox(0.02, CAB.y1 - BUND.y0, CAB.z * 2, 1, 1.3), CAB.x1 - 0.01, (CAB.y1 + BUND.y0) / 2, 0);
    p.add(paint, worldBox(cabW - 0.02, CAB.y1 - BUND.y0, 0.02, 1, 1.3), cabMid - 0.01, (CAB.y1 + BUND.y0) / 2, -CAB.z + 0.01);
    p.add(paint, worldBox(cabW - 0.02, CAB.y1 - CAB.door, 0.02, 1, 1.3), cabMid - 0.01, (CAB.y1 + CAB.door) / 2, CAB.z - 0.01);
    p.add(paint, worldBox(0.02, CAB.door - BUND.y0, 0.02, 1, 1.3), CAB.x0 + 0.01, (CAB.door + BUND.y0) / 2, CAB.z - 0.01);
    p.add(paint, worldBox(cabW + 0.05, 0.03, CAB.z * 2 + 0.05, 1, 0.3), cabMid + 0.015, CAB.y1 + 0.015, 0);
    p.add(dark, worldBox(cabW - 0.05, 0.015, 0.02, 0.5), cabMid, CAB.door - 0.005, CAB.z + 0.008); // the drip strip over the doorway
    // The door, hung open on two hinges at the doorway's east side, a hasp on its free edge and louvres at its top.
    const door = new Parts();
    const dw = cabW - 0.04;
    door.add(paint, worldBox(dw, CAB.door - BUND.y0 - 0.04, 0.018, 1, 1), -dw / 2, (CAB.door + BUND.y0) / 2, 0.009);
    door.add(paint, worldBox(dw - 0.06, 0.03, 0.02, 0.5), -dw / 2, CAB.door - 0.08, 0.016);
    door.add(paint, worldBox(dw - 0.06, 0.03, 0.02, 0.5), -dw / 2, BUND.y0 + 0.08, 0.016);
    const vent = buildVent({ w: dw - 0.14, h: 0.12, slats: 4 });
    mergeKitPiece(door, vent, (name) => (name === 'ventDark' ? dark : paint), -dw / 2, CAB.door - 0.185, 0.0165); // the frame's back bedded in the door, its own dark back hidden in the panel
    door.add(dark, worldBox(dw - 0.146, 0.114, 0.004, 0.1), -dw / 2, CAB.door - 0.185, 0.02); // and the dark behind the louvres standing 4 mm proud of the door
    // The door's two hinges, their straps on its face and their knuckles on its hanging edge.
    for (const y of [0.28, 0.66]) mergeKitPiece(door, buildHinge({ len: 0.07, w: 0.05 }), () => galv, 0, y, 0.0185, Math.PI);
    door.add(galv, worldBox(0.03, 0.12, 0.006, 0.1), -dw + 0.04, CAB.door - 0.16, 0.021);
    door.add(dark, worldBox(0.012, 0.03, 0.004, 0.1), -dw + 0.04, CAB.door - 0.12, 0.025);
    p.merge(door, new THREE.Matrix4().compose(new THREE.Vector3(CAB.x1 - 0.02, 0, CAB.z + 0.002), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.75), new THREE.Vector3(1, 1, 1)));
    // The staple over the doorway's free side, with the padlock hung on it while the door is open.
    const staple = { x: CAB.x0 + 0.06, y: CAB.door + 0.05, z: CAB.z + 0.003 };
    p.add(galv, worldBox(0.03, 0.03, 0.006, 0.1), staple.x, staple.y, staple.z);
    p.add(galv, new THREE.TorusGeometry(0.012, 0.0035, 5, 10, Math.PI), staple.x, staple.y - 0.01, staple.z + 0.008, Math.PI / 2, 0, 0);
    addPadlock(p, { lock: galv, dark }, staple.x, staple.y - 0.06, staple.z + 0.02);
    // The pump inside: a cast pump body taking from the tank, its finned motor beside it, a junction box on the back and the delivery pipe up to the meter.
    const pumpY = BUND.y0 + 0.12;
    p.add(dark, worldBox(0.16, 0.16, 0.18, 0.3), 0.72, pumpY, -0.1);
    p.rod(galv, [CAB.x0 - 0.01, pumpY, -0.1], [0.65, pumpY, -0.1], 0.025);
    p.add(motorBlue, new THREE.CylinderGeometry(0.085, 0.085, 0.2, 16).rotateZ(Math.PI / 2), 0.9, pumpY, -0.1);
    for (let i = 0; i < 4; i++) p.add(dark, new THREE.CylinderGeometry(0.09, 0.09, 0.008, 16).rotateZ(Math.PI / 2), 0.83 + i * 0.045, pumpY, -0.1);
    p.add(grey, worldBox(0.12, 0.15, 0.06, 0.3), 0.92, 0.62, -CAB.z + 0.05);
    p.rod(dark, [0.92, 0.545, -CAB.z + 0.05], [0.95, pumpY + 0.08, -0.12], 0.008);
    // The delivery pipe up the back to the meter, and on through the end to the hose's outlet.
    p.rod(galv, [0.72, pumpY + 0.08, -0.1], [0.72, 1.1, -0.1], 0.022);
    p.add(grey, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 14), 0.72, 0.5, -0.1); // the filter bowl on the riser
    p.add(dark, new THREE.CylinderGeometry(0.056, 0.056, 0.03, 14), 0.72, 0.595, -0.1); // its head
    p.add(dark, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10).rotateX(Math.PI / 2), 0.72, 0.72, -0.07); // the isolating valve
    p.add(galv, worldBox(0.012, 0.012, 0.1, 0.1), 0.72, 0.72, -0.01); // and its lever
    p.add(dark, new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8).rotateZ(Math.PI / 2), 0.86, 0.58, -0.4); // the cable's gland on the junction box
    p.rod(galv, [0.72, 1.1, -0.1], [0.72, 1.1, CAB.z - 0.01], 0.022);
    // The flow meter on the cabinet's face over the doorway, its counter behind a window and a reset knob on its side.
    const meter = { x: 0.85, y: 1.1, z: CAB.z + 0.042 };
    p.add(grey, worldBox(0.24, 0.17, 0.09, 0.3), meter.x, meter.y, meter.z);
    p.add(dark, worldBox(0.19, 0.095, 0.01, 0.2), meter.x, meter.y + 0.02, meter.z + 0.046);
    p.add(faces, atlasPlane(0.17, 0.075, R.counter), meter.x, meter.y + 0.02, meter.z + 0.056);
    p.add(galv, new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10).rotateZ(Math.PI / 2), meter.x + 0.135, meter.y + 0.02, meter.z);
    // The hose's outlet through the cabinet's end, with its gland.
    const outlet = { y: 1.0, z: 0.3 };
    p.add(dark, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateZ(Math.PI / 2), CAB.x1 + 0.008, outlet.y, outlet.z);
    p.rod(galv, [CAB.x1, outlet.y, outlet.z], [CAB.x1 + 0.05, outlet.y, outlet.z], 0.022);
    // The holster on the cabinet's end: a cup on a bracket, the dark of its mouth round the spout.
    p.add(galv, worldBox(0.1, 0.03, 0.08, 0.2), CAB.x1 + 0.04, HOLSTER.y - 0.055, HOLSTER.z);
    const holster = new THREE.Group();
    holster.name = 'holster';
    holster.position.set(HOLSTER.x, HOLSTER.y, HOLSTER.z);
    g.add(holster);
    p.add(galv, new THREE.CylinderGeometry(0.05, 0.036, 0.13, 14), HOLSTER.x, HOLSTER.y, HOLSTER.z);
    p.add(dark, new THREE.CircleGeometry(0.042, 14).rotateX(-Math.PI / 2), HOLSTER.x, HOLSTER.y + 0.066, HOLSTER.z);
    // The hook on the cabinet's end, between the outlet and the holster, that the hose hangs over.
    const hook = { y: 1.24, z: 0.04 };
    p.add(galv, worldBox(0.006, 0.08, 0.06, 0.1), CAB.x1 + 0.002, hook.y, hook.z);
    p.rod(galv, [CAB.x1, hook.y, hook.z], [CAB.x1 + 0.13, hook.y, hook.z], 0.009);
    p.rod(galv, [CAB.x1 + 0.13, hook.y - 0.005, hook.z], [CAB.x1 + 0.13, hook.y + 0.06, hook.z], 0.009);

    // The automatic nozzle hung spout down in its holster: its body, the grip, the lever under its trigger guard, and the swivel the hose goes into,
    // the lever facing out from the cabinet's end.
    const nozzle = new THREE.Group();
    nozzle.name = 'nozzle';
    nozzle.position.set(HOLSTER.x, HOLSTER.y, HOLSTER.z);
    nozzle.rotation.y = Math.PI / 2;
    const n = new Parts();
    n.add(galv, new THREE.CylinderGeometry(0.011, 0.012, 0.15, 10), 0, 0.015, 0);
    n.add(galv, worldBox(0.05, 0.09, 0.07, 0.1), 0, 0.12, 0);
    n.add(rubber, worldBox(0.046, 0.05, 0.05, 0.1), 0, 0.195, -0.005);
    n.add(galv, worldBox(0.012, 0.09, 0.012, 0.1), 0, 0.16, 0.045);
    n.add(galv, new THREE.TorusGeometry(0.05, 0.006, 5, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2), 0, 0.15, 0.033);
    n.add(galv, new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), 0, 0.235, 0);
    nozzle.add(n.build());
    g.add(nozzle);
    // The delivery hose: from the outlet up over the hook, down in a loop beside the cabinet's end and up into the nozzle's swivel.
    const swivel = [HOLSTER.x, HOLSTER.y + 0.26, HOLSTER.z];
    const over = hook.y + 0.009 + 0.018; // the hose's middle where it lies on the hook
    const run = [
      [CAB.x1 + 0.05, outlet.y, outlet.z], [1.19, 1.12, 0.22], [1.21, over, hook.z + 0.03], [1.23, over - 0.03, hook.z - 0.05],
      [1.28, 0.78, -0.04], [1.29, 0.6, -0.11], [1.28, 0.85, -0.2], [1.24, 1.27, -0.24], swivel,
    ];
    const { hose, clamps } = hoseGeometry(run, 0.018, { sag: 0.02, steps: 8 });
    const hoseMesh = new THREE.Mesh(hose, rubber);
    hoseMesh.name = 'hose';
    hoseMesh.castShadow = hoseMesh.receiveShadow = true;
    g.add(hoseMesh);
    clamps.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(clamps.getAttribute('position').count * 2), 2)); // to merge with the rest of the steel
    p.add(galv, clamps);

    // The drip under the nozzle: a dark blot on the slab where it has been hung back wet, and the old spills that have run into the bund's
    // corners, in the same mesh.
    const blots = [new THREE.PlaneGeometry(0.26, 0.32).rotateX(-Math.PI / 2)];
    for (const [x, z, sx, sz] of [[-1.15, 0.66, 0.4, 0.22], [0.1, -0.68, 0.7, 0.2], [1.2, 0.6, 0.18, 0.3]]) {
      blots.push(new THREE.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2).translate(x - HOLSTER.x, 0, z - HOLSTER.z - 0.02));
    }
    const drip = new THREE.Mesh(mergeGeometries(blots, false), new THREE.MeshStandardMaterial({
      map: oilStainTexture(null, 'blot'), transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    drip.name = 'drip';
    drip.position.set(HOLSTER.x, 0.003, HOLSTER.z + 0.02);
    drip.receiveShadow = true;
    g.add(drip);

    g.add(p.build());

    // The spill kit's bin on the yard beside the slab, its foot at the lowest ground under it, with its lid, rim, handles and label.
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const ground = (lx: number, lz: number): number => world.heightAt(position.x + (lx * c + lz * s) * scale, position.z + (-lx * s + lz * c) * scale);
    let foot = Infinity;
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) foot = Math.min(foot, ground(BIN.x + (dx * BIN.w) / 2, BIN.z + (dz * BIN.d) / 2));
    const binMat = paletteMaterial('plastic', { colour: 0xe0b21a, wear: 0.3 });
    const b = new Parts();
    b.add(binMat, worldBox(BIN.w, BIN.h - 0.04, BIN.d, BIN.w, BIN.h), 0, (BIN.h - 0.04) / 2, 0);
    b.add(dark, worldBox(BIN.w + 0.02, 0.03, BIN.d + 0.02, 0.3), 0, BIN.h - 0.055, 0);
    b.add(binMat, worldBox(BIN.w + 0.04, 0.045, BIN.d + 0.04, BIN.w, BIN.h), 0, BIN.h - 0.018, 0);
    b.add(binMat, worldBox(BIN.w * 0.4, 0.02, 0.03, BIN.w, BIN.h), 0, BIN.h - 0.02, BIN.d / 2 + 0.03); // the lid's lifting lip
    for (const sx of [-1, 1]) b.add(dark, worldBox(0.02, 0.03, 0.16, 0.2), sx * (BIN.w / 2 + 0.01), BIN.h - 0.14, 0);
    b.add(faces, atlasPlane(0.3, 0.15, R.spill), 0, BIN.h * 0.5, BIN.d / 2 + 0.004);
    const bin = b.build();
    bin.name = 'spillKit';
    bin.position.set(BIN.x, (foot - stand.top) / scale - 0.005, BIN.z);
    g.add(bin);

    g.position.set(position.x, stand.top, position.z);
    g.rotation.y = yaw;
    g.scale.setScalar(scale);
    scene.add(g);
    this.model = g;
    this.stand = stand;

    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 1.0;
    g.add(this.proxy);

    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    // The tank from its west end to the hose's loop on the cabinet's end (x -1.15 to 1.32), all inside the slab's 1.35, and the spill kit's bin.
    const at = (lx: number, lz: number): [number, number] => [position.x + (lx * c + lz * s) * scale, position.z + (-lx * s + lz * c) * scale];
    const [tx, tz] = at(0.085, 0);
    physics.createCollider(
      RAPIER.ColliderDesc.cuboid(1.235 * scale, 1.0 * scale, 0.6 * scale).setTranslation(tx, stand.top + 1.0 * scale, tz).setRotation(q),
    );
    const [bx, bz] = at(BIN.x, BIN.z);
    physics.createCollider(
      RAPIER.ColliderDesc.cuboid((BIN.w / 2) * scale, (BIN.h / 2) * scale, (BIN.d / 2) * scale).setTranslation(bx, foot + (BIN.h / 2) * scale, bz).setRotation(q),
    );
  }
}
