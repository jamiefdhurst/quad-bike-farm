import * as THREE from 'three';
import { boardFont } from '../world/boardFont.ts';
import { PIT_DEPTH, PIT_STEPS, PIT_KERB, PIT_TREAD, PIT_DRUM, housingEnd } from './pitShape.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paletteMaterial } from '../world/kits/palette.ts';
import { chequerPlate } from '../world/kits/metal.ts';
import { buildLamp } from '../vehicle/detail/lamps.ts';
import { cableGeometry, hoseGeometry } from '../vehicle/detail/cables.ts';
import { Parts } from '../world/parts.ts';
import { worldBox } from '../world/outbuildingProps.ts';
import { WORKSHOP_TILE, cutOutShadows, dripsMaterial, stainMaterial, tiledUVs, tubeUVs, workshopMaterial } from '../world/kits/workshop.ts';
import { addBolts } from '../world/entranceKit.ts';
import { buildGaugeBezel, buildRotaryKnob } from '../vehicle/detail/switchgear.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { concreteTexture } from '../world/kits/concrete.ts';
import { streamFor } from '../world/propStreams.ts';

// The shed kit for the barn (farm/shed.ts), built from plain boxes and cylinders (no rounded boxes: a notch where two meet is the lesson of the
// vehicles). Each is a group with its feet at y 0 and its front towards +z, placed by the layout. The names and the maker are made up.

/** A piece of the shed kit: its group, and the size of the box it stands in. */
export interface ShedPieceModel {
  group: THREE.Group;
  size: { x: number, y: number, z: number };
}

const mat = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** A canvas's 2D context, which a browser always gives: a TypeError naming it if not. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the shed kit\'s canvas has no 2D context');
  return ctx;
}

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

function cyl(rTop: number, rBottom: number, h: number, material: THREE.Material, x: number, y: number, z: number, axis = 'y', segments = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material);
  m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
}

function label(text: string, w: number, h: number, bg: string, fg: string, px = 22) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = Math.round((256 * h) / w);
  const ctx = context2d(c);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg;
  ctx.font = boardFont('label', px, 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plate(w: number, h: number, text: string, bg: string, fg: string, x: number, y: number, z: number, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: label(text, w, h, bg, fg), roughness: 0.7 }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  return m;
}

/** The workshop compressor: a horizontal red tank on two legs and a pair of wheels, a black pump and motor on top, a gauge, a regulator and a coiled hose. */
export function buildCompressor(): ShedPieceModel {
  const g = new THREE.Group();
  g.name = 'compressor';
  // #738: worn red paint from the workshop kit with oil about the pump, the tank's welds, the detail kit's gauge, regulator knob and data
  // plate, a guard over the flywheel, and the air line coiled on a hook on the handle. The fixed parts merge into a mesh a material.
  const red = workshopMaterial('paint', { colour: '#b02a22', chips: 0.6, oil: 0.4 });
  const black = workshopMaterial('paint', { colour: '#1d1d1f', chips: 0.3, oil: 0.8 });
  const steel = workshopMaterial('steel', { oil: 0.3 });
  const rubber = workshopMaterial('rubber', { dust: 0.4 });
  const brass = mat(0xb8913f, 0.4, 0.7);
  const parts = new Parts();
  const T = WORKSHOP_TILE;
  const tube = (r: number, r2: number, len: number, m: THREE.Material, x: number, y: number, z: number, axis = 'y', segments = 20): void => {
    const geo = tubeUVs(new THREE.CylinderGeometry(r, r2, len, segments), Math.max(r, r2), len);
    parts.add(m, geo, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : axis === '-x' ? -Math.PI / 2 : 0); // '-x': its top to +x
  };
  const block = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): void => {
    parts.add(m, worldBox(w, h, d, T), x, y, z);
  };
  // The tank, lying along x, with dished ends (a flattened half-sphere on each, as a pressed end is), welded where the ends meet the barrel and
  // along its foot. Each end is laid in metres of the tile round its pole, so its paint isn't drawn out (#738's critic: a sunk flat disc before).
  tube(0.2, 0.2, 0.86, red, 0, 0.42, 0, 'x', 28);
  const dish = new THREE.SphereGeometry(0.2, 28, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1); // 6 cm deep: out to where the old ends reached
  const dishPos = dish.getAttribute('position');
  const dishUV = dish.getAttribute('uv');
  for (let i = 0; i < dishUV.count; i++) dishUV.setXY(i, dishPos.getX(i) / T, dishPos.getZ(i) / T); // flat across it, so nothing pinches at its pole
  for (const sx of [-1, 1]) {
    parts.add(red, dish.clone(), sx * 0.43, 0.42, 0, 0, 0, -sx * Math.PI / 2);
    parts.add(red, tubeUVs(new THREE.TorusGeometry(0.2, 0.006, 6, 40), 0.006, 1.26), sx * 0.43, 0.42, 0, 0, Math.PI / 2, 0);
  }
  parts.rod(red, [-0.43, 0.222, 0], [0.43, 0.222, 0], 0.005, 0.005, 8);
  // Legs and wheels at the back end, feet at the front.
  for (const dz of [-0.13, 0.13]) {
    block(0.05, 0.24, 0.05, black, 0.32, 0.2, dz);
    tube(0.1, 0.1, 0.05, rubber, 0.32, 0.1, dz * 1.45, 'z');
    tube(0.035, 0.035, 0.012, steel, 0.32, 0.1, dz * 1.45 + Math.sign(dz) * 0.029, 'z', 12); // the hub
    block(0.05, 0.23, 0.05, black, -0.32, 0.125, dz); // its foot a centimetre up into the rubber, not in the floor's plane with it
    block(0.09, 0.025, 0.09, rubber, -0.32, 0.0125, dz);
  }
  // The pump head and motor on top: finned cylinder, a flywheel under its guard and a motor can.
  block(0.5, 0.05, 0.3, black, 0, 0.64, 0);
  tube(0.07, 0.07, 0.2, black, -0.08, 0.76, 0);
  for (let i = 0; i < 5; i++) tube(0.085, 0.085, 0.012, black, -0.08, 0.7 + i * 0.035, 0);
  tube(0.11, 0.11, 0.12, black, 0.14, 0.74, 0, 'z');
  tube(0.09, 0.09, 0.18, black, 0.14, 0.74, -0.15, 'z');
  tube(0.122, 0.122, 0.025, red, 0.14, 0.74, 0.0725, 'z', 28); // the guard's rim over the flywheel and belt
  parts.add(workshopMaterial('mesh'), new THREE.CircleGeometry(0.1, 24), 0.14, 0.74, 0.086); // and its grille
  // A carrying handle over the top, with a hook on its front leg for the air line.
  block(0.03, 0.03, 0.34, steel, 0.24, 0.9, 0);
  for (const dz of [-0.16, 0.16]) block(0.026, 0.2, 0.03, steel, 0.24, 0.8, dz); // a shade slimmer than the bar, so their sides don't share a plane
  parts.rod(steel, [0.24, 0.79, 0.175], [0.24, 0.79, 0.235], 0.005, 0.005, 8);
  parts.rod(steel, [0.24, 0.79, 0.235], [0.24, 0.815, 0.245], 0.005, 0.005, 8);
  // The gauge in the detail kit's bezel and the regulator's knob on the front, on a brass block, and the outlet's coupling.
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshStandardMaterial({ map: gaugeTexture(), roughness: 0.4 }));
  face.position.set(-0.12, 0.58, 0.206);
  g.add(face);
  tube(0.05, 0.05, 0.03, steel, -0.12, 0.58, 0.19, 'z');
  const bezel = buildGaugeBezel({ r: 0.045, depth: 0.01, mats: { bezel: steel } });
  bezel.position.set(-0.12, 0.58, 0.205);
  g.add(bezel);
  tube(0.025, 0.025, 0.03, brass, 0.0, 0.6, 0.195, 'z');
  const knob = buildRotaryKnob({ r: 0.02, turn: 0.6 });
  knob.position.set(0.0, 0.6, 0.21);
  g.add(knob);
  tube(0.02, 0.02, 0.04, brass, 0.1, 0.6, 0.2, 'z');
  // The drain tap under the tank: a boss, the tap and its lever.
  tube(0.012, 0.012, 0.05, brass, 0, 0.2, 0, 'y', 10);
  parts.add(brass, new THREE.BoxGeometry(0.035, 0.006, 0.01), 0.012, 0.185, 0, 0, 0.4, 0);
  // The air line from the outlet up to its coil, hung in loops on the hook.
  const R = 0.08;
  const cx = 0.24;
  const cy = 0.79 - R;
  const coil: number[][] = [[0.1, 0.6, 0.225], [0.14, 0.6, 0.25]];
  for (let i = 0; i <= 44; i++) {
    const a = -Math.PI / 2 + (i / 11) * Math.PI * 2; // four loops from the bottom, round and round
    coil.push([cx + Math.cos(a) * R * (1 + (i % 11) * 0.004), cy + Math.sin(a) * R, 0.245 + i * 0.0009]);
  }
  const line = hoseGeometry(coil, 0.008, { sag: 0.002, steps: 3, radial: 8, clamps: false });
  const airLine = new THREE.Mesh(line.hose, workshopMaterial('plastic', { colour: '#d2a21c', dust: 0.3 }));
  airLine.name = 'airLine';
  g.add(airLine);
  // Oil seeped from the pump's base down the tank's front, its data plate, and the maker's name.
  const seep = new THREE.Mesh(new THREE.CylinderGeometry(0.201, 0.201, 0.26, 12, 1, true, 0.45, 0.8).rotateZ(Math.PI / 2), stainMaterial('oil'));
  seep.position.set(-0.06, 0.42, 0);
  seep.name = 'pumpOil';
  g.add(seep);
  const data = decalMesh('chassis', { maker: 'ashby', model: 'AC 50/24', seed: 50, year: 2008 }, { width: 0.07, name: 'compressorPlate' });
  data.position.set(-0.3, 0.44, 0.2);
  data.rotation.x = -0.1; // laid on the tank's curve, a little above its middle
  g.add(data);
  g.add(plate(0.2, 0.06, 'ASHBY AIR', '#b02a22', '#f4efe2', 0.0, 0.42, 0.205));
  const fixed = parts.build();
  fixed.name = 'compressorBody';
  g.add(fixed);
  for (const m of g.children) m.castShadow = m !== seep && m !== data; // a stain or a plate on a face throws no shadow of its own
  cutOutShadows(g); // the grille's
  return { group: g, size: { x: 0.95, y: 0.95, z: 0.5 } };
}

/** The compressor's gauge face: a cream dial with its ticks and figures round from 0 to 150 PSI and a red line at the top of its working. */
function gaugeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = context2d(c);
  ctx.fillStyle = '#eeeae0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#222';
  ctx.fillStyle = '#222';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = boardFont('label', 12, 'bold');
  for (let i = 0; i <= 15; i++) {
    const a = -2.3 + (i / 15) * 4.6; // round from bottom left to bottom right
    const long = i % 5 === 0;
    ctx.lineWidth = long ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.sin(a) * (long ? 40 : 46), 64 - Math.cos(a) * (long ? 40 : 46));
    ctx.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54);
    ctx.stroke();
    if (long) ctx.fillText(String(i * 10), 64 + Math.sin(a) * 30, 64 - Math.cos(a) * 30);
  }
  ctx.strokeStyle = '#b52418';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 52, -Math.PI / 2 + 1.2, -Math.PI / 2 + 1.75);
  ctx.stroke();
  ctx.font = boardFont('label', 11, 'bold');
  ctx.fillStyle = '#222';
  ctx.fillText('PSI', 64, 92);
  ctx.strokeStyle = '#1b1b1b'; // the needle, at about ninety
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64 + Math.sin(0.46) * 44, 64 - Math.cos(0.46) * 44);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The parts washer: a steel cabinet with a sink top, a hinged lid propped open, a spout over the solvent and a brush on a flexible arm. */
export function buildWasher(): ShedPieceModel {
  const g = new THREE.Group();
  g.name = 'parts-washer';
  // #738: a pressed-steel tank in the workshop kit's worn blue, run with solvent below its rolled rim, its lid on hinges and held up by a
  // stay with a fusible link in it, a mesh tray of oily parts over the pool, a brush on a hose, a tap on the spout and the hazard label.
  const blue = workshopMaterial('paint', { colour: '#2f5f86', chips: 0.5, oil: 0.5 });
  const steel = workshopMaterial('steel', { oil: 0.4 });
  const oily = workshopMaterial('paint', { colour: '#4a4844', chips: 0, oil: 1 }); // steel parts in black sludge, waiting to be washed
  const dark = workshopMaterial('paint', { colour: '#16191c', chips: 0.3, oil: 0.5, dust: 0.3 });
  const black = workshopMaterial('rubber', { dust: 0.2 });
  const brass = mat(0xb8913f, 0.4, 0.7);
  const parts = new Parts();
  const T = WORKSHOP_TILE;
  const block = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, tall = T): void => {
    parts.add(m, worldBox(w, h, d, T, Math.max(T, tall)), x, y, z);
  };
  const W = 0.9;
  const D = 0.55;
  const rim = 0.87; // the rim's top
  // The cabinet and the legs.
  block(W, 0.55, D, blue, 0, 0.55, 0, 0.55);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) block(0.05, 0.28, 0.05, dark, (x * (W - 0.1)) / 2, 0.14, (z * (D - 0.1)) / 2, 0.28);
  block(W - 0.1, 0.03, D - 0.1, dark, 0, 0.3, 0); // the lower shelf
  // The sink: a pressed-steel top round a basin sunk into it, its outer edge rolled, and the solvent's dark pool down in it.
  const band = 0.07; // the top's width round the basin
  block(W + 0.04, 0.045, band, steel, 0, rim - 0.0225, D / 2 + 0.02 - band / 2);
  block(W + 0.04, 0.045, band, steel, 0, rim - 0.0225, -D / 2 - 0.02 + band / 2);
  for (const s of [-1, 1]) block(band, 0.045, D + 0.04 - 2 * band, steel, s * (W / 2 + 0.02 - band / 2), rim - 0.0225, 0);
  const lip = 0.012;
  const ox = W / 2 + 0.02;
  const oz = D / 2 + 0.02;
  for (const [a, b] of [[[-ox, rim, oz], [ox, rim, oz]], [[ox, rim, -oz], [-ox, rim, -oz]], [[ox, rim, oz], [ox, rim, -oz]], [[-ox, rim, -oz], [-ox, rim, oz]]]) {
    parts.rod(steel, a ?? [], b ?? [], lip, lip, 8);
  }
  for (const [x, z] of [[-ox, -oz], [ox, -oz], [-ox, oz], [ox, oz]]) parts.add(steel, new THREE.SphereGeometry(lip, 8, 6), x, rim, z); // the rolled corners
  const pool = 0.84;
  parts.add(mat(0x2a2310, 0.15, 0.2), new THREE.BoxGeometry(W + 0.04 - 2 * band, 0.01, D + 0.04 - 2 * band), 0, pool - 0.005, 0);
  // A mesh tray over the pool on a steel frame, with oily parts lying in it.
  const trayW = W - 0.24;
  const trayD = D - 0.22;
  const ty = 0.858;
  parts.add(workshopMaterial('mesh'), tiledUVs(new THREE.PlaneGeometry(trayW, trayD), trayW / 0.1, trayD / 0.1), 0, ty, 0.02, -Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) {
    parts.rod(steel, [-trayW / 2, ty, 0.02 + s * trayD / 2], [trayW / 2, ty, 0.02 + s * trayD / 2], 0.005, 0.005, 6);
    parts.rod(steel, [s * trayW / 2, ty, 0.02 - trayD / 2], [s * trayW / 2, ty, 0.02 + trayD / 2], 0.005, 0.005, 6);
  }
  block(0.1, 0.04, 0.08, oily, -0.15, ty + 0.02, 0.05);
  parts.add(oily, tubeUVs(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 16), 0.04, 0.05), 0.12, ty + 0.025, 0.0);
  parts.add(oily, new THREE.TorusGeometry(0.03, 0.008, 6, 16), -0.02, ty + 0.008, -0.07, Math.PI / 2, 0, 0); // a bearing race
  addBolts(parts, oily, [[0.02, ty, 0.08], [0.06, ty, 0.1], [-0.06, ty, 0.12]], [0, 1, 0], 0.016, { washer: true }); // and loose bolts
  // Solvent run down the sides below the rim.
  const drips = dripsMaterial();
  const run = (w: number, x: number, z: number, ry: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.545), drips); // down to the cabinet's foot, so its edge is never seen across a side
    m.position.set(x, 0.825 - 0.545 / 2, z);
    m.rotation.y = ry;
    m.name = 'washerDrips';
    g.add(m);
  };
  run(W - 0.02, 0, D / 2 + 0.001, 0);
  run(D - 0.02, W / 2 + 0.001, 0, Math.PI / 2);
  run(D - 0.02, -W / 2 - 0.001, 0, -Math.PI / 2);
  // The lid, hinged at the back on two hinges and propped up nearly vertical by a stay with a fusible link in it, which lets go in a fire.
  const lid = new THREE.Group();
  lid.position.set(0, rim, -D / 2 - 0.02);
  lid.rotation.x = -1.35;
  const lidPanel = new THREE.Mesh(worldBox(W + 0.04, 0.03, D, T, D), blue); // the paint once across its depth, or its grimy foot bands it
  lidPanel.position.set(0, 0, D / 2);
  lid.add(lidPanel);
  g.add(lid);
  for (const hx of [-0.3, 0.3]) {
    parts.add(steel, tubeUVs(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 10), 0.012, 0.08), hx, rim + 0.004, -D / 2 - 0.028, 0, 0, Math.PI / 2);
    parts.add(steel, worldBox(0.07, 0.003, 0.04, T), hx, rim + 0.002, -D / 2 - 0.006);
  }
  const foot: number[] = [W / 2 - 0.03, rim + 0.004, -0.1];
  const head: number[] = [W / 2 - 0.03, 1.193, -0.217]; // a centimetre into the lid's face, where it is pinned
  const at = (t: number): number[] => foot.map((v, i) => v + ((head[i] ?? v) - v) * t);
  // Its foot pinned in a clevis on the rim, two cheeks and a pin through them, rather than the rod going into the rim (#738's critic).
  const [fx = 0, fy = 0, fz = 0] = foot;
  for (const cx of [-0.01, 0.01]) parts.add(steel, worldBox(0.003, 0.03, 0.028, T), fx + cx, fy + 0.009, fz);
  parts.add(steel, tubeUVs(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 8), 0.0035, 0.03), fx, fy + 0.008, fz, 0, 0, Math.PI / 2);
  parts.rod(steel, foot, at(0.44), 0.006, 0.006, 8);
  parts.rod(steel, at(0.56), head, 0.006, 0.006, 8);
  parts.rod(brass, at(0.42), at(0.58), 0.011, 0.011, 6); // the fusible link, soldered between the two halves
  for (const t of [0.44, 0.56]) {
    const [lx = 0, ly = 0, lz = 0] = at(t);
    parts.add(steel, new THREE.TorusGeometry(0.009, 0.0025, 6, 12), lx, ly, lz, 0.3, 0, 0); // the link's eyes
  }
  // The spout: a pipe from the back over the pool, a tap at its elbow and the nozzle.
  parts.add(steel, tubeUVs(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 12), 0.015, 0.3), 0.25, 1.0, -D / 2 + 0.06);
  parts.rod(steel, [0.25, 1.15, -D / 2 + 0.06], [0.25, 1.15, -D / 2 + 0.26], 0.0095, 0.0095, 10);
  parts.add(steel, tubeUVs(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12), 0.02, 0.04), 0.25, 1.13, -D / 2 + 0.26);
  parts.add(brass, new THREE.CylinderGeometry(0.02, 0.02, 0.035, 12), 0.25, 1.15, -D / 2 + 0.1, Math.PI / 2, 0, 0); // the tap's body
  parts.add(brass, new THREE.CylinderGeometry(0.005, 0.005, 0.03, 6), 0.25, 1.18, -D / 2 + 0.1);
  parts.add(workshopMaterial('plastic', { colour: '#a8281c', dust: 0.3 }), new THREE.BoxGeometry(0.06, 0.008, 0.012), 0.25, 1.198, -D / 2 + 0.1, 0, 0.5, 0); // its lever
  // The brush on its hose, out of the back over the tray, its head of bristles.
  const brushHose = hoseGeometry([[-0.3, rim, -D / 2 + 0.05], [-0.34, 1.05, -D / 2 + 0.1], [-0.25, 1.12, -0.05], [-0.2, 1.0, 0.05]], 0.012, { clamps: false, sag: 0.01 });
  const brushLine = new THREE.Mesh(brushHose.hose, black);
  brushLine.name = 'brushHose';
  g.add(brushLine);
  parts.add(workshopMaterial('plastic', { colour: '#1c1d1e', dust: 0.2 }), worldBox(0.03, 0.025, 0.12, T), -0.2, 0.97, 0.09);
  parts.add(workshopMaterial('plastic', { colour: '#c9b36b', dust: 0.5 }), worldBox(0.026, 0.03, 0.1, T), -0.2, 0.945, 0.09); // the bristles
  g.add(plate(0.3, 0.08, 'MOORLAND SOLVENT', '#f4efe2', '#2f5f86', -0.2, 0.58, D / 2 + 0.005));
  const words = 'DANGER|FLAMMABLE SOLVENT. No smoking or naked flames.|Wear gloves and eye protection.|Keep the lid shut when not in use.|The lid drops if the link melts.';
  const hazard = decalMesh('warning', { text: words }, { width: 0.16, name: 'washerHazard' });
  hazard.position.set(0.3, 0.58, D / 2 + 0.005);
  g.add(hazard);
  const fixed = parts.build();
  fixed.name = 'washerBody';
  g.add(fixed);
  for (const m of g.children) m.castShadow = m.name !== 'washerDrips' && m !== hazard;
  cutOutShadows(g); // the tray's
  return { group: g, size: { x: W + 0.06, y: 1.2, z: D + 0.1 } };
}

/** How deep the inspection pit goes below the barn's floor, in metres (pitShape.ts): a man stands up in it with his head just clear of the floor. */
export { PIT_DEPTH };

/** The pit's floor: damp concrete with a drain channel down the middle, a sump grate at one end, tyre-black and oil. */
function pitFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = context2d(c);
  ctx.fillStyle = '#6f6d68';
  ctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 700; i++) {
    const v = 80 + ((i * 37) % 60);
    ctx.fillStyle = `rgba(${v},${v},${v - 4},0.35)`;
    ctx.fillRect((i * 97) % 512, (i * 53) % 128, 2 + (i % 3), 2 + (i % 2));
  }
  ctx.fillStyle = '#2a2927'; // the channel
  ctx.fillRect(0, 58, 512, 12);
  ctx.fillStyle = '#4b4d4f'; // the sump's grate at the west end
  ctx.fillRect(20, 40, 64, 48);
  ctx.fillStyle = '#161616';
  for (let i = 0; i < 8; i++) ctx.fillRect(24 + i * 8, 44, 4, 40);
  const oil = ctx.createRadialGradient(300, 36, 4, 300, 36, 50);
  oil.addColorStop(0, 'rgba(15,12,8,0.6)');
  oil.addColorStop(1, 'rgba(15,12,8,0)');
  ctx.fillStyle = oil;
  ctx.fillRect(240, 0, 120, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A texture shared by the faces of one surface, repeated `u` by `v` times over it. */
/** A small canvas texture: `paint(ctx, w, h, rand)` draws it, with a fixed stream so it is the same every load. */
function painted(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = context2d(c);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  paint(ctx, w, h, rand);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Galvanised steel: a grey with its spangle in pale and dark flakes, and the odd scratch and rust spot. */
const galvTexture = () => painted(128, 128, (ctx, w, h, rand) => {
  ctx.fillStyle = '#9aa1a5';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(200,206,210,0.35)' : 'rgba(110,116,120,0.3)';
    ctx.fillRect(rand() * w, rand() * h, 6 + rand() * 14, 6 + rand() * 12);
  }
  ctx.fillStyle = 'rgba(60,50,40,0.25)';
  for (let i = 0; i < 12; i++) ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 30, 1);
  ctx.fillStyle = 'rgba(140,80,40,0.45)';
  for (let i = 0; i < 4; i++) ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
});

/** Old engine oil standing in a tray: near black in the middle, brown and thinner at the edges, with streaks of sheen. */
const oilTexture = () => painted(128, 128, (ctx, w, h, rand) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, '#0f0b06');
  g.addColorStop(0.55, '#1c140a');
  g.addColorStop(1, '#4a3616');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(150,130,90,${0.08 + rand() * 0.12})`;
    ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 40, 1 + rand() * 2);
  }
});

/** A workshop rag: red cotton with its weave, frayed lighter edges and black oil smears. */
const ragTexture = () => painted(128, 128, (ctx, w, h, rand) => {
  ctx.fillStyle = '#8a3b32';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < w; i += 3) ctx.fillRect(i, 0, 1, h);
  for (let j = 0; j < h; j += 3) ctx.fillRect(0, j, w, 1);
  ctx.fillStyle = 'rgba(220,170,150,0.35)';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);
  for (let i = 0; i < 6; i++) {
    const x = 15 + rand() * (w - 30);
    const y = 15 + rand() * (h - 30);
    const r = 8 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r); // a smear fading out into the cloth
    g.addColorStop(0, `rgba(20,15,10,${0.5 + rand() * 0.3})`);
    g.addColorStop(1, 'rgba(20,15,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
});

/** An old oil filter's can: blue paint with its white printed band and lettering, oil run down it and the paint rubbed through. */
const filterTexture = () => painted(128, 64, (ctx, w, h, rand) => {
  ctx.fillStyle = '#1f3f7a';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e8e4d8';
  ctx.fillRect(0, 22, w, 18);
  ctx.fillStyle = '#1f3f7a';
  for (let i = 4; i < w; i += 9) ctx.fillRect(i, 27, 5, 8); // the printing, too small to read
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(30,20,10,${0.3 + rand() * 0.4})`;
    ctx.fillRect(rand() * w, 0, 2 + rand() * 4, 10 + rand() * 50);
  }
  ctx.fillStyle = 'rgba(160,160,160,0.5)';
  for (let i = 0; i < 8; i++) ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 6, 1 + rand() * 2);
});

const tiled = (map: THREE.Texture, u: number, v: number, offsetV = 0) => {
  const t = map.clone();
  t.needsUpdate = true;
  t.repeat.set(u, v);
  t.offset.y = offsetV;
  return t;
};

/**
 * The inspection pit: a real trench `PIT_DEPTH` deep below the barn's floor, lined with limewashed block and a concrete floor with a drain, four
 * concrete steps down at the +x end with a grab rail, two caged lamps on the -z wall and a lead lamp hung on a hook in a recess in it, a drip tray,
 * a rag, a spanner and an old oil filter left on the floor, a steel kerb round the opening with yellow and black edging, and a low wheel guide
 * along each side to line a vehicle up on. The group stands at the floor's top (y 0 is the floor), and `halfX` by `halfZ` is the opening. The
 * barn's slab has the same hole in it (barnBuild.ts) and the ground under it is cut away (terrain.ts); the colliders that make it a hole are
 * pitBody.js's. The chequer-plate roll-up cover is `buildPitCover`, its own object, as it winds over and back.
 */
export function buildPit({ halfX = 1.9, halfZ = 0.45 }: { halfX?: number, halfZ?: number } = {}): ShedPieceModel & { lamp: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.name = 'inspection-pit';
  const steel = mat(0x7f868c, 0.4, 0.8);
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.6 });
  const D = PIT_DEPTH;
  const T = 0.2; // the lining's thickness
  const top = -0.03; // the lining stops at the underside of the slab (3 cm thick), so the two meet without overlapping
  const h = D + top; // the lining's height, from the floor of the pit up to the slab
  // #738: the lining is concrete poured against boards (the Concrete kit's shuttered kind), one tile the wall's height so its damp is at its foot,
  // each piece's texture lifted to where the piece starts, so the board marks run on across the recess's pieces.
  const wallMap = concreteTexture(streamFor('pit walls'), 'shuttered', { metres: h });
  const wallLen = halfX * 2 + T * 2;
  const lining = (u: number, v: number, offsetV = 0, color = 0xffffff, roughness = 0.92) =>
    new THREE.MeshStandardMaterial({ map: tiled(wallMap, u, v, offsetV), roughness, color });
  const piece = (w: number, hh: number, x: number, y: number, z: number) => box(w, hh, T, lining(w / 2, hh / h, (y - hh / 2 + D) / h), x, y, z);
  const end = lining(halfZ, 1);
  const floorMat = new THREE.MeshStandardMaterial({ map: pitFloorTexture(), roughness: 0.85 });
  // The steps poured with the walls: their sides and risers the same boards (in metres, from the pit's floor), their treads trowelled like the barn's floor.
  const stepSide = lining(0.5, 1 / h);
  const stepTread = new THREE.MeshStandardMaterial({ map: tiled(concreteTexture(streamFor('pit treads'), 'floor'), 0.5, 0.5), roughness: 0.85 });
  const stepMat = [stepSide, stepSide, stepTread, stepSide, stepSide, stepSide];
  const cy = -D + h / 2;
  // The +z wall whole; the -z wall in four pieces round the lead lamp's recess (`rec`: its middle along the pit, its sill and head).
  g.add(piece(wallLen, h, 0, cy, halfZ + T / 2));
  const rec = { x: -0.75, half: 0.2, sill: -0.95, head: -0.42, deep: 0.13 };
  const zW = -halfZ - T / 2;
  const left = rec.x - rec.half + halfX + T;
  const right = halfX + T - (rec.x + rec.half);
  g.add(piece(left, h, -halfX - T + left / 2, cy, zW));
  g.add(piece(right, h, halfX + T - right / 2, cy, zW));
  g.add(piece(rec.half * 2, rec.sill + D, rec.x, -D + (rec.sill + D) / 2, zW));
  g.add(piece(rec.half * 2, top - rec.head, rec.x, rec.head + (top - rec.head) / 2, zW));
  // The recess itself: a back, two cheeks, a sill and a head of the same block, darker for the shade in it.
  const recMat = lining(0.2, 0.4, 0.3, 0x8d8a82, 0.95);
  const rz = -halfZ - rec.deep;
  g.add(box(rec.half * 2 + 0.02, rec.head - rec.sill + 0.02, 0.04, recMat, rec.x, (rec.sill + rec.head) / 2, rz - 0.02));
  for (const sx of [-1, 1]) g.add(box(0.03, rec.head - rec.sill, rec.deep - 0.005, recMat, rec.x + sx * (rec.half - 0.015), (rec.sill + rec.head) / 2, -halfZ - rec.deep / 2 - 0.0025));
  g.add(box(rec.half * 2 - 0.06, 0.03, rec.deep - 0.005, recMat, rec.x, rec.sill + 0.015, -halfZ - rec.deep / 2 - 0.0025));
  g.add(box(rec.half * 2 - 0.06, 0.03, rec.deep - 0.005, recMat, rec.x, rec.head - 0.015, -halfZ - rec.deep / 2 - 0.0025));
  // The lead lamp on its hook in the recess: a bent steel hook from the back, the lamp's rubber handle hanging from it, its wire cage and bulb, and
  // the lead looping down out of the recess to the floor.
  const rubber = mat(0x1d1d1d, 0.85);
  const hookY = rec.head - 0.07;
  g.add(cyl(0.006, 0.006, 0.07, steel, rec.x, hookY, rz + 0.035, 'z', 8));
  g.add(cyl(0.006, 0.006, 0.03, steel, rec.x, hookY + 0.015, rz + 0.07, 'y', 8));
  g.add(cyl(0.022, 0.018, 0.14, rubber, rec.x, hookY - 0.085, rz + 0.06, 'y', 12)); // the handle, hung by its ring
  g.add(cyl(0.012, 0.012, 0.02, steel, rec.x, hookY - 0.005, rz + 0.06, 'y', 8)); // the ring
  const glow = new THREE.MeshStandardMaterial({ color: 0xf4ecc8, emissive: 0xffe9a8, emissiveIntensity: 0.7, roughness: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), glow);
  bulb.position.set(rec.x, hookY - 0.19, rz + 0.06);
  bulb.name = 'lens';
  g.add(bulb);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    g.add(box(0.006, 0.1, 0.006, steel, rec.x + Math.cos(a) * 0.04, hookY - 0.2, rz + 0.06 + Math.sin(a) * 0.04)); // the cage's bars
  }
  g.add(cyl(0.045, 0.045, 0.01, steel, rec.x, hookY - 0.15, rz + 0.06, 'y', 12)); // the cage's rim
  const lead = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(rec.x, hookY - 0.012, rz + 0.06), new THREE.Vector3(rec.x + 0.03, hookY - 0.03, rz + 0.025), // out of the top of the handle, by its ring
      new THREE.Vector3(rec.x + 0.07, hookY - 0.2, rz + 0.02), new THREE.Vector3(rec.x + 0.06, rec.sill + 0.04, -halfZ - 0.04), // down behind the lamp onto the sill
      new THREE.Vector3(rec.x + 0.05, rec.sill + 0.035, -halfZ + 0.03), // over its lip
      new THREE.Vector3(rec.x + 0.08, rec.sill - 0.3, -halfZ + 0.035), new THREE.Vector3(rec.x + 0.15, -D + 0.15, -halfZ + 0.05), // down the face of the wall
      new THREE.Vector3(rec.x + 0.2, -D + 0.05, -halfZ + 0.08), // easing onto the floor, high enough that the curve can't dip through it
      new THREE.Vector3(rec.x + 0.32, -D + 0.012, -halfZ + 0.12), new THREE.Vector3(rec.x + 0.7, -D + 0.012, -halfZ + 0.1), // and along the floor
    ]), 24, 0.007, 6),
    mat(0xa8441c, 0.7),
  );
  g.add(lead);
  const plugAt = new THREE.Vector3(rec.x + 0.7, -D + 0.012, -halfZ + 0.1);
  // The lead's plug, lying unplugged: a black rubber body with a narrower grip where the lead goes in, and its pins.
  const plugRubber = mat(0x1b1b1b, 0.75);
  g.add(box(0.05, 0.032, 0.045, plugRubber, plugAt.x + 0.04, -D + 0.016, plugAt.z));
  g.add(box(0.022, 0.022, 0.026, plugRubber, plugAt.x + 0.005, -D + 0.011, plugAt.z));
  for (const dz of [-0.012, 0.012]) g.add(box(0.016, 0.004, 0.006, steel, plugAt.x + 0.072, -D + 0.014, plugAt.z + dz)); // its pins
  for (const s of [-1, 1]) g.add(box(T, h, halfZ * 2, end, s * (halfX + T / 2), cy, 0));
  // The floor, with its drain and sump, a little under the walls' feet so the two overlap, not touch.
  g.add(box(halfX * 2 + T * 2, 0.1, halfZ * 2 + T * 2, floorMat, 0, -D - 0.05, 0));
  // The steps down from the +x end: each a block as wide as the pit and as deep as a tread, the top one a step below the floor.
  const rise = D / (PIT_STEPS + 1);
  const tread = PIT_TREAD;
  const steelwork = new Parts(); // the nosings and the kerb's angle, one mesh a material
  const nosing = workshopMaterial('steel', { oil: 0.4, dust: 0 }); // scuffed by boots, grimy in its scratches
  const across = halfZ * 2 + 0.01;
  const nose = 0.05; // the nosing's top, back from the tread's edge
  for (let i = 0; i < PIT_STEPS; i++) {
    const top2 = -rise * (i + 1);
    const x = halfX - tread * (i + 0.5);
    const stepBox = new THREE.Mesh(worldBox(tread, top2 + D, halfZ * 2 + 0.01), stepMat);
    stepBox.position.set(x, -D + (top2 + D) / 2, 0);
    g.add(stepBox);
    // A steel nosing along each tread's edge, 12 mm proud and over its lip, in one length (#738's recheck: in thirds of two wears, it read as panels).
    steelwork.add(nosing, worldBox(nose + 0.005, 0.02, across, WORKSHOP_TILE), x - tread / 2 + nose / 2 - 0.005, top2 - 0.01 + 0.012, 0);
  }
  // On the floor: a galvanised drip tray with a skin of oil under where a sump stands, a rag, a ring spanner and an old oil filter on its side.
  const galv = new THREE.MeshStandardMaterial({ map: galvTexture(), roughness: 0.45, metalness: 0.6 });
  const tx = -0.35;
  g.add(box(0.48, 0.012, 0.34, galv, tx, -D + 0.006, 0)); // its base, just inside its sides so the two don't share a face
  for (const s of [-1, 1]) {
    g.add(box(0.5, 0.05, 0.012, galv, tx, -D + 0.025, s * 0.174));
    g.add(box(0.012, 0.05, 0.336, galv, tx + s * 0.244, -D + 0.025, 0));
  }
  g.add(box(0.46, 0.004, 0.32, new THREE.MeshStandardMaterial({ map: oilTexture(), roughness: 0.1, metalness: 0.2 }), tx, -D + 0.02, 0)); // old oil, brown where it is thin
  const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.22, 12, 6), new THREE.MeshStandardMaterial({ map: ragTexture(), roughness: 0.95, side: THREE.DoubleSide }));
  const rp = rag.geometry.attributes.position;
  for (let i = 0; i < rp.count; i++) rp.setZ(i, 0.012 * Math.sin(rp.getX(i) * 31 + rp.getY(i) * 17) + 0.012 + 0.03 * Math.max(0, 1 - Math.abs(rp.getX(i) - 0.03) * 12)); // crumpled, with a fold standing up across it
  rag.rotation.set(-Math.PI / 2, 0, 0.6);
  rag.position.set(0.25, -D + 0.003, 0.18);
  g.add(rag);
  const tool = mat(0x9ea3a6, 0.35, 0.85);
  const spanner = new THREE.Group();
  spanner.add(box(0.2, 0.005, 0.022, tool, 0, -0.001, 0));
  for (const ex of [-0.11, 0.11]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 6, 14), tool);
    ring.rotation.x = Math.PI / 2;
    ring.position.x = ex;
    spanner.add(ring);
  }
  spanner.position.set(0.05, -D + 0.008, -0.25);
  spanner.rotation.y = 0.4;
  g.add(spanner);
  const filter = cyl(0.045, 0.045, 0.1, new THREE.MeshStandardMaterial({ map: filterTexture(), roughness: 0.55, metalness: 0.3 }), -1.05, -D + 0.045, 0.22, 'z', 16);
  g.add(filter); // on its side, square along the pit's width
  g.add(cyl(0.03, 0.03, 0.006, mat(0x2b2b2b, 0.8), -1.05, -D + 0.045, 0.22 + 0.052, 'z', 12)); // its rubber seal, standing proud of its open end
  // The kerb frame: angle iron round the opening, standing a little proud so a wheel rolls up and over it. #738: its top leg on the floor and
  // its other leg down the face of the lining, worn and oily along its runs, its corners scraped bright where wheels and boots catch them.
  const kerb = PIT_KERB;
  const angle = workshopMaterial('paint', { colour: '#2a2c2d', chips: 0.8, oil: 0.4 }); // black paint, chipped to the steel
  const scraped = workshopMaterial('steel', { oil: 0, dust: 0 });
  const run = (w: number, d: number, x: number, z: number, m: THREE.Material) => steelwork.add(m, worldBox(w, 0.035, d, WORKSHOP_TILE), x, 0.0175, z);
  // The down legs, 6 mm thick on the opening's faces, from the top of the kerb to 6 cm below the floor.
  const leg = (w: number, d: number, x: number, z: number) => steelwork.add(angle, worldBox(w, 0.095, d, WORKSHOP_TILE), x, 0.035 - 0.0475, z);
  for (const s of [-1, 1]) {
    run(halfX * 2, kerb, 0, s * (halfZ + kerb / 2), angle);
    run(kerb, halfZ * 2, s * (halfX + kerb / 2), 0, angle);
    for (const t of [-1, 1]) run(kerb, kerb, s * (halfX + kerb / 2), t * (halfZ + kerb / 2), scraped);
    leg(halfX * 2, 0.006, 0, s * (halfZ - 0.003));
    leg(0.006, halfZ * 2 - 0.012, s * (halfX - 0.003), 0);
  }
  const steel2 = steelwork.build({ castShadow: false }); // as the plain kerb and nosings it replaces, which cast none
  steel2.traverse((o) => {
    if (o instanceof THREE.Mesh) o.receiveShadow = true;
  });
  steel2.name = 'pitSteelwork';
  g.add(steel2);
  // Oil soaked into the floor beside the tray and where the filter came off, and run down the lining from under the kerb, where it has dripped
  // off what stood over the pit.
  for (const [x, z, w] of [[-0.35, -0.12, 0.7], [-1.05, 0.2, 0.4]]) {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2), stainMaterial('oil'));
    pool.position.set(x, -D + 0.002, z);
    pool.name = 'pitOil';
    g.add(pool);
  }
  for (const [x, s, w] of [[-0.4, 1, 0.7], [0.2, -1, 0.5]]) {
    const runs = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.6), dripsMaterial());
    runs.position.set(x, -0.06 - 0.3, s * (halfZ - 0.002));
    runs.rotation.y = s > 0 ? Math.PI : 0;
    runs.name = 'pitOil';
    g.add(runs);
  }
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(halfX * 2, 0.07), new THREE.MeshStandardMaterial({ map: hazard.map, roughness: 0.6 }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.039, s * (halfZ + kerb / 2)); // 4 mm off the kerb it is printed on
    g.add(strip);
  }
  // The wheel guides: a low steel rail each side, outside a quad's or a car's wheels, painted yellow on top, on short feet so a tyre that
  // strays nudges it. 6 cm high, from the doors' end to just past the -x end. No collider: a wheel rolls over it (pitShape.js).
  const guideMat = new THREE.MeshStandardMaterial({ map: tiled(hazardTexture(), halfX * 2, 1), roughness: 0.6 });
  const guideZ = halfZ + 0.24; // just outside a quad's tyres (their outer edges 0.59 m from its middle), the vehicles the pit sees most
  for (const s of [-1, 1]) {
    g.add(box(halfX * 2 + 0.4, 0.05, 0.06, steel, 0.2, 0.035, s * guideZ));
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(halfX * 2 + 0.4, 0.05), guideMat);
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(0.2, 0.064, s * guideZ); // 4 mm over the rail it is painted on
    g.add(cap);
    for (let i = 0; i < 6; i++) g.add(box(0.06, 0.012, 0.12, steel, -halfX + 0.2 + i * ((halfX * 2) / 5), 0.006, s * guideZ)); // its feet, bolted down
  }
  // #1423: the grab rail beside the head of the steps, on the +z side, not across them: two posts on base plates bolted to the floor just
  // outside the kerb, a top bar at hand height along the top treads and a knee rail, in yellow paint. It stands past the back of the longest
  // vehicle parked in the big bay (tests/pitClear.test.js), so nothing parked over the pit meets it and the way down is clear.
  const yellow = paletteMaterial('paintedSteel', { colour: '#d8a919', wear: 0.45 });
  const rail = new THREE.Group();
  rail.name = 'pitRail';
  const railZ = halfZ + kerb + 0.075;
  const [r0, r1] = [halfX - 0.4, halfX + 0.3];
  const railBolts = new Parts();
  for (const x of [r0, r1]) {
    const post = cyl(0.021, 0.021, 0.955, yellow, x, 0.4805, railZ, 'y', 12); // its foot inside the base plate
    post.name = 'pitRailPost';
    rail.add(post);
    rail.add(box(0.12, 0.01, 0.12, yellow, x, 0.003, railZ)); // its base plate, a little into the slab
    addBolts(railBolts, steel, [[x - 0.04, 0.008, railZ - 0.04], [x + 0.04, 0.008, railZ - 0.04], [x - 0.04, 0.008, railZ + 0.04], [x + 0.04, 0.008, railZ + 0.04]].map(([a, , c]) => [a, 0.007, c]), [0, 1, 0], 0.011, { washer: false });
  }
  for (const [y, r] of [[0.95, 0.021], [0.5, 0.016]]) rail.add(cyl(r, r, r1 - r0, yellow, (r0 + r1) / 2, y, railZ, 'x', 12)); // the top bar and the knee rail, into the posts
  for (const x of [r0, r1]) rail.add(new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), yellow).translateX(x).translateY(0.96).translateZ(railZ)); // the posts' domed caps
  rail.add(railBolts.build({ castShadow: false }));
  g.add(rail);
  // #1423: two caged bulkhead lamps on the -z wall, 60 cm below the floor: a cast oval body screwed to the block, the detail kit's round lamp
  // in front of it with its glass drawn out to a frosted dome (`lens`, the glow ShedView.setLamps dims), a heavy wire cage over the dome on a
  // ring, and the cable in grey conduit clipped up the wall to a box under the kerb.
  const cast = paletteMaterial('castIron', { colour: '#4a4e52', wear: 0.35 });
  const wire = paletteMaterial('paintedSteel', { colour: '#2a2b2c', wear: 0.25 });
  const conduit = paletteMaterial('plastic', { colour: '#8e8d87' });
  const lampBits = new Parts();
  const wallZ = -halfZ;
  for (const lampX of [0.05, 0.55]) {
    const ly = -0.62;
    const face = wallZ + 0.045; // the cast body's front
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.048, 28).rotateX(Math.PI / 2).scale(1.4, 1, 1), cast);
    body.position.set(lampX, ly, wallZ + 0.021); // 3 mm into the wall
    g.add(body);
    const head = buildLamp('round', { r: 0.048, mats: { body: cast, rim: cast } });
    head.position.set(lampX, ly, face - 0.004);
    head.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name === 'lens') {
        o.material = glow;
        o.scale.z = 3.2; // the shallow headlamp glass drawn out to a dome
      }
    });
    g.add(head);
    // The cage: a ring round the dome's foot and three heavy wires over it, each a half hoop through its crown.
    const ring = new THREE.TorusGeometry(0.056, 0.0045, 6, 28).translate(0, 0, 0.004);
    lampBits.add(wire, ring, lampX, ly, face);
    for (let k = 0; k < 3; k++) {
      const hoop = new THREE.TorusGeometry(0.056, 0.004, 6, 18, Math.PI).rotateX(Math.PI / 2).scale(1, 1, 0.85).rotateZ((k * Math.PI) / 3).translate(0, 0, 0.004);
      lampBits.add(wire, hoop, lampX, ly, face);
    }
    addBolts(lampBits, steel, [[lampX - 0.08, ly, face], [lampX + 0.08, ly, face]], [0, 0, 1], 0.009, { washer: false, kind: 'pan' });
    // The conduit from the top of the body up the wall, clipped twice, into a little box under the kerb.
    const cz = wallZ + 0.014;
    lampBits.add(conduit, cableGeometry([[lampX, ly + 0.05, cz], [lampX, -0.12, cz]], 0.011, { sag: 0, steps: 2, radial: 8 }), 0, 0, 0);
    for (const y of [ly + 0.18, ly + 0.36]) lampBits.add(wire, worldBox(0.036, 0.014, 0.012), lampX, y, cz + 0.006); // its saddle clips
    lampBits.add(conduit, worldBox(0.075, 0.06, 0.035).deleteAttribute('uv'), lampX, -0.1, wallZ + 0.0165); // the box, into the wall a little (plain, as the conduit it joins)
  }
  const lampsMesh = lampBits.build();
  lampsMesh.name = 'pitLamps';
  g.add(lampsMesh);
  // #1423: the ledges the cover's slats rest on, a steel flat down each long side of the opening, welded under the kerb's lip.
  for (const s of [-1, 1]) {
    const ledge = box(halfX * 2, 0.006, PIT_DRUM.ledge, steel, 0, 0.017, s * (halfZ + 0.002 - PIT_DRUM.ledge / 2));
    ledge.name = 'pitLedge';
    g.add(ledge);
  }
  // #1423: the roll-up cover's drum, hung in the -x end of the opening under the floor so nothing parked over the pit meets it: the slats wound
  // on it, steel flanges at its ends, its axle in two cradles bolted to the side walls, wound by the crank folded in its housing's lid. The slats that run off it
  // over the opening are buildPitCover's; the few always curving off its top onto the flat are `pitCoverLead`.
  const drumG = new THREE.Group();
  drumG.name = 'pitDrum';
  const dx = -halfX + PIT_DRUM.inset;
  const dy = PIT_DRUM.y;
  const W = PIT_DRUM.slats * 2;
  // The wound cover: its outer turn drawn as slats round the drum, each with its knuckle and a dark groove of the turns under it between
  // them, so it reads as the cover rolled up and not a pipe; one mesh in the slats' own plate, over a dark core.
  const turn = 7; // slats round the outer turn, about the cover's pitch at this radius
  const wound: THREE.BufferGeometry[] = [];
  for (let i = 0; i < turn; i++) {
    const a0 = (i / turn) * Math.PI * 2;
    const a1 = ((i + 1) / turn) * Math.PI * 2;
    const p0 = new THREE.Vector2(Math.cos(a0) * PIT_DRUM.r, Math.sin(a0) * PIT_DRUM.r);
    const p1 = new THREE.Vector2(Math.cos(a1) * PIT_DRUM.r, Math.sin(a1) * PIT_DRUM.r);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    wound.push(slatGeometry(p0.distanceTo(p1) - 0.012).rotateZ(Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI).translate(mid.x - Math.cos((a0 + a1) / 2) * 0.005, mid.y - Math.sin((a0 + a1) / 2) * 0.005, 0));
  }
  const roll = new THREE.Mesh(mergeGeometries(wound) ?? wound[0], chequerPlate());
  roll.position.set(dx, dy, 0);
  roll.name = 'pitDrumBarrel';
  drumG.add(cyl(PIT_DRUM.r - 0.012, PIT_DRUM.r - 0.012, W - 0.01, rubber, dx, dy, 0, 'z', 14)); // the turns under it, in shadow
  drumG.add(roll);
  for (const s of [-1, 1]) {
    drumG.add(cyl(PIT_DRUM.r + 0.012, PIT_DRUM.r + 0.012, 0.008, steel, dx, dy, s * (W / 2 + 0.002), 'z', 32)); // its flanges
    const plate = box(0.15, 0.16, 0.012, steel, dx - 0.02, dy - 0.02, s * (halfZ - 0.006)); // the cradle, bolted to the side wall
    drumG.add(plate);
    drumG.add(cyl(0.032, 0.032, 0.03, cast, dx, dy, s * (halfZ - 0.024), 'z', 16)); // its bearing
  }
  drumG.add(cyl(0.016, 0.016, halfZ * 2 - 0.03, steel, dx, dy, 0, 'z', 12)); // the axle, through the roll into both bearings
  const drumBolts = new Parts();
  for (const s of [-1, 1]) addBolts(drumBolts, steel, [[dx - 0.075, dy + 0.04, s * (halfZ - 0.012)], [dx - 0.075, dy - 0.08, s * (halfZ - 0.012)], [dx + 0.035, dy - 0.08, s * (halfZ - 0.012)]], [0, 0, -s], 0.009);
  drumG.add(drumBolts.build({ castShadow: false }));
  // The slats always coming off the top of the drum, round its crown and onto the flat where the cover starts, hinged edge to edge.
  const leadSlats = new THREE.Group();
  leadSlats.name = 'pitCoverLead';
  const rs = PIT_DRUM.r + 0.006;
  const on = (deg: number) => new THREE.Vector2(dx + rs * Math.cos((deg * Math.PI) / 180), dy + rs * Math.sin((deg * Math.PI) / 180));
  const path = [coverStart(halfX), on(72), on(112)]; // off the roll's crown: the wound roll shows from above between them and the end wall
  for (let i = 0; i + 1 < path.length; i++) {
    const slat = slatBetween(path[i], path[i + 1], 0.01); // each runs 1 cm on under the next at the bend, so no light shows between them
    slat.scale.z = 1 - 0.003 * (i + 1); // a hair narrower than the next, so the ends that overlap don't share a plane
    leadSlats.add(slat);
  }
  // The drum's housing, after the canister a walk-on roll-up cover's roller, spindle and wound cover sit in (Dynatect's Steelflex covers):
  // a chequer-plate lid flush with the cover's top across the pit's end, bolted round its rim, the slats feeding out from under its edge.
  // Its crank handle folds flat on the lid with its grip standing 7 cm above it, inside the pit's width where no wheel runs and under any
  // car's floor parked over it; the drum and its
  // cradles show from in the trench.
  const lidEnd = housingEnd({ halfX }); // where its collider ends too (pitShape.ts)
  const lidLen = lidEnd + halfX;
  const lid = new THREE.Mesh(worldBox(lidLen, 0.008, halfZ * 2 - 0.004, CHEQUER), chequerPlate());
  lid.position.set(-halfX + lidLen / 2, 0.027, 0);
  lid.name = 'pitDrumLid';
  g.add(lid);
  const lidTop = 0.031; // the lid's top, the cover's
  const lidBolts = new Parts();
  addBolts(lidBolts, steel, [[-halfX + 0.03, lidTop, -halfZ + 0.03], [-halfX + 0.03, lidTop, halfZ - 0.03], [lidEnd - 0.03, lidTop, -halfZ + 0.03], [lidEnd - 0.03, lidTop, halfZ - 0.03], [-halfX + lidLen / 2, lidTop, -halfZ + 0.03]], [0, 1, 0], 0.01, { washer: false });
  g.add(lidBolts.build({ castShadow: false }));
  // The crank, over the spindle's +z end: a handle folded along the pit onto a plate on the lid, its pivot over the spindle and a grip
  // at its free end, to unfold and wind.
  const cz = halfZ - 0.075;
  const crankIron = paletteMaterial('castIron', { colour: '#26282a', wear: 0.5 }); // black cast iron, darker than the lid's plate
  g.add(box(0.06, 0.003, 0.05, crankIron, dx, lidTop + 0.0025, cz)); // a cast iron pad over the spindle that it pivots on, bolted through the lid
  g.add(box(0.035, 0.003, 0.035, crankIron, dx - 0.09, lidTop + 0.0025, cz)); // and a rest under its grip, the arm crossing bare plate between
  g.add(cyl(0.022, 0.022, 0.034, crankIron, dx, lidTop + 0.02, cz, 'y', 16)); // the pivot, a round boss over the spindle, standing 1 cm proud of the arm
  g.add(cyl(0.013, 0.013, 0.1, steel, dx - 0.05, lidTop + 0.0145, cz, 'x', 10)); // the folded handle, the crank's arm, its grip 4 cm in from the lid's end
  g.add(cyl(0.016, 0.016, 0.055, rubber, dx - 0.09, lidTop + 0.045, cz, 'y', 10)); // its grip, a sleeve standing up off the arm's free end to turn it by
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), rubber).translateX(dx - 0.09).translateY(lidTop + 0.0725).translateZ(cz)); // the grip's rounded end
  g.add(drumG);
  g.add(leadSlats); // the cover's, driven over like its flat, so not the drum's
  for (const m of g.children) m.receiveShadow = true;
  return { group: g, size: { x: halfX * 2 + 0.6, y: D, z: halfZ * 2 + 0.4 }, lamp: glow }; // `lamp` is the glowing material: it goes dark with the barn's bulb when the generator stops (ShedView.setLamps)
}

/** The chequer plate's tile, in metres (the Metal kit's `chequerPlate`). */
const CHEQUER = 0.12;
const SLAT = 0.1; // a cover slat's pitch along the pit

/** Where the flat of the cover starts, off the top of the drum: x along the pit, y the slats' middle. */
function coverStart(halfX: number): THREE.Vector2 {
  return new THREE.Vector2(housingEnd({ halfX }) + 0.03, 0.026); // a slot past the housing's lid, the lead slat running down through it clear of the lid
}

/** One cover slat: a chequer-plate strip with a rolled hinge knuckle along its leading edge, centred on its own middle, long along x. */
function slatGeometry(len: number): THREE.BufferGeometry {
  const W = PIT_DRUM.slats * 2;
  const plate = worldBox(len - 0.002, 0.01, W, CHEQUER); // the knuckle closes the 2 mm between plates, so no light shows along a joint
  const knuckle = new THREE.CylinderGeometry(0.0065, 0.0065, W - 0.03, 8).rotateX(Math.PI / 2).translate(len / 2 - 0.004, 0.0015, 0); // flush underneath
  const uv = knuckle.getAttribute('uv'); // to the plate's own metres, or one tile of diamonds smears along the knuckle as pale streaks
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * 0.0065) / CHEQUER, (uv.getY(i) * (W - 0.03)) / CHEQUER);
  return mergeGeometries([plate, knuckle]) ?? plate;
}

/** A slat laid from a to b (x, y in the pit's frame), running `over` metres on past b. */
function slatBetween(a: THREE.Vector2, b: THREE.Vector2, over = 0): THREE.Mesh {
  const m = new THREE.Mesh(slatGeometry(a.distanceTo(b) + over), chequerPlate());
  const along = b.clone().sub(a).normalize().multiplyScalar(over / 2); // `over` metres more at b's end, a's end where it was
  m.position.set((a.x + b.x) / 2 + along.x, (a.y + b.y) / 2 + along.y, 0);
  m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI; // its knuckle towards the drum
  m.receiveShadow = true;
  return m;
}

/**
 * The pit's roll-up cover: chequer-plate slats hinged edge to edge, laid over the opening on its ledges from the drum (buildPit's, in the -x end)
 * towards the steps, as many as `setCovered(metres)` says (counted, as the cover's collider is, from the -x kerb), the rest wound on the drum.
 * Its own object, not merged with the pit, as it moves. Same frame as the pit's group.
 */
export function buildPitCover({ halfX = 1.9, halfZ = 0.45 }: { halfX?: number, halfZ?: number } = {}): { group: THREE.Group, slats: THREE.Mesh[], setCovered(metres: number): void } {
  void halfZ; // the slats' width is the drum's (PIT_DRUM), resting on the opening's ledges
  const g = new THREE.Group();
  g.name = 'pit-cover';
  const geo = slatGeometry(SLAT);
  const start = coverStart(halfX);
  const n = Math.floor((halfX - 0.01 - start.x) / SLAT);
  const slats: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, chequerPlate());
    m.position.set(start.x + SLAT * (i + 0.5), start.y, 0);
    m.rotation.z = Math.PI; // its knuckle towards the drum, as the lead's
    m.receiveShadow = true;
    slats.push(m);
    g.add(m);
  }
  const from = -halfX - PIT_KERB; // where the cover's collider starts (pitShape.ts lidBox)
  const setCovered = (metres: number) => slats.forEach((m, i) => (m.visible = start.x + SLAT * (i + 1) - from <= metres + SLAT * 0.5));
  return { group: g, slats, setCovered };
}

function hazardTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const ctx = context2d(c);
  ctx.fillStyle = '#e2c230';
  ctx.fillRect(0, 0, 64, 16);
  ctx.fillStyle = '#1b1b1b';
  for (let i = -2; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 16, 16);
    ctx.lineTo(i * 16 + 8, 16);
    ctx.lineTo(i * 16 + 16, 0);
    ctx.lineTo(i * 16 + 8, 0);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(8, 1);
  return t;
}

/** The catalogue: a thin booklet lying flat on the workbench, cover up and its top to -z, its cover printed with a made-up supplier. */
export function buildCatalogue(): ShedPieceModel {
  const book = new THREE.Group();
  const card = mat(0xe8dfc8, 0.9);
  const paper = mat(0xf1ead6, 0.95);
  const spine = mat(0xb02a22, 0.7);
  // Every part stands at least 3 mm off the nearest parallel face of its neighbours (tests/catalogueModel.test.js), or the two flicker.
  book.add(box(0.215, 0.295, 0.002, card, 0, 0, -0.003)); // the back cover
  book.add(box(0.205, 0.285, 0.005, paper, 0.003, 0, 0.002)); // the pages, set in from the edges and shy of both covers
  book.add(box(0.215, 0.295, 0.002, card, 0, 0, 0.007)); // the front cover
  book.add(box(0.004, 0.295, 0.012, spine, -0.1095, 0, 0.002)); // the spine, bound along the left edge, beside the covers
  book.add(box(0.004, 0.06, 0.0012, spine, 0.04, 0.1755, 0.0052)); // a ribbon marker hanging out of the head between the pages and the cover
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(0.205, 0.285),
    new THREE.MeshStandardMaterial({ map: coverTexture(), roughness: 0.85 }),
  );
  cover.position.set(0.003, 0, 0.0092); // printed over the front cover, 1.2 mm off it
  book.add(cover);
  book.rotation.x = -Math.PI / 2; // laid down inside its own group, so turning that about y turns the way it lies
  const g = new THREE.Group();
  g.name = 'shed-catalogue';
  g.add(book);
  return { group: g, size: { x: 0.26, y: 0.03, z: 0.32 } };
}

function coverTexture() {
  const c = document.createElement('canvas');
  c.width = 210;
  c.height = 290;
  const ctx = context2d(c);
  ctx.fillStyle = '#f0e3b4';
  ctx.fillRect(0, 0, 210, 290);
  ctx.fillStyle = '#b02a22';
  ctx.fillRect(0, 0, 210, 70);
  ctx.fillStyle = '#f4efe2';
  ctx.font = boardFont('label', 26, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText('ASHBY', 105, 34);
  ctx.font = boardFont('label', 15, 'bold');
  ctx.fillText('WORKSHOP SUPPLIES', 105, 58);
  ctx.fillStyle = '#222';
  ctx.font = boardFont('label', 22, 'bold');
  ctx.fillText('SHED KIT', 105, 130);
  ctx.font = boardFont('label', 15);
  for (const [i, t] of ['Compressors', 'Parts washers', 'Inspection pits', 'Spanners & oil'].entries()) ctx.fillText(t, 105, 170 + i * 24);
  ctx.strokeStyle = '#b02a22';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 90, 182, 180);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
