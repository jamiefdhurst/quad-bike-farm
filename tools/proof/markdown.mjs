// Reads an issue and a list of its lines: sections, the lines of work in it, and `- [x]` lines with the notes under them.

export const tidy = (s) => s.replace(/\s+/g, ' ').trim();
const headingOf = (raw) => /^(#{1,6})\s+(.*)$/.exec(raw);
const headingText = (h) => tidy(h[2]).replace(/[*_`]/g, '');
const isFence = (raw) => /^\s*(```|~~~)/.test(raw);

/** The body without the sections whose heading matches `drop` (and their sub-sections). */
export function without(body = '', drop) {
  const out = [];
  let fenced = false;
  let skipFrom = 0;
  for (const raw of (body ?? '').split('\n')) {
    if (isFence(raw)) {
      fenced = !fenced;
      if (!skipFrom) out.push(raw);
      continue;
    }
    const h = fenced ? null : headingOf(raw);
    if (h) {
      const level = h[1].length;
      if (skipFrom && level > skipFrom) continue;
      skipFrom = drop.test(headingText(h)) ? level : 0;
    }
    if (!skipFrom) out.push(raw);
  }
  return out.join('\n');
}

/** What is under the first heading that matches `re`, up to the next heading of its level or above; null if there is none. */
export function section(body = '', re) {
  const out = [];
  let fenced = false;
  let level = 0;
  for (const raw of (body ?? '').split('\n')) {
    if (isFence(raw)) fenced = !fenced;
    const h = fenced || isFence(raw) ? null : headingOf(raw);
    if (h) {
      if (level && h[1].length <= level) break;
      if (!level && re.test(headingText(h))) {
        level = h[1].length;
        continue;
      }
    }
    if (level) out.push(raw);
  }
  return level ? out.join('\n') : null;
}

/** The text outside code fences, a line at a time. */
export function openLines(body = '') {
  let fenced = false;
  return (body ?? '').split('\n').filter((raw) => {
    if (!isFence(raw)) return !fenced;
    fenced = !fenced;
    return false;
  });
}

/**
 * The lines of an issue someone has to answer for: its bullets, or its lines of prose if it has none, or its title if it is empty. A line already
 * ticked in the issue was done before, so it isn't one.
 */
export function requirements(body = '', title = '', { notWork, notProse }) {
  const bullets = [];
  const prose = [];
  for (const raw of openLines(without(body, notWork))) {
    if (headingOf(raw)) continue;
    const bullet = /^\s*(?:[-*+]|\d+\.)\s+(?:\[( |x|X)\]\s+)?(.*)$/.exec(raw);
    if (bullet) {
      if (bullet[1]?.toLowerCase() !== 'x' && tidy(bullet[2])) bullets.push(tidy(bullet[2]));
    } else if (tidy(raw) && !notProse.test(tidy(raw))) {
      prose.push(tidy(raw));
    }
  }
  const lines = bullets.length ? bullets : prose;
  if (lines.length) return [...new Set(lines)];
  return tidy(title) ? [tidy(title)] : [];
}

const PLAN = /^plan:\s*\S/i;

/**
 * A list as written in a file or a comment: [{ ticked, text, note }], with `note` the lines under each one and `differently` on a `[~]` line. A line
 * whose first note line starts `plan:` also has `plan` (that line) and `proof` (the lines after it).
 */
export function parseList(text = '') {
  const entries = [];
  const parts = new Map(); // each entry's note, a line at a time
  for (const raw of text.split('\n')) {
    const line = /^- \[( |x|X|~)\] (.*)$/.exec(raw);
    if (line) {
      entries.push({ ticked: /x/i.test(line[1]), text: tidy(line[2]), note: '', ...(line[1] === '~' ? { differently: true } : {}) });
      parts.set(entries[entries.length - 1], []);
    } else if (entries.length && /^\s+\S/.test(raw)) {
      const last = entries[entries.length - 1];
      const part = tidy(raw.replace(/^\s*→?/, ''));
      if (part) parts.get(last).push(part);
      last.note = tidy(`${last.note} ${part}`);
    }
  }
  for (const [entry, lines] of parts) if (PLAN.test(lines[0] ?? '')) Object.assign(entry, { plan: lines[0], proof: lines.slice(1).join(' ') });
  return entries;
}
