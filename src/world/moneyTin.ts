import * as THREE from 'three';
import { boardFont } from './boardFont.ts';
import { context2d } from '../core/pageElement.ts';
import { paletteMaterial } from './kits/palette.ts';
import { COINS, NOTE, bundleGeometry, coinGeometry, coinSheet, noteGeometry, noteSheet, stackGeometry } from './moneyTinPrint.ts';
import type { CoinKind, NoteKind, NoteLie } from './moneyTinPrint.ts';

/** The tin as `buildTin` makes it: its group, its lid, the layers of what is in it, and how to fill it and lift its lid. */
export interface MoneyTin {
  group: THREE.Group;
  lid: THREE.Group;
  layers: THREE.Group[];
  setLevel(l: number): void;
  setOpen(t: number): void;
  readonly openness: number;
}

// The farm's money tin: a printed tin with a hinged lid, the kind that lives on a shelf in a barn. Procedural, no assets. Metres, in its own
// frame: x from the back (towards the wall) to the front, y up from its base, z along the wall. The lid hinges on the back top edge (`lid`, turned
// about z), and what is in it grows with the balance in five steps (`setLevel`): a few coins, scattered change, stacks and a note, bundles of
// notes, notes over the rim. Pure geometry, tested in tests/moneyTin.test.js.

export const TIN = {
  long: 0.26, // along the wall
  deep: 0.17, // back to front
  high: 0.07, // the body
  wall: 0.0025, // sheet thickness
  lidHigh: 0.014, // the lid's top, over the rim
  lip: 0.012, // how far the lid's skirt drops over the body
  open: 1.65, // radians the lid turns about its hinge when it is open (a little past upright, so it leans back)
};

const mat = (color: THREE.ColorRepresentation, roughness = 0.5, metalness = 0.6, map: THREE.Texture | null = null): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, map });

const MATS: Record<string, THREE.MeshStandardMaterial> = {
  tin: mat(0x6a1713, 0.45, 0.55), // dark red enamel, the body
  rim: mat(0xb9b2a4, 0.35, 0.85), // bare rolled steel at the edges
  liner: mat(0xd8cfa8, 0.95, 0), // the paper in the bottom
};

/** The money's materials and the lid's print: one of each, made with the first tin and shared by every tin after (#1390). */
interface Printed { coin: THREE.MeshStandardMaterial, note: THREE.MeshStandardMaterial, band: THREE.MeshStandardMaterial, label: THREE.MeshStandardMaterial }
let printed: Printed | null = null;

function printedMaterials(): Printed {
  if (printed) return printed;
  const note = mat(0xffffff, 0.85, 0, noteSheet());
  note.side = THREE.DoubleSide; // a curled note shows its back
  printed = {
    coin: mat(0xffffff, 0.38, 0.45, coinSheet()), // the metal is in the picture; a little metalness for the shine
    note,
    band: paletteMaterial('rubber', { colour: 0x8a3524 }), // the red-brown rubber bands the post comes in
    label: new THREE.MeshStandardMaterial({ map: lidTexture(), roughness: 0.5, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  return printed;
}

/** The lid's printed top: tartan stripes, a gold border, and a made-up biscuit maker's name. Drawn once on a canvas. */
export function lidTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 340;
  const ctx = context2d(canvas, 'The money tin\'s lid');
  ctx.fillStyle = '#6a1713';
  ctx.fillRect(0, 0, 512, 340);
  // Tartan: broad green and navy bands each way, thin cream lines between.
  for (let i = 0; i < 512; i += 64) {
    ctx.fillStyle = 'rgba(30,70,45,0.55)';
    ctx.fillRect(i, 0, 28, 340);
    ctx.fillStyle = 'rgba(20,30,70,0.45)';
    ctx.fillRect(i + 36, 0, 8, 340);
  }
  for (let j = 0; j < 340; j += 68) {
    ctx.fillStyle = 'rgba(30,70,45,0.45)';
    ctx.fillRect(0, j, 512, 24);
    ctx.fillStyle = 'rgba(235,225,190,0.35)';
    ctx.fillRect(0, j + 30, 512, 3);
  }
  // A cream panel with the name.
  ctx.fillStyle = '#efe5c4';
  ctx.beginPath();
  ctx.roundRect(70, 70, 372, 200, 22);
  ctx.fill();
  ctx.strokeStyle = '#a07b22';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#3a1410';
  ctx.textAlign = 'center';
  ctx.font = boardFont('label', 46, 'italic bold');
  ctx.fillText('Dales & Moor', 256, 138);
  ctx.font = boardFont('label', 30, 'bold');
  ctx.fillText('MIXED BISCUITS', 256, 184);
  ctx.font = boardFont('label', 22);
  ctx.fillText('Baked in the valley · Since 1921', 256, 224);
  // A sheaf of wheat under the name.
  ctx.strokeStyle = '#a07b22';
  ctx.lineWidth = 3;
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(256, 262);
    ctx.lineTo(256 + k * 9, 240);
    ctx.stroke();
  }
  // The gold border, and a scuffed worn corner.
  ctx.strokeStyle = '#c8a43a';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 312);
  ctx.fillStyle = 'rgba(190,185,170,0.5)';
  for (let i = 0; i < 40; i++) ctx.fillRect(470 + ((i * 7) % 36), 300 + ((i * 11) % 36), 3, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

/** The top of the paper liner, which everything in the tin lies on. */
const BEAD = 0.005; // the bead round the tin's foot, a block that fills it
const LINER = 0.0012;
const FLOOR = BEAD + 0.0001 + LINER;
const TOP_STEP = 4;
/** How far open (0..1) the lid is before the top step shows: by then it has risen clear of the notes stood up over the rim. */
export const TOP_CLEAR = 0.45;

/** How a loose coin lies: `on` what it rests on (metres over the paper), `tilt` (radians, its +x side up), `yaw` turning its face, `crest` up rather than the head. */
interface CoinLie { on?: number, tilt?: number, yaw?: number, crest?: boolean }

/** A loose coin of a kind at (x, z), its low edge on the paper or on what it rests on. */
function coin(kind: CoinKind, x: number, z: number, { on = 0, tilt = 0, yaw = 0, crest = false }: CoinLie = {}): THREE.Mesh {
  const { r, t } = COINS[kind];
  const m = new THREE.Mesh(coinGeometry(kind), printedMaterials().coin);
  m.name = `coin ${kind}`;
  m.position.set(x, FLOOR + on + (t / 2) * Math.cos(tilt) + r * Math.sin(Math.abs(tilt)), z);
  m.rotation.set(crest ? Math.PI : 0, yaw, tilt, 'YXZ');
  return m;
}

/** A short, uneven stack of `n` coins of a kind standing at (x, z), `on` over the paper where it stands on the edge of a note. */
function coinStack(kind: CoinKind, n: number, x: number, z: number, on = 0): THREE.Mesh {
  const m = new THREE.Mesh(stackGeometry(kind, n), printedMaterials().coin);
  m.name = `stack ${kind}`;
  m.position.set(x, FLOOR + on, z);
  return m;
}

/** A bundle of `count` notes on what it rests on at (x, z): the sheets as a block, a red rubber band round the middle and the top note a little askew. */
function noteBundle(kind: NoteKind, count: number, x: number, on: number, z: number, yaw = 0, roll = 0, pitch = 0): THREE.Group {
  const mats = printedMaterials();
  const g = new THREE.Group();
  g.name = `bundle ${kind}`;
  const h = NOTE.sheet * count;
  g.add(new THREE.Mesh(bundleGeometry(kind, count - 1), mats.note));
  const top = new THREE.Mesh(noteGeometry(kind, { curl: 0.0015 }), mats.note); // the last note on, not squared up with the rest
  top.position.set(0.002, h - NOTE.sheet + 0.0002, -0.0015);
  top.rotation.y = 0.05;
  g.add(top);
  g.add(box(0.005, h + 0.0009, NOTE.wide + 0.0009, mats.band, 0, (h + 0.0009) / 2 - 0.0002, 0)); // a thin band over the askew top note and round the sides
  g.position.set(x, FLOOR + on, z);
  // Tipped as it came to rest on what is under it: `roll` about its length (its +z side down), `pitch` along it (its +x end up).
  g.rotation.set(roll, yaw, pitch, 'YXZ');
  return g;
}

/** A loose note lying on what it rests on at (x, z), curled as `lie` says. */
function looseNote(kind: NoteKind, x: number, on: number, z: number, yaw: number, lie: NoteLie): THREE.Mesh {
  const m = new THREE.Mesh(noteGeometry(kind, lie), printedMaterials().note);
  m.name = `note ${kind}`;
  m.position.set(x, FLOOR + on, z);
  m.rotation.y = yaw;
  return m;
}

/** A note stood up on its long edge at (x, z), its foot `on` over the paper, its face to the front (+x) and leaning back `lean` radians. */
function standingNote(kind: NoteKind, x: number, on: number, z: number, yaw: number, lean: number): THREE.Mesh {
  const g = noteGeometry(kind, { curl: 0.005 }); // bowed along its length, as a note stood on its edge sags
  // Lying, its face is up (+y), its length along x and the picture's top towards -z: stood up, the face looks to +x, the top is up and it reads left to right from the front.
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)));
  g.translate(0, NOTE.wide / 2, 0);
  g.rotateZ(lean);
  const m = new THREE.Mesh(g, printedMaterials().note);
  m.name = `note ${kind} standing`;
  m.position.set(x, FLOOR + on, z);
  m.rotation.y = yaw;
  return m;
}

/**
 * The layers of what is in the tin, from a coin or two (0) to notes over the rim (4); each one is added to the ones before it. Every piece lies
 * where it always has (tests/moneyTin.test.js holds each step's pieces and places); only how each is drawn changed with #1390.
 */
function buildLayers(): THREE.Group[] {
  const mid = TIN.deep / 2;
  const layers: THREE.Group[] = [];
  // Each piece lies on what is under it (a fifth of a millimetre clear of anything but the paper), a tipped coin with its low edge on the
  // paper and turned to lean on what it is half over, and a bundle tipped as it would settle; each was found by dropping the pieces in turn
  // onto those under them, and tests/moneyTin.test.js holds every two that overlap one wholly over the other and each resting on something.
  const l0 = new THREE.Group(); // a coin or two on the paper, the last half over the silver
  l0.add(coin('copper', mid - 0.03, -0.05, { yaw: 0.4 }), coin('silver', mid + 0.02, -0.06, { yaw: 1.2, crest: true }), coin('copper', mid, -0.055, { tilt: 0.155, yaw: 0.8 }));
  layers.push(l0);
  const l1 = new THREE.Group(); // change scattered over the floor, two coins on the note
  l1.add(
    coin('silver', mid - 0.03, 0.04, { on: 0.00035, tilt: -0.04, yaw: 0.9 }),
    coin('pound', mid + 0.02, 0.06, { on: 0.0012, yaw: 4.1, crest: true }),
    coin('copper', mid + 0.04, -0.02, { yaw: 2.2, crest: true }),
    coin('silver', mid - 0.04, -0.01, { tilt: 0.06, yaw: 5.3 }),
    coin('pound', mid, 0.0, { yaw: 0.3 }),
    coin('copper', mid + 0.05, 0.03, { tilt: 0.15, yaw: 3.1 }), // its low edge on the paper, leaning on the note's end
  );
  // Clear of the paper it lies on, so the two never fight, and nearly flat, as the stacks stood on its end since would press it.
  l1.add(looseNote('brown', mid - 0.005, 0.0002, 0.06, 0.25, { curl: 0.0008, corner: 0.009 }));
  layers.push(l1);
  const l2 = new THREE.Group(); // stacks of coins, the first three on the end of the brown note, and two notes over the first few coins
  l2.add(coinStack('pound', 9, mid - 0.04, 0.085, 0.0014), coinStack('silver', 6, mid - 0.015, 0.1, 0.00085), coinStack('copper', 11, mid + 0.02, 0.09, 0.00095), coinStack('silver', 5, mid + 0.05, 0.1, 0.0003));
  // The brown ten was folded in half once and still has the crease; it lies over the blue five.
  l2.add(looseNote('blue', mid + 0.005, 0.00485, -0.06, -0.2, { curl: 0.0015, corner: 0.007 }), looseNote('brown', mid - 0.015, 0.0061, -0.055, 0.3, { curl: 0.002, fold: 0.06 }));
  layers.push(l2);
  const l3 = new THREE.Group(); // bundles of notes, on the change and the loose notes, the blue one on the first brown one
  l3.add(
    noteBundle('brown', 8, mid - 0.01, 0.0109, -0.045, 0.1, 0, 0.05),
    noteBundle('blue', 6, mid + 0.005, 0.0178, -0.048, -0.15, 0, 0.05),
    noteBundle('brown', 10, mid + 0.01, 0.0047, 0.03, 0.2, -0.05),
  );
  layers.push(l3);
  const l4 = new THREE.Group(); // piled over the rim, and three notes stood up among the bundles
  // The first lies across the blue bundle and the last brown one, tipped between them; the other two each lie half on it and slump off its
  // edge.
  l4.add(
    noteBundle('brown', 14, mid - 0.005, 0.0187, 0.0, -0.1, 0.2, 0.05),
    noteBundle('blue', 12, mid + 0.008, 0.0347, -0.03, 0.2, -0.15),
    noteBundle('brown', 12, mid, 0.0272, 0.04, -0.15, 0.3, -0.1),
  );
  // Each stood note pushed down into the pile, its foot under the top of what is under it along all its length but the last's end, which
  // sticks out past the pile's edge; the tin with its lid on stays under 10 cm (the first test in tests/moneyTin.test.js), so they stand no
  // higher.
  l4.add(standingNote('brown', mid - 0.02, 0.026, 0.02, 0.12, 0.28), standingNote('blue', mid + 0.025, 0.029, -0.02, -0.1, 0.35), standingNote('brown', mid, 0.025, 0.05, 0.41, 0.32));
  layers.push(l4);
  return layers;
}

/**
 * Builds the tin: the body (walls, base, rolled rim, paper liner), the lid on its hinge, and the contents. Returns { group, lid, layers, setLevel,
 * setOpen }. The origin is the middle of the tin's base.
 */
export function buildTin(): MoneyTin {
  const { long, deep, high, wall, lidHigh, lip } = TIN;
  const group = new THREE.Group();
  group.name = 'money-tin';
  const body = new THREE.Group();
  body.position.x = -deep / 2; // the body's own frame runs 0..deep from the back
  group.add(body);
  // Walls: four sheets, the front and back a sheet longer so no corner is open; a base; a paper liner on the floor.
  body.add(box(deep, high, wall, MATS.tin, deep / 2, high / 2, -long / 2 + wall / 2), box(deep, high, wall, MATS.tin, deep / 2, high / 2, long / 2 - wall / 2));
  body.add(box(wall, high, long, MATS.tin, wall / 2, high / 2, 0), box(wall, high, long, MATS.tin, deep - wall / 2, high / 2, 0));
  body.add(box(deep, wall, long, MATS.tin, deep / 2, wall / 2, 0));
  // The liner lies on the base bead's top, which fills the tin's foot: under it, the paper and anything on it were hidden (#1390).
  body.add(box(deep - 2 * wall - 0.004, LINER, long - 2 * wall - 0.004, MATS.liner, deep / 2, FLOOR - LINER / 2, 0));
  // A rolled rim round the top and a bead round the base: bare steel, proud of the wall.
  const rim = 0.006;
  body.add(box(deep + 0.002, rim, rim, MATS.rim, deep / 2, high - rim / 2, -long / 2 + 0.0005), box(deep + 0.002, rim, rim, MATS.rim, deep / 2, high - rim / 2, long / 2 - 0.0005));
  body.add(box(rim, rim, long + 0.002, MATS.rim, 0.0005, high - rim / 2, 0), box(rim, rim, long + 0.002, MATS.rim, deep - 0.0005, high - rim / 2, 0));
  body.add(box(deep + 0.004, BEAD, long + 0.004, MATS.rim, deep / 2, BEAD / 2, 0));
  // The contents.
  const layers = buildLayers();
  for (const l of layers) body.add(l);
  // The lid: a plate with a skirt, hinged on the back top edge, printed on top.
  const lid = new THREE.Group();
  lid.name = 'tin-lid';
  lid.position.set(-deep / 2, high, 0); // the hinge
  const lidBody = new THREE.Group();
  lidBody.position.set(deep / 2, 0, 0); // the lid's frame: its middle above the hinge's front
  lid.add(lidBody);
  const topY = lidHigh - 0.003;
  lidBody.add(box(deep + 0.008, 0.003, long + 0.008, MATS.tin, 0, topY, 0));
  const skirt = 0.003;
  lidBody.add(box(deep + 0.008, lip, skirt, MATS.tin, 0, topY - lip / 2, -(long + 0.008) / 2 + skirt / 2), box(deep + 0.008, lip, skirt, MATS.tin, 0, topY - lip / 2, (long + 0.008) / 2 - skirt / 2));
  lidBody.add(box(skirt, lip, long + 0.008, MATS.tin, -(deep + 0.008) / 2 + skirt / 2, topY - lip / 2, 0), box(skirt, lip, long + 0.008, MATS.tin, (deep + 0.008) / 2 - skirt / 2, topY - lip / 2, 0));
  // The picture reads along the tin's long side, its top towards the back: the plane's x runs along -z (to your right as you face the wall), its y towards -x.
  const label = new THREE.Mesh(new THREE.PlaneGeometry(long - 0.01, deep - 0.01), printedMaterials().label);
  label.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
  label.position.set(0, topY + 0.0022, 0); // 0.7 mm clear of the plate's top face (at +0.0015), and drawn over it, so the two never flicker as the lid turns
  lidBody.add(label);
  lidBody.add(box(deep + 0.01, 0.002, 0.006, MATS.rim, 0, topY + 0.002, -(long + 0.008) / 2 + 0.003), box(deep + 0.01, 0.002, 0.006, MATS.rim, 0, topY + 0.002, (long + 0.008) / 2 - 0.003));
  // A hinge barrel on the back edge.
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, long * 0.6, 12), MATS.rim);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.002, 0);
  lid.add(barrel);
  group.add(lid);

  let openness = 0;
  let level = 0;
  // The contents only show once the lid has lifted (the top step is piled higher than the shut lid), and the top step's notes, stood up over the
  // rim, only once it has risen clear of them, so they never show through it as it comes up.
  const show = (): void => layers.forEach((l, i) => (l.visible = openness > (i === TOP_STEP ? TOP_CLEAR : 0.02) && i <= level));
  const api: MoneyTin = {
    group,
    lid,
    layers,
    /** Sets which contents belong in the tin for a level from tinLevel(): layers 0..level (they show when the lid is up). */
    setLevel(l: number) {
      level = l;
      show();
    },
    /** 0 shut to 1 open. */
    setOpen(t: number) {
      openness = Math.max(0, Math.min(1, t));
      lid.rotation.z = openness * TIN.open;
      show();
    },
    get openness() {
      return openness;
    },
  };
  api.setLevel(0);
  return api;
}
