import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { pullCordAt, lowEdge, controlHandsMethods } from '../src/npc/companionControlHands.ts';
import { ridesAstride } from '../src/npc/ridingPose.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import * as MOWER from '../src/vehicle/mowerBody.ts';
import { Companion } from '../src/npc/companion.ts';

/** A stand-in quad: a model with a cord handle at `x` (its left is +x), and an engine as the cord needs it. */
function quad({ x = 0.3, handle = true, noStarter = false, starterDead = true, pullStart = true } = {}) {
  const model = new THREE.Group();
  if (handle) {
    const h = new THREE.Object3D();
    h.name = 'recoilHandle';
    h.position.set(x, 0.3, 0.1);
    model.add(h);
  }
  return {
    model,
    engine: { params: { pullStart, noStarter }, starterDead },
    localToWorld: (a, b, c) => model.localToWorld(new THREE.Vector3(a, b, c)),
  };
}

describe('standing at the cord to pull it (#193)', () => {
  it('only when she will pull it: no starter, or a flat battery and she would rather pull than give up', () => {
    expect(pullCordAt(quad({ starterDead: true }), true).x).toBeCloseTo(0.3);
    expect(pullCordAt(quad({ starterDead: true }), false)).toBe(null); // she gives up on a flat battery: no walk round to the cord
    expect(pullCordAt(quad({ noStarter: true, starterDead: false }), false).x).toBeCloseTo(0.3); // nothing else will start it
    expect(pullCordAt(quad({ starterDead: false }), true)).toBe(null); // the starter will do
    expect(pullCordAt(quad({ pullStart: false }), true)).toBe(null);
    expect(pullCordAt(quad({ handle: false }), true)).toBe(null);
    expect(pullCordAt(quad({ x: 0.02 }), true)).toBe(null); // in the middle: no side to stand on
  });

  it('puts her on the cord\'s side, facing it, for a girl who pulls; on her near side as before for one who would not', () => {
    const world = { heightAt: () => 0 };
    const q = quad({ x: -0.3 });
    const jess = { world, params: { startPullWhenFlat: 1 }, root: { parent: null }, scene: {}, nearSide: () => 1 };
    const s = Companion.prototype.startPoint.call(jess, q);
    expect(s.side).toBe(-1);
    expect(s.position.x).toBeLessThan(-0.5);
    const amy = { ...jess, params: { startPullWhenFlat: 0 }, root: { parent: jess.scene } };
    const a = Companion.prototype.startPoint.call(amy, quad({ x: -0.3 }));
    expect(a.side).toBe(1); // her near side, by the bars
  });
});

describe('a girl on the ride-on mower (#193)', () => {
  let mower;
  beforeAll(async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    mower = (await buildAllModels()).find((m) => m.id === 'clipper').model;
  }, 60000);

  it('has grips on its wheel rim and marks on its footplates for her hands and feet, low on the rim and on the plates\' ribs', () => {
    const { MOWER_FOOT } = MOWER;
    for (const name of ['gripLeft', 'gripRight', footMarkName('riderAnchor', 'L'), footMarkName('riderAnchor', 'R')]) expect(mower.getObjectByName(name), name).toBeTruthy();
    mower.updateMatrixWorld(true);
    const root = mower.getObjectByName('bodyRoot');
    const at = (n) => root.worldToLocal(mower.getObjectByName(n).getWorldPosition(new THREE.Vector3()));
    expect(at('gripLeft').x).toBeGreaterThan(0.1); // her left
    expect(at('gripRight').x).toBeLessThan(-0.1);
    expect(at('gripLeft').y).toBeLessThan(at('riderHands').y); // below the wheel's middle, towards her
    const l = at(footMarkName('riderAnchor', 'L'));
    expect(Math.abs(l.x - MOWER_FOOT.x)).toBeLessThan(MOWER_FOOT.w / 2); // on the plate
    expect(l.y).toBeGreaterThan(MOWER_FOOT.y);
    expect(l.z).toBeLessThan(MOWER_FOOT.z0);
    expect(l.z).toBeGreaterThan(MOWER_FOOT.z1);
  });

  it('is not ridden like a quad (no leaning into turns or standing on footboards), but her hands still work its key and choke', () => {
    const q = { unit: { spec: { mower: true } } };
    expect(ridesAstride({}, q)).toBe(false);
    expect(ridesAstride({}, { unit: { spec: {} } })).toBe(true);
    const her = { quad: q, fsm: { is: (s) => s === 'driving' }, drive: { attempt: { phase: 'reach' } }, motoRide: false };
    expect(controlHandsMethods.controlAttempt.call(her)).toBe(her.drive.attempt);
  });

  it('keeps her feet out of its outline at shin height when she steps in to a control', () => {
    const q = { model: mower, groundOffset: 0 };
    expect(lowEdge(q, 0)).toBeGreaterThan(0.46); // the deck, 38 inches across as measured off photos (#2342: the old one was drawn 40 and its chute), and the wheels
    expect(lowEdge(q, 5)).toBe(0); // nothing out past its nose
  });
});

describe('the cord out in her hand (#193)', () => {
  /** A quad with a cord handle at rest, and a girl's hand (a forearm and a wrist) held out somewhere. */
  function setUp() {
    const body = new THREE.Group();
    const handle = new THREE.Object3D();
    handle.position.set(-0.3, 0.3, 0.1);
    body.add(handle);
    const q = { controlParts: { cord: handle } };
    const hand = (x) => {
      const fore = new THREE.Object3D();
      fore.position.set(x, 0.6, 0);
      const wrist = new THREE.Object3D();
      wrist.position.set(0, 0.2, 0);
      fore.add(wrist);
      fore.updateMatrixWorld(true);
      return wrist;
    };
    const girl = () => ({ drawCord: controlHandsMethods.drawCord, letGoCord: controlHandsMethods.letGoCord });
    return { q, handle, hand, girl };
  }

  it('comes away in the hand of the girl pulling it, and only she puts it back', () => {
    const { q, handle, hand, girl } = setUp();
    const amy = girl();
    const jess = girl();
    amy.drawCord(q, hand(-0.6));
    expect(handle.position.x).toBeCloseTo(-0.6);
    expect(q.cordDrawn.visible).toBe(true);
    jess.drawCord(q, null); // Jess on the same quad, not pulling: she leaves Amy's cord alone
    expect(handle.position.x).toBeCloseTo(-0.6);
    expect(q.cordDrawn.visible).toBe(true);
    amy.drawCord(q, null);
    expect(handle.position.x).toBeCloseTo(-0.3);
    expect(q.cordDrawn.visible).toBe(false);
  });

  it('goes back on the old quad when she is sent to another mid-pull', () => {
    const { q, handle, hand, girl } = setUp();
    const other = setUp();
    const amy = girl();
    amy.drawCord(q, hand(-0.6));
    amy.drawCord(other.q, null); // her quad is now the other one, and her hand is free
    expect(handle.position.x).toBeCloseTo(-0.3);
    expect(q.cordDrawn.visible).toBe(false);
  });
});
