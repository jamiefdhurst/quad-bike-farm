import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { TOOL_IDS } from '../src/items/toolKit.ts';
import { HELD, VIEW, framing, posesOf, toCamera, turn, tipped, holdInView } from '../src/items/heldView.ts';
import { readSource } from '../tools/sourceFiles.mjs';

// #201: your hands are never drawn, so each thing you carry is framed with its grip just out of shot and its working end in view.

const CARRIED = ['jerryCan', 'hoseGun', 'toolbox', 'oilBottle', 'coolantBottle', 'antiGelBottle', 'plugAdditive', 'batterySmall', 'batteryBig', 'boosterPack', 'jumpLeads',
  'feedBucket', 'round', 'log', 'brushwood', 'winchHook', 'chainHook', 'ropeHook',
  // #223: the parts you take off at the bench and hold up to look at, turned to the light either way (posesOf).
  'plugPart', 'filterPart', 'pistonPart', 'chainPart',
  // #224: the dipstick and the rag you wipe it on, and the stick you dip the tank with.
  'dipstick', 'dipRag', 'tankStick',
  // #517: the kit's hand tools, held up by the handle with the working end in view.
  ...TOOL_IDS.map((id) => `tool:${id}`),
  // #2189: a new part off the spares shelf, by how big it is.
  'newPart:small', 'newPart:medium', 'newPart:large', 'newPart:huge'];

describe('what you hold, framed with your hand out of shot', () => {
  it('has a place for everything you carry in front of you, and nothing else', () => {
    expect(Object.keys(HELD).sort()).toEqual([...CARRIED].sort());
  });

  for (const kind of CARRIED) {
    it(`${kind}: its grip is out of shot and some of it is in, from 4:3 to 21:9`, () => {
      const e = HELD[kind];
      for (const aspect of [VIEW.aspects[0], 16 / 9, VIEW.aspects[1]]) {
        for (const pose of posesOf(e, kind)) {
          const { grip, show } = framing(e, aspect, pose);
          expect(grip, `${kind} at ${aspect.toFixed(2)}: a grip point shows`).toBeLessThanOrEqual(-0.03);
          expect(show, `${kind} at ${aspect.toFixed(2)}: none of it shows`).toBeGreaterThanOrEqual(0.05);
        }
      }
    });
  }

  it('the jerry can tips about its handle to pour, so the handle stays where it was and some of the can still shows', () => {
    const e = HELD.jerryCan;
    const start = e.grip.map((p) => toCamera(e, p));
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const pose = tipped('jerryCan', t);
      const mid = toCamera(pose, [0, 0.465, 0]);
      expect(Math.hypot(...mid.map((v, i) => v - start[1][i])), `t ${t.toFixed(1)}`).toBeLessThan(1e-9);
      for (const aspect of VIEW.aspects) expect(framing(e, aspect, pose).show, `t ${t.toFixed(1)}`).toBeGreaterThanOrEqual(0.05);
    }
    expect(tipped('jerryCan', 1).rot[2]).toBeCloseTo(e.rot[2] + e.tip);
  });

  it('turns points the way three.js does, so the table means what the game shows', () => {
    const o = new THREE.Object3D();
    holdInView(o, 'toolbox');
    o.updateMatrixWorld(true);
    for (const p of HELD.toolbox.grip) {
      const want = new THREE.Vector3(...p).applyMatrix4(o.matrixWorld);
      const got = toCamera(HELD.toolbox, p);
      expect(Math.hypot(got[0] - want.x, got[1] - want.y, got[2] - want.z)).toBeLessThan(1e-9);
    }
    const r = turn([1, 0, 0], [0, Math.PI / 2, 0]);
    expect(r[2]).toBeCloseTo(-1);
  });

  it('is checked against the game\'s own camera: its field of view and near plane', () => {
    const src = readSource('src/game.ts');
    const m = src.match(/new THREE\.PerspectiveCamera\(([\d.]+), [^,]+, ([\d.]+),/);
    expect(m, 'the camera in game.ts').toBeTruthy();
    expect([Number(m[1]), Number(m[2])]).toEqual([VIEW.fov, VIEW.near]);
  });

  it('a grip in the middle of the view fails the check, so the check can see one', () => {
    const e = { ...HELD.toolbox, at: [0, 0, -0.8] };
    expect(framing(e, VIEW.aspects[0]).grip).toBeGreaterThan(0);
  });
});
