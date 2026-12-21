import * as THREE from 'three';
import { MIRROR_LIFT_FRAGMENT, MIRROR_LIFT_PARS, mirrorLift } from './mirrorLift.ts';

// The puff kit (#1896): one pool of soft particles that rise, spread, fade and take a colour, kept off the ground by the drawn ground's height
// (#1782), so the next thing that smokes, steams or throws up dust is a few lines of settings and not a copy of the last. The exhaust smoke
// (exhaustSmoke.ts, and through it the radiator's steam, the hot engine's, the bonfire's, the hut's chimney and a breath on a cold day) and the
// dust cloud (dustCloud.ts) are pools of it. Everything is made when the pool is: nothing is built in play, and a pool with nothing in the air
// is asleep, neither walking its slots nor sending its buffers up, and not drawn (#1782, #1811).

/** How a pool's puffs behave, read every frame so the Tune tab moves them: the smoke's names, which the smoke's params already carry. */
export interface PuffParams {
  opacity: number; // how thick, over each puff's own
  lifeMin: number; // seconds a puff lasts, at least and at most
  lifeMax: number;
  startSize: number; // metres across as it leaves, and at the end of its life
  endSize: number;
  drag: number; // 1/s, how fast a puff loses the speed it left with and joins the wind
  buoyancy: number; // m/s² upward: warm gas rises
  windX: number; // m/s the air carries it
  windZ: number;
  spread?: number; // m/s of random drift each puff leaves with
  dripSize: number; // metres, a drop of water
}

/** What a pool is, fixed when it is made. */
export interface PuffShape {
  /** How many puffs it holds at once; a new one takes the oldest's place. */
  max: number;
  /** The puff's soft edge: the smoke's noisy wisps lit a little from above, or the dust's swirl. */
  edge: 'smoke' | 'dust';
  /** The colour it is lit, which the weather dims with the daylight (`uLight`, npc/weatherFeature.ts), and a cast over it. */
  light: number;
  tint: string;
  /** How fast its rise slows, 1/s, when not the same as `drag` (the dust's settles quicker than it spreads). */
  liftDrag?: number;
  /** How its size grows over its life: 0.5 swells fast then slows (the smoke), 1 evenly (the dust). */
  grow: number;
  /** Its fade in, over seconds or a share of its life, whichever is longer, and how sharply it fades out (a power of what is left of its life). */
  fadeInSeconds: number;
  fadeInShare: number;
  fadeOut: number;
  /** Whether it rolls along the ground rather than sinking into it. */
  rolls: boolean;
  /** How far the day's wind (`wind`) carries it the older it gets, as well as `windX` and `windZ` (the dust's drift downwind). */
  windDrift: number;
}

type Vec = { x: number, y: number, z: number };

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aGray;
  attribute float aSeed;
  varying float vAlpha;
  varying float vGray;
  varying float vSeed;
  uniform float uScale;
  #include <fog_pars_vertex>
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aSize * uScale / max(0.1, -mvPosition.z);
    vAlpha = aAlpha;
    vGray = aGray;
    vSeed = aSeed;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  varying float vGray;
  varying float vSeed;
  uniform vec3 uLight;
  uniform vec3 uTint;
  #include <fog_pars_fragment>
  ${MIRROR_LIFT_PARS}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
  #ifdef DUST_EDGE
    // A soft blob with a swirl to its edge, flat lit.
    float wisp = 0.5 + 0.5 * sin(atan(uv.y, uv.x) * 3.0 + vSeed * 40.0);
    float a = smoothstep(1.0, 0.1, r + wisp * 0.12);
    float shade = 1.0;
  #else
    // A soft blob with a wispy edge, lit a little from above.
    float n = noise(uv * 5.0 + vSeed * 17.0) * 0.6 + noise(uv * 11.0 - vSeed * 9.0) * 0.4;
    float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.55);
    float shade = 0.82 + 0.18 * (0.5 - uv.y);
  #endif
    if (a <= 0.003) discard;
    gl_FragColor = vec4(uLight * uTint * vGray * shade, a * vAlpha);
    #include <fog_fragment>
    ${MIRROR_LIFT_FRAGMENT}
  }
`;

/** A pool of puffs drawn as one set of points. `tipPos` and `tipDir` are where the next puff leaves from and which way. */
export class PuffPool {
  declare params: PuffParams;
  declare shape: PuffShape;
  declare groundAt: (x: number, z: number) => number;
  declare random: () => number;
  declare pos: Float32Array;
  declare vel: Float32Array;
  declare age: Float32Array;
  declare life: Float32Array;
  declare alpha0: Float32Array;
  declare gray: Float32Array;
  declare heavy: Uint8Array;
  declare size: Float32Array;
  declare alpha: Float32Array;
  declare seed: Float32Array;
  declare next: number;
  declare awake: boolean;
  declare wind: { x: number, z: number };
  declare tipPos: THREE.Vector3;
  declare tipDir: THREE.Vector3;
  declare geometry: THREE.BufferGeometry;
  declare material: THREE.ShaderMaterial;
  declare points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** `groundAt` the drawn ground's height (world.groundHeightAt), asked once a live puff a frame (#1782); `random` a stream of the pool's own. */
  constructor(scene: THREE.Object3D, groundAt: (x: number, z: number) => number, params: PuffParams, random: () => number, shape: PuffShape) {
    const max = shape.max;
    this.random = random;
    this.params = params;
    this.shape = shape;
    this.groundAt = groundAt;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max).fill(-1); // < 0 means free
    this.alpha0 = new Float32Array(max);
    this.gray = new Float32Array(max);
    this.heavy = new Uint8Array(max); // 1 for a drop of water, which falls instead of drifting
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.seed = new Float32Array(max).map(() => this.random());
    this.next = 0;
    // Whether any puff or drop may be alive: a pass that finds none puts it to sleep, and the next puff wakes it (#1782).
    this.awake = false;
    this.wind = { x: 0, z: 0 }; // the day's wind (world/wind.ts), for a pool that drifts downwind with age
    this.tipPos = new THREE.Vector3();
    this.tipDir = new THREE.Vector3();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aGray', new THREE.BufferAttribute(this.gray, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 1));
    this.geometry = geo;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uScale: { value: 600 }, uLight: { value: new THREE.Color(shape.light) }, uTint: { value: new THREE.Color(shape.tint) } },
      ]),
      defines: shape.edge === 'dust' ? { DUST_EDGE: '' } : {},
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.material.uniforms.uMirrorLift = mirrorLift; // shared, so a mirror switches them all at once (mirrorLift.js)
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.visible = false; // until a puff wakes it (#1811)
    scene.add(this.points);
  }

  /** Viewport height in pixels, so point sizes are in metres. */
  setViewport(heightPx: number, fovDeg: number): void {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  /** Puts one puff (or a drop, `heavy`) in the next slot: where, how fast, already `age` seconds old of `life`, how thick and how grey. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, age: number, life: number, alpha: number, gray: number, heavy = false): void {
    const i = this.next;
    this.next = (this.next + 1) % this.shape.max;
    const j = i * 3;
    this.pos[j] = x;
    this.pos[j + 1] = y;
    this.pos[j + 2] = z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    this.age[i] = age;
    this.life[i] = life;
    this.alpha0[i] = alpha;
    this.gray[i] = gray;
    this.heavy[i] = heavy ? 1 : 0;
    this.awake = true;
  }

  /** A puff from `tipPos` along `tipDir` at `exit` m/s, carried with `carrierVel`, as if it had left `preAge` seconds ago this frame. */
  spawn(alpha: number, gray: number, exit: number, carrierVel: Vec, preAge: number): void {
    const p = this.params;
    const spread = p.spread ?? 0.35;
    const vx = carrierVel.x + this.tipDir.x * exit + (this.random() - 0.5) * spread;
    const vy = carrierVel.y + this.tipDir.y * exit + (this.random() - 0.5) * spread;
    const vz = carrierVel.z + this.tipDir.z * exit + (this.random() - 0.5) * spread;
    // Start where the puff would be now if it left earlier in this frame.
    const back = Math.max(0, preAge);
    const life = p.lifeMin + this.random() * (p.lifeMax - p.lifeMin);
    const shade = Math.min(1, Math.max(0, gray + (this.random() - 0.5) * 0.06));
    this.emit(
      this.tipPos.x - carrierVel.x * back + vx * back * 0.5, this.tipPos.y - carrierVel.y * back + vy * back * 0.5, this.tipPos.z - carrierVel.z * back + vz * back * 0.5,
      vx, vy, vz, back, life, alpha, shade,
    );
  }

  /** Moves every live puff on by `dt`: it slows into the wind, rises, swells and fades, and a drop falls until it lands. */
  simulate(dt: number): void {
    if (!this.awake) return;
    const p = this.params;
    const s = this.shape;
    const dragK = Math.exp(-p.drag * dt);
    const liftK = s.liftDrag === undefined ? dragK : Math.exp(-s.liftDrag * dt);
    let alive = 0;
    for (let i = 0; i < s.max; i++) {
      const life = this.life[i];
      if (life < 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const age = (this.age[i] += dt);
      if (age >= life) {
        this.life[i] = -1;
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const j = i * 3;
      alive++;
      if (this.heavy[i]) {
        this.vel[j + 1] -= 9.8 * dt;
        this.pos[j] += this.vel[j] * dt;
        this.pos[j + 1] += this.vel[j + 1] * dt;
        this.pos[j + 2] += this.vel[j + 2] * dt;
        this.size[i] = p.dripSize;
        this.alpha[i] = this.alpha0[i] * Math.min(1, p.opacity);
        if (this.pos[j + 1] < this.groundAt(this.pos[j], this.pos[j + 2])) { this.life[i] = -1; this.alpha[i] = 0; this.size[i] = 0; } // it has landed
        continue;
      }
      const t = age / life;
      // Relax toward the wind, rise a little, and drift downwind the older it is.
      this.vel[j] = p.windX + (this.vel[j] - p.windX) * dragK;
      this.vel[j + 1] = this.vel[j + 1] * liftK + p.buoyancy * dt;
      this.vel[j + 2] = p.windZ + (this.vel[j + 2] - p.windZ) * dragK;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (s.windDrift) {
        this.pos[j] += this.wind.x * s.windDrift * t * dt;
        this.pos[j + 2] += this.wind.z * s.windDrift * t * dt;
      }
      this.size[i] = p.startSize + (p.endSize - p.startSize) * (s.grow === 0.5 ? Math.sqrt(t) : t ** s.grow);
      if (s.rolls) { // it rolls along the ground rather than sinking into it
        const floor = this.groundAt(this.pos[j], this.pos[j + 2]) + this.size[i] * 0.5;
        if (this.pos[j + 1] < floor) {
          this.pos[j + 1] = floor;
          if (this.vel[j + 1] < 0) this.vel[j + 1] = 0;
        }
      }
      // A quick fade in, a long fade out.
      const fadeIn = Math.min(1, age / Math.max(s.fadeInSeconds, s.fadeInShare * life));
      this.alpha[i] = this.alpha0[i] * p.opacity * fadeIn * (1 - t) ** s.fadeOut;
    }
    if (!alive) this.awake = false; // this pass cleared the last of them; the buffers go up once more with them all gone
    this.points.visible = alive > 0; // with nothing in the air it isn't drawn at all, by the view or a mirror (#1811)
    const g = this.geometry.attributes;
    g.position.needsUpdate = true;
    g.aSize.needsUpdate = true;
    g.aAlpha.needsUpdate = true;
    g.aGray.needsUpdate = true;
  }
}

/** The smoke's shape: noisy wisps that swell fast, fade slowly, and roll along the ground (exhaustSmoke.ts). */
export const SMOKE_SHAPE: Readonly<PuffShape> = { max: 600, edge: 'smoke', light: 0xd8dcde, tint: '#ffffff', grow: 0.5, fadeInSeconds: 0.08, fadeInShare: 0, fadeOut: 1.6, rolls: true, windDrift: 0 };

/** The dust's shape: tan, swirled puffs that swell evenly, settle quicker than they spread, and drift downwind (dustCloud.ts). */
export const DUST_SHAPE: Readonly<PuffShape> = { max: 260, edge: 'dust', light: 0xbfae85, tint: '#ffffff', liftDrag: 1.8, grow: 1, fadeInSeconds: 0, fadeInShare: 1 / 8, fadeOut: 1, rolls: false, windDrift: 2.5 };

/**
 * What the puff kit holds (#1896), for the catalogue of kits (docs/kits.md, src/world/kits/catalogue.ts): a pool, of each shape, with a few
 * puffs in the air to see. Written as the catalogue's `Kit` without its type, as the world sits above the effects in the layers.
 */
export const KIT = {
  name: 'Puffs',
  about: 'One pool of soft particles that rise, spread, fade and take a colour, kept off the ground: a new smoke, steam or dust is a pool of these',
  pieces: [
    {
      name: 'PuffPool', about: 'A pool of puffs drawn as one set of points, by shape: the smoke\'s (steam, fires and breath too) or the dust\'s',
      takes: 'scene, groundAt, params, random, shape', kinds: ['smoke', 'dust'],
      sample: (kind?: string): THREE.Object3D => {
        const g = new THREE.Group();
        let seed = 0.37;
        const random = (): number => (seed = (seed * 9301 + 0.49297) % 1); // the sample's own, so it moves no game stream
        const p = new PuffPool(g, () => 0, { opacity: 1, lifeMin: 30, lifeMax: 30, startSize: 0.3, endSize: 1.2, drag: 2, buoyancy: 0, windX: 0, windZ: 0, dripSize: 0.02 }, random, kind === 'dust' ? DUST_SHAPE : SMOKE_SHAPE);
        for (let i = 0; i < 8; i++) p.emit((i % 3 - 1) * 0.35, 0.3 + i * 0.18, (random() - 0.5) * 0.3, 0, 0, 0, i * 2, 30, 0.8, kind === 'dust' ? 1 : 0.7);
        p.simulate(0.001);
        return g;
      },
    },
  ],
};
