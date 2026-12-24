// The yard's lights at night (#817, #171): a floodlight on the barn's gable over the doors and another on a timber pole behind the fuel tanks, so the yard is not black
// at dusk but for the barn's bulb. Each is a black halogen floodlight (finned back, hood, glass front, a round sensor under it) with a hard cone of light on the yard,
// the glass lit when on. They run off the generator like the barn's bulb and come on after dark (`yardLightLevel`). The lights are made once, here, and only dimmed.

import * as THREE from 'three';
import { bag, restingHeight, lampMaterials, lampPoleParts, poleMaterials, floodlight, POLE, type LampMaterials } from './yardKit.ts';
import { barnFrame, barnShape, barnInOwnFrame, isBarnLayout, type BarnLayout } from './barn.ts';
import type { BuildContext } from './buildContext.ts';
import { poleSpot, yardLightPole } from './yardPlaces.ts';


export const FLOOD_CANDELA = 120; // candela of each floodlight at full, the cone's brightness on the yard

/** 0..1 how brightly the yard lights burn: off in daylight, up through dusk, and off when the generator is. */
export function yardLightLevel(darkness: number, powered: boolean): number {
  if (!powered) return 0;
  const t = Math.max(0, Math.min(1, (darkness - 0.3) / 0.25));
  return t * t * (3 - 2 * t);
}

// Where the pole stands is worked out in yardPlaces.ts (#1227), which the placement list reads; here too, as the lights' own.
export { poleSpot };

/** Where the barn's floodlight hangs, in the world: on the door wall, past the leaves, with the way it faces (a heading) and the ground it lights. */
export function gableSpot(layout: BarnLayout, floorY: number): { x: number, y: number, z: number, heading: number } {
  const s = barnShape(barnInOwnFrame(layout));
  const f = barnFrame(layout);
  // The barn has no gable over its doors: the light hangs on the wall under the eaves, past where the door leaves rest.
  const p = f.toWorld(s.outer.maxX + 0.3, s.z + (s.door.maxZ - s.z) + 4.4);
  return { x: p.x, y: floorY + s.wallHeight - 0.6, z: p.z, heading: f.headingToWorld(Math.PI / 2) };
}

/** One lamp: the floodlight group at (x, y, z) facing `heading`, its spot light (off) aimed at the ground `reach` metres out, and the lens. Returns { group, light, lens }. */
function lamp(mats: LampMaterials, x: number, y: number, z: number, heading: number, ground: number, reach: number): { group: THREE.Group, light: THREE.SpotLight } {
  const group = new THREE.Group();
  group.name = 'floodlight';
  const plate = bag();
  const fl = floodlight(plate, mats, mats.lens);
  group.add(plate.group(), fl.head, fl.sensor);
  group.position.set(x, y, z);
  group.rotation.y = heading;
  const light = new THREE.SpotLight(0xfff0d0, 0, 34, 0.75, 0.55, 1.5);
  const out = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  light.position.set(x + out.x * 0.35, y - 0.05, z + out.z * 0.35);
  light.target.position.set(x + out.x * reach, ground, z + out.z * reach);
  return { group, light };
}

/**
 * The yard's two floodlights and the pole one hangs on. Returns the group (`userData.set(level)` sets both lights and the glass), or null on a farm without the yard.
 * The pole is timber, set in a concrete collar, with a steel arm and brace, a junction box and the cable's conduit running down it.
 */
export function buildYardLights({ scene, layout, heights, fixedBox, random }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'>): THREE.Group | null {
  if (!layout.farmstead?.yard) return null;
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const mats = lampMaterials(random);
  const group = new THREE.Group();
  group.name = 'yardLights';
  const lamps: { group: THREE.Group, light: THREE.SpotLight }[] = [];

  // On the barn's door gable.
  if (!isBarnLayout(layout) || !layout.barn) throw new TypeError('the yard lights have no barn to hang on'); // reading its place threw
  const gable = gableSpot(layout, ground(layout.barn.x, layout.barn.z));
  const onGable = lamp(mats, gable.x, gable.y, gable.z, gable.heading, ground(gable.x, gable.z), 9);
  group.add(onGable.group);
  lamps.push(onGable);

  // On the pole behind the tanks, clamped just under its top and tipped down at the yard (south, the way the tanks' labels face; #1405).
  const pole = yardLightPole(layout);
  const y0 = restingHeight(ground, pole.x, pole.z, 0.3, 0.3);
  const { timber, concrete } = poleMaterials(random); // creosoted timber, precast concrete
  const b = bag();
  const { parts, glass, facing, lens } = lampPoleParts(mats, timber, concrete);
  const head = new THREE.Group();
  head.name = 'floodlight';
  for (const p of parts) {
    p.geo.translate(pole.x, y0, pole.z);
    if (p.material !== lens) b.add(p.material, p.geo);
    else head.add(Object.assign(new THREE.Mesh(p.geo, lens), { name: 'lens', userData: { keepFar: true } }));
  }
  group.add(b.group(), head);
  // Its cone from the glass, aimed where the arm's lamp always lit: 6.1 m out over the yard.
  const light = new THREE.SpotLight(0xfff0d0, 0, 34, 0.75, 0.55, 1.5);
  light.position.set(pole.x + glass.x + facing.x * 0.05, y0 + glass.y + facing.y * 0.05, pole.z + glass.z + facing.z * 0.05);
  light.target.position.set(pole.x, ground(pole.x, pole.z + 6), pole.z + 6.12);
  lamps.push({ group: head, light });
  fixedBox(pole.x, y0 + POLE.h / 2 - POLE.sunk, pole.z, pole.collider, POLE.h / 2, pole.collider, 0);

  for (const l of lamps) scene.add(l.light, l.light.target); // in the scene, not the group: far detail hides the group, and a light going missing would recompile every shader
  /** Sets both floodlights to `level` (0..1): the cone and the glass. */
  group.userData.set = (level: number): void => {
    for (const l of lamps) l.light.intensity = FLOOD_CANDELA * level;
    mats.lens.emissiveIntensity = level * 2.2;
    lens.emissiveIntensity = level * 2.2;
  };
  group.userData.pole = { x: pole.x, z: pole.z };
  group.userData.lamps = lamps.map((l) => ({ x: l.light.position.x, y: l.light.position.y, z: l.light.position.z }));
  scene.add(group);
  return group;
}
