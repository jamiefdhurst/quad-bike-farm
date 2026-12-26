// A low village wall (#1528, #1536): the walls kit's drystone (walls.ts) with a coping of stones on edge, as the street's stone garden fronts and the pub's
// car park have. In a file of its own so the walls it lays are the walls kit's like any other's.
//
//   copedWall({ sides, heights, random, stone, h, thick })   the wall along `sides` as a group, with no colliders of its own

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Random } from '../../core/saveData.ts';
import { worldBox } from '../outbuildingProps.ts';
import { sampleRandom, type Kit } from './catalogue.ts';
import { paletteMaterial } from './palette.ts';
import { drystoneWall, type DrystonePiece, type WallSide } from './walls.ts';

/**
 * A low village wall along `sides`, `h` m high to the top of its coping, which is stones on edge leant one against the next along each piece's flat top, as a village's drystone
 * walls have. It has no colliders of its own; `piece` is told of each length as it is laid; `stones` is how wide the narrowest coping stone is and how much wider the widest.
 * With `core` the wall under them runs up inside them nearly to their tops, so the stones (the group's last mesh) can be left out of the shadows: it throws theirs.
 */
export function copedWall({ sides, heights, random, stone, h, thick, piece, stones: [least, more] = [0.1, 0.07], core = false }: {
  sides: readonly WallSide[], heights: { heightAt(x: number, z: number): number }, random: Random, stone: THREE.Material, h: number, thick: number,
  piece?: (p: DrystonePiece) => void, stones?: readonly [number, number], core?: boolean,
}): THREE.Group {
  const coping: THREE.BufferGeometry[] = [];
  const group = drystoneWall({
    sides, heights, fixedBox: () => undefined, random, stone, cap: stone,
    collider: (p) => {
      piece?.(p);
      for (let s = -p.length / 2; s < p.length / 2 - 0.05;) {
        const w = least + random() * more;
        const tall = 0.17 + random() * 0.05;
        const stone = worldBox(w - 0.008, tall, thick + (coping.length % 2 ? 0.05 : 0.08) + random() * 0.012, 3.4); // its own bit of the stone's page, a stone or two of it
        stone.setIndex([...(stone.index?.array ?? [])].filter((_, i) => i < 18 || i > 23)); // no underside: it sits in the wall's top
        const [du, dv] = [random(), random()];
        const uvs = stone.getAttribute('uv');
        for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) + du, uvs.getY(i) + dv);
        coping.push(stone.rotateZ(0.1 + random() * 0.14).rotateX((random() - 0.5) * 0.08)
          .translate(Math.min(s + w / 2, p.length / 2 - w / 2), p.top + 0.05 + tall / 2 - 0.02, 0).rotateY(p.yaw).translate(p.x, 0, p.z));
        s += w;
      }
    },
    look: { height: h - 0.22, thickness: thick, piece: 1.6, sink: 0.4, coping: core ? 0.18 : 0.05, copingOver: 0.03, copingLonger: -0.02, stoneLonger: -0.02, copingSink: 0, tile: 1.1, copingTile: 1.1, throughStones: false },
  });
  group.add(new THREE.Mesh(mergeGeometries(coping), stone));
  return group;
}

export const KIT: Kit = {
  name: 'Coped walls',
  about: 'Low village walls of drystone with a coping of stones on edge',
  pieces: [
    {
      name: 'copedWall', about: 'A run of low drystone wall under stones set on edge, in pieces that follow the ground, for a garden front or a car park',
      takes: '{ sides, heights, random, stone, h, thick, piece?, stones?, core? }',
      sample: () => copedWall({ sides: [{ from: [0, 0], to: [5, 0] }], heights: { heightAt: () => 0 }, random: sampleRandom(), stone: paletteMaterial('stone'), h: 0.72, thick: 0.34 }),
    },
  ],
};
