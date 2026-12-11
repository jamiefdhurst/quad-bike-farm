// Program work in a still scene (#1784). three.js keeps one program state a material: when a frame draws a material under other settings than
// the last (a picture drawn into a target with other tone mapping or another colour space than the screen, as the mirrors' were), or the
// material is marked as changed (`needsUpdate`), it works the material's program parameters out again and builds its key, which allocated
// 20 MB a second sat in the car at the spawn. A frame in which nothing changed should do none of it.
//
// three.js calls `customProgramCacheKey` once each time it works a material's parameters out (WebGLPrograms.getParameters), so wrapping it
// on each material counts that work per material. The smoke test's load part sits in the car at the spawn with the mirrors on, counts
// over still frames and fails on any material worked out again on more than `STILL_LIMIT` of them, naming it.

export const STILL_FRAMES = 60; // frames counted, sat still
export const STILL_LIMIT = 0.25; // the share of them a material may be worked out on before the check fails (a light coming on once is fine)

/** Installs the counter in the page (run with page.evaluate once `game` exists): `window.__programWork.start()` and `.stop()`. Many of the
 * game's materials set their own `customProgramCacheKey`, so each material in the scene has its own wrapped while counting, and put back after. */
export const installProgramCounter = () => {
  const g = window.game;
  const state = { counts: null, wrapped: [] };
  window.__programWork = {
    start() {
      state.counts = new Map();
      const seen = new Set();
      g.scene.traverse((o) => {
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
          if (seen.has(m)) continue;
          seen.add(m);
          const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
          const original = m.customProgramCacheKey;
          const wrapper = function () {
            if (state.counts) {
              const key = `${m.type} "${m.name || m.uuid.slice(0, 8)}"${g.renderer.getRenderTarget() ? ' into a target' : ''}`;
              state.counts.set(key, (state.counts.get(key) ?? 0) + 1);
            }
            return original.call(this);
          };
          m.customProgramCacheKey = wrapper;
          state.wrapped.push([m, own, original, wrapper]);
        }
      });
      // The game's own frames, not renderer.info's, which counts every render call (a mirror's picture is one).
      state.frames = 0;
      const tick = () => {
        if (!state.counts) return;
        state.frames++;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    stop() {
      const frames = state.frames;
      const counts = [...state.counts.entries()];
      state.counts = null;
      for (const [m, own, original, wrapper] of state.wrapped) {
        if (m.customProgramCacheKey !== wrapper) continue; // the game wrapped it again while counting (the snow's coat, the girls' mud): keep theirs
        if (own) m.customProgramCacheKey = original;
        else delete m.customProgramCacheKey;
      }
      state.wrapped = [];
      return { frames, counts };
    },
  };
  return true;
};

/** What the count found against the limit: { total, perFrame, failures } where each failure names a material and how often. Pure. */
export function checkProgramWork({ frames, counts }, limit = STILL_LIMIT) {
  const total = counts.reduce((s, [, n]) => s + n, 0);
  const failures = counts
    .filter(([, n]) => frames > 0 && n / frames > limit)
    .sort((a, b) => b[1] - a[1])
    .map(([what, n]) => `program worked out again on ${n} of ${frames} still frames: ${what} (#1784)`);
  if (frames <= 0) failures.push('program work: no frame was drawn while counting');
  return { total, perFrame: frames > 0 ? total / frames : 0, failures };
}
