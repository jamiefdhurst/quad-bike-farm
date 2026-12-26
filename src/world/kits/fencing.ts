// The farm's fencing, by kind (#1415): one maker for a fence post, a rail and a wire run, so no place builds its own copy (the rule of two,
// .claude/rules/looks.md). Each is what its first place built, unchanged.
//
//   posts   line    a plain timber post of a post-and-wire fence, leant a little, or down at a slant with the wire slack (the Old Pit)
//           capped  a creosoted post with a cap wider than it, to throw the wet off (unused since the hens' run and the pig's sty took line posts, #1396)
//           rail    a stouter post with a cap and a short brace against the rails' pull (Home Ground's post-and-rail fence)
//           short   a 1.25 m post with a thin cap to shed the rain (the drive's wings either side of the cattle grid)
//   rails   sawn    a light rail nailed post to post (the run)
//           board   a wider board (the sty)
//           heavy   a stout rail laid along x (Home Ground's post-and-rail fence)
//           stout   a 6 by 10 cm rail along z (the drive's wings)
//   runs    post-and-wire (#685): timber posts every 3 m, a strainer post with a strut at every corner and each side of a gate, three strands of
//           barbed wire (a ribbon with the barbs drawn on it, rust and all), a post or two down, and a low collider along each span (the Old Pit's
//           boundary and lip)
//           kind 'stock' (#1535) is a cared-for one: round treated posts, 3 m or less apart, four plain strands and a barbed one over them, taut along the
//           posts' faces, each stapled to every line post and tied round every strainer (the brook's stock fence); its materials are stockFenceMaterials()
//   netting  (#1396): hexNettingTexture() and hexNettingMaterial(), galvanised chicken wire as a cut-out, laid on a thin plane (the hens' run, their
//           house's vents)
//   electric (#1358): electricFenceMaterials() (faded plastic, polytape with its fine conductors, insulators, timber, galvanised steel) and
//           treadInPostGeometry(height, clips), a tread-in plastic post with its moulded tread, web and a clip at each height (the hill pasture's fence),
//           and treadInSpikeGeometry(), the steel spike it stands on
//
// A post is a list of pieces, `{ role, geo }`, standing on the ground at its own origin, as the gates kit's are (`addPieces`, kits/gates.ts). A run's
// pieces are collected into a `Parts` (a mesh per material), so a whole side is a few draw calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import { cutOutLeaves } from '../assets.ts';
import { timberTexture, TREATED_ENDS } from './timber.ts';
import { streamFor } from '../propStreams.ts';
import { galvanisedTexture } from './metal.ts';
import { addPieces } from './gates.ts';
import type { GatePiece } from './gates.ts';
import type { Random } from '../../core/saveData.ts';
import type { FixedBox } from '../buildContext.ts';
import { Parts, type Point3 } from '../parts.ts';
import { materialBall, rolePieces, sampleMesh, sampleRandom, sideBySide, texturePanel, type Kit } from './catalogue.ts';

/** The wire fence's materials: line posts, strainers and struts, and the wire (`wireFenceMaterials`); a stock fence's plain wire and staples too. */
export type WireFenceMaterials = { post: THREE.Material, strainer: THREE.Material, wire: THREE.Material, plain?: THREE.Material };

export const WIRE_FENCE_KINDS = ['barbed', 'stock'] as const;
export type WireFenceKind = (typeof WIRE_FENCE_KINDS)[number];

/** A fence post's sizes, by kind: a line post's height, lean, turn and whether it is down, a capped post's height and turn, a rail post's size and brace. */
export interface FencePostOpts {
  height?: number; lean?: number; lean2?: number; yaw?: number; down?: boolean; size?: readonly number[]; ux?: number; uz?: number;
}

export const FENCE_POST_KINDS = ['line', 'capped', 'rail', 'short'];
export const FENCE_RAIL_KINDS = ['sawn', 'board', 'heavy', 'stout'];

/** The fence's sizes, metres. */
export const WIRE_FENCE = {
  piece: 3, // between line posts
  post: 0.11, // a line post's thickness
  postHeight: 1.3, // above the ground
  sink: 0.45, // below it
  strainer: 0.2, // a strainer's thickness
  strainerHeight: 1.55,
  strut: 0.09,
  strands: [0.42, 0.8, 1.17], // heights of the three strands
  ribbon: 0.13, // the barbed wire's height as drawn: the barbs reach 6 cm either side of the line
  barbEvery: 0.6, // metres one tile of the wire's texture runs (four barbs, 15 cm apart)
  downShare: 0.04, // the share of line posts that are down
};

/**
 * The stock fence's sizes, metres (#1535): over the least of Natural England's FG1 (a 65 mm line post, a 125 mm strainer, a 75 mm strut let into it at no
 * more than 45 degrees, posts 3 m apart, 1.05 m finished).
 */
export const STOCK_FENCE = {
  piece: 3, // the most between two posts
  post: 0.045, // a line post's radius
  postHeight: 1.15,
  sink: 0.45,
  strainer: 0.09, // a strainer's radius
  strainerHeight: 1.25,
  strut: { r: 0.045, top: 0.92, run: 1.5, foot: 0.28 }, // its radius, how high it is let in, how far along its foot is and how deep
  plain: [0.3, 0.53, 0.76, 0.99], // heights of the plain strands
  barb: 1.09, // and of the barbed one, 10 cm over the top plain one
  ribbon: 0.09, // the barbed strand's height as drawn
  wire: 0.003, // a plain strand's radius: 4 mm wire, a little over so it doesn't break up across the field
};

/**
 * A stock fence's barbed wire (#1535), still galvanised: finer than the old one's, its two wires lit along the top and dark where one goes behind the other, and a barb of
 * two sharp points wound round them four times along.
 */
export function brightBarbedTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(512, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const line = (colour: string, width: number, pts: ReadonlyArray<readonly [number, number]>): void => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    for (const off of [-1, 1]) for (let x = 0; x < w; x += 4) {
      const y = (at: number): number => h / 2 + Math.sin((at / w) * Math.PI * 16) * 2 * off;
      const front = Math.cos((x / w) * Math.PI * 16) * off > 0;
      line(front ? '#9aa1a4' : '#666d71', 3, [[x, y(x)], [x + 5, y(x + 5)]]);
      if (front) line('#d3d8da', 1, [[x, y(x) - 0.9], [x + 5, y(x + 5) - 0.9]]);
    }
    for (let k = 0; k < 4; k++) {
      const x = 64 + k * 128;
      line('#7d8488', 2.4, [[x - 5, h / 2 + 4], [x - 3, h / 2 - 4], [x + 1, h / 2 + 4], [x + 4, h / 2 - 4]]); // wound round the pair
      for (const [dx, dy] of [[-8, -13], [9, 13], [9, -12], [-9, 12]] as const) line('#a7aeb1', 1.9, [[x, h / 2], [x + dx, h / 2 + dy]]);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** The barbed wire as a texture with cut-out edges: a twisted pair, and a pair of crossed barbs four times along. */
export function barbedWireTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (const [col, off] of [['#8b9094', -1], ['#6e7478', 1]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const y = h / 2 + Math.sin((x / w) * Math.PI * 8) * 1.6 * off;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 4; k++) {
      const x = 32 + k * 64;
      ctx.strokeStyle = k % 2 ? '#7a4a30' : '#5e3a22'; // rust on the barbs
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - 7, h / 2 - 9);
      ctx.lineTo(x + 7, h / 2 + 9);
      ctx.moveTo(x + 7, h / 2 - 9);
      ctx.lineTo(x - 7, h / 2 + 9);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * White polytape for an electric fence (#1358): woven white threads along it, the stainless conductors woven through as dark flecks in rows, and a
 * little grime. One tile is half a metre along the tape and its whole width across.
 */
export function polytapeTexture(): THREE.CanvasTexture {
  const random = streamFor('polytape');
  const tex = canvasTexture(256, 32, (ctx, w, h) => {
    ctx.fillStyle = '#eeebe0';
    ctx.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 2) { // the weave's threads along it, each a shade of its own
      ctx.fillStyle = `rgba(${random() < 0.5 ? '120,115,100' : '255,255,250'},${0.08 + random() * 0.12})`;
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 3) { // the weft across, faint
      ctx.fillStyle = 'rgba(110,104,90,0.08)';
      ctx.fillRect(x, 0, 1, h);
    }
    for (const row of [7, 16, 25]) { // the conductors, fine wires in and out of the weave, showing in short runs
      for (let x = (row * 7) % 11; x < w; x += 6 + random() * 10) {
        ctx.fillStyle = `rgba(96,100,104,${0.2 + random() * 0.25})`;
        ctx.fillRect(x, row + (random() < 0.5 ? 0 : 0.6), 2 + random() * 5, 0.8);
      }
    }
    for (let i = 0; i < 10; i++) { // dirt and green off the grass along its lower edge
      ctx.fillStyle = `rgba(${random() < 0.5 ? '96,90,60' : '90,110,60'},${0.08 + random() * 0.12})`;
      ctx.fillRect(random() * w, h * (0.6 + random() * 0.3), 6 + random() * 30, 2 + random() * 4);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * A tread-in post's plastic over its whole height, one tile from its foot (v = 0) to its top (v = 1): white gone cream in the sun, the moulding's
 * ribs running up it, paler and chalky towards the top, mud splashed up from the foot.
 */
function treadInTexture(): THREE.CanvasTexture {
  const random = streamFor('treadInPost');
  return canvasTexture(64, 512, (ctx, w, h) => {
    const sun = ctx.createLinearGradient(0, 0, 0, h);
    sun.addColorStop(0, '#f0ead6');
    sun.addColorStop(1, '#ddd3b8');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { // the ribs, a lit edge and a shadowed one
      ctx.fillStyle = 'rgba(255,255,250,0.35)';
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = 'rgba(90,80,60,0.12)';
      ctx.fillRect(x + 3, 0, 2, h);
    }
    for (let i = 0; i < 40; i++) { // scuffs and the chalky bloom of old plastic
      ctx.fillStyle = `rgba(${random() < 0.6 ? '255,255,255' : '120,110,90'},${0.05 + random() * 0.1})`;
      ctx.fillRect(random() * w, random() * h * 0.8, 2 + random() * 6, 6 + random() * 30);
    }
    const mud = ctx.createLinearGradient(0, h, 0, h * 0.78);
    mud.addColorStop(0, 'rgba(78,62,40,0.85)');
    mud.addColorStop(0.5, 'rgba(96,80,54,0.35)');
    mud.addColorStop(1, 'rgba(96,80,54,0)');
    ctx.fillStyle = mud;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    for (let i = 0; i < 30; i++) { // splashes above the mud line
      ctx.fillStyle = `rgba(86,70,46,${0.2 + random() * 0.4})`;
      ctx.beginPath();
      ctx.arc(random() * w, h * (0.7 + random() * 0.2), 0.8 + random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** An electric fence's materials (`electricFenceMaterials`): the tread-in posts, the tape, the black insulators, the stout timber posts and the steel. */
export interface ElectricFenceMaterials { post: THREE.Material, tape: THREE.Material, insulator: THREE.Material, timber: THREE.Material, steel: THREE.Material }

let electric: ElectricFenceMaterials | null = null;
/** The electric fence's materials, made once and shared, each texture drawn from its own stream. Never change or dispose of them. */
export function electricFenceMaterials(): ElectricFenceMaterials {
  electric ??= {
    post: new THREE.MeshStandardMaterial({ map: treadInTexture(), roughness: 0.7 }),
    tape: new THREE.MeshStandardMaterial({ map: polytapeTexture(), roughness: 0.75, side: THREE.DoubleSide }),
    insulator: new THREE.MeshStandardMaterial({ color: 0x232321, roughness: 0.5 }),
    timber: new THREE.MeshStandardMaterial({ map: timberTexture(streamFor('electricFenceTimber'), 'bare', [112, 92, 68]), roughness: 0.95 }),
    steel: new THREE.MeshStandardMaterial({ map: galvanisedTexture(streamFor('electricFenceSteel'), 'dull'), roughness: 0.5, metalness: 0.55 }),
  };
  return electric;
}

/** A tread-in post's web: a triangle under the tread from its toe down into the stem, 8 mm thick. */
function gusset(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.01, 0.134);
  shape.lineTo(-0.08, 0.134);
  shape.lineTo(-0.01, 0.06);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }).translate(0, 0, -0.004);
}

/**
 * A tread-in plastic post as one geometry, standing on the ground at its origin and `height` tall with a hand's width of it below the ground (#1358):
 * a ribbed round stem on a steel spike, the moulded tread you push it in with a little above the grass on its -x side, and a moulded clip at each of
 * `clips` (heights) on its +z face for the tape to run through, its lip turned up. Its uvs take `electricFenceMaterials().post` from foot to top.
 */
export function treadInPostGeometry(height: number, clips: readonly number[]): THREE.BufferGeometry {
  const sunk = 0.1;
  const v = (geo: THREE.BufferGeometry, y0: number, y1: number): THREE.BufferGeometry => { // lay a part's v where it stands on the post
    const uv = geo.getAttribute('uv');
    const pos = geo.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setY(i, (pos.getY(i) - y0) / (y1 - y0));
    return geo.index ? geo.toNonIndexed() : geo;
  };
  const top = height - sunk;
  const parts = [
    v(new THREE.CylinderGeometry(0.012, 0.015, top - SPIKE_TOP, 8).translate(0, (top + SPIKE_TOP) / 2, 0), -sunk, top), // from the spike up
    v(new THREE.ConeGeometry(0.015, 0.02, 8).translate(0, top + 0.01, 0), -sunk, top), // the rounded top
    v(new THREE.BoxGeometry(0.075, 0.012, 0.034).translate(-0.045, 0.14, 0), -sunk, top), // the tread
    v(gusset(), -sunk, top), // and the web under it, tapering from its toe down into the stem
  ];
  for (const y of clips) {
    parts.push(v(new THREE.BoxGeometry(0.022, 0.012, 0.034).translate(0, y - 0.018, 0.026), -sunk, top)); // the clip's arm out from the stem
    parts.push(v(new THREE.BoxGeometry(0.03, 0.028, 0.008).translate(0, y - 0.005, 0.043), -sunk, top)); // its lip, turned up to hold the tape, wider than the arm
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new TypeError('treadInPostGeometry: the post\'s parts would not merge');
  return merged;
}

/** Where a tread-in post's plastic ends and its steel spike shows below it, a hand's breadth above the ground. */
const SPIKE_TOP = 0.05;

/**
 * A tread-in post's steel spike (#1358's recheck), at the same origin as `treadInPostGeometry`: a rod from inside the plastic's foot down into the
 * ground, the few centimetres of it above the grass showing as bare steel. Its uvs run along it, for a steel material of its own.
 */
export function treadInSpikeGeometry(): THREE.BufferGeometry {
  const len = SPIKE_TOP + 0.13;
  return new THREE.CylinderGeometry(0.0045, 0.005, len, 6, 1, true).translate(0, SPIKE_TOP + 0.01 - len / 2, 0).toNonIndexed();
}

/** The three materials: line posts, strainers and struts (darker, creosoted), and the wire. */
export function wireFenceMaterials(random: Random): WireFenceMaterials {
  return {
    post: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 98, 74]), roughness: 0.95 }),
    strainer: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [84, 62, 40]), roughness: 0.95 }),
    wire: new THREE.MeshStandardMaterial({ map: barbedWireTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.4 }),
  };
}

/**
 * The stock fence's materials (#1535), from a stream of their own: weathered treated timber for every post and strut (one material, so one mesh), the
 * galvanised plain wire with its staples, and the barbed strand still bright.
 */
export function stockFenceMaterials(): WireFenceMaterials & { plain: THREE.Material } {
  const random = streamFor('stock fence');
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'treated'), roughness: 0.95 });
  timber.name = 'stock fence timber';
  const plain = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.55, metalness: 0.35 });
  plain.name = 'stock fence wire';
  const wire = new THREE.MeshStandardMaterial({ map: brightBarbedTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.35 });
  wire.name = 'stock fence barbed wire';
  return { post: timber, strainer: timber, plain, wire };
}

/** Galvanised hexagonal netting, the hens' wire (#1396): how much of it one tile of `hexNettingTexture` covers, metres across and up. */
export const HEX_NETTING = { tileU: 0.15, tileV: 0.15, hexes: 4 };

/**
 * Galvanised hexagonal netting (chicken wire, about 38 mm mesh), one tile `HEX_NETTING.tileU` across and `tileV` up, on a clear ground: four hexagons across,
 * standing on their points, each joined to the next by a short upright where the two wires are twisted together (drawn doubled, with the twist's
 * light and dark), a little taller than wide as the real mesh is pulled. Only the wire has any alpha, so it is drawn as a cut-out, never see-through grey.
 */
export function hexNettingTexture(): THREE.CanvasTexture {
  const random = streamFor('hex netting');
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const n = HEX_NETTING.hexes;
    const cw = w / n; // a hexagon's width, side to side
    const ch = h / (n / 2); // one row of hexagons and the half row between: two rows a tile, then it repeats
    const twist = ch * 0.22; // the upright where two wires are twisted together
    const slope = (ch / 2 - twist) / 2; // how far a slanted wire climbs between one twist and the next
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Each wire zigzags up the tile: from a twist, up and out half a hexagon to the next twist, where it meets the wire beside it.
    const wire = (dx: number, dy: number, colour: string, width: number) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      for (let col = -1; col <= n; col++) {
        for (let row = -1; row <= n; row++) {
          const x = col * cw + (row % 2 ? cw / 2 : 0) + dx;
          const y = row * (ch / 2) + dy;
          ctx.beginPath();
          ctx.moveTo(x, y); // the twist's foot
          ctx.lineTo(x, y + twist); // the twist
          ctx.lineTo(x - cw / 2, y + twist + slope * 2); // up to the twist on the left of the next row
          ctx.moveTo(x, y + twist);
          ctx.lineTo(x + cw / 2, y + twist + slope * 2); // and on its right
          ctx.stroke();
        }
      }
    };
    wire(0, 0, 'rgba(96,102,106,1)', 4.2); // the wire's shadowed edge
    wire(-0.6, -0.4, 'rgba(184,190,194,1)', 2.6); // its bright galvanised face
    // The twists: two wires wound round each other, a light turn and a dark one, a few spotted with white rust.
    for (let col = -1; col <= n; col++) {
      for (let row = -1; row <= n; row++) {
        const x = col * cw + (row % 2 ? cw / 2 : 0);
        const y = row * (ch / 2);
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = k % 2 ? 'rgba(110,116,120,1)' : 'rgba(206,210,212,1)';
          ctx.fillRect(x - 2.6, y + (k * twist) / 3, 5.2, twist / 3 + 0.5);
        }
        if (random() < 0.2) {
          ctx.fillStyle = 'rgba(226,228,222,1)';
          ctx.fillRect(x - 1.5, y + random() * twist, 3, 2);
        }
      }
    }
  });
}

let netting: THREE.MeshStandardMaterial | null = null;
/**
 * The netting's material, one shared: `hexNettingTexture` as a cut-out (alpha-tested and softened by alpha-to-coverage, its alpha kept up in the
 * small mipmaps as the leaves' is, so the mesh doesn't thin to nothing a few metres off), both sides, galvanised. Lay it with uvs in tiles of
 * `HEX_NETTING`. Never change or dispose of it.
 */
export function hexNettingMaterial(): THREE.MeshStandardMaterial {
  if (netting) return netting;
  const page = typeof document !== 'undefined';
  netting = new THREE.MeshStandardMaterial({ map: page ? hexNettingTexture() : null, color: page ? 0xffffff : 0xa7adb1, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide, transparent: true });
  if (!cutOutLeaves(netting)) {
    netting.transparent = false; // no page to draw on: a plain mesh in the tests
    netting.alphaTest = 0.5;
  }
  netting.name = 'hex netting';
  return netting;
}

/** A strand of barbed wire from `a` to `b` ([x, y, z]), `sag` m lower in the middle: a vertical ribbon along the line, `ribbon` m high, its u running along the wire. */
export function barbedStrand(a: Point3, b: Point3, sag = 0.04, ribbon = WIRE_FENCE.ribbon): THREE.BufferGeometry {
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
  const pts: Point3[] = [a, mid, b];
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const nx = -(b[2] - a[2]) / len;
  const nz = (b[0] - a[0]) / len;
  const h = ribbon / 2;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  let s = 0;
  pts.forEach((p, i) => {
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
    position.push(p[0], p[1] - h, p[2], p[0], p[1] + h, p[2]);
    normal.push(nx, 0, nz, nx, 0, nz);
    uv.push(s / WIRE_FENCE.barbEvery, 0, s / WIRE_FENCE.barbEvery, 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
  return geo;
}

/**
 * A line post, `height` out of the ground: upright, `lean` radians over (about x) and `lean2` about z, turned `yaw`; or `down`, lying at a slant half in
 * the ground. Role post.
 */
function linePost({ height = WIRE_FENCE.postHeight, lean = 0, lean2 = 0, yaw = 0, down = false }: FencePostOpts = {}): GatePiece[] {
  const t = WIRE_FENCE.post;
  const geo = new THREE.BoxGeometry(t, height + WIRE_FENCE.sink, t);
  const [rx, rz, y] = down ? [1.1 + lean * 0.5, lean2, 0.22] : [lean2, lean, height / 2 - WIRE_FENCE.sink / 2];
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, y, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  return [{ role: 'post', geo }];
}

/** A capped post `height` high, 5 cm in the ground, its cap square to a fence turned `yaw` (the post itself stands square to the world). Role post. */
function cappedPost({ height = 1.05, yaw = 0 }: FencePostOpts = {}): GatePiece[] {
  return [
    { role: 'post', geo: worldBox(0.1, height + 0.1, 0.1, 1).translate(0, (height + 0.1) / 2 - 0.05, 0) },
    { role: 'post', geo: worldBox(0.14, 0.035, 0.14, 1).rotateY(yaw).translate(0, height + 0.0675, 0) },
  ];
}

/** Home Ground's post, `size` [w, h, d] with 12 cm of it in the ground, a cap 10 cm down from its top, and a brace 14 cm along the fence (`ux`, `uz`). Roles post, cap. */
function railPost({ size = [0.14, 1.3, 0.14], ux = 1, uz = 0 }: FencePostOpts = {}): GatePiece[] {
  const [w = NaN, h = NaN, d = NaN] = size;
  return [
    { role: 'post', geo: worldBox(w, h, d, 1).translate(0, h / 2 - 0.12, 0) },
    { role: 'cap', geo: worldBox(0.2, 0.04, 0.2, 1).translate(0, h - 0.1, 0) }, // wider than the post, to keep the wet out
    { role: 'post', geo: worldBox(0.07, 0.5, 0.07, 1).translate(ux * 0.14, 0.4, uz * 0.14) }, // a short brace against the rails' pull
  ];
}

/** A short post, 1.25 m with 7 cm of it in the ground, and a thin cap a little wider than it to shed the rain. Roles post, cap. */
function shortPost(): GatePiece[] {
  return [
    { role: 'post', geo: new THREE.BoxGeometry(0.14, 1.25, 0.14).translate(0, 0.55, 0) },
    { role: 'cap', geo: new THREE.BoxGeometry(0.16, 0.03, 0.16).translate(0, 1.19, 0) },
  ];
}

/** A fence post of `kind` (FENCE_POST_KINDS) as pieces standing at its own origin. */
export function fencePostPieces(kind: string, opts: FencePostOpts = {}): GatePiece[] {
  if (kind === 'line') return linePost(opts);
  if (kind === 'capped') return cappedPost(opts);
  if (kind === 'rail') return railPost(opts);
  if (kind === 'short') return shortPost();
  throw new Error(`no fence post of kind "${kind}": the kinds are ${FENCE_POST_KINDS.join(', ')}`);
}

/** A rail of `kind` (FENCE_RAIL_KINDS) `span` long, centred on its middle: a sawn rail 4 by 7 cm, a board 4 by 20 cm or a stout rail 6 by 10 cm along z, a heavy rail 5 by 12 cm along x. */
export function fenceRailGeometry(span: number, kind = 'sawn'): THREE.BoxGeometry {
  if (kind === 'sawn') return worldBox(0.04, 0.07, span, 1);
  if (kind === 'board') return worldBox(0.04, 0.2, span, 1);
  if (kind === 'heavy') return worldBox(span, 0.12, 0.05, 1);
  if (kind === 'stout') return new THREE.BoxGeometry(0.06, 0.1, span);
  throw new Error(`no fence rail of kind "${kind}": the kinds are ${FENCE_RAIL_KINDS.join(', ')}`);
}

/** A line post (`linePost`) into `parts` at (x, z) on the ground at `y`. */
export function addPost(parts: Parts, mats: Pick<WireFenceMaterials, 'post'>, x: number, y: number, z: number, opts: FencePostOpts = {}): Parts {
  return addPieces(parts, mats, fencePostPieces('line', opts), x, y, z);
}

/**
 * A strainer post at (x, z) with its strut: the strut is let into the post near its top and runs down to the ground a metre and a half along (`ux`, `uz`), the
 * unit direction the wire pulls from. `foot` is the height its end is buried at there.
 */
export function addStrainer(
  parts: Parts, mats: Pick<WireFenceMaterials, 'strainer'>, x: number, y: number, z: number, ux: number, uz: number, standing: Set<string> | null = null, foot = y - 0.12,
): void {
  const t = WIRE_FENCE.strainer;
  const total = WIRE_FENCE.strainerHeight + WIRE_FENCE.sink;
  const key = `${x.toFixed(2)},${z.toFixed(2)}`;
  // Two lines meeting at a corner share its post (each has its own strut), or the two posts would be one plane twice over.
  if (!standing?.has(key)) parts.add(mats.strainer, new THREE.BoxGeometry(t, total, t), x, y + WIRE_FENCE.strainerHeight / 2 - WIRE_FENCE.sink / 2, z);
  standing?.add(key);
  parts.rod(mats.strainer, [x + ux * 0.07, y + 1.2, z + uz * 0.07], [x + ux * 1.5, foot, z + uz * 1.5], WIRE_FENCE.strut / 2, WIRE_FENCE.strut / 2, 6);
}

/** The three strands of wire from post `a` to post `b` ([x, y, z] where each stands on the ground), `slack` m extra sag when a post between is down. */
export function addSpan(parts: Parts, mats: Pick<WireFenceMaterials, 'wire'>, a: Point3, b: Point3, random: Random, slack = 0): void {
  for (const h of WIRE_FENCE.strands) {
    const sag = 0.03 + random() * 0.04 + slack * (0.4 + h * 0.5);
    parts.add(mats.wire, barbedStrand([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], sag));
  }
}

/**
 * A round treated post standing on y = 0, `height` out of the ground, `r` its radius, its first edge towards +z: the wire lies against an edge, so it touches. `page`
 * (0 to 3) says which of the texture's sawn ends it has and turns its grain. No foot, as it is buried.
 */
export function roundPostGeometry(r: number, height: number, sides: number, page = 0): THREE.BufferGeometry {
  const side = new THREE.CylinderGeometry(r, r, height + STOCK_FENCE.sink, sides, 1, true).translate(0, (height - STOCK_FENCE.sink) / 2, 0);
  const uv = side.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + page * 0.27, uv.getY(i) * TREATED_ENDS.side);
  const end = new THREE.CircleGeometry(r, sides).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, height, 0);
  if (page % 2) for (let i = 0; i < uv.count; i++) uv.setX(i, -uv.getX(i)); // half of them turned the other way round, so no two in a row have the same knots
  const euv = end.getAttribute('uv');
  for (let i = 0; i < euv.count; i++) euv.setXY(i, (page + 0.5) / 4 + (euv.getX(i) - 0.5) * 2 * TREATED_ENDS.ru, TREATED_ENDS.v + (euv.getY(i) - 0.5) * 2 * TREATED_ENDS.rv);
  return mergeGeometries([side, end]);
}

/** A plain strand from `a` to `b`, pulled straight: three sides and no ends, the cheapest thing that has a lit and a dark side. */
export function plainStrand(a: Point3, b: Point3, r = STOCK_FENCE.wire): THREE.BufferGeometry {
  const [from, to] = [new THREE.Vector3().fromArray(a), new THREE.Vector3().fromArray(b)];
  const way = to.clone().sub(from);
  const geo = new THREE.CylinderGeometry(r, r, way.length(), 3, 1, true);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  return geo.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

/** Where a post stands and the way the fence runs there. */
interface Stand { x: number, y: number, z: number, ux: number, uz: number }

/** Half the angle a fence turns by from the direction `a` to `b` when it turns towards its wire, or none: the two stretches' wires then meet on the strainer's face in the
 * middle of the corner, where kept abeam of their own lines they would cross in front of it. */
function turnHalf(a: Pick<Stand, 'ux' | 'uz'>, b: Pick<Stand, 'ux' | 'uz'>): number {
  if (b.ux * a.uz - b.uz * a.ux <= 0) return 0; // away from the wire, which goes round the post's far side
  return Math.acos(Math.min(1, Math.max(-1, a.ux * b.ux + a.uz * b.uz))) / 2;
}

/** The heights of a stock fence's five strands, the barbed one last. */
const stockStrands = (): number[] => [...STOCK_FENCE.plain, STOCK_FENCE.barb];

/**
 * One straight stretch of the stock fence, from the strainer at the first stand to the one at the last: the wire lies on the left of the way it runs (the brook's
 * field side), along the strainers' faces, and the line posts stand in from the line so theirs touch it too. `turns` is how far round each
 * end's post its wire ends, where the fence turns towards the wire (`turnHalf`).
 */
function stockStretch(
  partsAt: (x: number) => Parts, mats: WireFenceMaterials, stands: Stand[], groundY: (x: number, z: number) => number, random: Random, standing: Set<string>, turns: readonly number[],
): void {
  const F = STOCK_FENCE;
  const plain = mats.plain;
  if (!plain) throw new TypeError('a stock fence needs its plain wire (stockFenceMaterials)');
  const n = stands.length - 1;
  const { ux = NaN, uz = NaN } = stands[0] ?? {};
  const [nx, nz] = [uz, -ux];
  const facing = Math.atan2(nx, nz); // turns a post's first edge to the wire
  const length = Math.hypot((stands[n]?.x ?? NaN) - (stands[0]?.x ?? NaN), (stands[n]?.z ?? NaN) - (stands[0]?.z ?? NaN));
  const run = Math.min(F.strut.run, length * 0.42, length / n - 0.3); // short of the first line post, and of the other end's strut
  stands.forEach((p, k) => {
    const parts = partsAt(p.x);
    const page = Math.floor(random() * 4);
    const tall = (random() - 0.5) * 0.04;
    if (k > 0 && k < n) {
      const back = F.strainer - F.post;
      parts.add(mats.post, roundPostGeometry(F.post, F.postHeight + tall, 8, page), p.x + nx * back, p.y, p.z + nz * back, 0, facing);
      const out = F.strainer + F.wire * 2;
      for (const h of stockStrands()) parts.add(plain, new THREE.CylinderGeometry(0.0022, 0.0022, 0.03, 3, 1, true), p.x + nx * out, p.y + h, p.z + nz * out, 0, facing, 0.35); // a staple over each strand
      return;
    }
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    if (!standing.has(key)) {
      parts.add(mats.strainer, roundPostGeometry(F.strainer, F.strainerHeight + tall, 10, page), p.x, p.y, p.z, 0, facing);
      for (const h of stockStrands()) parts.add(plain, new THREE.CylinderGeometry(F.strainer + 0.0035, F.strainer + 0.0035, 0.006, 10, 1, true), p.x, p.y + h, p.z, 0, facing); // each strand tied round it
    }
    standing.add(key);
    const way = k ? -1 : 1;
    const [fx, fz] = [p.x + ux * way * run, p.z + uz * way * run];
    const inside = F.strainer * 0.5;
    const [head, foot]: [Point3, Point3] = [[p.x + ux * way * inside, p.y + F.strut.top, p.z + uz * way * inside], [fx, groundY(fx, fz) - F.strut.foot, fz]];
    // On a steep bank the ground falls away from its foot, so it is driven on, the way it leans, until it is as deep under the lowest of the turf round it.
    const falls = groundY(fx, fz) - Math.min(...[[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]].map(([dx = 0, dz = 0]) => groundY(fx + dx, fz + dz)));
    const on = falls > 0.2 ? Math.min(0.4, falls / (head[1] - foot[1])) : 0;
    parts.rod(mats.strainer, head, [foot[0] + (foot[0] - head[0]) * on, foot[1] + (foot[1] - head[1]) * on, foot[2] + (foot[2] - head[2]) * on], F.strut.r, F.strut.r, 6);
  });
  for (let k = 0; k < n; k++) {
    const [a, b] = [stands[k], stands[k + 1]];
    if (!a || !b) continue;
    const parts = partsAt((a.x + b.x) / 2);
    const out = F.strainer + F.wire;
    // The wire's end at a stand: abeam of it, or round its face by the turn at the stretch's own ends, at the height it has there.
    const at = (p: Stand, h: number): Point3 => {
      const turn = p === a && k === 0 ? (turns[0] ?? 0) : p === b && k === n - 1 ? -(turns[1] ?? 0) : 0;
      const [over, back] = [out * Math.cos(turn), out * Math.sin(turn)];
      return [p.x + nx * over + ux * back, p.y + h, p.z + nz * over + uz * back];
    };
    for (const h of stockStrands()) parts.add(plain, plainStrand(at(a, h), at(b, h), h === F.barb ? F.wire * 0.55 : F.wire)); // under the barbs too: across a field the ribbon thins to their dots
    parts.add(mats.wire, barbedStrand(at(a, F.barb), at(b, F.barb), 0, F.ribbon));
  }
}

/** Where a polyline's length `s` falls: the point and the unit direction there. */
function along(points: ReadonlyArray<readonly number[]>, s: number): { x: number, z: number, ux: number, uz: number } {
  let left = s;
  for (let i = 0; i + 1 < points.length; i++) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    if (left <= len || i + 2 === points.length) {
      const f = len ? Math.min(left, len) / len : 0;
      return { x: points[i][0] + (points[i + 1][0] - points[i][0]) * f, z: points[i][1] + (points[i + 1][1] - points[i][1]) * f, ux: (points[i + 1][0] - points[i][0]) / (len || 1), uz: (points[i + 1][1] - points[i][1]) / (len || 1) };
    }
    left -= len;
  }
  return { x: points[0][0], z: points[0][1], ux: 1, uz: 0 };
}

/**
 * A line of fence along `points` ([[x, z], ...], game metres), open in `gaps` ([from, to] metres along it): a strainer and strut at each end of
 * every stretch and at each corner, a line post about every 3 m between, wire between all of them, and a collider along each span (`fixedBox`),
 * which a down post does not break. `kind` 'barbed' is the Old Pit's, three slack strands and a post or two down; 'stock' the brook's (`stockStretch`, #1535),
 * which needs its plain wire (`stockFenceMaterials`). `parts` may be a function of x, to keep a long fence in stretches that are culled on their own. Returns { spans, posts, strainers } for the tests to count.
 */
export function wireFenceRun({ parts, mats, points, gaps = [], groundY, fixedBox, random, standing = new Set(), kind = 'barbed' }: {
  parts: Parts | ((x: number) => Parts), mats: WireFenceMaterials, points: ReadonlyArray<readonly number[]>, gaps?: ReadonlyArray<readonly number[]>,
  groundY: (x: number, z: number) => number, fixedBox: FixedBox, random: Random, standing?: Set<string>, kind?: WireFenceKind,
}): { spans: number, posts: number, strainers: number } {
  const lens = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const corners: number[] = [];
  lens.reduce((s, l, i) => {
    if (i) corners.push(s);
    return s + l;
  }, 0);
  const total = lens.reduce((a, b) => a + b, 0);
  // The stretches between gaps, each cut again at the corners, so each is straight with a strainer at either end.
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  let stretches: number[][] = [];
  let from = 0;
  for (const [g0 = NaN, g1 = NaN] of sorted) {
    if (g0 > from) stretches.push([from, g0]);
    from = Math.max(from, g1);
  }
  if (from < total) stretches.push([from, total]);
  stretches = stretches.flatMap(([a = NaN, b = NaN]) => {
    const cuts = corners.filter((c) => c > a + 0.5 && c < b - 0.5);
    const edges = [a, ...cuts, b];
    return edges.slice(1).map((e, i) => [edges[i], e]);
  });
  const out = { spans: 0, posts: 0, strainers: 0 };
  const stock = kind === 'stock';
  const partsAt = typeof parts === 'function' ? parts : (): Parts => parts;
  const stand = (s: number): { x: number, z: number, ux: number, uz: number, y: number } => {
    const p = along(points, s);
    return { ...p, y: groundY(p.x, p.z) };
  };
  stretches.forEach(([s0 = NaN, s1 = NaN], at) => {
    const n = Math.max(1, stock ? Math.ceil((s1 - s0) / STOCK_FENCE.piece - 1e-6) : Math.round((s1 - s0) / WIRE_FENCE.piece));
    const stands = Array.from({ length: n + 1 }, (_, k) => stand(s0 + ((s1 - s0) * k) / n));
    // The way this stretch runs: its first stand can fall on the corner before it, where the polyline still answers with the last one's.
    const [first, last] = [stands[0], stands[n]];
    const far = Math.hypot(last.x - first.x, last.z - first.z) || 1;
    for (const p of stands) Object.assign(p, { ux: (last.x - first.x) / far, uz: (last.z - first.z) / far });
    if (stock) {
      const way = (i: number, joins: boolean): Pick<Stand, 'ux' | 'uz'> => (joins ? along(points, ((stretches[i]?.[0] ?? NaN) + (stretches[i]?.[1] ?? NaN)) / 2) : first);
      const turns = [turnHalf(way(at - 1, stretches[at - 1]?.[1] === s0), first), turnHalf(first, way(at + 1, stretches[at + 1]?.[0] === s1))];
      stockStretch(partsAt, mats, stands, groundY, random, standing, turns);
    }
    const down = stands.map((p, k) => !stock && k > 0 && k < n && random() < WIRE_FENCE.downShare);
    stands.forEach((p, k) => {
      const way = k ? -1 : 1; // a strut leans in from the end it holds
      if (stock) { /* stockStretch stands its own */ }
      else if (k === 0 || k === n) addStrainer(partsAt(p.x), mats, p.x, p.y, p.z, p.ux * way, p.uz * way, standing, groundY(p.x + p.ux * way * 1.5, p.z + p.uz * way * 1.5) - 0.12);
      else addPost(partsAt(p.x), mats, p.x, p.y, p.z, { lean: (random() - 0.5) * 0.06, lean2: (random() - 0.5) * 0.06, yaw: Math.atan2(p.ux, p.uz), down: down[k] });
      out[k === 0 || k === n ? 'strainers' : 'posts']++;
    });
    for (let k = 0; k < n; k++) {
      const a = stands[k];
      const b = stands[k + 1];
      const slack = down[k] || down[k + 1] ? 0.3 : 0;
      if (!stock) addSpan(partsAt(a.x), mats, [a.x, a.y, a.z], [b.x, b.y, b.z], random, slack);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      fixedBox((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.6, (a.z + b.z) / 2, len / 2, 0.6, 0.07, Math.atan2(-(b.z - a.z), b.x - a.x));
      out.spans++;
    }
  });
  return out;
}

/** What the fencing kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Fencing',
  about: 'Fence posts, rails and the post-and-wire fence with its barbed wire, by kind',
  pieces: [
    {
      name: 'addPost', about: 'A line post of a post-and-wire fence, put into a `Parts` standing at (x, y, z)', takes: 'parts, mats, x, y, z, { lean, slant, ... }',
      sample: (): THREE.Object3D => addPost(new Parts(), wireFenceMaterials(sampleRandom()), 0, 0, 0).build(),
    },
    {
      name: 'addSpan', about: 'The three strands of barbed wire from one post to the next, put into a `Parts`', takes: 'parts, mats, a, b, random, slack',
      sample: (): THREE.Object3D => {
        const parts = new Parts();
        addSpan(parts, wireFenceMaterials(sampleRandom()), [0, 0, 0], [3, 0, 0], sampleRandom());
        return parts.build();
      },
    },
    {
      name: 'fencePostPieces', about: 'A fence post as pieces for `addPieces`, standing at its origin', takes: 'kind, { lean, slant, ... } (FencePostOpts)',
      kinds: FENCE_POST_KINDS, sample: (kind = 'line'): THREE.Object3D => {
        const post = wireFenceMaterials(sampleRandom()).post;
        return rolePieces(fencePostPieces(kind), { post, cap: post });
      },
    },
    {
      name: 'fenceRailGeometry', about: 'One rail of a post-and-rail fence, `span` m long', takes: 'span, kind', kinds: FENCE_RAIL_KINDS,
      sample: (kind = 'sawn') => sampleMesh(fenceRailGeometry(2.4, kind).translate(0, 0.9, 0)),
    },
    {
      name: 'wireFenceRun', about: 'A line of post-and-wire fence: strainers and struts at the ends and corners, line posts every 3 m, three slack strands of barbed wire, or a stock fence\'s round posts with four taut plain strands under a barbed one',
      takes: '{ parts, mats, points, gaps, groundY, fixedBox, random, kind }', kinds: [...WIRE_FENCE_KINDS],
      sample: (kind = 'barbed'): THREE.Object3D => {
        const parts = new Parts();
        const run = { parts, groundY: () => 0, fixedBox: () => undefined, random: sampleRandom() };
        if (kind === 'stock') wireFenceRun({ ...run, kind, mats: stockFenceMaterials(), points: [[-5, 0], [1, 0], [5, 2.5]] });
        else wireFenceRun({ ...run, mats: wireFenceMaterials(sampleRandom()), points: [[0, 0], [7, 0]] });
        return parts.build();
      },
    },
    {
      name: 'addStrainer', about: 'A strainer post with its strut, put into a `Parts`', takes: 'parts, mats, x, y, z, the way the wire pulls',
      sample: (): THREE.Object3D => {
        const parts = new Parts();
        addStrainer(parts, wireFenceMaterials(sampleRandom()), 0, 0, 0, 1, 0);
        return parts.build();
      },
    },
    {
      name: 'barbedStrand', about: 'One strand of barbed wire between two points, sagging', takes: 'a, b, sag',
      sample: () => sampleMesh(barbedStrand([0, 1, 0], [3, 1, 0]), wireFenceMaterials(sampleRandom()).wire),
    },
    {
      name: 'roundPostGeometry', about: 'A round treated post with its sawn end, for the stock fence\'s timber, its foot in the ground', takes: 'radius, height, sides, which sawn end',
      sample: () => sampleMesh(roundPostGeometry(STOCK_FENCE.strainer, STOCK_FENCE.strainerHeight, 10), stockFenceMaterials().post),
    },
    {
      name: 'plainStrand', about: 'One strand of plain wire pulled straight between two points', takes: 'a, b, radius',
      sample: () => sampleMesh(plainStrand([0, 1, 0], [3, 1, 0]), stockFenceMaterials().plain),
    },
    {
      name: 'stockFenceMaterials', about: 'The stock fence\'s materials: weathered treated timber, galvanised plain wire and its bright barbed strand', takes: 'nothing',
      sample: (): THREE.Object3D => {
        const m = stockFenceMaterials();
        return sideBySide([materialBall(m.post), materialBall(m.plain), materialBall(m.wire)]);
      },
    },
    { name: 'brightBarbedTexture', about: 'A stock fence\'s barbed wire on its ribbon, finer and still galvanised', takes: 'nothing', sample: () => texturePanel(brightBarbedTexture()) },
    { name: 'barbedWireTexture', about: 'The barbed wire drawn on a ribbon, rust and all', takes: 'nothing', sample: () => texturePanel(barbedWireTexture()) },
    {
      name: 'hexNettingTexture', about: 'Galvanised hexagonal netting (chicken wire, about 38 mm mesh) on a clear ground, a tile 15 cm each way', takes: 'nothing',
      sample: () => texturePanel(hexNettingTexture()),
    },
    {
      name: 'hexNettingMaterial', about: 'The hexagonal netting as a cut-out, both sides, its mesh kept in the small mipmaps; one shared, uvs in tiles of HEX_NETTING', takes: 'nothing',
      sample: () => sampleMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), hexNettingMaterial()),
    },
    {
      name: 'treadInPostGeometry', about: 'An electric fence\'s tread-in plastic post: a ribbed stem, the tread and a clip at each tape height', takes: 'height, clip heights',
      sample: () => sampleMesh(treadInPostGeometry(1.15, [0.45, 0.85]), electricFenceMaterials().post),
    },
    {
      name: 'treadInSpikeGeometry', about: 'A tread-in post\'s steel spike, the few centimetres of it showing between the plastic and the grass', takes: 'nothing',
      sample: () => sampleMesh(treadInSpikeGeometry(), electricFenceMaterials().steel),
    },
    { name: 'polytapeTexture', about: 'White electric fence tape, woven, its conductors as dark flecks', takes: 'nothing', sample: () => texturePanel(polytapeTexture(), 1, 0.125) },
    {
      name: 'electricFenceMaterials', about: 'An electric fence\'s materials: faded plastic posts, the tape, black insulators, stout timber posts and steel', takes: 'nothing',
      sample: (): THREE.Object3D => {
        const m = electricFenceMaterials();
        return sideBySide([materialBall(m.post), materialBall(m.tape), materialBall(m.insulator), materialBall(m.timber), materialBall(m.steel)]);
      },
    },
    {
      name: 'wireFenceMaterials', about: 'The wire fence\'s materials: weathered line posts, the strainers and the wire', takes: 'random',
      sample: (): THREE.Object3D => {
        const m = wireFenceMaterials(sampleRandom());
        return sideBySide([materialBall(m.post), materialBall(m.strainer), materialBall(m.wire)]);
      },
    },
  ],
};
