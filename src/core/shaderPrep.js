// Shaders prepared before anything needs them (#372). Three.js builds a material's shader the first time it is drawn, which is a hitch of tens
// to hundreds of milliseconds, so the first look at the village, a vehicle or a hidden set piece stuttered. This asks for every program up
// front, while the start screen is up: a slice of the scene at a time so the page stays responsive, with the graphics driver linking them
// in parallel where it can.

import * as THREE from 'three';

/** Makes every hidden object under `root` visible (three.js only prepares what it would draw), and returns the function that hides them again. */
export function showHidden(root) {
  const hidden = [];
  root.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  return () => {
    for (const o of hidden) o.visible = false;
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Asks the renderer for the shaders of everything in `scene`, hidden things included, a few top-level children at a time, and resolves once they
 * are all linked. Visibility is put back before anything can draw. Returns { children, ms }. `roots` asks for those alone, as part of `scene`;
 * `around(child)` swaps stand-ins in for a child's call and returns what puts them back. */
export async function prepareShaders(renderer, scene, camera, { pause = tick, now = () => performance.now(), sliceMs = 8, roots = null, around = null } = {}) {
  const started = now();
  let sliceFrom = started;
  const waiting = [];
  let children = 0;
  for (const child of roots ?? scene.children) { // `roots`: only these, with the scene's lights (#1805)
    if (child.isLight) continue;
    const restore = showHidden(child);
    const back = around?.(child); // `around`: stand-ins swapped in for this call alone, given back as what puts them back (the snow coat's, #1805)
    try {
      // compileAsync gathers the materials before it returns its promise, so what was hidden can be hidden again straight away.
      waiting.push(renderer.compileAsync(child, camera, scene));
    } finally {
      back?.();
      restore();
    }
    children++;
    if (now() - sliceFrom >= sliceMs) { // give the page back after a few milliseconds, so the start screen and a quick click stay smooth
      await pause();
      sliceFrom = now();
    }
  }
  await Promise.all(waiting);
  return { children, ms: now() - started };
}

/**
 * The shadow pass's programs (#1805). Three draws each caster into a shadow map with a depth material of its own variant (cut-out leaves,
 * instancing, a skinned girl, the side it casts from), linked the first time that caster is in a light's shadow camera, so a thing's first
 * shadow in play linked one. This draws the shadow pass once with everything in it: every hidden thing shown, every mesh casting, every
 * layer on and an ortho shadow camera (the sun's) stretched `reach` metres each way over the farm, with `extra` roots (built ahead, out of the
 * scene) put in for it. Three takes into the shadow pass only what the view's layers see, so the view sees every layer but looks into empty
 * space far below the farm, everything culled from it (what never is culled is, for this draw), into a target of one pixel with no
 * background: the view itself draws nothing and wants no program. Then all of it is put back and each shadow drawn again on the next frame.
 */
export function prepareShadowShaders(renderer, scene, camera, { reach = 2500, extra = [], target = null } = {}) {
  const undo = [];
  for (const root of extra) {
    if (root.parent) continue;
    scene.add(root);
    undo.push(() => scene.remove(root));
  }
  undo.push(showHidden(scene));
  const view = new camera.constructor().copy(camera, false); // not its children: what you hold hangs on it
  view.layers.enableAll();
  view.position.set(0, -1e6, 0); // nothing down here: every bound in the scene is outside this view
  view.lookAt(0, -2e6, 0);
  if (view.isPerspectiveCamera) Object.assign(view, { near: 0.1, far: 1 });
  view.updateProjectionMatrix?.();
  view.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o.isLight && o.castShadow && o.shadow) {
      const s = o.shadow;
      const c = s.camera;
      const was = { mask: c.layers.mask, left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far };
      c.layers.enableAll();
      if (c.isOrthographicCamera) {
        Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach, near: -reach, far: reach });
        c.updateProjectionMatrix();
      }
      s.needsUpdate = true;
      undo.push(() => {
        c.layers.mask = was.mask;
        if (c.isOrthographicCamera) {
          Object.assign(c, { left: was.left, right: was.right, top: was.top, bottom: was.bottom, near: was.near, far: was.far });
          c.updateProjectionMatrix();
        }
        s.needsUpdate = true; // drawn again, as it should be, on the next frame
      });
      return;
    }
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    if (o.isMesh && !o.castShadow) {
      o.castShadow = true;
      undo.push(() => (o.castShadow = false));
    }
    if (!o.frustumCulled) {
      o.frustumCulled = true; // culled from the view like the rest (its shadow is judged by its bounds in the stretched shadow camera)
      undo.push(() => (o.frustumCulled = false));
    }
  });
  const background = scene.background;
  scene.background = null;
  undo.push(() => (scene.background = background));
  const map = renderer.shadowMap;
  const needed = map.needsUpdate;
  map.needsUpdate = true;
  undo.push(() => (map.needsUpdate = needed));
  const before = renderer.info.programs?.length ?? 0;
  const was = renderer.getRenderTarget?.() ?? null;
  try {
    renderer.setRenderTarget?.(target ?? (pixel ??= new THREE.WebGLRenderTarget(1, 1)));
    renderer.render(scene, view);
  } finally {
    renderer.setRenderTarget?.(was);
    for (const f of undo.reverse()) f();
  }
  return { programs: (renderer.info.programs?.length ?? 0) - before };
}

let pixel = null; // the one-pixel target the view draws nothing into, made at the first preparation behind the card and kept

/**
 * Roots built ahead and kept out of the scene until play brings them (the mover's trailer, the rolling road, an arriving vehicle's look, #1801):
 * their shadow pass's programs, then each one's own asked for with the scene's lights, hidden parts included (#1805). Resolves with how many programs
 * were linked.
 */
export async function prepareApart(renderer, scene, camera, roots) {
  const before = renderer.info.programs?.length ?? 0;
  prepareShadowShaders(renderer, scene, camera, { extra: roots }); // first, at once, while the card is still up: the rest only waits on the driver
  const waiting = [];
  for (const root of roots) {
    const restore = showHidden(root);
    try {
      waiting.push(renderer.compileAsync(root, camera, scene));
    } finally {
      restore();
    }
  }
  await Promise.all(waiting);
  return (renderer.info.programs?.length ?? 0) - before;
}
