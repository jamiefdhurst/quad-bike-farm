import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { STICK, SMEAR, OilCheck, TankCheck, filmLength, filmAgainstMarks, oilAge, oilTint, tankWetLine, fuelBelowNeck, jessHears, torchOn, OIL_KEY, TANK_KEY } from '../src/vehicle/dipCheck.js';
import { DEFAULT_SUMP_PARAMS as S, readStick } from '../src/vehicle/sump.js';
import { DEFAULT_DIP_PARAMS as D } from '../src/vehicle/tankDip.js';
import { ToolsHost } from '../src/items/toolsHost.js';
import { JESS_TANK_SLOSH_LINES } from '../src/npc/tankDipLines.js';
import { JESS_LINES } from '../src/npc/jessLines.js';

// #224: the oil and the tank checked by eye. The stick shows the oil and the stick's wet line shows the fuel; nothing says it in words.

describe('the oil on the dipstick', () => {
  it('comes to the bottom mark at the bottom mark and the top one at the top, in between in between', () => {
    expect(filmLength(S.minMark, S)).toBeCloseTo(STICK.lowMark, 6);
    expect(filmLength(1, S)).toBeCloseTo(STICK.highMark, 6);
    const half = filmLength((S.minMark + 1) / 2, S);
    expect(half).toBeCloseTo((STICK.lowMark + STICK.highMark) / 2, 6);
  });

  it('reads against the marks as the words the stick used to give did', () => {
    for (const level of [0, 0.1, 0.2, 0.25, 0.35, 0.6, 0.9, 1.0, 1.1, 1.3]) {
      const words = readStick(level, 0, S).text;
      const seen = filmAgainstMarks(filmLength(level, S));
      const want = /Nothing/.test(words) ? 'dry' : /below/.test(words) ? 'below' : /Over|over/.test(words) ? 'over' : 'between';
      expect(seen, `level ${level}: ${words}`).toBe(want);
    }
  });

  it('rises steadily with the oil, so more oil is always further up', () => {
    let last = -1;
    for (let l = 0; l <= S.maxLevel; l += 0.02) {
      const f = filmLength(l, S);
      expect(f).toBeGreaterThanOrEqual(last);
      last = f;
    }
  });

  it('darkens as the oil ages, from honey to black, and a service brings it back', () => {
    const lum = (age) => oilTint(age).reduce((a, b) => a + b);
    expect(lum(oilAge(0))).toBeGreaterThan(lum(oilAge(0.15)));
    expect(lum(oilAge(0.15))).toBeGreaterThan(lum(oilAge(0.35)));
    expect(oilAge(5)).toBe(1);
    expect(oilAge(0)).toBe(0);
  });
});

describe('the dipstick check', () => {
  it('goes pull, wipe, push home and pull again, then back in, and only the second pull shows the level', () => {
    const c = new OilCheck({ level: 0.6, wear: 0 }, S, D);
    expect(c.step).toBe('pulled');
    expect(c.film).toBe(SMEAR); // smeared all the way up: no use
    expect(c.press()).toBe('wiped');
    expect(c.film).toBe(0);
    expect(c.press()).toBe('dipping');
    c.update(D.dipSeconds / 2);
    expect(c.out).toBeCloseTo(0); // right down in the tube
    expect(c.press()).toBe('dipping'); // a press while it's going in does nothing
    c.update(D.dipSeconds / 2 + 0.01);
    expect(c.step).toBe('read');
    expect(c.out).toBe(1);
    expect(c.film).toBeCloseTo(filmLength(0.6, S), 6);
    expect(c.press()).toBe('done');
  });

  it('reads within the noise of the real level, never more', () => {
    for (const noise of [-1, 1]) {
      const c = new OilCheck({ level: 0.6, noise }, S, D);
      c.press();
      c.press();
      c.update(D.dipSeconds + 0.1);
      expect(Math.abs(c.film - filmLength(0.6, S))).toBeLessThanOrEqual(filmLength(0.6 + S.readNoise, S) - filmLength(0.6, S) + 1e-9);
    }
  });
});

describe('the tank check', () => {
  it('looks in with the cap off, then dips a stick wet to the fuel, then puts the cap back', () => {
    const c = new TankCheck({ share: 0.5 }, D);
    expect(c.step).toBe('open');
    expect(c.wet).toBe(0);
    expect(c.surface.below).toBeCloseTo(D.neckDepth + 0.5 * D.tankDepth);
    expect(c.press()).toBe('stick');
    expect(c.wet).toBeCloseTo(0.5 * D.tankDepth);
    expect(c.press()).toBe('done');
  });

  it('has the wet line follow the fuel, empty dry and full wet all the way', () => {
    expect(tankWetLine(0, D)).toBe(0);
    expect(tankWetLine(1, D)).toBeCloseTo(D.tankDepth);
    expect(fuelBelowNeck(1, D)).toBeCloseTo(D.neckDepth);
    expect(fuelBelowNeck(0, D)).toBeCloseTo(D.neckDepth + D.tankDepth);
    expect(new TankCheck({ share: 0 }, D).surface.dry).toBe(true);
  });

  it('lights a torch only once it is dark', () => {
    expect(torchOn(0.1, D)).toBe(false);
    expect(torchOn(0.9, D)).toBe(true);
  });
});

// A stand-in game and a vehicle, for the host that works the checks from Y and U.
function stage({ level = 0.6, litres = 6, wear = 0.1, dashStyle = 'farm300' } = {}) {
  const g = {
    sumpParams: S,
    dipParams: D,
    camera: new THREE.Object3D(),
    hud: { toast: vi.fn(), setStatus: vi.fn() },
    audioHub: { useCue: vi.fn() },
    achievements: { note: vi.fn() },
    notebook: { note: vi.fn() },
    oilBottle: { worldPosition: () => ({ x: 100, z: 100 }) },
    player: { isRiding: false },
    daylight: { darkness: 0 },
  };
  const carried = new THREE.Object3D();
  g.camera.add(carried);
  const quad = {
    sump: { level, checked: false, tooMuch: false },
    engine: { params: {} },
    fuel: { litres, params: { tankCapacity: 12, reserveLitres: 2 } },
    quirks: new Set(),
    shownFuel: litres / 12,
    position: { x: 0, z: 0 },
  };
  const unit = { quad, engine: { wear }, spec: { dashStyle, engine: {} } };
  const keys = { pressed: new Set(), down: new Set() };
  const input = { wasPressed: (k) => keys.pressed.has(k), isDown: (k) => keys.down.has(k) };
  const tools = new ToolsHost(g);
  // As the frame does it: dipKeys only on foot looking at the vehicle, updateDip every frame after the keys.
  const frame = (dt = 0.016, looking = true) => {
    if (looking) tools.dipKeys(unit, input, dt);
    tools.updateDip(dt);
    keys.pressed.clear();
  };
  const tap = (k) => {
    keys.pressed.add(k);
    keys.down.add(k);
    frame();
    keys.down.delete(k);
    frame();
  };
  return { g, unit, quad, tools, tap, frame, carried, keys };
}

const filmOf = (g) => g.camera.getObjectByName('oilFilm');

describe('Y at a quad: the dipstick by hand', () => {
  it('shows the film to the level on the stick, says nothing, and the prompt says what the next press does', () => {
    const { g, tools, tap, frame, unit, carried } = stage({ level: 0.6 });
    expect(tools.stickKey(unit)).toBe(OIL_KEY.none);
    tap('KeyY');
    expect(g.camera.getObjectByName('held-dipstick')).toBeTruthy();
    expect(carried.visible).toBe(false); // what you carry is out of the way
    expect(tools.stickKey(unit)).toBe(OIL_KEY.pulled);
    tap('KeyY'); // wipe
    expect(filmOf(g).visible).toBe(false);
    tap('KeyY'); // push home and pull again
    for (let i = 0; i < 100; i++) frame();
    expect(tools.dip.check.step).toBe('read');
    const film = filmOf(g).scale.y;
    expect(Math.abs(film - filmLength(0.6, S))).toBeLessThanOrEqual(filmLength(0.6 + S.readNoise, S) - filmLength(0.6, S) + 1e-9);
    expect(filmAgainstMarks(film)).toBe('between');
    expect(g.achievements.note).toHaveBeenCalledWith('dipstick');
    tap('KeyY'); // back in
    expect(g.camera.getObjectByName('held-dipstick')).toBeUndefined();
    expect(carried.visible).toBe(true);
    expect(g.hud.toast).not.toHaveBeenCalled();
  });

  it('shows a low sump below the bottom mark and an overfilled one over the top', () => {
    for (const [level, want] of [[0.2, 'below'], [1.3, 'over']]) {
      const { g, tap, frame } = stage({ level });
      tap('KeyY');
      tap('KeyY');
      tap('KeyY');
      for (let i = 0; i < 100; i++) frame();
      expect(filmAgainstMarks(filmOf(g).scale.y), `level ${level}`).toBe(want);
      expect(g.hud.toast).not.toHaveBeenCalled();
    }
  });

  it('colours the film by the oil\'s age', () => {
    const fresh = stage({ wear: 0 });
    const old = stage({ wear: 0.4 });
    fresh.tap('KeyY');
    old.tap('KeyY');
    const lum = (s) => filmOf(s.g).material.color.r + filmOf(s.g).material.color.g;
    expect(lum(fresh)).toBeGreaterThan(lum(old) + 0.5);
  });

  it('goes back in if you look away, get on it or open a screen: any frame the keys aren\'t read at it', () => {
    const { g, tools, tap, frame } = stage();
    tap('KeyY');
    frame(0.016, false);
    expect(tools.dip).toBeNull();
    expect(g.camera.getObjectByName('held-dipstick')).toBeUndefined();
  });

  it('doesn\'t carry a press of Y at one vehicle over to the next you look at', () => {
    const { tools, keys, unit, frame } = stage();
    const other = { ...unit, quad: { ...unit.quad } };
    const input = { wasPressed: (k) => keys.pressed.has(k), isDown: (k) => keys.down.has(k) };
    keys.pressed.add('KeyY');
    keys.down.add('KeyY');
    frame();
    keys.down.delete('KeyY');
    tools.dipKeys(other, input, 0.016);
    expect(tools.dip).toBeFalsy();
  });

  it('holding Y to top up says it is pouring, not where the oil is', () => {
    const { g, quad, frame } = stage({ level: 0.4 });
    g.oilBottle.worldPosition = () => ({ x: 1, z: 1 });
    quad.sump.pour = vi.fn(() => 0.01);
    const keys = { KeyY: true };
    const input = { wasPressed: () => false, isDown: (k) => !!keys[k] };
    const tools = new ToolsHost(g);
    tools.yHeld = 0.6;
    tools.dipstick({ quad, engine: {} }, input, 0.1);
    expect(g.hud.setStatus).toHaveBeenCalledWith('Topping up the oil');
    frame();
  });
});

describe('U at a quad: the tank by eye', () => {
  it('takes the cap off to look in, dips a stick wet to the fuel, and puts the cap back, with no toast', () => {
    for (const litres of [0.5, 6, 11.5]) {
      const { g, tools, tap, unit } = stage({ litres });
      tap('KeyU');
      expect(g.camera.getObjectByName('tank-neck')?.visible).toBe(true);
      expect(tools.tankKey(unit)).toBe(TANK_KEY.open);
      tap('KeyU');
      const stick = g.camera.getObjectByName('held-tank-stick');
      expect(stick.visible).toBe(true);
      const wet = stick.userData.wet.scale.y;
      expect(Math.abs(wet - (litres / 12) * D.tankDepth), `${litres} l`).toBeLessThanOrEqual(D.readNoise * D.tankDepth + 1e-6);
      tap('KeyU');
      expect(g.camera.getObjectByName('tank-neck')).toBeUndefined();
      expect(g.hud.toast).not.toHaveBeenCalled();
    }
  });

  it('shows the fuel at its depth below the neck as you look in', () => {
    const { g, tap } = stage({ litres: 3 });
    tap('KeyU');
    const fuel = g.camera.getObjectByName('fuel');
    expect(-fuel.position.y).toBeGreaterThan(D.neckDepth + 0.6 * D.tankDepth);
    expect(-fuel.position.y).toBeLessThan(D.neckDepth + 0.9 * D.tankDepth);
  });

  it('glows with the torch in the dark and not by day', () => {
    const { g, tap } = stage();
    tap('KeyU');
    const fuel = g.camera.getObjectByName('fuel');
    expect(fuel.material.emissive.getHex()).toBe(0);
    g.daylight.darkness = 0.9;
    tap('KeyU');
    expect(g.camera.getObjectByName('held-tank-stick').userData.wet.material.emissive.getHex()).not.toBe(0);
  });
});

describe('Jess listening to the slosh', () => {
  const girl = (knows = false) => ({ character: { id: 'jess' }, voice: { say: vi.fn(), knowsQuirk: () => knows } });
  const rockable = (litres, dashStyle) => {
    const s = stage({ litres, dashStyle });
    s.quad.physics = { rollTorque: vi.fn() };
    return s;
  };

  it('hears only plenty or next to nothing', () => {
    expect(jessHears(0.1, D)).toBe('low');
    expect(jessHears(0.3, D)).toBe('plenty');
    expect(jessHears(0.9, D)).toBe('plenty');
  });

  it('rocks a quad with no gauge and says what she hears, and leaves one with a gauge she trusts', () => {
    const low = rockable(1, 'farm300');
    const c = girl();
    expect(low.tools.jessRocks(c, low.unit, true)).toBe(true);
    expect(c.voice.say.mock.calls[0][0]).toBe('tankSloshLow');
    for (let i = 0; i < 80; i++) low.tools.updateRocks(0.016);
    const pushes = low.quad.physics.rollTorque.mock.calls.map(([t]) => t);
    expect(pushes.length).toBe(4);
    expect(pushes.reduce((a, b) => a + b)).toBeCloseTo(0); // it ends where it started

    for (const spec of [{ threeWheeler: true }, { car: true }]) {
      const s = rockable(1, 'farm300');
      s.unit.spec = { ...s.unit.spec, ...spec };
      expect(s.tools.jessRocks(girl(), s.unit, true), JSON.stringify(spec)).toBe(false);
    }
    const bike = rockable(1, 'trail');
    bike.quad.bike = {};
    expect(bike.tools.jessRocks(girl(), bike.unit, true)).toBe(false); // a bike would fall over

    const trusted = rockable(6, 'bruin');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(trusted.tools.jessRocks(girl(), trusted.unit)).toBe(false);
    expect(trusted.tools.jessRocks(girl(true), trusted.unit)).toBe(true); // a gauge she knows lies
    vi.restoreAllMocks();
  });

  it('has her lines in her set', () => {
    for (const key of Object.keys(JESS_TANK_SLOSH_LINES)) expect(JESS_LINES[key], key).toBeDefined();
  });
});
