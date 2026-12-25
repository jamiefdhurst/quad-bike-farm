import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext, solidBoxes } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The new farm's water gates and the gateway from Hay Meadow (#998), built as the game builds the riverside: textured from the kit and the palette,
// no two faces fighting, no solid block, and the gateway's open leaf solid, so you can't ride through it, with the way through it left clear.

let c;
let boxes;
let riverside;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildRiverside } = await import('../src/world/riverProps.ts');
  c = headlessContext();
  boxes = [];
  c.fixedBox = (x, y, z, hx, hy, hz, rotY = 0) => {
    boxes.push({ x, y, z, hx, hy, hz, rotY });
  };
  buildRiverside(c);
  riverside = c.scene.children.find((o) => o.name === 'riverside');
});

const named = (name) => {
  const out = [];
  riverside.traverse((o) => {
    if (o.name === name) out.push(o);
  });
  return out;
};
const meshesOf = (o) => {
  const out = [];
  o.traverse((m) => m.isMesh && out.push(m));
  return out;
};
/** Whether (x, y, z) is inside the collider `b`, grown by `pad` metres, turned about y as the game turns it. */
const inside = (b, x, y, z, pad = 0) => {
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * Math.cos(b.rotY) - dz * Math.sin(b.rotY);
  const lz = dx * Math.sin(b.rotY) + dz * Math.cos(b.rotY);
  return Math.abs(lx) <= b.hx + pad && Math.abs(y - b.y) <= b.hy + pad && Math.abs(lz) <= b.hz + pad;
};

describe('the water gates where the river crosses a boundary', () => {
  it('builds all three on the new farm', () => {
    expect(named('riverGate')).toHaveLength(3);
  });

  it('is the farm\'s textured timber and cast iron from the palette, not flat colours', () => {
    for (const gate of named('riverGate')) {
      const stuffs = new Set();
      for (const m of meshesOf(gate)) {
        expect(m.material.vertexColors, m.name).toBeFalsy();
        expect(m.material.userData.palette, 'a material taken from the palette').toBeTruthy();
        stuffs.add(m.material.userData.palette);
      }
      expect([...stuffs].sort()).toEqual(['castIron', 'timber']);
      const wood = meshesOf(gate).find((m) => m.material.userData.palette === 'timber');
      expect(wood.material.map, 'the timber has its texture').toBeTruthy();
    }
  });

  it('has no two faces on one plane fighting, and no solid box of 1.5 m or more', () => {
    for (const gate of named('riverGate')) {
      expect(coplanarOverlaps(gate, { textured: true })).toEqual([]);
      expect(solidBoxes(gate).filter((b) => b.sides.every((s) => s >= 1.5))).toEqual([]);
    }
  });

  it('swings its droppers out downstream, east where the river runs, each foot clear of the bank where it ends up', () => {
    // Each gate's own collider (0.2 by 1.8 by its half) says where its pole is: x along the river, z across it.
    const gates = boxes.filter((b) => b.hx === 0.2 && b.hy === 1.8);
    expect(gates).toHaveLength(3);
    const p = new THREE.Vector3();
    for (const g of gates) {
      const gate = named('riverGate').find((o) => {
        const box = new THREE.Box3().setFromObject(o);
        return Math.abs((box.min.z + box.max.z) / 2 - g.z) < 1;
      });
      const wood = meshesOf(gate).find((m) => m.material.userData.palette === 'timber');
      const pos = wood.geometry.getAttribute('position');
      // The droppers' lower halves: well under the pole (never lower than 1.25 m over the water) and away from the posts.
      const low = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(wood.matrixWorld);
        if (Math.abs(p.z - g.z) < g.hz - 0.3 && p.y < g.y - 0.3 + 0.55) low.push(p.clone());
      }
      expect(low.length, 'some dropper hangs under the pole').toBeGreaterThan(20);
      const mean = low.reduce((s, v) => s + v.x, 0) / low.length;
      expect(mean - g.x, 'the droppers\' feet are east of the pole, downstream').toBeGreaterThan(0.05);
      for (const v of low) expect(v.x, 'no foot swung upstream of the pole').toBeGreaterThan(g.x - 0.01);
      for (const v of low.filter((w) => c.heights.brook.waterAt(w.x, w.z) === 0)) {
        expect(v.y, `a foot over the dry bank at ${v.x.toFixed(2)}, ${v.z.toFixed(2)} clears it`).toBeGreaterThan(c.heights.heightAt(v.x, v.z));
      }
    }
  });
});

describe('the gateway from Hay Meadow', () => {
  const leaf = () => named('riverGatewayLeaf')[0];

  it('stands two posts and an open five-bar leaf in the palette\'s timber and cast iron', () => {
    const [gateway] = named('riverGateway');
    expect(gateway).toBeTruthy();
    expect(named('riverGatewayPosts')).toHaveLength(1);
    expect(leaf()).toBeTruthy();
    for (const m of meshesOf(gateway)) expect(['timber', 'castIron']).toContain(m.material.userData.palette);
  });

  it('has no two faces on one plane fighting and no solid box of 1.5 m or more, its leaf looked at square on', () => {
    const [gateway] = named('riverGateway');
    expect(coplanarOverlaps(named('riverGatewayPosts')[0], { textured: true })).toEqual([]);
    // The leaf is hung turned, and the check looks only at faces square to the axes: turn a copy back about its hinge.
    const { x, y, z, yaw } = leaf().userData.hinge;
    const square = leaf().clone(true);
    square.position.set(0, 0, 0);
    square.updateMatrixWorld(true);
    const back = new THREE.Matrix4().makeRotationY(-yaw).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
    for (const m of meshesOf(square)) m.geometry = m.geometry.clone().applyMatrix4(back);
    expect(coplanarOverlaps(square, { textured: true })).toEqual([]);
    expect(solidBoxes(gateway).filter((b) => b.sides.every((s) => s >= 1.5))).toEqual([]);
  });

  it('runs the timber\'s grain along the leaf\'s rails: the texture\'s v runs the length of the top rail\'s broad faces', () => {
    // The bare timber's grain and plank joints run up the texture (along v): on a rail laid along its length they would cross it every quarter metre.
    const wood = meshesOf(leaf()).find((m) => m.material.userData.palette === 'timber');
    const geo = wood.geometry;
    const pos = geo.getAttribute('position');
    const normal = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const { y, yaw } = leaf().userData.hinge;
    const across = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // the leaf's own x, which its broad faces face
    // The top rail's broad faces, 1.14 to 1.26 m up: along the rail the v changes.
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) - y;
      if (h < 1.14 || h > 1.26 || Math.abs(new THREE.Vector3().fromBufferAttribute(normal, i).dot(across)) < 0.9) continue;
      lo = Math.min(lo, uv.getY(i));
      hi = Math.max(hi, uv.getY(i));
    }
    expect(hi - lo, 'v runs the length of the rail').toBeGreaterThan(3);
  });

  it('has a collider across the leaf\'s line, hinge to latch, so you can\'t ride through it', () => {
    const l = leaf();
    const { x, y, z, yaw, len } = l.userData.hinge;
    // Every corner of the leaf's timber is inside a collider (2 cm to spare), and so is its line, at a quad's height, end to end.
    l.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    for (const m of meshesOf(l).filter((o) => o.material.userData.palette === 'timber')) { // (its latch's handle stands out over it, #1492)
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        expect(boxes.some((b) => inside(b, p.x, p.y, p.z, 0.02)), `leaf corner at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
      }
    }
    for (let d = 0.2; d < len; d += 0.25) {
      const lx = x + Math.sin(yaw) * d;
      const lz = z + Math.cos(yaw) * d;
      for (const h of [0.4, 0.9]) expect(boxes.some((b) => inside(b, lx, y + h, lz)), `${d.toFixed(2)} m along at ${h} m`).toBe(true);
    }
  });

  it('hangs the leaf off the post\'s face, its stile and straps clear of the post, on iron hooks that reach out to them', () => {
    const l = leaf();
    l.updateMatrixWorld(true);
    const posts = boxes.filter((b) => b.hx === 0.14 && b.hy === 1.05);
    expect(posts).toHaveLength(2);
    const p = new THREE.Vector3();
    for (const m of meshesOf(l)) {
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        expect(posts.some((b) => inside(b, p.x, p.y, p.z, -0.002)), `leaf at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)} inside a post`).toBe(false);
      }
    }
    // Iron at the hinge's height that touches the hanging post's face: the hooks' arms.
    const { x, y, z } = l.userData.hinge;
    const hanging = posts.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
    const iron = meshesOf(named('riverGatewayPosts')[0]).find((m) => m.material.userData.palette === 'castIron');
    const ipos = iron.geometry.getAttribute('position');
    let touching = 0;
    for (let i = 0; i < ipos.count; i++) {
      p.fromBufferAttribute(ipos, i);
      if (Math.abs(p.y - (y + 0.174)) < 0.05 && inside(hanging, p.x, p.y, p.z, 0.005)) touching++;
    }
    expect(touching, 'the lower hook\'s arm meets the post').toBeGreaterThan(0);
  });

  it('leaves the way through open: nothing solid across the gap\'s middle for 4 m either side of the line', () => {
    const way = c.fields.gateways.find((w) => w.a === 'hay' && w.b === 'brook');
    const mx = (way.pa.x + way.pb.x) / 2;
    const mz = (way.pa.z + way.pb.z) / 2;
    const l = Math.hypot(way.pb.x - way.pa.x, way.pb.z - way.pa.z);
    const ax = (way.pb.x - way.pa.x) / l; // from Hay Meadow's side of the line to Brook Meadow's, the way through
    const az = (way.pb.z - way.pa.z) / l;
    for (let d = -4; d <= 4; d += 0.25) {
      for (const off of [-1, 0, 1]) {
        const px = mx + ax * d - az * off;
        const pz = mz + az * d + ax * off;
        const ground = c.heights.heightAt(px, pz);
        expect(boxes.some((b) => inside(b, px, ground + 0.6, pz)), `${d} m through, ${off} m off the middle`).toBe(false);
      }
    }
  });
});
