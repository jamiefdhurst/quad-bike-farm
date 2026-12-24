import * as THREE from 'three';
import { boardFont } from '../world/boardFont.ts';
import { Parts } from '../world/parts.ts';
import { crocClamp, mouldedPlasticMaterial, workshopMaterial } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { cableGeometry } from '../vehicle/detail/cables.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { buildLampLens, buildRotaryKnob } from '../vehicle/detail/switchgear.ts';

// The trickle charger on the workbench (buildChargerModel). Local axes: +z is the front (towards the bay), the mat is to the right (+x).

export const CHARGER_SLOT = { x: 0.34, z: 0.02 }; // where the battery stands, in the charger's own space

const NEEDLE_FROM = -1.0; // radians, empty
const NEEDLE_TO = 1.0; // and full

function dialTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the charger\'s dial has no 2D canvas');
  ctx.fillStyle = '#ece6d2';
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = '#2a261c';
  ctx.fillStyle = '#2a261c';
  ctx.lineWidth = 2;
  const cx = 64;
  const cy = 80;
  for (let i = 0; i <= 10; i++) {
    const a = NEEDLE_FROM + (i / 10) * (NEEDLE_TO - NEEDLE_FROM);
    const r1 = 58;
    const r0 = i % 5 === 0 ? 46 : 51;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
    ctx.lineTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = '#b52418';
  ctx.beginPath();
  ctx.arc(cx, cy, 64, -Math.PI / 2 + 0.78, -Math.PI / 2 + 1.0, false);
  ctx.arc(cx, cy, 58, -Math.PI / 2 + 1.0, -Math.PI / 2 + 0.78, true);
  ctx.fill();
  ctx.fillStyle = '#2a261c';
  ctx.font = boardFont('label', 13, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText('E', 24, 30);
  ctx.fillText('F', 104, 30);
  ctx.font = boardFont('label', 11, 'bold');
  ctx.fillText('CHARGE', 64, 58);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Builds the charger (#1411): a moulded plastic case on rubber feet with a darker lid and its carrying handle moulded on, vents in its sides,
 * its printed label on the lid, and on the front panel the ammeter, a red and a green lamp and the rotary switch; the mains lead off the back,
 * and its red and black leads to clamps lying open on a ribbed rubber mat where the battery stands. The mouldings and the clamps are the
 * Workshop kit's, the label the decal kit's, the lamps and the switch the switchgear's, the mat the trim kit's. `set({ level, charging, full })`
 * moves the needle and lights the lamps.
 */
export function buildChargerModel(): { group: THREE.Group, set(s: { level?: number, charging?: boolean, full?: boolean }): void } {
  const g = new THREE.Group();
  g.name = 'batteryCharger';
  const shell = mouldedPlasticMaterial('#2f5f78');
  const dark = mouldedPlasticMaterial('#1b2226');
  const red = paletteMaterial('plastic', { colour: '#b51f1a' }); // the clamps' red: the needle, the red lead and its clamp
  const steel = workshopMaterial('steel', { oil: 0.3 });
  const p = new Parts();
  const W = 0.26;
  const D = 0.15;
  const H = 0.14;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(dark, new THREE.CylinderGeometry(0.012, 0.014, 0.012, 6), sx * (W / 2 - 0.02), 0.006, sz * (D / 2 - 0.02)); // feet
  p.box(shell, W, H, D, 0, 0.012 + H / 2, 0, 0, 0.25);
  p.box(dark, W + 0.01, 0.012, D + 0.01, 0, 0.012 + H, 0, 0, 0.25); // the lid's lip
  // Vent slots moulded in both sides.
  for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) p.box(dark, 0.003, 0.07, 0.008, sx * (W / 2 + 0.0005), 0.012 + H * 0.5, -0.05 + i * 0.02, 0, 0.25);
  // The carrying handle moulded on the lid: two posts and a bar along it, at the back, behind the label.
  for (const x of [-0.06, 0.06]) p.box(shell, 0.016, 0.04, 0.016, x, 0.012 + H + 0.026, -0.04, 0, 0.25);
  p.add(dark, new THREE.CylinderGeometry(0.009, 0.009, 0.14, 8).rotateZ(Math.PI / 2), 0, 0.012 + H + 0.046, -0.04);
  // The front panel: a darker plate with the dial in a steel bezel, the lamps and the switch.
  const fz = D / 2 + 0.0015;
  p.box(dark, W - 0.03, H - 0.03, 0.004, 0, 0.012 + H / 2, fz - 0.001, 0, 0.25);
  p.box(steel, 0.108, 0.083, 0.006, -0.04, 0.012 + H * 0.58, fz, 0, 0.25); // the bezel
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.075), new THREE.MeshStandardMaterial({ map: dialTexture(), roughness: 0.5 }));
  dial.position.set(-0.04, 0.012 + H * 0.58, fz + 0.0035);
  g.add(dial);
  const pivot = new THREE.Group();
  pivot.position.set(-0.04, 0.012 + H * 0.58 - 0.0295, fz + 0.0045);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.0014, 0.05, 0.0012), red);
  needle.position.y = 0.022;
  pivot.add(needle);
  g.add(pivot);
  const lampMat = (c: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 0, roughness: 0.3 });
  const redLamp = lampMat(0xff2a1a);
  const greenLamp = lampMat(0x22ff44);
  for (const [mat, x] of [[redLamp, 0.06], [greenLamp, 0.095]] as const) {
    const lamp = buildLampLens({ r: 0.0075, colour: mat, bezel: 'chrome', mats: { chrome: steel } });
    lamp.position.set(x, 0.012 + H * 0.72, fz + 0.002);
    g.add(lamp);
  }
  const knob = buildRotaryKnob({ r: 0.015, turn: 0.7, mats: { knob: dark, pointer: red } });
  knob.position.set(0.078, 0.012 + H * 0.35, fz + 0.002);
  g.add(knob);
  // The label printed on the lid.
  const label = decalMesh('warning', { text: 'BATTERY CHARGER|6 / 12 V   4 A|Clips on before the mains|Never charge a frozen battery' }, { width: 0.13, name: 'chargerLabel' });
  label.rotation.x = -Math.PI / 2;
  label.position.set(0, 0.012 + H + 0.0075, 0.035);
  g.add(label);
  // The mains lead out of the back, curling off the bench edge; the leads to their clamps on the mat.
  const lead = (points: number[][], mat: THREE.Material, r = 0.0045): void => {
    const m = new THREE.Mesh(cableGeometry(points, r, { sag: 0, steps: 4, radial: 4 }), mat);
    m.castShadow = true;
    g.add(m);
  };
  lead([[-0.1, 0.03, -D / 2 + 0.004], [-0.13, 0.012, -0.12], [-0.2, 0.007, -0.2], [-0.265, 0.007, -0.262]], dark, 0.006);
  // The mains plug it ends in, lying on its back.
  p.box(dark, 0.05, 0.024, 0.045, -0.288, 0.012, -0.278, 0.75, 0.25);
  // Its three pins standing up out of its face.
  for (const [x, z] of [[0, -0.012], [-0.011, 0.008], [0.011, 0.008]]) p.box(steel, 0.0065, 0.016, 0.0035, -0.288 + x * Math.cos(0.75) + z * Math.sin(0.75), 0.032, -0.278 - x * Math.sin(0.75) + z * Math.cos(0.75), 0.75, 0.25);
  const sx = CHARGER_SLOT.x;
  const clipZ = CHARGER_SLOT.z + 0.09;
  lead([[W / 2 - 0.004, 0.1, 0.03], [W / 2 + 0.04, 0.04, 0.09], [sx - 0.08 - 0.04, 0.012, clipZ]], red);
  lead([[W / 2 - 0.004, 0.08, 0.04], [W / 2 + 0.05, 0.03, 0.1], [sx + 0.08 - 0.04, 0.012, clipZ]], dark);
  // The rubber mat the battery stands on.
  p.box(workshopMaterial('rubber', { oil: 0.4, dust: 0.3 }), 0.34, 0.004, 0.24, CHARGER_SLOT.x, 0.002, CHARGER_SLOT.z, 0, 0.25);
  crocClamp(p, red, { x: sx - 0.08, y: 0.006, z: clipZ, ry: -Math.PI / 2 }, 0.07, 0, true); // shut, as a sprung clamp lies when let go
  crocClamp(p, dark, { x: sx + 0.08, y: 0.006, z: clipZ, ry: -Math.PI / 2 }, 0.07, 0, true);
  g.add(p.build());
  const set = ({ level = 0, charging = false, full = false }: { level?: number, charging?: boolean, full?: boolean }): void => {
    pivot.rotation.z = -(NEEDLE_FROM + Math.max(0, Math.min(1, level)) * (NEEDLE_TO - NEEDLE_FROM));
    redLamp.emissiveIntensity = charging && !full ? 1.6 : 0;
    greenLamp.emissiveIntensity = charging && full ? 1.6 : 0;
  };
  set({});
  return { group: g, set };
}
