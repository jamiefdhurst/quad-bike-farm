import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { RACER_WHEELS } from '../src/vehicle/racerBody.ts';
import { ADDER_CAP, ventEdge } from '../src/vehicle/adderDeck.ts';
import { ADDER_RADIATOR, adderHoses, adderPipe } from '../src/vehicle/adderChassis.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { carcassProfile } from '../src/vehicle/detail/tread.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { isSmallPart } from '../src/world/farDetail.ts';

// The Adder held to the real machine it was measured off (#2335), as the Hornet is (tests/hornetShape.test.js): points marked in two or more of the
// photos of one restored machine and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the
// maker's own sizes. Its rule is the wheelbase: the game's 1.24 m to the book's 1.280, so every length here is the real one's times 0.969.

const NEAR = 0.02;
const SCALE = 1.24 / 1.280;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the nose's bottom corner", 'nose', [0.095, 0.581, 0.764]],
  ['the screw in its chin', 'nose', [0.078, 0.603, 0.770]],
  ["its opening's bottom corner", 'nose', [0.086, 0.683, 0.656]],
  ["its opening's top corner", 'nose', [0.083, 0.834, 0.502]],
  ["the blue top's back corner", 'nose', [0.095, 0.889, 0.310]],
  ['the join across the blue, half way down its side', 'nose', [0.134, 0.799, 0.403]],
  ['the seam beside the nose, half way', 'tank', [0.113, 0.667, 0.641]],
  ["the front moulding's tip", 'tank', [0.100, 0.590, 0.757]],
  ["the tank's shoulder by the bars", 'tank', [0.093, 0.889, 0.305]],
  ["the front mudguard's outer corner", 'fender_fl', [0.479, 0.655, 0.351]],
  ["the front mudguard's foot", 'fender_fl', [0.440, 0.545, 0.262]],
  ["the front mudguard's lip ahead", 'fender_fl', [0.382, 0.704, 0.438]],
  ['the split under the seat, at its foot', 'tank', [0.143, 0.669, -0.020]],
  ["the seat's front, on the tank", 'seat', [0, 0.912, 0.072]],
  ["the seat's lowest corner", 'seat', [0.138, 0.644, -0.197]],
  ["the seat's back corner", 'seat', [0.176, 0.817, -0.643]],
  ["the seat's widest, at the side", 'seat', [0.232, 0.845, -0.570]],
  ['the point of the side behind the engine', 'fender_rl', [0.142, 0.500, -0.277]],
  ["the rear mudguard's front lip", 'fender_rl', [0.445, 0.568, -0.270]],
  ["the rear mudguard's back corner", 'fender_rl', [0.454, 0.797, -0.652]],
  ["the tail's edge in the middle", 'tail', [0, 0.803, -0.717]],
  ['the bumper, at its end', 'bumper', [0.173, 0.559, 0.731]],
  ["the lower arm's front bolt", 'frameTubes', [0.104, 0.302, 0.695]],
  ["the upper arm's front bolt", 'frameFittings', [0.109, 0.426, 0.686]],
  ["the grab loop's back corner", 'frameTubes', [0.133, 0.780, -0.880]],
  ['the heel guard, at its outside', 'frameTubes', [0.445, 0.400, -0.285]],
  ['the heel guard, underneath', 'frameTubes', [0.330, 0.275, -0.130]],
  ['the tube down behind the engine', 'frameTubes', [0.075, 0.585, -0.118]],
];

let model;
let layout;
beforeAll(async () => {
  const built = (await buildAllModels(['adder'])).find((m) => m.id === 'adder');
  model = built.model;
  layout = built.layout;
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
const at = (p) => part('bodyRoot').localToWorld(new THREE.Vector3(...p));

/** How far a mesh's surface is from a point in the world. */
function distance(mesh, p) {
  const local = mesh.worldToLocal(p.clone());
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const t = new THREE.Triangle();
  const hit = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    t.setFromAttributeAndIndices(g.attributes.position, i, i + 1, i + 2);
    best = Math.min(best, t.closestPointToPoint(local, hit).distanceTo(local));
  }
  return best;
}

describe("the Adder's shape", () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    for (const s of [1, -1]) {
      const mesh = part(name.startsWith('fender') && s < 0 ? `${name.slice(0, -1)}r` : name);
      expect(mesh, name).toBeTruthy();
      expect(distance(mesh, at([s * x, y, z])), s > 0 ? 'left' : 'right').toBeLessThan(NEAR);
    }
  });

  it("is the maker's own length, height and wheelbase, and as wide as its fixed wheels make it", () => {
    const box = (names) => names.reduce((b, n) => b.union(new THREE.Box3().setFromObject(part(n))), new THREE.Box3());
    // From the front of the front tyres, which stand out ahead of the bumper, to the back of the grab loop.
    expect(layout.wheels[0].z - layout.wheels[2].z).toBeCloseTo(1.280 * SCALE, 6);
    expect(Math.abs(layout.wheels[0].z + RACER_WHEELS.radius - box(['frameTubes']).min.z - 1.830 * SCALE), 'length').toBeLessThan(NEAR);
    // Its track and its tyres are the physics's (#235) and are not moved: over them it is 8 cm wider than the book's 1.175 m comes to.
    expect(2 * Math.abs(layout.wheels[2].x) + RACER_WHEELS.rear - 1.175 * SCALE, 'width').toBeLessThan(0.08);
    // Its bars are where the riders' hands are: the top of what is on them, the grips' ends, over the ground it stands on.
    const top = part('bodyRoot').worldToLocal(new THREE.Vector3(0, box(['gripLeft', 'headlightHousing', 'crossbar']).max.y, 0)).y - (RACER_WHEELS.y - RACER_WHEELS.radius);
    expect(Math.abs(1.105 * SCALE - top), 'height').toBeLessThan(NEAR);
  });

  /** Everything drawn, for a ray to meet. */
  const solid = () => { const all = []; model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo|Underside/.test(o.name)) all.push(o); }); return all; };

  it('has its radiator behind the nose, steaming out of the top opening in front of its cap', () => {
    const spec = QUAD_SPECS.find((s) => s.id === 'adder');
    expect(spec.radiatorAt).toEqual(ADDER_RADIATOR.steam);
    const cap = part('bodyRoot').worldToLocal(part('radiatorCap').getWorldPosition(new THREE.Vector3()));
    expect(new THREE.Vector3(...ADDER_RADIATOR.cap).distanceTo(cap)).toBeLessThan(0.001);
    const steam = new THREE.Vector3(...Object.values(spec.radiatorAt));
    expect(steam.distanceTo(cap)).toBeLessThan(0.09);
    // Straight back from in front of the nose, below its top slat, what a ray meets after the mesh is the radiator's own metal or the dark round it.
    const line = ventEdge();
    const metal = solid().filter((o) => o.material.color?.getHex() === 0x45484b);
    const fins = Array.from({ length: 30 }, (_, i) => new THREE.Raycaster(at([0.02, line[3][1] + 0.1 + i * 0.001, line[3][2] + 0.1]), new THREE.Vector3(0, -1, -1).normalize(), 0, 0.3).intersectObjects(metal, false).length);
    expect(fins.filter(Boolean).length, "the radiator's fins, with gaps between them").toBeGreaterThan(3);
    // The two hoses reach it: each clip is on rubber.
    const rubber = solid().filter((o) => o.material.color?.getHex() === 0x171717);
    for (const mark of ['hoseClip', 'thermostatHousing']) expect(Math.min(...rubber.map((m) => distance(m, part(mark).getWorldPosition(new THREE.Vector3())))), mark).toBeLessThan(0.02);
  });

  it('shows nothing through the mesh in its nose but what is dark, right to the edges of the opening', () => {
    const line = ventEdge();
    const near = solid().filter((o) => [0x0a0a0a, 0x45484b, 0x1d1e1f].includes(o.material.color?.getHex()));
    const far = near.filter((o) => !isSmallPart(o) && !o.userData.farOff); // and from where the far detail has left out its wires and fins
    for (const dark of [near, far]) for (const s of [1, -1]) for (const u of [0.02, 0.5, 0.97]) for (let i = 0; i < line.length; i++) {
      const [x, y, z] = line[i];
      const y0 = i === 0 ? y - 0.003 : i === line.length - 1 ? y + 0.003 : y;
      const ray = new THREE.Raycaster(at([s * x * u, y0 + 0.05, z + 0.05]), new THREE.Vector3(0, -1, -1).normalize(), 0, 0.3);
      expect(ray.intersectObjects(dark, false).length, `${s * u} across, row ${i}`).toBeGreaterThan(0);
    }
  });

  it('leaves nothing standing on a part that is left out far away: its panels and lamp stay, and the head goes with its barrel', () => {
    const gone = (m) => isSmallPart(m) || !!m.userData.farOff;
    expect([gone(part('cylinder')), gone(part('cylinderHead'))]).toEqual([true, true]);
    for (const name of ['decals', 'tank', 'nose', 'fender_rl', 'fender_rr', 'fender_fl', 'headlightHousing', 'headlightReflector']) {
      const all = model.getObjectsByProperty('name', name);
      expect(all.length, name).toBeGreaterThan(0);
      for (const m of all) expect(name === 'decals' ? isSmallPart(m) : gone(m), name).toBe(false);
    }
  });

  it('has its filler cap standing in its bowl, and a mark for each boot on the pegs and on the rear mudguards', () => {
    const mid = part('tankCap').getWorldPosition(new THREE.Vector3());
    const drop = (dx) => new THREE.Raycaster(mid.clone().add(new THREE.Vector3(dx, 1, 0)), new THREE.Vector3(0, -1, 0)).intersectObjects(solid(), false)[0];
    expect(drop(0.022).object.name).toBe('tankCap');
    expect(drop(0.066).object.name, 'and the tank round that').toBe('tank');
    for (const [anchor, names] of [['riderAnchor', ['pegLeft', 'pegRight']], ['pillionAnchor', ['fender_rl', 'fender_rr']]]) for (const side of ['L', 'R']) {
      const foot = part(footMarkName(anchor, side)).getWorldPosition(new THREE.Vector3());
      const under = [];
      for (const dx of [0, 0.004, 0.008]) for (const dz of [-0.021, -0.019, 0, 0.019, 0.021]) {
        under.push(...new THREE.Raycaster(foot.clone().add(new THREE.Vector3(dx, 0.1, dz)), new THREE.Vector3(0, -1, 0)).intersectObjects(names.map(part), false).slice(0, 1).map((h) => h.point.y));
      }
      expect(Math.abs(foot.y - Math.max(...under)), `${anchor} ${side}`).toBeLessThan(0.010);
    }
  });

  it('leaves only a finger of dark between the tank and the blue for you to look down into, and a rubber ring round its cap', () => {
    const all = solid();
    const eye = part('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const first = (p) => new THREE.Raycaster(eye, at(p).sub(eye).normalize()).intersectObjects(all, false)[0].object;
    for (const x of [0, 0.03, -0.03, 0.06, -0.06]) {
      let dark = 0;
      for (let z = 0.28; z < 0.46; z += 0.002) if (first([x || 0.012, 0.91, z]).material.color?.getHex() === 0x0a0a0a) dark += 0.002; // (beside the breather hose, not behind it)
      expect(dark, `at ${x}`).toBeLessThan(0.030);
    }
    // Round the cap, half way to the edge of its bowl, there is rubber and not bare orange.
    for (let i = 0; i < 12; i++) {
      const [dx, dz] = [Math.cos(i * 0.52) * 0.0515, Math.sin(i * 0.52) * 0.0515];
      const hit = new THREE.Raycaster(at([dx, 1.0, ADDER_CAP.z + dz]), new THREE.Vector3(0, -1, 0)).intersectObjects(all.filter((o) => o.name !== 'tankCap'), false)[0];
      expect(hit.object.material.color.getHex(), `${i}`).toBe(0x171717);
    }
  });

  it('wraps its strap over the seat and down past both its edges, on it all the way', () => {
    const [strap, seat] = [part('grabStrap'), part('seat')];
    const p = new THREE.Vector3();
    const { position } = strap.geometry.attributes;
    let far = 0;
    for (let i = 0; i < position.count; i++) far = Math.max(far, distance(seat, strap.localToWorld(p.fromBufferAttribute(position, i))));
    expect(far).toBeLessThan(0.006);
    const [on, under] = [new THREE.Box3().setFromObject(strap), new THREE.Box3().setFromObject(seat)];
    expect(on.max.x).toBeLessThan(under.max.x);
    expect(on.max.y - on.min.y, 'how far down it goes').toBeGreaterThan(0.07);
  });

  it('lets no light through where its mouldings meet: the blue and the orange, the seat and the tank, the split, the seat and the side, the deck', () => {
    const all = solid();
    const open = [];
    const look = (what, eye, p, reach) => {
      const from = at(eye);
      const to = at(p);
      const hit = new THREE.Raycaster(from, to.clone().sub(from).normalize()).intersectObjects(all, false)[0];
      if (!hit || hit.distance > from.distanceTo(to) + reach) open.push(`${what} at ${p.map((v) => v.toFixed(3))} from ${eye.map((v) => v.toFixed(2))}: ${hit?.object.name}`);
    };
    /** Points along a line of points, `n` to each piece of it. */
    const along = (line, n) => line.slice(1).flatMap((b, i) => Array.from({ length: n }, (_, k) => line[i].map((v, j) => v + (b[j] - v) * (k / n))));
    const seams = {
      'the blue and the orange': [[0.107, 0.630, 0.707], [0.113, 0.667, 0.641], [0.122, 0.706, 0.556], [0.138, 0.757, 0.455], [0.140, 0.782, 0.410], [0.126, 0.818, 0.376], [0.108, 0.855, 0.342], [0.095, 0.889, 0.310]],
      'the join across the blue': [[0, 0.872, 0.462], [0.080, 0.863, 0.458], [0.117, 0.817, 0.428], [0.138, 0.784, 0.411]],
      'the seat and the tank': [[0.045, 0.913, 0.088], [0.073, 0.900, 0.090], [0.098, 0.850, 0.080], [0.101, 0.800, 0.025], [0.104, 0.766, -0.022]],
      'the split': [[0.104, 0.762, -0.022], [0.133, 0.702, -0.021], [0.142, 0.674, -0.020]],
      'the seat and the side': [[0.118, 0.712, -0.095], [0.138, 0.662, -0.166], [0.152, 0.660, -0.270], [0.182, 0.722, -0.392], [0.224, 0.808, -0.500], [0.234, 0.840, -0.570], [0.222, 0.836, -0.620]],
      'the seat and the deck': [[0, 0.828, -0.684], [0.112, 0.828, -0.682], [0.176, 0.826, -0.655], [0.205, 0.832, -0.635]],
    };
    for (const s of [1, -1]) {
      for (const eye of [[1.2, 1.35, 0.1], [0.9, 1.4, 0.6], [1.0, 1.3, -0.8], [0.15, 2.2, 0]].map(([x, y, z]) => [s * x, y, z])) {
        // (from behind, the tank's top edge and the join in the blue are over the brow)
        for (const [what, line] of Object.entries(seams)) if (eye[2] > -0.5 || !/tank|join/.test(what)) for (const p of along(line, 12)) for (const d of [-0.006, -0.003, 0, 0.003, 0.006]) look(what, eye, [s * p[0], p[1] + d * (what.startsWith('the join') ? -1 : 0.5), p[2] + d], 0.05); // (along the skin, not off it)
      }
    }
    for (const eye of [[0, 1.665, -0.22], [0.3, 1.8, -0.1], [-0.3, 1.8, 0.1]]) for (let x = -0.08; x <= 0.081; x += 0.01) for (let z = 0.315; z <= 0.385; z += 0.005) if (z < 0.36 || Math.abs(x) < 0.075) look('the well', eye, [x, 0.905, z], 0.16); // (further out there it is the blue top)
    expect(open.slice(0, 20)).toEqual([]);
  });

  it('stands none of the dark behind its seams proud of what it is behind', () => {
    const black = solid().filter((o) => o.material.color?.getHex() === 0x0a0a0a && !o.name);
    const skins = ['nose', 'tank', 'fender_rl', 'fender_rr', 'seat'].map(part);
    const proud = [];
    for (const s of [1, -1]) for (let z = -0.60; z <= 0.74; z += 0.01) for (const y of [0.58, 0.62, 0.66, 0.70, 0.74, 0.78, 0.82, 0.84, 0.85, 0.86, 0.87, 0.88]) {
      const ray = new THREE.Raycaster(at([s * 0.6, y, z]), new THREE.Vector3(-s, 0, 0), 0, 0.6);
      const [dark, skin] = [black, skins].map((of) => ray.intersectObjects(of, false)[0]);
      if (dark && skin && dark.distance < skin.distance + 0.001) proud.push([s, y, z.toFixed(2)]);
    }
    expect(proud).toEqual([]);
    // Nor from over it, where you look down between the tank and the blue.
    for (let x = 0; x <= 0.10; x += 0.005) for (let z = 0.28; z <= 0.46; z += 0.003) {
      const ray = new THREE.Raycaster(at([x, 1.4, z]), new THREE.Vector3(0, -1, 0), 0, 0.8);
      const [dark, skin] = [black, skins].map((of) => ray.intersectObjects(of, false)[0]);
      if (dark && skin && dark.distance < skin.distance + 0.001) proud.push([x.toFixed(3), z.toFixed(3)]);
    }
    expect(proud).toEqual([]);
  });

  it('grips its exhaust with each weld round it, and takes the top hose past it', () => {
    const { chamber, seams } = adderPipe();
    const pipe = new THREE.Mesh(chamber);
    const from = ({ attributes: { position } }) => Array.from({ length: position.count }, (_, i) => distance(pipe, new THREE.Vector3().fromBufferAttribute(position, i)));
    expect(Math.max(...from(seams))).toBeLessThan(0.008);
    // Rays in at each weld from all round it meet it before the pipe.
    const weld = new THREE.Mesh(seams, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (let i = 0; i < 3; i++) {
      const ring = seams.attributes.position.count / 3;
      const middle = new THREE.Vector3();
      for (let k = 0; k < ring; k++) middle.addScaledVector(new THREE.Vector3().fromBufferAttribute(seams.attributes.position, i * ring + k), 1 / ring);
      let proud = 0;
      for (let k = 0; k < ring; k++) {
        const out = new THREE.Vector3().fromBufferAttribute(seams.attributes.position, i * ring + k).sub(middle);
        const ray = new THREE.Raycaster(middle.clone().addScaledVector(out, 3), out.clone().negate().normalize());
        const [w, c] = [weld, pipe].map((m) => ray.intersectObject(m)[0]?.distance ?? Infinity);
        proud += w < c ? 1 : 0;
      }
      expect(proud / ring, `weld ${i}`).toBeGreaterThan(0.7);
    }
    // Neither hose goes through the pipe or through a tube of the frame: from inside a tube the first thing met either way is its own inside.
    const frame = part('frameTubes');
    const inside = new THREE.Mesh(frame.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    frame.matrixWorld.decompose(inside.position, inside.quaternion, inside.scale);
    inside.updateMatrixWorld(true);
    for (const [what, { hose }] of Object.entries(adderHoses())) {
      expect(Math.min(...from(hose)), what).toBeGreaterThan(0.002);
      let through = 0;
      for (let i = 0; i < hose.attributes.position.count; i++) {
        const p = part('bodyRoot').localToWorld(new THREE.Vector3().fromBufferAttribute(hose.attributes.position, i));
        const enclosed = [[1, 0.2, 0.1], [-1, 0.2, -0.1], [0.1, 1, 0.2], [0.1, -1, 0.2], [0.2, 0.1, 1], [-0.2, 0.1, -1]].every((d) => {
          const hit = new THREE.Raycaster(p, new THREE.Vector3(...d).normalize(), 0, 0.2).intersectObject(inside, false)[0];
          return hit && hit.face.normal.clone().transformDirection(inside.matrixWorld).dot(new THREE.Vector3(...d)) > 0;
        });
        through += enclosed ? 1 : 0;
      }
      expect(through, `${what} in the frame`).toBe(0);
    }
  });

  it('steers from lock to lock with nothing on its front arms in the tyres', () => {
    const R = RACER_WHEELS;
    const rig = model.userData.suspension;
    const p = new THREE.Vector3();
    const section = carcassProfile('sport', { radius: R.radius, width: R.front, rimR: 0.143 }); // the tyre's own, from the rim out
    const deep = [];
    for (const y of [0.26, 0.30, 0.36, 0.40]) {
      poseSuspension(model, [y, y, y, y]);
      model.updateMatrixWorld(true);
      for (const l of rig.links.filter((k) => k.kind === 'arm')) for (const m of l.group.children) for (let i = 0; m.isMesh && i < m.geometry.attributes.position.count; i++) {
        part('bodyRoot').worldToLocal(m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i)));
        for (const deg of [-33, -20, 0, 20, 33]) {
          const [dx, dz, turn] = [p.x - l.s * R.x, p.z - R.zFront, (deg * Math.PI) / 180];
          const across = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
          const out = Math.hypot(p.y - y, dx * Math.sin(turn) + dz * Math.cos(turn));
          const k = section.findIndex(([r]) => r > out);
          if (k < 1) continue;
          const [[r0, x0], [r1, x1]] = [section[k - 1], section[k]];
          const into = Math.abs(x0 + ((x1 - x0) * (out - r0)) / (r1 - r0)) - across;
          if (into > 0.002) deep.push(`${m.material.color.getHexString()} ${y} ${deg} ${into.toFixed(3)}`);
        }
      }
    }
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    model.updateMatrixWorld(true);
    expect([...new Set(deep.sort().reverse())].slice(0, 12)).toEqual([]);
  });

  it('shows no cut end of a tube: each of the frame\'s and the bumper\'s is inside what holds it', () => {
    const tubes = ['frameTubes', 'frameFittings', 'bumper'].map(part);
    for (const m of tubes) expect(tubeEnds(m).length, m.name).toBeGreaterThan(1);
    const holds = solid().filter((o) => !Array.isArray(o.material) && !/^(fender|nose|tail|tank$|decals|seat)/.test(o.name));
    expect(openTubeEnds(tubes, holds)).toEqual([]);
  });

  it('has nothing held by one end alone: what is bolted on touches what carries it', () => {
    for (const [what, name] of [['the silencer', 'silencer'], ['the tap', 'fuelTapBody'], ['the kick starter', 'kickStart'], ['the air box', 'airbox'], ['the crankcase', 'crankcase'], ['the lamp', 'headlightHousing'], ['the switches', 'controlPod'], ['the carb', 'carb'], ['the bumper', 'bumper']]) {
      const mine = [];
      part(name).traverse((o) => { if (o.isMesh) mine.push(o); });
      const others = solid().filter((o) => !mine.includes(o));
      const p = new THREE.Vector3();
      let best = Infinity;
      for (const m of mine) for (let i = 0; i < m.geometry.attributes.position.count && best > 0.004; i += 3) {
        m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i));
        for (const o of others) best = Math.min(best, distance(o, p));
      }
      expect(best, `${what} touches something`).toBeLessThan(0.006);
    }
  });

  it('works its springs, its chain and its axle over a bump and at full travel, with nothing through the seat or the mudguards', () => {
    const rig = model.userData.suspension;
    const seat = new THREE.Box3().setFromObject(part('seat'));
    const lengths = [];
    for (const y of [0.22, 0.30, 0.38]) {
      poseSuspension(model, [y, y, y, y]);
      model.updateMatrixWorld(true);
      for (const [i, l] of rig.links.entries()) {
        // The end of each arm is at the hub it carries, whatever height that is at.
        const end = l.kind === 'arm' ? new THREE.Vector3(l.s * l.len, 0, 0) : null;
        if (end) expect(l.group.localToWorld(end).x * l.s, `arm ${i}`).toBeGreaterThan(0.30);
      }
      const axle = new THREE.Box3().setFromObject(part('chainRearSprocket')).getCenter(new THREE.Vector3());
      expect(Math.abs(axle.y - at([0, y, 0]).y), `the axle at ${y}`).toBeLessThan(0.02);
      const shock = rig.shocks.find((k) => k.link.kind === 'swing');
      lengths.push(shock.bottom.distanceTo(shock.top));
      const spring = new THREE.Box3().setFromObject(shock.group);
      expect(spring.max.y).toBeLessThan(seat.max.y - 0.15);
    }
    expect(lengths[0]).toBeGreaterThan(lengths[1] + 0.015);
    expect(lengths[1]).toBeGreaterThan(lengths[2] + 0.015);
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    model.updateMatrixWorld(true);
  });

  it('keeps both its back tyres clear of the mudguards, the silencer and the heel guards as it stands', () => {
    const R = RACER_WHEELS;
    for (const name of ['fender_rl', 'fender_rr', 'silencer', 'frameTubes', 'fender_fl', 'fender_fr', 'bumper']) {
      const m = part(name);
      const { position } = m.geometry.attributes;
      const p = new THREE.Vector3();
      let near = Infinity;
      for (let i = 0; i < position.count; i++) {
        part('bodyRoot').worldToLocal(m.localToWorld(p.fromBufferAttribute(position, i)));
        for (const [z, w] of [[R.zFront, R.front], [R.zRear, R.rear]]) if (Math.abs(Math.abs(p.x) - R.x) < w / 2) near = Math.min(near, Math.hypot(p.y - R.y, p.z - z) - R.radius);
      }
      expect(near, name).toBeGreaterThan(0.02);
    }
  });

  it("shows you the engine switch's face from the seat, past the bar and the levers", () => {
    const eye = part('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const dash = part('dash');
    const box = new THREE.Box3();
    dash.traverse((o) => { if (o.isMesh && o.name !== 'dashHousing') box.expandByObject(o); });
    const middle = box.getCenter(new THREE.Vector3());
    const hit = new THREE.Raycaster(eye, middle.clone().sub(eye).normalize()).intersectObjects(solid(), false)[0];
    let own = false;
    for (let o = hit.object; o; o = o.parent) own ||= o === dash;
    expect(own, hit.object.name).toBe(true);
  });
});
