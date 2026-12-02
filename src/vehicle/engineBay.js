import * as THREE from 'three';
import { loftGeometry, mergeStatic } from './quadGeometry.js';
import { cableGeometry, hoseGeometry } from './detail/cables.js';
import { boltsMesh, boltRow } from './detail/fixings.js';
import { buildBonnetCatch } from './detail/fittings.js';
import { rounded, merge, mesh, keepGroup } from './detail/parts.js';
import { paintSurface } from './detail/paintSurface.js';

// The Tor's and the Crag's bonnet on its hinges at the scuttle, its stay, and the engine bay under it (#920). The bonnet is a group
// turning about the hinges' line (poseBonnet lifts it from bonnet.js's `lift`); the bay is a group of its own, drawn only while the
// bonnet is off it. Built from the detail kit (hoses, cables, fixings, the catch) in the body's frame, +z forward and +x on the left.
//
// The Tor's bay is a Series petrol four's: the block and head in the middle with a painted rocker cover, the distributor on the left
// with its leads to the plugs and the coil on the wing, the carburettor on the right fed from the air cleaner's drum, the radiator at
// the front with its cap. The Crag's is a 200 diesel's: a black rocker cover, the four injectors along the left with their pipes to the
// pump, the intercooler on the left, the long air cleaner on the right and the expansion tank by the radiator. Both have the dipstick's
// loop, the oil filler cap, the battery in its tray on the left behind the headlamp, hoses and a loom along each inner wing. The rust and
// the oil are in the textures (detail/paintSurface.js 'engine' and 'steel'), not in a brown material.

// Metalness under 0.3 on the big parts, so the wear layer grimes the bay rather than rusting it through (effects/wearLayer.js wearKind): the
// little rust there is comes in the textures.
const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
let bay = null;
function bayMats() {
  bay ??= {
    block: std(0x2c332c, 0.75, 0.2, { map: paintSurface('engine') }), // engine paint gone dull with heat, oil running down it (the texture)
    tdiBlock: std(0x23272a, 0.7, 0.2, { map: paintSurface('engine') }),
    rocker: std(0x8a9089, 0.45, 0.25, { map: paintSurface('engine') }), // the Series' rocker cover: silver-grey paint, weeping oil at its gasket
    rockerTdi: std(0x141516, 0.5, 0.2, { map: paintSurface('engine') }), // the 200's: black
    alloy: std(0xa9aca8, 0.38, 0.28, { map: paintSurface('steel') }),
    tank: std(0x3a3c3a, 0.6, 0.3, { map: paintSurface('steel') }), // the radiator's tanks and the battery tray: painted steel, scratched and flecked with rust
    steel: std(0x585b5c, 0.5, 0.4),
    rubber: std(0x121212, 0.9),
    plastic: std(0x1b1c1d, 0.7),
    cream: std(0xd9d2b8, 0.5, 0, { transparent: true, opacity: 0.88 }), // the expansion tank: old translucent plastic gone yellow
    core: std(0x1a1b1a, 0.8, 0.2), // the radiator's core
    fin: std(0x3a3d3b, 0.7, 0.25),
    battery: std(0x161718, 0.6),
    red: std(0x8c1a14, 0.5),
    lead: std(0x1d1a17, 0.6), // the HT leads
    bakelite: std(0x2a1710, 0.4), // the distributor's cap
    yellow: std(0xc89a1c, 0.45), // the 200's dipstick loop
  };
  return bay;
}

/** Box-projected UVs (the kit's rounded boxes have none), a quarter-metre to the texture's tile, so a textured part takes its rust and oil from the texture. */
function boxUv(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * 4;
    uv[i * 2 + 1] = v * 4;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** The bay's materials: a model lists them in its `cleanMaterials`, so the road's mud never reaches under the bonnet (effects/mudCoat.js). */
export function bayMaterials() {
  return Object.values(bayMats());
}

/** Each vehicle's bay: the wings' faces (where the front starts), the inner wings, the bulkhead's face, the grille's back, the bonnet's hinge line and how far it lifts. */
export const BAY = {
  tor: { face: 1.66, inner: 0.36, wingTop: 1.12, bulkhead: 0.48, front: 1.57, hinge: { y: 1.2, z: 0.68 }, open: 1.12, engine: 'petrol' },
  crag: { face: 1.72, inner: 0.4, wingTop: 1.06, bulkhead: 0.63, front: 1.67, hinge: { y: 1.19, z: 0.62 }, open: 1.22, engine: 'tdi' },
};

/**
 * The bonnet as a group pivoting on its hinges: `stations`/`exponent` the loft it is made of (in the body's frame), `paint` its colour,
 * `extras(group)` adds what rides on it (the Tor's spare wheel) in the body's frame. The group's own origin is the hinge line, so a turn
 * about x lifts it. Returns the group (named 'bonnet').
 */
export function buildBonnet(root, kind, { stations, exponent, paint, extras = null }) {
  const b = BAY[kind];
  const m = bayMats();
  const g = keepGroup('bonnet');
  g.position.set(0, b.hinge.y, b.hinge.z);
  g.userData.openAngle = b.open;
  g.userData.mudRest = [0, b.hinge.y, b.hinge.z]; // the dirt on it lifts with it (effects/mudCoat.js)
  root.add(g);
  const inner = new THREE.Group(); // in the body's frame, so the pieces are placed as they always were
  inner.position.set(0, -b.hinge.y, -b.hinge.z);
  g.add(inner);
  mesh(loftGeometry(stations, { exponent }), paint, inner, 'bonnetSkin');
  // The underside is the skin's own: bare painted metal, no lining. Its stiffening frame round the edge and the cross braces are a shade
  // darker (no sun on them), each a few millimetres into the skin.
  const under = std(new THREE.Color(paint.color).multiplyScalar(0.78).getHex(), 0.6, 0.2, { side: THREE.DoubleSide, map: paintSurface('paint') });
  const z0 = stations[0].z + 0.06;
  const z1 = stations[stations.length - 1].z - 0.05;
  const y = Math.min(...stations.map((s) => s.y0)) + 0.004;
  const hw = Math.min(...stations.map((s) => s.w)) / 2 - 0.09;
  const ribs = []; // plain boxes: they are seen only with it up, and every passing Tor carries them
  for (const s of [-1, 1]) ribs.push(new THREE.BoxGeometry(0.04, 0.025, z1 - z0).translate(s * hw, y - 0.012, (z0 + z1) / 2)); // the side rails
  for (const z of [z0, (z0 + z1) / 2, z1]) ribs.push(new THREE.BoxGeometry(hw * 2 + 0.04, 0.025, 0.04).translate(0, y - 0.012, z)); // the cross members
  mesh(merge(ribs), under, inner, 'bonnetFrame');
  // Two catches on the front edge, the over-centre kind, their keepers on the grille panel below (fixed to the body, not the bonnet).
  const front = stations[stations.length - 1];
  for (const s of [-1, 1]) {
    const c = buildBonnetCatch({ mats: { steel: m.steel } });
    c.position.set(s * 0.24, (front.y0 + front.y1) / 2 + 0.01, front.z + 0.002);
    inner.add(c);
    mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), m.steel, root).position.set(s * 0.24, front.y0 - 0.012, front.z - 0.02); // the keeper, on the panel's top
  }
  mesh(merge(boltRow([-0.3, y - 0.024, z0], [0.3, y - 0.024, z0], 2).map(([bx, by, bz]) => new THREE.CylinderGeometry(0.008, 0.008, 0.01, 6).translate(bx, by, bz))), m.steel, inner); // the hinges' bolts through the frame
  extras?.(inner);
  mergeStatic(g);
  addStay(root, kind);
  return g;
}

/** The thin steel stay: pinned on a clip at the top of the left inner wing, lying along it when the bonnet is shut, up into the bonnet's underside when it's open. */
function addStay(root, kind) {
  const b = BAY[kind];
  const m = bayMats();
  const clip = new THREE.Vector3(b.inner - 0.03, b.wingTop - 0.03, b.hinge.z + 0.18);
  const top = stayTop(kind); // where it goes into the bonnet's underside, in the bonnet's own frame
  const up = new THREE.Vector3(...top).applyAxisAngle(new THREE.Vector3(1, 0, 0), -b.open).add(new THREE.Vector3(0, b.hinge.y, b.hinge.z));
  const len = up.distanceTo(clip);
  const stay = keepGroup('bonnetStay');
  stay.visible = false; // folded away under the bonnet until it lifts (poseBonnet), so a parked or passing one costs nothing for it
  stay.position.copy(clip);
  stay.userData.mudRest = clip.toArray(); // its dirt swings up with it
  stay.userData.len = len;
  stay.userData.top = top;
  stay.userData.clip = clip.toArray();
  mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 6).rotateX(Math.PI / 2).translate(0, 0, len / 2), m.steel, stay, 'stayRod');
  mesh(new THREE.TorusGeometry(0.012, 0.004, 5, 10).rotateY(Math.PI / 2), m.steel, stay, 'stayEye');
  mesh(new THREE.TorusGeometry(0.01, 0.003, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(0, 0.01, len), m.steel, stay, 'stayHook');
  root.add(stay);
  mesh(rounded(0.03, 0.04, 0.05, 0.005), m.steel, root).position.set(clip.x + 0.012, clip.y - 0.01, clip.z); // the clip on the wing
}

function stayTop(kind) {
  const b = BAY[kind];
  return [b.inner - 0.06, -0.12, 0.5];
}

/** Lifts the bonnet, 0 (shut) to 1 (up on its stay), swings the stay up into it, and shows the bay only while it is off. */
export function poseBonnet(model, lift) {
  const g = model.getObjectByName('bonnet');
  if (!g?.userData.openAngle) return;
  const angle = g.userData.openAngle * lift;
  g.rotation.x = -angle;
  const bay = model.getObjectByName('engineBay');
  if (bay) bay.visible = lift > 0.001;
  const stay = model.getObjectByName('bonnetStay');
  if (!stay) return;
  stay.visible = lift > 0.001;
  // It lies along the wing until the bonnet is most of the way up, then is swung up and hooked into it.
  const t = THREE.MathUtils.smoothstep(lift, 0.6, 1);
  const top = new THREE.Vector3(...stay.userData.top).applyAxisAngle(new THREE.Vector3(1, 0, 0), -angle).add(g.position);
  const toTop = top.sub(stay.position).normalize();
  const along = new THREE.Vector3(0, 0, 1);
  stay.quaternion.setFromUnitVectors(along, along.clone().lerp(toTop, t).normalize());
}

/** The engine bay for `kind` ('tor' or 'crag'), into `root`, as one group (named 'engineBay') hidden while the bonnet is shut. */
export function buildEngineBay(root, kind) {
  const b = BAY[kind];
  const m = bayMats();
  const tdi = b.engine === 'tdi';
  const g = keepGroup('engineBay');
  g.visible = false;
  root.add(g);
  const box = (w, h, d, r, mat, x, y, z) => mesh(mat.map ? boxUv(rounded(w, h, d, r)) : rounded(w, h, d, r), mat, g).position.set(x, y, z);
  const cyl = (r, h, mat, x, y, z, rot = null, seg = 14) => {
    const geo = new THREE.CylinderGeometry(r, r, h, seg);
    if (rot === 'x') geo.rotateZ(Math.PI / 2);
    if (rot === 'z') geo.rotateX(Math.PI / 2);
    return mesh(geo.translate(x, y, z), mat, g);
  };
  const hose = (pts, r, opts = {}) => {
    const { hose: h, clamps } = hoseGeometry(pts, r, opts);
    mesh(h, m.rubber, g);
    if (clamps) mesh(clamps, m.steel, g);
  };

  // The engine: block, head and rocker cover down the middle, the sump under, the timing cover and the fan at the front.
  const z0 = b.bulkhead + 0.1;
  const len = tdi ? 0.62 : 0.58;
  const zc = z0 + len / 2;
  const top = b.wingTop - (tdi ? 0.08 : 0.09); // the rocker cover's top, under the bonnet's underside
  const yRock = top - 0.04;
  const yHead = yRock - 0.075;
  const yBlock = yHead - 0.16;
  box(0.3, 0.26, len, 0.02, tdi ? m.tdiBlock : m.block, 0, yBlock, zc); // the block
  for (let i = 0; i < 4; i++) box(0.32, 0.03, 0.04, 0.008, tdi ? m.tdiBlock : m.block, 0, yBlock - 0.02, z0 + 0.08 + i * (len - 0.16) / 3); // its webs, where the mains are
  box(0.26, 0.12, len - 0.04, 0.015, m.steel, 0, yBlock - 0.18, zc); // the sump
  box(0.27, 0.08, len - 0.02, 0.012, tdi ? m.tdiBlock : m.block, 0, yHead, zc); // the head
  box(0.22, 0.06, len - 0.1, 0.025, tdi ? m.rockerTdi : m.rocker, 0, yRock, zc - 0.01); // the rocker cover
  g.add(boltsMesh(boltRow([0.09, yRock + 0.03, zc - len / 2 + 0.1], [0.09, yRock + 0.03, zc + len / 2 - 0.12], 3).concat(boltRow([-0.09, yRock + 0.03, zc - len / 2 + 0.1], [-0.09, yRock + 0.03, zc + len / 2 - 0.12], 3)), [0, 1, 0], m.steel, { size: 0.008, name: '' })); // the rocker cover's bolts
  cyl(0.03, 0.03, m.plastic, 0, yRock + 0.04, zc + len / 2 - 0.12); // the oil filler cap, on the rocker cover
  box(0.24, 0.22, 0.05, 0.02, tdi ? m.tdiBlock : m.block, 0, yBlock + 0.02, z0 + len + 0.02); // the timing cover
  const fanZ = z0 + len + 0.1;
  cyl(0.035, 0.06, m.steel, 0, yBlock + 0.03, fanZ, 'z'); // the fan's hub
  const blades = [];
  for (let i = 0; i < 4; i++) blades.push(new THREE.BoxGeometry(0.05, 0.15, 0.008).translate(0, 0.09, 0).rotateZ((i * Math.PI) / 2 + 0.4).translate(0, yBlock + 0.03, fanZ + 0.02));
  mesh(merge(blades), m.plastic, g); // and blades
  // The dipstick's loop handle, on the right of the block, out of its tube.
  const dip = [-0.17, yBlock + 0.08, zc + 0.12];
  mesh(cableGeometry([dip, [-0.18, top - 0.02, zc + 0.14]], 0.007, { sag: 0 }), m.steel, g);
  mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 14).rotateY(Math.PI / 2).translate(-0.18, top + 0.002, zc + 0.14), tdi ? m.yellow : m.steel, g, 'dipstickLoop');

  // The radiator at the front: its core with fins, the top tank and its cap, the cowl round the fan.
  const rz = b.front - 0.1;
  const rw = 0.46;
  const rTop = b.wingTop - 0.05; // its top tank level with the wings' tops, the cap where you can get a hand to it
  const rBot = rTop - 0.4;
  box(rw, rTop - rBot, 0.06, 0.008, m.core, 0, (rTop + rBot) / 2, rz);
  const fins = [];
  for (let i = 0; i < 14; i++) fins.push(new THREE.BoxGeometry(0.006, rTop - rBot - 0.06, 0.072).translate(-rw / 2 + 0.03 + i * (rw - 0.06) / 13, (rTop + rBot) / 2, rz));
  mesh(merge(fins), m.fin, g);
  box(rw + 0.02, 0.05, 0.08, 0.01, m.tank, 0, rTop + 0.02, rz); // the top tank
  cyl(0.025, 0.02, m.alloy, 0.12, rTop + 0.055, rz, null, 16); // the radiator's cap
  cyl(0.03, 0.005, m.alloy, 0.12, rTop + 0.066, rz, null, 16);
  box(rw + 0.02, 0.05, 0.08, 0.01, m.tank, 0, rBot - 0.02, rz); // the bottom tank
  box(rw - 0.06, rTop - rBot - 0.04, 0.012, 0.004, m.plastic, 0, (rTop + rBot) / 2, rz - 0.05); // the cowl's back plate
  // The hoses: the top hose from the thermostat at the head's front to the top tank, the bottom one from the water pump, and the heater's back to the bulkhead.
  hose([[0, yHead + 0.02, z0 + len - 0.02], [0.04, yHead + 0.04, (z0 + len + rz) / 2], [-0.08, rTop + 0.01, rz - 0.05]], 0.022, { ribbed: tdi });
  hose([[0.06, yBlock - 0.05, z0 + len + 0.04], [0.14, rBot - 0.02, (z0 + len + rz) / 2], [0.16, rBot - 0.02, rz - 0.05]], 0.022);
  hose([[0.15, yHead - 0.02, z0 + 0.12], [0.25, yHead - 0.04, z0 + 0.02], [0.24, yHead - 0.08, b.bulkhead + 0.005]], 0.012);
  hose([[0.15, yBlock + 0.05, z0 + 0.2], [0.28, yBlock + 0.02, z0 + 0.05], [0.28, yBlock - 0.02, b.bulkhead + 0.005]], 0.012);

  // The battery in its tray on the left, behind the headlamp: the tray on the inner wing, rusty, the battery, its clamp and terminals.
  const bx = b.inner - 0.11;
  const bz = rz - 0.2;
  const by = b.wingTop - 0.34;
  box(0.2, 0.03, 0.27, 0.006, m.tank, bx, by - 0.01, bz);
  box(0.18, 0.18, 0.24, 0.01, m.battery, bx, by + 0.095, bz);
  box(0.03, 0.012, 0.26, 0.004, m.steel, bx, by + 0.19, bz); // the clamp bar across its top
  cyl(0.011, 0.025, m.red, bx - 0.05, by + 0.2, bz + 0.08, null, 10); // the terminals: positive with its red cover
  cyl(0.01, 0.022, m.steel, bx - 0.05, by + 0.2, bz - 0.08, null, 10);
  mesh(cableGeometry([[bx - 0.05, by + 0.21, bz + 0.08], [bx - 0.12, by + 0.16, bz + 0.02], [0.13, yBlock - 0.02, z0 + len - 0.1]], 0.009), m.red, g); // to the starter
  mesh(cableGeometry([[bx - 0.05, by + 0.21, bz - 0.08], [bx - 0.04, by + 0.05, bz - 0.15], [bx + 0.06, by - 0.1, bz - 0.2]], 0.009), m.plastic, g); // the earth strap to the chassis

  // The wiring loom along each inner wing, clipped at four points, and the clips.
  for (const s of [-1, 1]) {
    const x = s * (b.inner - 0.025);
    const y = b.wingTop - 0.08;
    const pts = [[x, y, b.bulkhead + 0.01], [x, y - 0.01, b.bulkhead + 0.3], [x, y, b.bulkhead + 0.6], [x, y - 0.03, rz - 0.08], [s * 0.2, rTop - 0.05, rz - 0.06]];
    mesh(cableGeometry(pts, 0.008, { sag: 0.02 }), m.plastic, g);
    for (const p of pts.slice(1, 4)) box(0.012, 0.02, 0.02, 0.003, m.steel, x + s * 0.008, p[1], p[2]);
  }

  if (tdi) tdiParts();
  else petrolParts();

  // The Series four: the distributor on the left with its cap and four leads to the plugs along the head, the coil on the wing, the
  // carburettor on the right and the air cleaner's drum on the right inner wing, its hose to the carb.
  function petrolParts() {
    const dx = 0.19;
    const dz = zc + 0.05;
    cyl(0.028, 0.12, m.block, dx, yBlock + 0.02, dz, null, 12); // the distributor's body
    cyl(0.04, 0.04, m.bakelite, dx, yBlock + 0.1, dz, null, 14); // its cap
    cyl(0.012, 0.03, m.bakelite, dx, yBlock + 0.13, dz, null, 8); // the king lead's tower
    for (let i = 0; i < 4; i++) {
      const pz = z0 + 0.08 + i * (len - 0.16) / 3;
      cyl(0.009, 0.04, m.alloy, 0.125, yHead + 0.02, pz, 'x', 8); // the plug, in the head's side
      const a = (i / 4) * Math.PI * 2;
      mesh(cableGeometry([[dx + Math.cos(a) * 0.028, yBlock + 0.115, dz + Math.sin(a) * 0.028], [0.2, yHead + 0.06, (pz + dz) / 2], [0.15, yHead + 0.02, pz]], 0.005, { sag: 0.03 }), m.lead, g);
    }
    cyl(0.03, 0.12, m.steel, b.inner - 0.06, b.wingTop - 0.15, b.bulkhead + 0.12, null, 12); // the coil, bracketed to the wing
    mesh(cableGeometry([[b.inner - 0.06, b.wingTop - 0.085, b.bulkhead + 0.12], [0.25, yHead + 0.08, (b.bulkhead + 0.12 + dz) / 2], [dx, yBlock + 0.145, dz]], 0.005, { sag: 0.04 }), m.lead, g); // the king lead
    box(0.08, 0.1, 0.09, 0.01, m.alloy, -0.19, yBlock + 0.1, zc - 0.02); // the carburettor
    cyl(0.03, 0.04, m.alloy, -0.19, yBlock + 0.17, zc - 0.02, null, 12); // its float chamber's top
    const ax = -(b.inner - 0.11);
    cyl(0.09, 0.3, m.plastic, ax, b.wingTop - 0.2, rz - 0.3, 'z', 18); // the air cleaner's drum, lying along the right wing
    cyl(0.094, 0.02, m.steel, ax, b.wingTop - 0.2, rz - 0.15, 'z', 18); // its band
    cyl(0.094, 0.02, m.steel, ax, b.wingTop - 0.2, rz - 0.45, 'z', 18);
    hose([[ax, b.wingTop - 0.2, rz - 0.46], [ax + 0.05, yBlock + 0.2, zc + 0.04], [-0.19, yBlock + 0.2, zc - 0.02]], 0.03, { ribbed: true });
  }

  // The 200 diesel: four injectors along the left of the head with their pipes down to the pump, the intercooler on the left, the turbo
  // and its pipe, the long air cleaner on the right, the expansion tank by the radiator.
  function tdiParts() {
    const pumpZ = zc + 0.1;
    box(0.08, 0.1, 0.16, 0.012, m.alloy, 0.2, yBlock + 0.02, pumpZ); // the injection pump
    for (let i = 0; i < 4; i++) {
      const pz = z0 + 0.08 + i * (len - 0.16) / 3;
      cyl(0.012, 0.07, m.steel, 0.1, yHead + 0.06, pz, null, 8); // the injector
      cyl(0.016, 0.015, m.steel, 0.1, yHead + 0.09, pz, null, 6); // its nut
      mesh(cableGeometry([[0.1, yHead + 0.1, pz], [0.15, yHead + 0.08, pz + 0.01], [0.2, yBlock + 0.08, pumpZ - 0.06 + i * 0.04]], 0.004, { sag: 0.01 }), m.steel, g); // its pipe
    }
    box(0.3, 0.04, 0.03, 0.006, m.alloy, 0.04, yHead + 0.05, zc - 0.3); // the inlet manifold's end
    const ix = b.inner - 0.09;
    const iz = b.bulkhead + 0.25;
    box(0.12, 0.2, 0.3, 0.012, m.alloy, ix, b.wingTop - 0.2, iz); // the intercooler, on the left
    const fins = [];
    for (let i = 0; i < 12; i++) fins.push(new THREE.BoxGeometry(0.124, 0.004, 0.27).translate(ix, b.wingTop - 0.29 + i * 0.016, iz)); // its fins, standing proud of the core's sides
    mesh(merge(fins), m.fin, g);
    hose([[ix - 0.06, b.wingTop - 0.22, iz + 0.13], [0.13, yHead + 0.1, zc], [0.04, yHead + 0.07, zc - 0.27]], 0.03); // the intercooler to the manifold
    cyl(0.06, 0.08, m.steel, -0.2, yBlock + 0.12, zc - 0.12, 'x', 14); // the turbo, on the right
    hose([[-0.2, yBlock + 0.17, zc - 0.12], [-0.05, yHead + 0.13, z0 - 0.02], [ix - 0.04, b.wingTop - 0.12, iz - 0.13]], 0.026); // and its pipe round to the intercooler
    const ax = -(b.inner - 0.1);
    cyl(0.085, 0.42, m.plastic, ax, b.wingTop - 0.2, b.bulkhead + 0.4, 'z', 18); // the air cleaner, long along the right wing
    cyl(0.088, 0.02, m.steel, ax, b.wingTop - 0.2, b.bulkhead + 0.22, 'z', 18);
    hose([[ax, b.wingTop - 0.22, b.bulkhead + 0.18], [-0.24, yBlock + 0.16, zc - 0.2], [-0.2, yBlock + 0.14, zc - 0.16]], 0.035, { ribbed: true });
    const ex = -(b.inner - 0.1);
    const ez = rz - 0.17;
    box(0.13, 0.15, 0.15, 0.02, m.cream, ex, b.wingTop - 0.2, ez); // the expansion tank
    cyl(0.026, 0.03, m.plastic, ex, b.wingTop - 0.11, ez, null, 14); // its cap
    box(0.132, 0.004, 0.152, 0.001, m.plastic, ex, b.wingTop - 0.2, ez); // the moulded line round it at the level mark
    hose([[ex + 0.02, b.wingTop - 0.27, ez + 0.07], [-0.12, rTop - 0.02, rz - 0.06]], 0.01);
  }

  mergeStatic(g);
  return g; // its wear comes from its own edges and nooks, a little rust and grime where they meet (the wear layer), and no road mud (bayMaterials)
}
