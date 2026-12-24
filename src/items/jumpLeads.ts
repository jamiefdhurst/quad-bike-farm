import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import { Parts } from '../world/parts.ts';
import { crocClamp } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { cableGeometry } from '../vehicle/detail/cables.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';

// A pair of jump leads, left by the petrol tank. Pick them up, clamp one end on a
// quad with a flat battery (E on it), and the other end on a quad with a running
// engine (E on that); the running one charges the flat one while they're joined.
// The leads only reach a few metres, so park the quads nose to nose. E on a
// clamped quad takes them off again.

export const DEFAULT_JUMP_LEAD_PARAMS = {
  reach: 4.5, // metres between the two quads the leads will stretch
  handReach: 5, // metres from a clamped quad you can carry the other end before it pulls off
  chargeRate: 0.012, // battery (0..1) gained per second by the quad being jumped from a running one: a flat one needs a minute or two, not a moment
};

/** The leads' tunings. */
export type JumpLeadParams = typeof DEFAULT_JUMP_LEAD_PARAMS;

export const JUMP_LEAD_PARAM_RANGES = {
  reach: [1, 12, 0.1],
  handReach: [1, 15, 0.1],
  chargeRate: [0, 0.5, 0.001],
};

/** An engine, as the leads read its battery. */
export interface JumpEngine {
  batteryOut?: boolean;
  isRunning: boolean;
  battery: number;
}

/** A quad the leads are clamped on. */
export interface ClampedQuad<E extends JumpEngine = JumpEngine & { charge(amount: number): void }> {
  position: { x: number, y: number, z: number };
  engine: E;
}

/**
 * Which of two engines the leads charge, if either: the running one is the donor
 * (the higher battery if both run), and the other, if it's lower, takes the charge.
 * Neither running, nothing happens. Returns the engine to charge, or null.
 */
export function jumpTarget<E extends JumpEngine>(a: E, b: E): E | null {
  if (a.batteryOut || b.batteryOut) return null; // no battery in it to charge or to give
  if (!a.isRunning && !b.isRunning) return null;
  let donor = a.isRunning ? a : b;
  if (a.isRunning && b.isRunning) donor = a.battery >= b.battery ? a : b;
  const receiver = donor === a ? b : a;
  return receiver.battery < donor.battery || !receiver.isRunning ? (receiver.battery < 1 ? receiver : null) : null;
}

const SAG_POINTS = 12;

/**
 * The leads lying on the bench (#1411): a red and a black cable each coiled loosely, the black round the red, spiralling in a turn and a half
 * with a slight wobble, each from a crocodile clamp in its colour (the Workshop kit's, with copper-toothed jaws) lying open in front of the coil.
 * The red runs out over the black to its clamp. Nothing is drawn at random: the wobble is a fixed wave, so every set of leads lies the same.
 */
function buildModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'jumpLeads';
  const r = 0.005; // the cable's radius: a 10 mm jump lead
  const coil = (from: number, to: number, start: number, phase: number): number[][] => {
    const out: number[][] = [];
    const turns = 1.5;
    const n = 30;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = start + t * turns * Math.PI * 2;
      // Pulled oval by the hand that coiled it, and kinked where it lay: the same wave for both, so the black stays clear of the red.
      const R = (from + (to - from) * t) * (1 + 0.14 * Math.sin(2 * a + phase) + 0.06 * Math.sin(5 * a + 2 * phase));
      out.push([1.1 * R * Math.cos(a), r + 0.007 * Math.max(0, Math.sin(1.5 * a + phase)), 0.92 * R * Math.sin(a)]); // a loop here and there lying over the last
    }
    return out;
  };
  const red = [[-0.09, r, -0.155], [-0.088, 0.017, -0.13], [-0.08, 0.017, -0.11], [-0.072, 0.011, -0.088], ...coil(0.1, 0.082, -0.75 * Math.PI, 0.6)];
  const black = [[0.09, r, -0.155], ...coil(0.158, 0.14, -0.25 * Math.PI, 0.6)];
  const redPlastic = paletteMaterial('plastic', { colour: '#b51f1a' }); // each cable and its clamp's handle in one colour and material
  const blackPlastic = paletteMaterial('plastic', { colour: '#1c1c1c' });
  const cable = (points: number[][], mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(cableGeometry(points, r, { sag: 0, steps: 3, radial: 6 }), mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  g.add(cable(red, redPlastic), cable(black, blackPlastic));
  const clamps = new Parts();
  crocClamp(clamps, redPlastic, { x: -0.09, y: 0, z: -0.225, ry: 0.05 }, 0.15, 0, true); // shut, as a sprung clamp lies when let go
  crocClamp(clamps, blackPlastic, { x: 0.09, y: 0, z: -0.225, ry: -0.05 }, 0.15, 0, true);
  g.add(clamps.build());
  return g;
}

/** What the leads say happened in a step: pulled off, or charging this engine. */
export type JumpEvent = 'pulledOff' | { type: 'charging', engine: JumpEngine } | null;

export class JumpLeads {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare params: JumpLeadParams;
  declare model: THREE.Group;
  declare carried?: boolean; // set while a girl carries it off (game.ts carryThing)
  declare lostHidden?: boolean; // hidden in long grass where it was lost (items/lostThingsFeature.ts)
  declare proxy: THREE.Mesh;
  declare held: boolean;
  declare ends: ClampedQuad[];
  declare points: Float32Array;
  declare line: THREE.Line;

  constructor({ scene, world, position, yaw = 0, params = { ...DEFAULT_JUMP_LEAD_PARAMS } }: { scene: THREE.Object3D, world: ItemWorld, position: GroundSpot, yaw?: number, params?: JumpLeadParams }) {
    this.scene = scene;
    this.world = world;
    this.params = params;
    this.model = buildModel();
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.08;
    this.model.add(this.proxy);
    this.held = false;
    this.ends = []; // the quads clamped, in the order clamped
    this.points = new Float32Array(SAG_POINTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.points, 3).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xc02020 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);
    this.putDown(position, yaw);
  }

  /** Both ends on quads. */
  get joined(): boolean {
    return this.ends.length === 2;
  }

  putDown(position: GroundSpot, yaw: number): void {
    this.held = false;
    this.ends = [];
    this.scene.add(this.model);
    this.model.visible = true;
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
    this.line.visible = false;
  }

  /** Carried low in front of the camera, where the toolbox goes. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    this.ends = [];
    camera.add(this.model);
    holdInView(this.model, 'jumpLeads'); // its grip just out of shot (heldView.ts)
  }

  /** E on a quad with the leads in hand: the first clamp goes on, then the second. Returns what happened. */
  clamp(quad: ClampedQuad): 'first' | 'joined' | null {
    if (!this.held || this.ends.includes(quad)) return null;
    this.ends.push(quad);
    if (this.ends.length < 2) return 'first';
    // Both on: they lie between the quads, out of your hands.
    this.held = false;
    this.model.visible = false;
    return 'joined';
  }

  /** E on a clamped quad: the leads come off and are back in your hand. */
  unclamp(camera: THREE.Object3D): void {
    this.ends = [];
    this.held = true;
    camera.add(this.model);
    this.model.visible = true;
    holdInView(this.model, 'jumpLeads'); // its grip just out of shot (heldView.ts)
    this.line.visible = false;
  }

  /**
   * One step. `handPos` is where your hands are (to draw the cable and to pull it
   * out of your hand if you wander too far). Returns an event: 'pulledOff' (from your hand, or the quads
   * rolled apart), or { type: 'charging', engine } while a flat quad is being jumped.
   */
  update(dt: number, handPos: THREE.Vector3): JumpEvent {
    const p = this.params;
    if (!this.ends.length) {
      this.line.visible = false;
      return null;
    }
    const [a, b] = this.ends;
    const aPos = new THREE.Vector3(a.position.x, a.position.y + 0.55, a.position.z);
    if (!b) {
      if (aPos.distanceTo(handPos) > p.handReach) {
        this.ends = [];
        this.line.visible = false;
        return 'pulledOff';
      }
      this.draw(aPos, handPos, p.handReach);
      return null;
    }
    const bPos = new THREE.Vector3(b.position.x, b.position.y + 0.55, b.position.z);
    if (aPos.distanceTo(bPos) > p.reach) {
      // The quads have moved apart: the leads are pulled off and drop between them.
      const mid = aPos.clone().add(bPos).multiplyScalar(0.5);
      this.putDown(mid, 0);
      return 'pulledOff';
    }
    this.draw(aPos, bPos, p.reach);
    const target = jumpTarget(a.engine, b.engine);
    if (target) {
      target.charge(p.chargeRate * dt);
      return { type: 'charging', engine: target };
    }
    return null;
  }

  /** The cable between two points, sagging a little. */
  draw(from: THREE.Vector3, to: THREE.Vector3, reach: number): void {
    const sag = Math.min(0.6, 0.25 + (1 - Math.min(1, from.distanceTo(to) / reach)) * 0.5);
    for (let i = 0; i < SAG_POINTS; i++) {
      const t = i / (SAG_POINTS - 1);
      this.points[i * 3] = from.x + (to.x - from.x) * t;
      this.points[i * 3 + 1] = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * sag;
      this.points[i * 3 + 2] = from.z + (to.z - from.z) * t;
    }
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.visible = true;
  }
}
