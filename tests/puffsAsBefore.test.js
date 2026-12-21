import { describe, it, expect } from 'vitest';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS } from '../src/effects/exhaustSmoke.ts';
import { DustCloud } from '../src/effects/dustCloud.ts';
import { DEFAULT_DUST_PARAMS } from '../src/world/dust.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { stream } from '../src/core/random.ts';
import { digest } from './helpers/fakeAudioHub.js';

// The exhaust smoke, the radiator's steam and the dust cloud move and fade as they did before they shared the puff pool (#1896): each is run
// for a few seconds on fixed inputs and every puff's place, size, thickness and shade compared with a run of the code before the move
// (RECORD_PUFFS=1 wrote tests/fixtures/puffsAsBefore.json). The smoke and the steam match to six figures; the dust, whose slowing became
// the smoke's (exp(-1.2 dt) for 1 - 1.2 dt), within 2 cm over a puff's life (12 mm at most on this run; a puff is 1 to 3.5 m across).

const EXPECTED = resolve(import.meta.dirname, 'fixtures/puffsAsBefore.json');
const STILL = { x: 0, y: 0, z: 0 };
const ground = (x, z) => 0.2 * Math.sin(x * 0.7) + 0.1 * Math.cos(z * 1.3); // a ground with a lift, so rolling on it shows

const engine = (frame) => ({
  params: { ...DEFAULT_ENGINE_PARAMS, condenseAirBelow: 8, condenseAirFull: 0, condenseWarmAt: 0.6, condenseDripFrom: 0.2 },
  isRunning: true, temperature: 0.15, dayTemp: 2, throttle: frame % 40 < 10 ? 0.8 : 0.2, mixture: 0.3, fouling: 0.1, oilRich: 0, cylinders: 1,
  pulses: [{ type: 'fire', strength: 1, t: 0 }, { type: frame % 9 ? 'fire' : 'misfire', strength: 0.8, t: 0.01 }],
  events: frame === 50 ? [{ type: 'stalled', t: 0 }] : [], state: 'running',
});

const round = (a) => Array.from(a, (v) => +v.toPrecision(6));

function smokeRun() {
  const s = new ExhaustSmoke(new THREE.Scene(), ground, { ...DEFAULT_SMOKE_PARAMS }, stream(1, 'puffsAsBefore'));
  const tip = new THREE.Object3D();
  tip.position.set(0.3, 0.5, -1);
  tip.rotation.y = 0.4;
  tip.updateMatrixWorld(true);
  for (let f = 0; f < 120; f++) s.update(1 / 30, engine(f), tip, { x: 1, y: 0, z: 0.5 });
  return s;
}

function steamRun() {
  const s = new ExhaustSmoke(new THREE.Scene(), ground, { ...DEFAULT_SMOKE_PARAMS, opacity: 1.2, maxPerSecond: 40, lifeMin: 0.8, lifeMax: 2.4, startSize: 0.1, endSize: 1.0, exitSpeed: 1.6, drag: 1.4, buoyancy: 1.1 }, stream(2, 'puffsAsBefore'));
  for (let f = 0; f < 90; f++) s.steam(1 / 30, new THREE.Vector3(0, 0.9, 0.4 + f * 0.02), 0.7, { x: 0, y: 0, z: 0.6 });
  return s;
}

function dustRun() {
  const d = new DustCloud(new THREE.Scene(), ground, { ...DEFAULT_DUST_PARAMS }, stream(3, 'puffsAsBefore'));
  d.wind = { x: 1.2, z: -0.4 };
  for (let f = 0; f < 150; f++) d.update(1 / 60, f < 100 ? 0.8 : 0, { x: f * 0.1, z: 2 }, { x: 6, z: 0 });
  return d;
}

const smokeState = (s) => ({ pos: round(s.pos), size: round(s.size), alpha: round(s.alpha), gray: round(s.gray) });

describe('the puffs move and fade as they did before the puff pool (#1896)', () => {
  const got = {
    smoke: digest(JSON.stringify(smokeState(smokeRun()))),
    steam: digest(JSON.stringify(smokeState(steamRun()))),
    dust: (() => { const d = dustRun(); return { pos: round(d.pos), size: round(d.size), alpha: round(d.alpha) }; })(),
  };
  if (process.env.RECORD_PUFFS) writeFileSync(EXPECTED, `${JSON.stringify(got)}\n`);
  const want = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, 'utf8')) : {};

  it('has the exhaust smoke\'s every puff where, how big, how thick and how grey it was', () => expect(got.smoke).toBe(want.smoke));
  it('has the radiator\'s steam the same', () => expect(got.steam).toBe(want.steam));

  it('has the dust cloud\'s puffs within 2 cm of where they were, the same size and thickness', () => {
    expect(want.dust).toBeTruthy();
    expect(got.dust.size.length).toBe(want.dust.size.length);
    expect(want.dust.alpha.filter((a) => a > 0).length).toBeGreaterThan(50); // a cloud in the air to compare
    let worst = 0;
    got.dust.pos.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - want.dust.pos[i])); });
    expect(worst).toBeLessThan(0.02);
    got.dust.size.forEach((v, i) => expect(v).toBeCloseTo(want.dust.size[i], 4));
    got.dust.alpha.forEach((v, i) => expect(v).toBeCloseTo(want.dust.alpha[i], 4));
  });
});
