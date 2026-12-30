import * as THREE from 'three';
import { cableGeometry } from '../world/kits/cables.ts';
import type { MatSet } from './detail/parts.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { mesh } from './tz65Detail.ts';

// Two things of the old bike's that aren't off its photos: the plain arc of a fender the farm bike's are made of, and the contact breaker under the magneto
// cover, made for the job that sets its gap (#1458). The rest of the bike is in ploverPanels.ts, ploverChassis.ts, ploverEngine.ts and ploverBars.ts.

const DEG = Math.PI / 180;
/** Brown moulding, of the plug's cap and the points' heel. */
export const BAKELITE = paletteMaterial('plastic', { colour: 0x3a211a });

// Fenders ----------------------------------------------------------------------

/**
 * A fender: a crowned strip of width `width` swept on an arc of radius `r` about the axle, from angle `from` to `to` degrees (0 straight up,
 * forward positive), with a valance `flange` deep down each side. In the axle's frame (the arc lies in the y-z plane, centred on the origin).
 */
export function fenderGeometry(
  { r, width, flange, from, to }: { r: number; width: number; flange: number; from: number; to: number },
  steps = 24,
): THREE.BufferGeometry {
  const hw = width / 2;
  const profile = [[-hw, -flange], [-hw, -0.003], [-hw * 0.5, 0.004], [0, 0.007], [hw * 0.5, 0.004], [hw, -0.003], [hw, -flange]];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (from + ((to - from) * i) / steps) * DEG;
    for (const [x, d] of profile) pos.push(x, Math.cos(a) * (r + d), Math.sin(a) * (r + d));
  }
  const n = profile.length;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The contact breaker under the magneto cover (#1458), on the magneto's back plate, in a group named `points` at the contacts, +x out of
 * the crankcase: the back plate, the cam on the crank's end with its lobe, the fixed contact's plate with its locking screw and slot, the
 * moving arm on its pivot with its fibre heel on the cam and its spring strip, the two contacts and the gap between them, the condenser
 * and its lead, and the low-tension lead out through its grommet. Hidden by the cover until a job takes it off.
 */
export function buildPloverPoints(MAT: MatSet, mg: { x: number; y: number; z: number; r: number }): THREE.Group {
  const g = new THREE.Group();
  g.name = 'points';
  g.userData.keep = true; // its parts keep their names, unmerged (they are what the job works on)
  const at: [number, number, number] = [mg.x - 0.004, mg.y + 0.024, mg.z - 0.002]; // the contacts, a little above the cam
  g.position.set(...at);
  const fibre = BAKELITE;
  const tungsten = paletteMaterial('castIron', { colour: 0x8e8b86 });
  const steel = MAT.engineDark;
  const yx = <G extends THREE.BufferGeometry>(geo: G): G => geo.rotateZ(Math.PI / 2); // a cylinder's axis along x, out of the case
  // The back plate, sunk 2 mm into the crankcase's face, and the cam on the crank's end in its middle, its lobe at the top.
  const plate = paletteMaterial('castIron', { colour: 0x8e8b86 }); // cast alloy, dulled and oily
  const plateGeo = yx(new THREE.CylinderGeometry(0.058, 0.058, 0.009, 24)).translate(-0.0045 - 0.006 + 0.0015, -0.024, 0.002);
  mesh(plateGeo, plate, g, 'pointsPlate');
  mesh(yx(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 14)).translate(0.001, -0.024, 0.002), steel, g, 'pointsCam');
  mesh(new THREE.BoxGeometry(0.012, 0.006, 0.008).translate(0.001, -0.0155, 0.002), steel, g, 'pointsLobe');
  // The fixed contact's plate, its locking screw and the slot you lever it round by, and its contact.
  mesh(new THREE.BoxGeometry(0.003, 0.012, 0.024).translate(-0.0005, 0.002, 0.012), steel, g, 'pointsFixedPlate');
  mesh(yx(new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 10)).translate(0.0025, 0.002, 0.019), MAT.chrome, g, 'pointsScrew');
  mesh(new THREE.BoxGeometry(0.0012, 0.0009, 0.0055).translate(0.0041, 0.002, 0.019), steel, g, 'pointsScrewSlot'); // sunk into the head
  mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.003, 10).rotateX(Math.PI / 2).translate(0.003, 0, 0.0035), tungsten, g, 'pointsFixedContact');
  // The moving arm on its pivot post, its fibre heel down on the cam, the spring strip back to the post, and its contact facing the fixed one.
  mesh(yx(new THREE.CylinderGeometry(0.0025, 0.0025, 0.01, 8)).translate(0.001, -0.012, -0.03), MAT.chrome, g, 'pointsPivot');
  const arm = new THREE.BoxGeometry(0.0025, 0.0035, 0.036);
  const armMesh = mesh(arm, steel, g, 'pointsArm');
  armMesh.position.set(0.003, -0.006, -0.014);
  armMesh.rotation.x = Math.atan2(0.012, 0.03);
  mesh(new THREE.BoxGeometry(0.004, 0.005, 0.005).translate(0.003, -0.012, -0.0005), fibre, g, 'pointsHeel');
  mesh(new THREE.BoxGeometry(0.0012, 0.009, 0.03).translate(0.0045, -0.004, -0.017), steel, g, 'pointsSpring');
  mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.003, 10).rotateX(Math.PI / 2).translate(0.003, 0, 0.0001), tungsten, g, 'pointsMovingContact');
  // The condenser clamped below, its lead to the arm's spring, and the low-tension lead out through the grommet at the plate's foot.
  mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.022, 12).rotateX(Math.PI / 2).translate(0.002, -0.052, 0.022), MAT.alloy, g, 'pointsCondenser');
  mesh(new THREE.BoxGeometry(0.003, 0.004, 0.012).translate(0.0005, -0.046, 0.022), steel, g, 'pointsCondenserClamp');
  mesh(cableGeometry([[0.003, -0.052, 0.011], [0.006, -0.03, -0.01], [0.0055, -0.008, -0.027]], 0.0011, { sag: 0.004, steps: 3, radial: 4 }), MAT.rubber, g, 'pointsCondenserLead');
  mesh(cableGeometry([[0.0055, -0.009, -0.029], [0.004, -0.04, -0.035], [0.0, -0.075, -0.03]], 0.0014, { sag: 0.004, steps: 3, radial: 4 }), MAT.rubber, g, 'pointsLead');
  mesh(yx(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10)).translate(-0.001, -0.075, -0.03), MAT.rubber, g, 'pointsGrommet');
  g.traverse((o) => (o.userData.comesOff = true)); // under the cover: no rust patches
  return g;
}
