import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materialBall, sampleMesh, sideBySide, type Kit } from '../../world/kits/catalogue.ts';

// Small helpers and a default palette shared by the cab and interior kit (TODO 340). Every builder takes `mats` to override any of
// these, so a vehicle can give its seats its own vinyl or its switches its own plastic; the mud coat copies them per vehicle.

/** The kit's default materials by name. */
/** A model's shared materials by name, as a quad's `MAT` (quadModel.js) or a builder's own set is passed to the part builders. */
export type MatSet = Record<string, THREE.MeshStandardMaterial>;

export interface CabMats {
  plastic: THREE.MeshStandardMaterial;
  greyPlastic: THREE.MeshStandardMaterial;
  bakelite: THREE.MeshStandardMaterial;
  vinyl: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  webbing: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  paintedSteel: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  tintedGlass: THREE.MeshStandardMaterial;
  mirror: THREE.MeshStandardMaterial;
  reflector: THREE.MeshStandardMaterial;
  lensClear: THREE.MeshStandardMaterial;
  lensAmber: THREE.MeshStandardMaterial;
  lensRed: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
}

/** What a builder's `mats` may override: any of the palette, or a part of its own (a mirror's `housing`, a seat's `frame`). */
export type KitMats = Partial<Record<string, THREE.Material>>;

let palette: CabMats | null = null;

/** The kit's default materials, made once. */
export function cabMats(): CabMats {
  if (palette) return palette;
  const std = (color: number, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  palette = {
    plastic: std(0x1c1d1f, 0.7), // black moulded plastic
    greyPlastic: std(0x55585c, 0.65),
    bakelite: std(0x161210, 0.35), // an old hard steering wheel rim or knob
    vinyl: std(0x232323, 0.55), // seat vinyl
    leather: std(0x1a1a1a, 0.6),
    rubber: std(0x151515, 0.9),
    webbing: std(0x34373b, 0.9), // seat belt
    chrome: std(0xd8dadc, 0.14, 1),
    steel: std(0x6c7074, 0.45, 0.7),
    paintedSteel: std(0x2a2b2d, 0.5, 0.35),
    alloy: std(0xb9bcbf, 0.32, 0.85),
    red: std(0xc01818, 0.45),
    glass: std(0x9fb4bd, 0.05, 0.1, { transparent: true, opacity: 0.35 }),
    tintedGlass: std(0x12181a, 0.05, 0.1, { transparent: true, opacity: 0.78 }), // a roof light's
    mirror: std(0xc8d2d8, 0.04, 1),
    reflector: std(0xe6e6e6, 0.1, 1),
    lensClear: std(0xf2f4f5, 0.08, 0, { transparent: true, opacity: 0.55 }),
    lensAmber: std(0xff8a1a, 0.15, 0, { transparent: true, opacity: 0.8 }),
    lensRed: std(0xb3120c, 0.15, 0, { transparent: true, opacity: 0.85 }),
    dark: std(0x0b0b0b, 0.9), // the dark behind slots and holes
  };
  return palette;
}

/** A rounded box geometry, the corner radius kept inside the box. A corner of 4 mm or less is one step round, a third of the triangles, as nobody could see a second. */
export function rounded(w: number, h: number, d: number, r: number, segments = r <= 0.004 ? 1 : 2): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, segments, Math.max(1e-4, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)));
  g.deleteAttribute('uv');
  return g;
}

/** Merges geometries whatever their attributes and indexing (keeps position and normal only). */
export function merge(geos: (THREE.BufferGeometry | null | undefined | false)[]): THREE.BufferGeometry {
  const list = geos.filter((g) => !!g).map((g) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  const mixed = list.some((g) => g.index) && list.some((g) => !g.index);
  return mergeGeometries(mixed ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list);
}

/** A mesh of `geo` in `mat`, added to `parent`, named if given (a named mesh isn't merged away by mergeStatic). */
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent?: THREE.Object3D | null, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  if (parent) parent.add(m);
  return m;
}

/** A group that mergeStatic leaves alone (a moving part). */
export function keepGroup(name?: string): THREE.Group {
  const g = new THREE.Group();
  if (name) g.name = name;
  g.userData.keep = true;
  return g;
}

/**
 * Marks every mesh of `model` in one of `trim` as nothing you could tell from outside at a distance (a dash, a carpet, a seat's frame): the far detail leaves it
 * out with the bolts beyond `vehicleDetailDistance` (world/farDetail.ts), though it is big, as the inside's small parts are merged by material (#2318).
 */
export function leaveOutFarOff(model: THREE.Object3D, trim: readonly THREE.Material[]): void {
  model.traverse((o) => {
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && trim.includes(o.material)) o.userData.farOff = true;
  });
}

/** The same for a car's door cards alone, where their material `card` is on its seats too, which are seen from across the farm (#2319). */
export function leaveOutDoorCards(model: THREE.Object3D, card: THREE.Material): void {
  for (const side of ['doorLeft', 'doorRight']) {
    const door = model.getObjectByName(side);
    if (door) leaveOutFarOff(door, [card]);
  }
}

/** What the parts kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Parts',
  about: 'The cab and interior kit\'s default materials and the rounded box its small parts are made of',
  helpers: {
    merge: 'merges geometries handed in',
    mesh: 'makes a mesh from a geometry and material handed in',
    keepGroup: 'a group the far detail keeps',
    leaveOutFarOff: 'marks a model\'s trim the far detail leaves out',
    leaveOutDoorCards: 'marks a car\'s door cards the same way',
  },
  pieces: [
    {
      name: 'cabMats', about: 'The kit\'s default materials by name (plastic, vinyl, chrome, steel, alloy, glass, lenses and so on), made once and shared', takes: 'nothing',
      sample: (): THREE.Object3D => {
        const m = cabMats();
        return sideBySide([materialBall(m.plastic), materialBall(m.vinyl), materialBall(m.chrome), materialBall(m.steel), materialBall(m.alloy), materialBall(m.red)]);
      },
    },
    {
      name: 'rounded', about: 'A rounded box geometry with no UVs, the corner radius kept inside the box', takes: 'w, h, d, r, segments',
      sample: () => sampleMesh(rounded(0.4, 0.2, 0.2, 0.04).translate(0, 0.1, 0), cabMats().plastic),
    },
  ],
};
