import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { buildTorModel, poseTorDoors, poseTorTailgate } from '../src/vehicle/torModel.ts';
import { TOR_SCUTTLE } from '../src/vehicle/torBody.ts';
import { TOR_LAYOUT } from '../src/vehicle/cabModel.ts';

// The Tor's fittings (#2345): nothing left in the air, nothing its tyres run into, nothing of its inside showing through its panels, and what one that is
// not the farm's leaves out.

const LOCK = (32 * Math.PI) / 180;
const drawn = (m) => {
  let n = 0;
  m.traverse((o) => {
    if (!o.isMesh || o.material.visible === false) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  return n;
};

describe('the Tor’s fittings', () => {
  let model;
  beforeAll(async () => {
    [{ model }] = await buildAllModels(['tor']);
    for (const w of TOR_LAYOUT.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius, w.z);
    model.updateMatrixWorld(true);
  }, 60000);

  it('has nothing in the air: every piece of it touches what holds it, its doors shut and open and its tailgate up and down', () => {
    for (const open of [1, 0]) {
      poseTorDoors(model, { left: open, right: open });
      poseTorTailgate(model, open);
      model.updateMatrixWorld(true);
      const solid = new Set();
      model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo/.test(o.name)) solid.add(o); });
      const links = (o) => { for (let p = o; p; p = p.parent) if (/^(gateChain|dash$|catchLever)/.test(p.name)) return true; return false; }; // its links are laid along their run and not joined; the dials are dash.ts's, their faces a sticker off their housing; the bonnet catch's lever is engineBay.ts's, a pin's width off its plate
      expect(looseParts(model, 0.0015, (o) => links(o) || o.material.transparent || !solid.has(o)), `open ${open}`).toEqual([]);
    }
  }, 60000);

  it('keeps its front tyres clear of the wings and the rails, on its springs and at either lock', () => {
    const hits = [];
    const body = [];
    model.getObjectByName('bodyRoot').traverse((o) => { if (o.isMesh && o.visible && o.material.visible !== false && !o.material.transparent && !/Beam/.test(o.name)) body.push(o); });
    const ray = new THREE.Raycaster();
    for (const w of TOR_LAYOUT.wheels.filter((q) => q.front)) for (const turn of [-LOCK, 0, LOCK]) for (const up of [0, 0.06]) {
      // From the hub's middle out to the tread all round, on both shoulders: nothing of the body in the way.
      for (let a = 0; a < 24; a++) for (const side of [-0.085, 0.085]) {
        const [c, s] = [Math.cos((a / 24) * Math.PI * 2), Math.sin((a / 24) * Math.PI * 2)];
        const at = (r) => new THREE.Vector3(side, s * r, c * r).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(new THREE.Vector3(w.x, w.radius + up, w.z));
        const [from, to] = [at(0.25), at(w.radius)];
        ray.set(from, to.clone().sub(from).normalize());
        ray.far = from.distanceTo(to);
        const hit = ray.intersectObjects(body, false)[0];
        if (hit) hits.push(`${w.name} turned ${turn.toFixed(1)} up ${up} at ${hit.point.toArray().map((v) => v.toFixed(2))} ${hit.object.material.color.getHexString()}`);
      }
    }
    expect([...new Set(hits)].slice(0, 12)).toEqual([]);
  });

  it('has fewer triangles where it isn’t the farm’s own than the model before it (53,252), and none of what nobody sees', () => {
    const other = buildTorModel({ passing: true });
    expect(drawn(other)).toBeLessThan(30000);
    for (const name of ['belt_driver', 'belt_left', 'engineBay']) expect(other.getObjectByName(name), name).toBeFalsy();
    for (const name of ['handlebars', 'riderAnchor', 'doorLeft', 'doorRight', 'tailgate', 'towHitch', 'exhaustTip', 'wingTop']) expect(other.getObjectByName(name), name).toBeTruthy();
    poseTorTailgate(other, 1); // and it still drops, on its chains
  });

  it('has its dash, levers and pedals where a visitor gets out of it beside you, and still no engine', () => {
    const visitor = buildTorModel({ passing: 'visits' });
    for (const name of ['gearLever', 'transferKnob', 'pedalClutch', 'pedalBrake', 'pedalAccel', 'chokeKnob']) expect(visitor.getObjectByName(name), name).toBeTruthy();
    expect(visitor.userData.dash).toBeTruthy();
    expect(visitor.getObjectByName('engineBay')).toBeFalsy();
    expect(drawn(visitor)).toBeLessThan(53252);
  });

  it('keeps what is inside its doors inside them, over the capping', () => {
    const box = new THREE.Box3();
    const door = model.getObjectByName('doorLeft');
    const p = new THREE.Vector3();
    door.traverse((o) => {
      if (!o.isMesh || !/^(1b1c1d|1c1d1e)$/.test(o.material.color?.getHexString() ?? '')) return;
      for (let q = o; q; q = q.parent) if (q.name === 'mirror') return;
      const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
        if (p.y > 1.26 && p.y < 1.32) box.expandByPoint(p);
      }
    });
    expect(box.isEmpty()).toBe(false);
    expect(box.max.x).toBeLessThan(0.768);
  });

  it('keeps its knobs\u2019 rods out of the engine bay with both pushed home', () => {
    for (const name of ['chokeKnob', 'handThrottleKnob']) {
      const knob = model.getObjectByName(name);
      const reach = new THREE.Box3().setFromObject(knob).max.z - knob.getWorldPosition(new THREE.Vector3()).z;
      expect(model.userData.knobZ + reach, name).toBeLessThan(TOR_SCUTTLE.face - 0.01);
    }
  });
});
