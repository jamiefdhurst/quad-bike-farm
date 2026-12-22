import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { prepareApart, prepareShaders, prepareShadowShaders, showHidden, shaderSplitText } from '../src/core/shaderPrep.ts';
import { CARD_SLICE_MS } from '../src/core/gameShaders.ts';

/** A renderer that, like three's, only sees what is visible when it is asked, and links each program a moment later. */
function fakeRenderer() {
  const seen = [];
  return {
    seen,
    compileAsync(root, camera, target) {
      root.traverseVisible((o) => o.isMesh && seen.push(o.name));
      return Promise.resolve(target);
    },
  };
}

function sceneWithHidden() {
  const scene = new THREE.Scene();
  const shown = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  shown.name = 'shown';
  const set = new THREE.Group();
  set.visible = false; // a far-hidden set piece
  const inner = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  inner.name = 'inside the hidden set';
  inner.visible = false;
  set.add(inner);
  scene.add(shown, set, new THREE.PointLight());
  return { scene, set, inner };
}

describe('shader preparation (#372)', () => {
  it('shows hidden objects and puts them back as they were', () => {
    const { set, inner } = sceneWithHidden();
    set.visible = true; // only the inner mesh is hidden here
    const restore = showHidden(set);
    expect(inner.visible).toBe(true);
    restore();
    expect(inner.visible).toBe(false);
    expect(set.visible).toBe(true);
  });

  it('asks for hidden things too, and leaves them hidden', async () => {
    const { scene, set, inner } = sceneWithHidden();
    const renderer = fakeRenderer();
    const r = await prepareShaders(renderer, scene, new THREE.PerspectiveCamera());
    expect(renderer.seen.sort()).toEqual(['inside the hidden set', 'shown']);
    expect(set.visible).toBe(false);
    expect(inner.visible).toBe(false);
    expect(r.children).toBe(2); // the light is not a thing to compile
  });

  it('gives the page back between slices and waits for every program', async () => {
    const { scene } = sceneWithHidden();
    let pauses = 0;
    let t = 0;
    const r = await prepareShaders(fakeRenderer(), scene, new THREE.PerspectiveCamera(), { pause: async () => void pauses++, now: () => (t += 10), sliceMs: 5 });
    expect(pauses).toBeGreaterThan(0);
    expect(r.ms).toBeGreaterThan(0);
  });

  it('says where its time went: asking, the pauses between slices and the wait for the driver (#2034)', async () => {
    const scene = new THREE.Scene();
    for (let i = 0; i < 6; i++) scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    let t = 0;
    const linked = [];
    const renderer = { compileAsync: () => { t += 10; return new Promise((r) => linked.push(r)); } }; // 10 ms each to ask, linked when let go
    const pause = async () => void (t += 60); // the card's paused frame between slices
    const going = prepareShaders(renderer, scene, new THREE.PerspectiveCamera(), { pause, now: () => t, sliceMs: 20 });
    await new Promise((r) => setTimeout(r, 0));
    t += 30; // the driver still linking after the last ask
    for (const r of linked) r();
    const r = await going;
    expect(r).toMatchObject({ children: 6, askMs: 60, pausedMs: 180, pauses: 3, waitMs: 30, ms: 270 }); // a pause after every second child
    expect(shaderSplitText({ asking: r.askMs, paused: r.pausedMs, driver: r.waitMs, shadows: 440 })).toBe('asking 0.1 s, between slices 0.2 s, the driver 0.0 s, shadows 0.4 s');
  });

  it('pauses less often with a bigger slice, for the same asking (#2034)', async () => {
    const scene = new THREE.Scene();
    for (let i = 0; i < 100; i++) scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const run = async (sliceMs) => {
      let t = 0;
      let pauses = 0;
      const renderer = { compileAsync: () => ((t += 5), Promise.resolve()) };
      await prepareShaders(renderer, scene, new THREE.PerspectiveCamera(), { pause: async () => void pauses++, now: () => t, sliceMs });
      return pauses;
    };
    expect(await run(8)).toBe(50);
    expect(await run(CARD_SLICE_MS)).toBe(2); // 500 ms of asking
    expect(CARD_SLICE_MS).toBeGreaterThanOrEqual(200); // behind the card a pause costs a whole paused frame, about 280 ms as the laptop
  });

  it('puts visibility back even when the renderer throws', async () => {
    const { scene, set } = sceneWithHidden();
    const renderer = { compileAsync: () => { throw new Error('no context'); } };
    await expect(prepareShaders(renderer, scene, new THREE.PerspectiveCamera())).rejects.toThrow('no context');
    expect(set.visible).toBe(false);
  });
});

describe("the shadow pass's programs prepared (#1805)", () => {
  /**
   * A renderer that, when it renders, records what three's shadow pass would take (each visible caster on a layer the view sees, as
   * WebGLShadowMap's renderObject asks) and what the view itself would draw (what is visible to it and inside its frustum, or never culled).
   */
  function shadowRenderer(sun) {
    const r = { shadowMap: { needsUpdate: false }, info: { programs: [] }, cast: [], sunBox: null, target: null };
    r.getRenderTarget = () => r.target;
    r.setRenderTarget = (t) => (r.target = t);
    r.render = (scene, view) => {
      view.updateMatrixWorld(true);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      scene.updateMatrixWorld(true);
      r.drawn = { target: r.target, background: scene.background, seen: [] };
      scene.traverseVisible((o) => o.isMesh && view.layers.test(o.layers) && (!o.frustumCulled || frustum.intersectsObject(o)) && r.drawn.seen.push(o.name));
      r.needsUpdate = r.shadowMap.needsUpdate;
      r.sunBox = { left: sun.shadow.camera.left, far: sun.shadow.camera.far };
      scene.traverseVisible((o) => o.isMesh && o.castShadow && view.layers.test(o.layers) && r.cast.push(o.name));
      r.info.programs.push({}, {});
    };
    return r;
  }

  it('draws every mesh into the shadow pass once, hidden, not casting or on another layer, over the whole farm, and puts each back', () => {
    const { scene, set, inner } = sceneWithHidden();
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -40, right: 40, far: 300 });
    scene.add(sun);
    const shown = scene.getObjectByName('shown');
    shown.castShadow = false;
    const speck = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    speck.name = 'speck';
    speck.castShadow = true;
    speck.layers.set(5); // a part too small to see, on a layer nobody draws until it grows
    scene.add(speck);
    const renderer = shadowRenderer(sun);
    const r = prepareShadowShaders(renderer, scene, new THREE.PerspectiveCamera(), { reach: 2000 });
    expect(renderer.cast.sort()).toEqual(['inside the hidden set', 'shown', 'speck']);
    expect(renderer.needsUpdate).toBe(true);
    expect(renderer.sunBox).toEqual({ left: -2000, far: 2000 });
    expect(r.programs).toBe(2);
    expect([set.visible, inner.visible, shown.castShadow]).toEqual([false, false, false]);
    expect([sun.shadow.camera.left, sun.shadow.camera.far, sun.shadow.camera.layers.mask]).toEqual([-40, 300, 1]);
    expect(sun.shadow.needsUpdate).toBe(true); // drawn again as it should be on the next frame
    expect(renderer.shadowMap.needsUpdate).toBe(false);
  });

  it('puts everything back even when the render throws', () => {
    const { scene, set } = sceneWithHidden();
    const renderer = { shadowMap: { needsUpdate: false }, info: { programs: [] }, render: () => { throw new Error('lost context'); } };
    expect(() => prepareShadowShaders(renderer, scene, new THREE.PerspectiveCamera())).toThrow('lost context');
    expect(set.visible).toBe(false);
    expect(scene.getObjectByName('shown').castShadow).toBe(false);
  });

  it('draws nothing of the view, into a pixel with no background, and leaves the canvas and the lights as they were', () => {
    const { scene } = sceneWithHidden();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(900), new THREE.MeshBasicMaterial());
    dome.name = 'sky dome';
    dome.frustumCulled = false; // never culled in play
    scene.add(dome);
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    scene.add(sun);
    scene.background = new THREE.Color(0x88aacc);
    const renderer = shadowRenderer(sun);
    prepareShadowShaders(renderer, scene, new THREE.PerspectiveCamera());
    expect(renderer.drawn.seen).toEqual([]);
    expect(renderer.drawn.background).toBe(null);
    expect(renderer.drawn.target?.isRenderTarget).toBe(true);
    expect(renderer.target).toBe(null);
    expect(scene.background.getHex()).toBe(0x88aacc);
    expect(sun.layers.mask).toBe(1);
    expect(dome.frustumCulled).toBe(false);
  });

  it('prepares roots kept out of the scene with its lights, hidden parts too, casts their shadows, and leaves them out', async () => {
    const { scene } = sceneWithHidden();
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    scene.add(sun);
    const look = new THREE.Group();
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    wheel.name = 'a hidden wheel';
    wheel.visible = false;
    look.add(wheel);
    const renderer = shadowRenderer(sun);
    const compiled = [];
    renderer.compileAsync = (root, camera, target) => {
      root.traverseVisible((o) => o.isMesh && compiled.push([o.name, target === scene]));
      renderer.info.programs.push({});
      return Promise.resolve();
    };
    const n = await prepareApart(renderer, scene, new THREE.PerspectiveCamera(), [look]);
    expect(compiled).toEqual([['a hidden wheel', true]]);
    expect(renderer.cast).toContain('a hidden wheel');
    expect(n).toBe(3); // one for the compile, two from the stand-in's shadow pass
    expect(look.parent).toBe(null);
    expect(wheel.visible).toBe(false);
  });
});
