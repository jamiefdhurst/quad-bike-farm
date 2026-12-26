// A stand-in canvas that keeps its pixels, for a picture drawn only with straight-edged filled paths (`moveTo`, `lineTo`, `closePath`, `fill('evenodd')`) and
// `clearRect`, so a test can read what was painted where without a browser. Each pixel is asked at its middle, so an edge is hard. Anything else throws.

/** A canvas whose `pixel(x, y)` is the colour painted there ('#rrggbb'), or null where nothing was. */
export function pixelCanvas() {
  let paths = [];
  let painted = [];
  const canvas = {
    width: 0, height: 0, style: {}, getContext: () => ctx,
    pixel: (x, y) => painted[Math.floor(y) * canvas.width + Math.floor(x)] ?? null,
  };
  const known = {
    fillStyle: '#000000',
    clearRect: () => { painted = []; },
    beginPath: () => { paths = []; },
    moveTo: (x, y) => { paths.push([[x, y]]); },
    lineTo: (x, y) => { paths.at(-1).push([x, y]); },
    closePath: () => {},
    fill: (rule) => {
      if (rule !== 'evenodd') throw new Error(`pixelCanvas fills only by 'evenodd', not ${rule}`);
      for (let y = 0; y < canvas.height; y++) {
        const crossings = [];
        for (const path of paths) {
          path.forEach(([x0, y0], i) => {
            const [x1, y1] = path[(i + 1) % path.length];
            if ((y0 <= y + 0.5) !== (y1 <= y + 0.5)) crossings.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
          });
        }
        crossings.sort((a, b) => a - b);
        for (let i = 0; i + 1 < crossings.length; i += 2) {
          for (let x = Math.max(0, Math.ceil(crossings[i] - 0.5)); x + 0.5 < crossings[i + 1] && x < canvas.width; x++) painted[y * canvas.width + x] = known.fillStyle;
        }
      }
    },
  };
  const ctx = new Proxy(known, {
    get: (t, k) => {
      if (k in t) return t[k];
      throw new Error(`pixelCanvas has no ${String(k)}`);
    },
  });
  return canvas;
}
