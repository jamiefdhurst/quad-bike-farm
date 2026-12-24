import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { STOP } from '../src/world/bayKit.ts';
import { PIT_KERB, PIT_TREAD, PIT_RISE, PIT_STEPS, PIT_DRUM } from '../src/workshop/pitShape.ts';
import { buildAllModels, fakeCanvas } from './helpers/vehicleModels.js';

// #1423: Jamie, with the Vauclair parked over the inspection pit: "The pit needs to be further back in the bay, as I wouldn't be able to get
// down it right now based on how the Vauclair sits on it. The rail is also going through the car body. Drum is also clipping through slightly."
// Each of the farm's vehicles is parked along the big bay both ways round, in its middle and driven in to the wheel stop, and nothing of the
// pit's rail or drum may rise into it, and the head of the steps stands clear of it.

const L = { ...LAYOUT, ...LAYOUT.barnLocal };
const pit = L.shed.pit;
const bay = L.bay2;
const STOP_FACE = bay.x - bay.halfX + 0.3 + STOP.w; // the wheel stop's face towards the doors (bayKit.ts `bayPlaces`)
const STEP_ROOM = 0.3; // m of floor between the head of the steps and a parked vehicle's end, to step down beside it

let models;
let pitGroup;
const part = (name) => pitGroup.getObjectByName(name);

/** A part of a vehicle you could touch: drawn, and not a headlight's beam (a long cone of light ahead of it). */
function solid(o) {
  if (!o.isMesh || /beam/i.test(o.name)) return false;
  if (o.material?.type === 'MeshBasicMaterial' && o.material.transparent) return false; // a lamp's cone of light
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The box round a vehicle's solid parts. */
function bodyBox(g) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3();
  g.traverse((o) => {
    if (solid(o)) box.union(new THREE.Box3().setFromObject(o, true));
  });
  return box;
}

/** A vehicle's model stood on the floor (y 0, the pit's frame) along the bay, turned by `yaw` and with its middle at `x`. */
function park(model, yaw, x) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(model); // taken from wherever it stood last: each parking is looked at in turn
  inner.rotation.y = yaw;
  g.add(inner);
  const box = bodyBox(g);
  g.position.set(x - (box.min.x + box.max.x) / 2, -box.min.y, bay.z - (box.min.z + box.max.z) / 2);
  g.updateMatrixWorld(true);
  return g;
}

/** Where its tyres touch the floor furthest towards -x (its lowest points). */
function frontContact(g) {
  let min = Infinity;
  const v = new THREE.Vector3();
  g.traverse((o) => {
    if (!solid(o) || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y < 0.02 && v.x < min) min = v.x;
    }
  });
  return min;
}

/** Every way the bay is used: each vehicle both ways round, in the bay's middle and driven in until its wheels meet the stop. */
function parkings() {
  const out = [];
  for (const { id, model } of models) {
    model.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(model, true);
    const along = b.max.z - b.min.z >= b.max.x - b.min.x ? Math.PI / 2 : 0; // its length along the bay
    for (const [way, yaw] of [['nose in', along], ['backed in', along + Math.PI]]) {
      for (const stop of [false, true]) out.push({ id, model, yaw, stop, how: `${way}, ${stop ? 'against the wheel stop' : "in the bay's middle"}` });
    }
  }
  return out;
}

/** The parking stood in place: its group, at the floor of the bay. */
function place(c) {
  const g = park(c.model, c.yaw, bay.x);
  if (c.stop) {
    g.position.x += STOP_FACE + 0.15 - frontContact(g); // a tyre's contact sits about 15 cm behind a 10 cm stop it is up against
    g.updateMatrixWorld(true);
  }
  return g;
}

/** The lowest the vehicle comes over (x, z), from a ray up from under the floor, or Infinity where nothing of it is overhead. */
const ray = new THREE.Raycaster();
ray.camera = new THREE.PerspectiveCamera(); // a sprite (a dash light) asks for one, and is never solid
function undersideAt(g, x, z) {
  ray.set(new THREE.Vector3(x, -1, z), new THREE.Vector3(0, 1, 0));
  const hit = ray.intersectObject(g, true).find((h) => solid(h.object));
  return hit ? hit.point.y : Infinity;
}

/** Where a vehicle meets a part: the points under it whose part's top is above the vehicle's underside there. */
function clashes(g, name) {
  const obj = part(name);
  const pb = new THREE.Box3().setFromObject(obj, true);
  const vb = bodyBox(g);
  if (pb.min.x > vb.max.x || pb.max.x < vb.min.x || pb.min.z > vb.max.z || pb.max.z < vb.min.z) return [];
  const out = [];
  const step = 0.05;
  for (let x = pb.min.x; x <= pb.max.x + 1e-6; x += step) {
    for (let z = pb.min.z; z <= pb.max.z + 1e-6; z += step) {
      const under = undersideAt(g, x, z);
      if (under < pb.max.y) out.push(`(${x.toFixed(2)}, ${z.toFixed(2)}) under ${under.toFixed(2)} m`);
    }
  }
  return out;
}

describe('the inspection pit clear of a vehicle parked over it (#1423)', () => {
  let cases;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildPit } = await import('../src/workshop/shedModels.ts');
    pitGroup = buildPit(pit).group;
    pitGroup.position.set(pit.x, 0, pit.z);
    pitGroup.rotation.y = pit.yaw ?? 0;
    pitGroup.updateMatrixWorld(true);
    models = await buildAllModels();
    cases = parkings();
    if (process.env.PIT_DEBUG) for (const c of cases) { const b = bodyBox(place(c)); console.log(c.id, c.how, b.min.x.toFixed(2), b.max.x.toFixed(2), b.max.y.toFixed(2)); }
  }, 240_000);

  it('keeps the rail and the drum out of every vehicle parked in the bay', () => {
    expect(part('pitRail')).toBeTruthy();
    expect(part('pitDrum')).toBeTruthy();
    const bad = [];
    for (const c of cases) {
      const g = place(c);
      for (const name of ['pitRail', 'pitDrum']) {
        const hit = clashes(g, name);
        if (hit.length) bad.push(`${c.id} ${c.how}: the ${name} meets it at ${hit.length} points, as ${hit[0]}`);
      }
    }
    expect(bad).toEqual([]);
  }, 240_000);

  it('stands the head of the steps clear of every parked vehicle, with room to step down beside it', () => {
    const head = pit.x + pit.halfX + PIT_KERB; // the steps are at the +x end, towards the doors
    const bad = [];
    for (const c of cases) {
      const vb = bodyBox(place(c));
      if (vb.max.x + STEP_ROOM > head) bad.push(`${c.id} ${c.how}: its end at x ${vb.max.x.toFixed(2)}, the steps' head at ${head.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  });

  it('stands both of the rail\'s posts on one side of the pit\'s middle, and nothing over the steps\' width above the top tread', () => {
    const rail = part('pitRail');
    const posts = rail.children.filter((o) => o.name === 'pitRailPost');
    expect(posts.length).toBe(2);
    const sides = posts.map((p) => Math.sign(new THREE.Vector3().setFromMatrixPosition(p.matrixWorld).z - pit.z));
    expect(sides[0]).not.toBe(0);
    expect(sides[1]).toBe(sides[0]);
    // Over the steps, from the head of the pit to the foot of the last tread and across their width between the cover's ledges (PIT_DRUM), a
    // look straight down meets nothing of the pit higher than the top tread and its nosing.
    const over = [];
    const down = new THREE.Raycaster();
    const across = pit.halfZ - PIT_DRUM.ledge - 0.01;
    for (let x = pit.halfX - PIT_TREAD * PIT_STEPS + 0.02; x < pit.halfX - 0.01; x += 0.04) {
      for (let z = -across; z <= across + 1e-6; z += 0.04) {
        down.set(new THREE.Vector3(pit.x + x, 3, pit.z + z), new THREE.Vector3(0, -1, 0));
        const hit = down.intersectObject(pitGroup, true)[0];
        if (hit && hit.point.y > -PIT_RISE + 0.02) over.push(`${hit.object.name || hit.object.parent?.name || 'a mesh'} at (${x.toFixed(2)}, ${z.toFixed(2)}), ${hit.point.y.toFixed(2)} m`);
      }
    }
    expect(over).toEqual([]);
  });

  it('runs the cover\'s last slat onto the drum, within 2 cm', () => {
    const drum = part('pitDrumBarrel');
    expect(drum).toBeTruthy();
    const db = new THREE.Box3().setFromObject(drum, true);
    const centre = db.getCenter(new THREE.Vector3());
    const r = (db.max.y - db.min.y) / 2;
    const lead = part('pitCoverLead'); // the slats that always run from the cover's end onto the drum
    expect(lead).toBeTruthy();
    const last = lead.children.at(-1);
    const end = new THREE.Box3().setFromObject(last, true).getCenter(new THREE.Vector3());
    const gap = Math.abs(Math.hypot(end.x - centre.x, end.y - centre.y) - r);
    expect(gap).toBeLessThan(0.02 + 0.01); // its middle sits on the drum's wound face, within 2 cm (and half its own thickness)
  });
});
