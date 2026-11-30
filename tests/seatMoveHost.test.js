import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { SeatMoveHost } from '../src/vehicle/seatMoveHost.js';
import { YOU_ABOARD } from '../src/vehicle/benchSeat.js';
import { DEFAULT_PLAYER_PARAMS } from '../src/player/playerParams.js';

// Moving seats without getting out (#917), as the player meets it: the prompt at a free seat, the move itself (the engine and the
// handbrake left alone, the handbrake hint as getting out gives it), and "You drive" on a quad. A stand-in game, since game.js is never
// built in tests.

const at = (x, y, z) => {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.updateMatrixWorld(true);
  return o;
};

function setup({ bench = true, seats = ['left', 'mid'] } = {}) {
  // The wheel on the right (x -0.4), the passenger's seat on the left, the middle between; eyes 0.5 m above each cushion.
  const quad = {
    hasBench: bench,
    hasPillion: !bench,
    riderAnchor: at(-0.4, 0.7, 0),
    speed: 0,
    throttle: 0.2,
    parkBrake: false,
    isTipped: false,
    rider: null,
    driver: null,
    passenger: null,
    unit: { id: 'crag' },
    setRider: vi.fn(function (r) {
      this.rider = r;
    }),
    holdRev: vi.fn(),
  };
  const slots = {};
  const xs = { left: 0.4, mid: 0 };
  for (const s of seats) slots[s] = { name: s, anchor: at(xs[s], 0.7, 0), girl: null };
  const mount = { slots };
  const camera = new THREE.PerspectiveCamera();
  const player = {
    isRiding: true,
    seat: 'rider',
    benchSeat: null,
    vehicle: quad,
    params: { ...DEFAULT_PLAYER_PARAMS },
    changeSeat: vi.fn(function (seat, benchSeat = null) {
      this.seat = seat;
      this.benchSeat = benchSeat;
    }),
  };
  quad.rider = player;
  const game = {
    player,
    camera,
    input: { takeWheelSteps: vi.fn() },
    audioHub: { useCue: vi.fn() },
    benchMountOf: (q) => (q === quad && bench ? mount : null),
    hintHandbrake: vi.fn(),
    riddenUnit: { quad },
    lastUnit: null,
  };
  const eyesAt = (x) => camera.position.set(x, 1.2, 0);
  const lookAt = (x, y, z) => {
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld(true);
  };
  eyesAt(-0.4);
  lookAt(-0.4, 1.2, 5); // straight ahead
  return { host: new SeatMoveHost(game), game, quad, slots, player, eyesAt, lookAt };
}

describe('moving seats from the wheel', () => {
  it('names the free seat you look at as an E action, and moves you into it', () => {
    const { host, game, quad, slots, player, lookAt } = setup();
    lookAt(0.4, 0.7, 0);
    expect(host.prompt()).toBe('Move to the passenger seat');
    expect(host.tryMove()).toBe(true);
    expect(quad.setRider).toHaveBeenCalledWith(null, null);
    expect(player.changeSeat).toHaveBeenCalledWith('pillion', 'left');
    expect(slots.left.girl).toBe(YOU_ABOARD);
    expect(quad.passenger).toBe(player);
    expect(game.audioHub.useCue).toHaveBeenCalledWith('putDown');
  });

  it('leaves the engine and the handbrake as they were, and gives the handbrake hint as getting out does', () => {
    const { host, game, quad, lookAt } = setup();
    lookAt(0.4, 0.7, 0);
    host.tryMove();
    expect(quad.holdRev).toHaveBeenCalledWith(0.2);
    expect(quad.parkBrake).toBe(false);
    expect(game.hintHandbrake).toHaveBeenCalledWith(quad);
    expect(quad.lastLeft).toEqual({ who: 'you', braked: false });
  });

  it('names the middle seat when you look at it', () => {
    const { host, lookAt } = setup();
    lookAt(0, 0.7, 0);
    expect(host.prompt()).toBe('Move to the middle seat');
  });

  it('says to stop first on the move, and E does nothing then (no jumping out)', () => {
    const { host, quad, player, lookAt } = setup();
    quad.speed = 4;
    lookAt(0.4, 0.7, 0);
    expect(host.prompt()).toEqual({ info: 'Stop first to change seats', keys: [] });
    expect(host.tryMove()).toBe(true);
    expect(player.changeSeat).not.toHaveBeenCalled();
    expect(quad.rider).toBe(player);
  });

  it('leaves E to get you out looking ahead, at a seat someone is in, or in a vehicle with no bench', () => {
    const { host, slots, lookAt } = setup();
    expect(host.prompt()).toBeNull();
    expect(host.tryMove()).toBe(false);
    slots.left.girl = { name: 'Amy' };
    lookAt(0.4, 0.7, 0);
    expect(host.prompt()).toBeNull();
    expect(host.tryMove()).toBe(false);
    const quadBike = setup({ bench: false });
    quadBike.lookAt(0.4, 0.7, 0);
    expect(quadBike.host.tryMove()).toBe(false);
  });

  it('has no middle seat in a car', () => {
    const { host, lookAt } = setup({ seats: ['left'] });
    lookAt(0, 0.7, 0);
    expect(host.prompt()).not.toBe('Move to the middle seat');
  });
});

describe('a girl sat in it with you', () => {
  it('still counts you in it once you have moved off the wheel, so she stays put', () => {
    const { host, game, quad, lookAt } = setup();
    const unit = game.riddenUnit;
    game.boardUnit = unit;
    expect(host.youreIn(unit)).toBe(true);
    lookAt(0.4, 0.7, 0);
    host.tryMove();
    game.riddenUnit = null; // the game's getter: no longer at the wheel
    expect(host.youreIn(unit)).toBe(true);
    quad.driver = { controls: {} };
    expect(host.youreIn(unit)).toBe(false);
    game.boardUnit = null;
    quad.driver = null;
    expect(host.youreIn(unit)).toBe(false);
  });
});

describe('moving seats from a passenger seat', () => {
  const inPassengerSeat = () => {
    const s = setup();
    s.quad.rider = null;
    s.player.seat = 'pillion';
    s.player.benchSeat = 'left';
    s.slots.left.girl = YOU_ABOARD;
    s.quad.passenger = s.player;
    s.eyesAt(0.4);
    return s;
  };

  it('moves you over to the empty wheel', () => {
    const { host, quad, slots, player, lookAt } = inPassengerSeat();
    lookAt(-0.4, 0.7, 0);
    expect(host.prompt()).toBe('Move over to the wheel');
    host.tryMove();
    expect(slots.left.girl).toBeNull();
    expect(quad.setRider).toHaveBeenCalledWith(player, expect.anything());
    expect(player.changeSeat).toHaveBeenCalledWith('rider');
  });

  it('says to ask her to stop while she drives, and has no wheel to move to once stopped', () => {
    const { host, quad, lookAt } = inPassengerSeat();
    quad.driver = { controls: {} };
    lookAt(0, 0.7, 0);
    quad.speed = 4;
    expect(host.prompt()).toEqual({ info: 'Ask her to stop first', keys: [] });
    quad.speed = 0;
    lookAt(-0.4, 0.7, 0);
    expect(host.prompt()).toBeNull();
  });
});

describe('"You drive" on a quad', () => {
  const onQuad = () => {
    const s = setup({ bench: false, seats: [] });
    const her = {
      quad: s.quad,
      seatKind: 'pillion',
      fsm: { is: (st) => st === 'seated' },
      voice: { onRequest: vi.fn() },
      requestDrive: vi.fn(),
    };
    return { ...s, her };
  };

  it('is on her wheel with her on the back of yours, and not otherwise', () => {
    const { host, her, game } = onQuad();
    expect(host.wheelOptions(her).map((o) => o.label)).toEqual(['You drive']);
    her.seatKind = 'rack';
    expect(host.wheelOptions(her)).toEqual([]);
    her.seatKind = 'pillion';
    game.riddenUnit = null;
    expect(host.wheelOptions(her)).toEqual([]);
  });

  it('waits for you to stop, then puts you on the back and her at the controls', () => {
    const { host, her, quad, player } = onQuad();
    quad.speed = 3;
    host.wheelOptions(her)[0].run();
    expect(her.requestDrive).not.toHaveBeenCalled();
    expect(quad.rider).toBe(player);
    quad.speed = 0;
    host.update();
    expect(quad.setRider).toHaveBeenCalledWith(null, null);
    expect(player.changeSeat).toHaveBeenCalledWith('pillion');
    expect(quad.passenger).toBe(player);
    expect(her.requestDrive).toHaveBeenCalledWith(quad, { giveRide: true });
    expect(quad.holdRev).toHaveBeenCalled();
  });

  it('is dropped if she gets off before you stop', () => {
    const { host, her, quad } = onQuad();
    quad.speed = 3;
    host.wheelOptions(her)[0].run();
    her.fsm.is = (st) => st === 'idle';
    quad.speed = 0;
    host.update();
    expect(her.requestDrive).not.toHaveBeenCalled();
    expect(host.youDrive).toBeNull();
  });
});
