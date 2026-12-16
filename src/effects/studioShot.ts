import * as THREE from 'three';

/**
 * A product photo of a model, as a trade catalogue or a small ad has one (#1387, #1392): the thing alone on a transparent background (the
 * paper it is shown on shows through), seen three-quarter from a little above, under even studio light, with a soft shadow under it. Shot
 * by a small renderer of its own, so the game's renderer, its colour handling and the frame are not touched.
 */

const SUPERSAMPLE = 2; // drawn at twice the size and scaled down, for smooth edges without asking the renderer for antialiasing
const MARGIN = 0.06; // the share of the picture left clear round the thing

/**
 * An orthographic camera looking along `-dir` that just holds `box` at `aspect` (width over height), with a margin. Pure geometry, so tested.
 */
export function fitCamera(box: THREE.Box3, dir: readonly [number, number, number], aspect: number): THREE.OrthographicCamera {
  const centre = box.getCenter(new THREE.Vector3());
  const radius = box.getSize(new THREE.Vector3()).length();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, radius * 4 + 1);
  cam.position.copy(centre).addScaledVector(new THREE.Vector3(...dir).normalize(), radius * 2);
  cam.lookAt(centre);
  cam.updateMatrixWorld();
  // The box's corners in the camera's frame give the tightest frame that holds it.
  const inv = cam.matrixWorldInverse;
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const cx of [box.min.x, box.max.x]) for (const cy of [box.min.y, box.max.y]) for (const cz of [box.min.z, box.max.z]) {
    const p = new THREE.Vector3(cx, cy, cz).applyMatrix4(inv);
    [x0, x1, y0, y1] = [Math.min(x0, p.x), Math.max(x1, p.x), Math.min(y0, p.y), Math.max(y1, p.y)];
  }
  let [w, h] = [x1 - x0, y1 - y0];
  if (w / h > aspect) h = w / aspect;
  else w = h * aspect;
  const s = 1 / (1 - MARGIN * 2);
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  Object.assign(cam, { left: mx - (w * s) / 2, right: mx + (w * s) / 2, top: my + (h * s) / 2, bottom: my - (h * s) / 2 });
  cam.updateProjectionMatrix();
  return cam;
}

/** A soft round shadow, dark in the middle and gone at the edge, as a studio shot's under the thing on the page. */
function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the studio\'s shadow has no 2D canvas');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The studio round a thing whose bounds are `box`: the soft shadow on the floor at `floorY` under it, and the lights. */
export function addStudio(scene: THREE.Object3D, box: THREE.Box3, floorY = 0): void {
  const size = box.getSize(new THREE.Vector3());
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.25, size.z * 1.4),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set((box.min.x + box.max.x) / 2, floorY + 0.002, (box.min.z + box.max.z) / 2);
  scene.add(shadow);
  // Even studio light: a bright sky-and-floor fill, a key from the front left and a softer fill from the right, so the colours read true.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c0, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.9);
  fill.position.set(3, 2, 1);
  scene.add(fill);
}

/** Frees a stage's geometry, materials and textures once it has been shot. Only for a stage that shares none of them with the world. */
export function disposeStage(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    if ('geometry' in o && o.geometry instanceof THREE.BufferGeometry) o.geometry.dispose();
    for (const m of ['material' in o ? o.material : undefined].flat()) {
      if (!(m instanceof THREE.Material)) continue;
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

/** What a studio shoots: a scene and the camera to shoot it with. */
interface Stage { scene: THREE.Object3D; camera: THREE.Camera }

/** A small renderer for shooting pictures of `size` ({ w, h } in pixels), made the first time it shoots and freed by `dispose`. */
export class Studio {
  declare size: { w: number, h: number };
  declare renderer: THREE.WebGLRenderer | null;

  constructor(size: { w: number, h: number }) {
    this.size = size;
    this.renderer = null;
  }

  /** Compiles what `stage` needs to be drawn, off the main thread where the browser can: a promise that settles when it is ready to shoot. */
  compile({ scene, camera }: Stage): Promise<THREE.Object3D> {
    this.renderer ??= studioRenderer(this.size.w, this.size.h);
    return this.renderer.compileAsync(scene, camera);
  }

  /** Shoots `stage` ({ scene, camera }) and returns the picture as a canvas of `size`. */
  shoot({ scene, camera }: Stage): HTMLCanvasElement {
    const { w, h } = this.size;
    this.renderer ??= studioRenderer(w, h);
    this.renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) throw new TypeError('the studio\'s picture has no 2D canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.renderer.domElement, 0, 0, w, h);
    return out;
  }

  /** Frees the renderer and its context, and with it everything it drew. */
  dispose(): void {
    if (!this.renderer) return;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer = null;
  }
}

function studioRenderer(w: number, h: number): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(w * SUPERSAMPLE, h * SUPERSAMPLE, false);
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  return r;
}
