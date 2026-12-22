import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHROME_ARGS, GPU_ARGS, glSaid, smokeGL } from '../tools/frameBudgetRun.mjs';

// What the smoke test's Chrome draws with (#2066): the Mac's GPU outside CI, software everywhere else, and software on the Mac when asked.
const METAL = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)';
const SWIFTSHADER = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';

describe('what draws the smoke test (#2066)', () => {
  it('is the GPU on a Mac outside CI', () => {
    expect(smokeGL('darwin', {})).toStrictEqual({ gl: 'gpu', args: GPU_ARGS, why: 'on a Mac outside CI' });
    expect(GPU_ARGS).toContain('--use-angle=metal');
    expect(GPU_ARGS.some((a) => /swiftshader/.test(a))).toBe(false);
  });

  it('is software in CI, off a Mac, and on a Mac with SMOKE_GL=software', () => {
    expect(smokeGL('darwin', { CI: 'true' })).toStrictEqual({ gl: 'software', args: CHROME_ARGS, why: 'in CI' });
    expect(smokeGL('linux', {})).toStrictEqual({ gl: 'software', args: CHROME_ARGS, why: 'not on a Mac' });
    expect(smokeGL('linux', { CI: 'true' }).args).toBe(CHROME_ARGS);
    expect(smokeGL('darwin', { SMOKE_GL: 'software' })).toStrictEqual({ gl: 'software', args: CHROME_ARGS, why: 'SMOKE_GL=software' });
    expect(CHROME_ARGS).toContain('--use-angle=swiftshader');
  });

  it('refuses a SMOKE_GL it does not know, rather than guessing', () => {
    expect(smokeGL('darwin', { SMOKE_GL: 'gpu' }).error).toBe('SMOKE_GL is "gpu": it takes software or nothing');
    expect(smokeGL('linux', { SMOKE_GL: 'metal', CI: 'true' }).error).toContain('SMOKE_GL is "metal"');
  });
});

describe("the smoke test's first line names what drew it (#2066)", () => {
  const gpu = smokeGL('darwin', {});
  const ci = smokeGL('linux', { CI: 'true' });

  it('names the renderer and what was asked', () => {
    expect(glSaid(gpu, METAL)).toStrictEqual({ text: `drawn by ${METAL} (the GPU: on a Mac outside CI)`, fault: '' });
    expect(glSaid(ci, SWIFTSHADER)).toStrictEqual({ text: `drawn by ${SWIFTSHADER} (software: in CI)`, fault: '' });
  });

  it('fails a run that asked for software and was drawn on a GPU, as it is not the run CI makes', () => {
    const said = glSaid(smokeGL('darwin', { SMOKE_GL: 'software' }), METAL);
    expect(said.text).toBe(`drawn by ${METAL}, though software was asked for (SMOKE_GL=software)`);
    expect(said.fault).toBe(`asked for software (SMOKE_GL=software) but ${METAL} drew it, so this is not the run CI makes`);
  });

  it('says so, but does not fail, when the GPU was asked for and software drew it', () => {
    expect(glSaid(gpu, SWIFTSHADER)).toStrictEqual({ text: `drawn by ${SWIFTSHADER}, though the GPU was asked for (on a Mac outside CI)`, fault: '' });
  });

  it('says when the page named no renderer, without failing', () => {
    expect(glSaid(ci, null)).toStrictEqual({ text: 'drawn by a renderer the page did not name (software: in CI)', fault: '' });
  });
});

// The budget run measures main's build for CI to compare a PR's counts with, so it stays in software wherever it runs.
describe('the budget run stays in software (#2066)', () => {
  afterEach(() => {
    vi.doUnmock('puppeteer-core');
    vi.doUnmock('vite');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('launches Chrome with the software arguments on a Mac outside CI', async () => {
    vi.resetModules();
    vi.stubEnv('CI', '');
    vi.stubEnv('SMOKE_GL', '');
    vi.stubEnv('CHROME_PATH', process.execPath); // any file that is there, as no Chrome is started
    const platform = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' }); // where smokeGL would pick the GPU
    let launched;
    vi.doMock('puppeteer-core', () => ({ default: { launch: async (options) => { launched = options; throw new Error('stopped before Chrome'); } } }));
    vi.doMock('vite', () => ({ preview: async () => ({ resolvedUrls: { local: ['http://localhost/'] }, close: async () => {} }) }));
    const { measureBuild, CHROME_ARGS: args } = await import('../tools/frameBudgetRun.mjs');
    await expect(measureBuild()).rejects.toThrow('stopped before Chrome').finally(() => Object.defineProperty(process, 'platform', platform));
    expect(launched.args).toStrictEqual(args);
  });
});
