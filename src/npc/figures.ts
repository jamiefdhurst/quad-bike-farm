// The girls' figures by name (#2302): ordinary ones by default, and three fuller settings the console's `figure` command chooses between,
// kept by the farm's save. Each is the amounts figure.ts shapes her by (bust, waist and hips; 1 is `BUST_SHAPE`'s own bust). Both girls
// are grown women (characters.ts) and dressed the same whichever is on. Pure.

/** What a figure sets of her params. */
export interface FigureShape { bust: number, waist: number, hips: number }

/** The settings, smallest first. */
export const FIGURE_NAMES = ['natural', 'medium', 'large', 'huge'] as const;
export type FigureName = (typeof FIGURE_NAMES)[number];

/** What a farm has until the command says otherwise, and what a save from before the setting loads with. */
export const DEFAULT_FIGURE: FigureName = 'natural';

export const FIGURES = {
  amy: {
    natural: { bust: 0.4, waist: 0.87, hips: 0.91 },
    medium: { bust: 0.75, waist: 0.88, hips: 0.92 },
    large: { bust: 1.0, waist: 0.9, hips: 0.95 }, // as she was until #2302
    huge: { bust: 1.35, waist: 0.95, hips: 1.0 },
  },
  jess: {
    natural: { bust: 0.55, waist: 1.0, hips: 1.15 },
    medium: { bust: 0.95, waist: 1.1, hips: 1.2 },
    large: { bust: 1.5, waist: 1.25, hips: 1.3 }, // as she was until #2302 (#1636)
    huge: { bust: 1.8, waist: 1.28, hips: 1.4 }, // a waist of 1.35 leaves her tops nothing to be cut from (bustPatch.ts)
  },
} satisfies Record<string, Record<FigureName, FigureShape>>;

const SHAPES: Record<string, Record<FigureName, FigureShape>> = FIGURES;

/** Whether a word names a figure. */
export const isFigure = (name: unknown): name is FigureName => FIGURE_NAMES.some((n) => n === name);

/** One girl's amounts at a setting. */
export function figureOf(id: string, name: FigureName): FigureShape {
  const own = Object.hasOwn(SHAPES, id) ? SHAPES[id] : null;
  if (!own) throw new RangeError(`no figures are written down for ${id}`);
  return own[name];
}

/** The figure a farm's save asks for: the default where it has none, or one this build doesn't know. */
export function figureFromSave(save: unknown): FigureName {
  const girls: unknown = typeof save === 'object' && save !== null && 'girls' in save ? save.girls : null;
  const kept: unknown = typeof girls === 'object' && girls !== null && 'figure' in girls ? girls.figure : null;
  return isFigure(kept) ? kept : DEFAULT_FIGURE;
}

/** What setFigure reads and sets of the game. */
export interface FigureGame {
  girlsFigure: FigureName;
  companions: { character: { id: string }, params: FigureShape, refreshFigure(): void }[];
}

/** Puts both girls in a figure now, their clothes fitted again to it; the farm's next save keeps it. */
export function setFigure(game: FigureGame, name: FigureName): void {
  game.girlsFigure = name;
  for (const c of game.companions) {
    Object.assign(c.params, figureOf(c.character.id, name));
    c.refreshFigure();
  }
}
