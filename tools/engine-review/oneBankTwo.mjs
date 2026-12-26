// One quad's recordings made into another engine's (#2304): the Farm 300's idle turned into three voices for the Clipper's 12 hp single,
// each rendered through the real engine model and worklet beside the Farm 300 and the Clipper as it is, measured, and put on a page.
//
//   node tools/engine-review/oneBankTwo.mjs                                        the voices, rendered, measured and on a page
//   node tools/engine-review/oneBankTwo.mjs --ship box engine-bank-clipper        a voice's bank written into the game
//
// Writes to .scratch/engine-review/one-bank-two/: banks/ (each voice's bank, JSON and WAV), wav/, measures.json and site/ (the page
// and its audio, published as an artifact). Changes nothing in the game, except
// with --ship, which writes the bank to public/audio/ (JSON and FLAC) and its WAV to source/audio/, as every bank is kept. 45 s on a busy Mac (it needs macOS's afconvert for the page's audio).

import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { measure as fitModel } from '../engine-bank-model.mjs';
import { AS_RECORDED, makeBank, peaksOf } from './makeBank.mjs';
import { SR, SPECS, bankFor, renderClip, renderLadder } from './ladder.mjs';
import { dropouts, spectrum, tickRate, toneChange } from './measures.mjs';
import { idleScript, revScript, REV_SECONDS } from './render.mjs';

const OUT = '.scratch/engine-review/one-bank-two';
const run = promisify(execFile);

/** The three voices. Why each number is what it is: docs/decisions/sound.md, "One quad's recordings made into another engine (#2304)". */
export const VOICES = {
  thumper: {
    name: 'A · Thumper',
    note: 'A big slow single through a deep silencer: low, long and soft-edged, little clatter',
    recipe: {
      rpm: 1300, pitch: 0.7, length: 1.2, attack: 0.55, balance: -0.8, spread: 0.6, steady: 0.7, noise: 0.5, tick: 0, lowpass: 3200,
      peaks: peaksOf([[62, 1.6, 9], [118, 2.4, 10], [245, 2, 4], [480, 1.2, -6], [1500, 0.8, -5]]),
    },
  },
  box: {
    name: 'B · Tin box',
    note: 'A short dry putt out of a small baffled box on the bonnet: hollow in the middle, not much bass',
    recipe: {
      rpm: 1350, pitch: 0.88, length: 0.7, attack: 1.35, balance: -1.5, spread: 1, steady: 0.5, noise: 1.6, tick: 0, lowpass: 5200,
      peaks: peaksOf([[75, 0.9, -7], [215, 3, 11], [540, 3.2, 9], [980, 3, 5], [2400, 1, -4]]),
    },
  },
  clatter: {
    name: 'C · Old side-valve',
    note: 'A worn one: uneven firings, tappets ticking and the bonnet ringing over a boomy exhaust, with a hole in the middle',
    recipe: {
      rpm: 1330, pitch: 0.78, length: 0.85, attack: 0.9, balance: -3, spread: 1.8, steady: 0.15, noise: 2.2, tick: 0.16, lowpass: 0,
      peaks: peaksOf([[82, 2, 8], [150, 2.5, 9], [400, 0.8, -11], [1900, 2.2, 9], [3400, 2.4, 10]]),
    },
  },
};

/** A recipe pushed `k` of the way from the recording (0) to itself (1), or past it (2 is twice as far). */
export function pushed(recipe, k) {
  const out = { ...recipe };
  for (const key of ['pitch', 'length', 'attack', 'noise']) out[key] = Math.max(0.05, AS_RECORDED[key] * (recipe[key] / AS_RECORDED[key]) ** k);
  for (const key of ['balance', 'spread', 'tick']) out[key] = recipe[key] * k + 0; // (+ 0, so a negative one at 0 is a plain 0)
  out.steady = Math.min(1, recipe.steady * k);
  out.peaks = recipe.peaks.map((p) => ({ ...p, g: p.g * k }));
  if (recipe.lowpass) out.lowpass = 16000 * (recipe.lowpass / 16000) ** k;
  return out;
}

const spec = (id) => SPECS.find((s) => s.id === id);
// The Clipper as it was before it had a voice of its own, on the bank's other idle: what the voices are measured and set beside, so the
// tool says the same now that the game plays one of them.
const BEFORE = { ...spec('clipper'), audio: { ...spec('clipper').audio, recBank: 'engine-bank', recIdleSource: 'rev', recVolume: 0.42 } };
const midRough = (s) => ((s.roughnessRange?.[0] ?? 0.08) + (s.roughnessRange?.[1] ?? 0.08)) / 2;
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

function wavBytes(pcm, scale) {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + pcm.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i] * scale)) * 32767), 44 + i * 2);
  return b;
}

// Up its revs: idle, then every 500 rpm to its top, tied to the road at part throttle, as the review's ladders are.
function ladderScript(s) {
  const top = { maxRpm: 6200, ...s.engine }.maxRpm;
  const steps = [];
  for (let r = 1500; r < top; r += 500) steps.push(r);
  steps.push(top);
  const each = 0.9;
  return { duration: 1.5 + steps.length * each, script: (t) => (t < 1.5 ? {} : { throttle: 0.35, gearRpm: steps[Math.min(steps.length - 1, Math.floor((t - 1.5) / each))], gearLock: 1, driveLoad: 0.3 }) };
}

// Under load: idle, flat out with nothing on it, the blade let in (the governor holds the revs), then pulling up a bank with it, and off.
const loadScript = () => ({
  duration: 13,
  script: (t) => {
    if (t < 1.5) return {};
    if (t < 4) return { throttle: 1 };
    if (t < 7.5) return { throttle: 1, governedLoad: 0.8 };
    if (t < 11) return { throttle: 1, governedLoad: 0.8, driveLoad: 0.6, resistLoad: 0.4 };
    return {};
  },
});

const CLIPS = [
  ['idle', 'Idle', () => ({ duration: 6, script: idleScript() })],
  ['ladder', 'Up its revs', ladderScript],
  ['revs', 'Blipped', () => ({ duration: REV_SECONDS, script: revScript() })],
  ['load', 'Under load', loadScript],
];

// Held at each of these, which every engine compared can reach, so a difference is the engine's and not the revs'.
const REVS = [1500, 2000, 2500, 3000, 3500];
const HOLD = 1.2;
function heldAt(v, seed = 7) {
  const { pcm } = renderClip(v.spec, {
    roughness: midRough(v.spec), bankPath: v.bankPath, seed, duration: REVS.length * HOLD,
    script: (t) => ({ throttle: 0.35, gearRpm: REVS[Math.min(REVS.length - 1, Math.floor(t / HOLD))], gearLock: 1, driveLoad: 0.3 }),
  });
  return REVS.map((_, i) => pcm.subarray(Math.round((i * HOLD + 0.4) * SR), Math.round((i + 1) * HOLD * SR)));
}

/** The spectrum's centre of weight, Hz, 40 Hz to 12 kHz. */
export function centroid(x) {
  const pow = spectrum(x);
  const hz = SR / (pow.length * 2);
  let sum = 0;
  let all = 0;
  for (let k = Math.ceil(40 / hz); k * hz < 12000; k++) {
    sum += pow[k] * k * hz;
    all += pow[k];
  }
  return sum / all;
}

// The Farm 300's own idle taken apart and put back unchanged: how much of a distance is the making and not the voice.
function rebuilt() {
  const { data, ...source } = bankFor('public/audio/engine-bank.json');
  const made = makeBank(source, data, { rpm: 1407, peaks: source.model['idle/1'].peaks });
  return { spec: spec('farm300'), bankPath: writeBank('rebuilt', made) };
}

const apart = (a, b) => ({
  db: +mean(a.map((x, i) => toneChange(x, b[i]))).toFixed(2),
  hz: Math.round(mean(b.map(centroid)) - mean(a.map(centroid))),
});

/** A made bank on disk with its pulse model fitted, as the game's banks have theirs. */
function writeBank(id, made) {
  made.bank.model = { 'idle/1': fitModel(made.bank, made.data, 'idle', 1) };
  const bankPath = `${OUT}/banks/${id}.json`;
  writeFileSync(bankPath, JSON.stringify(made.bank));
  writeFileSync(bankPath.replace('.json', '.wav'), wavBytes(made.data, 1));
  return bankPath;
}

/** A voice's bank, made and with its pulse model fitted: what --ship writes and tests/makeBank.test.js holds the game's to. */
export function voiceBank(id) {
  const { data, ...source } = bankFor('public/audio/engine-bank.json');
  const made = makeBank(source, data, VOICES[id].recipe);
  made.bank.model = { 'idle/1': fitModel(made.bank, made.data, 'idle', 1) };
  return made;
}

// Into the game: the WAV kept in source/audio, the FLAC of it and the JSON in public/audio.
async function ship(id, name) {
  if (!VOICES[id] || !/^engine-bank-[a-z0-9]+$/.test(name ?? '')) throw new Error('usage: oneBankTwo.mjs --ship <voice> engine-bank-<vehicle>');
  const { bank, data } = voiceBank(id);
  writeFileSync(`source/audio/${name}.wav`, wavBytes(data, 1));
  await run('afconvert', ['-f', 'flac', '-d', 'flac', `source/audio/${name}.wav`, `public/audio/${name}.flac`], { timeout: 30000 });
  writeFileSync(`public/audio/${name}.json`, JSON.stringify({ file: `audio/${name}.flac`, ...bank }));
  console.log(`wrote ${name}: ${bank.grains.length} firings, ${(data.length / SR).toFixed(1)} s`);
}

/** A voice's bank on disk and the Clipper playing it, set as loud at idle as the Clipper is now. */
function voiceOf(id, recipe, target) {
  const { data, ...source } = bankFor('public/audio/engine-bank.json');
  const bankPath = writeBank(id, makeBank(source, data, recipe));
  const clipper = BEFORE;
  let recVolume = clipper.audio.recVolume;
  const withVolume = () => ({ ...clipper, audio: { ...clipper.audio, recIdleSource: 'quad', recVolume } });
  for (let n = 0; n < 2; n++) {
    const heard = rms(renderClip(withVolume(), { roughness: midRough(clipper), bankPath, duration: 3, script: idleScript() }).pcm);
    recVolume = +(recVolume * (target / heard)).toFixed(3);
  }
  return { id, spec: withVolume(), bankPath, recVolume };
}

// The page plays AAC; afconvert is the Mac's own. A few at a time.
async function toAac(jobs) {
  const next = async () => {
    for (let j = jobs.pop(); j; j = jobs.pop()) await run('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '128000', ...j], { timeout: 30000 });
  };
  await Promise.all([1, 2, 3].map(next));
}

/** Writes a render at half scale, as the review's are, and puts it down to be converted. Returns its seconds. */
function save(file, pcm, jobs) {
  writeFileSync(`${OUT}/wav/${file}.wav`, wavBytes(pcm, 0.5));
  jobs.push([`${OUT}/wav/${file}.wav`, `${OUT}/site/audio/${file}.mp4`]);
  return +(pcm.length / SR).toFixed(2);
}

/** How loud the Clipper idled before, which every voice is set to. */
const clipperIdle = () => rms(renderClip(BEFORE, { roughness: midRough(BEFORE), duration: 3, script: idleScript() }).pcm);

// One voice pushed half way, to itself, and past it: where a listener says it stops being an engine. Run as a process of its own for
// each voice (`--push <id>`, which prints its clips as JSON), so the three go side by side.
async function pushOne(id) {
  const target = clipperIdle();
  const farm = heldAt({ spec: spec('farm300') });
  const jobs = [];
  const clips = [0.5, 1, 1.5, 2, 2.5].map((k) => {
    const e = voiceOf(`${id}-push-${k}`, pushed(VOICES[id].recipe, k), target);
    const { pcm, trace } = renderClip(e.spec, { roughness: midRough(e.spec), bankPath: e.bankPath, duration: 6.5, script: (t) => ({ throttle: t > 2.5 && t < 5 ? 1 : 0 }) });
    const file = `${id}-push-${String(k).replace('.', '_')}`;
    return { k, file, seconds: save(file, pcm, jobs), trace: trace.map((p) => p.slice(0, 3)), db: apart(farm, heldAt(e)).db, ticks: +tickRate(pcm).toFixed(2), gaps: dropouts(pcm).count };
  });
  await toAac(jobs);
  process.stdout.write(JSON.stringify({ id, name: VOICES[id].name, clips }));
}

async function main() {
  const began = Date.now();
  for (const d of ['banks', 'wav', 'site/audio']) mkdirSync(`${OUT}/${d}`, { recursive: true });
  const pushes = Object.keys(VOICES).map((id) => run(process.execPath, [fileURLToPath(import.meta.url), '--push', id], { timeout: 170000, maxBuffer: 1e8 }));
  const target = clipperIdle();
  const own = (id, name, note) => ({ id, name, note, spec: spec(id) });
  const engines = [
    own('farm300', 'Farm 300', 'The source: a farm quad on its own recording'),
    { ...own('clipper', 'Clipper before', 'The other recording in the same bank, played slower'), spec: BEFORE },
    ...Object.entries(VOICES).map(([id, v]) => ({ ...voiceOf(id, v.recipe, target), name: v.name, note: v.note, recipe: v.recipe })),
  ];

  const jobs = [];
  for (const e of engines) {
    e.clips = CLIPS.map(([key, label, make]) => {
      const { pcm, trace } = renderClip(e.spec, { roughness: midRough(e.spec), bankPath: e.bankPath, ...make(e.spec) });
      const gaps = dropouts(pcm).count;
      return { key, label, file: `${e.id}-${key}`, seconds: save(`${e.id}-${key}`, pcm, jobs), trace: trace.map((p) => p.slice(0, 3)), gaps, ticks: +tickRate(pcm).toFixed(2) };
    });
  }

  // How far apart: each from the Farm 300, two four-strokes with recordings of their own, and one engine against itself on another seed.
  const held = new Map(engines.map((e) => [e.id, heldAt(e)]));
  const farm = held.get('farm300');
  const others = [['rb300', 'RB300, a recording of its own'], ['hornet', 'Hornet, a recording of its own']];
  const table = [
    { id: 'seed', name: 'Farm 300 again, another run', kind: 'floor', ...apart(farm, heldAt({ spec: spec('farm300') }, 11)) },
    { id: 'rebuilt', name: 'Farm 300 taken apart and rebuilt', kind: 'floor', ...apart(farm, heldAt(rebuilt())) },
    ...engines.slice(1).map((e) => ({ id: e.id, name: e.name, kind: e.id === 'clipper' ? 'now' : 'made', ...apart(farm, held.get(e.id)) })),
    ...others.map(([id, name]) => ({ id, name, kind: 'own', ...apart(farm, heldAt({ spec: spec(id) })) })),
  ];
  const between = {};
  const made = engines.slice(2);
  for (let i = 0; i < made.length; i++) for (let j = i + 1; j < made.length; j++) between[`${made[i].id} to ${made[j].id}`] = apart(held.get(made[i].id), held.get(made[j].id)).db;

  // Each voice as tests/engineSound.test.js would hear it: no dropouts, few ticks, a top that still changes.
  const tested = engines.slice(1).map((e) => {
    const l = renderLadder(e.spec, { stepSeconds: 0.8, throttle: 0.7, seed: 7, bankPath: e.bankPath });
    const top = l.steps.length - 1;
    const half = l.steps.reduce((b, r, i) => (Math.abs(r - l.steps[top] / 2) < Math.abs(l.steps[b] - l.steps[top] / 2) ? i : b), 0);
    return { id: e.id, gaps: dropouts(l.pcm).count, ticks: +tickRate(l.pcm).toFixed(2), tone: +toneChange(l.segment(top, 0.4), l.segment(half, 0.4)).toFixed(2) };
  });

  const push = (await Promise.all(pushes)).map(({ stdout }) => JSON.parse(stdout));

  await toAac(jobs);

  const result = { engines: engines.map(({ id, name, note, clips, recVolume, recipe }) => ({ id, name, note, clips, recVolume, recipe })), table, between, tested, push };
  writeFileSync(`${OUT}/measures.json`, JSON.stringify(result, null, 1));
  writeFileSync(`${OUT}/site/data.json`, JSON.stringify(result));
  copyFileSync(new URL('./site/oneBankTwo.html', import.meta.url), `${OUT}/site/index.html`);

  console.log('From the Farm 300, the same revs (1,500 to 3,500), level taken out');
  for (const r of table) console.log(`  ${r.name.padEnd(32)} ${r.db.toFixed(2).padStart(5)} dB  centroid ${r.hz >= 0 ? '+' : ''}${r.hz} Hz`);
  console.log('Between the voices:', Object.entries(between).map(([k, v]) => `${k} ${v} dB`).join(', '));
  for (const e of engines) console.log(`  ${e.id.padEnd(8)} ${e.clips.map((c) => `${c.key} ${c.gaps} gaps ${c.ticks} ticks/s`).join(' | ')}${e.recVolume ? ` | recVolume ${e.recVolume}` : ''}`);
  for (const t of tested) console.log(`  as the engine sound test hears ${t.id.padEnd(8)} ${t.gaps} gaps, ${t.ticks} ticks/s, tone ${t.tone} dB`);
  for (const p of push) console.log(`  pushed ${p.id.padEnd(8)} ${p.clips.map((c) => `x${c.k}: ${c.db} dB, ${c.gaps} gaps, ${c.ticks} ticks/s`).join(' | ')}`);
  console.log(`wrote ${OUT}/site in ${((Date.now() - began) / 1000).toFixed(0)} s`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, id, name] = process.argv.slice(2);
  await (mode === '--push' ? pushOne(id) : mode === '--ship' ? ship(id, name) : main());
}
