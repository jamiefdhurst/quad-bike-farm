// Shaders prepared before anything needs them (#372). Three.js builds a material's shader the first time it is drawn, which is a hitch of tens
// to hundreds of milliseconds, so the first look at the village, a vehicle or a hidden set piece stuttered. This asks for every program up
// front, while the start screen is up: a slice of the scene at a time so the page stays responsive, with the graphics driver linking them
// in parallel where it can.

import * as THREE from 'three';

/** Makes every hidden object under `root` visible (three.js only prepares what it would draw), and returns the function that hides them again. */
export function showHidden(root: THREE.Object3D): () => void {
  const hidden: THREE.Object3D[] = [];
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

/** A new camera of the same kind as `camera`, a copy of it without its children. */
function copyWithoutChildren(camera: THREE.Camera): THREE.Camera {
  const view: unknown = Reflect.construct(camera.constructor, []);
  if (!(view instanceof THREE.Camera)) throw new Error('A camera made a new one that is not a camera');
  return view.copy(camera, false);
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** How `prepareShaders` goes about it: see below. */
export interface PrepareOptions {
  pause?: () => Promise<void>;
  now?: () => number;
  sliceMs?: number;
  roots?: Iterable<THREE.Object3D> | null;
  around?: ((child: THREE.Object3D) => (() => void) | void) | null;
}

/**
 * What a preparation cost and where the time went (#2034): `askMs` in the calls that ask for the programs (three.js working each one out and
 * handing it to the driver), `pausedMs` given back to the page between slices (`pauses` of them), and `waitMs` after the last ask until the driver
 * had linked them all.
 */
export interface Prepared { children: number, ms: number, askMs: number, pausedMs: number, pauses: number, waitMs: number }

/** Where the start card's shader step went (#2034), in ms: asking for the programs, the pauses between slices, the driver after the last ask, the shadows' draw. */
export interface ShaderSplit { asking: number, paused: number, driver: number, shadows: number }

/** The split in words, for the panel and the console's `perf`: "asking 1.7 s, between slices 3.1 s, the driver 0.3 s, shadows 0.4 s". */
export function shaderSplitText(split: ShaderSplit): string {
  const s = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
  return `asking ${s(split.asking)}, between slices ${s(split.paused)}, the driver ${s(split.driver)}, shadows ${s(split.shadows)}`;
}

/** Asks the renderer for the shaders of everything in `scene`, hidden things included, a few top-level children at a time, and resolves once they
 * are all linked. Visibility is put back before anything can draw. `roots` asks for those alone, as part of `scene`;
 * `around(child)` swaps stand-ins in for a child's call and returns what puts them back. */
export async function prepareShaders(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  { pause = tick, now = () => performance.now(), sliceMs = 8, roots = null, around = null }: PrepareOptions = {},
): Promise<Prepared> {
  const started = now();
  let sliceFrom = started;
  const waiting: Promise<unknown>[] = [];
  let children = 0;
  let askMs = 0;
  let pausedMs = 0;
  let pauses = 0;
  for (const child of roots ?? scene.children) { // `roots`: only these, with the scene's lights (#1805)
    if (child instanceof THREE.Light) continue;
    const asked = now();
    const restore = showHidden(child);
    const back = around?.(child); // `around`: stand-ins swapped in for this call alone, given back as what puts them back (the snow coat's, #1805)
    try {
      // compileAsync gathers the materials before it returns its promise, so what was hidden can be hidden again straight away.
      waiting.push(renderer.compileAsync(child, camera, scene));
    } finally {
      back?.();
      restore();
    }
    askMs += now() - asked;
    children++;
    if (now() - sliceFrom >= sliceMs) { // give the page back after a few milliseconds, so the start screen and a quick click stay smooth
      const paused = now();
      await pause();
      sliceFrom = now();
      pausedMs += sliceFrom - paused;
      pauses++;
    }
  }
  const asked = now();
  await Promise.all(waiting);
  const done = now();
  return { children, ms: done - started, askMs, pausedMs, pauses, waitMs: done - asked };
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
export function prepareShadowShaders(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  { reach = 2500, extra = [], target = null }: { reach?: number, extra?: THREE.Object3D[], target?: THREE.WebGLRenderTarget | null } = {},
): { programs: number } {
  const undo: (() => void)[] = [];
  for (const root of extra) {
    if (root.parent) continue;
    scene.add(root);
    undo.push(() => scene.remove(root));
  }
  undo.push(showHidden(scene));
  const view = copyWithoutChildren(camera); // not its children: what you hold hangs on it
  view.layers.enableAll();
  view.position.set(0, -1e6, 0); // nothing down here: every bound in the scene is outside this view
  view.lookAt(0, -2e6, 0);
  if (view instanceof THREE.PerspectiveCamera) Object.assign(view, { near: 0.1, far: 1 });
  if (view instanceof THREE.PerspectiveCamera || view instanceof THREE.OrthographicCamera) view.updateProjectionMatrix();
  view.updateMatrixWorld(true);
  scene.traverse((o) => {
    const shadow = o instanceof THREE.Light && o.castShadow && 'shadow' in o ? o.shadow : null;
    if (shadow instanceof THREE.LightShadow) {
      const s = shadow;
      const c = s.camera;
      const mask = c.layers.mask;
      const ortho = c instanceof THREE.OrthographicCamera ? c : null;
      const was = ortho && { left: ortho.left, right: ortho.right, top: ortho.top, bottom: ortho.bottom, near: ortho.near, far: ortho.far };
      c.layers.enableAll();
      if (ortho) {
        Object.assign(ortho, { left: -reach, right: reach, top: reach, bottom: -reach, near: -reach, far: reach });
        ortho.updateProjectionMatrix();
      }
      s.needsUpdate = true;
      undo.push(() => {
        c.layers.mask = mask;
        if (ortho && was) {
          Object.assign(ortho, was);
          ortho.updateProjectionMatrix();
        }
        s.needsUpdate = true; // drawn again, as it should be, on the next frame
      });
      return;
    }
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite)) return;
    if (o instanceof THREE.Mesh && !o.castShadow) {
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

let pixel: THREE.WebGLRenderTarget | null = null; // the one-pixel target the view draws nothing into, made at the first preparation behind the card and kept

/**
 * Roots built ahead and kept out of the scene until play brings them (the mover's trailer, the rolling road, an arriving vehicle's look, #1801):
 * their shadow pass's programs, then each one's own asked for with the scene's lights, hidden parts included (#1805). Resolves with how many programs
 * were linked.
 */
export async function prepareApart(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, roots: THREE.Object3D[]): Promise<number> {
  const before = renderer.info.programs?.length ?? 0;
  prepareShadowShaders(renderer, scene, camera, { extra: roots }); // first, at once, while the card is still up: the rest only waits on the driver
  const waiting: Promise<unknown>[] = [];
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
