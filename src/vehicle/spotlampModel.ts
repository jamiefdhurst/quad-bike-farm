import * as THREE from 'three';
import { glowTexture, LENS_GLOW } from './quadModel.ts';
import { kitFit } from './kitFit.ts';

/** How far a pair being fitted by hand has gone: the stalks shown once bolted on, the lamps once mounted. */
export interface SpotFitting { stalks: boolean; lamps: boolean }

type Spot = { x: number; y: number; z: number };

// The spotlamps' look: a pair of chrome-backed round lamps on short stalks above the headlamps, hidden until fitted at the bench. The lens
// glows and a halo blooms when they are on. The real light is the pool's (effects/vehicleLights.ts), which reads `userData.spotLamps`
// (the lenses, pointing along +z like the headlamp beams) off the model.

const HOUSING = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, metalness: 0.7, roughness: 0.4 });
const RIM = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, metalness: 0.9, roughness: 0.25 });
const STALK = new THREE.MeshStandardMaterial({ color: 0x111112, metalness: 0.5, roughness: 0.6 });

const LAMP_R = 0.05; // metres
const LAMP_LEN = 0.075;
const RISE = 0.11; // the lamp's centre above the headlamp it is mounted over
const EMBED = 0.03; // the stalk goes this far into the headlamp's housing, so it never floats

/** Where the pair goes, from the headlamps' positions (model frame): above each, or two either side of the middle if there is one in the middle. */
export function spotlampSpots(headlamps: readonly Spot[]): Spot[] {
  if (!headlamps.length) return [];
  const xs = [...new Set(headlamps.map((h) => Math.round(h.x * 100) / 100))];
  const y = Math.max(...headlamps.map((h) => h.y));
  const z = Math.max(...headlamps.map((h) => h.z));
  const wide = xs.some((x) => Math.abs(x) > 0.08);
  return (wide ? xs.filter((x) => Math.abs(x) > 0.08) : [-0.12, 0.12]).map((x) => ({ x, y, z }));
}

/**
 * Adds the (hidden) pair to a vehicle's model, which already has its headlamp beams (`addHeadlightBeams`). Returns the group, or null if
 * the model has no headlamps to mount them by.
 */
export function addSpotlamps(model: THREE.Object3D): THREE.Group | null {
  const all: THREE.Object3D[] = model.userData.beams ?? [];
  const beams = all.filter((o) => !(o instanceof THREE.Sprite));
  if (!beams.length) return null;
  model.updateMatrixWorld(true);
  const root = model.getObjectByName('bodyRoot') ?? model; // on the body, which is let down on to its wheels after they are fitted (quad.ts): on the model they hung 36 cm over it (#2334)
  const heads = beams.map((b) => root.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
  const fit = kitFit(model).spot; // a body with its own place for them
  const spots = spotlampSpots(heads).map((s) => (fit ? { x: fit.x ? Math.sign(s.x) * fit.x : s.x, y: fit.y, z: fit.z } : s));
  const rise = fit?.rise ?? RISE;
  const back = fit?.back ?? -0.02; // the lamp's back, ahead of its stalk's middle
  const group = new THREE.Group();
  group.name = 'spotlamps';
  group.visible = false;
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, emissive: 0x000000, roughness: 0.15, metalness: 0.1 });
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xf4f8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const lenses: THREE.Mesh[] = [];
  const keep = <O extends THREE.Object3D>(o: O): O => {
    o.userData.keep = true;
    return o;
  };
  for (const s of spots) {
    const top = s.y + rise;
    const foot = rise - LAMP_R + 0.012; // up into the lamp, which is narrower at its back
    const stalk = keep(new THREE.Mesh(new THREE.BoxGeometry(0.022, foot + EMBED, 0.022), STALK));
    stalk.userData.spotStalk = true; // shown on its own once bolted on, while a pair is fitted by hand (#1468)
    stalk.position.set(s.x, s.y - EMBED + (foot + EMBED) / 2, s.z);
    const body = keep(new THREE.Mesh(new THREE.CylinderGeometry(LAMP_R, LAMP_R * 0.85, LAMP_LEN, 20).rotateX(Math.PI / 2), HOUSING));
    body.position.set(s.x, top, s.z + LAMP_LEN / 2 + back);
    const rim = keep(new THREE.Mesh(new THREE.TorusGeometry(LAMP_R, 0.007, 8, 24), RIM));
    rim.position.set(s.x, top, s.z + LAMP_LEN + back);
    const lens = keep(new THREE.Mesh(new THREE.CircleGeometry(LAMP_R - 0.004, 20), lensMat));
    lens.name = 'spotLens';
    lens.position.set(s.x, top, s.z + LAMP_LEN + back + 0.002);
    const halo = keep(new THREE.Sprite(haloMat));
    halo.position.set(s.x, top, s.z + LAMP_LEN + back + 0.05);
    halo.scale.setScalar(0.6);
    group.add(stalk, body, rim, lens, halo);
    lenses.push(lens);
  }
  // Where a job by hand points (#1468): the first stalk's foot, where it bolts on, and the first lamp, mounted, wired and aimed.
  const [a] = spots;
  const marks: [string, number, number][] = [['spotStalks', a.y + 0.01, a.z], ['spotLamp', a.y + rise, a.z + LAMP_LEN / 2]];
  for (const [name, y, z] of marks) {
    const mark = new THREE.Object3D();
    mark.name = name;
    mark.position.set(a.x, y, z);
    group.add(mark);
  }
  group.userData.lensMaterial = lensMat;
  group.userData.haloMaterial = haloMat;
  root.add(group);
  model.userData.spotLamps = lenses;
  model.userData.spotGroup = group;
  return group;
}

/**
 * How far a pair being fitted by hand has gone (#1468): { stalks, lamps } shown, or null when no job is on. setSpotlamps reads it each frame.
 */
export function fittingSpotlamps(model: THREE.Object3D, fitting: SpotFitting | null): void {
  const g = model.userData.spotGroup;
  if (g) g.userData.fitting = fitting;
}

/** Shows or hides the pair and sets how brightly it burns (0..1). */
export function setSpotlamps(model: THREE.Object3D, fitted: boolean, level: number): void {
  const g: THREE.Group | undefined = model.userData.spotGroup;
  if (!g) return;
  // A pair being fitted by hand (#1468): shown as far as it has gone, the stalks once bolted on and the lamps once mounted.
  const fitting: SpotFitting | null | undefined = !fitted ? g.userData.fitting : null;
  g.visible = fitted || !!fitting;
  for (const c of g.children) if (c instanceof THREE.Mesh || c instanceof THREE.Sprite) c.visible = !fitting || (c.userData.spotStalk ? fitting.stalks : fitting.lamps);
  const lit = level > 0.02;
  g.userData.lensMaterial.emissive.setHex(lit ? 0xf4f8ff : 0x000000);
  g.userData.lensMaterial.emissiveIntensity = lit ? LENS_GLOW * level : 0;
  g.userData.haloMaterial.opacity = lit ? Math.min(1, 0.85 * level) : 0;
}
