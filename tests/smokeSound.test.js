import { describe, it, expect, afterEach } from 'vitest';
import { DEVICE_BEFORE_MS, deviceFailuresFrom, installSoundWatch, readDeviceFailures, readSoundWatch, soundErrorLines, stampMs } from '../tools/smokeSound.mjs';

// The smoke test's watch on the sound (#2015): when the browser's audio context fails, the failure says what the run was doing and
// whether the context was running again by the end. A stand-in page and context; no sound is made.
class StandInContext extends EventTarget {
  constructor() {
    super();
    this.state = 'running';
  }
}

const page = () => {
  globalThis.window = { AudioContext: StandInContext };
  installSoundWatch();
  return globalThis.window;
};

afterEach(() => {
  delete globalThis.window;
});

describe("the smoke test's sound watch (#2015)", () => {
  it('names what the run was doing when the error came, and that the context was running again by the end', () => {
    const w = page();
    const ctx = new w.AudioContext();
    w.smokeDoing = 'riding hornet';
    w.smokeGameTime = () => 171.4;
    ctx.state = 'suspended';
    ctx.dispatchEvent(new Event('error'));
    ctx.state = 'running';
    const lines = soundErrorLines(readSoundWatch());
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('riding hornet');
    expect(lines[0]).toContain('171 s of game time');
    expect(lines[0]).toContain('suspended');
    expect(lines[0]).toMatch(/running again by the end/);
  });

  it('says so when the context was not running by the end, and names the loading when no stage had begun', () => {
    const w = page();
    const ctx = new w.AudioContext();
    ctx.state = 'interrupted';
    ctx.dispatchEvent(new Event('error'));
    const [line] = soundErrorLines(readSoundWatch());
    expect(line).toContain('loading');
    expect(line).toMatch(/still interrupted by the end/);
  });

  it('notes nothing when no context failed, so a run with working sound is not failed by it', () => {
    const w = page();
    new w.AudioContext();
    expect(soundErrorLines(readSoundWatch())).toEqual([]);
  });

  it('is still the browser\'s context to the game: one made through the watch is an instance of the real class', () => {
    const w = page();
    expect(new w.AudioContext()).toBeInstanceOf(StandInContext);
  });
});

// When it was the device (#2192): on the Mac the error came each time macOS's audio server failed to lock its buffer (mlock, errno 35, the
// wired memory at its limit) and so to start its IO thread, a few ms before. The system log's own lines, as `log show --style ndjson` gives them.
const logLine = (timestamp, eventMessage) => JSON.stringify({ timestamp, eventMessage, processImagePath: '/usr/sbin/coreaudiod' });
const LOG = [
  logLine('2026-12-24 10:09:40.103608+0000', '    HALB_SharedBuffer.cpp:299    HALB_SharedBuffer::Lock: mlock failed: name <private>, addr 0x105a8c000, byte size 81920, errno 35 Resource temporarily unavailable'),
  logLine('2026-12-24 10:09:40.104012+0000', ' HALS_IOContext_Legacy_Impl.cpp:772    HALS_IOContext_Legacy_Impl::StartIOThread: the IO thread failed to start, Error: 2003329396 (<private>)'),
  logLine('2026-12-24 10:09:40.200000+0000', 'HALS_PlugIn::HostInterface_PropertiesChanged: the object is not valid'),
  '{"count":3,"finished":1}',
].join('\n');
const AT = Date.parse('2026-12-24T10:09:40.103Z');

describe('the smoke test names the device when the audio server failed (#2192)', () => {
  it("reads the audio server's failures and their times from the system log", () => {
    expect(stampMs('2026-12-24 10:09:40.103608+0000')).toBe(AT);
    expect(stampMs('2026-12-24 11:09:40.103608+0100')).toBe(AT);
    expect(deviceFailuresFrom(LOG)).toEqual([
      { at: AT, what: 'could not lock its buffer in memory' },
      { at: AT + 1, what: 'could not start its IO thread' },
    ]);
  });

  it('names the device for an error that came just after the audio server failed, and still fails the run with what it was doing', () => {
    const errors = [{ context: 0, doing: 'vehicle verb bruin unload', at: 26.2, state: 'running', wall: AT + 40 }];
    const [line] = soundErrorLines({ errors, states: ['running'] }, deviceFailuresFrom(LOG));
    expect(line).toMatch(/^sound: the audio device failed, not the game/);
    expect(line).toContain('could not lock its buffer in memory and could not start its IO thread 39 ms before');
    expect(line).toContain('vehicle verb bruin unload, 26 s of game time');
    expect(line).toContain('wired memory');
  });

  it('says how long before the error the nearest failure came, not the try 2 s before it', () => {
    const earlier = deviceFailuresFrom(LOG).map((d) => ({ ...d, at: d.at - 2000 }));
    const errors = [{ context: 0, doing: 'vehicle verb tor fill', at: 30, state: 'running', wall: AT + 40 }];
    const [line] = soundErrorLines({ errors, states: ['running'] }, [...earlier, ...deviceFailuresFrom(LOG)]);
    expect(line).toContain(' 39 ms before');
  });

  it('says nothing of the device for an error with no failure of the audio server just before it, so the game\'s own still reads as before', () => {
    const errors = [{ context: 0, doing: 'riding hornet', at: 171, state: 'running', wall: AT + DEVICE_BEFORE_MS + 500 }];
    const [line] = soundErrorLines({ errors, states: ['running'] }, deviceFailuresFrom(LOG));
    expect(line).toBe("sound: the audio context's own error came while riding hornet, 171 s of game time, the context running then and running again by the end");
    expect(soundErrorLines({ errors, states: ['running'] }, null)).toEqual([line]);
  });

  it("keeps each error's time on the system log's clock", () => {
    const w = page();
    const ctx = new w.AudioContext();
    const before = Date.now();
    ctx.dispatchEvent(new Event('error'));
    expect(readSoundWatch().errors[0].wall).toBeGreaterThanOrEqual(before);
  });

  it("reads coreaudiod's failures from the system log on a Mac, and gives null elsewhere or when the log can't be read", () => {
    const calls = [];
    const run = (cmd, args) => (calls.push([cmd, args]), LOG);
    expect(readDeviceFailures(AT, AT + 60_000, { platform: 'linux', run })).toBeNull();
    expect(calls).toEqual([]);
    expect(readDeviceFailures(AT, AT + 60_000, { platform: 'darwin', run })).toHaveLength(2);
    const [cmd, args] = calls[0];
    expect(cmd).toBe('log');
    expect(args.slice(0, 1)).toEqual(['show']);
    expect(args[args.indexOf('--predicate') + 1]).toMatch(/^process == "coreaudiod" AND \(eventMessage CONTAINS "mlock failed" OR eventMessage CONTAINS "IO thread failed to start"\)$/);
    expect(readDeviceFailures(AT, AT + 60_000, { platform: 'darwin', run: () => { throw new Error('log: not allowed'); } })).toBeNull();
  });
});
