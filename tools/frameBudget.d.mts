// What src reads of the frame budget (tools/frameBudget.mjs), the page's frame report: with no JavaScript checked in src since #1891, the
// compiler reads these declarations for the tool's file rather than the file itself. Kept to what the frame report imports.

/** The farm the budget is measured on, as URL settings. */
export const BUDGET_FARM: string;

/** Where a far view stands and the way it looks. */
export interface ViewSpot { from: string; yaw: number }

/** What `measureInPage` is given for the budget's own run. */
export const MEASURE_ARGS: {
  spots: string[];
  headings: number[];
  frames: number;
  viewHeight: number;
  movers: boolean;
  views: Record<string, ViewSpot>;
  viewDistances: number[];
};

/** What one spot cost: its draw calls and triangles, and with a dwell its timings and slowest features. */
export interface SpotCost { calls: number; triangles: number; ms?: number; worstMs?: number; p99Ms?: number; longFrames?: number; causes?: string[]; heapMb?: number }

/** Stands you at each spot in the page and counts what it draws (tools/frameBudget.mjs). */
export function measureInPage(args: {
  spots: string[];
  headings: number[];
  frames: number;
  dwell?: number;
  viewHeight?: number;
  movers?: boolean;
  views?: Record<string, ViewSpot>;
  viewDistances?: number[];
  onSpot?: ((name: string) => void) | null;
  heap?: boolean;
}): Promise<{ error: string, spots?: undefined, notes?: undefined } | { error?: undefined, notes: string[], spots: Record<string, SpotCost> }>;
