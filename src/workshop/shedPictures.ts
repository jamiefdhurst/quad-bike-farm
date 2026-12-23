import * as THREE from 'three';
import { buildCompressor, buildWasher, buildPit } from './shedModels.ts';
import { fitCamera, addStudio, Studio } from '../effects/studioShot.ts';

/** A shed piece's model, as the picture shoots it. */
type PictureModel = { group: THREE.Object3D };

export { fitCamera };

/**
 * The shed catalogue's pictures (#1387): each piece's own model shot once, as a trade catalogue's product photo (effects/studioShot.ts), the
 * first time the card opens, and kept, so nothing is drawn per frame.
 */

const PIT_OPENING = { halfX: 1.9, halfZ: 0.45 }; // the pit's opening in its picture (buildPit's own default)

/** Each piece's model, by its id in `SHED_PIECE_IDS`. A piece added to the shed kit without one here fails `tests/shedPictures.test.js`. */
export const PICTURE_MODELS: Record<string, (() => PictureModel) | undefined> = {
  compressor: () => buildCompressor(),
  washer: () => buildWasher(),
  pit: () => buildPit(PIT_OPENING),
};

/** Where each picture is taken from: a direction to the camera (front is +z on every piece). The pit is seen more from above and nearer side on, so it reads as a hole and its length runs across the picture. */
const VIEWS: Record<string, [number, number, number] | undefined> = {
  compressor: [1, 0.55, 1.5],
  washer: [1, 0.6, 1.4],
  pit: [0.35, 1.5, 1.1],
};

export const PICTURE_SIZE = { w: 128, h: 96 }; // the kept picture in pixels, shown at half that on the card, so it is sharp on a high-density screen

/** The model to shoot for `id`: throws for a piece with no model, so a new piece can't reach the card without its picture. */
export function pictureModel(id: string): PictureModel {
  const build = PICTURE_MODELS[id];
  if (!build) throw new Error(`The shed catalogue has no picture model for "${id}": add one to PICTURE_MODELS in shedPictures.ts`);
  return build();
}

/**
 * The scene for one piece's picture, and its camera: the model, its shadow and the studio's lights. For the pit, a collar that writes only depth
 * stands round its opening at floor height, so its outer walls are hidden and it reads as a pit in the page, not a box hung in the air.
 */
export function pictureStage(id: string, aspect: number = PICTURE_SIZE.w / PICTURE_SIZE.h): { scene: THREE.Scene, camera: ReturnType<typeof fitCamera> } {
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
  addStudio(scene, box);
  return { scene, camera: fitCamera(box, VIEWS[id] ?? [1, 0.6, 1.4], aspect) };
}

/**
 * Shoots a picture of every piece in `ids`, once, and returns them by id as canvases. `render(id)` draws one and returns a canvas; the default
 * makes a small renderer of its own for the shoot and frees it after, so the game's renderer and the frame are not touched.
 */
export function makePictures<C = HTMLCanvasElement>(ids: readonly string[], render?: (id: string) => C): Record<string, C | ReturnType<Studio['shoot']>> {
  for (const id of ids) if (!PICTURE_MODELS[id]) pictureModel(id); // fail before anything is drawn
  const studio = new Studio(PICTURE_SIZE);
  // Nothing of the stage is disposed of: the pieces take their materials from the kits (#738), shared with the barn's own, and disposing one
  // would make the game draw it afresh in play (a shadow's cut-out material built again in the frame). The studio's renderer is freed below,
  // and with it everything it drew, as the vehicles' pictures are.
  const shoot = render ?? ((id: string) => studio.shoot(pictureStage(id)));
  const pictures: Record<string, C | ReturnType<Studio['shoot']>> = {};
  try {
    for (const id of ids) pictures[id] = shoot(id);
  } finally {
    studio.dispose();
  }
  return pictures;
}
