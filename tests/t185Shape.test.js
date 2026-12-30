import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { quickRays } from './helpers/rays.js';
import { poseSuspension } from '../src/vehicle/quadModel.ts';

// The old three-wheeler held to the real machine it was measured off (#2341), as the old bike is (tests/ploverShape.test.js): points marked in two to five
// photos and met in space, on whatever is built there. Its rule is the wheels: the game's 1.17 m wheelbase to the real one's 1.12. The real one has no springs,
// so ours is stood as it stands in play, its wheels 8.8 cm up against its body, and the points are in metres off the ground, x out to its left and z forward
// of the middle of the wheelbase. The bars and the foot rests aren't here: they are where the hands and the feet are.

const STOOD = 0.088;
const NEAR = 0.02;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the front axle's nut", 'wheel_fl', [0.164, 0.294, 0.621]],
  ["the left leg's bow round the tyre", 'wheel_fl', [0.166, 0.524, 0.516]],
  ["the front mudguard's screw at its foot", 'wheel_fl', [0.132, 0.451, 0.296]],
  ["the front mudguard's peak", 'frontFender', [0, 0.606, 0.768]],
  ["the front flap's foot", 'frontFlap', [0.100, 0.191, 0.268]],
  ["the leg's top, under the clamp", 'handlebars', [0.098, 0.878, 0.366]],
  ["the lamp bracket's bolt", 'handlebars', [0.077, 0.834, 0.461]],
  ["the tank's lower front corner", 'tank', [0.067, 0.743, 0.341]],
  ["the tank's seam, where it turns up to the front", 'tank', [0.125, 0.674, 0.261]],
  ["the tank's side, by the badge", 'tank', [0.100, 0.800, 0.238]],
  ["the tank's side, further back", 'tank', [0.105, 0.782, 0.108]],
  ["the tank's tail", 'tank', [0.110, 0.613, -0.066]],
  ["the filler cap's top", 'tankCap', [0, 0.874, 0.176]],
  ["the seat's back corner, on its piping", 'seat', [0.143, 0.730, -0.578]],
  ["the seat's lowest edge, in front", 'seat', [0.117, 0.623, -0.127]],
  ["the seat's edge half way along", 'seat', [0.163, 0.609, -0.293]],
  ["the side panel's lowest corner", 'bodyRoot', [0.144, 0.453, -0.186]],
  ["the back mudguard's foot", 'rearBody', [0.314, 0.399, -0.195]],
  ["the back mudguard's front screw", 'rearBody', [0.365, 0.612, -0.327]],
  ["the back mudguard's middle screw", 'rearBody', [0.370, 0.650, -0.488]],
  ["the back mudguard's rear screw", 'rearBody', [0.358, 0.644, -0.650]],
  ["the back mudguard's corner", 'rearBody', [0.362, 0.617, -0.722]],
  ['the outer screw across the back', 'rearBody', [0.303, 0.634, -0.747]],
  ['the inner screw across the back', 'rearBody', [0.156, 0.627, -0.769]],
  ["the flap's point", 'flare', [0.439, 0.536, -0.812]],
  ["the loop's corner", 'bodyRoot', [0.120, 0.651, -0.851]],
  ["the pull starter's middle", 'recoilStarter', [0.183, 0.370, 0.017]],
  ["the pull start's handle", 'recoilHandle', [0.152, 0.482, -0.004]],
  ["the engine plate's upper bolt", 'bodyRoot', [0.029, 0.368, 0.173]],
  ["the engine plate's lower bolt", 'bodyRoot', [0.017, 0.294, 0.139]],
  ["the cradle's bend, behind", 'bodyRoot', [0.104, 0.278, -0.222]],
  ["the gear pedal's shaft", 'bodyRoot', [0.159, 0.281, -0.095]],
  ["the gear pedal's rubber", 'bodyRoot', [0.250, 0.299, 0.092]],
  ["the back wheel's nut", 'wheel_rl', [0.386, 0.293, -0.549]],
];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['t185']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, 0.3 + STOOD, w.z); // where the game stands them
  if (model.userData.suspension) poseSuspension(model, layout.wheels.map(() => 0.3 + STOOD));
  model.position.y = -STOOD;
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
const meshes = (o) => { const all = []; o.traverseVisible((m) => { if (m.isMesh) all.push(m); }); return all; };
const solid = () => meshes(model).filter((o) => !/^headlight(Beam|Halo)|taillightHalo/.test(o.name));

/** How far a mesh's surface is from a point in the world. */
function distance(mesh, p) {
  const { position } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  const at = (i) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  const t = new THREE.Triangle();
  const hit = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < (index ? index.count : position.count); i += 3) best = Math.min(best, t.set(at(i), at(i + 1), at(i + 2)).closestPointToPoint(p, hit).distanceTo(p));
  return best;
}

describe('the old three-wheeler’s shape', () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, p) => {
    const all = name === 'flare' ? model.getObjectsByProperty('name', 'flare').flatMap(meshes) : meshes(part(name));
    expect(Math.min(...all.filter((m) => solid().includes(m)).map((m) => distance(m, new THREE.Vector3(...p))))).toBeLessThan(NEAR);
  });

  it('is as long, as wide and as high as the real one is published to be, on its wheelbase', () => {
    const k = 1.17 / 1.12;
    expect(layout.wheels[0].z - layout.wheels[1].z).toBeCloseTo(1.12 * k, 3);
    const box = new THREE.Box3();
    for (const o of solid()) box.expandByObject(o, true);
    const size = box.getSize(new THREE.Vector3());
    expect(Math.abs(size.z - 1.72 * k), 'length').toBeLessThan(NEAR);
    expect(Math.abs(size.x - 1.0 * k), 'width').toBeLessThan(NEAR);
    expect(Math.abs(box.max.y - 0.965 * k), 'height').toBeLessThan(NEAR);
    expect(Math.abs(box.min.y), 'on the ground').toBeLessThan(0.005);
  });

  it('has nothing in the air: every piece of it, bolt, strap and rib, touches what holds it', () => {
    expect(looseParts(model, 0.0015, (o) => o.name === 'chain' || o.material.transparent || !solid().includes(o))).toEqual([]); // the chain's links are laid along their run and not joined, and a sticker stands 2 mm off what it is on
  });
});
