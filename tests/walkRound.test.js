import { describe, it, expect } from 'vitest';
import { walkRound, DEFAULT_WALK_PARAMS as P, WALK_FINDINGS } from '../src/npc/walkRound.ts';
import { AMY_WALK_LINES } from '../src/npc/walkLines.ts';
import { VOICE_LINES as AMY_LINES } from '../src/npc/voiceLines.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { stream } from '../src/core/random.ts';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { stillWrong } from '../src/npc/wontRide.ts';

const always = () => 0;
const never = () => 0.99;
const sound = () => ({ tyres: new TyreSet(), faults: new Faults(undefined, stream(1, 'test')) });

describe('walkRound', () => {
  it('finds nothing on a sound quad', () => {
    expect(walkRound({ ...sound(), random: always }, P)).toEqual([]);
  });

  it('finds a slow puncture, and does not also call the tyre soft', () => {
    const q = sound();
    q.faults.leave('puncture', 0.5);
    q.tyres.psi = [2, 4, 4, 4];
    expect(walkRound({ ...q, random: always }, P)).toEqual(['walkPuncture']);
  });

  it('misses a puncture that has barely started', () => {
    const q = sound();
    q.faults.leave('puncture', 0.05);
    expect(walkRound({ ...q, random: always }, P)).toEqual([]);
  });

  it('notices a soft tyre with no puncture', () => {
    const q = sound();
    q.tyres.psi = [4, 4, 2.5, 4];
    expect(walkRound({ ...q, random: always }, P)).toEqual(['walkSoftTyre']);
  });

  it('ignores the hidden outrigger wheels of a two-wheeler', () => {
    const q = sound();
    q.tyres.useLayout([{ front: true, x: 0 }, { front: false, x: 0 }, { front: true, x: 1, outrigger: true }, { front: false, x: -1, outrigger: true }]);
    q.tyres.psi = [4, 4, 1.5, 1.5];
    expect(walkRound({ ...q, random: always }, P)).toEqual([]);
  });

  it('can miss things, by chance', () => {
    const q = sound();
    q.faults.leave('puncture', 0.5);
    q.faults.leave('belt', 0.6);
    expect(walkRound({ ...q, random: never }, P)).toEqual([]);
  });

  it('spots a developed belt, cable or carb fault but not a mild one, and says no more than the limit', () => {
    const q = sound();
    q.faults.leave('belt', 0.2);
    expect(walkRound({ ...q, random: always }, P)).toEqual([]);
    q.faults.leave('belt', 0.6);
    q.faults.leave('cable', 0.6);
    q.faults.leave('carb', 0.6);
    q.faults.leave('puncture', 0.6);
    const found = walkRound({ ...q, random: always }, P);
    expect(found).toEqual(['walkPuncture', 'walkBelt']);
    expect(found.length).toBe(P.maxSaid);
  });
});

describe('walk-round lines', () => {
  it('has a line for every finding, in Amy\'s main set', () => {
    for (const key of WALK_FINDINGS) {
      expect(AMY_WALK_LINES[key].lines.length).toBeGreaterThan(0);
      expect(AMY_LINES[key]).toBeDefined();
    }
  });
});

// A car's tyres are 28 psi front and 30 rear (#2183): she calls one soft at the same share under its own stock as a quad's at 4.
describe('a car\'s tyres (#2183)', () => {
  const car = () => {
    const tyres = new TyreSet();
    tyres.useStock(TOR_SPEC.tyrePsi);
    return { tyres, faults: new Faults(undefined, stream(1, 'test')) };
  };
  const share = P.softPsi / 4; // how far under its stock, as a share, a quad's tyre is when she calls it soft

  it('calls a car\'s tyre soft at the same share under its stock as a quad\'s', () => {
    for (const [under, soft] of [[share + 0.01, true], [share - 0.03, false]]) {
      const q = sound();
      q.tyres.psi = [4 * (1 - under), 4, 4, 4];
      expect(walkRound({ ...q, random: always }, P), `quad ${under}`).toEqual(soft ? ['walkSoftTyre'] : []);
      const front = car();
      front.tyres.psi = [28 * (1 - under), 28, 30, 30];
      expect(walkRound({ ...front, random: always }, P), `car front ${under}`).toEqual(soft ? ['walkSoftTyre'] : []);
      const rear = car();
      rear.tyres.psi = [28, 28, 30, 30 * (1 - under)];
      expect(walkRound({ ...rear, random: always }, P), `car rear ${under}`).toEqual(soft ? ['walkSoftTyre'] : []);
      expect(stillWrong('walkSoftTyre', rear), `still wrong ${under}`).toBe(soft);
    }
  });
});
