import { describe, it, expect } from 'vitest';
import { Keys, DEFAULT_KEY_PARAMS, KEY_PARAM_RANGES } from '../src/items/keys.js';

const keys = (o = {}, rolls = [0.99]) => {
  let i = 0;
  const k = new Keys({ ...DEFAULT_KEY_PARAMS, ...o }, () => rolls[i++ % rolls.length]);
  k.ensure(['farm300', 'bruin']);
  return k;
};
const out = { nearBoard: false, cover: 1, x: 100, z: 50 };
const yard = { nearBoard: true, cover: 0, x: 0, z: 0 };

describe('the keys on the board (#210)', () => {
  it('starts every key and spare on its hook, and a vehicle bought later with its key in it', () => {
    const k = keys();
    expect(k.keys.farm300.at).toBe('board');
    expect(k.spares.farm300).toBe('board');
    k.ensure(['hornet'], 'in');
    expect(k.keys.hornet.at).toBe('in');
    k.ensure(['farm300'], 'in');
    expect(k.keys.farm300.at).toBe('board'); // one it already has stays where it is
  });

  it('will not switch on with the key on the board, and does with it taken from the board', () => {
    const k = keys();
    expect(k.switchOn('farm300')).toEqual({ ok: false, at: 'board', last: null });
    expect(k.useBoard('farm300')).toBe('takeKey');
    expect(k.keys.farm300.at).toBe('you');
    expect(k.switchOn('farm300').ok).toBe(true);
    expect(k.keys.farm300.at).toBe('in');
  });

  it('leaves a key not put back where it was left: in the ignition out in the field, and it still starts there', () => {
    const k = keys({ grassChance: 0 });
    k.useBoard('farm300');
    k.switchOn('farm300');
    expect(k.left('farm300', 'you', out)).toBe(null);
    expect(k.keys.farm300.at).toBe('in');
    expect(k.switchOn('farm300').ok).toBe(true);
  });

  it('hangs the key back when it is switched off and left near the board', () => {
    const k = keys();
    k.useBoard('farm300');
    k.switchOn('farm300');
    expect(k.left('farm300', 'you', yard)).toEqual({ type: 'hung', id: 'farm300', which: 'key' });
    expect(k.keys.farm300.at).toBe('board');
  });

  it('leaves one lying in the grass where it was got off, and it is found there and picked up', () => {
    const k = keys({ grassChance: 1 }, [0, 0.5, 0.5]);
    k.useBoard('bruin');
    k.switchOn('bruin');
    const e = k.left('bruin', 'you', out);
    expect(e.type).toBe('grass');
    expect(Math.hypot(e.x - out.x, e.z - out.z)).toBeLessThanOrEqual(DEFAULT_KEY_PARAMS.dropSpread);
    expect(k.lying()).toEqual([{ id: 'bruin', x: e.x, z: e.z }]);
    expect(k.switchOn('bruin')).toEqual({ ok: false, at: 'grass', last: 'you' });
    expect(k.pickUp('bruin')).toBe(true);
    expect(k.switchOn('bruin').ok).toBe(true);
  });

  it('never leaves one in short grass or on the yard', () => {
    const k = keys({ grassChance: 1 }, [0]);
    k.useBoard('bruin');
    k.switchOn('bruin');
    expect(k.left('bruin', 'you', { ...out, cover: 0 })).toBe(null);
    expect(k.keys.bruin.at).toBe('in');
  });

  it('has Jess pocket one sometimes when she gets off, and nobody else', () => {
    let pocketed = 0;
    let seed = 1234;
    const random = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
    for (let i = 0; i < 200; i++) {
      const k = new Keys({ ...DEFAULT_KEY_PARAMS, grassChance: 0 }, random);
      k.ensure(['farm300']);
      k.started('farm300', 'jess');
      if (k.gotOff('farm300', 'jess')?.type === 'pocket') pocketed += 1;
    }
    expect(pocketed).toBeGreaterThan(20);
    expect(pocketed).toBeLessThan(70); // about one time in five
    const amy = keys({ pocketChance: 1, grassChance: 0 }, [0]);
    amy.started('farm300', 'amy');
    expect(amy.gotOff('farm300', 'amy')).toBe(null);
    expect(amy.left('farm300', 'amy', out)).toBe(null);
    const you = keys({ pocketChance: 1, grassChance: 0 }, [0]);
    you.started('farm300', 'jess');
    expect(you.left('farm300', 'jess', out)).toBe(null); // switched off and left: no second roll for her pocket
  });

  it('gets a pocketed key back by asking Jess, or she hangs it back herself in the end', () => {
    const k = keys({ pocketChance: 1 }, [0]);
    k.started('farm300', 'jess');
    expect(k.gotOff('farm300', 'jess').type).toBe('pocket');
    expect(k.keeping('jess')).toEqual(['farm300']);
    expect(k.switchOn('farm300')).toEqual({ ok: false, at: 'jess', last: 'jess' });
    expect(k.askFor('farm300', 'amy')).toBe(false);
    expect(k.askFor('farm300', 'jess')).toBe(true);
    expect(k.keys.farm300.at).toBe('you');

    const later = keys({ pocketChance: 1 }, [0]);
    later.started('farm300', 'jess');
    later.gotOff('farm300', 'jess');
    expect(later.update(DEFAULT_KEY_PARAMS.keepFor - 1)).toEqual([]);
    expect(later.update(2)).toEqual([{ type: 'giveIn', id: 'farm300' }]);
    expect(later.keys.farm300.at).toBe('board');
  });

  it('starts it with the spare while the key is missing, and hangs the spare back on the spares hook', () => {
    const k = keys({ pocketChance: 1 }, [0]);
    k.started('farm300', 'jess');
    k.gotOff('farm300', 'jess');
    expect(k.boardAct('farm300')).toBe('takeSpare');
    expect(k.useBoard('farm300')).toBe('takeSpare');
    expect(k.spares.farm300).toBe('you');
    expect(k.switchOn('farm300').ok).toBe(true);
    expect(k.spares.farm300).toBe('in');
    expect(k.left('farm300', 'you', yard)).toEqual({ type: 'hung', id: 'farm300', which: 'spare' });
    expect(k.spares.farm300).toBe('board');
    expect(k.boardAct('bruin')).toBe('takeKey');
  });

  it('lets a girl drive off without waiting for a key: the key off the board, or the spare if it is gone', () => {
    const k = keys({ grassChance: 1 }, [0.5]);
    k.started('farm300', 'amy');
    expect(k.keys.farm300).toMatchObject({ at: 'in', last: 'amy' });
    k.left('farm300', 'amy', out);
    expect(k.keys.farm300.at).toBe('grass');
    k.started('farm300', 'jess');
    expect(k.spares.farm300).toBe('in');
    expect(k.keys.farm300.at).toBe('grass');
  });

  it('has the girls know who had it last', () => {
    const k = keys({ grassChance: 1, pocketChance: 0 }, [0]);
    expect(k.lineFor('farm300', 'amy')).toBe('keyOnBoard');
    k.started('farm300', 'amy');
    k.left('farm300', 'amy', out);
    expect(k.keys.farm300).toMatchObject({ at: 'grass', last: 'amy' });
    expect(k.lineFor('farm300', 'amy')).toBe('keyIHadIt');
    expect(k.lineFor('farm300', 'jess')).toBe('keyFriendHadIt');
    k.pickUp('farm300');
    k.switchOn('farm300');
    k.left('farm300', 'you', out);
    expect(k.lineFor('farm300', 'jess')).toBe('keyYouHadIt');
    const j = keys({ pocketChance: 1 }, [0]);
    j.started('bruin', 'jess');
    j.gotOff('bruin', 'jess');
    expect(j.lineFor('bruin', 'jess')).toBe('keyPocketed');
    expect(j.lineFor('bruin', 'amy')).toBe('keyPocketed');
    j.askFor('bruin', 'jess');
    j.switchOn('bruin');
    j.keys.bruin.last = 'jess';
    j.keys.bruin.at = 'grass';
    expect(j.lineFor('bruin', 'amy')).toBe('keyFriendHadIt');
  });

  it('keeps where each key is in the save, and drops anything it can not read', () => {
    const k = keys({ grassChance: 1, pocketChance: 1 }, [0, 0.25, 0.5]);
    k.started('farm300', 'jess');
    k.gotOff('farm300', 'jess'); // pocketed
    k.started('bruin', 'amy');
    k.left('bruin', 'amy', out); // in the grass
    k.useBoard('farm300'); // the spare, while Jess has the key
    const saved = JSON.parse(JSON.stringify(k.toJSON()));
    const back = new Keys();
    back.restore({ ...saved, keys: { ...saved.keys, junk: { at: 'moon' }, lost: { at: 'grass' } }, spares: { ...saved.spares, junk: 'moon' } });
    expect(back.keys.farm300).toMatchObject({ at: 'jess', last: 'jess' });
    expect(back.keys.bruin).toEqual({ at: 'grass', last: 'amy', x: k.keys.bruin.x, z: k.keys.bruin.z });
    expect(back.spares.farm300).toBe('you');
    expect(back.keys.junk).toBeUndefined();
    expect(back.keys.lost).toBeUndefined();
    expect(back.spares.junk).toBeUndefined();
    expect(back.update(DEFAULT_KEY_PARAMS.keepFor + 1)).toEqual([{ type: 'giveIn', id: 'farm300' }]); // Jess's clock starts again
  });

  it('gives every tunable a range', () => {
    expect(Object.keys(KEY_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_KEY_PARAMS).sort());
  });
});
