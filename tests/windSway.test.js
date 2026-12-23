import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { swayMaterials } from '../src/effects/windSway.ts';

// The wind's lean in the vertex shader (windSway.ts): the instanced hedges and oaks, and since #955 a tree that is one mesh of its own (a landmark).

/** What the patched material's vertex shader comes out as, from a stand-in with the two chunks the patch finds. */
function compiled(m) {
  const shader = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}' };
  m.onBeforeCompile(shader, null);
  return shader;
}

describe('leaning in the wind', () => {
  it('leans an instanced tree from its instance\'s foot and one that is not instanced from its own', () => {
    const m = new THREE.MeshLambertMaterial();
    swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), m), 'tree', 8);
    const { vertexShader, uniforms } = compiled(m);
    expect(vertexShader).toContain('#ifdef USE_INSTANCING');
    expect(vertexShader).toContain('#else');
    expect(vertexShader).toContain('modelMatrix[3].y');
    expect(Object.keys(uniforms).sort()).toEqual(['uSwayMetres', 'uWindDir', 'uWindPush', 'uWindTime']);
    expect(m.userData.sway).toBe('tree');
  });

  it('patches a material once however many trees share it: a second patch would declare the uniforms twice and the shader would not compile', () => {
    const m = new THREE.MeshLambertMaterial();
    swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), m), 'tree', 8);
    swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), m), 'tree', 8);
    const { vertexShader } = compiled(m);
    expect(vertexShader.match(/uniform vec2 uWindDir;/g)).toHaveLength(1);
  });

  it('keeps a material with a program of its own apart from the plain ones that sway, and the plain ones as they were', () => {
    const own = new THREE.MeshLambertMaterial();
    own.customProgramCacheKey = () => 'crownLeaves';
    const plain = new THREE.MeshLambertMaterial();
    swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), [own, plain]), 'tree', 8);
    expect(own.customProgramCacheKey()).toBe('crownLeaves|swaytree/8');
    expect(plain.customProgramCacheKey()).toBe('swaytree/8');
  });
});
