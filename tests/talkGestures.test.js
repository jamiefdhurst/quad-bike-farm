import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { gestureFor, gestureTag, offFacing, talkBeat } from '../src/npc/talkGestures.ts';
import { Companion } from '../src/npc/companion.ts';
import { CompanionVoice } from '../src/npc/companionVoice.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { chances } from '../src/core/random.ts';

const ctx = (over = {}) => ({
  handsFree: true,
  from: { x: 0, y: 0, z: 0 },
  you: { x: 0, y: 1.7, z: 4 },
  quad: { x: 5, y: 0.6, z: 0 },
  chance: 0,
  minPoint: 1.5,
  maxPoint: 25,
  random: () => 0.5,
  facing: null,
  maxAngle: 1.75,
  ...over,
});

describe('talkGestures', () => {
  it('tags a line about a quad, and one to you, by its situation', () => {
    expect(gestureTag('faultPuncture')).toBe('quad');
    expect(gestureTag('diagnoseRich')).toBe('quad');
    expect(gestureTag('stallSad')).toBe('quad');
    expect(gestureTag('playerBack')).toBe('you');
    expect(gestureTag('waitingStanding')).toBe(null);
    expect(gestureTag('waitingStanding', { gesture: 'you' })).toBe('you'); // a lines table can tag its own
  });

  it('points at the quad a line is about, and at you for a line to you', () => {
    expect(gestureFor('faultBelt', null, 'That is the drive belt.', ctx())).toEqual({ kind: 'point', at: { x: 5, y: 0.6, z: 0 } });
    expect(gestureFor('playerBack', null, 'There you are.', ctx())).toEqual({ kind: 'point', at: { x: 0, y: 1.7, z: 4 } });
  });

  it('does not point at something right beside her or far off, nor with her hands full, nor for a sound', () => {
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ quad: { x: 1, y: 0, z: 0 } }))).toBe(null);
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ quad: { x: 40, y: 0, z: 0 } }))).toBe(null);
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ handsFree: false }))).toBe(null);
    expect(gestureFor('faultBelt', null, { sound: 'laugh' }, ctx())).toBe(null);
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ quad: null }))).toBe(null); // no quad known: nothing to point at
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ facing: Math.PI }))).toEqual({ kind: 'point', at: { x: 5, y: 0.6, z: 0 } }); // off to her side
    expect(gestureFor('faultBelt', null, 'Belt.', ctx({ facing: -Math.PI / 2 }))).toBe(null); // right behind her
  });

  it('talks with her hands on any other line, by her chance', () => {
    expect(gestureFor('waitingStanding', null, 'Well?', ctx({ chance: 0.6, random: () => 0.5 }))).toEqual({ kind: 'talk' });
    expect(gestureFor('waitingStanding', null, 'Well?', ctx({ chance: 0.4, random: () => 0.5 }))).toBe(null);
    expect(gestureFor(null, null, 'Banter.', ctx({ chance: 1 }))).toEqual({ kind: 'talk' }); // banter has no situation
  });

  it('measures how far round from her facing something is', () => {
    expect(offFacing({ x: 0, z: 0 }, { x: 0, z: 5 }, 0)).toBeCloseTo(0);
    expect(offFacing({ x: 0, z: 0 }, { x: 5, z: 0 }, 0)).toBeCloseTo(Math.PI / 2);
    expect(offFacing({ x: 0, z: 0 }, { x: 0, z: -5 }, 0.1)).toBeCloseTo(Math.PI - 0.1);
  });

  it('moves her hands more as her voice is louder', () => {
    expect(talkBeat(1, 0)).toBeGreaterThan(talkBeat(0, 0));
    expect(talkBeat(1, 0.7)).toBeLessThanOrEqual(1);
  });

  it('gives Jess more talking with her hands than Amy', () => {
    const p = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...CHARACTERS.find((c) => c.id === id).params }).talkHandsChance;
    expect(p('jess')).toBeGreaterThan(p('amy'));
  });
});

/** A girl stood in the scene with two arms of bones (shoulder, elbow, wrist), enough for the posers to move. */
function standIn() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  const bones = {};
  for (const [side, name] of [[1, 'Left'], [-1, 'Right']]) {
    const arm = new THREE.Bone();
    arm.position.set(0.18 * side, 1.4, 0);
    const fore = new THREE.Bone();
    fore.position.set(0, -0.28, 0);
    const hand = new THREE.Bone();
    hand.position.set(0, -0.26, 0);
    arm.add(fore);
    fore.add(hand);
    root.add(arm);
    Object.assign(bones, { [`${name}Arm`]: arm, [`${name}ForeArm`]: fore, [`${name}Hand`]: hand });
  }
  const loud = { level: 0.8 };
  const her = Object.assign(Object.create(Companion.prototype), {
    chance: chances(1, 'test'),
    scene,
    root,
    rig: { bones },
    params: { ...DEFAULT_COMPANION_PARAMS, talkHandsChance: 1 },
    fsm: { is: (...s) => s.includes('idle') },
    heading: 0,
    waving: null,
    pointing: null,
    reaction: null,
    talkHands: null,
    attend: () => {},
    voice: { listener: new THREE.Vector3(0, 1.7, 4), loudness: () => loud.level },
  });
  return { her, bones };
}

const handAt = (bones, side) => bones[`${side}Hand`].getWorldPosition(new THREE.Vector3());

describe('the poser plays a line\'s gesture', () => {
  it('points her arm at the quad a line is about', () => {
    const { her, bones } = standIn();
    const before = handAt(bones, 'Left');
    const g = her.gestureWithLine('faultPuncture', null, 'One of the tyres is soft.', 3, new THREE.Vector3(6, 0.5, 0));
    expect(g.kind).toBe('point');
    for (let i = 0; i < 30; i++) her.posePointing(1 / 30);
    const after = handAt(bones, 'Left'); // it is on her left, so her left arm
    expect(after.x).toBeGreaterThan(before.x + 0.3); // out towards the quad
    expect(after.y).toBeGreaterThan(before.y + 0.3); // up from her side
  });

  it('points at you for a line to you', () => {
    const { her, bones } = standIn();
    her.gestureWithLine('playerBack', null, 'There you are.', 3);
    for (let i = 0; i < 30; i++) her.posePointing(1 / 30);
    expect(handAt(bones, 'Right').z).toBeGreaterThan(0.4); // forward, to you in front of her (dead ahead: the right)
  });

  it('brings both hands up in front of her for a line she talks with her hands, and lets them go after', () => {
    const { her, bones } = standIn();
    const before = handAt(bones, 'Right');
    expect(her.gestureWithLine('waitingStanding', null, 'Are we doing something?', 1).kind).toBe('talk');
    for (let i = 0; i < 20; i++) her.poseTalkHands(1 / 30);
    const during = handAt(bones, 'Right');
    expect(during.z).toBeGreaterThan(before.z + 0.15);
    expect(handAt(bones, 'Left').z).toBeGreaterThan(0.1);
    for (let i = 0; i < 60; i++) her.poseTalkHands(1 / 30); // the line has ended
    expect(her.talkHands).toBe(null);
  });

  it('lets a new line\'s point take over from talking with her hands, but not from showing you a sight', () => {
    const { her } = standIn();
    her.gestureWithLine('waitingStanding', null, 'Well?', 5);
    expect(her.gestureWithLine('faultBelt', null, 'The belt.', 2, new THREE.Vector3(0, 0.5, 6)).kind).toBe('point');
    expect(her.talkHands).toBe(null);
    her.startPointing({ x: 0, y: 0, z: 9 }, 5); // a sight she has brought you to
    expect(her.gestureWithLine('waitingStanding', null, 'Look.', 2)).toBe(null);
  });

  it('lets a new line talked with her hands take over from the last line\'s point', () => {
    const { her } = standIn();
    her.gestureWithLine('faultBelt', null, 'The belt.', 2, new THREE.Vector3(0, 0.5, 6));
    expect(her.gestureWithLine('waitingStanding', null, 'Well?', 2).kind).toBe('talk');
    expect(her.pointing).toBe(null);
    expect(her.gestureText()).toBe('talking with her hands');
  });

  it('a sight\'s point takes her arm from her talking hands', () => {
    const { her } = standIn();
    her.gestureWithLine('waitingStanding', null, 'Well?', 5);
    her.startPointing({ x: 0, y: 0, z: 9 }, 5);
    expect(her.talkHands).toBe(null);
  });

  it('keeps her hands to herself while they are full', () => {
    const { her } = standIn();
    her.carry = { thing: 'bale' }; // carrying is read from this
    expect(her.gestureWithLine('waitingStanding', null, 'Heavy.', 2)).toBe(null);
  });
});

describe('a line carries its gesture from the voice', () => {
  it('speaking a line about a quad points at that quad', () => {
    const seen = [];
    const voice = Object.assign(Object.create(CompanionVoice.prototype), {
      companion: { gestureWithLine: (...a) => seen.push(a) },
      head: new THREE.Vector3(0, 1.6, 0),
      listener: new THREE.Vector3(0, 1.7, 3),
      params: { ...DEFAULT_COMPANION_PARAMS, captions: false },
      soundParams: { muted: true, masterVolume: 0 },
      speech: { stop: () => {}, say: () => false },
      sounds: { say: () => 2, stop: () => {} },
      chatter: { lines: { faultBelt: { lines: ['That is the belt.'] } }, holdFor: () => {} },
      floor: { left: 0 },
      hud: { caption: () => {} },
      about: new THREE.Vector3(5, 0.5, 0),
    });
    voice.speak('That is the belt.', { situation: 'faultBelt' });
    expect(seen).toHaveLength(1);
    const [situation, entry, line, seconds, about] = seen[0];
    expect([situation, entry.lines[0], line, seconds]).toEqual(['faultBelt', 'That is the belt.', 'That is the belt.', 2]);
    expect(about.x).toBe(5);
  });

  it('a line said out of earshot still has its gesture', () => {
    const seen = [];
    const voice = Object.assign(Object.create(CompanionVoice.prototype), {
      companion: { gestureWithLine: (...a) => seen.push(a) },
      head: new THREE.Vector3(0, 1.6, 0),
      listener: new THREE.Vector3(0, 1.7, 500),
      params: { ...DEFAULT_COMPANION_PARAMS, captions: false },
      chatter: { lines: {} },
    });
    expect(voice.speak('Well?', {})).toBe(0);
    expect(seen).toHaveLength(1);
    expect(seen[0][3]).toBeGreaterThan(0); // as long as the line would take
  });

  it('say hands the line its situation', () => {
    const seen = [];
    const voice = Object.assign(Object.create(CompanionVoice.prototype), {
      companion: { gestureWithLine: (...a) => seen.push(a) },
      head: new THREE.Vector3(0, 1.6, 0),
      listener: new THREE.Vector3(0, 1.7, 3),
      params: { ...DEFAULT_COMPANION_PARAMS, captions: false },
      soundParams: { muted: true, masterVolume: 0 },
      speech: { stop: () => {}, say: () => false },
      sounds: { say: () => 2, stop: () => {} },
      chatter: { lines: { faultBelt: { lines: ['That is the belt.'] } }, pick: () => 'That is the belt.', holdFor: () => {} },
      floor: { left: 0 },
      hud: { caption: () => {} },
      about: null,
    });
    expect(voice.say('faultBelt', { force: true })).toBe('That is the belt.');
    expect(seen[0][0]).toBe('faultBelt');
  });

  it('what she says watching an engine is about that quad, and nothing after', () => {
    const quad = { position: new THREE.Vector3(7, 0.5, 2), practising: false, bodges: null, choke: 0 };
    const unit = { quad, model: 'farm300', engine: { state: 'running', isRunning: true, events: [], temperature: 1, rich: 0 } };
    const seen = [];
    const voice = Object.assign(Object.create(CompanionVoice.prototype), {
      companion: { fsm: { is: () => false }, content: { update: () => {} }, params: DEFAULT_COMPANION_PARAMS, quad: null },
      head: new THREE.Vector3(0, 1.6, 0),
      params: DEFAULT_COMPANION_PARAMS,
      engineWatch: new Map(),
      coldNearTime: 0,
      chatter: { time: 0 },
    });
    for (const m of ['watchOil', 'watchHeat', 'watchDiesel', 'watchWater', 'watchCarbIce', 'watchDieselWax', 'watchDieselAir', 'watchDiagnosis', 'watchThrash', 'watchBlame', 'watchLeftRunning', 'watchDrip', 'watchCoolant', 'watchSpit', 'watchHistory', 'watchQuirks']) voice[m] = () => {};
    voice.watchFaults = function () { seen.push(this.about); };
    voice.watchEngines(0.1, { units: [unit], ridden: null }, false, 3);
    expect(seen[0]).toBe(quad.position);
    expect(voice.about).toBe(null);
  });
});

