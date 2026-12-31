// The people the look bench stands up alone (#1553): Bev in what she wears for each weather, posed as she calls, and beside Amy to compare how they are
// lit. Kept off the shared list (benchPieces.ts), as they need the girls' model loaded first, which bench.ts does only for a name on here.

import * as THREE from 'three';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, refitOutfit, isOutfit, OUTFITS, type Outfit } from '../npc/outfit.ts';
import { shapeFigure } from '../npc/figure.ts';
import { figureOf } from '../npc/figures.ts';
import { CHARACTERS } from '../npc/characters.ts';
import { PostieFigure, type Driver } from '../visitors/postieView.ts';
import { ROLES, dealRole, roleOutfit, type RoleWeather } from '../npc/roles.ts';
import { createRandom } from '../core/random.ts';
import type { BenchPose } from './benchPieces.ts';

/** A person the bench can stand up: built from the girls' model. */
export interface BenchFigure { name: string; build(gltf: CharacterModel): THREE.Object3D; poses: readonly BenchPose[] }

/** Poses her as the visit would, `k` of the way through `act`, or walking or stood with the parcel. */
function pose(name: string, act: string | null, k: number, carrying: boolean, walking = false): BenchPose {
  return {
    name,
    pose: (model) => {
      const figure: unknown = model.userData.figure;
      if (!(figure instanceof PostieFigure)) throw new TypeError('only Bev has her call\'s poses');
      const driver: Driver = { mode: 'foot', action: act ? { kind: act, k } : null, x: 0, z: 0, heading: 0, walking, carrying };
      const visit = { driver, drive: { yaw: 0 }, doors: { driver: 0, back: 0 }, waving: 0, postParams: { waveSeconds: 1 } };
      const van = { object: new THREE.Group(), seat: new THREE.Group() };
      for (let i = 0; i < 30; i++) {
        figure.place(visit, van, () => 0);
        figure.rig.update(0.02);
        figure.afterRig(visit);
      }
    },
  };
}
const POSES = [pose('stand', null, 0, false), pose('carry', null, 0, true), pose('walk', null, 0, true, true), pose('reach', 'reach', 0.6, false), pose('putDown', 'putDown', 0.4, true), pose('shut', 'shutBack', 0.45, true), pose('letGo', 'putDown', 0.62, true)];

function bev(weather: RoleWeather, besideAmy = false): (gltf: CharacterModel) => THREE.Object3D {
  return (gltf) => {
    const group = new THREE.Group();
    const figure = new PostieFigure(gltf, group);
    figure.dress(weather);
    figure.rig.root.visible = true;
    figure.rig.update(0.1);
    group.userData.figure = figure;
    if (besideAmy) {
      const amy = new CharacterRig(gltf, 1.7);
      shapeFigure(amy, figureOf('amy', 'natural'));
      applyOutfit(amy, OUTFITS.farmPolo);
      refitOutfit(amy, OUTFITS.farmPolo);
      amy.play('Idle', { fade: 0 });
      amy.root.position.x = 0.8;
      amy.update(0.1);
      group.add(amy.root);
    }
    return group;
  };
}

/** Someone stood in `outfit`, `height` tall. */
function stood(outfit: () => object, height: number, shape?: 'amy' | 'jess'): (gltf: CharacterModel) => THREE.Object3D {
  return (gltf) => {
    const group = new THREE.Group();
    const rig = new CharacterRig(gltf, height);
    if (shape) shapeFigure(rig, figureOf(shape, 'natural'));
    const wears = outfit();
    if (!isOutfit(wears)) throw new TypeError('an outfit with a colour that is not one');
    applyOutfit(rig, wears);
    refitOutfit(rig, wears);
    rig.play('Idle', { fade: 0 });
    rig.update(0.1);
    group.add(rig.root);
    return group;
  };
}
const mover = (weather: RoleWeather) => (): object => roleOutfit(ROLES.mover, dealRole(ROLES.mover, createRandom(5)), weather).outfit;
const heightOf = (id: string): number => CHARACTERS.find((c) => c.id === id)?.params.height ?? 1.7;
const inWax = (outfit: Outfit) => (): Outfit => ({ ...outfit, coat: '#4a4a32' });

export const BENCH_FIGURES: readonly BenchFigure[] = [
  { name: 'bev', build: bev({ temperature: 20, rain: 0 }), poses: POSES },
  { name: 'bevFleece', build: bev({ temperature: 10, rain: 0 }), poses: POSES },
  { name: 'bevJacket', build: bev({ temperature: 2, rain: 0 }), poses: POSES },
  { name: 'bevBesideAmy', build: bev({ temperature: 20, rain: 0 }, true), poses: POSES },
  { name: 'mover', build: stood(mover({ temperature: 2, rain: 0 }), ROLES.mover.height), poses: [] },
  { name: 'amyWaxJacket', build: stood(inWax(OUTFITS.farmPolo), heightOf('amy'), 'amy'), poses: [] },
  { name: 'jessWaxJacket', build: stood(inWax(OUTFITS.jessPolo), heightOf('jess'), 'jess'), poses: [] },
  { name: 'bevJacketBesideAmy', build: bev({ temperature: 2, rain: 0 }, true), poses: POSES },
];
