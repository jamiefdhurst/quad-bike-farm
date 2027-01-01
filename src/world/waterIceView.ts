// What the ice on the ponds and along the river's edges looks like (#248). The state is world/pondIce.ts's; this only draws it.
//
// A frozen pond: a grey-white skin, whiter and frosted towards its rim, with clearer dark patches where it froze clear, cracks, trapped air
// bubbles and the odd leaf caught in it, stopping short of the bank where a margin of open water and slush stays. A cell broken through is a
// hole of open water. The reeds round the pond go white with the frost.
//
// The river and the stream: a white shelf along each bank in a hard frost, never in the middle, and the open water darker under a frost so it
// reads as water running, not a sheet of ice reflecting the pale sky.
import * as THREE from 'three';
import { context2d } from '../core/pageElement.ts';
import { WATER_ORDER } from './kits/water.ts';
import type { PondIce, RiverIce, RunningWater } from './pondIce.ts';
import type { StreamView } from './hillProps.ts';

/** What the ice is drawn over: the ground's height. */
interface Heights { heightAt(x: number, z: number): number }

/** What the river's ice view reads of the ice: a running water may have its own surface, under the bank's ground. */
type RiverIceState = Pick<RiverIce, 'puddles' | 'params' | 'isIce' | 'reach'> & { rivers: Array<Pick<RunningWater, 'zAt'> & { name?: string, surfaceAt?(x: number): number }> };

/** A pond's water (`buildPond`): a material with a colour and how much of the sky it shows. */
type PondWaterMaterial = THREE.Material & { color: THREE.Color, envMapIntensity: number };
const isPondWaterMaterial = (m: unknown): m is PondWaterMaterial => m instanceof THREE.Material && 'color' in m && m.color instanceof THREE.Color;

/** The frost on the reeds round the ponds, 0..1: the world sets it from the weather each frame, as it does the ground's. */
export const REED_FROST = { value: 0 };

/** Whitens a reed material with the frost (REED_FROST), the tips most. Lit as before, so it doesn't glow at night. */
export function frostReeds<M extends THREE.Material>(material: M): M {
  const prior = material.onBeforeCompile;
  const own = Object.hasOwn(material, 'onBeforeCompile') ? `|${material.customProgramCacheKey()}` : ''; // what was put on it first is kept, as the reeds' light from above is (#1680)
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.uniforms.uReedFrost = REED_FROST;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vReedUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vReedUp = clamp(position.y / 1.3, 0.0, 1.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uReedFrost;\nvarying float vReedUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.93), uReedFrost * (0.35 + 0.4 * vReedUp));');
  };
  material.customProgramCacheKey = () => `reedFrost${own}`;
  return material;
}

/** The ice's face, one tile 6 m across: grey-white with clearer dark patches, cracks, bubbles and a few leaves frozen in. Made once. */
let iceMap: THREE.CanvasTexture | null = null;
function iceTexture(): THREE.CanvasTexture {
  if (iceMap) return iceMap;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = context2d(canvas, 'the ice');
  let seed = 248;
  const random = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = '#c4ced2';
  ctx.fillRect(0, 0, size, size);
  // Mottle: the skin is never one grey.
  for (let i = 0; i < 260; i++) {
    const r = 8 + random() * 40;
    ctx.fillStyle = `rgba(${random() < 0.5 ? '230,236,238' : '160,172,178'},${0.08 + random() * 0.12})`;
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Clearer dark patches, where it froze still and clear and the water shows under it.
  for (let i = 0; i < 9; i++) {
    const x = random() * size;
    const y = random() * size;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 30 + random() * 50);
    g.addColorStop(0, 'rgba(52,64,70,0.85)');
    g.addColorStop(0.7, 'rgba(70,84,90,0.5)');
    g.addColorStop(1, 'rgba(70,84,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 40 + random() * 50, 25 + random() * 35, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cracks: long white lines that branch.
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    let x = random() * size;
    let y = random() * size;
    let a = random() * Math.PI * 2;
    ctx.strokeStyle = `rgba(250,252,253,${0.55 + random() * 0.3})`;
    ctx.lineWidth = 2 + random() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      a += (random() - 0.5) * 0.9;
      x += Math.cos(a) * (12 + random() * 18);
      y += Math.sin(a) * (12 + random() * 18);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Air bubbles trapped in it: small white rings and dots, in strings.
  for (let i = 0; i < 26; i++) {
    let x = random() * size;
    let y = random() * size;
    for (let k = 0; k < 4 + random() * 6; k++) {
      const r = 2 + random() * 4;
      ctx.strokeStyle = 'rgba(245,248,250,0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      x += (random() - 0.5) * 10;
      y += 4 + random() * 6;
    }
  }
  // A few leaves frozen in: brown, dulled by the ice over them.
  for (let i = 0; i < 12; i++) {
    const x = random() * size;
    const y = random() * size;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(random() * Math.PI * 2);
    ctx.fillStyle = ['rgba(120,78,40,0.75)', 'rgba(150,104,48,0.7)', 'rgba(96,70,40,0.7)'][i % 3];
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 + random() * 6, 5 + random() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,46,24,0.6)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.restore();
  }
  // Hoar frost on top: fine white specks.
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + random() * 0.35})`;
    ctx.fillRect(random() * size, random() * size, 1, 1);
  }
  iceMap = new THREE.CanvasTexture(canvas);
  iceMap.colorSpace = THREE.SRGBColorSpace;
  iceMap.wrapS = iceMap.wrapT = THREE.RepeatWrapping;
  return iceMap;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const THIN = new THREE.Color(0.42, 0.48, 0.5); // new ice: dark, the water showing through
const THICK = new THREE.Color(0.92, 0.95, 0.96); // a hard frost's: grey-white (with the texture's grey)
const RIM = new THREE.Color(1, 1, 1); // frosted at the rim
const SLUSH = new THREE.Color(0x3d4040); // the open margin's water and slush under a frost

function iceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: iceTexture(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.4, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/** Every pond's ice: a quad a cell, its corners clear of the bank's margin, its colour and how solid it looks from its thickness. */
export class PondIceView {
  declare ice: Pick<PondIce, 'puddles' | 'ponds' | 'params' | 'isIce' | 'thickness' | 'damage'>;
  declare corners: { base: number, rim: number }[][];
  declare colors: THREE.Float32BufferAttribute;
  declare mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  declare keys: string[];
  declare waters: { mat: PondWaterMaterial, env: number, color: THREE.Color }[];

  constructor(scene: THREE.Object3D, ice: Pick<PondIce, 'puddles' | 'ponds' | 'params' | 'isIce' | 'thickness' | 'damage'>, heights: Heights) {
    this.ice = ice;
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    this.corners = []; // per cell: its 4 vertices' { rim, base } (how far into the margin, how solid at full thickness)
    const c = ice.params.cell;
    const m = ice.params.margin;
    for (let i = 0; i < ice.puddles.length; i++) {
      const cell = ice.puddles[i];
      const pond = ice.ponds[cell.pond];
      const v0 = pos.length / 3;
      const mine: { base: number, rim: number }[] = [];
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
        const x = cell.x + a * c;
        const z = cell.z + b * c;
        const w = pond.waterAt(x, z);
        pos.push(x, (pond.level ?? heights.heightAt(pond.x, pond.z)) + 0.012, z);
        uv.push(x / 6, z / 6);
        mine.push({ base: smoothstep(m, m + 0.2, w), rim: 1 - smoothstep(m + 0.15, m + 0.55, w) });
      }
      this.corners.push(mine);
      index.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.colors = new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 4), 4);
    geo.setAttribute('color', this.colors);
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, iceMaterial());
    this.mesh.name = 'pondIce';
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = WATER_ORDER.ice; // over the pond's water
    this.mesh.visible = false;
    this.mesh.userData.keepFar = true; // a pond's whole face, not a speck
    scene.add(this.mesh);
    this.keys = ice.puddles.map(() => '');
    // The ponds' own water (hillProps.ts `buildPond`, landmarkProps.ts), whose open margin must read as water and slush, not more ice.
    this.waters = [];
    scene.traverse((o) => {
      if (o.name !== 'pond' && o.name !== 'pondWater') return;
      const mat: unknown = Reflect.get(o, 'material');
      if (!mat) return;
      // (a pond's water always has a colour: cloning it threw)
      if (!isPondWaterMaterial(mat)) throw new TypeError(`${o.name} has no colour to darken`);
      this.waters.push({ mat, env: mat.envMapIntensity ?? 1, color: mat.color.clone() });
    });
  }

  sync(frost = 0): void {
    // Under a frost the open water at the margin goes dark and slushy: less pale sky in it, a muddier grey.
    for (const w of this.waters) {
      w.mat.envMapIntensity = w.env * (1 - 0.7 * frost);
      w.mat.color.copy(w.color).lerp(SLUSH, 0.5 * frost);
    }
    const { ice } = this;
    const col = new THREE.Color();
    let any = false;
    let changed = false;
    for (let i = 0; i < ice.puddles.length; i++) {
      const frozen = ice.isIce(i);
      any ||= frozen;
      const t = frozen ? Math.min(1, ice.thickness[i]) : 0;
      const cracked = frozen && ice.damage[i] >= ice.params.crackAt;
      const key = frozen ? `${Math.round(t * 20)}${cracked ? 'c' : ''}` : '';
      if (key === this.keys[i]) continue;
      this.keys[i] = key;
      changed = true;
      this.corners[i].forEach((k, n) => {
        col.copy(THIN).lerp(THICK, t).lerp(RIM, k.rim * 0.6);
        if (cracked) col.lerp(RIM, 0.25);
        this.colors.setXYZW(i * 4 + n, col.r, col.g, col.b, frozen ? k.base * (0.55 + 0.45 * t) : 0);
      });
    }
    if (changed) this.colors.needsUpdate = true;
    this.mesh.visible = any;
  }
}

/** The shelves along the river's and the stream's banks: a strip a stretch of bank, from the bank out as far as its ice reaches. */
export class RiverIceView {
  declare ice: RiverIceState;
  declare stream: StreamView | null;
  declare segs: { i: number, v0: number, ends: { x: number, zc: number, y: number, jag: number }[], side: number, half: number }[];
  declare position: THREE.Float32BufferAttribute;
  declare colors: THREE.Float32BufferAttribute;
  declare mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  declare keys: string[];
  declare envBase: number | null;

  constructor(scene: THREE.Object3D, ice: RiverIceState, heights: Heights, stream: StreamView | null = null) {
    this.ice = ice;
    this.stream = stream; // the water's own mesh (hillProps.ts), darkened under a frost
    this.segs = [];
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const half = ice.params.seg / 2;
    let seed = 7;
    const random = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < ice.puddles.length; i++) {
      const s = ice.puddles[i];
      if (s.half <= 0.2) continue;
      const r = ice.rivers[s.river];
      const v0 = pos.length / 3;
      const ends = [s.x - half, s.x + half].map((x) => ({ x, zc: r.zAt(x), y: (r.surfaceAt ? r.surfaceAt(x) : heights.heightAt(x, r.zAt(x))) + 0.015, jag: 0.85 + random() * 0.3 }));
      // The bank's two corners (a little under the bank, so no gap shows) then the two out on the water, which move with the thickness.
      for (const e of ends) {
        const bank = Math.max(s.half * 1.08, (r.name === 'the river' ? stream?.edgeAt?.(e.x, s.side) : null) ?? 0); // as far as the river's water is drawn, over a bar's shallows (#1678)
        pos.push(e.x, e.y, e.zc + s.side * bank);
        uv.push(e.x / 10, (e.zc + s.side * bank) / 10);
      }
      for (const e of ends) {
        pos.push(e.x, e.y, e.zc + s.side * s.half);
        uv.push(e.x / 10, (e.zc + s.side * s.half) / 10);
      }
      index.push(...(s.side > 0 ? [v0, v0 + 1, v0 + 3, v0, v0 + 3, v0 + 2] : [v0, v0 + 3, v0 + 1, v0, v0 + 2, v0 + 3]));
      this.segs.push({ i, v0, ends, side: s.side, half: s.half });
    }
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.Float32BufferAttribute(pos, 3);
    geo.setAttribute('position', this.position);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.colors = new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 4), 4);
    geo.setAttribute('color', this.colors);
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, iceMaterial());
    this.mesh.name = 'riverIce';
    this.mesh.renderOrder = WATER_ORDER.ice; // over the water and its riffles
    this.mesh.visible = false;
    this.mesh.userData.keepFar = true;
    scene.add(this.mesh);
    this.keys = this.segs.map(() => '');
    this.envBase = null;
  }

  sync(frost = 0): void {
    const { ice } = this;
    let any = false;
    let changed = false;
    for (let n = 0; n < this.segs.length; n++) {
      const g = this.segs[n];
      const frozen = ice.isIce(g.i);
      any ||= frozen;
      const reach = frozen ? ice.reach(g.i) : 0;
      const key = frozen ? `${Math.round(reach * 100)}` : '';
      if (key === this.keys[n]) continue;
      this.keys[n] = key;
      changed = true;
      g.ends.forEach((e, k) => {
        this.position.setZ(g.v0 + 2 + k, e.zc + g.side * g.half * (1 - reach * e.jag));
        const a = frozen ? 0.92 : 0;
        this.colors.setXYZW(g.v0 + k, 1, 1, 1, a); // white against the bank
        this.colors.setXYZW(g.v0 + 2 + k, 0.8, 0.85, 0.87, a * 0.8); // greyer and thinner at its edge on the water
      });
    }
    if (changed) {
      this.position.needsUpdate = true;
      this.colors.needsUpdate = true;
      this.mesh.geometry.computeBoundingSphere();
    }
    this.mesh.visible = any;
    // The open water under a frost: darker and with less of the pale sky in it, so it reads as water running rather than a sheet of ice.
    this.stream?.setFrost?.(frost);
    const mat: unknown = this.stream?.mesh?.material;
    if (mat) {
      // (any material of the stream's takes how much of the sky it shows)
      const env: unknown = Reflect.get(Object(mat), 'envMapIntensity');
      this.envBase ??= typeof env === 'number' ? env : 1;
      Reflect.set(Object(mat), 'envMapIntensity', this.envBase * (1 - 0.6 * frost));
    }
  }
}
