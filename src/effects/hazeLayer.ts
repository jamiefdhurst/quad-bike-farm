import * as THREE from 'three';

// The look of the yard's haze (world/haze.js decides how thick): a dozen big soft blobs hung low over the yard, drifting slowly
// with the wind. Sprites rather than points, since point sprites are capped in size and these are metres across.

const COUNT = 14;

function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  // A new canvas always gives a 2D context; JavaScript threw on a missing one at the next line, and this throws the same, naming it.
  if (!g) throw new TypeError('no 2D canvas for the haze');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** One drifting blob: its sprite, its place round the middle and its height, and how it wanders. */
interface Blob { sprite: THREE.Sprite & { material: THREE.SpriteMaterial }; a: number; r: number; y: number; phase: number; speed: number }

/** How a haze looks: blob size and height [min, spread], how far each wanders, how many, and its stretch along x and z. */
export interface HazeLook { size?: [number, number]; height?: [number, number]; wander?: number; count?: number; spread?: [number, number] }

export class HazeLayer {
  declare wander: number;
  declare spread: [number, number];
  declare yard: { x: number, z: number };
  declare radius: number;
  declare time: number;
  declare blobs: Blob[];

  // `look` reshapes it: blob size [min, spread], height above the ground [min, spread], how far each wanders (the barn's is small and low-roofed),
  // how many there are and how far the place stretches along x and z (the mist lies in a long hollow).
  constructor(scene: THREE.Object3D, yard: { x: number, z: number }, radius: number, random: () => number = Math.random, look: HazeLook = {}) {
    const { size = [9, 8], height = [1, 2.2], wander = 5, count = COUNT, spread = [1, 1] } = look;
    this.wander = wander;
    this.spread = spread;
    this.yard = yard;
    this.radius = radius;
    this.time = 0;
    const map = blobTexture();
    this.blobs = [];
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xaeb9c8, transparent: true, opacity: 0, depthWrite: false }));
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * radius;
      sprite.scale.setScalar(size[0] + random() * size[1]);
      sprite.renderOrder = 1;
      sprite.visible = false;
      scene.add(sprite);
      this.blobs.push({ sprite, a, r, y: height[0] + random() * height[1], phase: random() * 6.28, speed: 0.6 + random() * 0.8 });
    }
  }

  /** `level` 0..1 and the smoke's drift in m/s; `ground(x, z)` is the terrain height. */
  update(dt: number, level: number, windX: number, windZ: number, ground: (x: number, z: number) => number, maxOpacity = 0.24): void {
    this.time += dt;
    const on = level > 0.02;
    for (const b of this.blobs) {
      b.sprite.visible = on;
      if (!on) continue;
      // Each blob wanders slowly round its place, and the whole lot creeps downwind and back.
      const t = this.time * 0.05 * b.speed + b.phase;
      const x = this.yard.x + Math.cos(b.a) * b.r * this.spread[0] + Math.sin(t) * this.wander + windX * 6 * Math.sin(this.time * 0.02 + b.phase);
      const z = this.yard.z + Math.sin(b.a) * b.r * this.spread[1] + Math.cos(t * 0.8) * this.wander + windZ * 6 * Math.sin(this.time * 0.02 + b.phase);
      b.sprite.position.set(x, ground(x, z) + b.y, z);
      b.sprite.material.opacity = Math.min(1, level) * maxOpacity * (0.75 + 0.25 * Math.sin(t * 2));
    }
  }
}
