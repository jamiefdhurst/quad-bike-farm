// The people the look bench stands up alone (#1553): Bev in what she wears for each weather, posed as she calls, and beside Amy to compare how they are
// lit. Kept off the shared list (benchPieces.ts), as they need the girls' model loaded first, which bench.ts does only for a name on here.

import * as THREE from 'three';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, refitOutfit, isOutfit, OUTFITS, type Outfit } from '../npc/outfit.ts';
import { shapeFigure } from '../npc/figure.ts';
import { figureOf } from '../npc/figures.ts';
import { CHARACTERS } from '../npc/characters.ts';
import { PostieFigure, type Driver } from '../visitors/postieView.ts';
import { TrafficView } from '../visitors/trafficView.ts';
import { LANE_KINDS, A_ROAD_KINDS, paintOf } from '../world/traffic.ts';
import { RolesToday, ROLES, dealRole, roleOutfit, type RoleWeather } from '../npc/roles.ts';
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


/**
 * A vehicle that goes by with its driver in it (#1740): herself, or posed `far`, the still figure she is from further off. `temperature` dresses her, so a
 * cold one has her jumper on; `who` is which of the drivers (visitors/laneDrivers.ts).
 */
function passing(model: string, who = 0, temperature = 18): Omit<BenchFigure, 'name'> {
  return {
    build: (gltf) => {
      const group = new THREE.Group();
      const kind = [...Object.values(LANE_KINDS), ...Object.values(A_ROAD_KINDS)].find((k) => k.model === model);
      if (!kind) throw new Error(`no ${model} goes by`);
      const view = new TrafficView(group, () => 0, gltf, null, () => 0, new RolesToday(1, 1, () => ({ temperature })));
      const { colour, reg } = paintOf(kind, 0);
      const body = view.make(model, colour, true, reg);
      view.place(body, { x: 0, z: 0, yaw: 0, speed: 0 }, 0, 0);
      const drivers = view.drivers;
      if (!drivers) throw new Error('no drivers without the girls\' model');
      const only = new Map([[model, model]]);
      while (drivers.buildNext(only, () => body));
      for (let i = 0; i < who; i++) drivers.sit({ ...body, seat: new THREE.Group() }); // the ones before her are out in others
      drivers.sit(body);
      const eye = new THREE.Object3D();
      eye.position.set(0, 0, 1);
      for (const o of body.object.getObjectsByProperty('name', 'headlightBeam')) o.removeFromParent(); // unlit, but the bench would frame them
      group.userData.seen = (near: number): void => {
        group.updateMatrixWorld(true);
        drivers.update(0.02, eye, near);
      };
      group.userData.seen(9);
      for (const d of drivers.drivers) if (!d.at) d.rig.root.removeFromParent();
      return group;
    },
    poses: [{ name: 'far', pose: (group) => group.userData.seen(0) }],
  };
}

export const BENCH_FIGURES: readonly BenchFigure[] = [
  { name: 'vanDriver', ...passing('passingCrag') },
  { name: 'torDriver', ...passing('tor', 1) },
  { name: 'tractorDriver', ...passing('tractor') },
  { name: 'tractorDriverCold', ...passing('tractor', 1, 3) },
  { name: 'utvDriver', ...passing('utv', 1) },
  { name: 'finchDriver', ...passing('finch') },
  { name: 'griffinDriver', ...passing('griffin', 1) },
  { name: 'lorryDriver', ...passing('lorry') },
  { name: 'bev', build: bev({ temperature: 20, rain: 0 }), poses: POSES },
  { name: 'bevFleece', build: bev({ temperature: 10, rain: 0 }), poses: POSES },
  { name: 'bevJacket', build: bev({ temperature: 2, rain: 0 }), poses: POSES },
  { name: 'bevBesideAmy', build: bev({ temperature: 20, rain: 0 }, true), poses: POSES },
  { name: 'mover', build: stood(mover({ temperature: 2, rain: 0 }), ROLES.mover.height), poses: [] },
  { name: 'amyWaxJacket', build: stood(inWax(OUTFITS.farmPolo), heightOf('amy'), 'amy'), poses: [] },
  { name: 'jessWaxJacket', build: stood(inWax(OUTFITS.jessPolo), heightOf('jess'), 'jess'), poses: [] },
  { name: 'bevJacketBesideAmy', build: bev({ temperature: 2, rain: 0 }, true), poses: POSES },
];
