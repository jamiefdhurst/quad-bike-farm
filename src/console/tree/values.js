// Small makers for the console tree's values, so each area's branch reads as a list of what exists (#1886).
import { value } from '../shell.js';

export const DEG = 180 / Math.PI;
export const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;

export const num = (get, set, min, max, unit = '', help = '') => value({ type: 'number', get: () => round(get()), set, min, max, unit, help });
export const ro = (get, unit = '', help = '') => value({ type: 'number', get: () => round(get()), unit, help });
export const flag = (get, set, help = '') => value({ type: 'bool', get, set, help });
export const text = (get, help = '') => value({ type: 'text', get, help });
export const choice = (choices, get, set, help = '') => value({ type: 'choice', choices, get, set, help });
