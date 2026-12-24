import { describe, it, expect, vi, afterEach } from 'vitest';
import { cardOnLock, overlayPauses } from '../src/core/pause.ts';
import { Input } from '../src/core/input.ts';

describe('pausing behind the start card', () => {
  it('pauses while the card is up', () => {
    expect(overlayPauses([])).toBe(true);
  });

  it('runs once you are playing', () => {
    expect(overlayPauses(['hidden'])).toBe(false);
  });

  it('keeps running under the tuning panel, the console hint and the bench', () => {
    expect(overlayPauses(['tuning'])).toBe(false);
    expect(overlayPauses(['bench'])).toBe(false); // the bench menu frees the pointer, and the farm goes on behind it (#394)
  });

  it('runs when a script has hidden the overlay by hand', () => {
    expect(overlayPauses([], 'none')).toBe(false);
  });
});

describe('the pointer taken back (#2185)', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** An Input on a page whose events are kept to be fired by hand, and an element whose own request answers as `answer` says. */
  function page(answer) {
    const on = {};
    vi.stubGlobal('window', { addEventListener() {} });
    vi.stubGlobal('document', { addEventListener: (name, fn) => (on[name] = fn), pointerLockElement: null });
    const element = { requestPointerLock: vi.fn(() => answer) };
    const input = new Input(element);
    const lock = (held) => {
      document.pointerLockElement = held ? element : null;
      on.pointerlockchange();
    };
    return { input, element, lock, error: () => on.pointerlockerror() };
  }

  it('says true once the browser has given the pointer, a change of lock later', async () => {
    const { input, lock } = page(new Promise(() => {}));
    let said = null;
    const asked = input.requestPointerLock().then((v) => (said = v));
    await Promise.resolve();
    expect(said).toBe(null); // not yet: the browser takes a frame or two
    lock(true);
    await asked;
    expect(said).toBe(true);
    expect(await input.requestPointerLock()).toBe(true); // already held: at once, and not asked again
  });

  it('says false when it is refused, by the error event or the request failing', async () => {
    const a = page(new Promise(() => {}));
    const first = a.input.requestPointerLock();
    a.error();
    expect(await first).toBe(false);
    const b = page(Promise.reject(new Error('refused')));
    expect(await b.input.requestPointerLock()).toBe(false);
  });

  it('says false with no pointer lock to ask for', async () => {
    vi.stubGlobal('window', { addEventListener() {} });
    vi.stubGlobal('document', { addEventListener() {} });
    expect(await new Input({}).requestPointerLock()).toBe(false);
  });

  it('puts the card away as the pointer is taken and brings it back as it is let go', () => {
    const list = new Set(['bench']);
    const classes = { toggle: (n, on) => (on ? list.add(n) : list.delete(n)) };
    cardOnLock(classes, true);
    expect(overlayPauses(list)).toBe(false);
    cardOnLock(classes, false);
    list.delete('bench');
    expect(overlayPauses(list)).toBe(true);
  });
});
