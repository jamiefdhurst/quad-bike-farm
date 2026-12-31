import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { YAK_BONNET, YAK_DOOR, YAK_BED, YAK_ROOF, YAK_WING, loftTop } from '../src/vehicle/yakBody.ts';
import { buildBuckledBelt, tongueGeometry } from '../src/vehicle/detail/belts.ts';
import { poseUtvDoors, poseUtvBelts, BELTS, UTV_SEATS } from '../src/vehicle/utvModel.ts';
import { YAK_SPEC } from '../src/vehicle/quadSpecs.ts';
import { measureModel, proportionErrors, REAL_SIZES, IN_PROPORTION, OUT_ON_PURPOSE } from '../src/vehicle/detail/realSizes.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { buildAllModels, fakeCanvas } from './helpers/vehicleModels.js';

vi.stubGlobal('document', { createElement: () => fakeCanvas() });

// The UTV as a Yak-4010-style side-by-side, the Ridgeback Yak 4010 (TODO 99).

describe('the UTV’s numbers', () => {
  it('finds the hood’s top between its stations, for the ribs to stand on', () => {
    expect(loftTop(YAK_BONNET, 0, YAK_BONNET[0].z)).toBeCloseTo(YAK_BONNET[0].y1, 6);
    expect(loftTop(YAK_BONNET, 0, YAK_BONNET[2].z)).toBeCloseTo(YAK_BONNET[2].y1, 6);
    expect(loftTop(YAK_BONNET, 0.27, YAK_BONNET[1].z)).toBeLessThan(YAK_BONNET[1].y1);
  });

  it('keeps the tailgate at the bed’s end, the door nets inside the cage’s width and the roof at the real height', () => {
    expect(YAK_BED.gate).toBeLessThan(YAK_BED.front);
    expect(YAK_DOOR.front).toBeGreaterThan(YAK_DOOR.rear);
    expect(Math.max(...YAK_ROOF.map((r) => r.y1))).toBeLessThan(1.95);
    expect(UTV_SEATS.bed.z).toBeLessThan(YAK_BED.gate);
  });
});

describe('the buckled belt', () => {
  const at = { top: [0.5, 1.36, -0.52], low: [0.5, 0.8, -0.44], buckle: [0.2, 0.8, -0.38], hip: [0.34, 0.76, -0.42] };
  const named = (o, n) => { let f = null; o.traverse((c) => { if (c.name === n) f = c; }); return f; };

  it('has the stowed and worn children the poser wants, the loop, reel, buckle on its strap with a button, and a tongue with its slot', () => {
    const belt = buildBuckledBelt('left', at);
    expect(belt.name).toBe('belt_left');
    expect(named(belt, 'worn').visible).toBe(false);
    for (const n of ['beltLoop', 'beltReel', 'beltBuckle', 'beltBuckleSlot', 'beltButton', 'beltStalk', 'beltTongue', 'beltTongueWorn', 'beltLap', 'beltSash']) expect(named(belt, n), n).toBeTruthy();
    const g = tongueGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox.getSize(new THREE.Vector3()).y).toBeGreaterThan(0.07); // a real tongue plate, with its two holes
    expect(g.attributes.position.count).toBeGreaterThan(60);
  });

  it('runs the worn belt to the tongue, which stands just above the buckle, and gives the webbing a weave to look at', () => {
    const belt = buildBuckledBelt('left', at);
    const tongue = named(belt, 'beltTongueWorn');
    expect(tongue.position.x).toBeCloseTo(at.buckle[0], 6);
    expect(tongue.position.y).toBeGreaterThan(at.buckle[1]);
    expect(named(belt, 'beltLap').material.map).toBeTruthy();
    expect(named(belt, 'beltLap').geometry.attributes.uv).toBeTruthy();
  });
});

describe('the UTV’s model', () => {
  let utv;
  beforeAll(async () => {
    utv = (await buildAllModels()).find((v) => v.id === 'yak');
  });

  it('is in proportion to the real one on every measure', () => {
    expect(IN_PROPORTION).toContain('yak');
    const errors = proportionErrors(measureModel(utv.model, utv.layout), REAL_SIZES.yak);
    for (const [k, e] of Object.entries(errors)) expect(Math.abs(e), k).toBeLessThan(OUT_ON_PURPOSE.yak[k] ?? 0.08);
    expect(MAKER_FOR.yak).toBe('ridgeback');
    expect(YAK_SPEC.bodyColor).toBe(0x3b5b3a);
  });

  it('has a belt for each seat, each with a buckle, and poses them stowed or worn', () => {
    for (const seat of Object.keys(BELTS)) expect(utv.model.getObjectByName(`belt_${seat}`).getObjectByName('beltButton'), seat).toBeTruthy();
    poseUtvBelts(utv.model, { driver: true, mid: false, left: false });
    const w = (s) => utv.model.getObjectByName(`belt_${s}`).getObjectByName('worn').visible;
    expect([w('driver'), w('mid'), w('left')]).toEqual([true, false, false]);
    poseUtvBelts(utv.model, { driver: false, mid: false, left: false });
  });

  it('has door nets hinged at the front that swing out at one side only, the free end going outwards', () => {
    const left = utv.model.getObjectByName('doorNetLeft');
    const right = utv.model.getObjectByName('doorNetRight');
    expect(left.position.z).toBeCloseTo(YAK_DOOR.front, 6); // the hinge is on the front post
    poseUtvDoors(utv.model, { left: 0, right: 0 });
    expect(Math.abs(left.rotation.y)).toBe(0);
    poseUtvDoors(utv.model, { left: 1, right: 0 });
    utv.model.updateMatrixWorld(true);
    const latch = (net) => new THREE.Box3().setFromObject(net.getObjectByName('doorLatch')).getCenter(new THREE.Vector3());
    expect(latch(left).x).toBeGreaterThan(YAK_DOOR.x + 0.5); // the free end swung out to the left
    expect(Math.abs(right.rotation.y)).toBe(0); // the other side stays shut
    expect(Math.abs(latch(right).x)).toBeLessThan(YAK_DOOR.x + 0.05);
    poseUtvDoors(utv.model, { left: 0, right: 1 });
    utv.model.updateMatrixWorld(true);
    expect(latch(right).x).toBeLessThan(-YAK_DOOR.x - 0.5);
    poseUtvDoors(utv.model, { left: 0, right: 0 });
  });

  it('lights its tail lamps in a row, outer to inner the indicator, the brake and the reverse, on a bar under the bed, all dark until lit', () => {
    const m = utv.model;
    m.updateMatrixWorld(true);
    const x = (n) => { const o = []; m.traverse((c) => { if (c.name === n) o.push(c); }); return o.map((c) => Math.abs(new THREE.Box3().setFromObject(c).getCenter(new THREE.Vector3()).x)).sort()[0]; };
    expect(x('tailIndicator')).toBeGreaterThan(x('tailLens'));
    expect(x('tailLens')).toBeGreaterThan(x('tailReverse'));
    const plate = new THREE.Box3().setFromObject(m.getObjectByName('tailPlate'));
    expect(plate.max.x - plate.min.x, 'no wider than the bed').toBeLessThan(YAK_BED.half * 2);
    const dark = (mat) => Math.max(mat.color.r, mat.color.g, mat.color.b);
    expect(dark(m.userData.signalMaterials.left)).toBeLessThan(0.4);
    expect(dark(m.userData.signalMaterials.reverse)).toBeLessThan(0.4);
    expect(m.userData.signalMaterials.left.emissive.getHex()).toBe(0);
  });

  it('keeps the headlamps clear of the bumper and gives the bumper some moulding', () => {
    const m = utv.model;
    const lamp = new THREE.Box3().setFromObject(m.getObjectByName('lampHousing'));
    const bumper = new THREE.Box3().setFromObject(m.getObjectByName('bumper'));
    expect(lamp.min.y).toBeGreaterThan(bumper.max.y + 0.02);
    expect(new THREE.Box3().setFromObject(m.getObjectByName('headlamp')).max.z, 'the lens shows, ahead of the wing it is let into').toBeGreaterThan(YAK_WING.face[2][1]);
    const nose = new THREE.Box3().setFromObject(m.getObjectByName('frontBody'));
    expect(lamp.max.y).toBeLessThan(nose.max.y); // the housing sits in the body, not above it
    expect(lamp.max.z).toBeGreaterThan(1.325); // and its face stands just proud of the wing's, 1.32 in the photos (#2344)
    expect(lamp.min.z).toBeLessThan(1.315); // with its back inside it
    expect(m.getObjectByName('bumper').material.bumpMap).toBeTruthy();
    expect(m.getObjectByName('bumperRib')).toBeTruthy();
  });

  it('keeps the stowed belts no higher than their loops', () => {
    for (const seat of Object.keys(BELTS)) {
      const belt = utv.model.getObjectByName(`belt_${seat}`);
      const loop = new THREE.Box3().setFromObject(belt.getObjectByName('beltLoop'));
      for (const part of ['beltWebbing']) {
        const web = new THREE.Box3().setFromObject(belt.getObjectByName('stowed').getObjectByName(part));
        expect(web.max.y, `${seat} ${part}`).toBeLessThanOrEqual(loop.max.y + 0.001);
        const reel = new THREE.Box3().setFromObject(belt.getObjectByName('beltReel'));
        expect(web.min.y, `${seat} hangs the whole way down to the reel`).toBeLessThanOrEqual(reel.max.y);
      }
    }
  });

  it('keeps the wheels’ parts inboard of the tyre’s face and has its nuts', () => {
    const wheel = utv.model.getObjectByName('wheel_fl');
    const nuts = []; wheel.traverse((o) => { if (o.name === 'wheelNut') nuts.push(o); });
    expect(nuts.length).toBe(4);
    const face = 0.21 / 2;
    for (const n of nuts) expect(new THREE.Box3().setFromObject(n).max.x).toBeLessThanOrEqual(face + 0.001);
  });

  it('puts the lamps on the cab’s back plate and in the nose, found by the light code', () => {
    expect(utv.model.getObjectByName('tailPlate')).toBeTruthy();
    expect(utv.model.userData.tailMaterial).toBeTruthy();
    expect(utv.model.getObjectByName('headlamp')).toBeTruthy();
    expect(utv.model.getObjectByName('bed').getObjectByName('tailgate')).toBeTruthy();
  });

  it('shows a windscreen and attaches its mirrors, wiper, lamp plate, grab handle and handbrake to something', () => {
    const m = utv.model;
    m.updateMatrixWorld(true);
    expect(m.getObjectByName('windscreen').material.opacity).toBeGreaterThan(0.2); // clear but there to see
    const box = (n) => new THREE.Box3().setFromObject(m.getObjectByName(n));
    const pivot = box('wiperPivot');
    expect(pivot.intersectsBox(box('dashPanel').expandByScalar(0.02))).toBe(true); // the wiper stands on the dash
    expect(box('wiperArm').intersectsBox(pivot.clone().expandByScalar(0.01))).toBe(true);
    expect(box('mirrorArm').min.x).toBeLessThan(0.7);
    expect(box('grabHandle').intersectsBox(box('cage'))).toBe(true); // on the front hoop's leg, as the real one's is (#2344)
    expect(box('grabHandle').min.x).toBeGreaterThan(0.6); // the passenger's side
    expect(box('tailPlate').max.y).toBeLessThan(YAK_BED.floorY); // under the bed's back corners, clear of it as it tips
    expect(box('tailPlate').min.z).toBeLessThan(YAK_BED.gate + 0.1);
    expect(m.getObjectByName('gateBadge').position.x).toBe(0);
    expect(m.getObjectByName('hornPad').getObjectByName('wheelBadge')).toBeTruthy(); // the maker's name on the wheel
    expect(m.getObjectByName('parkBrakeLever').getObjectByName('handbrakeButton')).toBeTruthy(); // a car's lever with its release button
  });

  it('keeps the exhaust clear of the frame: its silencer is inboard of the right rail and the tailpipe over the cross member', () => {
    const sil = new THREE.Box3().setFromObject(utv.model.getObjectByName('silencer'));
    expect(sil.min.x).toBeGreaterThan(-0.42 + 0.04); // inside the rail at x -0.42 (radius 0.035)
    expect(sil.max.x).toBeLessThan(-0.1);
  });

  it('has a Yak-style cluster: a speedo, a separate fuel and hours unit, four lamp pockets, a key switch that turns, and a bent gear stalk in a gate', () => {
    const m = utv.model;
    const dash = m.getObjectByName('dash');
    expect(dash.getObjectByName('ignitionKey')).toBeTruthy();
    const rings = dash.children.filter((o) => o.geometry?.type === 'TorusGeometry');
    expect(rings.length).toBe(10); // the speedo, the fuel unit and a round bezel for each of the eight lamps
    const key = dash.getObjectByName('ignitionKey');
    m.userData.dash.update({ keyOn: false, ignition: false, rpm: 0, speedMph: 0, fuelLevel: 0.5, temperature: 0.3, hours: 12, odoMiles: 100 });
    m.userData.dash.update({ keyOn: true, ignition: true, rpm: 900, speedMph: 10, fuelLevel: 0.5, temperature: 0.3, hours: 12, odoMiles: 100 });
    expect(key.rotation.z).toBeGreaterThan(0.2); // (it eases there)
    expect(m.getObjectByName('driveStalk')).toBeTruthy();
    expect(m.getObjectByName('gearGate')).toBeTruthy();
  });

  it('keeps the dirt on the bed and the tailgate as they move: each has its own rest offset for the mud coat', () => {
    const bed = utv.model.getObjectByName('bed');
    const gate = utv.model.getObjectByName('tailgate');
    expect(bed.userData.mudRest).toEqual([0, YAK_BED.hinge.y, YAK_BED.hinge.z]);
    expect(gate.userData.mudRest[2]).toBeCloseTo(YAK_BED.gate, 6);
    expect(bed.getObjectByName('mudBedSide')).toBeTruthy();
    expect(gate.getObjectByName('mudGate')).toBeTruthy();
  });

  it('has no bed cover, and a key whose head is long up the key (pointing up at OFF)', () => {
    expect(utv.model.getObjectByName('bedCover')).toBeFalsy();
    const key = utv.model.getObjectByName('ignitionKey');
    expect(key.children.find((c) => c.geometry?.type === 'BoxGeometry' && c.geometry.parameters.height > 0.015)).toBeTruthy();
  });
});
