import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllGirls } from './helpers/girlModels.js';
import { dress } from './helpers/clothesThrough.js';
import { ClothWind } from '../src/npc/clothWindView.js';
import { OUTFITS } from '../src/npc/outfit.js';
import { CHARACTERS } from '../src/npc/characters.js';

// The open plaid's fronts on the real model (#188): its meshes weighted to the two bones, the material patched, and in a gale the
// hem blown out from her, never in.

let jess;
let base;
beforeAll(async () => {
  [jess] = await buildAllGirls({ paint: true, only: 'jess' });
  base = OUTFITS[CHARACTERS.find((c) => c.id === 'jess').params.outfit];
}, 60000);

const tagged = (rig) => (rig.outfitParts ?? []).filter((m) => m.userData.openFront).map((m) => m.name);

/** Her in a gale at her back for two seconds; returns the cloth wind. */
function blow(rig, strength = 3, heading = 0) {
  const cloth = new ClothWind(rig);
  rig.hairAir = () => ({ wind: { heading, strength }, sheltered: false });
  for (let i = 0; i < 120; i++) cloth.update(1 / 60);
  return cloth;
}

/** Each weighted point of the mesh as the shader turns it, and where it was, in her body frame. */
function flapped(cloth, mesh) {
  const pos = mesh.geometry.attributes.position;
  const W = mesh.geometry.attributes.flapW;
  const [ml, mr] = cloth.uniform.value;
  const p = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const metres = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld).x; // her bind pose is in the model's units
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    const [wl, wr] = [W.getX(i), W.getY(i)];
    if (wl + wr < 0.3) continue;
    p.fromBufferAttribute(pos, i);
    a.copy(p).applyMatrix4(ml).sub(p).multiplyScalar(wl);
    b.copy(p).applyMatrix4(mr).sub(p).multiplyScalar(wr);
    const moved = p.clone().add(a).add(b);
    out.push({ from: cloth.frame.toBody(p), to: cloth.frame.toBody(moved), metres: a.clone().add(b).length() * metres, side: wl >= wr ? 0 : 1 });
  }
  return out;
}

describe('cloth in the wind, on the model (#188)', () => {
  it('weights the open plaid, its placket and its buttons, and patches their materials', async () => {
    await dress(jess.rig, base, 'plaidOpen');
    expect(tagged(jess.rig).sort()).toEqual(['plaid', 'plaidButtons', 'plaidPlacket']); // not its collar, nor her polo
    const cloth = blow(jess.rig);
    expect(cloth.meshes.length).toBe(3);
    for (const m of cloth.meshes) {
      expect(m.geometry.attributes.flapW, m.name).toBeTruthy();
      expect(m.material.userData.clothWind, m.name).toBe(true);
    }
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    cloth.meshes[0].material.onBeforeCompile(shader, null);
    expect(shader.uniforms.flapM).toBe(cloth.uniform);
    expect(shader.vertexShader).toMatch(/flapW\.x \* \(\(flapM\[0\][\s\S]*#include <skinning_vertex>/);
  });

  it('in a gale the fronts blow out from her, the hem most, and never in', async () => {
    await dress(jess.rig, base, 'plaidOpen');
    const cloth = blow(jess.rig);
    expect(Math.min(...cloth.openDeg)).toBeGreaterThan(5);
    const shell = cloth.meshes.find((m) => m.name === 'plaid');
    const points = flapped(cloth, shell);
    expect(points.length).toBeGreaterThan(20);
    expect(Math.max(...points.map((q) => q.metres))).toBeGreaterThan(0.03);
    // Round her middle (the line from her hips to her neck), no point comes closer than it hung: a few millimetres at most.
    const unit = cloth.frame.unit * new THREE.Vector3().setFromMatrixScale(shell.matrixWorld).x;
    let worst = 0;
    for (const { from, to } of points) worst = Math.max(worst, (Math.hypot(from.x, from.z) - Math.hypot(to.x, to.z)) * unit);
    expect(worst).toBeLessThan(0.004);
  });

  it('blown from behind or riding into it, each front goes out to her own side', async () => {
    await dress(jess.rig, base, 'plaidOpen');
    for (const heading of [0, Math.PI]) {
      const cloth = blow(jess.rig, 3, heading); // at her back, then in her face, as riding into still air
      const points = flapped(cloth, cloth.meshes.find((m) => m.name === 'plaid'));
      for (const side of [0, 1]) {
        const mine = points.filter((q) => q.side === side);
        const out = mine.reduce((t, q) => t + (q.to.x - q.from.x), 0) / mine.length;
        expect(out * (side === 0 ? 1 : -1), `heading ${heading}, side ${side}`).toBeGreaterThan(0.005);
      }
    }
  });

  it('a shirt buttoned, or open under a jumper, has nothing to blow', async () => {
    await dress(jess.rig, base, 'plaid');
    expect(tagged(jess.rig)).toEqual([]);
    expect(blow(jess.rig).openDeg).toBe(null);
    const { restyle, withJumper } = await import('../src/npc/outfit.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    restyle(jess.rig, withJumper(base, '#5a4636'), completeStyle({ kind: 'plaid', plaidOpen: true }));
    expect(tagged(jess.rig)).toEqual([]);
  });

  it('still under a roof, however hard it blows', async () => {
    await dress(jess.rig, base, 'plaidOpen');
    const cloth = new ClothWind(jess.rig);
    jess.rig.hairAir = () => ({ wind: { heading: 0, strength: 3 }, sheltered: true });
    for (let i = 0; i < 60; i++) cloth.update(1 / 60);
    expect(Math.max(...cloth.openDeg)).toBe(0);
  });
});
