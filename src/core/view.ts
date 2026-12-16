// The view onto the farm (#1890, from game.js): the camera placed from the URL for screenshots, the window changing size, and the smoke and
// breath sized for the screen, which a puff's size on screen depends on. The game keeps `updateSmokeScale`, as the lane's hosts call it when
// they make smoke of their own. Tested on a stand-in game in tests/worldLoadParts.test.js.

import { pixelRatioFor } from './graphics.ts';
import type { GraphicsParams } from './graphics.ts';
import { hasAll } from './lateGame.ts';

interface Viewed {
  setViewport(heightPx: number, fovDeg: number): void;
}
interface ViewCamera {
  position: { set(x: number, y: number, z: number): unknown };
  rotation: { set(x: number, y: number, z: number, order: 'YXZ'): unknown };
  aspect: number;
  fov: number;
  updateProjectionMatrix(): void;
}
interface ViewRenderer {
  getPixelRatio(): number;
  setPixelRatio(r: number): void;
  setSize(w: number, h: number): void;
}

interface DebugCameraGame {
  camera: ViewCamera;
  debugCamera?: boolean;
}
const isDebugCameraGame = (g: object): g is DebugCameraGame => hasAll(g, ['camera']);

/** `?cam=x,y,z,yawDeg,pitchDeg` places the camera, for screenshots while developing, and holds it there. */
export function applyDebugCamera(game: object, search: string): void {
  if (!isDebugCameraGame(game)) throw new Error('the debug camera needs the camera');
  const cam = new URLSearchParams(search).get('cam');
  if (!cam) return;
  const [x, y, z, yaw = 0, pitch = 0] = cam.split(',').map(Number);
  game.debugCamera = true;
  game.camera.position.set(x, y, z);
  game.camera.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ');
}

interface SmokeGame {
  camera: ViewCamera;
  renderer: ViewRenderer;
  units?: Viewed[] | null;
  bonfireView?: Viewed | null;
  hutHost?: { view?: Viewed | null } | null;
  generatorSmoke?: Viewed | null;
  breathView?: Viewed | null;
  trafficHost?: { road?: { smoke?: Viewed | null } | null } | null;
}
const isSmokeGame = (g: object): g is SmokeGame => hasAll(g, ['camera', 'renderer']);

/** Every smoke, its puffs sized for the screen's height in pixels and the camera's field of view. */
export function updateSmokeScale(game: object): void {
  if (!isSmokeGame(game)) throw new Error('the smoke\'s scale needs the camera and the renderer');
  const h = window.innerHeight * game.renderer.getPixelRatio();
  const fov = game.camera.fov;
  for (const unit of game.units ?? []) unit.setViewport(h, fov);
  game.bonfireView?.setViewport(h, fov);
  game.hutHost?.view?.setViewport(h, fov);
  game.generatorSmoke?.setViewport(h, fov);
  game.breathView?.setViewport(h, fov);
  game.trafficHost?.road?.smoke?.setViewport(h, fov);
}

interface ResizeGame extends SmokeGame {
  graphics: Pick<GraphicsParams, 'renderScale'>;
  redraw?: boolean;
}
const isResizeGame = (g: object): g is ResizeGame => hasAll(g, ['camera', 'renderer', 'graphics']);

/** The window changed size, or the render scale did: the camera, the renderer and the smoke follow, and the next frame is drawn. */
export function resizeView(game: object): void {
  if (!isResizeGame(game)) throw new Error('resizing needs the camera, the renderer and the graphics');
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
  game.renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio, game.graphics));
  game.renderer.setSize(window.innerWidth, window.innerHeight);
  game.redraw = true;
  updateSmokeScale(game);
}
