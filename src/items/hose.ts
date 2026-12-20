import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import type { ItemWorld } from './itemShapes.ts';

// A hosepipe on a reel by the petrol tank, for washing the mud off the quads.
// Pick up the spray gun and the hose trails back to the reel; it only reaches
// so far. Holding E at a quad sprays it (the game does the washing).

export const DEFAULT_HOSE_PARAMS = {
  reach: 25, // metres of hose from the reel: enough to reach the yard
  washRange: 3.5, // metres; closer than this to a quad, the spray reaches it
  jetSpeed: 9, // m/s out of the nozzle
  jetRate: 260, // drops per second
};

/** The hose's tunings. */
export type HoseParams = typeof DEFAULT_HOSE_PARAMS;

export const HOSE_PARAM_RANGES = {
  reach: [3, 60, 0.5],
  washRange: [1, 10, 0.1],
  jetSpeed: [1, 25, 0.5],
  jetRate: [10, 800, 10],
};

const DROPS = 500;
const GRAVITY = 9.81;
const SAG_POINTS = 14;
const HOSE_RADIUS = 0.0125; // metres: a 3/4 inch garden hose

function buildReel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hoseReel';
  const green = new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.4, metalness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.35, metalness: 0.8 });
  // A post with a tap, and a wall-style reel on a frame.
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.9 }));
  post.position.y = 0.55;
  g.add(post);
  const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 10), brass);
  tap.rotation.x = Math.PI / 2;
  tap.position.set(0, 0.95, 0.1);
  g.add(tap);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), brass);
  handle.position.set(0, 1.0, 0.12);
  g.add(handle);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.04), steel);
    leg.position.set(side * 0.16, 0.3, 0.25);
    g.add(leg);
  }
  const drum = new THREE.Group();
  drum.position.set(0, 0.55, 0.25);
  drum.rotation.z = Math.PI / 2;
  g.add(drum);
  drum.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 16), steel));
  // Coils of hose on the drum.
  for (let i = 0; i < 5; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16 + (i % 2) * 0.025, 0.022, 8, 24), green);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = -0.11 + i * 0.055;
    drum.add(coil);
  }
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 20), green);
    rim.position.y = side * 0.16;
    drum.add(rim);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** A part of the gun by its name: buildGun always makes them. */
function gunPart(gun: THREE.Object3D, name: string): THREE.Object3D {
  const o = gun.getObjectByName(name);
  if (!o) throw new TypeError(`the hose's gun has no ${name}`);
  return o;
}

function buildGun(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hoseGun';
  const body = new THREE.MeshStandardMaterial({ color: 0xe0a020, roughness: 0.45 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.7 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.2, 10), body);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.1;
  g.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.04), black);
  grip.position.set(0, -0.06, 0.0);
  grip.rotation.x = -0.25;
  g.add(grip);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.012), black);
  trigger.position.set(0, -0.04, -0.035);
  g.add(trigger);
  const tip = new THREE.Object3D();
  tip.name = 'nozzle';
  tip.position.z = -0.21;
  g.add(tip);
  // Where the hose goes in: the foot of the grip, the end away from the nozzle (#1199: it was drawn into the nozzle's end).
  const inlet = new THREE.Object3D();
  inlet.name = 'inlet';
  inlet.position.set(0, -0.12, 0.03);
  g.add(inlet);
  return g;
}

/** A soft round drop. */
function dropTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the hose\'s drops have no 2D canvas');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(16, 16, 15, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

/** Where the hose is: its own reel on a stand, or (`onWall`) the reel on the barn's wall. */
interface HoseOptions {
  scene: THREE.Object3D;
  world: ItemWorld;
  position: { x: number, z: number, onWall?: boolean };
  yaw?: number;
  params?: HoseParams;
  random: () => number; // how the spray's drops spread
}

export class Hose {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare params: HoseParams;
  declare reel: THREE.Group;
  declare outlet: THREE.Vector3;
  declare proxy: THREE.Mesh;
  declare gun: THREE.Group;
  declare nozzle: THREE.Object3D;
  declare inlet: THREE.Object3D;
  declare held: boolean;
  declare spraying: boolean;
  declare linePoints: Float32Array;
  declare line: THREE.Mesh;
  declare pos: Float32Array;
  declare vel: Float32Array;
  declare life: Float32Array;
  declare next: number;
  declare toSpawn: number;
  declare drops: THREE.Points;
  declare tmp: THREE.Vector3;
  declare dir: THREE.Vector3;
  declare hand: THREE.Vector3;
  declare random: () => number;

  constructor({ scene, world, position, yaw = 0, params = { ...DEFAULT_HOSE_PARAMS }, random }: HoseOptions) {
    this.scene = scene;
    this.random = random;
    this.world = world;
    this.params = params;
    // A reel of its own on a stand, or (`position.onWall`) the reel the barn's wall already carries (world/yardKit.ts), so only the place to pick it up is here.
    const onWall = !!position.onWall;
    this.reel = onWall ? Object.assign(new THREE.Group(), { name: 'hoseReel' }) : buildReel();
    this.reel.position.set(position.x, world.heightAt(position.x, position.z), position.z);
    this.reel.rotation.y = yaw;
    scene.add(this.reel);
    // Where the hose leaves the drum: the stand's outlet, or the wall reel's drum at 1.15 m, a quarter of a metre back towards the wall.
    this.outlet = (onWall ? new THREE.Vector3(0, 1.15, -0.25) : new THREE.Vector3(0, 0.55, 0.42)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(this.reel.position);

    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.set(0, onWall ? 0.9 : 0.6, onWall ? -0.15 : 0.15);
    this.reel.add(this.proxy);

    this.gun = buildGun();
    this.nozzle = gunPart(this.gun, 'nozzle');
    this.inlet = gunPart(this.gun, 'inlet');
    this.held = false;
    this.spraying = false;

    // The hose itself, sagging from the reel to your hand.
    this.linePoints = new Float32Array(SAG_POINTS * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePoints, 3).setUsage(THREE.DynamicDrawUsage));
    // Drawn as a tube the hose's own thickness (a 3/4 inch garden hose, about 2.5 cm across), rebuilt along the curve each frame it is held: a line is one pixel wide.
    this.line = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.6 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);

    // The jet: drops flying out of the nozzle under gravity.
    this.pos = new Float32Array(DROPS * 3);
    this.vel = new Float32Array(DROPS * 3);
    this.life = new Float32Array(DROPS);
    this.next = 0;
    this.toSpawn = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.drops = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: 0xd8ecff, size: 0.028, map: dropTexture(), alphaTest: 0.3, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.drops.frustumCulled = false;
    scene.add(this.drops);

    this.tmp = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.hand = new THREE.Vector3();
  }

  /** In your right hand, in front of the camera. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    camera.add(this.gun);
    holdInView(this.gun, 'hoseGun'); // its grip just out of shot, the nozzle in view (heldView.ts)
    this.line.visible = true;
  }

  /** Back on the reel. */
  putBack(): void {
    this.held = false;
    this.spraying = false;
    this.gun.removeFromParent();
    this.line.visible = false;
  }

  /** How far your hand is from the reel. */
  distanceFrom(position: { x: number, z: number }): number {
    return Math.hypot(position.x - this.outlet.x, position.z - this.outlet.z);
  }

  update(dt: number): void {
    if (this.held) {
      this.inlet.getWorldPosition(this.hand);
      // A sagging curve from the reel to your hand, lying on the ground in the middle.
      const a = this.outlet;
      const b = this.hand;
      for (let i = 0; i < SAG_POINTS; i++) {
        const t = i / (SAG_POINTS - 1);
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const ground = this.world.heightAt(x, z) + 0.03;
        const straight = a.y + (b.y - a.y) * t;
        const sag = Math.sin(Math.PI * t) * Math.max(0.3, Math.hypot(b.x - a.x, b.z - a.z) * 0.4);
        this.linePoints.set([x, Math.max(ground, straight - sag), z], i * 3);
      }
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < SAG_POINTS; i++) pts.push(new THREE.Vector3(this.linePoints[i * 3], this.linePoints[i * 3 + 1], this.linePoints[i * 3 + 2]));
      this.line.geometry.dispose();
      this.line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SAG_POINTS * 2, HOSE_RADIUS, 6, false);
    }

    // Spray: drops out of the nozzle, a little spread, falling.
    if (this.held && this.spraying) {
      this.nozzle.getWorldPosition(this.hand);
      this.nozzle.getWorldDirection(this.dir).negate();
      this.toSpawn += this.params.jetRate * dt;
      while (this.toSpawn >= 1) {
        this.toSpawn--;
        const i = this.next;
        this.next = (this.next + 1) % DROPS;
        const s = this.params.jetSpeed * (0.85 + this.random() * 0.3);
        this.pos.set([this.hand.x, this.hand.y, this.hand.z], i * 3);
        this.vel.set(
          [
            this.dir.x * s + (this.random() - 0.5) * 0.8,
            this.dir.y * s + (this.random() - 0.5) * 0.8,
            this.dir.z * s + (this.random() - 0.5) * 0.8,
          ],
          i * 3,
        );
        this.life[i] = 0.5 + this.random() * 0.3;
      }
    }
    for (let i = 0; i < DROPS; i++) {
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -1000;
        continue;
      }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.pos[i * 3 + 1] < this.world.heightAt(this.pos[i * 3], this.pos[i * 3 + 2])) this.life[i] = 0;
    }
    this.drops.geometry.attributes.position.needsUpdate = true;
  }
}
