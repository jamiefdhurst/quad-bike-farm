import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { FarDetail, SPECK_LAYER } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// A vehicle that stands still costs next to nothing (#2289): its parts are worked out again only when something of them changes, and then on that same frame,
// and only what is drawn of it is in the tree while the renderer walks it. Held over every vehicle the farm has, each part against a full working out.

let vehicles;
beforeAll(async () => {
  vehicles = await buildAllModels();
  const towed = { // and what is towed, or comes to tow one away: the rest of what the far detail calls a vehicle
    trailer: (await import('../src/vehicle/trailerModel.ts')).buildTrailerModel,
    tipTrailer: (await import('../src/vehicle/tipTrailerModel.ts')).buildTipTrailerModel,
    sprayer: (await import('../src/vehicle/sprayerModel.ts')).buildSprayerModel,
    harrows: (await import('../src/vehicle/harrowModel.ts')).buildHarrowModel,
    transporter: (await import('../src/vehicle/transporterModel.ts')).buildTransporter,
  };
  for (const [id, build] of Object.entries(towed)) vehicles.push({ id, model: build() });
  for (const { id, model } of vehicles) model.name = towed[id] ? id : 'quad';
}, 60000);

let scene;
let far;
const here = new THREE.Vector3();
const camera = new THREE.PerspectiveCamera();
/** A frame as the game has it: the far detail's look, then the scene's matrices as the renderer works them out. */
const frame = (look = false) => { if (look) far.update(here, 0.3, true); scene.updateMatrixWorld(); };

beforeEach(() => {
  scene = new THREE.Scene();
  far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS });
});
afterEach(() => {
  vi.restoreAllMocks();
  scene.clear();
  for (const { model } of vehicles) far.merge.release(model);
  for (const { model } of vehicles) delete model.updateMatrixWorld; // as built, for the next test's far detail to look after
});

/** `model` stood in the scene `x` metres off, still for long enough to be merged. */
function stand(model, x = 5) {
  model.position.set(x, 0.4, 2);
  model.quaternion.setFromEuler(new THREE.Euler(0.02, 0.7, -0.01));
  scene.add(model);
  frame();
  far.update(here, 0.3, true, true); // merged as behind the start card
  for (let i = 0; i < 12; i++) frame(true);
  return model;
}
/** Every part whose matrix is further than `slack` from what a full working out gives, by name. */
function wrong(root, slack = 1e-4) {
  const bad = [];
  const walk = (o, parent) => {
    const m = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale);
    if (!o.matrixAutoUpdate) m.copy(o.matrix);
    m.premultiply(parent);
    if (m.elements.some((n, i) => !(Math.abs(n - o.matrixWorld.elements[i]) <= slack))) bad.push(o.name || o.type);
    for (const c of o.children) walk(c, m);
  };
  walk(root, root.parent.matrixWorld);
  return bad;
}
/** What the renderer would draw of `root`, by its walk (WebGLRenderer.projectObject and WebGLShadowMap.renderObject): each once, and how many it visits. */
function walked(root) {
  const drawn = [];
  let visits = 0;
  const walk = (o) => {
    visits++;
    if (!o.visible) return;
    if (o.layers.test(camera.layers) && (o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight)) drawn.push(o.uuid);
    for (const c of o.children) walk(c);
  };
  walk(root);
  return { drawn: drawn.sort(), visits };
}
/** The same with what isn't drawn out of the tree, for the picture and for the shadows' pass, against the whole tree. */
function sameDrawn(root) {
  const whole = [];
  const cut = [];
  for (const out of [whole, cut]) {
    if (out === cut) far.standing.begin(camera);
    out.push(walked(root));
    far.merge.shadowPass(true);
    out.push(walked(root));
    far.merge.shadowPass(false);
    far.standing.end();
  }
  for (const i of [0, 1]) expect(cut[i].drawn, root.name).toEqual(whole[i].drawn);
  return { whole: whole[0].visits, cut: cut[0].visits };
}
const parts = (root) => { const out = []; root.traverse((o) => out.push(o)); return out; };

describe('a vehicle that stands still (#2289)', () => {
  it('has none of its parts worked out again while it stands, on any vehicle the farm has', () => {
    for (const { model } of vehicles) stand(model);
    const updates = vi.spyOn(THREE.Object3D.prototype, 'updateMatrix');
    for (let i = 0; i < 10; i++) frame();
    expect(updates.mock.contexts.filter((o) => o !== scene).map((o) => o.name)).toEqual([]);
    for (const { id, model } of vehicles) expect(wrong(model), id).toEqual([]);
  });

  it('has each of its parts right on the frame it is posed, whichever it is, and what hangs on it', () => {
    for (const { id, model } of vehicles) {
      stand(model);
      const poses = [(o) => o.rotateX(0.3), (o) => { o.position.y += 0.02; }, (o) => o.scale.multiplyScalar(1.1), (o) => { o.rotation.z += 0.2; }];
      parts(model).slice(1).forEach((o, i) => {
        poses[i % 4](o);
        frame();
        if (i % 9 === 0 || o.children.length > 3) expect(wrong(model), `${id} ${o.name}`).toEqual([]);
        else expect(wrong(o), `${id} ${o.name}`).toEqual([]);
      });
      expect(wrong(model), id).toEqual([]);
      scene.remove(model);
    }
  }, 60000);

  it('goes with its body on the same frame: pushed, tipped, put somewhere else, driven and stopped', () => {
    for (const { id, model } of vehicles) {
      stand(model);
      const wheel = parts(model).filter((o) => o.children.length > 2).at(-1);
      const turned = wheel.rotation.x;
      const goes = [
        () => { model.position.x += 0.004; },
        () => model.rotateZ(1.2),
        () => model.position.set(300, 4, -200),
        () => { model.position.z += 0.2; wheel.rotation.x = turned + 0.4; },
        () => { wheel.rotation.x = turned; }, // the wheel back as it was when it last stood, the frame the body stops
        () => {},
      ];
      for (const go of goes) {
        go();
        frame();
        expect(wrong(model), id).toEqual([]);
      }
      scene.remove(model);
    }
  });

  it('has what is put on it, taken off it or swapped right on that frame, and drawn', () => {
    const { model } = vehicles[0];
    stand(model);
    const group = parts(model).find((o) => o !== model && o.children.length > 3);
    const load = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    load.position.set(0.1, 1, 0);
    const other = load.clone();
    for (const act of [() => group.add(load), () => { group.remove(load); group.add(other); }, () => group.remove(other), () => model.add(load), () => load.add(other), () => model.remove(load)]) {
      act();
      frame();
      expect(wrong(model)).toEqual([]);
      sameDrawn(model);
    }
  });

  it('works out a girl on it every frame, as she moves by herself', () => {
    const { model } = vehicles[1];
    stand(model);
    const seat = parts(model).find((o) => o !== model && o.children.length > 3);
    const girl = new THREE.Group();
    girl.userData.rider = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    girl.add(hand);
    seat.add(girl);
    for (let i = 0; i < 5; i++) {
      hand.position.y = i;
      frame();
      expect(wrong(model)).toEqual([]);
      sameDrawn(model);
    }
    seat.rotation.y += 0.5; // and with what she sits on
    frame();
    expect(wrong(model)).toEqual([]);
    seat.remove(girl);
    frame();
    expect(wrong(model)).toEqual([]);
  });

  it('is put right after something measures it stood elsewhere and puts it back', () => {
    const { model } = vehicles[2];
    stand(model);
    const was = model.position.clone();
    model.position.set(0, 0, 0);
    model.updateWorldMatrix(true, true);
    model.position.copy(was);
    const part = parts(model).find((o) => o !== model && o.children.length > 3);
    const angle = part.rotation.x;
    frame();
    expect(wrong(model)).toEqual([]);
    part.rotation.x = 1;
    part.getWorldPosition(new THREE.Vector3());
    part.rotation.x = angle;
    for (let i = 0; i < 16; i++) frame(); // a part on its own is looked at for this one frame in 16
    expect(wrong(model)).toEqual([]);
  });

  it('beyond the detail distance lets a body the physics keeps awake shift by less than can be seen, and no further', () => {
    const { model } = vehicles[3];
    stand(model, 150);
    const updates = vi.spyOn(THREE.Object3D.prototype, 'updateMatrix');
    for (let i = 0; i < 10; i++) {
      model.position.x += i % 2 ? 5e-4 : -5e-4;
      frame();
    }
    expect(updates.mock.contexts.filter((o) => o !== scene)).toEqual([]);
    for (let i = 0; i < 80; i++) {
      model.position.x += 4e-4; // creeping all one way
      frame();
      expect(wrong(model, 5e-3)).toEqual([]);
    }
    here.set(150, 0, 0); // and right to the millimetre as you come up to it
    frame(true);
    here.set(0, 0, 0);
    expect(wrong(model)).toEqual([]);
  });

  it('is worked out as it always was while it is carried on something else, and with the switch off', () => {
    const [{ model: carrier }, { model }] = vehicles;
    stand(model);
    stand(carrier);
    carrier.add(model);
    model.position.set(0, 1, 0);
    for (let i = 0; i < 3; i++) {
      carrier.position.x += 1;
      frame();
      expect(wrong(carrier)).toEqual([]);
      sameDrawn(carrier);
    }
    scene.add(model);
    frame();
    expect(wrong(model)).toEqual([]);
    far.params = { ...far.params, standStill: 0 };
    frame(true);
    const updates = vi.spyOn(THREE.Object3D.prototype, 'updateMatrix');
    frame();
    expect(updates.mock.contexts.length).toBeGreaterThan(parts(model).length);
  });
});

describe('what the renderer walks of it (#2289)', () => {
  const renderer = (draw = () => {}) => {
    const r = { render(s, c) { s.updateMatrixWorld(); s.onBeforeRender(r, s, c, null); draw(s); }, shadowMap: { render() {} } };
    far.drawShadowsWith(r);
    far.standing.drawWith(r, scene);
    return r;
  };

  it('is only what is drawn: the same parts, once each, near and far, and its merge made again', () => {
    renderer();
    let whole = 0;
    let cut = 0;
    for (const { id, spec, model } of vehicles) {
      for (const x of [5, 70, 200]) {
        stand(model, x);
        const n = sameDrawn(model);
        if (x < 200) continue;
        whole += n.whole;
        cut += n.cut;
        const s = far.merge.counts(model);
        if (spec) expect(s.merged, id).toBeGreaterThan(5); // the towed ones are built as a few meshes already; stood long enough for it: what is out of the walk is its originals
        far.merge.release(model, true); // taken apart
        frame();
        sameDrawn(model);
        frame(true);
        sameDrawn(model);
        far.merge.touch(model, far.elapsed);
        frame();
        sameDrawn(model);
        expect(wrong(model, 6e-3), id).toEqual([]);
      }
      scene.remove(model);
    }
    expect(cut).toBeLessThan(whole * 0.35);
  }, 60000);

  it('has a part shown, hidden or put on another layer drawn or not on that same frame', () => {
    const { model } = vehicles[0];
    stand(model, 200);
    parts(model).slice(1).forEach((o, i) => {
      if (o.userData.shadowProxy) return;
      if (i % 3) o.visible = !o.visible;
      else {
        o.layers.mask = o.layers.mask === 1 ? 2 : 1;
        far.standing.looked(); // as the far detail does whenever it may
      }
      frame();
      sameDrawn(model);
    });
  });

  it('has the small parts of one taken out of the scene far off drawn from the first look once it is back near', () => {
    const { model } = vehicles[0];
    far.pixelsPerRadian = 650;
    stand(model, 200);
    scene.remove(model);
    frame(true); // let go of
    expect(parts(model).some((o) => o.layers.mask === 1 << SPECK_LAYER)).toBe(true);
    model.position.x = 5;
    scene.add(model);
    frame();
    frame(true);
    sameDrawn(model);
  });

  it('is all there for a mirror, which hides things for itself and draws with the matrices the frame left', () => {
    const { model } = vehicles[0];
    let seen = null;
    const r = renderer(() => { seen = walked(model); });
    stand(model);
    r.render(scene, camera);
    const hid = parts(model).find((o) => o !== model && o.visible && o.children.length > 3);
    hid.visible = false; // between the frame and the mirror's picture, and back after it
    scene.matrixWorldAutoUpdate = false;
    r.render(scene, camera);
    expect(seen).toEqual(walked(model));
    hid.visible = true;
    scene.matrixWorldAutoUpdate = true;
    r.render(scene, camera);
    sameDrawn(model);
    expect(wrong(model)).toEqual([]);
  });

  it('is whole again as the renderer returns, even if the drawing threw, and whole for a camera that sees every layer', () => {
    const { model } = vehicles[0];
    let during = 0;
    let fail = false;
    const r = renderer(() => {
      during = walked(model).visits;
      if (fail) throw new Error('lost');
    });
    stand(model, 200);
    const kids = parts(model).map((o) => [o, [...o.children]]);
    r.render(scene, camera);
    expect(during).toBeLessThan(kids.length / 2);
    fail = true;
    expect(() => r.render(scene, camera)).toThrow('lost');
    for (const [o, children] of kids) expect(o.children).toEqual(children);
    fail = false;
    const all = new THREE.PerspectiveCamera();
    all.layers.enableAll();
    r.render(scene, all);
    expect(parts(model).length).toBe(kids.length);
    expect(during).toBe(walked(model).visits);
  });
});
