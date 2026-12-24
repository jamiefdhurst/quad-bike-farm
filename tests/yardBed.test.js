import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';

import * as yardBedModule from '../src/world/yardBed.ts';
import { yardHeard, yardBed, YARD_FADE, tapAt, tapHeard, TAP_REACH } from '../src/world/yardBed.ts';
import { DEFAULT_SOUND_PARAMS, SOUND_PARAM_RANGES } from '../src/audio/audioParams.ts';
import { AudioHub } from '../src/audio/engineAudio.ts';
import { barnFrame } from '../src/world/barn.ts';
import { chances } from '../src/core/random.ts';
import { recordingHub } from './helpers/fakeAudioHub.js';

// The yard's sound bed (#817): chosen inside the yard and not outside, silent in the barn, louder in wind, a tap that drips faster in rain.
const two = LAYOUT;
const slab = two.farmstead.slab;
const mid = { x: (slab.minX + slab.maxX) / 2, z: (slab.minZ + slab.maxZ) / 2 };

describe('the yard bed', () => {
  it('is full on the concrete and gone well outside it', () => {
    expect(yardHeard(two, mid.x, mid.z)).toBe(1);
    expect(yardHeard(two, slab.minX + 1, slab.minZ + 1)).toBe(1);
    expect(yardHeard(two, slab.maxX + YARD_FADE, mid.z)).toBe(0);
    expect(yardHeard(two, slab.minX - 100, mid.z)).toBe(0);
    expect(yardHeard(two, mid.x, slab.maxZ + 200)).toBe(0);
  });
  it('fades over the metres beyond the slab, getting quieter the further out you go', () => {
    const at = (d) => yardHeard(two, slab.maxX + d, mid.z);
    expect(at(2)).toBeLessThan(1);
    expect(at(2)).toBeGreaterThan(at(8));
    expect(at(8)).toBeGreaterThan(at(13));
  });
  it('is silent inside the barn, where its own sounds are heard, and halves as you go in', () => {
    expect(yardHeard(two, mid.x, mid.z, 1)).toBe(0);
    expect(yardHeard(two, mid.x, mid.z, 0.5)).toBeCloseTo(0.5);
  });
  it('rattles more in the wind and drips faster in rain, and does neither out of earshot', () => {
    expect(yardBed(1, 1, 0).tin).toBeGreaterThan(yardBed(1, 0.1, 0).tin);
    expect(yardBed(1, 0.5, 1).tin).toBe(yardBed(1, 0.5, 0).tin); // #1408: the rain has its own sound and no longer adds to the tin
    expect(yardBed(1, 0, 1).dripEvery).toBeLessThan(yardBed(1, 0, 0).dripEvery);
    expect(yardBed(0, 1, 1).tin).toBe(0);
    expect(yardBed(0, 1, 1).dripEvery).toBe(Infinity);
  });
  it('drips from the tap at the barn wall, heard only as you pass it, not across the yard', () => {
    const at = tapAt(two);
    const wall = two.farmstead.yard.wall;
    expect(Math.hypot(at.x - wall.x, at.z - wall.z)).toBeLessThan(1);
    expect(tapHeard(two, at.x, at.z)).toBe(1);
    expect(tapHeard(two, at.x + 3, at.z)).toBeGreaterThan(tapHeard(two, at.x + 6, at.z));
    expect(tapHeard(two, at.x + TAP_REACH, at.z)).toBe(0);
    expect(tapHeard(two, mid.x, mid.z)).toBeLessThan(yardHeard(two, mid.x, mid.z));
    expect(tapHeard(two, at.x, at.z, 1)).toBe(0);
    expect(tapHeard({}, 0, 0)).toBe(0);
  });
  it('has a volume that can be tuned', () => {
    expect(DEFAULT_SOUND_PARAMS.yardVolume).toBeGreaterThan(0);
    expect(SOUND_PARAM_RANGES.yardVolume).toEqual([0, 0.5, 0.005]);
  });
});

// The loose tin (#1408): a sheet on the barn's roof that lifts and knocks back on its purlin in the gusts, not a constant tinkle; silent in still air.
describe('the loose tin on the barn roof', () => {
  const { TIN_STILL, tinAt } = yardBedModule;
  it('lies still in still air and below a light breeze, gust or none', () => {
    expect(TIN_STILL).toBeGreaterThan(0.2); // fog's wind (0.3 of the 1.5 that is full) is still air
    for (const wind of [0, 0.1, 0.2, TIN_STILL - 0.01]) {
      for (const gust of [0, 0.5, 1]) {
        const bed = yardBed(1, wind, 0, gust);
        expect(bed.tin, `wind ${wind}, gust ${gust}`).toBe(0);
        expect(bed.knockEvery, `wind ${wind}, gust ${gust}`).toBe(Infinity);
      }
    }
  });
  it('knocks more often and harder as the wind rises, most of all in a gust', () => {
    const light = yardBed(1, TIN_STILL + 0.1, 0, 1);
    const strong = yardBed(1, 1, 0, 1);
    const between = yardBed(1, 1, 0, 0);
    expect(light.knockEvery).toBeLessThan(Infinity);
    expect(strong.knockEvery).toBeLessThan(light.knockEvery);
    expect(strong.tin).toBeGreaterThan(light.tin);
    expect(strong.knockEvery).toBeLessThan(between.knockEvery);
    expect(between.knockEvery).toBeGreaterThan(8); // quiet between the gusts
  });
  it('is not heard out of earshot', () => {
    for (const level of [0, 0.01]) {
      expect(yardBed(level, 1, 0, 1).tin).toBe(0);
      expect(yardBed(level, 1, 0, 1).knockEvery).toBe(Infinity);
    }
  });
  it('is not louder or busier in the rain, which has its own sound', () => {
    for (const wind of [0.1, 0.5, 1]) {
      for (const gust of [0, 1]) {
        expect(yardBed(1, wind, 1, gust).tin).toBe(yardBed(1, wind, 0, gust).tin);
        expect(yardBed(1, wind, 1, gust).knockEvery).toBe(yardBed(1, wind, 0, gust).knockEvery);
      }
    }
  });
  it('is on the barn roof\'s eaves, above its wall and at its edge', () => {
    const at = tinAt(two);
    const b = two.barn;
    const local = barnFrame(two).toLocal(at.x, at.z);
    expect(at.y).toBeGreaterThan(b.wallHeight);
    expect(at.y).toBeLessThan(b.ridge);
    expect(Math.abs(local.x - b.x)).toBeGreaterThan(b.halfX - 0.5);
    expect(Math.abs(local.x - b.x)).toBeLessThan(b.halfX + 1);
    expect(Math.abs(local.z - b.z)).toBeLessThan(b.halfZ);
    expect(tinAt({})).toBe(null);
  });

  // Played through a stand-in context that makes no sound and writes down what is made: a frame every 50 ms for a minute.
  const play = (wind, gust, level = 1) => {
    const { hub, ctx, nodes } = recordingHub(100);
    const at = { x: 3, y: 6, z: -4 };
    const stub = { ...hub, knockTin: AudioHub.prototype.knockTin, params: { ...DEFAULT_SOUND_PARAMS, muted: true }, chance: chances(7, 'test'), random: chances(7, 'test')('hubSounds'), nextDrip: 0 };
    for (let i = 0; i < 1200; i++) {
      ctx.currentTime += 0.05;
      AudioHub.prototype.setYard.call(stub, level, wind, 0, null, { at, gust: typeof gust === 'function' ? gust(i * 0.05) : gust });
    }
    return { nodes, at };
  };
  it('makes nothing at all in still air or out of earshot', () => {
    expect(play(0.1, 1).nodes).toHaveLength(0);
    expect(play(1, 1, 0).nodes).toHaveLength(0);
  });
  it('knocks now and then in a wind, each from the barn roof through a panner, more in gusts', () => {
    const gusty = play(0.7, (t) => ((t % 12) < 4 ? 1 : 0));
    const knocks = gusty.nodes.filter((n) => n.kind === 'src');
    expect(knocks.length).toBeGreaterThan(3);
    expect(knocks.length).toBeLessThan(60); // now and then, not a patter
    for (const k of knocks) {
      const panner = k.out[0]?.self?.out?.[0]?.self ?? k.out[0]?.out?.[0];
      expect(panner?.kind).toBe('panner');
      expect(panner.events).toContain(`positionX=${gusty.at.x}`);
    }
    expect(play(0.7, 0).nodes.filter((n) => n.kind === 'src').length).toBeLessThan(knocks.length);
  });
});
