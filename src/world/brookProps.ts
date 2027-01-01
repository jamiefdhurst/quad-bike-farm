// Where the brook (world/brook.js) goes under the public lane: a stone headwall with a concrete pipe mouth each side of the road, set into the
// bank where the channel meets the lane's embankment, or the village's stone bridge (laneBridge.ts). The tarmac itself is the terrain's, level over the top, so nothing here is on the road.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { stoneTexture } from './kits/stone.ts';
import { enableShadows } from './assets.ts';
import { streamFor } from './propStreams.ts';
import { fieldStoneMaterial, litFromAbove, plantMaterial } from './kits/nature.ts';
import { LANE_BRIDGE_WALL, laneBridgeParts } from './laneBridge.ts';
import type { BuildContext } from './buildContext.ts';
import type { Brook } from './brook.ts';
import { snowPlant } from './snowCoat.ts';

/** Builds the culvert's two headwalls and their colliders (or the village's bridge, on the new farm). `c` is the props context (props.ts). */
export function buildBrookCulvert(c: BuildContext): void {
  const { scene, heights, fixedBox, random } = c;
  const brook = heights.brook;
  if (!brook?.culvert) return;
  if (brook.bridge) return buildLaneBridge(c, brook);
  const group = new THREE.Group();
  group.name = 'brookCulvert';
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(random), roughness: 0.95 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9a978e, roughness: 0.9 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0a0b0a });
  const width = 3.4;
  const thick = 0.6;
  for (const m of brook.mouths) {
    const x = m.x + m.side * 1.0; // out from the lane, where the channel is a little cut in
    const z = brook.zAt(x);
    const bed = heights.heightAt(x, z);
    const bank = Math.max(heights.heightAt(x, z - width / 2 - 0.3), heights.heightAt(x, z + width / 2 + 0.3));
    const top = bank + 0.3;
    const h = top - (bed - 0.35);
    const wall = new THREE.Mesh(worldBox(thick, h, width, 2), stone);
    wall.position.set(x - m.side * thick * 0.5, bed - 0.35 + h / 2, z);
    group.add(wall);
    const cap = new THREE.Mesh(worldBox(thick + 0.12, 0.1, width + 0.12, 1), concrete);
    cap.position.set(x - m.side * thick * 0.5, top + 0.05, z);
    group.add(cap);
    // The pipe's mouth: a concrete ring standing out of the face, and the dark inside.
    const faceX = x + m.side * 0.01;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 8, 20), concrete);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(faceX + m.side * 0.05, bed + 0.5, z);
    group.add(ring);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), dark);
    hole.rotation.y = m.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    hole.position.set(faceX + m.side * 0.02, bed + 0.5, z);
    group.add(hole);
    fixedBox(wall.position.x, wall.position.y, z, thick / 2, h / 2, width / 2);
  }
  enableShadows(group);
  scene.add(group);
}

/**
 * The village's bridge (#688, rebuilt as a real arch in #1724): its stones, its plants and what is behind them (laneBridge.ts), a mesh a material, and one
 * collider a side from the brook's bed to over its coping, so nothing goes off the side of the road and nothing wades in under it.
 */
function buildLaneBridge(c: BuildContext, brook: Brook): void {
  const { scene, heights, fixedBox, random, layout } = c;
  const lane = layout.publicLane;
  const span = brook.span();
  if (!span) return;
  const z0 = brook.zAt(lane.x);
  const level = brook.levelAt(lane.x);
  const group = new THREE.Group();
  group.name = 'laneBridge';
  const rubble = new THREE.MeshStandardMaterial({ map: stoneTexture(random), vertexColors: true, roughness: 0.95 });
  const parts = laneBridgeParts({ span, z0, level, heightAt: heights.heightAt, levelAt: brook.levelAt }, streamFor('laneBridge'));
  const add = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material): void => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    group.add(mesh);
  };
  add('bridgeStones', parts.stones, fieldStoneMaterial());
  add('bridgeCore', parts.core, rubble);
  add('bridgePlants', parts.plants, snowPlant(litFromAbove(plantMaterial())));
  const top = heights.heightAt(lane.x, z0) + 1.32;
  const foot = level - 0.5;
  for (const s of [-1, 1]) fixedBox(lane.x + s * (span.inner + 0.3), (top + foot) / 2, z0, 0.3, (top - foot) / 2, LANE_BRIDGE_WALL.reach + 0.5);
  scene.add(group);
  enableShadows(group);
}
