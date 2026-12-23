import * as THREE from 'three';
import { Parts } from '../world/parts.ts';
import { worldBox } from '../world/outbuildingProps.ts';
import { WORKSHOP_TILE, cutOutShadows, stainMaterial, tiledUVs, tubeUVs, ventedGuardMaterial, workshopMaterial } from '../world/kits/workshop.ts';
import { buildToggle } from '../vehicle/detail/switchgear.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';

// The barn's generator (items/generator.ts): a small diesel set in a red tubular cage, the engine in its grey cover with a recoil starter
// housing and a pull handle at one end, the black alternator drum at the other, a tank on top with a cap and a sight gauge, a silencer and
// a short exhaust stack, and a panel on the front with two sockets, a fuel level dial, a switch, a green lamp and the maker's plate. Local
// axes: +z is the front (the panel), +x the starter end. It shakes a little while it runs.
// #738: every surface from the workshop kit (the paint worn and scratched, the tank's more than the rest, fuel stained round its cap), the
// silencer heat-coloured under a perforated guard, the switch the detail kit's toggle and the plate its chassis plate.

export const GENERATOR_SIZE = { x: 0.96, z: 0.62, y: 0.78 }; // overall, for the interaction box
export const GENERATOR_EXHAUST = { x: -0.18, y: 0.82, z: -0.12 }; // the top of the stack, in its own space

function dialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the generator\'s dial has no 2D canvas');
  ctx.fillStyle = '#ece6d2';
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#2a261c';
  ctx.fillStyle = '#2a261c';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const a = -1 + (i / 4) * 2;
    ctx.beginPath();
    ctx.moveTo(48 + Math.sin(a) * 28, 54 - Math.cos(a) * 28);
    ctx.lineTo(48 + Math.sin(a) * 38, 54 - Math.cos(a) * 38);
    ctx.stroke();
  }
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('E', 18, 60);
  ctx.fillText('F', 78, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** What the generator shows: the fuel on its dial, its lamp and its shake, and the cord pulled out. */
export interface GeneratorLook {
  level?: number;
  running?: boolean;
  pull?: number;
  time?: number;
}

/** The generator's model, and a function to show its state on it. */
export interface GeneratorModel {
  group: THREE.Group;
  set(look: GeneratorLook): void;
}

type Turn = [number, number, number];

export function buildGeneratorModel(): GeneratorModel {
  const g = new THREE.Group();
  g.name = 'generator';
  const red = workshopMaterial('paint', { colour: '#a8281c', chips: 0.6, oil: 0.2 });
  const tankMat = workshopMaterial('paint', { colour: '#a8281c', chips: 0.9, oil: 0.4 }); // handled and filled: worn the most
  const grey = workshopMaterial('paint', { colour: '#7c8186', chips: 0.4, oil: 0.3 });
  const dark = workshopMaterial('paint', { colour: '#222325', chips: 0.2, oil: 0.4 });
  const steel = workshopMaterial('steel', { oil: 0.2 });
  const hot = workshopMaterial('heat');
  const rubber = workshopMaterial('rubber', { dust: 0.5 });
  const panelMat = workshopMaterial('paint', { colour: '#2c3033', chips: 0.3, oil: 0.2 });
  const black = workshopMaterial('plastic', { colour: '#18191a', dust: 0.2 });
  // The fixed parts merge into one mesh a material; what moves (the cord, the needle, the lamp, the switch) stays its own.
  const parts = new Parts();
  const T = WORKSHOP_TILE;
  // A face taller than a tile takes the paint once up its height (`tall`), or the grime the paint has at its foot bands it at every tile.
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, tall = T): void => {
    parts.add(mat, worldBox(w, h, d, T, Math.max(T, tall)), x, y, z);
  };
  // A tube takes it along its length, the foot's grime round it, where on a thin tube it never reaches.
  const cyl = (r: number, r2: number, len: number, seg: number, mat: THREE.Material, x: number, y: number, z: number, rot: Turn = [0, 0, 0]): void => {
    parts.add(mat, tubeUVs(new THREE.CylinderGeometry(r, r2, len, seg), Math.max(r, r2), len), x, y, z, ...rot);
  };
  const own = <M extends THREE.Material>(geo: THREE.BufferGeometry, mat: M, x: number, y: number, z: number, rot?: Turn): THREE.Mesh<THREE.BufferGeometry, M> => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const { x: W, z: D } = GENERATOR_SIZE;
  const base = 0.07; // the skid's height off the ground
  // The skid: two rubber-footed rails along the length and cross pieces.
  for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) box(W, 0.05, 0.05, red, 0, base, z);
  // Their ends inside the rails' faces, and 4 mm slimmer than the rails, so their tops and bottoms never lie in the rails' planes.
  for (const x of [-W / 2 + 0.05, 0, W / 2 - 0.05]) box(0.05, 0.046, D - 0.06, red, x, base, 0);
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) cyl(0.03, 0.035, 0.05, 10, rubber, x, 0.025, z);
  // The cage: four corner posts, a top frame and a carrying bar across it.
  const top = 0.74;
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) cyl(0.016, 0.016, top - base, 8, red, x, (top + base) / 2, z);
  for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) cyl(0.016, 0.016, W - 0.06, 8, red, 0, top, z, [0, 0, Math.PI / 2]);
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) cyl(0.016, 0.016, D - 0.06, 8, red, x, top, 0, [Math.PI / 2, 0, 0]);
  cyl(0.014, 0.014, W - 0.06, 8, red, 0, top, 0, [0, 0, Math.PI / 2]);
  // The engine in its cover (starter end) and the alternator drum (the other end).
  box(0.5, 0.42, 0.44, grey, 0.19, 0.31, -0.02, 0.44);
  box(0.46, 0.04, 0.4, dark, 0.19, 0.53, -0.02); // the cover's top lip
  for (let i = 0; i < 5; i++) box(0.004, 0.2, 0.3, dark, 0.0 + i * 0.015, 0.32, 0.2); // slats on the cover's front edge
  cyl(0.19, 0.19, 0.4, 20, dark, -0.27, 0.36, -0.02, [0, 0, Math.PI / 2]);
  for (let i = 0; i < 3; i++) cyl(0.195, 0.195, 0.012, 20, grey, -0.4 + i * 0.12, 0.36, -0.02, [0, 0, Math.PI / 2]); // cooling rings
  // The recoil starter housing on the end, with the handle on its cord. It stands 1.5 cm proud of the engine cover's end: flush, its back face shared a plane
  // with the cover's and the grey and the red flickered.
  cyl(0.11, 0.11, 0.07, 16, red, W / 2 - 0.055, 0.35, -0.02, [0, 0, Math.PI / 2]);
  cyl(0.045, 0.045, 0.012, 12, dark, W / 2 - 0.016, 0.35, -0.02, [0, 0, Math.PI / 2]);
  const cord = new THREE.Group();
  cord.position.set(W / 2 - 0.02, 0.32, -0.02);
  g.add(cord);
  const cordLine = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6), rubber);
  cordLine.rotation.z = Math.PI / 2;
  cordLine.position.x = 0.05;
  cord.add(cordLine);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 10), workshopMaterial('plastic', { colour: '#d8b018', dust: 0.3 }));
  handle.position.set(0.1, 0, 0);
  handle.rotation.x = Math.PI / 2;
  cord.add(handle);
  // The fuel tank on top in the most worn paint, a cap with the fuel's stain soaked round it, and a sight gauge down the front.
  box(0.41, 0.16, 0.34, tankMat, 0.175, 0.62, -0.02, 0.34); // its top in one tile, unseamed; its starter end a centimetre in from the cover's lip's, not in its plane
  cyl(0.04, 0.045, 0.03, 12, dark, 0.28, 0.715, -0.07);
  const stain = own(new THREE.PlaneGeometry(0.2, 0.2), stainMaterial('fuel'), 0.28, 0.7 + 0.001, -0.07, [-Math.PI / 2, 0, 0]);
  stain.castShadow = false;
  cyl(0.012, 0.012, 0.13, 8, steel, 0.34, 0.62, D / 2 - 0.12);
  // The silencer, heat-coloured, under a perforated guard over its top and front, and the stack.
  const ex = GENERATOR_EXHAUST;
  cyl(0.06, 0.06, 0.26, 14, hot, ex.x, 0.62, ex.z, [0, 0, Math.PI / 2]);
  cyl(0.022, 0.022, 0.22, 10, hot, ex.x + 0.1, 0.72, ex.z);
  cyl(0.03, 0.022, 0.025, 10, dark, ex.x + 0.1, 0.835, ex.z);
  const guardR = 0.078;
  const guardLen = 0.18;
  const arc = Math.PI - 0.4; // from a little below the front, over the top, to the back's upper side
  const guard = new THREE.CylinderGeometry(guardR, guardR, guardLen, 20, 1, true, -0.2, arc);
  parts.add(ventedGuardMaterial(), tiledUVs(guard, (arc * guardR) / T, guardLen / T), ex.x - 0.03, 0.62, ex.z, 0, 0, Math.PI / 2);
  for (const dx of [-0.07, 0.04]) parts.rod(steel, [ex.x - 0.03 + dx, 0.62 + 0.058, ex.z], [ex.x - 0.03 + dx, 0.62 + guardR, ex.z], 0.006, 0.006, 6); // its standoffs
  // The panel on the front: a dial for the fuel, two sockets, a switch, a green lamp and the maker's plate.
  const fz = D / 2 - 0.005;
  box(0.34, 0.2, 0.02, panelMat, -0.25, 0.2, fz);
  const face = own(new THREE.PlaneGeometry(0.1, 0.066), new THREE.MeshBasicMaterial({ map: dialTexture() }), -0.335, 0.235, fz + 0.011);
  face.castShadow = false;
  const pivot = new THREE.Group();
  pivot.position.set(-0.335, 0.235 - 0.026, fz + 0.013);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.04, 0.002), new THREE.MeshBasicMaterial({ color: 0xb52418 }));
  needle.position.y = 0.02;
  pivot.add(needle);
  g.add(pivot);
  const lamp = own(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x22ff44, emissiveIntensity: 0, roughness: 0.3 }), -0.2, 0.235, fz + 0.012, [Math.PI / 2, 0, 0]);
  for (const sx of [-0.2, -0.12]) { // two 230 V sockets, a round steel surround and the black face with its three pins' holes
    cyl(0.03, 0.03, 0.025, 14, steel, sx, 0.15, fz + 0.012, [Math.PI / 2, 0, 0]);
    cyl(0.02, 0.02, 0.02, 12, black, sx, 0.15, fz + 0.02, [Math.PI / 2, 0, 0]);
    for (const [px, py] of [[0, 0.008], [-0.007, -0.005], [0.007, -0.005]]) cyl(0.0025, 0.0025, 0.002, 6, dark, sx + px, 0.15 + py, fz + 0.0305, [Math.PI / 2, 0, 0]);
  }
  const toggle = buildToggle({ mats: { chrome: steel } });
  toggle.position.set(-0.3, 0.14, fz + 0.01);
  g.add(toggle);
  const lever = toggle.getObjectByName('toggleLever');
  const plate = decalMesh('chassis', { maker: 'tamura', seed: 28, year: 2011, model: 'GN 2800' }, { width: 0.075, roughness: 0.5, name: 'generatorPlate' });
  plate.position.set(-0.125, 0.248, fz + 0.0105);
  g.add(plate);
  const fixed = parts.build();
  fixed.name = 'generatorBody';
  g.add(fixed);

  /** `level` 0..1 on the dial; `running` for the lamp and the shake; `pull` 0..1 of the cord out; `time` for the shake. */
  const set = ({ level = 0, running = false, pull = 0, time = 0 }: GeneratorLook): void => {
    pivot.rotation.z = -(-1 + Math.max(0, Math.min(1, level)) * 2);
    lamp.material.emissiveIntensity = running ? 1.6 : 0;
    if (lever) lever.rotation.x = running ? -0.35 : 0.35;
    cord.scale.x = 1 + pull * 2.4;
    g.rotation.z = running ? Math.sin(time * 52) * 0.0035 : 0;
    g.rotation.x = running ? Math.sin(time * 41 + 1) * 0.0025 : 0;
  };
  set({});
  cutOutShadows(g); // the vented guard's
  return { group: g, set };
}
