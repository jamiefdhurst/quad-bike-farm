import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { SnowBlade, DEFAULT_SNOW_BLADE_PARAMS as S, SNOW_BLADE_PARAM_RANGES, BLADE_ANGLE_OF, angleName } from '../src/vehicle/snowBlade.js';
import { BenchJob, JOBS, finishJob, jobAvailable, DEFAULT_BENCH_PARAMS as B } from '../src/workshop/benchJobs.js';
import { AMY_BENCH_LINES, JESS_BENCH_LINES } from '../src/npc/benchLines.js';
import { buildAllModels } from './helpers/vehicleModels.js';

// The RB300's snow blade (#141): what it is, the bench jobs that put it on and take it off, and its model.

function doJob(job, flawAt) {
  while (!job.done) {
    const s = job.step;
    if (s.kind === 'press') job.press();
    else {
      job.startHold();
      job.update(s.id === flawAt ? job.needSeconds * 0.3 : s.limit ? (job.needSeconds + job.limitSeconds) / 2 : job.needSeconds + 0.01);
      job.releaseHold();
    }
  }
  return job;
}

const engine = { params: { strokes: 4 } };

describe('the snow blade', () => {
  it('has a range for every tunable, holding the lift under what the frame clears', () => {
    for (const k of Object.keys(S)) expect(SNOW_BLADE_PARAM_RANGES[k], k).toBeTruthy();
    expect(SNOW_BLADE_PARAM_RANGES.liftHeight[1]).toBeLessThanOrEqual(0.26);
  });

  it('only goes on a vehicle that can have one, and does nothing until it is on', () => {
    const none = new SnowBlade(false);
    expect(none.fit()).toBe(false);
    expect(none.toggleLift()).toBe(false);
    expect(none.nextAngle()).toBe(null);
    const b = new SnowBlade(true);
    expect(b.toggleLift()).toBe(false);
    expect(b.update(1)).toBe(false);
    expect(b.fit()).toBe(true);
    expect(b).toMatchObject({ fitted: true, lowered: false, lift: 1, sloppy: false });
  });

  it('lets down to the ground and winds up again over its lift time, on T', () => {
    const b = new SnowBlade(true);
    b.fit();
    expect(b.footHeight).toBeCloseTo(S.liftHeight);
    expect(b.toggleLift()).toBe(true);
    expect(b.update(S.liftSeconds / 2)).toBe(true);
    expect(b.footHeight).toBeCloseTo(S.liftHeight / 2);
    expect(b.down).toBe(false);
    b.update(S.liftSeconds);
    expect(b.footHeight).toBe(0);
    expect(b.down).toBe(true);
    expect(b.update(0.1)).toBe(false); // there: the winch stops
    b.toggleLift();
    b.update(S.liftSeconds * 2);
    expect(b.footHeight).toBeCloseTo(S.liftHeight);
    expect(b.down).toBe(false);
  });

  it('steps its pin straight, left, right and back, and swings that far', () => {
    const b = new SnowBlade(true);
    b.fit();
    const seen = [b.angle];
    for (let i = 0; i < 3; i++) seen.push(b.nextAngle());
    expect(seen).toEqual([0, 1, -1, 0]);
    expect(seen.map(angleName)).toEqual(['straight', 'left', 'right', 'straight']);
    expect(Object.values(BLADE_ANGLE_OF).map(angleName)).toEqual(Object.keys(BLADE_ANGLE_OF));
    b.angle = 1;
    expect(b.yaw()).toBeCloseTo((S.angleDegrees * Math.PI) / 180);
    b.angle = -1;
    expect(b.yaw(3, 10)).toBeCloseTo((-S.angleDegrees * Math.PI) / 180); // a tight pin does not rattle at any speed
  });

  it('rattles on a sloppy pin when it is going along, and not standing still', () => {
    const b = new SnowBlade(true);
    b.fit(true);
    const max = (S.sloppyDegrees * Math.PI) / 180;
    expect(b.yaw(1.3, 0)).toBe(0);
    const shakes = Array.from({ length: 50 }, (_, i) => b.yaw(i * 0.07, 8));
    expect(Math.max(...shakes.map(Math.abs))).toBeGreaterThan(max * 0.3);
    expect(Math.max(...shakes.map(Math.abs))).toBeLessThanOrEqual(max + 1e-9);
  });

  it('keeps its angle and its pin, and comes back wound up; nothing when it is off', () => {
    const b = new SnowBlade(true);
    expect(b.capture()).toBe(null);
    b.fit(true);
    b.nextAngle();
    b.toggleLift();
    b.update(5);
    const c = new SnowBlade(true);
    c.restore(JSON.parse(JSON.stringify(b.capture())));
    expect(c).toMatchObject({ fitted: true, angle: 1, sloppy: true, lowered: false, lift: 1 });
    const odd = new SnowBlade(true);
    odd.restore({ angle: 7 });
    expect(odd.angle).toBe(0);
    const cannot = new SnowBlade(false);
    cannot.restore(b.capture());
    expect(cannot.fitted).toBe(false);
  });
});

describe('fitting and taking off the snow blade at the bench', () => {
  it('offers fitting only to the RB300 without one, and taking it off only with one on', () => {
    const b = new SnowBlade(true);
    expect(jobAvailable('snowBlade', engine, B, false, true, false, null, null, null, b)).toBe(true);
    expect(jobAvailable('snowBladeOff', engine, B, false, true, false, null, null, null, b)).toBe(false);
    expect(jobAvailable('snowBlade', engine, B, false, true, false, null, null, null, new SnowBlade(false))).toBe(false);
    expect(jobAvailable('snowBlade', engine, B)).toBe(false);
    b.fit();
    expect(jobAvailable('snowBlade', engine, B, false, true, false, null, null, null, b)).toBe(false);
    expect(jobAvailable('snowBladeOff', engine, B, false, true, false, null, null, null, b)).toBe(true);
  });

  it('fits it tight done right, sloppy with the pin let go early or late, and takes it off', () => {
    const tight = new SnowBlade(true);
    expect(finishJob(doJob(new BenchJob('snowBlade', B)), { engine, snowBlade: tight }, B)).toMatch(/tight/);
    expect(tight).toMatchObject({ fitted: true, sloppy: false });
    const early = new SnowBlade(true);
    expect(finishJob(doJob(new BenchJob('snowBlade', B), 'pin'), { engine, snowBlade: early }, B)).toMatch(/sloppy/);
    expect(early).toMatchObject({ fitted: true, sloppy: true });
    const late = new SnowBlade(true);
    const job = new BenchJob('snowBlade', B);
    while (!job.done) {
      const s = job.step;
      if (s.kind === 'press') job.press();
      else {
        job.startHold();
        job.update(s.id === 'pin' ? job.limitSeconds + 0.3 : s.limit ? (job.needSeconds + job.limitSeconds) / 2 : job.needSeconds + 0.01);
        job.releaseHold();
      }
    }
    finishJob(job, { engine, snowBlade: late }, B);
    expect(late.sloppy).toBe(true);
    expect(finishJob(doJob(new BenchJob('snowBladeOff', B)), { engine, snowBlade: late }, B)).toMatch(/off/);
    expect(late).toMatchObject({ fitted: false, sloppy: false });
    expect(JOBS.snowBlade.steps.length).toBeGreaterThanOrEqual(3);
    expect(JOBS.snowBladeOff.steps.length).toBeGreaterThanOrEqual(3);
  });

  it('has a line from each girl when it is fitted, right or sloppy', () => {
    for (const lines of [AMY_BENCH_LINES, JESS_BENCH_LINES]) {
      for (const k of ['snowBladeDone', 'snowBladeBotched']) expect((lines[k].lines ?? lines[k]).length, k).toBeGreaterThan(0);
    }
  });
});

describe('the snow blade on the RB300 model', () => {
  let model;
  let pose;
  let setSnowBlade;
  let addSnowBlade;
  beforeAll(async () => {
    const models = await buildAllModels();
    ({ addSnowBlade, poseSnowBlade: pose, setSnowBlade } = await import('../src/vehicle/snowBladeModel.js'));
    model = models.find((m) => m.id === 'rb300').model;
    addSnowBlade(model);
  }, 60000);

  const root = () => model.getObjectByName('bodyRoot');
  /** The box round a named part in the body's frame (y = 0 the ground). */
  const boxOf = (name) => {
    root().updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root().matrixWorld).invert();
    const o = model.getObjectByName(name);
    const box = new THREE.Box3();
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    });
    return box;
  };
  /** Every vertex of a part in the body's frame. */
  const pointsOf = (name) => {
    root().updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root().matrixWorld).invert();
    const out = [];
    model.getObjectByName(name).traverse((m) => {
      if (!m.isMesh) return;
      const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mat));
    });
    return out;
  };

  it('is hidden until it is fitted, and shown once it is', () => {
    const group = model.getObjectByName('snowBlade');
    const b = new SnowBlade(true);
    setSnowBlade(model, b);
    expect(group.visible).toBe(false);
    b.fit();
    setSnowBlade(model, b);
    expect(group.visible).toBe(true);
  });

  it('shows the snow packed on its face by how full it is, the deeper step as it packs, and none once it is shed (#1344)', () => {
    const b = new SnowBlade(true);
    b.fit();
    const shown = () => ['snowBladePack1', 'snowBladePack2', 'snowBladePack3'].filter((n) => model.getObjectByName(n).visible);
    setSnowBlade(model, b);
    expect(shown()).toEqual([]);
    b.pack = 0.3;
    setSnowBlade(model, b);
    expect(shown()).toEqual(['snowBladePack1']);
    b.pack = 1;
    setSnowBlade(model, b);
    expect(shown()).toEqual(['snowBladePack3']);
    pose(model, 0, 0);
    const snow = boxOf('snowBladePack3');
    const face = boxOf('snowBladeFace');
    expect(snow.max.x - snow.min.x).toBeGreaterThan(1.2); // across the face
    expect(snow.min.y).toBeGreaterThan(face.min.y - 0.01); // in its curve, not under it
    expect(snow.max.z).toBeGreaterThan(face.max.z - 0.3);
    b.pack = 0;
    setSnowBlade(model, b);
    expect(shown()).toEqual([]);
  });

  it('is about 1.3 m wide, with a wear edge, skids, an angle pin and the strap', () => {
    pose(model, 0, 0);
    const face = boxOf('snowBladeFace').getSize(new THREE.Vector3());
    expect(face.x).toBeCloseTo(1.3, 2);
    expect(face.y).toBeGreaterThan(0.38);
    for (const name of ['snowBladeWearEdge', 'snowBladeSkids', 'snowBladePin', 'snowBladeStrap', 'snowBladeFrameTubes', 'snowBladeMount']) expect(model.getObjectByName(name), name).toBeTruthy();
  });

  it('stands on its skids let down, with the rubber just off the ground, and its foot about 25 cm up wound up', () => {
    pose(model, 0, 0);
    expect(boxOf('snowBladeSkids').min.y).toBeCloseTo(0, 2);
    const rubber = boxOf('snowBladeWearEdge').min.y;
    expect(rubber).toBeGreaterThan(0.005);
    expect(rubber).toBeLessThan(0.02);
    pose(model, S.liftHeight, 0);
    expect(boxOf('snowBladeSkids').min.y).toBeCloseTo(S.liftHeight, 2);
  });

  it('swings about 25 degrees on its pin each way', () => {
    pose(model, 0, (S.angleDegrees * Math.PI) / 180);
    const left = boxOf('snowBladeFace');
    pose(model, 0, 0);
    const straight = boxOf('snowBladeFace');
    // Swung, one end comes back towards the quad and the blade covers less width.
    expect(straight.max.x - straight.min.x).toBeGreaterThan(left.max.x - left.min.x + 0.05);
    expect(left.min.z).toBeLessThan(straight.min.z - 0.2);
  });

  it('runs its strap from the winch hook to the eye on the frame, let down or wound up', () => {
    for (const h of [0, S.liftHeight]) {
      pose(model, h, 0);
      const ends = pointsOf('snowBladeStrap');
      const top = ends.reduce((a, p) => (p.y > a.y ? p : a));
      const bottom = ends.reduce((a, p) => (p.y < a.y ? p : a));
      expect(top.distanceTo(new THREE.Vector3(0, 0.435, 1.19))).toBeLessThan(0.03);
      const eye = boxOf('snowBladeEye');
      expect(bottom.y).toBeGreaterThan(eye.min.y - 0.01);
      expect(bottom.y).toBeLessThan(eye.max.y + 0.01);
      expect(top.y).toBeGreaterThan(bottom.y); // it hangs down from the hook, never up to it
    }
  });

  it('keeps its push frame under the quad\'s front cross tube and clear of the skid plate, and the blade clear of the front wheels, at every height and angle the range allows', () => {
    for (const h of [0, S.liftHeight / 2, S.liftHeight, SNOW_BLADE_PARAM_RANGES.liftHeight[1]]) {
      for (const a of [-1, 0, 1]) {
        pose(model, h, (a * S.angleDegrees * Math.PI) / 180);
        for (const p of pointsOf('snowBladeFrameTubes')) {
          if (Math.abs(p.x) < 0.22 && p.z > 0.85 && p.z < 0.95) expect(p.y, `cross tube at ${h}`).toBeLessThan(0.294);
          if (Math.abs(p.x) < 0.2 && p.z > -0.31 && p.z < 0.55) expect(p.y, `skid plate at ${h}`).toBeLessThan(0.28);
          expect(p.z, 'the frame stays in front of the skid plate').toBeGreaterThan(0.55);
        }
        // The blade's ends stay in front of the front tyres (0.62 m forward, about 0.3 m round) however it is swung.
        for (const name of ['snowBladeFace', 'snowBladeSkids']) for (const p of pointsOf(name)) if (Math.abs(p.x) > 0.3 && Math.abs(p.x) < 0.7) expect(p.z, name).toBeGreaterThan(1.0);
      }
    }
  });

  it('has nothing of the RB300 inside its mount or its frame\'s tubes, at every height and angle the range allows', () => {
    const blade = model.getObjectByName('snowBlade');
    const inBlade = new Set();
    blade.traverse((o) => inBlade.add(o));
    const quadPoints = () => {
      root().updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(root().matrixWorld).invert();
      const out = [];
      model.traverse((m) => {
        if (!m.isMesh || inBlade.has(m) || !m.visible) return;
        const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mat));
      });
      return out;
    };
    const points = quadPoints().filter((p) => Math.abs(p.x) < 0.3 && p.y < 0.6 && p.z > 0.3 && p.z < 1.5); // what is anywhere near the frame
    expect(points.length).toBeGreaterThan(100);
    const INSET = 0.002; // touching is fine: bolted up against it
    for (const b of model.getObjectByName('snowBladeMount').userData.boxes) {
      const inside = points.filter((p) => [0, 1, 2].every((j) => Math.abs(p.getComponent(j) - b.at[j]) < b.size[j] / 2 - INSET));
      expect(inside.length, `mount box at ${b.at}`).toBe(0);
    }
    const tubes = model.getObjectByName('snowBladeFrameTubes');
    const seg = new THREE.Line3();
    const near = new THREE.Vector3();
    for (const h of [0, S.liftHeight / 2, S.liftHeight, SNOW_BLADE_PARAM_RANGES.liftHeight[1]]) {
      pose(model, h, 0);
      root().updateMatrixWorld(true);
      const toBody = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(root().matrixWorld).invert(), tubes.matrixWorld);
      for (const t of tubes.userData.tubes) {
        seg.set(new THREE.Vector3(...t.a).applyMatrix4(toBody), new THREE.Vector3(...t.b).applyMatrix4(toBody));
        const inside = points.filter((p) => seg.closestPointToPoint(p, true, near).distanceTo(p) < t.r - INSET);
        expect(inside.length, `tube ${t.a} to ${t.b} at ${h}`).toBe(0);
      }
    }
  });
});
