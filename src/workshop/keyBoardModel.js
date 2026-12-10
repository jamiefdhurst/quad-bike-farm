import * as THREE from 'three';
import { boardFont } from '../world/boardFont.js';

// The key board by the barn doors (#210): an offcut of ply screwed to the wall, a row of brass cup hooks with each vehicle's name in marker
// under it (some crossed out and written again), each key on its own ring with a fob (a plastic tag, a bottle opener, a loop of baler
// twine), and the spares on a hook of their own at the end under a tie-on paper label. Grimy round the hooks where hands have been.
// Origin on the floor under the middle of the board, its back against the wall, facing +z. `setKeys` shows which keys are hanging, so a
// key that is out leaves its hook empty.

export const HOOK_GAP = 0.14; // metres between hooks along a row: room for a name in marker under each
export const HOOKS_PER_ROW = 8;
const ROW_GAP = 0.22; // metres between rows: the key hanging, then its name under it
const SPARES_WIDTH = 0.24; // the end of the board kept for the spares hook
const BOARD_Y = 1.5; // the middle of the board above the floor: eye height for whoever comes in at the doors
const PLY = 0.018;
const PX = 500; // texture pixels a metre

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const BRASS = mat(0xb4914a, { roughness: 0.4, metalness: 0.7 });
const STEEL = mat(0xb9bcbe, { roughness: 0.35, metalness: 0.8 });
const RUBBER = mat(0x1d1d1f, { roughness: 0.7 });
const SCREW = mat(0x8a8a86, { roughness: 0.4, metalness: 0.7 });
const TWINE = mat(0xe8741c, { roughness: 0.9 });
const PAPER = mat(0xd8c9a0, { roughness: 0.95 });
const STRING = mat(0xcfc3a6, { roughness: 0.95 });
const TAG_COLOURS = [0xc8302c, 0xe0b21f, 0x2a64b4, 0x3c8a3a, 0xe8e4da];
const FOBS = ['tag', 'opener', 'twine'];

/** How the hooks lie: `count` hooks in rows of up to HOOKS_PER_ROW, and the board's size round them. */
export function keyBoardLayout(count) {
  const n = Math.max(1, count);
  const rows = Math.ceil(n / HOOKS_PER_ROW);
  const cols = Math.ceil(n / rows); // the rows as even as they can be
  const width = cols * HOOK_GAP + SPARES_WIDTH + 0.06;
  const height = rows * ROW_GAP + 0.07; // with room under the last row's names
  const left = -width / 2 + 0.03 + HOOK_GAP / 2;
  const top = height / 2 - 0.035;
  const hooks = Array.from({ length: n }, (_, i) => ({ x: left + (i % cols) * HOOK_GAP, y: top - Math.floor(i / cols) * ROW_GAP }));
  const spares = { x: width / 2 - SPARES_WIDTH / 2 - 0.02, y: top };
  return { cols, rows, width, height, hooks, spares };
}

/** The fob each hook's key has, dealt from its place on the board so it never changes between games. */
export const fobFor = (i) => FOBS[(i * 7 + 2) % FOBS.length];

/** The board's face: ply with its grain and plies at the edge, marker labels under each hook, the spares written on, and grime where hands go. */
function boardTexture(names, layout, random) {
  const w = Math.round(layout.width * PX);
  const h = Math.round(layout.height * PX);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4a173';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,236,200' : '70,45,20'},${0.04 + random() * 0.08})`;
    ctx.fillRect(0, random() * h, w, 1 + random() * 2); // the face veneer's grain, along the board
  }
  for (let i = 0; i < 3; i++) {
    const x = random() * w;
    const y = random() * h;
    ctx.fillStyle = 'rgba(90,58,26,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + random() * 5, 2.5 + random() * 2, 0, 0, Math.PI * 2); // a patched knot
    ctx.fill();
  }
  const at = (x, y) => [(x + layout.width / 2) * PX, (layout.height / 2 - y) * PX];
  // Grime and fingerprints round each hook, darkest just below where the key is lifted off.
  const smudge = (cx, cy, n) => {
    for (let i = 0; i < n; i++) {
      const r = 6 + random() * 14;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(40,30,20,${0.18 + random() * 0.15})`);
      g.addColorStop(1, 'rgba(40,30,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      cx += (random() - 0.5) * 18;
      cy += random() * 10;
    }
    for (let i = 0; i < 2; i++) {
      const fx = cx + (random() - 0.5) * 30;
      const fy = cy + (random() - 0.3) * 20;
      ctx.strokeStyle = 'rgba(35,25,15,0.14)';
      ctx.lineWidth = 0.8;
      for (let r = 1.2; r < 5.5; r += 1.1) {
        ctx.beginPath();
        ctx.ellipse(fx, fy, r * 0.75, r, random() - 0.5, 0, Math.PI * 2); // the whorls of a greasy thumb
        ctx.stroke();
      }
    }
  };
  const marker = (lines, x, y, px, colour = '#1b1b22') => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((random() - 0.5) * 0.1);
    ctx.font = boardFont('board', px, 'bold');
    ctx.fillStyle = colour;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((t, i) => ctx.fillText(t, 0, (i - (lines.length - 1) / 2) * px * 1.05));
    ctx.restore();
  };
  // The name on one line as large as fits, or else on two, half its words each.
  const fit = (text, room, most = 28) => {
    const wide = (lines, px) => {
      ctx.font = boardFont('board', px, 'bold');
      return Math.max(...lines.map((t) => ctx.measureText(t).width));
    };
    const words = text.split(' ');
    const half = Math.ceil(words.length / 2);
    const split = words.length > 1 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [text];
    for (let px = most; px >= 18; px -= 1) if (wide([text], px) <= room) return { lines: [text], px };
    for (let px = most - 4; px >= 12; px -= 1) if (wide(split, px) <= room) return { lines: split, px };
    return { lines: split, px: 12 };
  };
  const room = HOOK_GAP * PX - 10;
  layout.hooks.forEach((hk, i) => {
    const [x, y] = at(hk.x, hk.y);
    smudge(x, y + 4, 4);
    const name = names[i] ?? '';
    if (!name) return;
    const ly = y + 0.165 * PX; // under where the key and its fob hang
    if (i % 4 === 1) {
      // Crossed out and written again: the old name small with a line through it, the new one below.
      const old = ['Old red', 'Blue one', 'Spare', 'Loaner', 'Grey one'][i % 5];
      const o = fit(old, room, 18);
      marker(o.lines, x, ly - 16, o.px, '#2a2a33');
      ctx.strokeStyle = '#1b1b22';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 30, ly - 15 + (random() - 0.5) * 4);
      ctx.lineTo(x + 30, ly - 17 + (random() - 0.5) * 4);
      ctx.stroke();
      const n = fit(name, room, 22);
      marker(n.lines, x, ly + 8 + (n.lines.length - 1) * 8, n.px);
    } else {
      const n = fit(name, room);
      marker(n.lines, x, ly, n.px);
    }
  });
  const [sx, sy] = at(layout.spares.x, layout.spares.y);
  smudge(sx, sy + 4, 6);
  marker(['SPARES'], sx, sy + 0.165 * PX, 28, '#7a1b16');
  // The plies show at the ends where it was sawn, and the edges are dark from handling.
  ctx.fillStyle = 'rgba(60,40,20,0.35)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);
  ctx.fillRect(0, 0, 3, h);
  ctx.fillRect(w - 3, 0, 3, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A brass cup hook screwed into the board: a short shank out from the face and a cup turned up at its end. */
function cupHook(scale = 1) {
  const g = new THREE.Group();
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0022 * scale, 0.0022 * scale, 0.02 * scale, 6), BRASS);
  shank.name = 'key-shank';
  shank.rotation.x = Math.PI / 2;
  shank.position.z = 0.01 * scale;
  g.add(shank);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0045 * scale, 0.0045 * scale, 0.002, 8), BRASS);
  collar.name = 'key-collar';
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.003;
  g.add(collar);
  const cup = new THREE.Mesh(new THREE.TorusGeometry(0.008 * scale, 0.0022 * scale, 5, 10, Math.PI), BRASS);
  cup.name = 'key-cup';
  cup.rotation.set(0, Math.PI / 2, Math.PI); // the half ring in the plane out from the board, its open side up
  cup.position.set(0, 0, 0.02 * scale + 0.008 * scale - 0.002);
  g.add(cup);
  return g;
}

/** A key on its split ring with its fob, hanging from a point at the origin (the bottom of a hook's cup), in the board's plane. */
export function buildHungKey(fob, colour = TAG_COLOURS[0], random = Math.random) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0011, 4, 14), STEEL);
  ring.name = 'key-ring';
  ring.position.y = -0.011;
  g.add(ring);
  // The key: a rubber head and a steel blade with its cuts, hanging off the front of the ring.
  const key = new THREE.Group();
  key.position.set(0.003, -0.02, 0.003);
  key.rotation.z = (random() - 0.5) * 0.3;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.005, 10), RUBBER);
  head.name = 'key-head';
  head.rotation.x = Math.PI / 2;
  head.position.y = -0.008;
  key.add(head);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.0018), STEEL);
  blade.name = 'key-blade';
  blade.position.y = -0.032;
  key.add(blade);
  for (let i = 0; i < 3; i++) {
    const cut = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.0035, 0.0012), STEEL); // thinner than the blade, so its faces sit inside the blade's
    cut.name = 'key-cut';
    cut.position.set(0.0035, -0.024 - i * 0.007, 0);
    key.add(cut);
  }
  g.add(key);
  // The fob, off the back of the ring so the key shows in front of it.
  const f = new THREE.Group();
  f.position.set(-0.003, -0.02, -0.002);
  f.rotation.z = (random() - 0.5) * 0.25;
  if (fob === 'tag') {
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.042, 0.003), mat(colour, { roughness: 0.5 }));
    tag.name = 'key-tag';
    tag.position.y = -0.026;
    f.add(tag);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0035, 0.0012, 4, 8), mat(colour, { roughness: 0.5 }));
    eye.name = 'key-eye';
    eye.position.y = -0.003;
    f.add(eye);
  } else if (fob === 'opener') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.002), STEEL);
    body.name = 'key-body';
    body.position.y = -0.03;
    f.add(body);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.002, 4, 10, Math.PI * 1.4), STEEL);
    mouth.name = 'key-mouth';
    mouth.position.set(0, -0.058, 0);
    mouth.rotation.z = -Math.PI * 0.2;
    f.add(mouth);
  } else if (fob === 'twine') {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0016, 4, 16), TWINE);
    loop.name = 'key-loop';
    loop.scale.set(0.35, 1, 1);
    loop.position.y = -0.03;
    f.add(loop);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 4), TWINE);
    knot.name = 'key-knot';
    knot.position.y = -0.059;
    f.add(knot);
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.02, 4), TWINE);
    end.name = 'key-end';
    end.position.set(0.004, -0.069, 0);
    end.rotation.z = 0.4;
    f.add(end);
  }
  if (f.children.length) g.add(f);
  return g;
}

/**
 * The board, with a hook for each of `names` (the vehicles' names, in order) and the spares hook. `userData.setKeys(on, spares)` shows the
 * keys: `on[i]` whether hook i's key is hanging, `spares` how many spares are on their hook.
 */
export function buildKeyBoardModel(names = ['Farm 300', 'Bruin', 'Hornet'], random = Math.random) {
  const layout = keyBoardLayout(names.length);
  const root = new THREE.Group();
  root.name = 'keyBoard';
  const face = boardTexture(names, layout, random);
  const board = new THREE.Mesh(new THREE.BoxGeometry(layout.width, layout.height, PLY), mat(0xffffff, { map: face })); // the sawn edges take the face's dark rim
  board.position.set(0, BOARD_Y, PLY / 2 + 0.002);
  board.castShadow = true;
  root.add(board);
  const front = PLY + 0.002;
  // Four screws through the corners into the wall, their heads a little proud of the ply.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 8), SCREW);
      screw.name = 'key-screw';
      screw.rotation.x = Math.PI / 2;
      screw.position.set(sx * (layout.width / 2 - 0.02), BOARD_Y + sy * (layout.height / 2 - 0.02), front + 0.001);
      root.add(screw);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0012, 0.0006), RUBBER);
      slot.name = 'key-slot';
      slot.position.set(screw.position.x, screw.position.y, front + 0.0022);
      slot.rotation.z = random() * Math.PI;
      root.add(slot);
    }
  }
  const keys = [];
  layout.hooks.forEach((hk, i) => {
    const hook = cupHook();
    hook.position.set(hk.x, BOARD_Y + hk.y, front);
    root.add(hook);
    const key = buildHungKey(fobFor(i), TAG_COLOURS[(i * 3) % TAG_COLOURS.length], random);
    key.position.set(hk.x, BOARD_Y + hk.y - 0.006, front + 0.024);
    key.name = 'hungKey'; // taken off its hook to drive: a live part of the compiled yard (cellCompiler.js LIVE_PARTS)
    root.add(key);
    keys.push(key);
  });
  // The spares: a bigger hook with a bunch on one ring, and a manila tag tied on with string.
  const sp = layout.spares;
  const big = cupHook(1.6);
  big.position.set(sp.x, BOARD_Y + sp.y, front);
  root.add(big);
  const bunch = new THREE.Group();
  bunch.position.set(sp.x, BOARD_Y + sp.y - 0.01, front + 0.036);
  const bigRing = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0015, 4, 16), STEEL);
  bigRing.name = 'key-bigRing';
  bigRing.position.y = -0.02;
  bunch.add(bigRing);
  const spareKeys = [];
  const most = Math.min(6, names.length);
  for (let i = 0; i < most; i++) {
    const k = buildHungKey(i % 3 === 0 ? 'tag' : 'none', TAG_COLOURS[(i + 1) % TAG_COLOURS.length], random);
    k.position.set((i - (most - 1) / 2) * 0.004, -0.032, i * 0.0013); // each a little in front of the last, as they lie on the ring
    k.rotation.z = (i - (most - 1) / 2) * 0.32; // fanned out round the ring, so each one shows
    bunch.add(k);
    spareKeys.push(k);
  }
  bunch.name = 'hungKey'; // the spares come and go too
  root.add(bunch);
  const label = new THREE.Group();
  label.position.set(sp.x + 0.07, BOARD_Y + sp.y - 0.02, front + 0.003); // tied to the ring, hanging clear of the bunch to its right
  label.rotation.z = 0.15;
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.0008), mat(0xffffff, { map: tagTexture(), roughness: 0.95 }));
  card.name = 'key-card';
  card.position.y = -0.035;
  label.add(card);
  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.004, 0.0012, 4, 8), PAPER);
  eyelet.name = 'key-eyelet';
  eyelet.position.set(0, -0.006, 0.0006);
  label.add(eyelet);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.05, 4), STRING);
  string.name = 'key-string';
  string.position.set(-0.03, 0.0, 0.0012);
  string.rotation.z = 1.35;
  label.add(string);
  root.add(label);
  root.userData.layout = layout;
  root.userData.setKeys = (on = [], spares = most) => {
    keys.forEach((k, i) => (k.visible = !!on[i]));
    spareKeys.forEach((k, i) => (k.visible = i < spares));
    bunch.visible = spares > 0;
  };
  return root;
}

/** The tie-on label: buff card with a reinforced hole, "SPARE KEYS" and a scrawl of which. */
function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 150;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d6c393';
  ctx.fillRect(0, 0, 96, 150);
  ctx.fillStyle = 'rgba(90,70,30,0.25)';
  ctx.fillRect(0, 0, 96, 4);
  ctx.beginPath();
  ctx.arc(48, 14, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#b8a26a';
  ctx.fill();
  ctx.fillStyle = '#1b1b22';
  ctx.textAlign = 'center';
  ctx.font = boardFont('board', 20, 'bold');
  ctx.fillText('SPARE', 48, 56);
  ctx.fillText('KEYS', 48, 80);
  ctx.font = boardFont('board', 13);
  ctx.fillText('all of them', 48, 108);
  ctx.fillText('PUT BACK!', 48, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
