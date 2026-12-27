// The village's materials, made once (world/villageProps.ts): walls, roofs, paint, metal, glass that glows after dark, and the painted doors.

import * as THREE from 'three';
import { corrugatedTexture } from './outbuildingProps.ts';
import { stoneTexture } from './kits/stone.ts';
import { beddingMaterial } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { lightLanterns } from './kits/streetFurniture.ts';
import { concreteTexture } from './kits/concrete.ts';
import { doorTexture, sashTexture } from './neighbourTextures.ts';
import { timberTexture } from './kits/timber.ts';
import { glaze, overPane } from './villageWindows.ts';
import { slateTexture } from './neighbourFarmProps.ts';
import type { Random } from '../core/saveData.ts';
import { brickTexture, clayTileTexture, thatchTexture, pavingTexture, hedgeTexture } from './villageTextures.ts';
import { phoneKioskTexture } from './phoneKioskTextures.ts';

/** Every material the village uses, as `makeVillageMaterials` makes them. */
export type VillageMaterials = ReturnType<typeof materialSet> & { setNight: (darkness: number) => void };

const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

/**
 * `mat` drawn over what it lies a few centimetres in front of, from however far: at 250 m two faces under 8 cm apart have the same depth, and the garage's sign
 * and windows came and went in its brick (#1518). `steps` of depth, more for each layer, and none for its slope, which edge-on would bring it through a wall.
 */
export function overFrom<T extends THREE.Material>(mat: T, steps: number): T {
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = 0;
  mat.polygonOffsetUnits = -steps;
  return mat;
}

/**
 * Every material the village uses. `doorColours` are the paints of the front doors; `renders` the paints of the rendered walls.
 */
export function makeVillageMaterials(random: Random, { doorColours = [], renders = [] }: { doorColours?: readonly string[], renders?: ReadonlyArray<string | undefined> } = {}): VillageMaterials {
  const m = materialSet(random);
  for (const c of doorColours) m.doors[c] = new THREE.MeshStandardMaterial({ map: doorTexture(random, c, { brass: false }), roughness: 0.5 });
  for (const c of renders) m.renders[String(c)] = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'painted', c), roughness: 0.9 });
  const setNight = (darkness: number): void => {
    const k = Math.max(0, Math.min(1, (darkness - 0.3) / 0.5));
    m.glow.emissiveIntensity = k * 0.9;
    m.kiosk.emissiveIntensity = k * 0.95;
    m.lampGlow.emissiveIntensity = k * 1.6;
    lightLanterns(k); // the street's (#1546)
    m.fanGlass.emissiveIntensity = k * 0.7;
    m.signGlow.emissiveIntensity = k * 0.9;
  };
  return Object.assign(m, { setNight });
}

/** The village's materials before the paints are added, in the order their textures draw. */
function materialSet(random: Random) {
  const renderPaints: Record<string, THREE.MeshStandardMaterial> = {};
  const doorPaints: Record<string, THREE.MeshStandardMaterial> = {};
  return {
    stone: new THREE.MeshStandardMaterial({ map: stoneTexture(random), roughness: 0.95 }),
    dressed: paletteMaterial('dressedStone'), // a door's surround and step (#1511)
    brick: new THREE.MeshStandardMaterial({ map: brickTexture(random), roughness: 0.92 }),
    brickDark: std(0x6b3a2c),
    render: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'painted', '#e4dcc4'), roughness: 0.9 }),
    renders: renderPaints,
    slate: new THREE.MeshStandardMaterial({ map: slateTexture(random), roughness: 0.8, side: THREE.DoubleSide }),
    clay: new THREE.MeshStandardMaterial({ map: clayTileTexture(random), roughness: 0.85, side: THREE.DoubleSide }),
    thatch: new THREE.MeshStandardMaterial({ map: thatchTexture(random), roughness: 1, side: THREE.DoubleSide }),
    tin: new THREE.MeshStandardMaterial({ map: corrugatedTexture(random, '#8d9294', 0.3), roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }),
    timber: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare'), roughness: 0.9 }),
    weathered: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.95 }),
    paint: std(0xeeece4, { roughness: 0.5 }),
    paintDark: std(0x2b3a34, { roughness: 0.55 }),
    fascia: std(0xe8e5da, { roughness: 0.6 }),
    lead: std(0x6c7176, { roughness: 0.6, metalness: 0.4 }),
    iron: std(0x1f2326, { roughness: 0.5, metalness: 0.6 }),
    grating: std(0x1f2326, { roughness: 0.5, metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), // the forecourt's drains, iron laid in the concrete and drawn over it from however far (#1520)
    // Gutters are half-round troughs, seen from inside as well as out.
    gutter: overFrom(std(0x2b3033, { roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }), 1), // (and the garage's dark boards)
    brass: std(0xb8a24a, { roughness: 0.4, metalness: 0.7 }),
    pot: std(0x9a5a38),
    groundPaint: std(0xe9e7dc, { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), // the garage's bay lines and lettering on its floor and forecourt, drawn over the concrete from however far (#1520)
    concrete: new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'slab'), roughness: 0.95 }),
    paving: new THREE.MeshStandardMaterial({ map: pavingTexture(random), roughness: 0.95 }),
    kerb: std(0x9b9a92, { roughness: 0.95 }),
    hedge: new THREE.MeshStandardMaterial({ map: hedgeTexture(random), roughness: 1 }),
    leaf: std(0x3c6a2e, { roughness: 1 }),
    bark: std(0x4a3a2a, { roughness: 1 }),
    crown: std(0x3f6a2c, { roughness: 1 }),
    blooms: [std(0xd8423a, { roughness: 0.7 }), std(0xf0c030, { roughness: 0.7 }), std(0xc064c8, { roughness: 0.7 }), std(0xf4f0e8, { roughness: 0.7 })],
    bedding: beddingMaterial(), // the tubs' and window boxes' planting (#1511), on numbers of its own
    glass: overFrom(glaze(new THREE.MeshStandardMaterial()), 1), // rooms behind it and the sky over it (villageWindows.ts, #1517)
    // Windows and lamps glow once it is dark (setNight): the emissive is scaled with the darkness, never a light.
    glow: overFrom(glaze(new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveMap: overPane(sashTexture(true)), emissiveIntensity: 0 })), 1),
    // The little panes over a front door: plain dark glass, lit from inside after dark (a window's sash texture would stretch over them).
    fanGlass: new THREE.MeshStandardMaterial({ color: 0x2a3640, emissive: 0xffd88a, emissiveIntensity: 0, roughness: 0.15, metalness: 0.2 }),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xddd6c0, emissive: 0xffd88a, emissiveIntensity: 0, roughness: 0.4 }),
    signGlow: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9b0, emissiveIntensity: 0, roughness: 0.5 }),
    // Plain glass you can see through (the shop window, the bus shelter, the phone box's panes).
    clear: new THREE.MeshStandardMaterial({ color: 0xa8c4d0, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    kiosk: new THREE.MeshStandardMaterial({ map: phoneKioskTexture(), emissive: 0xffffff, emissiveMap: phoneKioskTexture(true), emissiveIntensity: 0, roughness: 0.42, metalness: 0.08 }), // the telephone kiosk, its lamp on inside after dark (#1545)
    red: std(0xb4141b, { roughness: 0.45, metalness: 0.15 }),
    doors: doorPaints,
  };
}
