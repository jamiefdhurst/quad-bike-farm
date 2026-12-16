import * as THREE from 'three';
import { mirrorLift } from '../effects/mirrorLift.ts';

// Working mirrors (#61, was TODO 166). A glass is any mesh a vehicle's model names 'mirrorGlass' (its face looking back, along -Z).
// While you drive that vehicle, and look forward, a camera at each glass renders the world behind it, one mirror a pass, into a small
// texture laid over the glass. Every other vehicle keeps its dull static glass.

export const DEFAULT_MIRROR_PARAMS = {
  enabled: 1, // 1 draws the mirrors, 0 leaves the glass dull
  size: 160, // pixels across a glass's picture; the height follows the glass's shape
  every: 2, // at least this many frames between pictures (one mirror a time, in turn), however much of `budgetMs` is saved up
  range: 120, // how far behind a mirror sees, in metres
  sideFov: 42, // degrees, top to bottom, of a door or wing mirror's picture
  interiorFov: 34, // and of the rear-view mirror's
  sideYaw: 9, // degrees a door or wing mirror looks outwards of straight back
  lookAngle: 75, // the mirrors are drawn only while you look within this many degrees of straight ahead
  drawDistance: 90, // metres: a thing whose nearest point is further from the mirror than this is left out of its picture (#1820)
  minPixels: 1.5, // a thing that would span under this many pixels (as a radius) in a picture is left out of it
  cutEvery: 6, // pictures between working out again what the mirrors leave out
  stillEvery: 8, // a mirror is drawn on every this-many'th frame while the vehicle and everything near it stand still
  stillNear: 40, // metres round the vehicle in which anything moving (a girl, a vehicle, the lane's traffic) keeps the mirrors at `every`
  budgetMs: 0.4, // ms a frame the pictures take on average (#1811): a quick machine draws one every `every` frames, a slow one less often; 0 no limit
};

export const MIRROR_PARAM_RANGES = {
  enabled: [0, 1, 1],
  size: [64, 384, 16],
  every: [1, 8, 1],
  range: [30, 300, 10],
  sideFov: [20, 80, 1],
  interiorFov: [15, 70, 1],
  sideYaw: [0, 25, 1],
  lookAngle: [30, 120, 5],
  drawDistance: [20, 300, 5],
  minPixels: [0, 8, 0.5],
  cutEvery: [1, 30, 1],
  stillEvery: [1, 30, 1],
  stillNear: [0, 120, 5],
  budgetMs: [0, 4, 0.05],
};

/** The mirrors' tuning. */
export type MirrorParams = typeof DEFAULT_MIRROR_PARAMS;

/** A point or direction on the ground's plane (x, z). */
interface Flat { x: number; z: number }

/** The picture's size in pixels for a glass `w` by `h` metres, `size` across: kept in a sensible shape so a tall thin glass isn't huge. */
export function mirrorPictureSize(w: number, h: number, size: number): [number, number] {
  const width = Math.max(16, Math.round(size));
  const height = Math.max(16, Math.min(width * 2, Math.round((width * h) / Math.max(w, 1e-6))));
  return [width, height];
}

/** A glass near the middle of the vehicle is the rear-view mirror; otherwise a door or wing mirror on the side `x` is on (+1 is +X). */
export function mirrorKind(localX: number): { kind: 'interior' | 'side'; side: number } {
  if (Math.abs(localX) < 0.2) return { kind: 'interior', side: 0 };
  return { kind: 'side', side: localX > 0 ? 1 : -1 };
}

/** How far a mirror looks round from straight back, in radians (about Y; positive turns the view from -Z towards -X). */
export function mirrorYaw(kind: string, side: number, p: Pick<MirrorParams, 'sideYaw'> = DEFAULT_MIRROR_PARAMS): number {
  return kind === 'side' ? -side * THREE.MathUtils.degToRad(p.sideYaw) : 0;
}

/** True while the view (x, z) is within `maxDeg` of straight ahead (x, z) of the vehicle: you can't see a mirror from behind your head. */
export function lookingForward(view: Flat, ahead: Flat, maxDeg: number): boolean {
  const vl = Math.hypot(view.x, view.z);
  const al = Math.hypot(ahead.x, ahead.z);
  if (vl < 1e-6 || al < 1e-6) return false;
  const cos = (view.x * ahead.x + view.z * ahead.z) / (vl * al);
  return cos >= Math.cos(THREE.MathUtils.degToRad(maxDeg));
}

/** Whether a point in the vehicle's own frame is inside its footprint (someone sat in it), `half` its half width and length in metres. */
export function insideFootprint(local: Flat, half: Flat): boolean {
  return Math.abs(local.x) <= half.x && Math.abs(local.z) <= half.z;
}

/**
 * What a mirror of `model` leaves out of its picture: the vehicle itself, anyone of `people` (each with a `root`) sat in it, and anyone further
 * than `far` metres from it (#1811): the cut keeps the girls whatever their distance, as their skins' bounds don't follow them.
 */
export function mirrorHidden(model: THREE.Object3D, people: readonly { root: THREE.Object3D }[], far = Infinity): THREE.Object3D[] {
  const hidden = [model];
  const at = model.getWorldPosition(new THREE.Vector3());
  for (const c of people) {
    const w = c.root.getWorldPosition(new THREE.Vector3());
    if (w.distanceTo(at) > far || insideFootprint(model.worldToLocal(w), { x: 1.3, z: 2.6 })) hidden.push(c.root);
  }
  return hidden;
}

/** The most a picture's budget saves up, in frames of it: after a still spell the pictures go back to their pace, not a burst (#1811). */
export const BUDGET_SAVED = 4;

/**
 * When the mirrors are drawn, and which (#1811): one picture at a time, the mirrors in turn, at least `every` frames apart, and only while the time
 * saved up from `budgetMs` a frame is in hand, each picture paying what it took. So the pictures cost `budgetMs` a frame on average on any machine:
 * a quick one draws them every `every` frames, a slow one as often as it can afford. Pure: the caller times the picture.
 */
export class MirrorPace {
  since: number;
  turn: number;
  saved: number;

  constructor() {
    this.since = Infinity; // frames since the last picture
    this.turn = 0; // the next mirror's
    this.saved = 0; // ms in hand
  }

  /** Called once a frame the mirrors could be drawn: which of `count` to draw now, or null for none. */
  next(count: number, every: number, budgetMs: number): number | null {
    this.since++;
    if (budgetMs > 0) this.saved = Math.min(this.saved + budgetMs, budgetMs * BUDGET_SAVED);
    if (count <= 0 || this.since < every || (budgetMs > 0 && this.saved <= 0)) return null;
    this.since = 0;
    const turn = this.turn % count;
    this.turn = turn + 1;
    return turn;
  }

  /** Draws a picture with `draw` and pays what it took. */
  timed(budgetMs: number, draw: () => void): void {
    const t0 = performance.now();
    draw();
    this.spent(performance.now() - t0, budgetMs);
  }

  /** A picture took `ms`, owed from the time saved up: never more than a few frames' worth, so one slow picture (a clean-up in it) doesn't stop them for long. */
  spent(ms: number, budgetMs = 0): void {
    this.saved -= ms;
    if (budgetMs > 0) this.saved = Math.max(this.saved, -budgetMs * BUDGET_SAVED * 2);
  }
}

/** Pixels to a radian of a picture `height` pixels tall seen through `fov` degrees, top to bottom. */
export function picturePixelsPerRadian(fov: number, height: number): number {
  return height / 2 / Math.tan((fov * Math.PI) / 360);
}

/**
 * Whether a mirror's picture leaves out a thing `radius` metres round whose middle is `distance` metres from the mirror (#1820): beyond the
 * draw distance, or spanning under `minPixels` pixels (as a radius) at `ppr` pixels a radian. 0 for either switches that cut off.
 */
export function leftOutOfMirror(radius: number, distance: number, ppr: number, p: Pick<MirrorParams, 'drawDistance' | 'minPixels'> = DEFAULT_MIRROR_PARAMS): boolean {
  if (p.drawDistance > 0 && distance - radius > p.drawDistance) return true;
  return p.minPixels > 0 && distance > radius && (radius / distance) * ppr < p.minPixels;
}

/** Where a thing was, and the frame it was last added. */
interface Was { x: number; y: number; z: number; tick: number }

/**
 * Whether anything near the vehicle moved since the last frame (#1820): each frame `begin`, `add` every thing that could move in a mirror
 * (the vehicle itself, a point ahead of it so a turn counts, the girls, other vehicles, the lane's traffic), then `end`. Something that
 * moved more than `eps` metres, came into the list or left it counts. Keyed by the thing itself; the positions are kept, not made a frame.
 */
export class Stillness {
  was: Map<unknown, Was>;
  tick: number;
  moved: boolean;

  constructor() {
    this.was = new Map(); // key -> { x, y, z, tick }
    this.tick = 0;
    this.moved = false;
  }

  begin(): void {
    this.tick++;
    this.moved = false;
  }

  add(key: unknown, x: number, y: number, z: number, eps = 0.01): void {
    const w = this.was.get(key);
    if (!w) {
      this.was.set(key, { x, y, z, tick: this.tick });
      this.moved = true;
      return;
    }
    if (Math.abs(w.x - x) > eps || Math.abs(w.y - y) > eps || Math.abs(w.z - z) > eps) {
      this.moved = true;
      w.x = x;
      w.y = y;
      w.z = z;
    }
    w.tick = this.tick;
  }

  /** True if anything moved, came or went this frame. */
  end(): boolean {
    for (const [key, w] of this.was) {
      if (w.tick === this.tick) continue;
      this.was.delete(key);
      this.moved = true;
    }
    return this.moved;
  }
}

/**
 * A target for a mirror's picture that three.js draws into with the screen's settings (#1784). three keeps one program state a material, and
 * into an ordinary target it draws with no tone mapping and in linear colour: so every material in a mirror's view changed program on the way
 * in and again on the way out, working its parameters out each time (113 materials a frame sat in the car at the spawn, 20 MB a second).
 * Marked as an XR target, three draws into it with the renderer's tone mapping and its texture's colour space, sRGB like the screen's; in
 * three 0.186 nothing else in WebGLRenderer reads the mark outside an XR session. Stored as plain RGBA8, so the GPU doesn't encode it again.
 */
export function pictureTarget(width: number, height: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  Reflect.set(target, 'isXRRenderTarget', true); // (three's types give a render target no such mark: it is the XR one's)
  return target;
}

/** The counts `renderer.info` keeps of a frame's drawing. */
interface RenderCounts { calls: number; triangles: number; points: number; lines: number }
/** What `keepCounts` reads and sets of `renderer.info`. */
interface InfoLike { autoReset: boolean; render: RenderCounts }

/**
 * What `renderer.info` says of the frame drawn last, kept across a picture (#1811); null when it adds up across renders anyway. Not `frame`: three
 * uploads each geometry, instance matrix and skeleton once a frame by it, so put back it would skip them on the next frame for all the picture drew.
 */
const _counts: RenderCounts = { calls: 0, triangles: 0, points: 0, lines: 0 };
export function keepCounts(info: InfoLike | null | undefined): RenderCounts | null {
  if (!info?.autoReset) return null;
  _counts.calls = info.render.calls;
  _counts.triangles = info.render.triangles;
  _counts.points = info.render.points;
  _counts.lines = info.render.lines;
  info.autoReset = false;
  return _counts;
}

/** Puts back what `keepCounts` kept. */
export function putCountsBack(info: InfoLike, counts: RenderCounts | null): void {
  if (!counts) return;
  info.render.calls = counts.calls;
  info.render.triangles = counts.triangles;
  info.render.points = counts.points;
  info.render.lines = counts.lines;
  info.autoReset = true;
}

const _pos = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();
const _at = new THREE.Vector3();
const _thing = new THREE.Vector3();

/** A mirror's glass and its picture. */
interface Glass {
  glass: THREE.Mesh;
  plane: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  kind: 'interior' | 'side';
  side: number;
  w: number;
  h: number;
  target: THREE.WebGLRenderTarget | null;
  drawn: boolean;
}

export class MirrorView {
  model: THREE.Object3D;
  params: MirrorParams;
  glasses: Glass[];
  live: boolean;
  camera: THREE.PerspectiveCamera;
  cutOut: THREE.Object3D[];
  cutWas: boolean[];
  pictures: number;
  stillness: Stillness;

  /** `model` is the vehicle's model; its meshes named 'mirrorGlass' each get a live picture over their back face. */
  constructor(model: THREE.Object3D, params: MirrorParams = { ...DEFAULT_MIRROR_PARAMS }) {
    this.model = model;
    this.params = params;
    this.glasses = [];
    this.live = false;
    model.updateWorldMatrix(true, true);
    const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
    model.traverse((o) => {
      if (o.name !== 'mirrorGlass' || !(o instanceof THREE.Mesh)) return;
      _box.setFromObject(o).applyMatrix4(inverse);
      const { kind, side } = mirrorKind((_box.min.x + _box.max.x) / 2);
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      if (!b) throw new TypeError('MirrorView: a glass whose bounds would not compute');
      const w = b.max.x - b.min.x;
      const h = b.max.y - b.min.y;
      // The picture is a plane just behind the glass's back face, on the glass mesh itself so it follows a swinging door. Turned to face
      // back, its u runs the way the camera looking back sees it, which is a mirror's picture: what is on your left behind you is on its left.
      const geo = new THREE.PlaneGeometry(w * 0.94, h * 0.9).rotateY(Math.PI);
      // The picture is drawn already tone-mapped and in sRGB, as the screen is (see `pictureTarget`), so the glass reads it back to linear
      // (three's inline sRGB decode, which it otherwise keeps for video) and doesn't tone-map it a second time.
      const mat = new THREE.MeshBasicMaterial({ color: 0xdfe6e6, toneMapped: false });
      mat.defines = { DECODE_VIDEO_TEXTURE: '' };
      const plane = new THREE.Mesh(geo, mat);
      plane.name = 'mirrorPicture';
      plane.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.min.z - 0.0008);
      plane.visible = false;
      o.add(plane);
      this.glasses.push({ glass: o, plane, mat, kind, side, w, h, target: null, drawn: false });
    });
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.25, params.range);
    this.cutOut = []; // what every picture leaves out, as the last `cut` found it
    this.cutWas = []; // and whether each was visible before a picture hid it
    this.pictures = 0; // pictures drawn, for `cutEvery`
    this.stillness = new Stillness();
  }

  /**
   * Works out what the pictures leave out (#1820): every drawn thing in `scene` too far from `from` (a world point at the mirrors) or too small
   * to see in them. The girls (skinned) and anything three never culls are kept. `ppr` is the pictures' sharpest pixels a radian, so nothing
   * a mirror could show is cut. Done every `cutEvery` pictures, not each, as the scene is walked whole.
   */
  cut(scene: THREE.Object3D, from: THREE.Vector3, ppr: number): void {
    const out = this.cutOut;
    out.length = 0;
    const p = this.params;
    if (!(p.drawDistance > 0) && !(p.minPixels > 0)) return;
    const layers = this.camera.layers;
    scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) || o instanceof THREE.SkinnedMesh) return;
      if (!o.frustumCulled || o.name === 'mirrorPicture') return;
      if (!o.layers.test(layers)) return;
      const s = o instanceof THREE.InstancedMesh ? o.boundingSphere : o.geometry?.boundingSphere;
      if (!s) return;
      _sphere.copy(s).applyMatrix4(o.matrixWorld);
      if (leftOutOfMirror(_sphere.radius, _sphere.center.distanceTo(from), ppr, p)) out.push(o);
    });
  }

  /**
   * Whether this vehicle or anything near it moved since the last frame (#1820): while all of it stands still the pictures are drawn less
   * often (`stillEvery`), and as soon as anything moves they are back to `every`, so a mirror never stands still while what it shows moves.
   * `ahead` is the vehicle's forward, so turning on the spot counts; `visit(add)` calls `add` with each other thing that could move (a root).
   */
  moving(ahead: THREE.Vector3, visit: (add: (o: THREE.Object3D | null | undefined) => void) => void): boolean {
    const s = this.stillness;
    const near = this.params.stillNear;
    const at = this.model.getWorldPosition(_at);
    s.begin();
    s.add(this.model, at.x, at.y, at.z);
    s.add(this, at.x + ahead.x * 4, at.y + ahead.y * 4, at.z + ahead.z * 4);
    visit((o) => {
      if (!o || o === this.model) return;
      const w = o.getWorldPosition(_thing);
      if (w.distanceToSquared(at) <= near * near) s.add(o, w.x, w.y, w.z);
    });
    return s.end();
  }

  /** The sharpest pixels a radian of any of this vehicle's pictures. */
  pixelsPerRadian(): number {
    const p = this.params;
    let best = 0;
    for (const g of this.glasses) {
      const [, ph] = mirrorPictureSize(g.w, g.h, p.size);
      best = Math.max(best, picturePixelsPerRadian(g.kind === 'interior' ? p.interiorFov : p.sideFov, ph));
    }
    return best;
  }

  get count(): number {
    return this.glasses.length;
  }

  /** Shows the pictures (while you drive this vehicle and look ahead) or the dull glass again. */
  setLive(on: boolean): void {
    this.live = on;
    for (const g of this.glasses) g.plane.visible = on && g.drawn;
  }

  /** Draws the `index`th mirror's view. `hidden` are objects left out of the picture (the vehicle's own model and anyone sat in it). */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, index: number, hidden: THREE.Object3D[]): void {
    const g = this.glasses[index];
    if (!g) return;
    const p = this.params;
    const [pw, ph] = mirrorPictureSize(g.w, g.h, p.size);
    if (!g.target || g.target.width !== pw || g.target.height !== ph) {
      g.target?.dispose();
      g.target = pictureTarget(pw, ph);
      g.mat.map = g.target.texture;
      g.mat.needsUpdate = true;
    }
    const cam = this.camera;
    cam.aspect = pw / ph;
    cam.fov = g.kind === 'interior' ? p.interiorFov : p.sideFov;
    cam.far = p.range;
    cam.updateProjectionMatrix();
    // At the glass, looking back along the vehicle (its -Z), turned outwards a little for a door or wing mirror.
    g.plane.getWorldPosition(_pos);
    this.model.getWorldQuaternion(_q);
    _qYaw.setFromAxisAngle(_up, mirrorYaw(g.kind, g.side, p));
    cam.quaternion.copy(_q).multiply(_qYaw);
    cam.position.copy(_pos);
    cam.updateMatrixWorld(true);
    if (this.pictures++ % Math.max(1, Math.round(p.cutEvery)) === 0) this.cut(scene, _pos, this.pixelsPerRadian());

    const cut = this.cutOut;
    const cutWas = this.cutWas;
    cutWas.length = cut.length;
    for (let i = 0; i < cut.length; i++) {
      cutWas[i] = cut[i].visible;
      cut[i].visible = false;
    }
    const was = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    g.plane.visible = false; // never looks at its own picture
    const previous = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // the sun's shadows as the last full frame drew them
    // The scene's matrices as the frame's own drawing left them (#1811): a picture is drawn after it, and working every matrix in the scene out
    // again was about half of a picture's time. The frame's counts in `renderer.info` are kept, so `perf` and the panel read the frame's, not a picture's.
    const matrices = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    const info = renderer.info;
    const counts = keepCounts(info);
    renderer.setRenderTarget(g.target);
    mirrorLift.value = 1; // the smoke, dust and spray lifted as the old picture lifted them
    renderer.render(scene, cam);
    mirrorLift.value = 0;
    renderer.setRenderTarget(previous);
    putCountsBack(info, counts);
    scene.matrixWorldAutoUpdate = matrices;
    renderer.shadowMap.autoUpdate = shadows;
    hidden.forEach((o, i) => (o.visible = was[i]));
    for (let i = 0; i < cut.length; i++) cut[i].visible = cutWas[i];
    g.drawn = true;
    g.plane.visible = this.live;
  }

  dispose(): void {
    for (const g of this.glasses) {
      g.target?.dispose();
      g.mat.dispose();
      g.plane.geometry.dispose();
      g.plane.removeFromParent();
    }
    this.glasses.length = 0;
    this.cutOut.length = 0;
  }
}
