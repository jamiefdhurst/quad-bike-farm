import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import { grime, seeded } from './toolModels.ts';
import { TOOL_SHAPES } from './toolShapes.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';

const LENGTH = 0.5;
const DEPTH = 0.22;
const BODY_H = 0.17; // the box below the trays
const WALL = 0.004; // the pressed steel's thickness
const TRAY_W = 0.104; // each top tray, across: two side by side make the top, with a gap between for the handle's brackets
const TRAY_H = 0.05;
const TRAY_L = LENGTH - 0.012;
const ARM = 0.12; // the cantilever arms, pivot to pivot
const PIVOT_Y = BODY_H - 0.03; // where the arms are pinned to the box's ends
const PIVOT_Z = 0.05; // either side of the middle
const SHUT = -0.45; // the arms' lean (radians from upright, outward positive) with the trays down on the box, and up and out
const OPEN = 1.0;
const TRAY_DROP = -0.048; // the tray's middle below the arm's top pin
const TRAY_OUT = 0.057; // and out from it
const GRIP_Y = 0.255; // the handle's grip above the floor (heldView.ts holds the box by it)

/** Where a side's tray sits (its middle) and how far its arms lean, `t` of the way open (0 shut, 1 open). `side` is -1 or 1 (across z). */
export function trayAt(side: number, t: number): { lean: number, y: number, z: number, pin: { y: number, z: number } } {
  const lean = SHUT + (OPEN - SHUT) * t;
  const end = { y: PIVOT_Y + ARM * Math.cos(lean), z: side * (PIVOT_Z + ARM * Math.sin(lean)) };
  return { lean, y: end.y + TRAY_DROP, z: end.z + side * TRAY_OUT, pin: end };
}

/**
 * Where each tool that lives in the box lies in it (toolKit.ts): in a tray (`tray` -1 or 1) or in the well under them (`tray` 0), along the box
 * (`x`) and across its compartment (`z`), turned in the tray's plane (`turn`). Laid flat, face up, as a tool lies when dropped in.
 */
export const BOX_SLOTS: Record<string, { tray: number, x: number, z: number, turn: number }> = {
  feelerGauge: { tray: -1, x: -0.17, z: 0.012, turn: -1.3 },
  tyreGauge: { tray: -1, x: -0.05, z: 0, turn: 1.75 },
  pliers: { tray: -1, x: 0.12, z: -0.005, turn: -1.5 },
  wireBrush: { tray: 1, x: -0.11, z: -0.008, turn: 1.6 },
  flatScrewdriver: { tray: 1, x: 0.11, z: 0.012, turn: -1.62 },
  spanner13: { tray: 0, x: -0.05, z: -0.06, turn: -1.52 },
  spanner10: { tray: 0, x: -0.1, z: 0.035, turn: 1.66 },
  plugSpanner: { tray: 0, x: 0.13, z: 0.02, turn: -1.45 }, // its tommy bar is too long to lie across a tray
};

/** The box's paint: red, scuffed back to grey steel at the edges, with oily fingerprints and grime. */
function paintTexture(random: () => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the toolbox\'s paint has no 2D canvas');
  ctx.fillStyle = '#b3241c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(${random() < 0.7 ? '120,118,112' : '230,200,190'},${0.25 + random() * 0.4})`;
    ctx.fillRect(random() * 256, random() * 256, 1 + random() * 10, 1 + random() * 2); // chips and scratches through to the steel
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(110,60,30,${0.2 + random() * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(random() * 256, random() * 256, 3 + random() * 8, 2 + random() * 5, random() * 3, 0, Math.PI * 2); // rust coming through a chip
    ctx.fill();
  }
  grime(ctx, 256, 256, random, 14);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** One of the box's two trays: which side, the tray, what lies in it, and its arms. */
interface Tray {
  side: number;
  tray: THREE.Group;
  tools: THREE.Group;
  arms: THREE.Mesh[];
}

/** The toolbox's model, with its trays and the well under them. */
interface ToolboxModel {
  group: THREE.Group;
  trays: Tray[];
  well: THREE.Group;
}

function buildModel(): ToolboxModel {
  const random = seeded(4517);
  const g = new THREE.Group();
  g.name = 'toolbox';
  const red = new THREE.MeshStandardMaterial({ map: paintTexture(random), roughness: 0.45, metalness: 0.4 });
  const worn = new THREE.MeshStandardMaterial({ color: 0x7e1a14, roughness: 0.6, metalness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa6a8aa, roughness: 0.35, metalness: 0.8 });
  const inside = new THREE.MeshStandardMaterial({ color: 0x5a1712, roughness: 0.85, metalness: 0.2 }); // dark and oily in the well
  const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.85 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, name: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.name = name;
    return mesh;
  };

  // The box itself: a floor, four walls of pressed steel, and a rolled lip round the top; open, so the well shows with the trays up.
  // The floor sits between the walls, a hair up off the ground, its top the dark well (a box's faces: +x -x +y -y +z -z).
  const floor = new THREE.Mesh(new THREE.BoxGeometry(LENGTH - 2 * WALL - 0.001, WALL, DEPTH - 2 * WALL - 0.001), [red, red, inside, red, red, red]);
  floor.position.set(0, WALL / 2 + 0.0035, 0);
  floor.name = 'toolbox-floor';
  g.add(floor);
  for (const z of [-1, 1]) g.add(box(LENGTH, BODY_H, WALL, red, 0, BODY_H / 2, z * (DEPTH / 2 - WALL / 2), 'toolbox-side'));
  for (const x of [-1, 1]) g.add(box(WALL, BODY_H - 0.0035, DEPTH - 2 * WALL - 0.0004, red, x * (LENGTH / 2 - WALL / 2), BODY_H / 2 + 0.00175, 0, 'toolbox-end'));
  for (const z of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, LENGTH + 0.008, 8), worn); // rolled over the wall's top edge
    lip.rotation.z = Math.PI / 2;
    lip.position.set(0, BODY_H, z * (DEPTH / 2 - WALL / 2));
    lip.name = 'toolbox-lip';
    g.add(lip);
    g.add(box(LENGTH - 0.06, 0.016, 0.004, worn, 0, BODY_H * 0.42, z * (DEPTH / 2 + 0.0015), 'toolbox-rib')); // pressed strengthening ribs
  }
  // Two latches on the front and a padlock loop.
  for (const x of [-1, 1]) g.add(box(0.03, 0.045, 0.008, steel, x * 0.17, BODY_H - 0.03, DEPTH / 2 + 0.004, 'toolbox-latch'));
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), steel);
  loop.position.set(0, BODY_H - 0.03, DEPTH / 2 + 0.006);
  loop.name = 'toolbox-loop';
  g.add(loop);

  // The handle: two flat brackets up from the box's ends in the gap between the trays, and a black grip across the top.
  for (const x of [-1, 1]) {
    g.add(box(0.016, GRIP_Y - BODY_H + 0.03, 0.004, steel, x * (LENGTH / 2 - 0.02), (GRIP_Y + BODY_H - 0.03) / 2, 0, 'toolbox-bracket'));
    g.add(box(0.03, 0.012, 0.012, steel, x * (LENGTH / 2 - 0.035), GRIP_Y, 0, 'toolbox-bracket-top')); // a clamp round the grip's end
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, LENGTH - 0.1, 12), black);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, GRIP_Y, 0);
  grip.name = 'toolbox-grip';
  g.add(grip);

  // The cantilever trays: each on a pair of arms pinned to the box's ends, so they swing up and out level, side by side over the box when
  // shut. Each is an open tray with a lip, with the tools lying loose in it; its arms are moved by `setOpen`.
  const trays: Tray[] = [];
  for (const side of [-1, 1]) {
    const tray = new THREE.Group();
    tray.name = 'toolbox-tray';
    const trayFloor = new THREE.Mesh(new THREE.BoxGeometry(TRAY_L - 2 * WALL - 0.001, WALL, TRAY_W - 2 * WALL - 0.001), [red, red, inside, red, red, red]);
    trayFloor.position.set(0, -TRAY_H / 2 + WALL / 2 + 0.0035, 0);
    trayFloor.name = 'tray-floor';
    tray.add(trayFloor);
    for (const z of [-1, 1]) tray.add(box(TRAY_L, TRAY_H, WALL, red, 0, 0, z * (TRAY_W / 2 - WALL / 2), 'tray-side'));
    for (const x of [-1, 1]) tray.add(box(WALL, TRAY_H - 0.0035, TRAY_W - 2 * WALL - 0.0004, red, x * (TRAY_L / 2 - WALL / 2), 0.00175, 0, 'tray-end'));
    for (const z of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, TRAY_L + 0.008, 8), worn);
      lip.rotation.z = Math.PI / 2;
      lip.position.set(0, TRAY_H / 2, z * (TRAY_W / 2 - WALL / 2));
      lip.name = 'tray-lip';
      tray.add(lip);
    }
    // A bracket at each end of the tray, up from it to its arms' pins. The two sides' arms are a little apart along the box, so where they
    // cross in the middle shut they pass each other.
    const armX = LENGTH / 2 + 0.006 + (side > 0 ? 0.02 : 0);
    const bw = armX + 0.009 - TRAY_L / 2; // to the middle of the outer arm
    for (const x of [-1, 1]) {
      tray.add(box(bw, -TRAY_DROP + 0.01, 0.004, steel, x * (TRAY_L / 2 + bw / 2), (-TRAY_DROP + 0.01) / 2 - 0.004, -side * (TRAY_OUT + 0.002), 'tray-bracket'));
    }
    const tools = new THREE.Group();
    tools.name = 'tray-tools';
    tools.position.y = -TRAY_H / 2 + WALL + 0.0035; // on the tray's floor
    tray.add(tools);
    g.add(tray);
    // The arms: two at each end, pinned one above the other to the box's end and to the tray's bracket, so the tray stays level as they
    // swing (a parallelogram).
    const arms: THREE.Mesh[] = [];
    for (const x of [-1, 1]) {
      for (const k of [0, 1]) {
        const arm = box(0.007, ARM + 0.012, 0.012, steel, 0, 0, 0, 'toolbox-arm');
        arm.geometry.translate(0, ARM / 2, 0);
        arm.userData.base = { x: x * (armX + k * 0.009), y: PIVOT_Y - k * 0.03, z: side * PIVOT_Z };
        g.add(arm);
        arms.push(arm);
        const reach = armX + k * 0.009 - LENGTH / 2 + 0.002; // from inside the box's end out to the middle of its arm
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, reach, 8), steel);
        pin.rotation.z = Math.PI / 2;
        pin.position.set(x * (LENGTH / 2 - 0.002 + reach / 2), PIVOT_Y - k * 0.03, side * PIVOT_Z);
        pin.name = 'toolbox-pin';
        g.add(pin);
      }
    }
    trays.push({ side, tray, tools, arms });
  }
  const well = new THREE.Group();
  well.name = 'toolbox-well-tools';
  well.position.y = WALL + 0.0035; // on the box's floor
  g.add(well);
  g.userData.trays = trays;
  g.userData.well = well;

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  const built = { group: g, trays, well };
  setTrays(built, 0);
  return built;
}

/** A tool laid flat, face up, its length along the slot and its middle on it, resting on the floor under it. */
export function layFlat(m: THREE.Object3D, id: string): void {
  const shape = TOOL_SHAPES[id];
  m.rotation.set(-Math.PI / 2, 0, 0, 'XYZ'); // its +y (the length) goes to -z, its face (+z) up
  m.position.set(0, shape.thick, shape.len / 2);
}

/** Moves the trays and their arms `t` of the way open. */
function setTrays(model: ToolboxModel, t: number): void {
  for (const { side, tray, arms } of model.trays) {
    const at = trayAt(side, t);
    tray.position.set(0, at.y, at.z);
    for (const arm of arms) {
      const b = arm.userData.base;
      arm.position.set(b.x, b.y, b.z);
      arm.rotation.set(side * at.lean, 0, 0); // leaning out across z: a turn about x turns +y towards +z
    }
  }
}

/**
 * A red metal toolbox. It sits on the ground until picked up, then rides low
 * in front of the camera (you can't carry it and the jerry can at once). Take
 * it to a quad that's switched off to tinker with it (see workshop.js).
 */
export class Toolbox {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare built: ToolboxModel;
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;
  declare held: boolean;
  declare open: number;
  declare opening: boolean;
  declare toolModels: Record<string, THREE.Object3D> | undefined;
  declare inBox: Set<string> | undefined;
  declare carried?: boolean; // set while a girl carries it off (game.js carryThing)

  constructor({ scene, world, position, yaw = 0 }: { scene: THREE.Object3D, world: ItemWorld, position: GroundSpot, yaw?: number }) {
    this.scene = scene;
    this.world = world;
    this.built = buildModel();
    this.model = this.built.group;
    this.proxy = new THREE.Mesh(
      new THREE.BoxGeometry(LENGTH + 0.15, 0.45, DEPTH + 0.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.proxy.position.y = 0.18;
    this.model.add(this.proxy);
    this.held = false;
    this.open = 0; // how far the trays are up and out, 0..1
    this.opening = false; // where they are going
    this.putDown(position, yaw);
  }

  /** Opens the trays, or shuts them; they swing over a moment (`update`). */
  setOpen(open: boolean): void {
    this.opening = open;
  }

  /** Swings the trays towards open or shut. */
  update(dt: number): void {
    const to = this.opening ? 1 : 0;
    if (this.open === to) return;
    this.open = to > this.open ? Math.min(1, this.open + dt * 2.5) : Math.max(0, this.open - dt * 2.5);
    setTrays(this.built, this.open);
    this.showLoose();
  }

  /** The tray on `side` (-1 or 1), or the well under them for 0. */
  holderFor(tray: number): THREE.Group {
    if (tray === 0) return this.built.well;
    const found = this.built.trays.find((t) => t.side === tray);
    if (!found) throw new TypeError(`the toolbox has no tray on side ${tray}`);
    return found.tools;
  }

  /** Lays each of `models` (tool id -> model) that is in the box in its place in a tray or the well, and lets go of any that aren't. */
  holdTools(models: Record<string, THREE.Object3D>, inBox: Iterable<string>): void {
    this.toolModels = models;
    const boxed = new Set(inBox);
    this.inBox = boxed;
    for (const [id, m] of Object.entries(models)) {
      const slot = BOX_SLOTS[id];
      if (!slot || !boxed.has(id)) {
        if (m.parent?.userData?.boxSlot) m.parent.remove(m);
        continue;
      }
      const holder = this.holderFor(slot.tray);
      let wrap = holder.children.find((c) => c.userData.boxSlot === id);
      if (!wrap) {
        wrap = new THREE.Group();
        wrap.userData.boxSlot = id;
        wrap.position.set(slot.x, 0, slot.z);
        wrap.rotation.y = slot.turn;
        holder.add(wrap);
      }
      layFlat(m, id);
      wrap.add(m);
    }
    this.showLoose();
  }

  /** The tools in it show only with the trays up, so none pokes through a shut box. */
  showLoose(): void {
    for (const id of this.inBox ?? []) {
      const m = this.toolModels?.[id];
      if (m?.parent?.userData?.boxSlot) m.visible = this.open > 0.05;
    }
  }

  putDown(position: GroundSpot, yaw: number): void {
    this.held = false;
    this.scene.add(this.model);
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  /** Carried by the handle, low and to the right, where the jerry can goes. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    this.opening = false;
    this.open = 0;
    setTrays(this.built, 0);
    this.showLoose();
    camera.add(this.model);
    holdInView(this.model, 'toolbox'); // its grip just out of shot (heldView.ts)
  }
}
