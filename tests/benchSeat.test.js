import { describe, expect, it } from 'vitest';
import { benchDismountSpots, pickBenchSeat, seatLookedAt, seatMoveLabel, seatYouCanMoveTo } from '../src/vehicle/benchSeat.js';
import { planSeats } from '../src/npc/utvRide.js';
import { UtvRide } from '../src/npc/utvRide.js';
import { UTV_STAND } from '../src/vehicle/utvModel.js';

describe('pickBenchSeat', () => {
  it('takes the seat by the door when it is free', () => {
    expect(pickBenchSeat([])).toBe('left');
  });
  it('takes the middle when the other girl has the door seat', () => {
    expect(pickBenchSeat(['left'])).toBe('mid');
    expect(pickBenchSeat(new Set(['left']))).toBe('mid');
  });
  it('takes the door seat if only the middle is gone', () => {
    expect(pickBenchSeat(['mid'])).toBe('left');
  });
  it('finds nothing when the bench is full', () => {
    expect(pickBenchSeat(['left', 'mid'])).toBeNull();
  });
});

describe('benchDismountSpots', () => {
  it('starts at the door and tries further out, then fore and aft', () => {
    const spots = benchDismountSpots(UTV_STAND.left);
    expect(spots[0]).toEqual([UTV_STAND.left.x, UTV_STAND.left.z]);
    expect(spots[1][0]).toBeGreaterThan(spots[0][0]);
    expect(spots.length).toBe(4);
  });
});

describe('a girl joining while you are on the bench', () => {
  it('counts your seat as taken', () => {
    const ride = new UtvRide(undefined, () => 0.5);
    expect([...ride.taken({ girls: [], playerSeat: 'left' })]).toEqual(['left']);
    expect(ride.taken({ girls: [], playerSeat: null }).size).toBe(0);
  });
  it('plans the other girl into the seat you left', () => {
    const { seats } = planSeats(['jess'], new Set(['left']), () => 0.99);
    expect(seats[0].seat).not.toBe('left');
  });
});

describe('seatYouCanMoveTo (#917)', () => {
  const seats = ['driver', 'left', 'mid'];
  it('gives a free seat you look at', () => {
    expect(seatYouCanMoveTo({ seats, taken: ['driver'], lookingAt: 'left', yours: 'driver' })).toBe('left');
    expect(seatYouCanMoveTo({ seats, taken: new Set(['left']), lookingAt: 'driver', yours: 'left' })).toBe('driver');
  });
  it('gives nothing for a seat someone is in', () => {
    expect(seatYouCanMoveTo({ seats, taken: ['driver', 'mid'], lookingAt: 'mid', yours: 'driver' })).toBeNull();
  });
  it('gives nothing for a seat the vehicle has not got (a car has no middle)', () => {
    expect(seatYouCanMoveTo({ seats: ['driver', 'left'], taken: ['driver'], lookingAt: 'mid', yours: 'driver' })).toBeNull();
    expect(seatYouCanMoveTo({ seats, taken: [], lookingAt: 'rearLeft', yours: 'driver' })).toBeNull();
  });
  it('gives nothing looking at the door, at nothing or at your own seat', () => {
    expect(seatYouCanMoveTo({ seats, taken: ['driver'], lookingAt: 'door', yours: 'driver' })).toBeNull();
    expect(seatYouCanMoveTo({ seats, taken: ['driver'], lookingAt: null, yours: 'driver' })).toBeNull();
    expect(seatYouCanMoveTo({ seats, taken: [], lookingAt: 'driver', yours: 'driver' })).toBeNull();
  });
});

describe('seatLookedAt (#917)', () => {
  // Sat at the wheel on the right (x -0.4), the passenger cushion 0.8 m to the left and 0.45 m down, the back seat behind.
  const eye = { x: -0.4, y: 1.2, z: 0 };
  const seats = [
    { name: 'driver', at: { x: -0.4, y: 0.75, z: 0 } },
    { name: 'left', at: { x: 0.4, y: 0.75, z: 0 } },
    { name: 'rearLeft', at: { x: 0.4, y: 0.75, z: -1 } },
  ];
  const towards = (p) => {
    const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
    const l = Math.hypot(d.x, d.y, d.z);
    return { x: d.x / l, y: d.y / l, z: d.z / l };
  };
  it('picks the seat in the middle of your view', () => {
    expect(seatLookedAt(eye, towards(seats[1].at), seats, { yours: 'driver' })).toBe('left');
    expect(seatLookedAt(eye, towards(seats[2].at), seats, { yours: 'driver' })).toBe('rearLeft');
  });
  it('picks nothing looking ahead, out of the door or down at your own seat', () => {
    expect(seatLookedAt(eye, { x: 0, y: 0, z: 1 }, seats, { yours: 'driver' })).toBeNull();
    expect(seatLookedAt(eye, { x: -1, y: 0, z: 0 }, seats, { yours: 'driver' })).toBeNull();
    expect(seatLookedAt(eye, { x: 0, y: -1, z: 0 }, seats, { yours: 'driver' })).toBeNull();
  });
});

describe('seatMoveLabel (#917)', () => {
  it('names each seat as the prompt says it', () => {
    expect(seatMoveLabel('left')).toBe('Move to the passenger seat');
    expect(seatMoveLabel('driver')).toBe('Move over to the wheel');
    expect(seatMoveLabel('rearRight')).toBe('Move into the back');
  });
});
