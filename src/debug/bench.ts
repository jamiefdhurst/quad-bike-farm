// The look bench (#2155): one piece alone on a patch of grass, lit by the game's own sky and sun (world/sky.ts, world/daylight.ts) at an hour
// and a weather, and nothing else of the game: no Game, no physics world, no start card, no farm. bench.html loads it on the dev server only.
// tools/bench.mjs shoots it from four sides and close up in seconds, where tools/shot.mjs loads the whole farm first; open by hand
// (http://localhost:5173/bench.html?piece=henHouse), it can be turned with the mouse, and an edit to the piece's source rebuilds it in place.
//
//   ?piece=<name>    a name debug/benchLookup.ts takes: the shared list's (debug/benchPieces.ts), a kit piece's, a vehicle's id or a person's
//   ?pose=<name>     one of the piece's BENCH_POSES
//   ?time=<hour>     the clock (default 13); ?weather=<kind> (default sunny), a kind from world/weather.ts

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky, SKY_PARAMS } from '../world/sky.ts';
import { skyAt, sunAt } from '../world/daylight.ts';
import { WEATHER_KINDS, isWeatherKind } from '../world/weather.ts';
import { farFog } from '../world/farLand.ts';
import { grassMaterial } from '../world/kits/ground.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../core/graphics.ts';
import { stream } from '../core/random.ts';
import { LAYOUT } from '../world/layout.ts';
import type { CharacterModel } from '../npc/characterRig.ts';
import type { BenchKit } from './benchPieces.ts';
import { findPiece, posePiece, benchNames } from './benchLookup.ts';
import { benchViews, type BenchView, type MeshBox } from './benchViews.ts';

/** What the page offers tools/bench.mjs (and the console): whether the piece is up, what went wrong, the shots and how to take one. */
interface BenchPage { ready: boolean; error: string | null; piece: string; builds: number; views: BenchView[]; show(i: number): Promise<void> }

declare global {
  interface Window { bench?: BenchPage }
}

const FOV = 50; // degrees, as tools/shot.mjs's default
const GROUND_RADIUS = 25; // m of grass round the piece: past it is the sky's fog
const SEED = 2155; // the bench's streams: the same piece looks the same on every build

const query = new URLSearchParams(location.search);
const pieceName = query.get('piece') ?? 'henHouse';
const poseName = query.get('pose');
const hour = Number(query.get('time') ?? 13);
const weather = query.get('weather') ?? 'sunny';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.05, 2000);
camera.position.set(4, 2, 4);
const controls = new OrbitControls(camera, renderer.domElement);
const sky = new Sky(scene, renderer, { ...SKY_PARAMS });

const ground = new THREE.Mesh(new THREE.CircleGeometry(GROUND_RADIUS, 64).rotateX(-Math.PI / 2), grassMaterial(GROUND_RADIUS * 2));
ground.receiveShadow = true;
scene.add(ground);

const page: BenchPage = { ready: false, error: null, piece: pieceName, builds: 0, views: [], show };
window.bench = page;

/** The game's light for the hour and weather: the weather's sky turned by the time of day, with the far fog thinned as the farm thins it. */
function light(centre: THREE.Vector3, size: number): void {
  if (!isWeatherKind(weather)) throw new Error(`no weather "${weather}": try ${Object.keys(WEATHER_KINDS).join(', ')}`);
  const look = skyAt(WEATHER_KINDS[weather].sky, sunAt(hour));
  Object.assign(sky.params, look, { fogDensity: farFog(look.fogDensity, DEFAULT_GRAPHICS_PARAMS.viewDistance) });
  sky.graphics = { shadowSize: Math.max(12, size * 2.5), shadowAhead: 0, viewDistance: DEFAULT_GRAPHICS_PARAMS.viewDistance }; // a tight window: crisp shadows on one piece
  sky.update(0, centre, camera);
  sky.buildEnvironment();
}

/** Every drawn mesh's world box, leaving out what is hidden and the invisible boxes the player looks at to use a thing. */
function meshBoxes(root: THREE.Object3D): MeshBox[] {
  const boxes: MeshBox[] = [];
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    if (o instanceof THREE.Mesh) {
      const materials: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
      if (materials.some((m) => m.visible)) {
        if (o instanceof THREE.InstancedMesh) o.computeBoundingBox();
        else if (o instanceof THREE.SkinnedMesh) o.computeBoundingBox(); // as she is posed
        else o.geometry.computeBoundingBox();
        const own = o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh ? o.boundingBox : o.geometry.boundingBox;
        if (own) {
          const b = own.clone().applyMatrix4(o.matrixWorld);
          const index = o.geometry.index;
          const tris = (index ? index.count : o.geometry.attributes.position.count) / 3;
          boxes.push({ min: b.min.toArray(), max: b.max.toArray(), centre: b.getCenter(new THREE.Vector3()).toArray(), tris: tris * (o instanceof THREE.InstancedMesh ? o.count : 1) });
        }
      }
    }
    o.children.forEach(walk);
  };
  walk(root);
  return boxes;
}

let model: THREE.Object3D | null = null;
let companion: CharacterModel | null = null; // the girls' model, for a person
/** What went wrong with the last build, shown over the page. */
const note = document.createElement('pre');
note.style.cssText = 'position:fixed;top:8px;left:8px;margin:0;padding:8px;background:#000c;color:#fff;font:14px monospace;white-space:pre-wrap';

/** Builds the piece afresh with the lookup it is given (a new one after an edit), poses it and lights it; the camera stays where it is. */
function build(find: typeof findPiece, pose: typeof posePiece): void {
  try {
    const found = find(pieceName);
    if (!found) throw new Error(`no piece "${pieceName}". The bench takes ${benchNames().length} names: the shared list's (debug/benchPieces.ts), a kit piece's or a vehicle's id`);
    if (!Number.isFinite(hour)) throw new Error(`?time= is an hour, such as 13 or 19.5, not "${query.get('time')}"`);
    const kit: BenchKit = {
      trace: (b) => b, random: stream(SEED, 'benchPiece'), wear: stream(SEED, 'benchWear'), seeded: (n) => stream(n, 'benchSeeded'), layout: LAYOUT, heightAt: () => 0, companion,
    };
    const made = found.build(kit);
    if (poseName) pose(made, found, poseName);
    if (model) scene.remove(model);
    model = made;
    scene.add(made);
    // A piece that stands at its spot on the farm (the barn's rail, her farmhouse) is brought to the middle of the grass.
    made.updateMatrixWorld(true);
    const at = new THREE.Box3().setFromObject(made).getCenter(new THREE.Vector3());
    made.position.x -= at.x;
    made.position.z -= at.z;
    made.updateMatrixWorld(true);
    page.views = benchViews(meshBoxes(made), FOV, innerWidth / innerHeight);
    const box = new THREE.Box3().setFromObject(made);
    const centre = box.getCenter(new THREE.Vector3());
    light(centre, box.getSize(new THREE.Vector3()).length());
    if (!page.builds) void show(page.views.length - 1); // opened by hand, it starts at the close-up
    page.builds += 1;
    page.error = null;
    page.ready = true;
    note.remove(); // an edit that mended a failed build clears its message
  } catch (e) {
    page.error = e instanceof Error ? e.message : String(e);
    note.textContent = page.error;
    document.body.append(note);
  }
}

/** Stands the camera at shot `i` and resolves once a frame from there has been drawn. */
function show(i: number): Promise<void> {
  const v = page.views[i];
  if (!v) return Promise.reject(new Error(`no shot ${i}: there are ${page.views.length}`));
  camera.position.set(...v.eye);
  controls.target.set(...v.look);
  controls.update();
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

const isLookup = (m: unknown): m is { findPiece: typeof findPiece, posePiece: typeof posePiece } =>
  typeof m === 'object' && m !== null && 'findPiece' in m && typeof m.findPiece === 'function' && 'posePiece' in m && typeof m.posePiece === 'function';

/** The girls' model, if the piece is a person. */
async function loadModel(): Promise<void> {
  let person = false;
  try {
    person = findPiece(pieceName)?.from === 'figure';
  } catch {
    // a kind the piece has not got: `build` says so on the page
  }
  if (person) companion = await new GLTFLoader().loadAsync('/models/companion.glb');
}
loadModel().then(() => build(findPiece, posePiece)).catch((e: unknown) => (page.error = String(e)));
// An edit to the piece's source reaches here through the lookup and the list, and the piece is built again in place, without a reload.
if (import.meta.hot) import.meta.hot.accept('./benchLookup.ts', (next) => isLookup(next) && build(next.findPiece, next.posePiece));
