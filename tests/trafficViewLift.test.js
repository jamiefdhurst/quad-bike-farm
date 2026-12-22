import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { TrafficView } from '../src/visitors/trafficView.ts';
import { LANE_TARMAC_LIFT } from '../src/world/props.ts';

const body = () => ({ object: new THREE.Object3D(), spec: { offset: -0.35, layout: {} }, wheels: [], spun: 0, lit: 0 });
const place = (view, d) => {
  const b = body();
  view.place(b, { yaw: 0, speed: 0, ...d }, 0, 0.016);
  return b.object.position.y;
};

describe('vehicles on the lane', () => {
  it('stand on the tarmac, not sunk into the ground under it', () => {
    const lane = { x: 206.4, halfWidth: 2.3 };
    const view = new TrafficView(new THREE.Scene(), () => 10, null, null, (x) => (Math.abs(x - lane.x) < lane.halfWidth ? LANE_TARMAC_LIFT : 0));
    expect(place(view, { x: lane.x, z: 0 }) - place(view, { x: lane.x - 20, z: 0 })).toBeCloseTo(LANE_TARMAC_LIFT, 6);
  });

  it('stand on the ground when nothing is laid on it', () => {
    const view = new TrafficView(new THREE.Scene(), () => 10, null);
    expect(place(view, { x: 5, z: 0 })).toBeCloseTo(10.35, 6);
  });
});

describe('the parcel at the barn door (#2038)', () => {
  it('is the one parcel made at load, moved there each time, never one built in play', () => {
    const scene = new THREE.Scene();
    const view = new TrafficView(scene, () => 10, null);
    const made = view.parcel;
    const geometries = [];
    made.traverse((o) => { if (o.isMesh) geometries.push(o.geometry); });
    view.addParcel(1, 2, 0.5);
    view.addParcel(3, 4, 0.4); // a second delivery: only the latest stays
    expect(view.parcels).toEqual([made]);
    expect(scene.children.filter((c) => c === made)).toHaveLength(1);
    expect(made.position.x).toBe(3);
    expect(made.position.y).toBe(10);
    expect(made.rotation.y).toBeCloseTo(0.4);
    const now = [];
    made.traverse((o) => { if (o.isMesh) now.push(o.geometry); });
    expect(now).toEqual(geometries);
    view.clearParcel();
    expect(view.parcels).toEqual([]);
    expect(made.parent).toBe(null);
  });
});
