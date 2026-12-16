import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { mirrorLift } from '../src/effects/mirrorLift.ts';
import { DEFAULT_MIRROR_PARAMS, MIRROR_PARAM_RANGES, MirrorView, Stillness, leftOutOfMirror, picturePixelsPerRadian, pictureTarget, insideFootprint, lookingForward, mirrorKind, mirrorPictureSize, mirrorYaw, MirrorPace, BUDGET_SAVED, mirrorHidden, keepCounts, putCountsBack } from '../src/vehicle/mirrorView.ts';

describe('mirror maths', () => {
  it('reads a glass in the middle as the rear-view mirror and the others by their side', () => {
    expect(mirrorKind(0.05)).toEqual({ kind: 'interior', side: 0 });
    expect(mirrorKind(0.9)).toEqual({ kind: 'side', side: 1 });
    expect(mirrorKind(-0.9)).toEqual({ kind: 'side', side: -1 });
  });

  it('turns a side mirror outwards: the +X one towards +X, the -X one towards -X, the rear-view one not at all', () => {
    const back = (yaw) => new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    expect(back(mirrorYaw('side', 1)).x).toBeGreaterThan(0);
    expect(back(mirrorYaw('side', -1)).x).toBeLessThan(0);
    expect(mirrorYaw('interior', 0)).toBe(0);
  });

  it('draws mirrors one at a time, in turn, every few frames', () => {
    const pace = new MirrorPace();
    expect([0, 1, 2, 3, 4, 5, 6].map(() => pace.next(3, 2, 0))).toEqual([0, null, 1, null, 2, null, 0]);
    expect(new MirrorPace().next(0, 1, 0)).toBeNull();
  });

  it('holds the pictures to their time a frame on any machine (#1811)', () => {
    // A picture of 2 ms against 0.5 ms a frame: one every fourth frame, however often `every` would allow, and 0.5 ms a frame over the run.
    const slow = new MirrorPace();
    let spent = 0;
    const drawn = [];
    for (let f = 0; f < 400; f++) {
      const turn = slow.next(3, 2, 0.5);
      if (turn === null) continue;
      drawn.push(turn);
      slow.spent(2);
      spent += 2;
    }
    expect(spent / 400).toBeLessThanOrEqual(0.5);
    expect(spent / 400).toBeGreaterThan(0.45);
    expect(drawn.slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
    // A quick one at 0.4 ms a picture is held by `every`, not the budget.
    const quick = new MirrorPace();
    let pictures = 0;
    for (let f = 0; f < 400; f++) if (quick.next(3, 2, 0.5) !== null) quick.spent(0.4), pictures++;
    expect(pictures).toBe(200);
  });

  it('saves up only a few frames of time, so a still spell is not followed by a burst', () => {
    const pace = new MirrorPace();
    for (let f = 0; f < 100; f++) pace.next(3, 1000, 0.5); // still: pictures held off by a long `every`
    expect(pace.saved).toBeCloseTo(0.5 * BUDGET_SAVED);
  });

  it('owes only a few frames for one slow picture', () => {
    const pace = new MirrorPace();
    expect(pace.next(3, 2, 0.5)).toBe(0);
    pace.spent(40, 0.5); // a clean-up in the middle of it
    let waited = 0;
    while (pace.next(3, 2, 0.5) === null) waited++;
    expect(waited).toBeLessThanOrEqual(2 * BUDGET_SAVED + 1);
  });

  it('leaves out a girl too far off to see in a mirror, and one sat in the vehicle', () => {
    const model = new THREE.Group();
    const girl = (x, z) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      root.updateMatrixWorld();
      return { root };
    };
    const near = girl(0, -8);
    const far = girl(0, -200);
    const sat = girl(0.3, 0.5);
    model.updateMatrixWorld();
    const hidden = mirrorHidden(model, [near, far, sat], 90);
    expect(hidden).toContain(far.root);
    expect(hidden).toContain(sat.root);
    expect(hidden).not.toContain(near.root);
    expect(mirrorHidden(model, [far])).not.toContain(far.root); // with no draw distance she is kept wherever she is
  });

  it("keeps the frame's own counts across a picture, so perf and the panel read the frame's", () => {
    const info = { autoReset: true, render: { calls: 700, triangles: 1e6, points: 0, lines: 0, frame: 12 } };
    const kept = keepCounts(info);
    expect(info.autoReset).toBe(false);
    Object.assign(info.render, { calls: 900, triangles: 2e6, frame: 13 }); // the picture's draws added on
    putCountsBack(info, kept);
    // The frame number stays as the picture moved it on: three uploads what changed once a frame by it, and the next frame must be a new one.
    expect(info).toEqual({ autoReset: true, render: { calls: 700, triangles: 1e6, points: 0, lines: 0, frame: 13 } });
    expect(keepCounts({ autoReset: false, render: {} })).toBeNull(); // counting across renders on purpose (the frame budget): left alone
  });

  it('draws only while you look ahead', () => {
    expect(lookingForward({ x: 0, z: 1 }, { x: 0, z: 1 }, 75)).toBe(true);
    expect(lookingForward({ x: 1, z: 0.1 }, { x: 0, z: 1 }, 75)).toBe(false);
    expect(lookingForward({ x: 0, z: -1 }, { x: 0, z: 1 }, 75)).toBe(false);
    expect(lookingForward({ x: 0, z: 0 }, { x: 0, z: 1 }, 75)).toBe(false);
  });

  it('leaves out someone sat in the vehicle but not someone behind it', () => {
    const half = { x: 1.3, z: 2.6 };
    expect(insideFootprint({ x: 0.4, z: -0.5 }, half)).toBe(true);
    expect(insideFootprint({ x: 0, z: -6 }, half)).toBe(false);
  });

  it('keeps a picture to a sensible shape', () => {
    expect(mirrorPictureSize(0.13, 0.075, 160)).toEqual([160, 92]);
    expect(mirrorPictureSize(0.1, 5, 160)).toEqual([160, 320]);
  });

  it('leaves out of a picture what is too far or too small to see in it (#1820)', () => {
    const p = { ...DEFAULT_MIRROR_PARAMS, drawDistance: 90, minPixels: 1.5 };
    const ppr = picturePixelsPerRadian(34, 92); // the rear-view mirror's, about 150 pixels a radian
    expect(ppr).toBeCloseTo(150.5, 0);
    expect(leftOutOfMirror(1.0, 20, ppr, p)).toBe(false); // a quad 20 m behind: 7.5 pixels
    expect(leftOutOfMirror(0.05, 20, ppr, p)).toBe(true); // a bolt on it: 0.4 of a pixel
    expect(leftOutOfMirror(0.5, 60, ppr, p)).toBe(true); // a gate post 60 m back: 1.25 pixels
    expect(leftOutOfMirror(5, 89, ppr, p)).toBe(false); // an oak just inside the draw distance
    expect(leftOutOfMirror(5, 96, ppr, p)).toBe(true); // and one whose nearest side is past it
    expect(leftOutOfMirror(200, 150, ppr, p)).toBe(false); // the ground tile under you reaches you, however far its middle
    expect(leftOutOfMirror(0.05, 0.03, ppr, p)).toBe(false); // the mirror inside something is never inside a speck
    expect(leftOutOfMirror(0.05, 20, ppr, { ...p, minPixels: 0 })).toBe(false); // each cut switches off at 0
    expect(leftOutOfMirror(5, 96, ppr, { ...p, drawDistance: 0 })).toBe(false);
  });

  it('notices anything near moving, coming or going, and nothing when all stands still', () => {
    const s = new Stillness();
    const a = {};
    const b = {};
    const frame = (things) => {
      s.begin();
      for (const [k, x] of things) s.add(k, x, 0, 0);
      return s.end();
    };
    expect(frame([[a, 0]])).toBe(true); // first sight
    expect(frame([[a, 0.005]])).toBe(false); // a tremble under 1 cm
    expect(frame([[a, 0.5]])).toBe(true);
    expect(frame([[a, 0.5]])).toBe(false);
    expect(frame([[a, 0.5], [b, 3]])).toBe(true); // something comes near
    expect(frame([[a, 0.5], [b, 3]])).toBe(false);
    expect(frame([[a, 0.5]])).toBe(true); // and goes
    expect(frame([[a, 0.5]])).toBe(false);
  });

  it('has a range for every parameter', () => {
    expect(Object.keys(MIRROR_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_MIRROR_PARAMS).sort());
    for (const [k, [lo, hi]] of Object.entries(MIRROR_PARAM_RANGES)) {
      expect(DEFAULT_MIRROR_PARAMS[k], k).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_MIRROR_PARAMS[k], k).toBeLessThanOrEqual(hi);
    }
  });
});

describe('the vehicles with working mirrors', () => {
  let models;
  beforeAll(async () => {
    models = await buildAllModels();
  });
  const view = (id) => new MirrorView(models.find((m) => m.id === id).model);

  it('gives the Tor, the Crag and the cars two door or wing mirrors and a rear-view one', () => {
    const withMirrors = models.filter((m) => m.spec.landRover || m.spec.car);
    expect(withMirrors.length).toBeGreaterThanOrEqual(5);
    for (const m of withMirrors) {
      const v = new MirrorView(m.model);
      const kinds = v.glasses.map((g) => g.kind).sort();
      expect(kinds, m.id).toEqual(['interior', 'side', 'side']);
      expect(v.glasses.filter((g) => g.side === 1).length, m.id).toBe(1);
      expect(v.glasses.filter((g) => g.side === -1).length, m.id).toBe(1);
    }
  });

  it('gives the UTV its two', () => {
    const utv = models.find((m) => m.spec.utv);
    expect(new MirrorView(utv.model).count).toBe(2);
  });

  it('leaves the quads and the tractor alone', () => {
    for (const m of models.filter((m) => !m.spec.landRover && !m.spec.car && !m.spec.utv)) expect(new MirrorView(m.model).count, m.id).toBe(0);
  });

  it('lays each picture just behind its glass, facing back, hidden until a view is drawn', () => {
    const utv = models.find((m) => m.spec.utv);
    const v = new MirrorView(utv.model);
    for (const g of v.glasses) {
      expect(g.plane.parent).toBe(g.glass);
      expect(g.plane.visible).toBe(false);
      expect(g.plane.geometry.attributes.normal.getZ(0)).toBeLessThan(0);
      expect(g.plane.position.z).toBeLessThan(g.glass.geometry.boundingBox.min.z);
    }
    v.setLive(true);
    expect(v.glasses.every((g) => !g.plane.visible)).toBe(true); // nothing drawn yet: the dull glass stays
  });
  // #1784: drawn with the screen's own settings, so no material changes program on the way in or out, and the smoke lifted as it always was.
  it('draws a picture into a target three treats as the screen, with the smoke lifted only while it draws', () => {
    const t = pictureTarget(160, 90);
    expect(t.isXRRenderTarget).toBe(true);
    expect(t.texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(t.texture.internalFormat).toBe('RGBA8');
    const v = new MirrorView(models.find((m) => m.spec.utv).model);
    const seen = [];
    const renderer = {
      target: null,
      shadowMap: { autoUpdate: true },
      getRenderTarget() { return this.target; },
      setRenderTarget(x) { this.target = x; },
      render(scene) { seen.push({ lift: mirrorLift.value, xr: this.target?.isXRRenderTarget, shadows: this.shadowMap.autoUpdate, matrices: scene.matrixWorldAutoUpdate }); },
    };
    const scene = new THREE.Scene();
    v.render(renderer, scene, 0, []);
    // Drawn after the frame, on the matrices it worked out, not working every one in the scene out again (#1811).
    expect(seen).toEqual([{ lift: 1, xr: true, shadows: false, matrices: false }]);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    expect(mirrorLift.value).toBe(0);
    expect(renderer.target).toBe(null);
    expect(v.glasses[0].mat.toneMapped).toBe(false); // the picture is tone-mapped already
    expect(v.glasses[0].mat.defines).toHaveProperty('DECODE_VIDEO_TEXTURE');
  });
});

describe('what a picture leaves out of the scene (#1820)', () => {
  const box = (r, z, name) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 4, 4), new THREE.MeshBasicMaterial());
    m.position.set(0, 0, z);
    m.name = name;
    return m;
  };

  it('cuts the small and the far, keeps the near, the big, the girls and what three never culls, and puts every one back after', () => {
    const scene = new THREE.Scene();
    const bolt = box(0.05, -20, 'bolt');
    const quad = box(1, -20, 'quad');
    const farOak = box(5, -120, 'farOak');
    const ground = box(300, -150, 'ground');
    const sky = box(0.05, -50, 'sky');
    sky.frustumCulled = false;
    const girl = new THREE.SkinnedMesh(new THREE.SphereGeometry(0.05, 4, 4), new THREE.MeshBasicMaterial());
    girl.position.z = -40;
    const speck = box(0.05, -5, 'speck');
    speck.layers.set(1); // already on the layer nobody draws
    const hidden = box(0.05, -20, 'hidden');
    hidden.visible = false;
    const stones = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 4, 4), new THREE.MeshBasicMaterial(), 2);
    stones.name = 'stones';
    stones.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -30));
    stones.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0.1, 0, -30));
    scene.add(bolt, quad, farOak, ground, sky, girl, speck, hidden, stones);
    scene.updateMatrixWorld(true);
    for (const o of [bolt, quad, farOak, ground, sky, speck, hidden, girl]) o.geometry.computeBoundingSphere(); // the girl small enough to cut, were she not skinned
    stones.computeBoundingSphere(); // an instanced thing is judged by all its copies' bounds, as three culls it

    const model = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial());
    glass.name = 'mirrorGlass';
    model.add(glass);
    const view = new MirrorView(model);
    view.cut(scene, new THREE.Vector3(), view.pixelsPerRadian());
    expect(view.cutOut.map((o) => o.name).sort()).toEqual(['bolt', 'farOak', 'stones']);

    const seen = [];
    const renderer = {
      getRenderTarget: () => null,
      setRenderTarget() {},
      shadowMap: { autoUpdate: true },
      render: () => seen.push(...[bolt, quad, farOak].map((o) => o.visible)),
    };
    view.pictures = 1; // keep the cut just made
    view.render(renderer, scene, 0, []);
    expect(seen).toEqual([false, true, false]);
    expect([bolt, quad, farOak, hidden].map((o) => o.visible)).toEqual([true, true, true, false]);
  });

  it('works the cut out again every few pictures', () => {
    const scene = new THREE.Scene();
    const model = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial());
    glass.name = 'mirrorGlass';
    model.add(glass);
    const view = new MirrorView(model, { ...DEFAULT_MIRROR_PARAMS, cutEvery: 3 });
    let cuts = 0;
    view.cut = () => cuts++;
    const renderer = { getRenderTarget: () => null, setRenderTarget() {}, shadowMap: { autoUpdate: true }, render() {} };
    for (let i = 0; i < 7; i++) view.render(renderer, scene, 0, []);
    expect(cuts).toBe(3);
  });
});

describe('what keeps the mirrors at their full rate (#1820)', () => {
  const setUp = () => {
    const model = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial());
    glass.name = 'mirrorGlass';
    model.add(glass);
    const view = new MirrorView(model);
    const girl = new THREE.Group();
    girl.position.set(0, 0, -10);
    const farCar = new THREE.Group();
    farCar.position.set(0, 0, -200);
    const scene = new THREE.Scene();
    scene.add(model, girl, farCar);
    const visit = (add) => [girl, farCar, model, null].forEach(add);
    const ahead = new THREE.Vector3(0, 0, 1);
    const step = () => {
      scene.updateMatrixWorld(true);
      return view.moving(ahead, visit);
    };
    step();
    return { model, girl, farCar, ahead, step };
  };

  it('is still once nothing moves, however far off something does', () => {
    const { farCar, step } = setUp();
    expect(step()).toBe(false);
    farCar.position.x += 5; // past stillNear
    expect(step()).toBe(false);
  });

  it('moves the frame the vehicle drives on or turns on the spot, or something near it moves', () => {
    const t = setUp();
    t.model.position.z += 0.5;
    expect(t.step()).toBe(true);
    expect(t.step()).toBe(false);
    t.ahead.set(Math.sin(0.2), 0, Math.cos(0.2)); // turned, not moved
    expect(t.step()).toBe(true);
    expect(t.step()).toBe(false);
    t.girl.position.x += 0.3;
    expect(t.step()).toBe(true);
  });
});
