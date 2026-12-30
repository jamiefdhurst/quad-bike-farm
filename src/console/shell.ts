// The in-game console's engine: a tree of named values (vehicle.farm300.temperature), commands that work on them, and tab completion
// over both. Pure (no DOM, no Three.js, no game), so it is tested on its own; gameTree.ts and gameHost.ts plug the game into it.

/** Lower case, with anything that is not a letter or digit turned into one dash: "Red quad" is "red-quad". */
export function slug(text: unknown): string {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Tree ---------------------------------------------------------------------------------------------------------------------

/** What a value is set to: what `parseValue` read from the line. */
export type Parsed = string | number | boolean;
/** How a value is typed in and shown. */
export type ValueType = 'number' | 'bool' | 'text' | 'choice';

/** A folder of things. `children` is called each time, so the folder always reflects the game as it is now. */
export interface GroupNode { group: true, children(): Tree, help: string }

/** A value you can read and maybe write. */
export interface ValueNode {
  group: false;
  get(): unknown;
  set?(v: Parsed): void; // left out for read-only values; a method, so a setter for one kind of value (a number, a flag) fits
  type: ValueType;
  min?: number; // the range the debug panel uses; going outside it is allowed, with a note
  max?: number;
  choices?: readonly string[];
  unit: string;
  help: string;
}

/** A node of the tree: a folder or a value. */
export type TreeNode = GroupNode | ValueNode;
/** A folder's contents, by name. */
export type Tree = Record<string, TreeNode>;

/** What `value` is made from: everything but `get` has a default. */
export interface ValueSpec {
  get(): unknown;
  set?(v: Parsed): void;
  type?: ValueType;
  min?: number;
  max?: number;
  choices?: readonly string[];
  unit?: string;
  help?: string;
}

/** A folder of things. `children` is called each time, so the folder always reflects the game as it is now. */
export const group = (children: () => Tree, help = ''): GroupNode => ({ group: true, children, help });

/** A value you can read and maybe write: `set` left out for read-only values, `min` and `max` the debug panel's range. */
export const value = ({ get, set, type = 'number', min, max, choices, unit = '', help = '' }: ValueSpec): ValueNode => ({ group: false, get, set, type, min, max, choices, unit, help });

/** A node found by its path, or why it wasn't. */
export type Found = { node: TreeNode, path: string, error?: undefined } | { error: string, node?: undefined, path?: undefined };

/** Looks a dotted path up from `root`. Returns { node, path } or { error }. Names match whatever the case. */
export function resolve(root: TreeNode, path: unknown): Found {
  let node = root;
  const names = [];
  const parts = String(path).split('.').filter((p) => p !== '');
  for (const part of parts) {
    if (!node.group) return { error: `${names.join('.') || 'that'} is a value, it has nothing inside it` };
    const kids = node.children();
    const key = Object.keys(kids).find((k) => k === part) ?? Object.keys(kids).find((k) => k.toLowerCase() === part.toLowerCase());
    if (!key) return { error: `no "${part}" in ${names.join('.') || 'the console'}${suggest(Object.keys(kids), part)}` };
    node = kids[key];
    names.push(key);
  }
  return { node, path: names.join('.') };
}

function suggest(names: string[], part: string): string {
  const near = names.filter((n) => n.toLowerCase().startsWith(part.toLowerCase().slice(0, 2))).slice(0, 6);
  return near.length ? ` (did you mean ${near.join(', ')}?)` : names.length && names.length <= 12 ? ` (there is ${names.join(', ')})` : '';
}

/** Every value under a node, depth first, as [path, node]. Folders can be huge, so `limit` stops the walk. */
export function walk(node: TreeNode, prefix = '', limit = 5000, out: [string, ValueNode][] = []): [string, ValueNode][] {
  if (out.length >= limit) return out;
  if (!node.group) {
    out.push([prefix, node]);
    return out;
  }
  for (const [name, child] of Object.entries(node.children())) walk(child, prefix ? `${prefix}.${name}` : name, limit, out);
  return out;
}

// Values -------------------------------------------------------------------------------------------------------------------

const TRUE = ['on', 'true', 'yes', '1'];
const FALSE = ['off', 'false', 'no', '0'];

/** A line read as a value, or why it couldn't be. */
export type ParsedValue = { value: Parsed, error?: undefined } | { error: string, value?: undefined };

/** Reads what was typed as a value for this node. Returns { value } or { error }. */
export function parseValue(node: Pick<ValueNode, 'type' | 'choices'>, text: unknown): ParsedValue {
  const t = String(text).trim();
  if (node.type === 'bool') {
    if (TRUE.includes(t.toLowerCase())) return { value: true };
    if (FALSE.includes(t.toLowerCase())) return { value: false };
    return { error: `"${t}" is not on or off` };
  }
  if (node.type === 'number') {
    const n = Number(t);
    if (t === '' || !Number.isFinite(n)) return { error: `"${t}" is not a number` };
    return { value: n };
  }
  if (node.type === 'choice') {
    const choices = node.choices ?? [];
    const match = choices.find((c) => String(c).toLowerCase() === t.toLowerCase());
    if (match === undefined) return { error: `"${t}" is not one of ${choices.join(', ')}` };
    return { value: match };
  }
  return { value: t };
}

/** A value as it reads on screen. */
export function show(node: Pick<ValueNode, 'get' | 'type' | 'unit'>): string {
  const v = node.get();
  if (node.type === 'bool') return v ? 'on' : 'off';
  if (node.type === 'number') return `${Number.isInteger(v) ? v : Number(v).toFixed(Math.abs(Number(v)) < 10 ? 3 : 2).replace(/\.?0+$/, '')}${node.unit ? ` ${node.unit}` : ''}`;
  return String(v);
}

/** What a value will take, for list and help. */
export function describe(node: ValueNode): string {
  const bits = [];
  if (node.type === 'number' && node.min !== undefined) bits.push(`${node.min} to ${node.max}`);
  if (node.type === 'choice') bits.push((node.choices ?? []).join(' | '));
  if (node.type === 'bool') bits.push('on | off');
  if (!node.set) bits.push('read only');
  if (node.help) bits.push(node.help);
  return bits.join(', ');
}

// Typing -------------------------------------------------------------------------------------------------------------------

/** Splits a line into words; "double quotes" keep spaces together. A trailing space leaves an empty last word, for completion. */
export function tokenise(line: string): string[] {
  const tokens = [];
  let cur = '';
  let quoted = false;
  let any = false;
  for (const ch of line) {
    if (ch === '"') {
      quoted = !quoted;
      any = true;
    } else if (/\s/.test(ch) && !quoted) {
      if (any || cur) tokens.push(cur);
      cur = '';
      any = false;
    } else cur += ch;
  }
  tokens.push(cur);
  return tokens;
}

// The shell ------------------------------------------------------------------------------------------------------------------

/** What a completer is given: the tree and the shell, and whatever the shell was made with (the host). */
export interface CompleteContext { root: TreeNode, shell: Shell }

/** A command, as `help` lists it. */
export interface Command {
  hidden?: boolean; // works when typed, but left out of `help`'s list and of what Tab offers
  name: string;
  aliases?: string[];
  usage: string; // e.g. "tp <thing> <x> <z> [heading]"
  help: string; // one line
  group?: string; // where it sits in `help`
  examples?: string[];
  /** Full-word candidates for the word being typed; `tokens` are the words before it (not the command). */
  complete?(ctx: CompleteContext, tokens: string[], partial: string): string[];
  /** Returns what to print (a line, lines, or nothing); throw an Error to report a problem. */
  run(args: string[], shell: Shell): unknown;
}

/** A line printed: what a command said, or the problem it reported. */
export interface PrintedLine { text: string, kind: 'out' | 'error' }

/** What Tab offers: `start` is where the word being typed begins in the line. */
export interface Completion { start: number, candidates: string[] }

export class Shell {
  declare root: GroupNode;
  declare commands: Command[];
  declare ctx: CompleteContext;
  declare history: string[];
  declare cleared: boolean;
  declare line: string;

  /** `root` the tree (a group), `commands` what can be typed, `ctx` passed to completers (the host). */
  constructor({ root, commands, ctx = {} }: { root: GroupNode, commands: Command[], ctx?: object }) {
    this.root = root;
    this.commands = commands;
    this.ctx = { ...ctx, root, shell: this };
    this.history = [];
    this.cleared = false;
  }

  command(name: string): Command | undefined {
    const n = name.toLowerCase();
    return this.commands.find((c) => c.name === n || c.aliases?.includes(n));
  }

  /** Runs a line. Returns lines to print: [{ text, kind: 'out' | 'error' }]. */
  run(line: string): PrintedLine[] {
    const text = line.trim().replace(/^\//, '');
    if (!text) return [];
    if (this.history[this.history.length - 1] !== text) this.history.push(text);
    this.line = text; // the line as typed, for a command that takes the rest of it whole (save load)
    const tokens = tokenise(text);
    if (tokens[tokens.length - 1] === '') tokens.pop();
    const out: PrintedLine[] = [];
    const emit = (r: unknown, kind: PrintedLine['kind'] = 'out'): void => {
      if (r === undefined || r === null) return;
      for (const l of Array.isArray(r) ? r : String(r).split('\n')) out.push({ text: l, kind });
    };
    try {
      const [head, ...args] = tokens;
      const cmd = this.command(head);
      if (cmd) emit(cmd.run(args, this));
      else emit(this.bare(tokens));
    } catch (e) {
      emit(e instanceof Error ? e.message : undefined, 'error');
    }
    return out;
  }

  /** "vehicle.farm300.fuel" reads it, "vehicle.farm300.fuel 5" and "vehicle.farm300.fuel = 5" set it. */
  bare(tokens: string[]): string | string[] {
    const [path, ...rest] = tokens;
    const found = resolve(this.root, path);
    if (found.error !== undefined) throw new Error(this.looksLikeCommand(path) ? `no command "${path}". Type help for the list` : found.error);
    const words = rest[0] === '=' ? rest.slice(1) : rest;
    if (!words.length) return this.read(found);
    return this.write(found, words.join(' '));
  }

  looksLikeCommand(word: string): boolean {
    return !word.includes('.') && !Object.keys(this.root.children()).some((k) => k.toLowerCase() === word.toLowerCase());
  }

  read({ node, path }: { node: TreeNode, path: string }): string | string[] {
    if (!node.group) return `${path} = ${show(node)}`;
    const rows = walk(node, path, 400).map(([p, n]) => `${p} = ${show(n)}`);
    return rows.length ? rows : `${path} is empty`;
  }

  write({ node, path }: { node: TreeNode, path: string }, text: string): string {
    if (node.group) throw new Error(`${path} is a folder, not a value. Try list ${path}`);
    if (!node.set) throw new Error(`${path} is read only`);
    const parsed = parseValue(node, text);
    if (parsed.error !== undefined) throw new Error(parsed.error);
    node.set(parsed.value);
    const v = parsed.value;
    const outside = typeof v === 'number' && node.min !== undefined && (v < node.min || (node.max !== undefined && v > node.max));
    const note = node.type === 'number' && outside ? ` (outside the panel's ${node.min} to ${node.max})` : '';
    return `${path} = ${show(node)}${note}`;
  }

  // Completion -------------------------------------------------------------------------------------------------------------

  /** What Tab can offer for the end of `line`: `start` is where the word being typed begins in `line`. */
  complete(line: string): Completion {
    const body = line.replace(/^\s*\//, (m) => m.replace('/', ''));
    const tokens = tokenise(body);
    const partial = tokens.pop() ?? ''; // tokenise always leaves a last word
    const start = line.length - partial.length;
    let candidates;
    if (tokens.length === 0) {
      candidates = [...this.commands.filter((c) => !c.hidden).map((c) => c.name), ...Object.keys(this.root.children()).map((k) => `${k}.`)];
    } else {
      const cmd = this.command(tokens[0]);
      if (cmd) candidates = cmd.complete?.(this.ctx, tokens.slice(1), partial) ?? [];
      else candidates = this.completeBare(tokens, partial);
    }
    const p = partial.toLowerCase();
    const unique = [...new Set(candidates)].filter((c) => c.toLowerCase().startsWith(p)).sort();
    return { start, candidates: unique };
  }

  completeBare(tokens: string[], _partial: string): string[] {
    const found = resolve(this.root, tokens[0]);
    if (found.error !== undefined || found.node.group) return [];
    return tokens.length === 1 || (tokens.length === 2 && tokens[1] === '=') ? valueOptions(found.node) : [];
  }
}

/** The words a value will take, where there is a short list. */
export function valueOptions(node: Pick<ValueNode, 'type' | 'choices'>): string[] {
  if (node.type === 'bool') return ['on', 'off'];
  if (node.type === 'choice') return (node.choices ?? []).map(String);
  return [];
}

/** Candidates for a dotted path being typed: the names inside the folder before the last dot, folders ending in a dot. */
export function pathCandidates(root: TreeNode, partial: string, { foldersOnly = false } = {}): string[] {
  const cut = partial.lastIndexOf('.');
  const head = partial.slice(0, cut + 1);
  const parent: Found = cut < 0 ? { node: root, path: '' } : resolve(root, partial.slice(0, cut));
  if (parent.error !== undefined || !parent.node.group) return [];
  return Object.entries(parent.node.children())
    .filter(([, n]) => !foldersOnly || n.group)
    .map(([name, n]) => `${head}${name}${n.group ? '.' : ''}`);
}

/** One press of Tab, as `tabStep` returns it. */
export interface TabStep { line: string, start: number, candidates: string[], index: number }

/**
 * One press of Tab (or Shift+Tab, `dir` -1). The first press fills in as far as every candidate agrees, or the word itself if there
 * is only one; pressing again on the result goes through the candidates in turn. `prev` is what the last press returned (or null).
 */
export function tabStep(shell: Pick<Shell, 'complete'>, line: string, prev: TabStep | null, dir = 1): TabStep | null {
  if (prev && prev.line === line && prev.candidates.length > 1) {
    const n = prev.candidates.length;
    const index = (((prev.index + dir) % n) + n) % n;
    return { ...prev, line: prev.line.slice(0, prev.start) + prev.candidates[index], index };
  }
  const { start, candidates } = shell.complete(line);
  if (!candidates.length) return null;
  const typed = line.slice(start);
  const common = commonPrefix(candidates);
  const head = line.slice(0, start);
  if (candidates.length === 1) return { line: head + candidates[0] + finishing(candidates[0]), start, candidates, index: 0 };
  if (common.length > typed.length) {
    // The shared start may itself be one of the choices ("rain" among rain, rain-heavy): then the next press goes on from it.
    const at = candidates.findIndex((c) => c.toLowerCase() === common.toLowerCase());
    return { line: head + common, start, candidates, index: at >= 0 ? at : dir > 0 ? -1 : 0 };
  }
  const index = dir > 0 ? 0 : candidates.length - 1;
  return { line: head + candidates[index], start, candidates, index };
}

/**
 * The choices to show under the line while typing: all of them (no cap), as the part of each after the last dot so a long path
 * stays readable, as soon as the word being typed is empty (just after a space or a dot) or is part-way through. A lone choice is
 * shown too, so you can see what Tab will do.
 */
export function hintChoices(shell: Pick<Shell, 'complete'>, line: string): string[] {
  const { start, candidates } = shell.complete(line);
  const typed = line.slice(start);
  const shortFrom = typed.lastIndexOf('.') + 1;
  return candidates.filter((c) => c.toLowerCase() !== typed.toLowerCase()).map((c) => c.slice(shortFrom));
}

const finishing = (word: string): string => (word.endsWith('.') ? '' : ' ');

export function commonPrefix(words: string[]): string {
  if (!words.length) return '';
  let p = words[0];
  for (const w of words) {
    let i = 0;
    while (i < p.length && i < w.length && p[i].toLowerCase() === w[i].toLowerCase()) i++;
    p = p.slice(0, i);
  }
  return p;
}
