// Small makers for the console tree's values, so each area's branch reads as a list of what exists (#1886).
import { value, type Parsed, type ValueNode } from '../shell.ts';

export const DEG = 180 / Math.PI;
export const round = (v: number, n = 3): number => Math.round(v * 10 ** n) / 10 ** n;

/** A setter for one kind of value, left out for a read-only one. What it returns is not used. */
type Setter<T> = ((v: T) => unknown) | undefined;
/** The shell's setter, from one for a kind of value: `parseValue` only hands a number to a number, a flag to a flag, a choice from the list. */
const setter = <T extends Parsed>(set: Setter<T>, is: (v: Parsed) => v is T): ((v: Parsed) => void) | undefined =>
  set &&
  ((v: Parsed): void => {
    if (is(v)) set(v);
  });
const isNumber = (v: Parsed): v is number => typeof v === 'number';
const isFlag = (v: Parsed): v is boolean => typeof v === 'boolean';

export const num = (get: () => number, set: Setter<number>, min?: number, max?: number, unit = '', help = ''): ValueNode =>
  value({ type: 'number', get: () => round(get()), set: setter(set, isNumber), min, max, unit, help });
export const ro = (get: () => number, unit = '', help = ''): ValueNode => value({ type: 'number', get: () => round(get()), unit, help });
export const flag = (get: () => unknown, set: Setter<boolean>, help = ''): ValueNode => value({ type: 'bool', get, set: setter(set, isFlag), help });
export const text = (get: () => unknown, help = ''): ValueNode => value({ type: 'text', get, help });
export const choice = <C extends string>(choices: readonly C[], get: () => unknown, set: Setter<C>, help = ''): ValueNode =>
  value({ type: 'choice', choices, get, set: setter(set, (v): v is C => choices.some((c) => c === v)), help });
