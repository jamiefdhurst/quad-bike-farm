import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { drivingMethods } from '../src/npc/companionDriving.ts';
import { Companion } from '../src/npc/companion.ts';
import { Seat } from '../src/vehicle/bonnet.ts';
import { AMY_SHOUT_LINES, JESS_SHOUT_LINES } from '../src/npc/shoutFaultLines.ts';
import { chances } from '../src/core/random.ts';

// A quad with its seat off (#922): the girls don't get on it, and asked to, she says so.

const quadWith = (off) => {
  const liftSeat = new Seat();
  liftSeat.set(off);
  return { label: 'Farm 300', liftSeat, hasPillion: true, hasRack: true, isTipped: false, speed: 0, unit: { id: 'farm300' } };
};

function girl() {
  const say = vi.fn();
  const her = Object.assign(Object.create(Companion.prototype), drivingMethods, {
    chance: chances(1, 'test'),
    voice: { say },
    fsm: { is: () => false, transition: vi.fn() },
    params: {},
    inStorm: false,
  });
  her.avoidsFriendOn = () => false;
  her.takenByOther = () => false;
  her.friendDriving = () => null;
  her.wontRide = () => null;
  her.refusesMoto = () => false;
  return { her, say };
}

describe('a quad with its seat off and the girls (#922)', () => {
  it('has a line for each girl, Amy plain and Jess making a joke of it', () => {
    expect(AMY_SHOUT_LINES.shoutSeat.lines.length).toBeGreaterThan(1);
    expect(JESS_SHOUT_LINES.shoutSeat.length).toBeGreaterThan(1);
    for (const l of [...AMY_SHOUT_LINES.shoutSeat.lines, ...JESS_SHOUT_LINES.shoutSeat]) expect(l).not.toMatch(/—|\bhe\b|\bshe\b|\bthey\b/);
  });

  it('is not one she would drive, ride on the back of or sit on the rack of', () => {
    const { her } = girl();
    const off = quadWith(true);
    expect(her.seatOff(off)).toBe(true);
    expect(her.canDrive(off)).toBe(false);
    expect(her.canRidePillion(off)).toBe(false);
    expect(her.canRideRackOn(off)).toBe(false);
    const on = quadWith(false);
    expect(her.seatOff(on)).toBe(false);
    expect(her.canDrive(on)).toBe(true);
  });

  it('nor one whose seat is on its way back on', () => {
    const { her } = girl();
    const q = quadWith(true);
    q.liftSeat.toggle();
    q.liftSeat.update(0.2);
    expect(her.seatOff(q)).toBe(true);
  });

  it('asked to get on the back or to drive it, she says the seat is off and stays where she is', () => {
    const { her, say } = girl();
    const off = quadWith(true);
    her.requestMount(off);
    expect(say).toHaveBeenCalledWith('shoutSeat', { urgent: true, chance: 1 });
    expect(her.fsm.transition).not.toHaveBeenCalled();
    say.mockClear();
    her.requestDrive(off);
    expect(say).toHaveBeenCalledWith('shoutSeat', { urgent: true, chance: 1 });
  });

  it('offers the wheel\'s "Get on it" all the same, and answers it with the line', () => {
    const { her, say } = girl();
    const off = quadWith(true);
    off.position = new THREE.Vector3(2, 0, 0);
    off.engine = { isRunning: false };
    her.root = new THREE.Object3D();
    her.fsm.is = () => false; // stood about
    her.isStandingBeside = () => true;
    her.motMind = () => 'ok';
    const acts = her.getActions([off]);
    expect(acts.some((a) => a.kind === 'drive')).toBe(false); // she won't drive it
    const mount = acts.find((a) => a.kind === 'mount' && a.quad === off);
    expect(mount.label).toBe('Get on the Farm 300');
    mount.run();
    expect(say).toHaveBeenCalledWith('shoutSeat', { urgent: true, chance: 1 });
  });
});

describe('getting on a quad with its seat off yourself (#922)', () => {
  it('won\'t put you on it until the seat is back on', async () => {
    const { Game } = await import('../src/game.ts');
    const liftSeat = new Seat();
    liftSeat.set(true);
    const playerMount = vi.fn();
    const host = { player: { isRiding: false, mount: playerMount }, tooFastToMount: () => false, bigs: { cabs: () => [] } };
    const unit = { quad: { liftSeat, setRider: vi.fn() } };
    Game.prototype.mount.call(host, unit);
    expect(playerMount).not.toHaveBeenCalled();
    liftSeat.toggle();
    liftSeat.update(0.5);
    Game.prototype.mount.call(host, unit); // on its way back on: not yet
    expect(playerMount).not.toHaveBeenCalled();
  });
});

describe('a girl on her way to a quad whose seat comes off (#922)', () => {
  it('says so when she gets there and stays stood, rather than getting on', async () => {
    const { STATES } = await import('../src/npc/companion.ts');
    for (const goal of ['drive', 'mount']) {
      const { her, say } = girl();
      const q = quadWith(true);
      q.speed = 0;
      Object.assign(her, {
        quad: q, params: {}, pace: 'brisk', wetNow: 0, needs: { rest: 0, excitement: 0 }, mood: { pace: () => 1 },
        lookLeadLeft: 0, root: new THREE.Object3D(), farFrom: null, walkToward: () => true, rig: { setTimeScale: () => {}, play: () => {} },
      });
      const transition = vi.fn();
      her.fsm = { is: () => false, transition };
      const data = { goal, target: () => ({ position: new THREE.Vector3(0.8, 0, 0), side: 1, facing: 0 }) };
      STATES.walking.update.call(her, 0.016, data);
      expect(say, goal).toHaveBeenCalledWith('shoutSeat', { urgent: true, chance: 1 });
      expect(transition.mock.calls.map((c) => c[0]), goal).toEqual(['idle']);
    }
  });
});
