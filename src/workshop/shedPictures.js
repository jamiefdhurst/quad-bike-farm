import * as THREE from 'three';
import { buildCompressor, buildWasher, buildPit } from './shedModels.js';

/**
 * The shed catalogue's pictures (#1387): each piece's own model shot once, as a trade catalogue's product photo, the first time the card opens,
 * and kept, so nothing is drawn per frame. The piece stands alone on a transparent background (the card's paper shows through), seen
 * three-quarter from a little above, under even studio light, with a soft shadow under it.
 */

const PIT_OPENING = { halfX: 1.9, halfZ: 0.45 }; // the pit's opening in its picture (buildPit's own default)

/** Each piece's model, by its id in `SHED_PIECE_IDS`. A piece added to the shed kit without one here fails `tests/shedPictures.test.js`. */
export const PICTURE_MODELS = {
  compressor: () => buildCompressor(),
  washer: () => buildWasher(),
  pit: () => buildPit(PIT_OPENING),
};

/** Where each picture is taken from: a direction to the camera (front is +z on every piece). The pit is seen more from above and nearer side on, so it reads as a hole and its length runs across the picture. */
const VIEWS = {
  compressor: [1, 0.55, 1.5],
  washer: [1, 0.6, 1.4],
  pit: [0.35, 1.5, 1.1],
};

export const PICTURE_SIZE = { w: 128, h: 96 }; // the kept picture in pixels, shown at half that on the card, so it is sharp on a high-density screen
const SUPERSAMPLE = 2; // drawn at twice the size and scaled down, for smooth edges without asking the renderer for antialiasing
const MARGIN = 0.06; // the share of the picture left clear round the piece

/** The model to shoot for `id`: throws for a piece with no model, so a new piece can't reach the card without its picture. */
export function pictureModel(id) {
  const build = PICTURE_MODELS[id];
  if (!build) throw new Error(`The shed catalogue has no picture model for "${id}": add one to PICTURE_MODELS in shedPictures.js`);
  return build();
}

/**
 * An orthographic camera looking along `-dir` that just holds `box` at `aspect` (width over height), with a margin. Pure geometry, so tested.
 */
export function fitCamera(box, dir, aspect) {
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
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * The scene for one piece's picture, and its camera: the model, its shadow and the studio's lights. For the pit, a collar that writes only depth
 * stands round its opening at floor height, so its outer walls are hidden and it reads as a pit in the page, not a box hung in the air.
 */
export function pictureStage(id, aspect = PICTURE_SIZE.w / PICTURE_SIZE.h) {
  const scene = new THREE.Scene();
  const { group } = pictureModel(id);
  scene.add(group);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (id === 'pit') {
    box.min.y = Math.max(box.min.y, -0.3); // frame the top of it: the floor and steps show through the opening
    const shape = new THREE.Shape([[-20, -20], [20, -20], [20, 20], [-20, 20]].map(([x, y]) => new THREE.Vector2(x, y)));
    const { halfX: hx, halfZ: hz } = PIT_OPENING;
    shape.holes.push(new THREE.Path([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, y]) => new THREE.Vector2(x, y))));
    const collar = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ colorWrite: false }));
    collar.rotation.x = -Math.PI / 2;
    collar.renderOrder = -1;
    scene.add(collar);
  }
  const size = box.getSize(new THREE.Vector3());
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.25, size.z * 1.4),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set((box.min.x + box.max.x) / 2, 0.002, (box.min.z + box.max.z) / 2);
  scene.add(shadow);
  // Even studio light: a bright sky-and-floor fill, a key from the front left and a softer fill from the right, so the colours read true.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c0, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.9);
  fill.position.set(3, 2, 1);
  scene.add(fill);
  return { scene, camera: fitCamera(box, VIEWS[id] ?? [1, 0.6, 1.4], aspect) };
}

/** Frees a stage's geometry, materials and textures once it has been shot. */
function disposeStage(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

/**
 * Shoots a picture of every piece in `ids`, once, and returns them by id as canvases. `render(id)` draws one and returns a canvas; the default
 * makes a small renderer of its own for the shoot and frees it after, so the game's renderer and the frame are not touched.
 */
export function makePictures(ids, render) {
  for (const id of ids) if (!PICTURE_MODELS[id]) pictureModel(id); // fail before anything is drawn
  let renderer = null;
  const shoot = render ?? ((id) => {
    renderer ??= studioRenderer();
    const { scene, camera } = pictureStage(id);
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = PICTURE_SIZE.w;
    out.height = PICTURE_SIZE.h;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    disposeStage(scene);
    return out;
  });
  const pictures = {};
  try {
    for (const id of ids) pictures[id] = shoot(id);
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
  return pictures;
}

function studioRenderer() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(PICTURE_SIZE.w * SUPERSAMPLE, PICTURE_SIZE.h * SUPERSAMPLE, false);
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  return r;
}
