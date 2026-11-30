import { describe, it, expect } from 'vitest';
import { KIND_OF_MODEL, kindOf, bigsOf, bigOf, bigFor } from '../src/vehicle/bigFleet.js';
import { HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../src/vehicle/quadSpecs.js';
import { GO_KINDS } from '../src/npc/tractorGo.js';

const unit = (model, id = model) => ({ model, id, quad: { id } });

describe('the big vehicles as a list', () => {
  it('knows the kind of every big model, and that a quad is none', () => {
    for (const spec of [HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC]) expect(KIND_OF_MODEL[spec.id]).toBeTruthy();
    expect(Object.values(KIND_OF_MODEL).sort()).toEqual([...GO_KINDS].sort());
    expect(kindOf(unit('hartley', 'hartley-2'))).toBe('tractor');
    expect(kindOf({ spec: YAK_SPEC })).toBe('utv');
    expect(kindOf(unit('farm300'))).toBeNull();
  });

  it('gives each of two of a kind, the first first, and the one a unit, quad or mount belongs to', () => {
    const a = { kind: 'tractor', unit: unit('hartley'), mount: {} };
    const b = { kind: 'tractor', unit: unit('hartley', 'hartley-2'), mount: {} };
    const away = { kind: 'finch', unit: null };
    const bigs = [a, away, b];
    expect(bigsOf(bigs, 'tractor')).toEqual([a, b]);
    expect(bigOf(bigs, 'tractor')).toBe(a);
    expect(bigFor(bigs, b.unit)).toBe(b);
    expect(bigFor(bigs, b.unit.quad)).toBe(b);
    expect(bigFor(bigs, b.mount)).toBe(b);
    expect(bigFor(bigs, {})).toBeNull();
  });

  it('still finds a car left at home today, with no unit, but never lists it as here', () => {
    const away = { kind: 'finch', unit: null, spec: FINCH_SPEC };
    expect(bigOf([away], 'finch')).toBe(away);
    expect(bigsOf([away], 'finch')).toEqual([]);
    expect(bigOf([], 'tor')).toBeNull();
  });
});
