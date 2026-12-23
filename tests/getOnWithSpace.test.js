import { describe, it, expect, vi, afterEach } from 'vitest';
import { PAD } from '../src/input/gamepad.ts';
import { Input } from '../src/core/input.ts';
import { pressSpace } from '../src/player/getOnOff.ts';
import { padButton, padPrompt } from '../src/input/padLabels.ts';
import { keyNow, rebind } from '../src/input/keyMap.ts';
import { normalisePrompt } from '../src/interaction/prompt.ts';
import { promptKeys } from '../src/hud/hud.ts';

// Space gets you on and works the parking brake from the seat (#2119): the press that gets you on must not also set or let off the brake.
// The real Input reads the key or the pad, and the real pressSpace does what game.ts's frame has it do on foot and in the seat.

// A browser Gamepad stand-in: pressed buttons by index.
function raw(down = []) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 }));
  return { connected: true, id: 'Test pad', buttons, axes: [0, 0, 0, 0] };
}
const setPad = (pad) => vi.stubGlobal('navigator', { getGamepads: () => [pad] });

function setup(pad = null) {
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('document', { addEventListener() {} });
  setPad(pad);
  const input = new Input({});
  const quad = { parkBrake: true }; // left on when you got off
  const game = { input, player: { isRiding: false, flying: false }, achievements: { note: vi.fn() } };
  const vehicle = { board: vi.fn(() => { game.player.isRiding = true; }) }; // on, as unitBoard's mount does
  // One frame as game.ts's has it: in the seat Space is the parking brake, on foot it is getting on what you look at.
  const frame = (ctx = null) => {
    if (ctx) input.poll(0.016, ctx);
    if (game.player.isRiding) pressSpace(game, quad, null);
    else pressSpace(game, null, vehicle);
    input.endFrame();
  };
  return { input, quad, game, vehicle, frame };
}
const key = (code, repeat = false) => ({ code, repeat, preventDefault() {} });

describe('getting on with Space (#2119)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gets you on with one press of Space, and the brake is as you left it while the key stays down', () => {
    const { input, quad, vehicle, frame } = setup();
    input.onKeyDown(key('Space'));
    frame();
    expect(vehicle.board).toHaveBeenCalledTimes(1);
    expect(quad.parkBrake).toBe(true);
    for (let i = 0; i < 31; i++) {
      if (i % 2) input.onKeyDown(key('Space', true)); // the keyboard's own repeat while it is held
      frame();
      expect(quad.parkBrake, `frame ${i + 2}`).toBe(true);
    }
    input.onKeyUp(key('Space'));
    frame();
    expect(quad.parkBrake).toBe(true);
    // A fresh press in the seat lets it off.
    input.onKeyDown(key('Space'));
    frame();
    expect(quad.parkBrake).toBe(false);
    expect(vehicle.board).toHaveBeenCalledTimes(1);
  });

  it('gets you on with the pad\'s Y held over the frame you get on, and the brake is as you left it', () => {
    const { quad, vehicle, frame } = setup(raw([PAD.Y]));
    frame({ mode: 'foot' });
    expect(vehicle.board).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 31; i++) {
      frame({ mode: 'ride', seat: 'rider', gear: 0, gears: 4 });
      expect(quad.parkBrake, `frame ${i + 2}`).toBe(true);
    }
    setPad(raw());
    frame({ mode: 'ride', seat: 'rider', gear: 0, gears: 4 });
    setPad(raw([PAD.Y]));
    frame({ mode: 'ride', seat: 'rider', gear: 0, gears: 4 });
    expect(quad.parkBrake).toBe(false);
  });

  it('does nothing on foot looking at nothing, or while you fly, where Space is up', () => {
    const { input, game, vehicle } = setup();
    input.onKeyDown(key('Space'));
    pressSpace(game, null, null);
    game.player.flying = true;
    pressSpace(game, null, vehicle);
    expect(vehicle.board).not.toHaveBeenCalled();
    expect(game.player.isRiding).toBe(false);
  });

  it('is named Space on the keyboard, Y on the pad on foot, and follows a player who moved the parking brake', () => {
    expect(keyNow('Space', {})).toBe('Space');
    expect(padButton('Space', 'foot')).toBe('Y');
    // The vehicle's prompt as the HUD draws it, on the keyboard and on the pad.
    const ride = normalisePrompt({ action: 'Ride the Farm 300', key: 'Space', keys: [['K', 'Ignition']] });
    expect(promptKeys(ride)).toMatchObject({ action: 'Ride the Farm 300', keyLabel: 'Space' });
    expect(promptKeys(ride, (p) => padPrompt(p, 'foot'))).toMatchObject({ keyLabel: 'Y' });
    // Moved to H before this change: H gets you on as well now, and Space is help, as the swap left it.
    const moved = rebind({}, 'Space', 'KeyH');
    expect(keyNow('Space', moved)).toBe('H');
  });
});
