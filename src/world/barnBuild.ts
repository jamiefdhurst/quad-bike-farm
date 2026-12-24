import * as THREE from 'three';
import { barnShape, barnFrame, isBarnData } from './barn.ts';
import { buildJack, buildAxleStand } from '../workshop/jackModel.ts';
import { buildDesk, DESK } from '../workshop/deskModel.ts';
import { buildBayKit, buildGully, gullyPlace, GULLY } from './bayKit.ts';
import { buildWideShell, barnFrameZs } from './barnWide.ts';
import { timberTexture } from './kits/timber.ts';
import { concreteTexture } from './kits/concrete.ts';
import type { BuildContext } from './buildContext.ts';
import type { BarnAdd } from './barnWide.ts';
import type { BarnLayout } from './barn.ts';
import type { Bay } from './bayKit.ts';

type Spot = { x: number, z: number, yaw: number };

/** The barn's own things the builder draws, in the barn's frame (`layout.barnLocal`, or the layout itself when the barn is not turned). */
interface BarnOwn {
  bench: { x: number, z: number, length: number, depth: number, height: number };
  bay?: Bay | null;
  bay2?: Bay | null;
  desk?: Spot | null;
  jack: Spot;
  axleStands: Spot[];
  shed?: { pit?: { x: number, z: number, halfX: number, halfZ: number } | null } | null;
  jumperRail?: { x: number, z: number } | null;
}

/** What the barn's builder reads of the layout: the barn and its own things. */
export type BarnBuildLayout = BarnLayout & BarnOwn & { barnLocal?: BarnOwn | null };

/** Whether `layout` has the barn and its own things for the builder (they come from the barn's plan untyped by key, so they are checked here). */
export const isBarnBuildLayout = (layout: object): layout is BarnBuildLayout =>
  'barn' in layout && isBarnData(layout.barn) && 'bench' in layout && 'jack' in layout && 'axleStands' in layout && Array.isArray(layout.axleStands);

// Draws the barn (the shape and numbers are in barn.js): the one building's walls, roof and doors (barnWide.ts), a concrete floor with the
// inspection pit cut through it, the workbench, the bays, the desk and the bulbs. All procedural, so there are no model files for it.

/** m: the barn floor's slab, its top over the flattened ground (what stands on the floor lies on this, #1525) and how thick it is. */
export const SLAB_TOP = 0.011;
const SLAB_DEPTH = 0.03;

/**
 * Builds the barn and its colliders. Returns { group, light, bulb, lights, bulbs, floorY, pitPlug } (each light is a bulb's glow, dimmed to nothing by day).
 *
 * It is all drawn in the barn's own frame (the one it has at yaw 0 about its anchor: `layout.barnLocal` has its things there), inside a group that
 * stands at the anchor turned by the barn's yaw (#682), and the colliders are put through the same turn.
 */
export interface BarnShed {
  group: THREE.Group;
  light: THREE.PointLight;
  bulb: THREE.Mesh;
  light2: THREE.PointLight | null;
  bulb2: THREE.Mesh | null;
  lights: THREE.PointLight[];
  bulbs: THREE.Mesh[];
  floorY: number;
  pitPlug: THREE.Group | null;
  shadowLamps: THREE.SpotLight[];
}

export function buildBarnShed({ scene, layout: worldLayout, heights, fixedBox: fixedWorldBox, random }: Pick<BuildContext, 'scene' | 'heights' | 'fixedBox' | 'random'> & { layout: BarnBuildLayout }): BarnShed {
  const layout = { ...worldLayout, ...worldLayout.barnLocal };
  const frame = barnFrame(worldLayout);
  const shape = barnShape(layout);
  const { outer, wallHeight } = shape;
  const floorY = heights.heightAt(shape.x, shape.z);
  const fixedBox = (x: number, y: number, z: number, hx: number, hy: number, hz: number, rotY = 0) => {
    const p = frame.toWorld(x, z);
    return fixedWorldBox(p.x, y, p.z, hx, hy, hz, rotY + frame.yaw);
  };
  const pivot = new THREE.Group(); // at the anchor, turned: what is inside is placed as it would be unturned
  pivot.name = 'barn';
  pivot.position.set(shape.x, 0, shape.z);
  pivot.rotation.y = frame.yaw;
  const group = new THREE.Group();
  group.position.set(-shape.x, 0, -shape.z);
  pivot.add(group);
  scene.add(pivot);

  const sizeX = outer.maxX - outer.minX;
  const sizeZ = outer.maxZ - outer.minZ;

  const boards = (repeat: number[]) => timberTexture(random, 'boards', '#7d2a22', { repeat });
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.8 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.5, metalness: 0.7 });
  const add: BarnAdd = (mesh, x, y, z, { cast = true, receive = true } = {}) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
    return mesh;
  };
  const box = (sx: number, sy: number, sz: number, mat: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);

  // Floor: a slab just proud of the flattened ground (its top SLAB_TOP over it). It has no polygon offset (#1409): drawn pulled towards the camera, it hid the
  // lowest two points of everything standing on it, so the bays' kerbs sank and their drip trays went from a few metres off. The ground under it is 11 mm
  // down, which the depth buffer tells apart out to about 90 m, and the walls hide the floor from further than that.
  // The inspection pit's opening is cut through it (workshop/shedModels.ts builds the trench below); `pitPlug` fills the hole while the pit isn't bought.
  const floorMat = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'floor', { repeat: [4 / sizeX, 4 / sizeZ] }), roughness: 0.95 });
  const slabMesh = (path: THREE.Shape) => {
    const geometry = new THREE.ExtrudeGeometry(path, { depth: SLAB_DEPTH, bevelEnabled: false });
    geometry.rotateX(-Math.PI / 2); // drawn in (x, -z), then laid down: the picture runs in metres, so the concrete is the same size on every piece
    const mesh = new THREE.Mesh(geometry, floorMat);
    mesh.name = 'barnSlab';
    mesh.position.y = floorY + SLAB_TOP - SLAB_DEPTH;
    mesh.receiveShadow = true;
    return mesh;
  };
  const rectOn = <P extends THREE.Path>(path: P, minX: number, maxX: number, minZ: number, maxZ: number): P => {
    path.moveTo(minX, -minZ);
    path.lineTo(maxX, -minZ);
    path.lineTo(maxX, -maxZ);
    path.lineTo(minX, -maxZ);
    return path;
  };
  const slabShape = rectOn(new THREE.Shape(), shape.x - sizeX / 2 + 0.01, shape.x + sizeX / 2 - 0.01, shape.z - sizeZ / 2 + 0.01, shape.z + sizeZ / 2 - 0.01);
  const pit = layout.shed?.pit;
  let pitPlug: THREE.Group | null = null;
  if (pit) {
    const [x0, x1, z0, z1] = [pit.x - pit.halfX, pit.x + pit.halfX, pit.z - pit.halfZ, pit.z + pit.halfZ];
    slabShape.holes.push(rectOn(new THREE.Path(), x0, x1, z0, z1));
    pitPlug = new THREE.Group(); // at the anchor, turned, like the barn, but outside its group, which is merged for drawing (farDetail.ts): shown and hidden on its own
    pitPlug.position.set(shape.x, 0, shape.z);
    pitPlug.rotation.y = frame.yaw;
    const inner = new THREE.Group();
    inner.position.set(-shape.x, 0, -shape.z);
    inner.add(slabMesh(rectOn(new THREE.Shape(), x0, x1, z0, z1)));
    pitPlug.add(inner);
    scene.add(pitPlug);
  }
  // The gully by the doors: a square cut in the slab under the grate's frame, so its sump lies below the floor's top (bayKit.ts, #1409).
  const gully = gullyPlace(shape.door);
  slabShape.holes.push(rectOn(new THREE.Path(), gully.x - GULLY.hole / 2, gully.x + GULLY.hole / 2, gully.z - GULLY.hole / 2, gully.z + GULLY.hole / 2));
  group.add(slabMesh(slabShape));
  group.add(buildGully({ ...gully, groundY: floorY }));

  // The barn's walls, roof and doors (barnWide.ts).
  buildWideShell({ shape, layout, floorY, random, group, add, box, fixedBox, boards, white, timber, steel });

  // The workbench along the north wall: a thick top, four legs and a shelf, with a vice at one end.
  const b = layout.bench;
  const benchTop = floorY + b.height;
  // The top is separate planks with a hairline between them, on a frame of rails; legs have a cross brace and the shelf is slatted.
  const plankMats = [0x7a5a3a, 0x72532f, 0x82623f].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  const planks = 5;
  const plankD = b.depth / planks;
  for (let i = 0; i < planks; i++) {
    add(box(b.length + 0.06, 0.055, plankD - 0.006, plankMats[i % 3]), b.x, benchTop - 0.0275, b.z - b.depth / 2 + plankD * (i + 0.5));
  }
  const legX = b.length / 2 - 0.08;
  const legZ = b.depth / 2 - 0.08;
  add(box(b.length - 0.1, 0.1, 0.04, timber), b.x, benchTop - 0.1, b.z + legZ); // front and back aprons
  add(box(b.length - 0.1, 0.1, 0.04, timber), b.x, benchTop - 0.1, b.z - legZ);
  for (const sx of [-1, 1]) {
    add(box(0.04, 0.1, b.depth - 0.12, timber), b.x + sx * legX, benchTop - 0.1, b.z); // end rails
    for (const sz of [-1, 1]) add(box(0.08, b.height - 0.06, 0.08, timber), b.x + sx * legX, floorY + (b.height - 0.06) / 2, b.z + sz * legZ);
    // Diagonal brace between the legs at each end.
    const brace = box(0.035, 0.6, 0.035, timber);
    brace.rotation.x = Math.atan2(b.depth - 0.2, 0.45);
    add(brace, b.x + sx * legX, floorY + 0.5, b.z);
  }
  for (let i = 0; i < 4; i++) add(box(b.length - 0.1, 0.03, (b.depth - 0.1) / 4 - 0.01, timber), b.x, floorY + 0.3, b.z - (b.depth - 0.1) / 2 + ((b.depth - 0.1) / 4) * (i + 0.5));
  // Vice at the right-hand end, bolted to the front edge: a cast iron body with a fixed jaw, a moving jaw on a slide bar, a screw
  // running out of the back and a T handle with ball ends, the jaws open a hand's width.
  const vx = b.x + b.length / 2 - 0.3;
  const vz = b.z + b.depth / 2 - 0.1;
  const vice = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x2f4a5c, roughness: 0.55, metalness: 0.55 });
  const jawFace = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6, metalness: 0.8 });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(...rot);
    m.castShadow = m.receiveShadow = true;
    vice.add(m);
    return m;
  };
  part(new THREE.BoxGeometry(0.16, 0.025, 0.2), iron, 0, 0.0125, 0); // base plate with four bolt heads
  for (const [bx, bz] of [[-0.06, -0.08], [0.06, -0.08], [-0.06, 0.08], [0.06, 0.08]]) part(new THREE.CylinderGeometry(0.01, 0.01, 0.008, 6), steel, bx, 0.029, bz);
  part(new THREE.BoxGeometry(0.12, 0.09, 0.16), iron, -0.02, 0.07, 0); // the body and fixed jaw
  part(new THREE.BoxGeometry(0.03, 0.05, 0.14), iron, -0.095, 0.115, 0); // fixed jaw standing proud of the body
  part(new THREE.BoxGeometry(0.006, 0.04, 0.12), jawFace, -0.078, 0.115, 0);
  part(new THREE.BoxGeometry(0.03, 0.05, 0.14), iron, -0.02 + 0.2 * 0.5 - 0.02, 0.115, 0); // moving jaw, a hand's width off the fixed one
  part(new THREE.BoxGeometry(0.006, 0.04, 0.12), jawFace, -0.02 + 0.2 * 0.5 - 0.037, 0.115, 0);
  part(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), steel, 0.03, 0.095, 0, [0, 0, Math.PI / 2]); // slide bar
  part(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 8), steel, 0.15, 0.115, 0, [0, 0, Math.PI / 2]); // the screw, out the back
  part(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 6), steel, 0.2, 0.115, 0, [Math.PI / 2, 0, 0]); // T handle across it
  for (const sz of [-1, 1]) part(new THREE.SphereGeometry(0.014, 8, 6), steel, 0.2, 0.115, sz * 0.13);
  vice.position.set(vx, benchTop, vz);
  group.add(vice);
  // Things on the top: an oil can, two jars of screws and a dark rag.
  const redPaint = new THREE.MeshStandardMaterial({ color: 0xb3201a, roughness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfd6d0, roughness: 0.15, transparent: true, opacity: 0.55 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), redPaint);
  add(can, b.x - b.length / 2 + 0.35, benchTop + 0.07, b.z - 0.1);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.09, 6), steel);
  spout.rotation.z = -0.9;
  add(spout, b.x - b.length / 2 + 0.4, benchTop + 0.18, b.z - 0.1, { cast: false });
  for (let i = 0; i < 2; i++) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 12), glass), b.x + i * 0.16, benchTop + 0.055, b.z - 0.2, { cast: false });
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.015, 12), steel), b.x + i * 0.16, benchTop + 0.118, b.z - 0.2, { cast: false });
  }
  const rag = box(0.22, 0.015, 0.16, new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 1 }));
  rag.rotation.y = 0.4;
  add(rag, b.x + b.length / 2 - 1.1, benchTop + 0.008, b.z + 0.05, { cast: false });
  // The tool board over it is its own (workshop/toolBoardModel.ts, #517).
  fixedBox(b.x, floorY + b.height / 2, b.z, b.length / 2, b.height / 2, b.depth / 2);
  // The bays for working on a quad: a wheel stop, corner kerbs, an oil stain and a drip tray each, with no paint on the floor (bayKit.ts, #404).
  group.add(buildBayKit({ bays: [layout.bay, layout.bay2].filter((bay): bay is Bay => !!bay), floorY: floorY + SLAB_TOP, random })); // on the slab, not under it (#1409)
  if (layout.desk) {
    // The farm desk and its stool, against the back wall by the boards (the new barn's).
    const desk = buildDesk(random);
    desk.position.set(layout.desk.x, floorY, layout.desk.z);
    desk.rotation.y = layout.desk.yaw;
    group.add(desk);
    fixedBox(layout.desk.x, floorY + DESK.height / 2, layout.desk.z, DESK.depth / 2, DESK.height / 2, DESK.length / 2);
  }
  if (layout.bay2) {
    // A trolley jack and a pair of axle stands wait beside the big bay.
    const jack = buildJack();
    jack.position.set(layout.jack.x, floorY, layout.jack.z);
    jack.rotation.y = layout.jack.yaw;
    group.add(jack);
    for (const st of layout.axleStands) {
      const stand = buildAxleStand();
      stand.position.set(st.x, floorY, st.z);
      stand.rotation.y = st.yaw;
      group.add(stand);
    }
  }

  // Fluorescent battens, which come on in the gloom: a twin-tube fitting 1.5 m long in every bay between the portal frames but the two end ones, in two
  // rows either side of the doors' line, running along the barn and hung on two wires each from the purlins, so none is behind a tie. They share three
  // lights (the shaders count every light in the scene). The opal diffuser under each is what game.ts lights (`bulbs`), in its `userData.lit` colour: two
  // have had their tubes changed for newer, cooler white ones.
  const frames = [outer.minZ, ...barnFrameZs(outer), outer.maxZ];
  const bayMids = frames.slice(1).map((z, i) => (z + frames[i]) / 2).slice(1, -1); // not the end bays
  const bulbAt = bayMids.flatMap((z) => [-3.2, 3.2].map((x) => ({ x: shape.x + x, y: floorY + wallHeight + 0.3 - Math.abs(x) * 0.05, z })));
  const housing = new THREE.MeshStandardMaterial({ color: 0xe4e2dc, roughness: 0.6 });
  const BATTEN = 1.5;
  const bulbs = bulbAt.map((p) => {
    add(box(0.11, 0.06, BATTEN, housing), p.x, p.y + 0.05, p.z, { cast: false, receive: false }); // the steel body
    for (const dz of [-1, 1]) add(box(0.124, 0.058, 0.02, housing), p.x, p.y + 0.041, p.z + dz * (BATTEN / 2), { cast: false, receive: false }); // its end caps
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, BATTEN - 0.03, 12, 1, false, Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
    diffuser.rotation.x = -Math.PI / 2; // lying along the batten, its round side down
    diffuser.name = 'lens';
    diffuser.userData.lit = 0xfff1c9; // the old tubes' warm white
    add(diffuser, p.x, p.y + 0.025, p.z, { cast: false, receive: false });
    const wire = 1.8; // up to the purlins, 1.8 m above
    for (const dz of [-1, 1]) add(box(0.006, wire, 0.006, steel), p.x, p.y + 0.08 + wire / 2, p.z + dz * (BATTEN / 2 - 0.15), { cast: false, receive: false });
    return diffuser;
  });
  for (let k = 0; k < 2; k++) bulbs[Math.floor(random() * bulbs.length)].userData.lit = 0xf4f8ff; // replaced tubes: a cooler white (the same one twice leaves one)
  const lights = [-9, 0, 9].map((z) => ({ x: shape.x, y: bulbAt[0].y, z: shape.z + z })).map((p) => {
    const l = new THREE.PointLight(0xffe2b0, 0, 15, 1.6);
    l.position.set(p.x, p.y - 0.15, p.z);
    group.add(l);
    return l;
  });
  // Two spotlights cast the lamps' shadows (#465), each straight down from a batten, the bench end's over the bench and the doors' end's in from the
  // jumper rail, so between them the bench and its shelf and tool board, the bottle shelf, the desk, both bays, the pit, the parked vehicles, the
  // jumper rail and the helmet hooks all stand in the full light of a cone (`tests/barnOne.test.js`). A pass each, where a point light would take
  // six. The three point lights stay, as a cone can't light the roof above it: game.ts gives the spots a share of the light (`lampShadowShare`)
  // and the points the rest. The spots cast from the start (a light that starts casting later recompiles every shader) and their shadows are
  // redrawn only while the lamps are lit and you are near (`lampShadowLive`).
  const aims: Array<[number, { x: number, z: number } | null | undefined]> = [[0, layout.bench && { x: layout.bench.x, z: layout.bench.z + 4 }], [2, layout.jumperRail && { x: layout.jumperRail.x, z: layout.jumperRail.z - 3 }]];
  const shadowLamps: THREE.SpotLight[] = [];
  for (const [i, aim] of aims) if (aim && lights[i]) shadowLamps.push(shadowLampOver(lights[i], bulbAt, aim));

  return { group: pivot, light: lights[0], bulb: bulbs[0], light2: lights[1] ?? null, bulb2: bulbs[1] ?? null, lights, bulbs, floorY, pitPlug, shadowLamps };

  function shadowLampOver(point: THREE.PointLight, battens: Array<{ x: number, y: number, z: number }>, aim: { x: number, z: number }): THREE.SpotLight {
    const near = battens.reduce((a, b) => (Math.hypot(b.x - aim.x, b.z - aim.z) < Math.hypot(a.x - aim.x, a.z - aim.z) ? b : a));
    const spot = new THREE.SpotLight(point.color, 0, point.distance, 1.32, 0.1, point.decay); // full light to 68 degrees off straight down, soft to 76
    spot.name = 'barnShadowLamp';
    spot.position.set(near.x, near.y - 0.1, near.z);
    spot.target.position.set(near.x, floorY, near.z);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.3; // (its far is the light's distance)
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    spot.shadow.autoUpdate = false; // game.ts turns it on while the lamps are lit and you are near
    spot.shadow.needsUpdate = true; // drawn once, so the map exists from the start
    group.add(spot, spot.target);
    return spot;
  }
}
