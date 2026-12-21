// A kit for things left to go to ruin (#1003), first used on the Old Pit's relics: rust streaks that run down from a pin or a bolt, a pane broken
// through with a jagged hole and its shards, a weathered folding table and a moulded plastic chair (a boarded window is the timber kit's,
// kits/timber.ts). Pieces go into a `Parts` (parts.ts), so a whole machine or cabin stays a few draw calls; everything is lit and built to real sizes. Its
// textures are quarryTextures.js's (`rustStreakTexture`, `crackedGlassTexture`, `weatheredPlasticTexture`) and the wood is kits/timber.ts's.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { timberTexture } from './kits/timber.ts';
import { rustStreakTexture, rustTexture, weatheredPlasticTexture } from './quarryTextures.ts';
import { Parts } from './parts.ts';
import { sampleRandom, sampleMesh, materialBall, sideBySide, type Kit } from './kits/catalogue.ts';
import type { Random } from '../core/saveData.ts';

/** One rust streak: where it hangs from, the face it is on, how long and wide it is, and how far off the face (as well as `DECAL_OFF`). */
export interface RustStreak { x: number; y: number; z: number; normal: string; len: number; w: number; lift?: number }

/** The kit's materials (`relicMaterials`). */
export type RelicMaterials = Record<'streak' | 'ply' | 'plank' | 'rust' | 'fixing' | 'plastic', THREE.MeshStandardMaterial>;

/** How far a decal stands off the face it is on: clear of the coplanar test's 3 mm, near enough not to show a gap. */
export const DECAL_OFF = 0.005;

/** The rust streaks' material: see-through, drawn over the face it hangs on, lit. */
export function streakMaterial(wear: Random): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: rustStreakTexture(wear), roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.name = 'streak';
  return m;
}

/** The kit's materials, from `wear` (a random stream): rust streaks (see-through, drawn over a face), weathered ply and planks, rusty steel, dark fixings, weathered plastic. */
export function relicMaterials(wear: Random): RelicMaterials {
  const m: RelicMaterials = {
    streak: streakMaterial(wear),
    ply: new THREE.MeshStandardMaterial({ map: timberTexture(wear, 'bare', [128, 118, 100]), roughness: 0.95 }), // ply gone silver-grey in the weather
    plank: new THREE.MeshStandardMaterial({ map: timberTexture(wear, 'bare', [104, 92, 76]), roughness: 0.95 }),
    rust: new THREE.MeshStandardMaterial({ map: rustTexture(wear, '#6e4430'), roughness: 0.9, metalness: 0.2 }),
    fixing: new THREE.MeshStandardMaterial({ color: 0x3a3029, roughness: 0.7, metalness: 0.4 }),
    plastic: new THREE.MeshStandardMaterial({ map: weatheredPlasticTexture(wear), roughness: 0.85 }),
  };
  for (const [k, v] of Object.entries(m)) v.name = `relic-${k}`;
  return m;
}

/**
 * Rust streaks: each `{ x, y, z, normal, len, w }` hangs from (x, y, z) on a face whose outward normal is `normal` ('+x', '-x', '+z' or '-z'), `len` m
 * down it and `w` wide, a decal `DECAL_OFF` off the face. Streaks on one face are spaced by the caller so none lies over another.
 */
export function addRustStreaks(parts: Parts, material: THREE.Material, streaks: readonly RustStreak[]): void {
  for (const s of streaks) {
    const [axis, sign] = [s.normal[1], s.normal[0] === '+' ? 1 : -1];
    const geo = new THREE.PlaneGeometry(s.w, s.len);
    geo.translate(0, -s.len / 2 + s.w * 0.15, 0); // its top a little above the pin, so the stain starts round it
    const ry = axis === 'x' ? (sign * Math.PI) / 2 : sign > 0 ? 0 : Math.PI;
    const off = DECAL_OFF + (s.lift ?? 0);
    parts.add(material, geo, s.x + (axis === 'x' ? sign * off : 0), s.y, s.z + (axis === 'z' ? sign * off : 0), 0, ry, 0);
  }
}

/**
 * A pane `w` by `h` broken through (#1003): the glass left in its frame round a jagged hole whose middle is at `hole` ([u, v] 0..1 across it) and
 * which takes `size` (0..1) of the pane, as a flat shape in x-y facing +z, centred on the origin, with uvs 0..1 over the pane for a cracked texture.
 */
export function brokenPaneGeometry(w: number, h: number, random: Random, { hole = [0.45, 0.5], size = 0.55 }: { hole?: readonly [number, number], size?: number } = {}): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const cx = (hole[0] - 0.5) * w;
  const cy = (hole[1] - 0.5) * h;
  const rx = (w / 2) * size;
  const ry = (h / 2) * size;
  const n = 14;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i % 2 ? 0.45 + random() * 0.3 : 0.8 + random() * 0.35; // in and out: the points of the glass left round the hole
    const x = Math.max(-w / 2 + 0.02, Math.min(w / 2 - 0.02, cx + Math.cos(a) * rx * r));
    const y = Math.max(-h / 2 + 0.02, Math.min(h / 2 - 0.02, cy + Math.sin(a) * ry * r));
    pts.push(new THREE.Vector2(x, y));
  }
  shape.holes.push(new THREE.Path(pts.reverse()));
  const geo = new THREE.ShapeGeometry(shape);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return geo;
}

/** `count` shards of glass lying flat on y = 0 within `spread` m of the origin, each a thin jagged triangle a few centimetres across, facing up. */
export function shardsGeometry(random: Random, count = 8, spread = 0.3): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = (random() - 0.5) * 2 * spread;
    const z = (random() - 0.5) * 2 * spread;
    const s = 0.02 + random() * 0.05;
    const a = random() * Math.PI * 2;
    const [p0, p1, p2] = [0, 2.1, 4.2].map((k) => ({ x: x + Math.cos(a + k + random() * 0.5) * s, z: z + Math.sin(a + k + random() * 0.5) * s }));
    pos.push(p0.x, 0.002, p0.z, p2.x, 0.002, p2.z, p1.x, 0.002, p1.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2).fill(0.5), 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * A steel-legged folding table left out (#1003), 0.8 by 0.6 m and 0.72 m high, at (x, y, z) turned `yaw`, leaning `tilt` on soft ground: a
 * chipboard top gone swollen and grey with a lip round it, four rusty tube legs splayed a little and the cross rails between them.
 */
export function addFoldingTable(parts: Parts, mats: Pick<RelicMaterials, 'ply' | 'rust'>, x: number, y: number, z: number, yaw: number, tilt = 0): void {
  const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const put = (m: THREE.Material, geo: THREE.BufferGeometry): Parts => parts.add(m, geo.applyMatrix4(local));
  put(mats.ply, worldBox(0.8, 0.025, 0.6, 0.8).translate(0, 0.7075, 0));
  for (const s of [-1, 1]) {
    put(mats.rust, worldBox(0.82, 0.03, 0.02, 0.5).translate(0, 0.68, s * 0.29)); // the apron, a lip round the top's underside
    put(mats.rust, worldBox(0.02, 0.03, 0.56, 0.5).translate(s * 0.39, 0.68, 0));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.012, 0.012, 0.67, 6).rotateZ(sx * 0.05).translate(sx * 0.36, 0.335, sz * 0.26);
    put(mats.rust, leg);
  }
  for (const sx of [-1, 1]) put(mats.rust, new THREE.CylinderGeometry(0.009, 0.009, 0.5, 6).rotateX(Math.PI / 2).translate(sx * 0.355, 0.16, 0)); // the rails
}

/**
 * A moulded plastic garden chair (#1003) at (x, y, z) turned `yaw`: a seat with a rolled front edge, a slatted back, arms and four tapered legs, in
 * `material` (`relicMaterials`' weathered plastic). `tipped` lays it on its back, as the wind leaves one.
 */
export function addPlasticChair(parts: Parts, material: THREE.Material, x: number, y: number, z: number, yaw: number, { tipped = false }: { tipped?: boolean } = {}): void {
  const geos: THREE.BufferGeometry[] = [];
  const put = (geo: THREE.BufferGeometry): number => geos.push(geo);
  put(worldBox(0.44, 0.035, 0.42, 0.5).translate(0, 0.44, 0));
  put(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8).rotateZ(Math.PI / 2).translate(0, 0.435, 0.205)); // the rolled front edge
  for (let i = 0; i < 4; i++) put(worldBox(0.075, 0.46, 0.025, 0.5).rotateX(-0.1).translate(-0.165 + i * 0.11, 0.68, -0.225)); // the slats, raked back a little from the seat to the top rail
  put(worldBox(0.46, 0.06, 0.03, 0.5).translate(0, 0.92, -0.25)); // the top rail
  for (const s of [-1, 1]) {
    put(worldBox(0.04, 0.03, 0.4, 0.5).translate(s * 0.235, 0.63, -0.02)); // an arm
    put(worldBox(0.035, 0.2, 0.035, 0.5).translate(s * 0.235, 0.53, 0.16));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(new THREE.CylinderGeometry(0.016, 0.024, 0.43, 6).translate(sx * 0.19, 0.215, sz * 0.18));
  // Tipped, it lies back on its top rail and its back legs' feet: turned over backwards, then set down so its lowest point is on the ground.
  const tip = tipped ? new THREE.Matrix4().makeRotationX(-1.3) : new THREE.Matrix4();
  let low = Infinity;
  for (const g of geos) {
    g.applyMatrix4(tip);
    g.computeBoundingBox();
    if (g.boundingBox) low = Math.min(low, g.boundingBox.min.y);
  }
  const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y - low - 0.005, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
  for (const g of geos) parts.add(material, g.applyMatrix4(local));
}

/** Some of the kit's pieces put into a `Parts`, and what it builds. */
function sampleParts(add: (parts: Parts) => void): THREE.Group {
  const parts = new Parts();
  add(parts);
  return parts.build();
}

/** What the relics kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The relics',
  about: 'Things left to go to ruin: rust streaks, broken panes and their shards, a weathered folding table and a plastic chair',
  pieces: [
    {
      name: 'streakMaterial', about: 'The rust streaks\' material: see-through, drawn over the face it hangs on', takes: 'random',
      sample: () => materialBall(streakMaterial(sampleRandom())),
    },
    {
      name: 'relicMaterials', about: 'The kit\'s materials: rust streaks, weathered ply and planks, rusty steel, dark fixings, weathered plastic', takes: 'random',
      sample: () => sideBySide(Object.values(relicMaterials(sampleRandom())).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'addRustStreaks', about: 'Rust streaks hanging from a pin or bolt down a face, as decals just off it; here down a plain wall facing +z', takes: 'parts, material, streaks',
      sample: (): THREE.Group => {
        const wall = sampleMesh(new THREE.BoxGeometry(1.2, 1.2, 0.1).translate(0, 0.6, -0.05));
        const streaks = sampleParts((parts) => {
          addRustStreaks(parts, streakMaterial(sampleRandom()), [
            { x: -0.3, y: 1.1, z: 0, normal: '+z', len: 0.7, w: 0.12 }, { x: 0.2, y: 1.0, z: 0, normal: '+z', len: 0.5, w: 0.1 },
          ]);
        });
        const g = new THREE.Group();
        g.add(wall, streaks);
        return g;
      },
    },
    {
      name: 'brokenPaneGeometry', about: 'A pane broken through with a jagged hole, the glass left round it, flat in x-y facing +z with uvs 0..1', takes: 'w, h, random, { hole, size }',
      sample: () => sampleMesh(brokenPaneGeometry(0.8, 1, sampleRandom()).translate(0, 0.5, 0)),
    },
    {
      name: 'shardsGeometry', about: 'A scatter of glass shards lying flat', takes: 'random, count, spread',
      sample: () => sampleMesh(shardsGeometry(sampleRandom()).translate(0, 0.01, 0)),
    },
    {
      name: 'addFoldingTable', about: 'A steel-legged folding table left out, 0.8 by 0.6 m: a swollen grey chipboard top and rusty tube legs', takes: 'parts, materials, x, y, z, yaw, tilt',
      sample: () => sampleParts((parts) => { addFoldingTable(parts, relicMaterials(sampleRandom()), 0, 0, 0, 0); }),
    },
    {
      name: 'addPlasticChair', about: 'A moulded plastic garden chair with a slatted back and arms, upright or tipped on its back (both shown)', takes: 'parts, material, x, y, z, yaw, { tipped }',
      sample: (): THREE.Group => {
        const material = relicMaterials(sampleRandom()).plastic;
        return sideBySide([false, true].map((tipped) => sampleParts((parts) => { addPlasticChair(parts, material, 0, 0, 0, 0, { tipped }); })), 0.3);
      },
    },
  ],
};
