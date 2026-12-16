import * as THREE from 'three';
import { antisolar, rainbowRows } from '../world/mist.js';

// The look of a rainbow (world/mist.js decides when and where): a ribbon of colour on a circle round the point opposite the sun, hung
// far off in the sky and following the camera so it never gets nearer. Added to the sky, so the stripes fade to nothing at both edges.
// Only the part above the horizon is drawn, so a low sun gives a tall bow and a high one gives none.

const DISTANCE = 900; // metres off, inside the camera's far plane
const STEPS = 72;
const COLOURS = ['#7a2cff', '#3d4cff', '#28b4ff', '#35e07a', '#f4ee3a', '#ff9a2e', '#ff3a2a']; // violet inside to red outside
const BANDS = COLOURS.length;

type Vec = { x: number, y: number, z: number };

/** The bow's tuning (world/mist.js): its width in degrees and how strong it shows. */
export interface RainbowParams { innerDegrees: number; outerDegrees: number; maxOpacity: number }

export class RainbowView {
  declare scene: THREE.Object3D;
  declare key: string;
  declare material: THREE.MeshBasicMaterial;
  declare colours: THREE.Color[];
  declare mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Object3D) {
    this.scene = scene;
    this.key = '';
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.colours = COLOURS.map((c) => new THREE.Color(c));
    // Made with the game, hidden, so the first rainbow in play builds nothing (#1802).
    this.mesh = new THREE.Mesh(this.makeGeometry(), this.material);
    this.mesh.frustumCulled = false; // it moves with the camera and is big
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /**
   * The bow's ribbon, made once at its largest (every row of the circle) and only ever written in place after: a vertex for each stripe
   * edge on each row, coloured once, and the triangles of the rows above the horizon drawn as a range of the index (#1802). The edges
   * are black, which with adding makes them soft.
   */
  makeGeometry(): THREE.BufferGeometry {
    const verts = (STEPS + 1) * (BANDS + 1);
    const colours = new Float32Array(verts * 3);
    for (let i = 0; i <= STEPS; i++) {
      for (let j = 0; j <= BANDS; j++) {
        // Vertex j is the edge between stripe j - 1 and stripe j; the outer and inner edges are black.
        if (j === 0 || j === BANDS) continue;
        const c = this.colours[j - 1].clone().lerp(this.colours[j], 0.5);
        colours.set([c.r, c.g, c.b], (i * (BANDS + 1) + j) * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(STEPS * BANDS * 6), 1));
    g.setDrawRange(0, 0);
    return g;
  }

  /** Writes the bow for this sun into the geometry: the rows above the horizon and the triangles between neighbouring ones. */
  shape(geometry: THREE.BufferGeometry, axis: Vec, params: RainbowParams): void {
    const rows: (Vec[] | null)[] = rainbowRows(axis, STEPS, BANDS, params.innerDegrees, params.outerDegrees);
    const pos = geometry.attributes.position;
    const index = geometry.index;
    // (Both are made in makeGeometry: JavaScript threw on a missing index at its first write, and this throws the same, naming it.)
    if (!index) throw new TypeError('the rainbow has no index to write');
    rows.forEach((row, i) => {
      if (!row) return;
      row.forEach((d, j) => pos.setXYZ(i * (BANDS + 1) + j, d.x * DISTANCE, d.y * DISTANCE, d.z * DISTANCE));
    });
    let n = 0;
    for (let i = 0; i < STEPS; i++) {
      if (!rows[i] || !rows[i + 1]) continue;
      const a = i * (BANDS + 1);
      const b = a + BANDS + 1;
      for (let j = 0; j < BANDS; j++) {
        for (const k of [a + j, a + j + 1, b + j, a + j + 1, b + j + 1, b + j]) index.array[n++] = k;
      }
    }
    pos.needsUpdate = true;
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  }

  /** `strength` 0..1; `sunDir` is the direction to the sun; `camera` is what the bow follows; `light` dims it with the daylight. */
  update(strength: number, sunDir: Vec, camera: THREE.Object3D, params: RainbowParams, light = 1): void {
    const on = strength > 0.01;
    this.mesh.visible = on;
    if (!on) return;
    const axis = antisolar(sunDir);
    // The sun moves slowly, so the ribbon is only reshaped when it has moved a little (or the bow's width was edited).
    const key = `${axis.x.toFixed(2)},${axis.y.toFixed(2)},${axis.z.toFixed(2)},${params.innerDegrees},${params.outerDegrees}`;
    if (key !== this.key) {
      this.shape(this.mesh.geometry, axis, params);
      this.key = key;
    }
    this.mesh.position.copy(camera.position);
    this.material.opacity = strength * params.maxOpacity * light;
  }
}
