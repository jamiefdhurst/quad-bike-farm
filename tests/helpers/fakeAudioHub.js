// A stand-in audio hub that makes no sound and writes down everything asked of it (#1896): each node made, each value set on its params,
// the noise a source plays, where it is connected, and when it starts and stops. `graph()` gives the whole of it as one number that doesn't depend on the order the
// nodes were made in (a node is known by what was done to it and what it feeds, all the way to the master), so a place's sound moved into
// the sound kit (src/audio/soundKit.ts) can be held to what it was before the move, however the kit orders its making.

/** FNV-1a over a string, so a long record is compared as one number. */
export function digest(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

const num = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? +v.toPrecision(9) : String(v)) : v);

/** The hub and its context, with `targets` (each gain's `setTargetAtTime`, as [value, time constant]), `nodes` and `graph()`. */
export function recordingHub(now = 100) {
  const targets = [];
  const nodes = [];
  const param = (owner, name) => {
    const p = { value: 0, owner, name };
    for (const m of ['setValueAtTime', 'setTargetAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) {
      p[m] = (...args) => {
        owner.events.push(`${name}.${m}(${args.map(num).join(',')})`);
        if (m === 'setTargetAtTime' && name === 'gain') targets.push([num(args[0]), num(args[2])]);
        return p;
      };
    }
    return new Proxy(p, { set(o, k, v) { if (k === 'value') owner.events.push(`${name}=${num(v)}`); o[k] = v; return true; } });
  };
  const master = { kind: 'master', events: [], out: [] };
  const node = (kind) => {
    const n = { kind, events: [], out: [] };
    n.self = n;
    for (const k of ['frequency', 'gain', 'pan', 'Q', 'positionX', 'positionY', 'positionZ', 'playbackRate']) n[k] = param(n, k);
    n.connect = (to) => { n.out.push(to); return to; };
    n.disconnect = () => n.events.push('disconnect');
    n.start = (...a) => n.events.push(`start(${a.map(num).join(',')})`);
    n.stop = (...a) => n.events.push(`stop(${a.map(num).join(',')})`);
    n.setPosition = (...a) => n.events.push(`at(${a.map(num).join(',')})`);
    const proxy = new Proxy(n, {
      set(o, k, v) {
        if (typeof v !== 'function' && typeof v !== 'object') o.events.push(`${String(k)}=${num(v)}`);
        else if (k === 'buffer' && v?.data) o.events.push(`buffer=${v.data.length}:${digest(Array.from(v.data, num).join(','))}`); // what it plays, sample by sample
        o[k] = v;
        return true;
      },
    });
    nodes.push(n);
    return proxy;
  };
  const ctx = {
    currentTime: now,
    sampleRate: 8000,
    createOscillator: () => node('osc'),
    createGain: () => node('gain'),
    createStereoPanner: () => node('pan'),
    createBiquadFilter: () => node('filter'),
    createPanner: () => node('panner'),
    createBufferSource: () => node('src'),
    createBuffer: (ch, len) => {
      const data = new Float32Array(len);
      return { getChannelData: () => data, data };
    },
  };
  /** A node's signature: its kind, what was done to it in order, and the signatures of what it feeds (a param by its node and name). */
  const sig = new Map();
  const signature = (node) => {
    const n = node.self ?? node; // a proxy's own record
    if (n === master) return 'master';
    if (sig.has(n)) return sig.get(n);
    const outs = n.out.map((to) => (to.owner ? `${signature(to.owner)}.${to.name}` : signature(to)));
    const s = digest(`${n.kind}|${n.events.join(';')}|${outs.join(',')}`);
    sig.set(n, s);
    return s;
  };
  /** Every node made, as one number: the same graph made in another order gives the same. */
  const graph = () => {
    sig.clear();
    return digest(nodes.map(signature).sort().join(','));
  };
  return { hub: { ctx, ready: true, paused: false, master, listenerPosition: { x: 0, y: 1, z: 0 } }, ctx, targets, nodes, graph };
}
