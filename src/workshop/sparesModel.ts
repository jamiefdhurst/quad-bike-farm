import * as THREE from 'three';
import { boardFont } from '../world/boardFont.ts';

// The parts rack on the barn's back wall: a plywood back board on timber uprights with two shelves and pegs, and the eight parts in the
// kind of thing each comes in: the shed jobs' gaskets and bearings in printed card boxes, the valve cores in bags on cards on a peg. Origin on the floor under the middle of the board, the board against the wall, facing +z. Every part
// is built to its maximum and `setCounts` shows as many as are on the shelf, so a part that runs out leaves an empty tray or bare pegs.

export const RACK_WIDTH = 1.7;
const SHELF_Y = [1.15, 1.6];
const BOARD_Y = [0.95, 2.15];

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });

/** The rack's materials, by name (buildSparesModel's `M`). */
type Mats = Record<string, THREE.MeshStandardMaterial>;

/** A canvas's 2D context, which a browser always gives: a TypeError naming it if not. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the parts rack\'s canvas has no 2D context');
  return ctx;
}

/** A small card label with the part's name, lettered like a shelf tag. */
function tagTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 48;
  const ctx = context2d(c);
  ctx.fillStyle = '#e9e1c6';
  ctx.fillRect(0, 0, 192, 48);
  ctx.strokeStyle = '#6b5a35';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 188, 44);
  ctx.fillStyle = '#2a241a';
  ctx.font = boardFont('label', 26, 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 96, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** An open tray: a floor and four low walls. */
function tray(w: number, d: number, h: number, material: THREE.Material) {
  const g = new THREE.Group();
  const t = 0.006;
  const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  add(w, t, d, 0, t / 2, 0);
  add(w, h, t, 0, h / 2, d / 2 - t / 2);
  add(w, h, t, 0, h / 2, -d / 2 + t / 2);
  add(t, h, d - 2 * t, w / 2 - t / 2, h / 2, 0);
  add(t, h, d - 2 * t, -w / 2 + t / 2, h / 2, 0);
  return g;
}

/** A spark plug standing up: ceramic, a steel hex, the thread with its electrode, and the terminal on top. */
function plug(M: Mats) {
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => {
    const o = new THREE.Mesh(geo, m);
    o.position.y = y;
    o.castShadow = true;
    g.add(o);
  };
  part(new THREE.CylinderGeometry(0.0075, 0.0075, 0.022, 8), M.steel, 0.011); // the thread
  part(new THREE.BoxGeometry(0.003, 0.006, 0.001), M.steel, 0.024); // the electrode
  part(new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 6), M.steel, 0.028); // hex
  part(new THREE.CylinderGeometry(0.0085, 0.0095, 0.045, 10), M.ceramic, 0.0565); // insulator
  part(new THREE.CylinderGeometry(0.0035, 0.0035, 0.014, 6), M.brass, 0.0865); // terminal
  g.scale.setScalar(2.2);
  return g;
}

/** A main jet: a brass hex with a threaded nose and a drilled top. */
function jet(M: Mats) {
  const g = new THREE.Group();
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 8), M.brass);
  nose.position.y = 0.006;
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 6), M.brass);
  hex.position.y = 0.017;
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 6), M.dark);
  hole.position.y = 0.0225;
  g.add(nose, hex, hole);
  g.scale.setScalar(2.6);
  return g;
}

/** A piston with its rings on: a silver crown, ring grooves, a skirt and the pin bore. */
function piston(M: Mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.06, 16), M.alloy);
  body.position.y = 0.03;
  g.add(body);
  for (const y of [0.052, 0.046, 0.04]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0355, 0.0022, 6, 20), M.steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.074, 8), M.dark);
  pin.rotation.z = Math.PI / 2;
  pin.position.y = 0.016;
  g.add(pin);
  g.scale.setScalar(1.4);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

/** An inner tube lying flat with its valve stem out of the side. */
function tube(M: Mats) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 24), M.rubber);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.032;
  ring.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.03, 6), M.brass);
  stem.rotation.z = Math.PI / 2;
  stem.position.set(0.14, 0.032, 0);
  g.add(ring, stem);
  return g;
}

/** A V-belt hanging in a loop: a flattened ring with a lighter ridge down the face. */
function belt(M: Mats) {
  const g = new THREE.Group();
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.011, 6, 24), M.rubber);
  loop.scale.set(0.55, 1.5, 1);
  loop.position.y = -0.12;
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.004, 4, 24), M.cordRubber);
  ridge.scale.set(0.55, 1.5, 1);
  ridge.position.set(0, -0.12, 0.006);
  g.add(loop, ridge);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

/** A printed face for a part's box or card: a band of colour with a made-up brand, the part's name and its number. */
function printTexture({ brand, name, number, paper, band, ink, w = 192, h = 128 }: { brand: string, name: string, number: string, paper: string, band: string, ink: string, w?: number, h?: number }) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = context2d(c);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, w, h * 0.36);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = paper;
  ctx.font = boardFont('label', Math.round(h * 0.22), 'bold');
  ctx.fillText(brand, w / 2, h * 0.19, w - 12);
  ctx.fillStyle = ink;
  ctx.font = boardFont('label', Math.round(h * 0.15), 'bold');
  ctx.fillText(name, w / 2, h * 0.55, w - 12);
  ctx.font = boardFont('label', Math.round(h * 0.13));
  ctx.fillText(number, w / 2, h * 0.8, w - 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A shut card box with the print on its front (+z), and on its lid too for a flat box (`top`), its plain card everywhere else. */
function printedBox(w: number, h: number, d: number, card: THREE.Material, print: THREE.Texture, top = false) {
  const front = new THREE.MeshStandardMaterial({ map: print, roughness: 0.9 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [card, card, top ? front : card, card, front, card]);
  m.position.y = h / 2;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A sump gasket lying flat: the pan's rounded outline in brown fibre with a bolt hole at each tab. */
function gasket(M: Mats) {
  const W = 0.15;
  const D = 0.1;
  const r = 0.018;
  const outline = (w: number, d: number, rr: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 + rr, -d / 2);
    sh.lineTo(w / 2 - rr, -d / 2);
    sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + rr);
    sh.lineTo(w / 2, d / 2 - rr);
    sh.quadraticCurveTo(w / 2, d / 2, w / 2 - rr, d / 2);
    sh.lineTo(-w / 2 + rr, d / 2);
    sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - rr);
    sh.lineTo(-w / 2, -d / 2 + rr);
    sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + rr, -d / 2);
    return sh;
  };
  const shape = outline(W, D, r);
  const inner = outline(W - 0.032, D - 0.032, r * 0.6);
  shape.holes.push(new THREE.Path(inner.getPoints(4).reverse()));
  for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1], [-1, 0], [1, 0]]) {
    const hole = new THREE.Path();
    hole.absarc(x * (W / 2 - 0.008), y * (D / 2 - 0.008), 0.0035, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.002, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, M.gasket);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A wheel bearing stood on its edge: the outer ring, the inner ring, a ring of balls between them and the rubber seal's face on one side. */
function bearing(M: Mats) {
  const g = new THREE.Group();
  const ring = (rOut: number, rIn: number, width: number, m: THREE.Material) => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, rOut, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, rIn, 0, Math.PI * 2, true);
    sh.holes.push(h);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false, curveSegments: 20 });
    geo.translate(0, 0, -width / 2);
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  ring(0.0235, 0.0195, 0.014, M.race); // outer race
  ring(0.0145, 0.01, 0.014, M.race); // inner race, round the bore
  const balls = 9;
  for (let i = 0; i < balls; i++) {
    const a = (i / balls) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 6), M.race);
    b.position.set(Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0.002);
    g.add(b);
  }
  ring(0.0195, 0.0145, 0.002, M.rubber).position.z = -0.006; // the seal on the far face: the balls show on the near one
  g.scale.setScalar(1.3);
  return g;
}

/** A valve core: a brass body with its thread and seal, the pin out of the top and the little spring at the foot. */
function valveCore(M: Mats) {
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => {
    const o = new THREE.Mesh(geo, m);
    o.position.y = y;
    g.add(o);
  };
  part(new THREE.CylinderGeometry(0.0012, 0.0012, 0.006, 6), M.steel, 0.003); // the spring's end
  part(new THREE.CylinderGeometry(0.0022, 0.0018, 0.004, 8), M.rubber, 0.008); // the seal
  part(new THREE.CylinderGeometry(0.0028, 0.0028, 0.008, 8), M.brass, 0.014); // the body
  part(new THREE.CylinderGeometry(0.0032, 0.0032, 0.004, 6), M.brass, 0.02); // the thread
  part(new THREE.CylinderGeometry(0.0006, 0.0006, 0.008, 4), M.steel, 0.026); // the pin
  g.scale.setScalar(1.9);
  return g;
}

export function buildSparesModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sparesRack';
  const M: Mats = {
    wood: mat(0x7a5a3a, { roughness: 0.85 }),
    timber: mat(0x4a3524, { roughness: 0.9 }),
    board: mat(0x9c8a66, { roughness: 0.9 }),
    steel: mat(0x8a8d90, { roughness: 0.4, metalness: 0.8 }),
    brass: mat(0xc2993c, { roughness: 0.35, metalness: 0.85 }),
    alloy: mat(0xb9bcc0, { roughness: 0.3, metalness: 0.85 }),
    ceramic: mat(0xf0eee6, { roughness: 0.35 }),
    dark: mat(0x1c1c1e, { roughness: 0.6 }),
    rubber: mat(0x1b1b1d, { roughness: 0.9 }),
    cordRubber: mat(0x3d3d40, { roughness: 0.9 }),
    card: mat(0xb89a68, { roughness: 0.95 }),
    plugBox: mat(0xd8b83a, { roughness: 0.9 }),
    pistonBox: mat(0x3d5f86, { roughness: 0.9 }),
    organiser: mat(0xb3201a, { roughness: 0.5 }),
    lid: mat(0xd9d4c8, { roughness: 0.2, transparent: true, opacity: 0.45, depthWrite: false }),
    peg: mat(0x55595c, { roughness: 0.5, metalness: 0.7 }),
    gasket: mat(0x6b4a2e, { roughness: 0.95 }),
    race: mat(0xc9ccd0, { roughness: 0.35, metalness: 0.35 }), // bright ground steel: a flat face of full metal goes black with nothing to reflect
    gasketCard: mat(0xe8e4d8, { roughness: 0.95 }),
    bearingCard: mat(0xd9792a, { roughness: 0.9 }),
    coreCard: mat(0xefe6cf, { roughness: 0.95 }),
    bag: mat(0xe8eef2, { roughness: 0.15, transparent: true, opacity: 0.3, depthWrite: false }),
  };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const W = RACK_WIDTH;
  // Back board on two uprights, with a top rail.
  add(new THREE.BoxGeometry(W, BOARD_Y[1] - BOARD_Y[0], 0.018), M.board, 0, (BOARD_Y[0] + BOARD_Y[1]) / 2, -0.115);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.05, BOARD_Y[1] - BOARD_Y[0] + 0.04, 0.05), M.timber, sx * (W / 2 - 0.02), (BOARD_Y[0] + BOARD_Y[1]) / 2, -0.105);
  add(new THREE.BoxGeometry(W + 0.02, 0.05, 0.06), M.timber, 0, BOARD_Y[1] + 0.03, -0.1);
  // Two plank shelves with a front lip, each on a pair of steel brackets.
  for (const y of SHELF_Y) {
    add(new THREE.BoxGeometry(W - 0.08, 0.03, 0.26), M.wood, 0, y, 0.01);
    add(new THREE.BoxGeometry(W - 0.1, 0.03, 0.02), M.timber, 0, y + 0.02, 0.125);
    for (const sx of [-0.55, 0.55]) {
      add(new THREE.BoxGeometry(0.02, 0.14, 0.02), M.peg, sx, y - 0.08, -0.095);
      const strut = add(new THREE.BoxGeometry(0.016, 0.2, 0.016), M.peg, sx, y - 0.07, -0.02);
      strut.rotation.x = -0.9;
    }
  }
  // Name tags stuck to each lip.
  const tag = (text: string, x: number, y: number, z = 0.148) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshStandardMaterial({ map: tagTexture(text), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(x, y, z);
    g.add(m);
  };

  const shown: Record<string, THREE.Object3D[]> = {}; // part -> [objects], one per unit it can show
  const top = SHELF_Y[1] + 0.017;
  const low = SHELF_Y[0] + 0.017;

  // Plugs: a yellow box open on top, two rows of four standing in it.
  {
    const box = tray(0.4, 0.17, 0.05, M.plugBox);
    box.position.set(-0.58, top, 0.02);
    g.add(box);
    shown.plug = [];
    for (let i = 0; i < 8; i++) {
      const p = plug(M);
      p.position.set(-0.15 + (i % 4) * 0.1, 0.006, i < 4 ? -0.04 : 0.04);
      box.add(p);
      shown.plug.push(p);
    }
    tag('PLUGS', -0.58, top - 0.01);
  }
  // Jets: a red organiser case, eight compartments, its clear lid propped open behind.
  {
    const c = new THREE.Group();
    c.position.set(-0.06, top, 0.02);
    g.add(c);
    c.add(tray(0.4, 0.19, 0.04, M.organiser));
    for (let i = 1; i < 4; i++) add(new THREE.BoxGeometry(0.004, 0.036, 0.18), M.organiser, -0.2 + i * 0.1, 0.018, 0, c);
    add(new THREE.BoxGeometry(0.39, 0.036, 0.004), M.organiser, 0, 0.018, 0, c);
    const lid = add(new THREE.BoxGeometry(0.4, 0.004, 0.19), M.lid, 0, 0.14, -0.13, c);
    lid.rotation.x = -1.35;
    shown.jet = [];
    for (let i = 0; i < 8; i++) {
      const j = jet(M);
      j.position.set(-0.15 + (i % 4) * 0.1, 0.004, i < 4 ? -0.045 : 0.045);
      c.add(j);
      shown.jet.push(j);
    }
    tag('JETS', -0.06, top - 0.01);
  }
  // Pistons and rings: a blue box with the pistons stood in it, up to three.
  {
    const box = tray(0.4, 0.18, 0.035, M.pistonBox);
    box.position.set(0.42, top, 0.02);
    g.add(box);
    shown.piston = [];
    for (let i = 0; i < 3; i++) {
      const p = piston(M);
      p.position.set(-0.12 + i * 0.12, 0.006, 0);
      box.add(p);
      shown.piston.push(p);
    }
    tag('PISTONS', 0.42, top - 0.01);
  }
  // Inner tubes: a cardboard tray with the tubes laid in a stack, up to four.
  {
    const box = tray(0.3, 0.25, 0.06, M.card);
    box.position.set(-0.5, low, 0.02);
    g.add(box);
    shown.tube = [];
    for (let i = 0; i < 4; i++) {
      const t = tube(M);
      t.position.set(-0.01, 0.006 + i * 0.054, 0);
      t.rotation.y = i * 0.7;
      t.scale.set(0.8, 1, 0.8);
      box.add(t);
      shown.tube.push(t);
    }
    tag('TUBES', -0.5, low - 0.01);
  }
  // Belts: hung in loops from two steel pegs on the board above the top shelf, two to a peg.
  {
    shown.belt = [];
    for (const px of [0.3, 0.62]) {
      const peg = add(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 8), M.peg, px, 1.52, -0.065);
      peg.rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 8), M.peg, px, 1.52, -0.112).rotation.x = Math.PI / 2;
      for (let k = 0; k < 2; k++) {
        const b = belt(M);
        b.position.set(px + (k - 0.5) * 0.035, 1.53, -0.05 + k * 0.035);
        b.scale.setScalar(1.15);
        g.add(b);
        shown.belt.push(b);
      }
    }
    tag('BELTS', 0.46, low - 0.01);
  }
  // Sump gaskets: flat white boxes with a green band, stacked at the back, and the front one opened with its gasket propped up in its tray.
  {
    const print = printTexture({ brand: 'THORNSETT', name: 'SUMP GASKET', number: 'TS 4417', paper: '#f1ede2', band: '#2f6b44', ink: '#1f2a22' });
    shown.gasket = [];
    const open = new THREE.Group();
    open.position.set(-0.19, low, 0.06);
    open.add(tray(0.16, 0.11, 0.018, M.gasketCard));
    const gk = gasket(M);
    gk.position.set(0, 0.05, -0.035);
    gk.rotation.x = 1.15; // stood up against the back of the tray, its face to you
    open.add(gk);
    g.add(open);
    shown.gasket.push(open);
    for (let i = 0; i < 3; i++) {
      const box = printedBox(0.16, 0.022, 0.11, M.gasketCard, print, true);
      box.position.set(-0.19, low + 0.011 + i * 0.023, -0.06);
      box.rotation.y = (i - 1) * 0.04;
      g.add(box);
      shown.gasket.push(box);
    }
    tag('GASKETS', -0.19, low - 0.01);
  }
  // Wheel bearings: small orange cube boxes in a row at the back, and the front one opened with its bearing stood on edge beside it.
  {
    const print = printTexture({ brand: 'KELDON', name: 'WHEEL BEARING', number: '6204-2RS', paper: '#f4e3c8', band: '#1d3b63', ink: '#1d1a16', w: 128 });
    shown.bearing = [];
    const open = new THREE.Group();
    open.position.set(0.09, low, 0.06);
    const t = tray(0.065, 0.065, 0.045, M.bearingCard);
    t.position.x = -0.045;
    open.add(t);
    const b = bearing(M);
    b.position.set(0.04, 0.0305, 0.01);
    b.rotation.y = 0.25; // turned a little to the room, so the balls show between the races
    open.add(b);
    g.add(open);
    shown.bearing.push(open);
    for (let i = 0; i < 3; i++) {
      const box = printedBox(0.065, 0.065, 0.065, M.bearingCard, print);
      box.position.set(0.015 + i * 0.075, low + 0.0325, -0.06);
      g.add(box);
      shown.bearing.push(box);
    }
    tag('BEARINGS', 0.12, low - 0.01);
  }
  // Valve cores: one to a clear bag stapled to a printed card, the cards hung on a peg on the board above the pistons, the front one first.
  {
    const print = printTexture({ brand: 'DOVEBROOK', name: 'VALVE CORE', number: 'VC 8', paper: '#efe6cf', band: '#a3262a', ink: '#221c18', w: 128, h: 96 });
    const face = new THREE.MeshStandardMaterial({ map: print, roughness: 0.9 });
    const peg = add(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6), M.peg, 0.42, 1.99, -0.06);
    peg.rotation.x = Math.PI / 2;
    shown.core = [];
    for (let i = 0; i < 8; i++) {
      const card = new THREE.Group();
      card.position.set(0.42, 1.99, -0.022 - i * 0.008);
      const header = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.001), [M.coreCard, M.coreCard, M.coreCard, M.coreCard, face, M.coreCard]);
      header.position.y = -0.016; // the peg goes through its punched hole near the top
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.008), M.bag);
      bag.position.set(0, -0.071, 0.002);
      const core = valveCore(M);
      core.position.set(0, -0.098, 0.002);
      card.add(header, bag, core);
      card.rotation.z = (i % 2 ? -1 : 1) * 0.03;
      g.add(card);
      shown.core.push(card);
    }
    tag('CORES', 0.57, 1.95, -0.104); // beside the peg, not under it, where the hanging bags would cover it
  }
  // A few things for company: a tin of grease and a rag at the front of the lower shelf, under the belts.
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 14), mat(0x2f6b3a, { roughness: 0.5 }), 0.4, low + 0.032, 0.07);
  add(new THREE.CylinderGeometry(0.047, 0.047, 0.012, 14), M.steel, 0.4, low + 0.068, 0.07);
  add(new THREE.BoxGeometry(0.15, 0.025, 0.1), mat(0x3a3c3e, { roughness: 1 }), 0.62, low + 0.0285, 0.06).rotation.y = 0.3;

  // Shows that many of each part.
  let last = '';
  g.userData.setCounts = (counts: Record<string, number | undefined>) => {
    const key = JSON.stringify(counts);
    if (key === last) return;
    last = key;
    for (const [id, list] of Object.entries(shown)) list.forEach((o, i) => (o.visible = i < (counts[id] ?? 0)));
  };
  return g;
}
