// What every kit holds (#1895): each kit module exports `KIT`, a list of its pieces, so a session sees what is there before it builds its own.
// `node tools/kitCatalogue.mjs` prints them all into docs/kits.md with each piece's price and how many files use it, the kit line-up scene
// (`scene kits`, debug/kitLineup.ts) stands every piece in rows by kit, and tests/kitCatalogue.test.js fails a kit module without its list or
// a page that is behind the kits, and an exported function that is neither a piece nor a helper with why.
//
// A piece is one thing a place takes from the kit: a model, a set of pieces for `addPieces`, a texture or a material. Its `sample` builds one
// of it the way a place would, standing on the ground at its origin, to be priced and looked at; a texture or a material is shown on a panel.

import * as THREE from 'three';
import { streamFor } from '../propStreams.ts';

/** One piece of a kit. */
export interface KitPiece {
  /** The exported function (or class) a place calls for it, by its name in the code, so the catalogue can count the files that use it. */
  name: string;
  /** What it is, in a line. */
  about: string;
  /** What it takes: its arguments, and its kinds if it has them. */
  takes: string;
  /** Its kinds, if it is made by kind: the line-up stands each, and the first is the one priced. */
  kinds?: readonly string[];
  /** The plain far version the far detail swaps it for, by name, if it has one. */
  far?: string;
  /** Builds one of it (of `kind`, if it has kinds), standing at its origin. */
  sample(kind?: string): THREE.Object3D;
}

/** A kit: what it is for and its pieces. */
export interface Kit {
  /** Its name, as the line-up's board and the page's heading give it. */
  name: string;
  /** What it is for, in a line. */
  about: string;
  pieces: readonly KitPiece[];
  /** Why a kit module has no piece of its own to show (a module of measures or of what the others share), when `pieces` is empty. */
  noPieces?: string;
  /**
   * Every other function the module exports, by name, with why it isn't a piece (it returns numbers or a layout, paints onto a canvas handed in,
   * or builds a whole place): tests/kitCatalogue.test.js fails an export that is neither, so a new builder can't be left off the catalogue.
   */
  helpers?: Readonly<Record<string, string>>;
  /**
   * What a kit of sounds holds, by name, with what each is (#1896): heard, not seen, so listed on the page with the files that use it but not
   * stood in the line-up or priced. tests/kitCatalogue.test.js holds each to an export, as it does a piece.
   */
  heard?: Readonly<Record<string, string>>;
}

/** The fixed stream every sample draws from, so a sample is the same each time it is built and moves no game stream. */
export const sampleRandom = (): (() => number) => streamFor('kitSample');

let plain: THREE.MeshStandardMaterial | null = null;
/** The plain grey a sample uses for a piece that takes its material from the place that uses it. */
export function sampleMaterial(): THREE.MeshStandardMaterial {
  plain ??= new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.7, metalness: 0.1 });
  return plain;
}

/** A geometry as a mesh in `material` (the plain grey if none). */
export function sampleMesh(geo: THREE.BufferGeometry, material: THREE.Material = sampleMaterial()): THREE.Mesh {
  return new THREE.Mesh(geo, material);
}

/** A texture on a panel `w` by `h` m standing upright on the ground, its face towards +z. */
export function texturePanel(texture: THREE.Texture, w = 1, h = 1): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }));
}

/** A material on a ball 0.5 m across, sitting on the ground. */
export function materialBall(material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 10).translate(0, 0.25, 0), material);
}

/** Pieces with a `role` (the gates kit's `GatePiece`, the ground kit's `GratePiece`) as meshes, each in the plain grey or `mats[role]`. */
export function rolePieces(pieces: readonly { role: string, geo: THREE.BufferGeometry }[], mats: Partial<Record<string, THREE.Material>> = {}): THREE.Group {
  const g = new THREE.Group();
  for (const p of pieces) g.add(sampleMesh(p.geo, mats[p.role] ?? sampleMaterial()));
  return g;
}

/** Objects in a group, side by side along x, `gap` m apart, so one sample can show a part that comes as a set. */
export function sideBySide(objects: readonly THREE.Object3D[], gap = 0.1): THREE.Group {
  const g = new THREE.Group();
  let x = 0;
  for (const o of objects) {
    const box = new THREE.Box3().setFromObject(o);
    const w = box.isEmpty() ? 0 : box.max.x - box.min.x;
    o.position.x += x - (box.isEmpty() ? 0 : box.min.x);
    g.add(o);
    x += w + gap;
  }
  return g;
}
