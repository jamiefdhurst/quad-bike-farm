import * as THREE from 'three';
import { sideBySide, texturePanel, type Kit } from '../../world/kits/catalogue.ts';

// Decals and stickers for the vehicle models (TODO 87): makers' badges, stripes, warning labels, a chassis plate, race numbers and
// a dealer's sticker, drawn on canvases. Never a real maker's name or logo: every maker here is made up (docs/decisions/vehicles.md, "A
// shared
// detail kit"). `decalLayout` is pure (what to draw, in pixels, tested); `decalTexture` and `decalMesh` draw it.

/**
 * The made-up makers, each standing in for a real one, with how its badge is set. `badge`: 'italic' (slanted bold capitals with
 * an outline), 'block' (capitals in a rounded box) or 'oval' (in an oval). Colours are CSS.
 */
export interface Maker { name: string; badge: 'italic' | 'block' | 'oval'; ink: string; edge: string | null; box: string | null }

/** What a decal can be told: which maker, the model's name, a lined panel's outline (each point from 0 to 1 across and down it) and its width for its height, the stripes' colours and words, the number's ground and ink, a seed and a year. */
export interface DecalOpts { maker?: string; model?: string; colours?: string[]; text?: string; ink?: string; ground?: string; frame?: boolean; lead?: boolean; seed?: number; year?: number; points?: readonly (readonly [number, number])[]; shape?: number }

/** One thing to draw (see `decalLayout`). A fill or stroke of null draws nothing, as a canvas ignores it. */
export type DecalOp =
  | { op: 'rect'; x: number; y: number; w: number; h: number; fill: string | null; r?: number }
  | { op: 'text'; text: string; x: number; y: number; size: number; maxW: number; fill: string | null; to?: string; stroke?: string | null; weight?: string; italic?: boolean; align?: CanvasTextAlign }
  | { op: 'tri'; x: number; y: number; size: number; fill: string; stroke: string }
  | { op: 'poly'; points: [number, number][]; fill: string }
  | { op: 'dot'; x: number; y: number; r: number; fill: string }
  | { op: 'oval'; x: number; y: number; rx: number; ry: number; fill: string | null; stroke?: string | null };

export interface DecalLayout { w: number; h: number; ops: DecalOp[] }

export const MAKERS: Record<string, Maker | undefined> = {
  kestrel: { name: 'Kestrel', badge: 'italic', ink: '#ffffff', edge: '#7a0f0b', box: null }, // the red quad
  tamura: { name: 'Tamura', badge: 'block', ink: '#ffffff', edge: null, box: '#1d3f8f' }, // the blue, the loan and the yellow
  ridgeback: { name: 'Ridgeback', badge: 'italic', ink: '#d9f2d0', edge: '#1f3a17', box: null }, // the green
  viper: { name: 'Viper', badge: 'italic', ink: '#111111', edge: '#f5d000', box: null }, // the orange
  hartley: { name: 'Hartley', badge: 'oval', ink: '#f0e6c8', edge: null, box: '#7d1712' }, // the tractor (Ferguson's)
  moorland: { name: 'Moorland', badge: 'oval', ink: '#f2f2ea', edge: null, box: '#244a2c' }, // the Tor and the Crag
  thorne: { name: 'Thorne', badge: 'oval', ink: '#ffffff', edge: null, box: '#1b3d7a' }, // the Finch (Ford's)
  fenwick: { name: 'Fenwick', badge: 'block', ink: '#f4f1e6', edge: null, box: '#3c5a2e' }, // the trailers (an Ifor Williams's place)
  calder: { name: 'Calder', badge: 'block', ink: '#f4f4f4', edge: null, box: '#1f4f8a' }, // the neighbour's loader tractor (#926)
  ashby: { name: 'Ashby', badge: 'block', ink: '#f4f4f4', edge: null, box: '#3a3a3a' }, // the Griffin
  vauclair: { name: 'Vauclair', badge: 'block', ink: '#d9dadb', edge: null, box: '#1b1c1e' }, // your car
};

/** Which maker each vehicle's badge names, by spec id. */
export const MAKER_FOR: Record<string, string | undefined> = {
  farm300: 'kestrel', bruin: 'tamura', ursa: 'tamura', rb300: 'ridgeback', hornet: 'tamura', adder: 'viper', asp: 'viper', tz65: 'tamura', t185: 'kestrel', plover: 'ashby', shepherd: 'ridgeback', clipper: 'ridgeback',
  hartley: 'hartley', yak: 'ridgeback', tor: 'moorland', crag: 'moorland', finch: 'thorne', griffin: 'ashby', vauclair: 'vauclair',
};

/** Names a decal must never carry. tests/decals.test.js checks every maker and every built-in string against it. */
export const REAL_NAMES = ['honda', 'yamaha', 'kawasaki', 'suzuki', 'land rover', 'landrover', 'ford', 'vauxhall', 'opel', 'massey', 'ferguson', 'john deere', 'deere', 'kubota', 'polaris', 'can-am', 'bombardier', 'gator', 'peugeot'];

/** The farm-ATV warning sticker's words, in the usual order. */
export const WARNING_LINES = ['WARNING', 'Improper use can result in SEVERE INJURY or DEATH.', 'Always wear a helmet.', 'Never carry a passenger.', 'Read the owner’s manual.'];

/** A dealer's sticker: a made-up dealer down the valley, with a made-up number. */
export const DEALER = { name: 'Pennine Farm Machinery', line: 'Sales · Service · Hire', phone: '01535 600 412' };

/** A chassis number that looks the part: the maker's three letters, a model code and a serial, the same for the same seed. */
export function chassisNumber(maker: string, seed = 1): string {
  let v = Math.abs(Math.floor(seed)) % 2147483646 + 1;
  const next = () => (v = (v * 16807) % 2147483647);
  const letters = (MAKERS[maker]?.name ?? 'XXX').slice(0, 3).toUpperCase();
  const digit = () => String(next() % 10);
  const letter = () => 'ABCDEFGHJKLMNPRSTVWXYZ'[next() % 22];
  return `${letters}${letter()}${letter()}${digit()}${digit()}${digit()}-${Array.from({ length: 6 }, digit).join('')}`;
}

/** The signs printed by a quad's switches (#2366), in a square of 128: main beam and dip, the starter's and the engine stop's arrows, the choke's, and the round glass of a brake reservoir. */
function signOps(sign: string, fill: string): DecalOp[] {
  const bar = (x0: number, y0: number, x1: number, y1: number, thick = 10): DecalOp => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const [nx, ny] = [(-(y1 - y0) / l) * (thick / 2), ((x1 - x0) / l) * (thick / 2)];
    return { op: 'poly', points: [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], fill };
  };
  const arc = (from: number, to: number, r: number, thick = 11): DecalOp => {
    const at = (a: number, q: number): [number, number] => [64 + Math.cos(a) * q, 64 + Math.sin(a) * q];
    const turn = Array.from({ length: 17 }, (_, i) => from + ((to - from) * i) / 16);
    return { op: 'poly', points: [...turn.map((a) => at(a, r + thick / 2)), ...turn.slice().reverse().map((a) => at(a, r - thick / 2))], fill };
  };
  const round = [arc(-1.1, 4.0, 40), { op: 'poly', points: [[64, 8], [98, 24], [70, 50]], fill } satisfies DecalOp];
  switch (sign) {
    case 'beam':
    case 'dip': {
      const drop = sign === 'dip' ? 16 : 0;
      const lamp: [number, number][] = Array.from({ length: 13 }, (_, i) => [60 + Math.sin((i / 12) * Math.PI) * 52, 64 - Math.cos((i / 12) * Math.PI) * 40]);
      return [{ op: 'poly', points: lamp, fill }, ...[34, 54, 74, 94].map((y) => bar(8, y - 2 + drop, 48, y - 2))];
    }
    case 'run': return round;
    case 'off': return [...round, bar(30, 98, 98, 30)];
    case 'start': return [arc(-0.9, 3.9, 44), { op: 'poly', points: [[72, 30], [46, 70], [62, 70], [54, 100], [84, 58], [68, 58]], fill }];
    case 'glass': return [{ op: 'dot', x: 64, y: 64, r: 60, fill }, { op: 'dot', x: 50, y: 48, r: 18, fill: 'rgba(255,255,255,0.25)' }];
    case 'choke': return [bar(28, 20, 28, 108, 12), bar(100, 20, 100, 108, 12), bar(28, 26, 100, 102, 12)];
    case 'strip': return [{ op: 'poly', points: [[2, 52], [40, 46], [90, 46], [126, 52], [122, 72], [90, 82], [40, 82], [8, 74]], fill }];
    default: throw new Error(`no sign "${sign}"`);
  }
}

/**
 * What to draw for one decal, as `{ w, h, ops }` in canvas pixels. Ops: { op: 'rect', x, y, w, h, fill, r? }, { op: 'text', text,
 * x, y, size, maxW, fill, stroke?, weight?, italic?, align? }, { op: 'tri', x, y, size, fill, stroke }, { op: 'dot', x, y, r, fill },
 * { op: 'oval', x, y, rx, ry, fill, stroke? }. Kinds and their options:
 * - 'badge' { maker, model? }: the maker's name in its badge style, the model name under it if given.
 * - 'stripes' { colours: [css...], text?, ink? }: bands across a sticker that fade out at one end, with a model name on them.
 * - 'warning' { text? }: the yellow and black warning label, the quad's words or `text`'s, its lines split at '|' and the heading first.
 * - 'chassis' { maker, seed, year?, model? }: a riveted plate with the stamped maker, model, number and year.
 * - 'number' { text, ground?, ink? }: a race number board.
 * - 'dealer' {}: the dealer's sticker.
 * - 'lettering' { text, ink?, ground? }: a name in slanted bold capitals on nothing, `ground` its outline if it has one.
 * - 'label' { text, ink?, ground?, frame? }: small plain capitals, one line or more split at '|', on nothing or on a sticker, or one word filling a line drawn round it for `frame`.
 * - 'sign' { text, ink? }: a switch's sign, square, on nothing: 'beam', 'dip', 'start', 'run', 'off' or 'choke', a pale 'strip', or a sight's round 'glass' (`signOps`).
 * - 'size' { text, ink?, ground?, colours }: an engine's size in outlined figures with slanting bars after it, or before it (`lead`).
 * - 'flash' { colours }: two slanting blades, one behind the other, that narrow to a point: a '90s tank graphic.
 * - 'panel' { points, shape, colours }: a painted panel to an outline of its own, the first colour, with a line of the second round its edge.
 * - 'band' { colours, text }: a tank's band, the first colour round its edge, the second ahead with a name on it in the third, which fills the rest; `lead` has the front at the right.
 * - 'slash' { text, colours, ink?, lead? }, 'stack' { text, colours, lead? } and 'plaque' { maker, model, colours, lead? }: a farm bike's band with a word on it, its two big slanted capitals, and its side cover's number and maker; `lead` has the front at the left.
 * - 'strip' { text, ink?, colours, shape, lead?, points? }: a long sticker of the second colour with a line of the first inside its edge, the name at its back end; `lead` has the front at the right, `points` cuts it to an outline.
 */
export function decalLayout(kind: string, opts: DecalOpts = {}): DecalLayout {
  switch (kind) {
    case 'badge': {
      const m = opts.maker === undefined ? undefined : MAKERS[opts.maker];
      if (!m) throw new Error(`Unknown maker: ${opts.maker}`);
      const w = 512;
      const h = opts.model ? 192 : 128;
      const ops: DecalOp[] = [];
      const big = opts.model ? 100 : 104;
      const y = opts.model ? 72 : h / 2;
      if (m.badge === 'block') ops.push({ op: 'rect', x: 8, y: 8, w: w - 16, h: (opts.model ? 128 : h) - 16, fill: m.box, r: 22 });
      if (m.badge === 'oval') ops.push({ op: 'oval', x: w / 2, y, rx: w / 2 - 8, ry: (opts.model ? 64 : h / 2) - 6, fill: m.box, stroke: m.ink });
      const fit = m.badge === 'italic' ? w - 24 : m.badge === 'oval' ? w * 0.7 : w - 80;
      ops.push({ op: 'text', text: m.name.toUpperCase(), x: w / 2, y, size: big, maxW: fit, fill: m.ink, stroke: m.edge, weight: '900', italic: m.badge === 'italic' });
      if (opts.model) ops.push({ op: 'text', text: opts.model.toUpperCase(), x: w / 2, y: 160, size: 48, maxW: w - 40, fill: m.badge === 'italic' ? m.ink : m.box, stroke: m.badge === 'italic' ? m.edge : null, weight: 'bold', italic: true });
      return { w, h, ops };
    }
    case 'panel': {
      const [w, shape, points] = [1024, opts.shape ?? 2, opts.points ?? []];
      const [ground, line] = opts.colours ?? ['#e9e1c8', '#a8241c'];
      const h = Math.round(w / shape);
      const edge = points.map(([x, y]): [number, number] => [x * w, y * h]);
      const area = edge.reduce((a, [x, y], i) => { const [u, v] = edge[(i + 1) % edge.length]; return a + x * v - u * y; }, 0);
      const inside = edge.map(([x, y], i): [number, number] => { // a line's width in from the outline at each point
        const [[x0, y0], [x1, y1]] = [edge[(i + edge.length - 1) % edge.length], edge[(i + 1) % edge.length]];
        const k = (Math.sign(area) * 15) / (Math.hypot(x1 - x0, y1 - y0) || 1);
        return [x - (y1 - y0) * k, y + (x1 - x0) * k];
      });
      return { w, h, ops: [{ op: 'poly', points: edge, fill: line }, { op: 'poly', points: inside, fill: ground }] };
    }
    case 'strip': { // a garden tractor's (#2342)
      const [w, edge = '#f0c419', ground = '#14130f'] = [1024, ...(opts.colours ?? [])];
      const h = Math.round(w / (opts.shape ?? 10));
      const inner = ([x, y]: readonly [number, number], by: number): [number, number] => [w / 2 + (x - 0.5) * (w - by * 2), h / 2 + (y - 0.5) * (h - by * 2)];
      const outline = opts.points ?? [[0, 0], [1, 0], [1, 1], [0, 1]];
      const ring = (by: number): [number, number][] => outline.map(([x, y]) => inner([opts.lead ? 1 - x : x, y], by));
      const long = Math.min(w * 0.6, h * 4.5);
      return { w, h, ops: [
        { op: 'poly', points: ring(0), fill: ground }, { op: 'poly', points: ring(h * 0.06), fill: edge }, { op: 'poly', points: ring(h * 0.13), fill: ground },
        { op: 'text', text: opts.text ?? '', x: opts.lead ? h * 0.35 + long / 2 : w - h * 0.35 - long / 2, y: h * 0.54, size: h * 0.66, maxW: long, fill: opts.ink ?? edge, weight: 'bold' },
        ...[0, 1].map((i): DecalOp => { const at = (opts.lead ? w - h * 0.95 : h * 0.35) + i * h * 0.3; return { op: 'poly', points: [[at, h * 0.26], [at + h * 0.2, h * 0.26], [at + h * 0.34, h * 0.74], [at + h * 0.14, h * 0.74]], fill: i ? edge : '#d8431f' }; }),
      ] };
    }
    case 'band': { // an '80s tank's (#2341)
      const [w, h] = [1024, 224];
      const [edge = '#2f7fd0', ground = '#f2f2ee', deep = '#1d3f8f'] = opts.colours ?? [];
      const at = (points: [number, number][]): [number, number][] => points.map(([x, y]) => [opts.lead ? w - x : x, y]);
      return { w, h, ops: [
        { op: 'rect', x: 0, y: 0, w, h, fill: edge }, { op: 'rect', x: 0, y: 20, w, h: h - 40, fill: ground },
        { op: 'poly', points: at([[590, 44], [w, 44], [w, h - 44], [536, h - 44]]), fill: deep },
        { op: 'text', text: (opts.text ?? '').toUpperCase(), x: opts.lead ? w - 350 : 350, y: h / 2 + 4, size: 150, maxW: 380, fill: deep, weight: '900', italic: true },
      ] };
    }
    case 'slash': { // a farm bike's (#2339), its tail at the left unless it has `lead`: a broad band at the back that narrows and drops to the front, `ink` words on the first colour over the second
      const [w, h] = [1024, 268];
      const [warm = '#f0641c', dark = '#14141a', pale = '#d9a25c'] = opts.colours ?? [];
      const at = (points: [number, number][]): [number, number][] => points.map(([x, y]) => [(opts.lead ? 1 - x : x) * w, y * h]);
      return { w, h, ops: [
        { op: 'poly', points: at([[0.02, 0], [0.66, 0.20], [0.77, 0.60], [1, 0.70], [1, 0.90], [0.48, 0.66], [0.02, 0.30]]), fill: dark },
        { op: 'poly', points: at([[0, 0.10], [0.36, 0.20], [0.46, 0.60], [0.70, 0.76], [0.66, 0.90], [0, 0.56]]), fill: warm },
        { op: 'poly', points: at([[0.46, 0.60], [1, 0.90], [1, 1], [0.66, 0.90], [0.36, 0.73], [0.40, 0.66]]), fill: pale },
        { op: 'text', text: (opts.text ?? '').toUpperCase(), x: (opts.lead ? 0.815 : 0.185) * w, y: 0.36 * h, size: 62, maxW: w * 0.32, fill: opts.ink ?? '#f6d21e', stroke: dark, weight: '900', italic: true },
      ] };
    }
    case 'stack': { // two slanted capitals, the second below and in front of the first: at its right, or with `lead` at its left (#2339)
      const [w, h] = [360, 440];
      const [first = '#f7a51c', second = '#ee5a1a', edge = '#14141a'] = opts.colours ?? [];
      const letter = (i: number, x: number, y: number, fill: string, to: string): DecalOp => ({ op: 'text', to, text: (opts.text ?? '')[i] ?? '', x: opts.lead ? w - x : x, y, size: 236, maxW: 190, fill, stroke: edge, weight: '900', italic: true });
      return { w, h, ops: [letter(0, 118, 118, first, second), letter(1, 236, 322, second, first)] };
    }
    case 'plaque': { // its side cover's (#2339): the model's number at the pointed back end and the maker on a warm block ahead of it
      const [w, h] = [1024, 236];
      const [warm = '#f0641c', dark = '#14141a', number = '#f6d21e'] = opts.colours ?? [];
      const at = (points: [number, number][]): [number, number][] => points.map(([x, y]) => [(opts.lead ? 1 - x : x) * w, y * h]);
      return { w, h, ops: [
        { op: 'poly', points: at([[0, 0], [1, 0], [1, 1], [0.16, 1]]), fill: dark }, { op: 'poly', points: at([[0.50, 0.14], [1, 0.14], [1, 0.86], [0.40, 0.86]]), fill: warm },
        { op: 'text', text: opts.model ?? '', x: (opts.lead ? 0.73 : 0.27) * w, y: h * 0.53, size: 190, maxW: w * 0.27, fill: number, weight: '900', italic: true },
        { op: 'text', text: (MAKERS[opts.maker ?? '']?.name ?? '').toUpperCase(), x: (opts.lead ? 0.265 : 0.735) * w, y: h * 0.53, size: 104, maxW: w * 0.44, fill: '#ffffff', weight: '900' },
      ] };
    }
    case 'crest': { // a maker's transfer on a toolbox lid: an oval in a red ring, the name over a small brown bird on its two legs (#2340)
      const [w, h] = [256, 384];
      const bird: [number, number][] = [[62, 226], [96, 206], [126, 204], [146, 184], [168, 180], [184, 190], [208, 197], [184, 204], [178, 224], [154, 246], [112, 250]];
      const leg = (x: number): DecalOp => ({ op: 'poly', points: [[x, 246], [x + 7, 246], [x + 5, 290], [x + 22, 296], [x - 2, 296]], fill: '#4a3420' });
      return { w, h, ops: [
        { op: 'oval', x: w / 2, y: h / 2, rx: w / 2 - 4, ry: h / 2 - 4, fill: '#1c1a17' }, { op: 'oval', x: w / 2, y: h / 2, rx: w / 2 - 14, ry: h / 2 - 14, fill: '#b52a20' },
        { op: 'oval', x: w / 2, y: h / 2, rx: w / 2 - 34, ry: h / 2 - 34, fill: '#eadfb8' }, leg(118), leg(140), { op: 'poly', points: bird, fill: '#6a4a2a' },
        { op: 'text', text: (MAKERS[opts.maker ?? '']?.name ?? '').toUpperCase(), x: w / 2, y: 140, size: 52, maxW: 164, fill: '#1c1a17', weight: '900' },
      ] };
    }
    case 'stripes': {
      const w = 1024;
      const h = 128;
      const colours = opts.colours ?? ['#ffffff', '#222222'];
      const band = h / (colours.length * 2 + 1);
      const ops: DecalOp[] = [];
      colours.forEach((fill, i) => {
        // Each band breaks into shorter and shorter blocks towards the back, the way '80s and '90s graphics fade out.
        const y = band * (1 + i * 2);
        ops.push({ op: 'rect', x: 0, y, w: w * 0.55, h: band, fill });
        for (let k = 0; k < 7; k++) ops.push({ op: 'rect', x: w * (0.57 + k * 0.06), y, w: w * 0.045 * (1 - k / 8), h: band, fill });
      });
      if (opts.text) ops.push({ op: 'text', text: opts.text.toUpperCase(), x: w * 0.27, y: h / 2, size: h * 0.62, maxW: w * 0.5, fill: opts.ink ?? '#111111', weight: '900', italic: true });
      return { w, h, ops };
    }
    case 'warning': {
      const w = 512;
      const h = 256;
      const lines = opts.text ? opts.text.split('|') : WARNING_LINES; // another machine's own words, the heading first (#738)
      const ops: DecalOp[] = [
        { op: 'rect', x: 0, y: 0, w, h, fill: '#f2c200', r: 10 },
        { op: 'rect', x: 0, y: 0, w, h: 58, fill: '#111111', r: 10 },
        { op: 'tri', x: 46, y: 29, size: 40, fill: '#f2c200', stroke: '#111111' },
        { op: 'text', text: lines[0] ?? '', x: w / 2 + 24, y: 30, size: 40, maxW: w - 120, fill: '#f2c200', weight: '900' },
      ];
      lines.slice(1).forEach((text, i) => ops.push({ op: 'text', text, x: w / 2, y: 92 + i * 44, size: 26, maxW: w - 30, fill: '#111111', weight: i === 0 ? 'bold' : 'normal' }));
      return { w, h, ops };
    }
    case 'chassis': {
      const maker = opts.maker;
      const m = maker === undefined ? undefined : MAKERS[maker];
      if (!m || maker === undefined) throw new Error(`Unknown maker: ${opts.maker}`);
      const w = 384;
      const h = 192;
      const ink = '#2a2a2a';
      const ops: DecalOp[] = [{ op: 'rect', x: 0, y: 0, w, h, fill: '#b9bcbf', r: 12 }, { op: 'rect', x: 6, y: 6, w: w - 12, h: h - 12, fill: '#c9ccce', r: 9 }];
      for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]] as const) ops.push({ op: 'dot', x, y, r: 8, fill: '#8d9093' });
      ops.push(
        { op: 'text', text: `${m.name.toUpperCase()} MOTOR CO.`, x: w / 2, y: 38, size: 28, maxW: w - 80, fill: ink, weight: 'bold' },
        { op: 'text', text: `TYPE ${opts.model ?? '—'}`, x: w / 2, y: 82, size: 24, maxW: w - 60, fill: ink },
        { op: 'text', text: chassisNumber(maker, opts.seed ?? 1), x: w / 2, y: 120, size: 26, maxW: w - 60, fill: ink, weight: 'bold' },
        { op: 'text', text: `MADE ${opts.year ?? 1989}`, x: w / 2, y: 158, size: 22, maxW: w - 80, fill: ink },
      );
      return { w, h, ops };
    }
    case 'lettering':
      return { w: 512, h: 112, ops: [{ op: 'text', text: (opts.text ?? '').toUpperCase(), x: 256, y: 60, size: 112, maxW: 484, fill: opts.ink ?? '#111111', stroke: opts.ground ?? null, weight: '900', italic: true }] };
    case 'label': {
      const lines = (opts.text ?? '').split('|');
      if (opts.frame) {
        const ink = opts.ink ?? '#111111';
        const line = [[0, 0, 512, 12], [0, 158, 512, 12], [0, 0, 12, 170], [500, 0, 12, 170]].map(([x, y, w, h]): DecalOp => ({ op: 'rect', x, y, w, h, fill: ink }));
        return { w: 512, h: 170, ops: [...line, { op: 'text', text: lines[0], x: 256, y: 90, size: 128, maxW: 430, fill: ink, weight: 'bold' }] };
      }
      const h = 24 + lines.length * 72;
      const back: DecalOp[] = opts.ground ? [{ op: 'rect', x: 0, y: 0, w: 512, h, fill: opts.ground, r: 10 }] : [];
      return { w: 512, h, ops: [...back, ...lines.map((text, i): DecalOp => ({ op: 'text', text, x: 256, y: 48 + i * 72, size: 60, maxW: 480, fill: opts.ink ?? '#111111', weight: 'bold' }))] };
    }
    case 'sign':
      return { w: 128, h: 128, ops: signOps(opts.text ?? '', opts.ink ?? '#e9e9e6') };
    case 'size':
      return { w: 512, h: 176, ops: [
        ...(opts.colours ?? []).map((fill, i): DecalOp => ({ op: 'poly', points: [[296 + i * 66, 12], [360 + i * 66, 12], [304 + i * 66, 164], [240 + i * 66, 164]].map(([x, y]): [number, number] => [opts.lead ? 512 - x : x, y]), fill })),
        { op: 'text', text: opts.text ?? '', x: opts.lead ? 380 : 124, y: 94, size: 168, maxW: 220, fill: opts.ink ?? '#111111', stroke: opts.ground ?? null, weight: '900', italic: true },
      ] };
    case 'flash': {
      const [front = '#ffffff', mid = '#8a8d90', back = front] = opts.colours ?? [];
      return { w: 512, h: 192, ops: [
        { op: 'poly', points: [[56, 74], [318, 14], [262, 58], [214, 126], [196, 178], [4, 128]], fill: front },
        { op: 'poly', points: [[326, 16], [344, 12], [276, 72], [232, 140], [214, 182], [198, 178], [216, 128], [266, 58]], fill: mid },
        { op: 'poly', points: [[356, 14], [508, 4], [420, 62], [330, 88], [344, 104], [228, 184], [246, 138], [288, 72]], fill: back },
      ] };
    }
    case 'number': {
      const w = 256;
      const h = 256;
      return {
        w,
        h,
        ops: [
          { op: 'rect', x: 0, y: 0, w, h, fill: opts.ground ?? '#f4f4f0', r: 30 },
          { op: 'text', text: String(opts.text ?? '7'), x: w / 2, y: h / 2 + 8, size: 200, maxW: w - 30, fill: opts.ink ?? '#111111', weight: '900' },
        ],
      };
    }
    case 'dealer': {
      const w = 512;
      const h = 160;
      return {
        w,
        h,
        ops: [
          { op: 'rect', x: 0, y: 0, w, h, fill: '#f7f7f2', r: 14 },
          { op: 'rect', x: 0, y: 0, w: 22, h, fill: '#1f5a2e' },
          { op: 'text', text: DEALER.name, x: w / 2 + 11, y: 46, size: 44, maxW: w - 60, fill: '#1f5a2e', weight: 'bold' },
          { op: 'text', text: DEALER.line, x: w / 2 + 11, y: 94, size: 28, maxW: w - 60, fill: '#333333' },
          { op: 'text', text: DEALER.phone, x: w / 2 + 11, y: 132, size: 28, maxW: w - 60, fill: '#333333', weight: 'bold' },
        ],
      };
    }
    default:
      throw new Error(`Unknown decal kind: ${kind}`);
  }
}

/** Every string a layout would print: for the test that no real name gets in. */
export function decalText(layout: DecalLayout): string[] {
  return layout.ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Draws a layout's ops on a 2D context. Text is shrunk to its `maxW`. */
export function drawDecal(g: CanvasRenderingContext2D, layout: DecalLayout): void {
  g.clearRect(0, 0, layout.w, layout.h);
  for (const o of layout.ops) {
    if (o.op === 'rect') {
      if (o.fill !== null) g.fillStyle = o.fill;
      if (o.r) {
        roundRect(g, o.x, o.y, o.w, o.h, o.r);
        g.fill();
      } else g.fillRect(o.x, o.y, o.w, o.h);
    } else if (o.op === 'oval') {
      g.beginPath();
      g.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, Math.PI * 2);
      if (o.fill !== null) g.fillStyle = o.fill;
      g.fill();
      if (o.stroke) {
        g.lineWidth = Math.max(3, o.ry * 0.06);
        g.strokeStyle = o.stroke;
        g.stroke();
      }
    } else if (o.op === 'poly') {
      g.beginPath();
      o.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = o.fill;
      g.fill();
    } else if (o.op === 'dot') {
      g.beginPath();
      g.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      g.fillStyle = o.fill;
      g.fill();
    } else if (o.op === 'tri') {
      const s = o.size;
      g.beginPath();
      g.moveTo(o.x, o.y - s / 2);
      g.lineTo(o.x + s * 0.58, o.y + s / 2);
      g.lineTo(o.x - s * 0.58, o.y + s / 2);
      g.closePath();
      g.fillStyle = o.fill;
      g.fill();
      g.fillStyle = o.stroke;
      g.font = `900 ${s * 0.7}px Helvetica, Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', o.x, o.y + s * 0.12);
    } else if (o.op === 'text') {
      const font = (size: number) => `${o.italic ? 'italic ' : ''}${o.weight ?? 'normal'} ${size}px Helvetica, Arial, sans-serif`;
      g.font = font(o.size);
      const tw = g.measureText(o.text).width;
      if (tw > o.maxW) g.font = font(o.size * (o.maxW / tw));
      g.textAlign = o.align ?? 'center';
      g.textBaseline = 'middle';
      if (o.stroke) {
        g.lineJoin = 'round';
        g.lineWidth = o.size * 0.12;
        g.strokeStyle = o.stroke;
        g.strokeText(o.text, o.x, o.y);
      }
      if (o.fill !== null) g.fillStyle = o.fill;
      if (o.fill !== null && o.to) { // from `fill` at its foot to `to` at its head
        const shade = g.createLinearGradient(0, o.y + o.size * 0.36, 0, o.y - o.size * 0.36);
        shade.addColorStop(0, o.fill);
        shade.addColorStop(1, o.to);
        g.fillStyle = shade;
      }
      g.fillText(o.text, o.x, o.y);
    }
  }
}

const textures = new Map<string, THREE.CanvasTexture>();

/** A decal's texture, drawn once for the same kind and options and shared. */
export function decalTexture(kind: string, opts: DecalOpts = {}): THREE.CanvasTexture {
  const key = `${kind}|${JSON.stringify(opts)}`;
  const known = textures.get(key);
  if (known) return known;
  const tex = drawn(decalLayout(kind, opts));
  textures.set(key, tex);
  return tex;
}

/** A layout drawn on a canvas of its own, as a texture. */
function drawn(layout: DecalLayout): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = layout.w;
  c.height = layout.h;
  const g = c.getContext('2d');
  if (!g) throw new TypeError('decalTexture: no 2D context');
  drawDecal(g, layout);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * A decal on a plane `width` metres across (its height from the layout's shape), facing +Z, to be placed by the caller a millimetre
 * off the surface it sits on. Named meshes are left out of merging, and a map keeps it out anyway. It takes the mud coat and the wear
 * layer like any other part, so it gets muddy and its edges lift.
 */
export function decalMesh(kind: string, opts: DecalOpts = {}, { width = 0.2, roughness = 0.45, name = `decal_${kind}` }: { width?: number; roughness?: number; name?: string } = {}): THREE.Mesh {
  const layout = decalLayout(kind, opts);
  // Built without a page (a test), it has no print, as the workshop kit's materials have none.
  const mat = new THREE.MeshStandardMaterial({ map: typeof document === 'undefined' ? null : decalTexture(kind, opts), transparent: true, roughness, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * layout.h) / layout.w), mat);
  mesh.name = name;
  return mesh;
}

/** One decal's place on a sheet: how wide and high it is drawn, for its shape, and the part of the picture it has, [left, right] and [bottom, top]. */
export interface SheetPlace { shape: number; u: [number, number]; v: [number, number] }

const GUTTER = 16; // pixels left clear between two on a sheet, so neither shows at the other's edge when it is drawn small

/** Several decals stacked in one picture, so a machine's whole set is one material and one draw: the layout, and where each is on it. */
export function sheetLayout(parts: readonly { kind: string; opts?: DecalOpts }[]): { layout: DecalLayout; places: SheetPlace[] } {
  const each = parts.map((p) => decalLayout(p.kind, p.opts));
  const w = Math.max(...each.map((l) => l.w));
  const h = each.reduce((a, l) => a + l.h, 0) + GUTTER * (each.length - 1);
  let y = 0;
  const ops: DecalOp[] = [];
  const places = each.map((l): SheetPlace => {
    ops.push(...l.ops.map((o): DecalOp => (o.op === 'poly' ? { ...o, points: o.points.map(([px, py]): [number, number] => [px, py + y]) } : { ...o, y: o.y + y })));
    const top = y;
    y += l.h + GUTTER;
    return { shape: l.w / l.h, u: [0, l.w / w], v: [1 - (top + l.h) / h, 1 - top / h] };
  });
  return { layout: { w, h, ops }, places };
}

/** A sheet of decals: the one material they are printed in, and where each is on it (`laid` in quadPieces.ts lays one on a panel). */
export function decalSheet(parts: readonly { kind: string; opts?: DecalOpts }[], roughness = 0.45): { material: THREE.MeshStandardMaterial; places: SheetPlace[] } {
  const { layout, places } = sheetLayout(parts);
  return { material: new THREE.MeshStandardMaterial({ map: typeof document === 'undefined' ? null : drawn(layout), transparent: true, roughness, polygonOffset: true, polygonOffsetFactor: -2 }), places };
}

/** What the decals kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Decals',
  about: 'Maker badges, stripes, warning labels, chassis plates, race numbers and the dealer\'s sticker, drawn on a canvas, never with a real maker\'s name',
  helpers: {
    chassisNumber: 'a chassis number, a string',
    decalLayout: 'a decal\'s layout, as numbers',
    decalText: 'a decal\'s words, a string',
    drawDecal: 'paints a decal onto a canvas handed in',
    sheetLayout: 'a sheet of decals as numbers, with where each is on it',
    decalSheet: 'several decals in one picture, for `laid` to put on panels: its material and where each is',
  },
  pieces: [
    {
      name: 'decalTexture', about: 'A decal\'s texture of `kind` (badge, crest, stripes, warning, chassis, number, dealer, lettering, flash, sign), drawn once and shared',
      takes: 'kind, { maker, model, colours, text, ink, ground, seed, year }', sample: () => texturePanel(decalTexture('badge', { maker: 'kestrel', model: 'Farm 300' }), 0.5, 0.19),
    },
    {
      name: 'decalMesh', about: 'A decal on a plane facing +z, to sit a millimetre off its surface; the kinds are badge, crest, stripes, warning, chassis, number, dealer, lettering, flash and sign',
      takes: 'kind, { maker, model, colours, text, ink, ground, seed, year }, { width, roughness, name }', sample: () => sideBySide([
        decalMesh('badge', { maker: 'hartley', model: 'Tractor' }, { width: 0.2 }),
        decalMesh('crest', { maker: 'ashby' }, { width: 0.06 }),
        decalMesh('stripes', { colours: ['#d02020', '#ffffff'], text: 'FARM' }, { width: 0.3 }),
        decalMesh('warning', {}, { width: 0.15 }),
        decalMesh('chassis', { maker: 'kestrel', seed: 3, year: 2019, model: 'Farm 300' }, { width: 0.15 }),
        decalMesh('number', { text: '12' }, { width: 0.15 }),
        decalMesh('dealer', {}, { width: 0.2 }),
        decalMesh('lettering', { text: 'Tamura' }, { width: 0.2 }),
        decalMesh('flash', { colours: ['#ffffff', '#8a8d90', '#1d1e1f'] }, { width: 0.2 }),
      ], 0.05),
    },
  ],
};
