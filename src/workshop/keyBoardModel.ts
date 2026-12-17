import * as THREE from 'three';
import { boardFont } from '../world/boardFont.ts';

// The key board by the barn doors (#210): an offcut of ply screwed to the wall, a row of brass cup hooks with each vehicle's name in marker
// under it (some crossed out and written again), each key on its own ring with a fob (a plastic tag, a bottle opener, a loop of baler
// twine), and the spares on a hook of their own at the end under a tie-on paper label. Grimy round the hooks where hands have been.
// Origin on the floor under the middle of the board, its back against the wall, facing +z. `setKeys` shows which keys are hanging, so a
// key that is out leaves its hook empty. Built once with the game and laid out again in place as vehicles come and go (`setNames`), its pieces
// shared, so neither a new vehicle nor a key dropped in the grass builds anything in play (#1806).

export const HOOK_GAP = 0.14; // metres between hooks along a row: room for a name in marker under each
export const HOOKS_PER_ROW = 8;
const ROW_GAP = 0.22; // metres between rows: the key hanging, then its name under it
const SPARES_WIDTH = 0.24; // the end of the board kept for the spares hook
const BOARD_Y = 1.5; // the middle of the board above the floor: eye height for whoever comes in at the doors
const PLY = 0.018;
const PX = 500; // the face is drawn as if at this many pixels a metre, then fitted to its canvas
const CANVAS = { w: 1024, h: 512 }; // the face's canvas, the same size whatever the board's: two rows of eight is 1.42 by 0.51 m
const SLOTS = 24; // hooks made with the board: a vehicle bought past these adds one, made in play

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
// The hooks' and keys' pieces, each made once and shared by every hook, key and key left in the grass: the shapes, and the tags' colours.
const made = new Map<string, THREE.BufferGeometry>();
const shared = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let geo = made.get(key);
  if (!geo) made.set(key, (geo = make()));
  return geo;
};
const tagMats = new Map<number, THREE.MeshStandardMaterial>();
const tagMat = (colour: number): THREE.MeshStandardMaterial => {
  let m = tagMats.get(colour);
  if (!m) tagMats.set(colour, (m = mat(colour, { roughness: 0.5 })));
  return m;
};
const BRASS = mat(0xb4914a, { roughness: 0.4, metalness: 0.7 });
const STEEL = mat(0xb9bcbe, { roughness: 0.35, metalness: 0.8 });
const RUBBER = mat(0x1d1d1f, { roughness: 0.7 });
const SCREW = mat(0x8a8a86, { roughness: 0.4, metalness: 0.7 });
const TWINE = mat(0xe8741c, { roughness: 0.9 });
const PAPER = mat(0xd8c9a0, { roughness: 0.95 });
const STRING = mat(0xcfc3a6, { roughness: 0.95 });
const TAG_COLOURS = [0xc8302c, 0xe0b21f, 0x2a64b4, 0x3c8a3a, 0xe8e4da];
const FOBS = ['tag', 'opener', 'twine'];

/** Where the hooks are on the board, and its size: in metres from its middle. */
export interface KeyBoardLayout {
  cols: number;
  rows: number;
  width: number;
  height: number;
  hooks: { x: number, y: number }[];
  spares: { x: number, y: number };
}

/** How the hooks lie: `count` hooks in rows of up to HOOKS_PER_ROW, and the board's size round them. */
export function keyBoardLayout(count: number): KeyBoardLayout {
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
export const fobFor = (i: number): string => FOBS[(i * 7 + 2) % FOBS.length];

/** The board's face: ply with its grain and plies at the edge, marker labels under each hook, the spares written on, and grime where hands go. */
function drawFace(c: HTMLCanvasElement, names: readonly (string | undefined)[], layout: KeyBoardLayout, random: () => number) {
  const w = Math.round(layout.width * PX);
  const h = Math.round(layout.height * PX);
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the key board\'s face has no 2D canvas');
  ctx.setTransform(c.width / w, 0, 0, c.height / h, 0, 0); // drawn at PX a metre and stretched to the canvas; the board's face stretches it back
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
  const at = (x: number, y: number) => [(x + layout.width / 2) * PX, (layout.height / 2 - y) * PX];
  // Grime and fingerprints round each hook, darkest just below where the key is lifted off.
  const smudge = (cx: number, cy: number, n: number) => {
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
  const marker = (lines: readonly string[], x: number, y: number, px: number, colour = '#1b1b22') => {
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
  const fit = (text: string, room: number, most = 28) => {
    const wide = (lines: readonly string[], px: number) => {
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
}

/** A brass cup hook screwed into the board: a short shank out from the face and a cup turned up at its end. */
function cupHook(scale = 1) {
  const g = new THREE.Group();
  const shank = new THREE.Mesh(shared(`shank${scale}`, () => new THREE.CylinderGeometry(0.0022 * scale, 0.0022 * scale, 0.02 * scale, 6)), BRASS);
  shank.name = 'key-shank';
  shank.rotation.x = Math.PI / 2;
  shank.position.z = 0.01 * scale;
  g.add(shank);
  const collar = new THREE.Mesh(shared(`collar${scale}`, () => new THREE.CylinderGeometry(0.0045 * scale, 0.0045 * scale, 0.002, 8)), BRASS);
  collar.name = 'key-collar';
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.003;
  g.add(collar);
  const cup = new THREE.Mesh(shared(`cup${scale}`, () => new THREE.TorusGeometry(0.008 * scale, 0.0022 * scale, 5, 10, Math.PI)), BRASS);
  cup.name = 'key-cup';
  cup.rotation.set(0, Math.PI / 2, Math.PI); // the half ring in the plane out from the board, its open side up
  cup.position.set(0, 0, 0.02 * scale + 0.008 * scale - 0.002);
  g.add(cup);
  return g;
}

/** A key on its split ring with its fob, hanging from a point at the origin (the bottom of a hook's cup), in the board's plane. */
export function buildHungKey(fob: string, colour: number = TAG_COLOURS[0], random: () => number = Math.random): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(shared('ring', () => new THREE.TorusGeometry(0.011, 0.0011, 4, 14)), STEEL);
  ring.name = 'key-ring';
  ring.position.y = -0.011;
  g.add(ring);
  // The key: a rubber head and a steel blade with its cuts, hanging off the front of the ring.
  const key = new THREE.Group();
  key.position.set(0.003, -0.02, 0.003);
  key.rotation.z = (random() - 0.5) * 0.3;
  const head = new THREE.Mesh(shared('head', () => new THREE.CylinderGeometry(0.011, 0.011, 0.005, 10)), RUBBER);
  head.name = 'key-head';
  head.rotation.x = Math.PI / 2;
  head.position.y = -0.008;
  key.add(head);
  const blade = new THREE.Mesh(shared('blade', () => new THREE.BoxGeometry(0.006, 0.03, 0.0018)), STEEL);
  blade.name = 'key-blade';
  blade.position.y = -0.032;
  key.add(blade);
  for (let i = 0; i < 3; i++) {
    const cut = new THREE.Mesh(shared('cut', () => new THREE.BoxGeometry(0.0025, 0.0035, 0.0012)), STEEL); // thinner than the blade, so its faces sit inside the blade's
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
    const tag = new THREE.Mesh(shared('tag', () => new THREE.BoxGeometry(0.022, 0.042, 0.003)), tagMat(colour));
    tag.name = 'key-tag';
    tag.position.y = -0.026;
    f.add(tag);
    const eye = new THREE.Mesh(shared('eye', () => new THREE.TorusGeometry(0.0035, 0.0012, 4, 8)), tagMat(colour));
    eye.name = 'key-eye';
    eye.position.y = -0.003;
    f.add(eye);
  } else if (fob === 'opener') {
    const body = new THREE.Mesh(shared('opener', () => new THREE.BoxGeometry(0.018, 0.05, 0.002)), STEEL);
    body.name = 'key-body';
    body.position.y = -0.03;
    f.add(body);
    const mouth = new THREE.Mesh(shared('mouth', () => new THREE.TorusGeometry(0.007, 0.002, 4, 10, Math.PI * 1.4)), STEEL);
    mouth.name = 'key-mouth';
    mouth.position.set(0, -0.058, 0);
    mouth.rotation.z = -Math.PI * 0.2;
    f.add(mouth);
  } else if (fob === 'twine') {
    const loop = new THREE.Mesh(shared('loop', () => new THREE.TorusGeometry(0.03, 0.0016, 4, 16)), TWINE);
    loop.name = 'key-loop';
    loop.scale.set(0.35, 1, 1);
    loop.position.y = -0.03;
    f.add(loop);
    const knot = new THREE.Mesh(shared('knot', () => new THREE.SphereGeometry(0.004, 6, 4)), TWINE);
    knot.name = 'key-knot';
    knot.position.y = -0.059;
    f.add(knot);
    const end = new THREE.Mesh(shared('end', () => new THREE.CylinderGeometry(0.0013, 0.0013, 0.02, 4)), TWINE);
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
 * keys: `on[i]` whether hook i's key is hanging, `spares` how many spares are on their hook. `userData.setNames(names, random)` lays it out
 * again for other vehicles, in place: the board is stretched to its new size, its face drawn again on the same canvas, and the hooks moved.
 */
export function buildKeyBoardModel(names: readonly string[] = ['Farm 300', 'Bruin', 'Hornet'], random: () => number = Math.random): THREE.Group {
  const root = new THREE.Group();
  root.name = 'keyBoard';
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS.w;
  canvas.height = CANVAS.h;
  const face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1, 1, PLY), mat(0xffffff, { map: face })); // stretched to the layout; the sawn edges take the face's dark rim
  board.castShadow = true;
  root.add(board);
  const front = PLY + 0.002;
  // Four screws through the corners into the wall, their heads a little proud of the ply.
  const screws: [THREE.Mesh, THREE.Mesh][] = [];
  for (let i = 0; i < 4; i++) {
    const screw = new THREE.Mesh(shared('screw', () => new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 8)), SCREW);
    screw.name = 'key-screw';
    screw.rotation.x = Math.PI / 2;
    root.add(screw);
    const slot = new THREE.Mesh(shared('slot', () => new THREE.BoxGeometry(0.007, 0.0012, 0.0006)), RUBBER);
    slot.name = 'key-slot';
    slot.rotation.z = random() * Math.PI;
    root.add(slot);
    screws.push([screw, slot]);
  }
  // A hook and its key for each vehicle, made for SLOTS of them; one out of use is off the board.
  const slots: { hook: THREE.Group, key: THREE.Group }[] = [];
  const slotAt = (i: number) => {
    while (slots.length <= i) {
      const k = slots.length;
      slots.push({ hook: cupHook(), key: buildHungKey(fobFor(k), TAG_COLOURS[(k * 3) % TAG_COLOURS.length], random) });
    }
    return slots[i];
  };
  slotAt(SLOTS - 1);
  // The spares: a bigger hook with a bunch on one ring, and a manila tag tied on with string.
  const big = cupHook(1.6);
  root.add(big);
  const bunch = new THREE.Group();
  const bigRing = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0015, 4, 16), STEEL);
  bigRing.name = 'key-bigRing';
  bigRing.position.y = -0.02;
  bunch.add(bigRing);
  const spareKeys: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const k = buildHungKey(i % 3 === 0 ? 'tag' : 'none', TAG_COLOURS[(i + 1) % TAG_COLOURS.length], random);
    bunch.add(k);
    spareKeys.push(k);
  }
  root.add(bunch);
  const label = new THREE.Group();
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
  let most = 0;
  let keys: THREE.Group[] = [];
  root.userData.setNames = (list: readonly string[], draw: () => number = random) => {
    const layout = keyBoardLayout(list.length);
    root.userData.layout = layout;
    drawFace(canvas, list, layout, draw);
    face.needsUpdate = true;
    board.scale.set(layout.width, layout.height, 1);
    board.position.set(0, BOARD_Y, PLY / 2 + 0.002);
    screws.forEach(([screw, slot], i) => {
      const sx = i < 2 ? -1 : 1;
      const sy = i % 2 ? 1 : -1;
      screw.position.set(sx * (layout.width / 2 - 0.02), BOARD_Y + sy * (layout.height / 2 - 0.02), front + 0.001);
      slot.position.set(screw.position.x, screw.position.y, front + 0.0022);
    });
    for (const { hook, key } of slots) root.remove(hook, key);
    keys = layout.hooks.map((hk, i) => {
      const { hook, key } = slotAt(i);
      hook.position.set(hk.x, BOARD_Y + hk.y, front);
      key.position.set(hk.x, BOARD_Y + hk.y - 0.006, front + 0.024);
      key.visible = true; // hanging until setKeys says otherwise, as a board just built is
      root.add(hook, key);
      return key;
    });
    const sp = layout.spares;
    big.position.set(sp.x, BOARD_Y + sp.y, front);
    bunch.position.set(sp.x, BOARD_Y + sp.y - 0.01, front + 0.036);
    most = Math.min(6, list.length);
    spareKeys.forEach((k, i) => {
      k.position.set((i - (most - 1) / 2) * 0.004, -0.032, i * 0.0013); // each a little in front of the last, as they lie on the ring
      k.rotation.z = (i - (most - 1) / 2) * 0.32; // fanned out round the ring, so each one shows
      k.visible = i < most;
    });
    bunch.visible = true;
    label.position.set(sp.x + 0.07, BOARD_Y + sp.y - 0.02, front + 0.003); // tied to the ring, hanging clear of the bunch to its right
  };
  root.userData.setKeys = (on: readonly unknown[] = [], spares: number = most) => {
    keys.forEach((k, i) => (k.visible = !!on[i]));
    spareKeys.forEach((k, i) => (k.visible = i < Math.min(spares, most)));
    bunch.visible = spares > 0;
  };
  root.userData.setNames(names);
  return root;
}

/** The tie-on label: buff card with a reinforced hole, "SPARE KEYS" and a scrawl of which. */
function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 150;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the spare keys\' label has no 2D canvas');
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
