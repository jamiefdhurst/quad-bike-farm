import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LANE_KINDS, A_ROAD_KINDS, VISITOR_KINDS } from '../src/world/traffic.ts';
import { OWN_PLATES } from '../src/vehicle/ownPlates.ts';
import { PLATE_YEARS } from '../src/farm/registrations.ts';
import { readRegistration } from '../src/world/registrations.ts';
import { CAR_PARK_REGS, SMALL_FARM_PARKED } from '../src/world/villagePlaces.ts';
import { LAYOUT } from '../src/world/layout.ts';

// What goes by on the lane, Back Lane and the A-road carries registrations of its own (#1741): it wore the farm's own Tor's and Crag's.

let wantedBodies;
let buildVehicleBody;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  ({ wantedBodies } = await import('../src/visitors/trafficView.ts'));
  ({ buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts'));
});

const KINDS = [...Object.values(LANE_KINDS), ...Object.values(A_ROAD_KINDS)];
const OTHERS = [
  ...Object.values(OWN_PLATES), ...Object.values(VISITOR_KINDS).flatMap((k) => k.regs), ...CAR_PARK_REGS, SMALL_FARM_PARKED.reg,
  ...LAYOUT.neighbourFarm.parked.flatMap((p) => p.reg ?? []),
];

describe('the registrations of the lane\'s and the A-road\'s traffic (#1741)', () => {
  it('gives every paint one of its own, nobody else\'s, and the same one on the lane\'s vans and the A-road\'s', () => {
    const byPaint = new Map();
    for (const k of KINDS) {
      expect(k.regs, k.model).toHaveLength(k.colours.length);
      k.colours.forEach((colour, i) => {
        const key = `${k.model}:${colour}`;
        expect(byPaint.get(key) ?? k.regs[i], key).toBe(k.regs[i]);
        byPaint.set(key, k.regs[i]);
      });
    }
    const all = [...byPaint.values()];
    expect(new Set(all).size).toBe(all.length);
    for (const reg of all) expect(OTHERS, reg).not.toContain(reg);
  });

  it('is as old as the vehicle: a Tor\'s an old letter-suffix one, a Crag\'s a newer one', () => {
    for (const k of KINDS) {
      for (const reg of k.regs) {
        const { kind, year } = readRegistration(reg);
        const years = PLATE_YEARS[k.model === 'passingCrag' ? 'crag' : k.model];
        if (years) expect(year >= years.from && year <= years.to, `${k.model} ${reg} ${year}`).toBe(true);
        if (k.model === 'tractor') expect(kind, reg).toBe('suffix');
        if (k.model === 'utv' || k.model === 'lorry') expect(kind, reg).toBe('current');
      }
    }
  });

  it('is asked for with each body, in no more bodies than there were', () => {
    const passing = wantedBodies().filter((b) => b.driver);
    expect(passing).toHaveLength(18); // 4 vans, 4 Tors, 3 tractors, 3 UTVs, 2 cars and 2 lorries, as before they had registrations
    expect(wantedBodies()).toHaveLength(27);
    for (const b of passing) {
      const k = KINDS.find((q) => q.model === b.model && q.regs.includes(b.reg));
      expect(k?.regs[k.colours.indexOf(b.colour)], `${b.model} ${b.colour}`).toBe(b.reg);
    }
  });

  it('is what every body\'s plates say, and no body shows one of the farm\'s', () => {
    const scene = new THREE.Vector3();
    for (const { model, colour, reg } of wantedBodies().filter((b) => b.driver)) {
      const { object } = buildVehicleBody(model, colour, reg);
      object.updateMatrixWorld(true);
      const plates = object.getObjectsByProperty('name', 'registration');
      expect(plates.map((p) => p.userData.reg), model).toEqual(plates.map(() => reg));
      expect(plates.map((p) => p.userData.end).sort(), model).toEqual(model === 'tractor' || model === 'utv' ? ['rear'] : ['front', 'rear']); // a farm machine has one, at its back
      for (const p of plates) expect(Math.sign(p.getWorldDirection(scene).z), `${model} ${p.userData.end}`).toBe(p.userData.end === 'rear' ? -1 : 1);
    }
  }, 60000);

  it('is left off the farm\'s own tractor and UTV, which have none', () => {
    for (const model of ['tractor', 'utv']) expect(buildVehicleBody(model, 0x2f6b34).object.getObjectByName('registration'), model).toBeUndefined();
  });
});
