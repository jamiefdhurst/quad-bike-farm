// The barn's two working bays, built the way a farm would mark them (#817): a precast concrete wheel stop at the back and a low kerb at each corner with its faces
// striped hazard yellow and black and worn through, in place of lines painted on the floor, with an oil stain where the engine drips and a steel drip tray at the front.
// Drawn in the barn's own frame (x along the barn, z across it) from the numbers in `layout.bay` and `layout.bay2`; nothing here has a collider, so a quad drives over the kerbs.
// It stands on the slab's top (barnBuild.ts hands it `floorY + SLAB_TOP`), not the ground under the slab: laid 11 mm low, the tray's floor and its oil were under
// the concrete and showed only close to, and the kerbs lost their foot (#1409). The barn's gully grate by the doors is here too, the ground kit's (#1409).

import * as THREE from 'three';
import { canvasTexture, worldBox } from './outbuildingProps.ts';
import { bag, put } from './yardKit.ts';
import { concreteTexture } from './kits/concrete.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { gratePieces, oilStainTexture } from './kits/ground.ts';
import { addPieces } from './kits/gates.ts';
import { streamFor } from './propStreams.ts';
import { sampleRandom, texturePanel, type Kit } from './kits/catalogue.ts';

/** A working bay in the barn's frame (layout.bay, layout.bay2): its middle and half sizes. */
export interface Bay { x: number; z: number; halfX: number; halfZ: number }

export const KERB = { h: 0.07, w: 0.12, arm: 0.75 }; // a corner kerb's height, width and the length of each arm of its L
export const STOP = { h: 0.1, w: 0.16, share: 0.72 }; // a wheel stop's height, width and its share of the bay's width
export const HAZARD_TILE = 0.5; // m of kerb or stop one picture of the hazard stripes covers: 125 mm bands, as a painted kerb has, broad enough to read across the barn
// The drip tray (m, its middle at y 0 on the slab): walls' outer half sizes and height, the rolled lip's outer half sizes and how far it stands over the walls' tops.
export const TRAY = { hx: 0.35, hz: 0.2, wall: 0.012, h: 0.048, lipX: 0.37, lipZ: 0.225, lipIn: 0.017, lip: 0.008 };
export const GULLY = { inside: 1.0, past: 0.9, hole: 0.62 }; // m: the barn's gully in from the doors' wall's face, past the doorway's jamb, and the square cut in the slab under its frame

/** Concrete with diagonal hazard stripes in yellow and black, the paint gone from the corners and the top where tyres have scuffed it. */
export function hazardTexture(random: () => number): THREE.CanvasTexture {
  return canvasTexture(64, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = 'rgb(60,58,54)'; // the black
    ctx.fillRect(0, 0, w, h);
    for (let x = -h; x < w; x += 32) {
      ctx.fillStyle = 'rgb(206,170,38)';
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 16, h);
      ctx.lineTo(x + 16 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
    for (let i = 0; i < 500; i++) { // worn: grit and scuffs back to bare concrete
      ctx.fillStyle = `rgba(${random() > 0.4 ? '150,148,142' : '40,38,34'},${0.08 + random() * 0.22})`; // light enough that the bands still read across the barn
      ctx.fillRect(random() * w, random() * h, 1 + random() * 4, 1 + random() * 2);
    }
    ctx.fillStyle = 'rgba(138,136,130,0.5)'; // and the top edge scuffed back to concrete
    ctx.fillRect(0, 0, w, 6);
  });
}

/**
 * Where each piece of a bay's kit goes, in the barn's frame: `back` is the wheel stop's middle (the bay's west end, the end a quad nose-in from the door reaches), `corners`
 * the four kerb corners as { x, z, sx, sz } (the corner and which way each arm runs into the bay), `stain` the oil patch's middle and `tray` the drip tray's.
 */
export function bayPlaces(bay: Bay): {
  back: { x: number; z: number; width: number }; corners: Array<{ x: number; z: number; sx: number; sz: number }>; stain: { x: number; z: number }; tray: { x: number; z: number };
} {
  const x0 = bay.x - bay.halfX;
  const x1 = bay.x + bay.halfX;
  const z0 = bay.z - bay.halfZ;
  const z1 = bay.z + bay.halfZ;
  return {
    back: { x: x0 + STOP.w / 2 + 0.3, z: bay.z, width: bay.halfZ * 2 * STOP.share },
    corners: [[x0, z0, 1, 1], [x0, z1, 1, -1], [x1, z0, -1, 1], [x1, z1, -1, -1]].map(([x, z, sx, sz]) => ({ x, z, sx, sz })),
    stain: { x: bay.x - bay.halfX * 0.25, z: bay.z - bay.halfZ * 0.62 },
    tray: { x: bay.x + bay.halfX * 0.55, z: bay.z + Math.min(bay.halfZ * 0.68, bay.halfZ - KERB.w - TRAY.lipZ - 0.08) }, // its lip 8 cm clear of the kerbs in a narrow bay
  };
}

/** The kit for each bay of `bays` (layout.bay, layout.bay2), on a floor at `floorY`. Returns a group in the barn's frame. */
export function buildBayKit({ bays, floorY, random }: { bays: Bay[]; floorY: number; random: () => number }): THREE.Group {
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'precast'), roughness: 0.95 });
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(random), roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.5 });
  const spillRandom = streamFor('bay spill'); // its own stream, so the barn's draws after the kit are as they were
  const sheen = new THREE.MeshStandardMaterial({ map: oilSheenTexture(streamFor('bay oil sheen')), roughness: 0.08, metalness: 0.2 });
  const stain = new THREE.MeshStandardMaterial({
    map: oilStainTexture(random), transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
  });
  const b = bag();
  const group = new THREE.Group();
  group.name = 'bayKit';
  for (const bay of bays) {
    const p = bayPlaces(bay);
    // The wheel stop: a precast block with a chamfered top edge, hazard-striped on its face, two bolts through it.
    const { x, z, width } = p.back;
    b.add(concrete, put(worldBox(STOP.w, STOP.h - 0.02, width, 1), x, floorY + (STOP.h - 0.02) / 2 - 0.005, z));
    b.add(hazard, put(worldBox(STOP.w - 0.02, 0.025, width - 0.04, HAZARD_TILE), x + 0.002, floorY + STOP.h - 0.0125, z)); // the top, stepped in from the edges (no shared planes)
    b.add(hazard, put(worldBox(0.012, STOP.h - 0.04, width - 0.06, HAZARD_TILE), x + STOP.w / 2 + 0.002, floorY + (STOP.h - 0.04) / 2 + 0.005, z)); // the face a wheel meets
    for (const dz of [-1, 1]) {
      b.add(steel, put(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 8), x, floorY + STOP.h + 0.012, z + dz * (width / 2 - 0.2))); // a coach bolt head
      b.add(steel, put(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 8), x, floorY + STOP.h + 0.004, z + dz * (width / 2 - 0.2))); // and its washer
    }
    // A kerb at each corner, an L of two arms in precast concrete painted hazard yellow and black and worn.
    for (const c of p.corners) {
      b.add(hazard, put(worldBox(KERB.arm, KERB.h, KERB.w, HAZARD_TILE), c.x + (c.sx * KERB.arm) / 2, floorY + KERB.h / 2 - 0.004, c.z + c.sz * KERB.w / 2));
      // the second arm a precast unit of the same section butted to the first's side with a 5 mm joint, not a lower block let into it
      b.add(hazard, put(worldBox(KERB.w, KERB.h, KERB.arm - KERB.w - 0.005, HAZARD_TILE), c.x + c.sx * KERB.w / 2, floorY + KERB.h / 2 - 0.004, c.z + c.sz * (KERB.w + 0.005 + (KERB.arm - KERB.w - 0.005) / 2)));
    }
    // The oil stain on the floor where the engine sits, and a steel drip tray near the front with its rim and a skin of oil in it.
    b.add(stain, flatOn(0.9, random() * Math.PI, p.stain.x, floorY + 0.006, p.stain.z)); // in the kit's bag, so no stain is ever small enough to be left out as a speck
    // The drip tray: a pressed steel pan with low walls and a rolled lip standing proud round its top, a skin of oil in it with a sheen, and a little spilt beside it.
    const t = p.tray;
    const T = TRAY;
    b.add(steel, put(worldBox(2 * (T.hx - T.wall) - 0.006, 0.006, 2 * (T.hz - T.wall) - 0.006, 1), t.x, floorY + 0.004, t.z)); // its pan, clear of the walls' feet
    for (const dz of [-1, 1]) b.add(steel, put(worldBox(2 * T.hx, T.h, T.wall, 1), t.x, floorY + T.h / 2, t.z + dz * (T.hz - T.wall / 2))); // its sides
    for (const dx of [-1, 1]) b.add(steel, put(worldBox(T.wall, T.h, 2 * (T.hz - T.wall), 1), t.x + dx * (T.hx - T.wall / 2), floorY + T.h / 2, t.z)); // its ends, between the sides
    b.add(steel, put(trayLip(), t.x, floorY + T.h - T.lip / 2 + 0.004, t.z));
    b.add(sheen, put(new THREE.BoxGeometry(2 * (T.hx - T.wall) - 0.02, 0.004, 2 * (T.hz - T.wall) - 0.02), t.x, floorY + 0.013, t.z)); // the oil lying in it
    for (const [dx, dz, size] of [[-(T.lipX + 0.13), 0.03, 0.3], [0.12, -(T.lipZ + 0.09), 0.2]]) { // a splash off its end where a sump plug let go, and drips by its side
      b.add(stain, flatOn(size, spillRandom() * Math.PI * 2, t.x + dx, floorY + 0.004, t.z + dz));
    }
  }
  group.add(b.group());
  return group;
}

/** A square of `size` lying flat on the floor at (x, y, z), turned `turn` about the upright. */
function flatOn(size: number, turn: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(size, size).rotateZ(turn).rotateX(-Math.PI / 2).translate(x, y, z);
}

/** The tray's rolled lip: a ring a little wider than the walls on every side, its edges rounded, lying flat with its middle at y 0. */
function trayLip(): THREE.BufferGeometry {
  const T = TRAY;
  const r = 0.002; // the bevel that rounds it
  const ring = new THREE.Shape([new THREE.Vector2(-T.lipX + r, -T.lipZ + r), new THREE.Vector2(T.lipX - r, -T.lipZ + r), new THREE.Vector2(T.lipX - r, T.lipZ - r), new THREE.Vector2(-T.lipX + r, T.lipZ - r)]);
  const ix = T.hx - T.lipIn - r;
  const iz = T.hz - T.lipIn - r;
  ring.holes.push(new THREE.Path([new THREE.Vector2(-ix, -iz), new THREE.Vector2(-ix, iz), new THREE.Vector2(ix, iz), new THREE.Vector2(ix, -iz)]));
  const geo = new THREE.ExtrudeGeometry(ring, { depth: T.lip - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -(T.lip - 2 * r) / 2, 0);
  return geo;
}

/** Oil lying in a tray: near black, with the rainbow film of a sheen on it in soft rings and a pale streak where the light catches it. */
export function oilSheenTexture(random: () => number): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = 'rgb(30,22,14)'; // used oil: brown-black, light enough that the film on it shows, not a hole in the floor
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 14 + random() * 34;
      const hue = Math.round(random() < 0.65 ? 25 + random() * 30 : 190 + random() * 90); // mostly amber and bronze, a few faint blues
      const g = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
      g.addColorStop(0, `hsla(${hue},40%,30%,0)`);
      g.addColorStop(0.7, `hsla(${hue},45%,40%,${(0.14 + random() * 0.14).toFixed(2)})`);
      g.addColorStop(1, `hsla(${hue},45%,34%,0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(210,205,190,0.2)'; // where the bulb's light lies on it
    ctx.fillRect(w * 0.15, h * 0.3, w * 0.6, h * 0.08);
  });
}

/** Where the barn's gully lies, in the barn's frame: in from the doors' wall, just past the doorway's lower jamb, where a hosed floor runs out to. */
export function gullyPlace(door: { x: number; minZ: number }): { x: number; z: number } {
  return { x: door.x - GULLY.inside, z: door.minZ - GULLY.past };
}

/** The barn's gully: the ground kit's grate (the yard's look) let into the slab, its sump below the slab's top at `groundY` (the ground under the slab) and its frame standing on the slab. */
export function buildGully({ x, z, groundY }: { x: number; z: number; groundY: number }): THREE.Group {
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(streamFor('barn gully'), 'dull'), roughness: 0.55, metalness: 0.5 });
  const sump = new THREE.MeshStandardMaterial({ map: sumpTexture(streamFor('barn gully silt')), roughness: 0.4, metalness: 0.1 });
  const b = bag();
  addPieces(b, { sump, bars: steel }, gratePieces('gully'), x, groundY, z);
  const group = b.group();
  group.name = 'barnGully';
  return group;
}

/** What lies under a gully's slots: dark water with silt washed to its edges. */
function sumpTexture(random: () => number): THREE.CanvasTexture {
  return canvasTexture(64, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = 'rgb(22,22,20)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const edge = random() < 0.5 ? random() * 10 : w - random() * 10;
      ctx.fillStyle = `rgba(${random() < 0.5 ? '92,84,66' : '50,48,42'},${(0.2 + random() * 0.4).toFixed(2)})`;
      ctx.fillRect(random() < 0.5 ? edge : random() * w, random() * h, 1 + random() * 3, 1 + random() * 3);
    }
  });
}

/** What the bays kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The bays',
  about: 'The barn\'s working bays marked the way a farm would: hazard-striped wheel stops and corner kerbs, an oil stain and a drip tray, and the floor\'s gully',
  helpers: {
    bayPlaces: 'where the bays fall, as positions',
    gullyPlace: 'where the barn\'s gully lies by the doors',
  },
  pieces: [
    {
      name: 'hazardTexture', about: 'Concrete with diagonal yellow and black hazard stripes, worn through at the corners and the top', takes: 'random',
      sample: () => texturePanel(hazardTexture(sampleRandom())),
    },
    {
      name: 'oilSheenTexture', about: 'Oil lying in a tray: near black, with a rainbow sheen in soft rings', takes: 'random',
      sample: () => texturePanel(oilSheenTexture(sampleRandom())),
    },
    {
      name: 'buildGully', about: 'The barn floor\'s gully: the ground kit\'s grate with silt under its slots, let into the slab', takes: '{ x, z, groundY }',
      sample: () => buildGully({ x: 0, z: 0, groundY: 0 }),
    },
    {
      name: 'buildBayKit', about: 'The kit for each bay: a wheel stop at the back, a kerb at each corner, an oil stain and a drip tray, in the barn\'s frame (x along the barn)',
      takes: '{ bays: [{ x, z, halfX, halfZ }], floorY, random }',
      sample: () => buildBayKit({ bays: [{ x: 0, z: 0, halfX: 2.5, halfZ: 1.5 }], floorY: 0, random: sampleRandom() }),
    },
  ],
};
