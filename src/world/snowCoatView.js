// Puts the snow coat (snowCoat.ts) on the world's meshes once they are built, and keeps the world's uniforms fed from the weather.
import * as THREE from 'three';
import { coatable, coatMaterial, materialKind, snowUniforms, SnowLook, DEFAULT_SNOW_COAT_PARAMS } from './snowCoat.ts';

const box = new THREE.Box3();

const materialsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
const gives = (m) => !!m.emissive && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > 0.05;

/**
 * Coats every mesh under `root` that can take snow. A subtree marked `userData.snowOwn` is left (the ground draws its own, a vehicle has
 * its own uniforms); a mesh under a roof and low is indoors, which `covered(x, z)` tells us (null: none is, and nothing is measured). Returns how
 * many materials were coated. With `standIns` (an array), each mesh is given coated copies of its materials in their place and the swap is
 * pushed there for `putBack`, leaving the game's own materials as they were (#1805).
 * @param {object} root
 * @param {object} uniforms
 * @param {{ covered?: ((x: number, z: number) => boolean) | null, p?: object, standIns?: unknown[] | null }} [options]
 */
export function coatTree(root, uniforms, { covered = () => false, p = DEFAULT_SNOW_COAT_PARAMS, standIns = null } = {}) {
  let coated = 0;
  if (covered) root.updateMatrixWorld(true); // for the indoors box; with no `covered` nothing is measured, and a holder (readyGarmentShaders) must not move what it holds
  const visit = (o) => {
    if (o.userData?.snowOwn) return;
    if (o.isMesh && o.material) {
      let indoors = false;
      const mats = materialsOf(o);
      if (covered && mats.some((m) => coatable({ kind: materialKind(m), skinned: !!o.isSkinnedMesh, transparent: m.transparent, emissive: gives(m) }))) {
        box.setFromObject(o);
        if (!box.isEmpty()) indoors = box.max.y < p.indoorRoof && covered((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
      }
      const worn = mats.slice();
      mats.forEach((m, i) => {
        if (!coatable({ kind: materialKind(m), skinned: !!o.isSkinnedMesh, indoors, transparent: m.transparent, emissive: gives(m) })) return;
        if (!standIns) {
          if (coatMaterial(m, uniforms, p)) coated++;
          return;
        }
        const copy = coatedStandIn(m, uniforms, p);
        if (copy) (worn[i] = copy), coated++;
      });
      if (standIns && worn.some((m, i) => m !== mats[i])) {
        standIns.push({ mesh: o, was: o.material });
        o.material = Array.isArray(o.material) ? worn : worn[0];
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return coated;
}

/**
 * A coated copy of `material` (its own patch and key carried over, its userData copied by hand rather than through JSON, as three's copy does),
 * or null if it can't take the coat. Its programs are the ones the material itself has once coated, and three keeps them after the copy goes.
 */
export function coatedStandIn(material, uniforms, p = DEFAULT_SNOW_COAT_PARAMS) {
  if (material.userData?.snowCoat) return null;
  const data = material.userData;
  material.userData = {};
  let copy;
  try {
    copy = material.clone();
  } finally {
    material.userData = data;
  }
  copy.userData = { ...data };
  for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.hasOwn(material, k)) copy[k] = material[k];
  return coatMaterial(copy, uniforms, p) ? copy : null;
}

/** Each mesh's own materials put back, after `coatTree` with `standIns`. */
export function putBack(standIns) {
  for (let i = standIns.length - 1; i >= 0; i--) standIns[i].mesh.material = standIns[i].was;
  standIns.length = 0;
}

/** The world's snow: one pair of uniforms for everything, fed each frame from the ground's cover. */
export class WorldSnow {
  constructor(params = DEFAULT_SNOW_COAT_PARAMS) {
    this.p = params;
    this.look = new SnowLook(params);
    this.uniforms = snowUniforms(params);
  }

  update(dt, cover) {
    this.look.update(dt, cover);
    this.uniforms.uSnowTops.value = this.look.tops;
    this.uniforms.uSnowWet.value = this.look.wet;
    this.uniforms.uSnowEdge.value = this.p.holdEdge;
  }
}
