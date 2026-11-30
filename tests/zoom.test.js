import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { zoomHeld, zoomKind, stepZoom, zoomFov } from '../src/player/zoom.js';
import { Player } from '../src/player/player.js';
import { DEFAULT_PLAYER_PARAMS as P, PLAYER_PARAM_RANGES } from '../src/player/playerParams.js';
import { Game } from '../src/game.js';
import { DEFAULT_CONTROLS_PARAMS } from '../src/vehicle/controls.js';

// Holding V brings what you're looking at closer, from any seat (#620).

describe('the zoom, pure', () => {
  const riding = { riding: true, lookEnabled: true, lookBack: 0, v: true };

  it('holds only riding, free to look, and not turned round', () => {
    expect(zoomHeld(riding)).toBe(true);
    expect(zoomHeld({ ...riding, riding: false })).toBe(false);
    expect(zoomHeld({ ...riding, lookEnabled: false })).toBe(false);
    expect(zoomHeld({ ...riding, lookBack: 0.2 })).toBe(false);
    expect(zoomHeld({ ...riding, v: false })).toBe(false);
  });

  it('leans in to the dash only at the controls with the dash in front of your eyes', () => {
    const down = P.zoomDashDown + 10;
    expect(zoomKind({ seat: 'rider', dashAngle: 5, lookDown: down }, P)).toBe('dash');
    expect(zoomKind({ seat: 'rider', dashAngle: P.zoomDashAim + 10, lookDown: down }, P)).toBe('view');
    expect(zoomKind({ seat: 'rider', dashAngle: null, lookDown: down }, P)).toBe('view');
    expect(zoomKind({ seat: 'pillion', dashAngle: 5, lookDown: down }, P)).toBe('view');
  });

  it('zooms the road from a car\'s seat, whose dash sits only about 10 degrees under the resting view, until you look down at it', () => {
    expect(zoomKind({ seat: 'rider', dashAngle: 10, lookDown: 0 }, P)).toBe('view');
    expect(zoomKind({ seat: 'rider', dashAngle: 3, lookDown: 8 }, P)).toBe('dash');
  });

  it('narrows to the zoom field of view over the lean-in time, and eases back', () => {
    let s = { amount: 0, kind: 'view' };
    for (let t = 0; t < P.dashZoomTime - 0.05; t += 0.05) s = stepZoom(s, true, 0.05, P, () => 'view');
    expect(s.amount).toBeLessThan(1);
    s = stepZoom(s, true, 0.05, P, () => 'view');
    expect(s.amount).toBe(1);
    expect(zoomFov(75, s, P)).toBe(P.zoomFov);
    expect(P.zoomFov).toBe(25);
    for (let t = 0; t < P.dashZoomTime + 0.01; t += 0.05) s = stepZoom(s, false, 0.05, P, () => 'dash');
    expect(s).toEqual({ amount: 0, kind: 'view' });
    expect(zoomFov(75, s, P)).toBe(75);
  });

  it('picks what it brings closer only as it starts, so looking about with it held keeps it', () => {
    let s = stepZoom({ amount: 0, kind: 'view' }, true, 0.1, P, () => 'dash');
    expect(s.kind).toBe('dash');
    s = stepZoom(s, true, 0.1, P, () => 'view');
    expect(s.kind).toBe('dash');
    expect(zoomFov(75, { amount: 1, kind: 'dash' }, P)).toBe(P.dashZoomFov);
  });

  it('has a range for its tunables', () => {
    for (const k of ['zoomFov', 'zoomDashAim', 'zoomDashDown']) expect(PLAYER_PARAM_RANGES[k]).toHaveLength(3);
  });
});

// The Player's own update, on a stand-in with a real camera and a dash straight ahead of it or below it.
function player({ seat = 'rider', mode = 'riding', keys = ['KeyV'], dashAt = new THREE.Vector3(0, -0.4, -0.6) } = {}) {
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const dash = new THREE.Group();
  dash.position.copy(dashAt);
  const model = new THREE.Group();
  model.add(dash);
  model.userData.dash = { group: dash };
  const p = Object.create(Player.prototype);
  Object.assign(p, {
    camera, params: { ...P }, baseFov: 75, mode, seat, ridePitch: -12 * Math.PI / 180, lookEnabled: true, lookBackTurn: 0,
    zoom: { amount: 0, kind: 'view' }, vehicle: { model }, input: { isDown: (k) => keys.includes(k) },
  });
  return p;
}
const hold = (p, s = 0.5) => {
  for (let t = 0; t < s; t += 0.05) p.updateZoom(0.05);
};

describe('the Player holding V', () => {
  it('narrows the field of view to 25 degrees at the controls looking along the lane, the dash out of the way', () => {
    const p = player();
    hold(p);
    expect(p.zoom.kind).toBe('view');
    expect(p.camera.fov).toBeCloseTo(25);
  });

  it('narrows it the same from the back and from a bench seat', () => {
    for (const benchSeat of [null, 'left', 'mid']) {
      const p = player({ seat: 'pillion', dashAt: new THREE.Vector3(0, 0, -2) }); // the dash right ahead makes no difference off the controls
      p.benchSeat = benchSeat;
      hold(p);
      expect(p.zoom.kind).toBe('view');
      expect(p.camera.fov).toBeCloseTo(25);
    }
  });

  it('leans in to the dash at the controls when you are looking down at it', () => {
    const p = player();
    p.camera.lookAt(new THREE.Vector3(0, -0.4, -0.6));
    p.camera.updateMatrixWorld();
    p.ridePitch = -34 * Math.PI / 180; // looking down at it, as the camera now is
    hold(p);
    expect(p.zoom.kind).toBe('dash');
    expect(p.camera.fov).toBeCloseTo(P.dashZoomFov);
  });

  it('gives way to looking back (C)', () => {
    const p = player({ keys: ['KeyV', 'KeyC'] });
    p.lookBackTurn = 0.5;
    hold(p);
    expect(p.zoom.amount).toBe(0);
    expect(p.camera.fov).toBe(75);
  });

  it('does nothing on foot', () => {
    const p = player({ mode: 'foot' });
    hold(p);
    expect(p.zoom.amount).toBe(0);
    expect(p.camera.fov).toBe(75);
  });
});

describe('V on foot', () => {
  it('still pushes the quad you are looking at, and not from the seat', () => {
    const q = {
      position: new THREE.Vector3(0, 0, 0), yaw: 0, parkBrake: false, pushDir: null, say() {},
      controlsParams: { ...DEFAULT_CONTROLS_PARAMS },
    };
    const unit = { spec: {}, quad: q };
    const host = { handsFull: false, pushing: null, player: { isRiding: false, position: new THREE.Vector3(0, 0, -1.5) } };
    const input = { isDown: (k) => k === 'KeyV' };
    Game.prototype.pushOnFoot.call(host, input, unit);
    expect(host.pushing).toBe(unit);
    expect(q.pushDir).not.toBe(null);
    const riding = { ...host, pushing: null, player: { ...host.player, isRiding: true } };
    q.pushDir = null;
    Game.prototype.pushOnFoot.call(riding, input, unit);
    expect(riding.pushing).toBe(null);
    expect(q.pushDir).toBe(null);
  });
});
