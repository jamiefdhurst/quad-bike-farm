// A real tool kit (#517). The hand tools are things: each lives in the toolbox or on its painted outline on the board over the bench, you
// take one out and put it back, and a job needs its tools to hand. At the bench that is what is in the toolbox (which the bench wants within
// reach anyway), on the board and in your hands; at a quad out in the field it is only what is in the box you carried there. A tool taken out
// and not put back is wherever it was left: lying on the ground (in long grass, hard to see), on the bench, or in Jess's pocket. Amy puts a
// tool left lying back where it lives (npc/tidyUp.ts); Jess borrows one off the board now and then and keeps it till you ask (an offer, as
// all her choices are: npc/chooser.ts). Pure logic: the game says what happened and where; this says where every tool is.

import { isFiniteNumber, prop } from '../core/saveData.ts';

/** A tool: the glossary's name, where it lives, and the slots a job's step can give it. */
export interface Tool {
  id: string;
  name: string;
  home: 'box' | 'board';
  slots: string[];
}

/**
 * Every tool in the kit, with the glossary's name, where it lives (`home`: 'box' or 'board') and the slot names a job's step can give it
 * (benchMenu.js stepTool). A slot several tools fill (`spanner`, `screwdriver`) takes any of them.
 */
export const TOOLS: Tool[] = [
  { id: 'plugSpanner', name: 'plug spanner', home: 'box', slots: ['plug spanner'] },
  { id: 'spanner10', name: '10 mm spanner', home: 'box', slots: ['spanner'] },
  { id: 'spanner13', name: '13 mm spanner', home: 'box', slots: ['spanner'] },
  { id: 'feelerGauge', name: 'feeler gauge', home: 'box', slots: ['feeler gauge'] },
  { id: 'pliers', name: 'pliers', home: 'box', slots: ['pliers'] },
  { id: 'tyreGauge', name: 'tyre gauge', home: 'box', slots: ['tyre gauge'] },
  { id: 'flatScrewdriver', name: 'flat screwdriver', home: 'box', slots: ['screwdriver'] },
  { id: 'wireBrush', name: 'wire brush', home: 'box', slots: ['wire brush'] },
  { id: 'tyreLevers', name: 'tyre levers', home: 'board', slots: ['tyre levers'] },
  { id: 'footPump', name: 'foot pump', home: 'board', slots: ['pump'] },
  { id: 'socketSet', name: 'socket set', home: 'board', slots: ['socket set'] },
  { id: 'crossScrewdriver', name: 'cross-head screwdriver', home: 'board', slots: ['screwdriver'] },
  { id: 'hammer', name: 'hammer', home: 'board', slots: ['hammer'] },
  { id: 'pointsFile', name: 'points file', home: 'board', slots: ['points file'] },
];

export const TOOL_IDS = TOOLS.map((t) => t.id);
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** The slot names the kit fills. Any other a step names (the jack, the hoist, the vice, the parts washer) is a fixture, always there. */
export const KIT_SLOTS = [...new Set(TOOLS.flatMap((t) => t.slots))];

/** The tools that fill a slot, or null when the slot is a fixture and not one of the kit's. */
export function toolsFor(slot: string | null | undefined): string[] | null {
  if (!slot) return null;
  const ids = TOOLS.filter((t) => t.slots.includes(slot)).map((t) => t.id);
  return ids.length ? ids : null;
}

/**
 * The tools each toolbox-panel job wants (workshop.js): its rows (`row:<key>`) and its buttons (`act:<name>`). Each entry is a list of
 * slots; every slot must be filled. Jobs not named want nothing from the kit.
 */
export const PANEL_TOOLS: Record<string, string[] | undefined> = {
  'row:idle': ['screwdriver'],
  'row:mixture': ['screwdriver'],
  'row:jet': ['spanner', 'screwdriver'],
  'row:limiter': ['spanner'],
  'row:clutch': ['socket set'],
  'row:tyres': ['tyre gauge'],
  'act:service': ['plug spanner', 'feeler gauge'],
  'act:plugChange': ['plug spanner'], // the plug changed by hand in the yard (#1458)
  'act:bleed': ['spanner'],
  'act:filter': ['screwdriver'],
  'act:puncture': ['socket set', 'tyre levers', 'pump'], // a spare inner tube: the wheel nuts off and the tyre levered off the rim (#1459)
  'act:plug': ['pump'], // a tyre plug, pushed in where it is: only the pump
  'act:belt': ['socket set'],
  'act:cable': ['pliers', 'spanner'], // the nipple and the free play's locknut, by hand as at the bench (#1466)
  'act:carb': ['screwdriver'],
  'act:mounts': ['spanner', 'socket set'],
  'act:battery': ['spanner'],
  'act:terminals': ['spanner', 'wire brush'],
  'act:tap': ['spanner'],
  'act:chain': ['spanner', 'socket set'], // the guard and the adjusters, and the axle nuts, by hand as at the bench (#1466)
  'act:drain': ['screwdriver'],
  'act:strip': ['socket set', 'spanner'],
  'act:silencer': ['spanner'],
  'act:pod': ['screwdriver'],
  'act:reset': ['screwdriver', 'spanner'],
};

/** Where a tool can be: in the toolbox, on its outline, in your hands, lying somewhere (`x`, `y`, `z`, `yaw`), or borrowed by Jess. */
export const TOOL_PLACES = ['box', 'board', 'held', 'ground', 'jess'];

export const DEFAULT_TOOL_KIT_PARAMS = {
  borrowAfter: 240, // seconds into a game before Jess thinks of borrowing a tool
  borrowCooldown: 600, // seconds after she has borrowed one before she might again
  borrowRange: 40, // metres from the board she has to be to think of it
  keepFor: 900, // seconds she keeps a borrowed tool before she gives in and leaves it on the bench
  coneDegrees: 6, // how far off a tool on the board a look still takes it, as near a job's part (#2118, #2188)
};

export type ToolKitParams = typeof DEFAULT_TOOL_KIT_PARAMS;

export const TOOL_KIT_PARAM_RANGES: Record<keyof ToolKitParams, [number, number, number]> = {
  borrowAfter: [0, 1800, 10],
  borrowCooldown: [0, 3600, 30],
  borrowRange: [5, 150, 1],
  keepFor: [30, 3600, 30],
  coneDegrees: [0, 20, 0.5],
};

/** Where one tool is: its place, where it lies for 'ground', and for 'jess' who has it and till when. */
export interface ToolAt {
  place: string;
  x?: number;
  y?: number | null;
  z?: number;
  yaw?: number;
  girl?: string;
  until?: number;
}

/** A spot a tool is put down at. */
export interface ToolSpot {
  x?: number;
  y?: number | null;
  z?: number;
  yaw?: number;
}

/** The tool a job is waiting for: the slot, the tool you'd go and get, and where that is. */
export interface MissingTool {
  slot: string;
  id: string;
  place: string;
}

/** A girl who might borrow a tool: free, how keen, and how far from the board. */
interface BorrowGirl {
  id: string;
  free: boolean;
  weight: number;
  distance: number;
}

/** Jess borrowing a tool, as an offer for the chooser. */
export interface BorrowOffer {
  key: 'borrowTool';
  girl: string;
  tool: string;
  weight: number;
}

const num = (v: unknown): v is number => isFiniteNumber(v);

export class ToolKit {
  declare p: ToolKitParams;
  declare clock: number;
  declare borrowFrom: number;
  declare at: Record<string, ToolAt>;

  constructor(params: ToolKitParams = { ...DEFAULT_TOOL_KIT_PARAMS }) {
    this.p = params;
    this.clock = 0;
    this.borrowFrom = 0; // no borrowing before this
    this.at = {}; // tool id -> { place, x, y, z, yaw, until }
    this.home();
  }

  /** Every tool back where it lives. */
  home(): void {
    for (const t of TOOLS) this.at[t.id] = { place: t.home };
  }

  place(id: string): string | null {
    return this.at[id]?.place ?? null;
  }

  /** Puts a tool somewhere: a place, and where it lies for 'ground'. */
  put(id: string, place: string, where: ToolSpot = {}): boolean {
    if (!TOOL_BY_ID[id] || !TOOL_PLACES.includes(place)) return false;
    this.at[id] = place === 'ground' ? { place, x: where.x ?? 0, y: where.y ?? null, z: where.z ?? 0, yaw: where.yaw ?? 0 } : { place };
    return true;
  }

  /** The tool you hold, or null: you hold one at a time. */
  held(): string | null {
    return TOOL_IDS.find((id) => this.at[id].place === 'held') ?? null;
  }

  /** Takes a tool into your hands, from the box, its outline or where it lies. False if your hands already have one, or Jess has it. */
  takeOut(id: string): boolean {
    const p = this.place(id);
    if (!p || p === 'held' || p === 'jess' || this.held()) return false;
    this.at[id] = { place: 'held' };
    return true;
  }

  /** The tool in your hands goes in the box. */
  putInBox(): string | null {
    const id = this.held();
    if (!id) return null;
    this.at[id] = { place: 'box' };
    return id;
  }

  /** The tool in your hands goes back on its outline; only one that lives on the board has one. */
  hangUp(): string | null {
    const id = this.held();
    if (!id || TOOL_BY_ID[id].home !== 'board') return null;
    this.at[id] = { place: 'board' };
    return id;
  }

  /** The tool in your hands goes down where you are. */
  putDown(where?: ToolSpot): string | null {
    const id = this.held();
    if (id) this.put(id, 'ground', where);
    return id;
  }

  /** The ids in a place. */
  inPlace(place: string): string[] {
    return TOOL_IDS.filter((id) => this.at[id].place === place);
  }

  /** The tools to hand: at the bench the box, the board and your hands; out in the field only the box you carried and your hands. */
  toHand(atBench: boolean): Set<string> {
    return new Set(TOOL_IDS.filter((id) => {
      const p = this.at[id].place;
      return p === 'box' || p === 'held' || (atBench && p === 'board');
    }));
  }

  /**
   * The first slot of `slots` that nothing to hand fills, with the tool you'd go and get for it (one that fills it, the box's first), or
   * null when every slot is filled. Fixtures need nothing.
   */
  missing(slots: string[], atBench: boolean): MissingTool | null {
    const hand = this.toHand(atBench);
    for (const slot of slots) {
      const ids = toolsFor(slot);
      if (!ids || ids.some((id) => hand.has(id))) continue;
      return { slot, id: ids[0], place: this.at[ids[0]].place };
    }
    return null;
  }

  /** Why a job can't be done for want of a tool, in a sentence, or null. */
  whyNot(slots: string[], atBench: boolean): string | null {
    const m = this.missing(slots, atBench);
    return m ? missingText(m, atBench) : null;
  }

  /** One step: Jess gives back what she has kept long enough. Returns the ids she leaves on the bench. */
  update(dt: number): string[] {
    this.clock += dt;
    const back: string[] = [];
    for (const id of TOOL_IDS) {
      const a = this.at[id];
      if (a.place === 'jess' && a.until !== undefined && this.clock > a.until) back.push(id);
    }
    return back;
  }

  // Jess borrowing a tool off the board: an offer for the chooser ------------------------------------------------------

  /** What could be borrowed: a tool on its outline, and with `boxOnBoard` (the toolbox on the bench, #2188) one of the box's hung by it. */
  borrowable(boxOnBoard = false): string[] {
    return TOOL_IDS.filter((id) => this.at[id].place === 'board' || (boxOnBoard && this.at[id].place === 'box' && TOOL_BY_ID[id].home === 'box'));
  }

  /** Borrowing, as offers: [{ key: 'borrowTool', girl, tool, weight }]. `ctx.girls` [{ id, free, weight, distance }] (to the board). */
  offers(ctx: { girls: BorrowGirl[], pick: () => number }, boxOnBoard = false): BorrowOffer[] {
    if (this.clock < this.p.borrowAfter || this.clock < this.borrowFrom) return [];
    const on = this.borrowable(boxOnBoard);
    if (!on.length) return [];
    const out: BorrowOffer[] = [];
    for (const g of ctx.girls) {
      if (!g.free || !(g.weight > 0) || g.distance > this.p.borrowRange) continue;
      const tool = on[Math.floor(ctx.pick() * on.length) % on.length];
      out.push({ key: 'borrowTool', girl: g.id, tool, weight: g.weight });
    }
    return out;
  }

  /** She chose to: { type: 'borrow', girl, tool }; the game walks her to the board and calls `borrowed`. */
  take(offer: { girl: string, tool: string }): { type: 'borrow', girl: string, tool: string } {
    this.borrowFrom = this.clock + this.p.borrowCooldown;
    return { type: 'borrow', girl: offer.girl, tool: offer.tool };
  }

  /** She has it off the board, until she gives in. False if it had gone from the board meanwhile. */
  borrowed(id: string, girl = 'jess', boxOnBoard = false): boolean {
    if (!this.borrowable(boxOnBoard).includes(id)) return false;
    this.at[id] = { place: 'jess', girl, until: this.clock + this.p.keepFor };
    return true;
  }

  /** What she is keeping. */
  keeping(girl = 'jess'): string[] {
    return TOOL_IDS.filter((id) => this.at[id].place === 'jess' && (this.at[id].girl ?? 'jess') === girl);
  }

  /** You asked for it: it goes into your hands if they're free, else at your feet (`where`). True if she had it. */
  askFor(id: string, where?: ToolSpot): boolean {
    if (this.at[id]?.place !== 'jess') return false;
    if (this.held()) this.put(id, 'ground', where);
    else this.at[id] = { place: 'held' };
    return true;
  }

  // The farm save --------------------------------------------------------------------------------------------------

  /** Every tool's place; one in your hands is kept as lying at `feet`, one Jess has as left on the bench (`bench`, or `bench(id)` for a spot each). */
  toJSON(feet: ToolSpot | null = null, bench: ToolSpot | ((id: string) => ToolSpot) | null = null): { tools: Record<string, ToolAt> } {
    const tools: Record<string, ToolAt> = {};
    for (const id of TOOL_IDS) {
      const a = this.at[id];
      if (a.place === 'held' && feet) tools[id] = { place: 'ground', x: feet.x, y: feet.y ?? null, z: feet.z, yaw: feet.yaw ?? 0 };
      else if (a.place === 'jess' && bench) {
        const b = typeof bench === 'function' ? bench(id) : bench;
        tools[id] = { place: 'ground', x: b.x, y: b.y ?? null, z: b.z, yaw: b.yaw ?? 0 };
      }
      else if (a.place === 'held' || a.place === 'jess') tools[id] = { place: TOOL_BY_ID[id].home };
      else tools[id] = { ...a };
    }
    return { tools };
  }

  /** Back from a save: an unknown tool or place is dropped and that tool starts at home, so an old save or a hand-edited one loads. */
  restore(data: unknown): void {
    this.home();
    for (const [id, a] of Object.entries<unknown>(Object(prop(data, 'tools') ?? {}))) {
      const place = prop(a, 'place');
      if (!TOOL_BY_ID[id] || (place !== 'box' && place !== 'board' && place !== 'ground')) continue;
      if (place === 'ground') {
        const [x, y, z, yaw] = [prop(a, 'x'), prop(a, 'y'), prop(a, 'z'), prop(a, 'yaw')];
        if (num(x) && num(z)) this.at[id] = { place: 'ground', x, y: num(y) ? y : null, z, yaw: num(yaw) ? yaw : 0 };
      } else this.at[id] = { place };
    }
  }

  describe(): string {
    const words = (id: string): string => placeText(this.at[id]);
    return TOOLS.map((t) => `${t.name}: ${words(t.id)}`).join('; ');
  }
}

/** How the debug tools and the panel say where a tool is. */
export function placeText(a: { place: string } | null | undefined): string {
  if (!a) return 'nowhere';
  if (a.place === 'box') return 'in the toolbox';
  if (a.place === 'board') return 'on its outline';
  if (a.place === 'held') return 'in your hands';
  if (a.place === 'jess') return 'Jess has it';
  return 'left lying';
}

/** Why a job waits for a tool: which one, and where it is. */
export function missingText(m: MissingTool, atBench: boolean): string {
  const name = TOOL_BY_ID[m.id].name;
  const fill = toolsFor(m.slot);
  if (!fill) throw new TypeError(`the slot ${m.slot} is a fixture, not one of the kit's`); // missing() names only the kit's slots
  const slotName = fill.length > 1 ? `a ${m.slot}` : `the ${name}`;
  const where = m.place === 'board' ? 'on the board over the bench' : m.place === 'jess' ? 'Jess has it' : m.place === 'ground' ? 'it was left lying somewhere' : m.place === 'box' ? 'in the toolbox' : '';
  const lead = atBench ? `This wants ${slotName}, and there's none to hand` : `This wants ${slotName}, and it isn't in the toolbox`;
  return `${lead}: ${where}`.replace(/: $/, '');
}
