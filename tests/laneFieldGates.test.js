import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { glbModel } from './helpers/hedgeModels.js';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { DEFAULT_GATE_PARAMS } from '../src/world/gates.ts';
import { buildNeighbourLand } from '../src/world/neighbourLandProps.ts';
import { buildLaneFittings } from '../src/world/laneFittingsProps.ts';
import { hedgeStretches, layLandStretch, neighbourLandShape } from '../src/world/neighbourLand.ts';
import { blockWidth, leafReach } from '../src/world/hedgeSolid.ts';
import { TrafficHost } from '../src/visitors/trafficHost.ts';
import { placesBranches } from '../src/console/tree/places.ts';

// Her two field gates on the lane (#1492): the north one, and the lane's own gateway into her yard field, which was a fixed leaf. Built as the game
// builds them and worked with E as it works them.
const boxes = [];
let north, yardField, gates, prompts, host, scene;

const settle = (gate) => { gate.update(10); };
/** The solid boxes that stand in a quad's way through a gate: 1.3 m wide, 4 m either side of it. */
const inTheWay = (gate) => boxes.filter((b) => b.on && Math.abs(b.x - gate.x) < 4 + b.hx && Math.abs(b.z - gate.z) < 0.65 + b.hz && b.y - b.hy < b.ground + 1.5);

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const c = headlessContext();
  c.gateParams = { ...DEFAULT_GATE_PARAMS };
  c.fixedBox = (x, y, z, hx, hy, hz) => {
    const b = { x, y, z, hx, hy, hz, ground: c.heights.heightAt(x, z), on: true, setEnabled(v) { this.on = v; } };
    boxes.push(b);
    return b;
  };
  scene = c.scene;
  north = buildNeighbourLand(c).gate;
  [yardField] = buildLaneFittings(c).gates;
  gates = [north, yardField];
  prompts = [];
  host = {
    gates,
    gate: (id) => gates.find((g) => g.id === id),
    blockers: () => [],
    afterYouShut: () => {},
    toggle: TrafficHost.prototype.toggle,
    g: {
      scene: new THREE.Scene(), world: { groundHeightAt: () => 0 }, player: { isRiding: false, position: { x: 1e4, z: 1e4 } }, hud: { toast: () => {} },
      camera: { position: { x: 1e4, z: 1e4 } }, interaction: { add: (e) => prompts.push(e) },
    },
  };
  TrafficHost.prototype.addGatePrompts.call(host);
}, 60000);

describe('her two field gates on the lane', () => {
  it('stand at plan (912, 130) and (912, 205), both shut to begin with, and both reach the game\'s own list of gates', () => {
    expect([north.id, yardField.id]).toEqual(['northField', 'laneField']);
    const [x, z] = fromPlan([912, 205]);
    expect(Math.hypot(yardField.x - x, yardField.z - z)).toBeLessThan(0.01);
    for (const g of gates) expect(g.isOpen, g.id).toBe(false);
    const props = readFileSync(new URL('../src/world/props.ts', import.meta.url), 'utf8');
    expect(props).toContain('gates.push(neighbourLand.gate)');
    expect(props).toContain('gates.push(...laneFittings.gates)');
  });

  it('open and shut with E, the collider going and coming back, with a quad\'s width clear through when open', () => {
    expect(prompts).toHaveLength(2);
    gates.forEach((gate, i) => {
      expect(prompts[i].isAvailable(), gate.id).toBe(true);
      expect(prompts[i].prompt(), gate.id).toBe('Open the gate');
      expect(prompts[i].feedback, gate.id).toBe('latch');
      expect(inTheWay(gate).length, `${gate.id}: shut, solid across the way`).toBeGreaterThan(0);
      prompts[i].interact();
      settle(gate);
      expect(gate.isOpen, gate.id).toBe(true);
      expect(prompts[i].prompt(), gate.id).toBe('Shut the gate');
      expect(gate.solid.on, gate.id).toBe(false);
      expect(inTheWay(gate).map((b) => `(${b.x.toFixed(1)}, ${b.z.toFixed(1)})`), `${gate.id}: open`).toEqual([]);
      prompts[i].interact();
      settle(gate);
      expect(gate.isOpen, gate.id).toBe(false);
      expect(gate.solid.on, gate.id).toBe(true);
    });
  });

  it('swing into her field, east of the lane, the leaf clear of the way through', () => {
    for (const gate of gates) {
      gate.pose(1);
      scene.updateMatrixWorld(true);
      const leaf = new THREE.Box3().setFromObject(scene.getObjectByName(`gate:${gate.id}`).getObjectByName('gateLeaf'));
      expect(leaf.min.x, gate.id).toBeGreaterThan(gate.x - 0.15);
      expect(leaf.max.x, gate.id).toBeGreaterThan(gate.x + 3.5);
      expect(leaf.max.z, gate.id).toBeLessThan(gate.z - 0.9);
      gate.pose(0);
    }
  });

  it('have no hedge leaves in the way through', () => {
    const land = neighbourLandShape(LAYOUT);
    const hedge = glbModel('hedge');
    const blockReach = leafReach(hedge.root, hedge.size);
    let seed = 1492;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    let edges = 0;
    for (const s of hedgeStretches(land).filter((h) => h.axis === 'x' && Math.abs(h.at - north.x) < 1)) {
      for (const b of layLandStretch(s, { random, blockReach, width: (r, across) => blockWidth(r, across, blockReach) })) {
        for (const gate of gates) {
          const off = Math.abs(s.from + b.t - gate.z) - blockReach * b.width;
          if (off < 3) edges++;
          expect(off, gate.id).toBeGreaterThan(LAYOUT.laneFittings.gateways[0].width / 2 - 0.05);
        }
      }
    }
    expect(edges).toBeGreaterThanOrEqual(4); // the hedge does come up to both sides of both
  });

  it('are swung together by the console\'s `lane.herGates`', () => {
    const flag = placesBranches({ g: { trafficHost: host } }).lane.children().herGates;
    expect(flag.get()).toBe(false);
    flag.set(true);
    expect(gates.every((g) => g.isOpen)).toBe(true);
    expect(flag.get()).toBe(true);
    flag.set(false);
    gates.forEach(settle);
    expect(gates.some((g) => g.isOpen)).toBe(false);
  });
});
