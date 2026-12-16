// The kit's tools' shapes (#517), pure: what the board, the toolbox's trays and your hands need to know of each tool without building it
// (items/toolModels.ts builds them). Every tool stands in its own frame with its handle's end at the origin and its working end up +y.

/** A tool's shape (see TOOL_SHAPES). */
export interface ToolShape {
  len: number;
  hang: number;
  thick: number;
  flip?: boolean;
  pegs?: [number, number][];
  grip: [number, number];
  show: number;
  outline: number[][];
}

/**
 * Each tool's shape for the board and your hands: its length up +y, the height its hook takes it by (`hang`), how it lies in a tray
 * (`thick`: half its depth lying flat), the stretch of it your hand closes on (`grip`, from and to) and the point of it you see held up
 * (`show`), and its outline as flat pieces in its own xy plane (rects `[x, y, w, h, turn]`, turned anticlockwise as the model turns, and circles `[x, y, r]`), painted round on the
 * board. A tool hung tip down (`flip`, turned half round in its plane) rests on a pair of `pegs` either side of its shaft, given as
 * points on the board from where its handle's end hangs; the rest hang on one hook at their `hang` height.
 */
export const TOOL_SHAPES: Record<string, ToolShape> = {
  plugSpanner: { len: 0.135, hang: 0.126, thick: 0.013, grip: [0, 0.03], show: 0.12, outline: [[0, 0.065, 0.024, 0.13], [0, 0.012, 0.12, 0.01]] },
  spanner10: { len: 0.14, hang: 0.017, thick: 0.004, grip: [0, 0.05], show: 0.13, outline: [[0, 0.07, 0.016, 0.12], [0, 0.017, 0.034], [0, 0.123, 0.017]] },
  spanner13: { len: 0.17, hang: 0.02, thick: 0.004, grip: [0, 0.06], show: 0.16, outline: [[0, 0.085, 0.019, 0.15], [0, 0.02, 0.04], [0, 0.15, 0.02]] },
  feelerGauge: { len: 0.085, hang: -0.006, thick: 0.0084, grip: [-0.015, 0.012], show: 0.08, outline: [[0, 0.045, 0.04, 0.08]] },
  pliers: { len: 0.19, hang: 0.137, thick: 0.0097, grip: [0, 0.11], show: 0.18, outline: [[0, 0.07, 0.034, 0.14], [0, 0.165, 0.018, 0.055]] },
  tyreGauge: { len: 0.13, hang: 0.085, thick: 0.03, grip: [0, 0.035], show: 0.1, outline: [[0, 0.1, 0.031], [0, 0.04, 0.012, 0.08]] },
  flatScrewdriver: { len: 0.215, hang: 0.104, thick: 0.014, grip: [0, 0.105], show: 0.21, outline: [[0, 0.05, 0.03, 0.1], [0, 0.16, 0.008, 0.11]] },
  wireBrush: { len: 0.2, hang: 0.03, thick: 0.014, grip: [0, 0.1], show: 0.18, outline: [[0, 0.1, 0.024, 0.2], [0, 0.15, 0.03, 0.09]] },
  tyreLevers: { len: 0.24, hang: 0.17, thick: 0.007, flip: true, pegs: [[-0.012, -0.0095], [0.012, -0.0095]], grip: [0, 0.09], show: 0.23, outline: [[0, 0.12, 0.05, 0.24]] },
  footPump: { len: 0.2, hang: 0.121, thick: 0.045, grip: [0, 0.03], show: 0.17, outline: [[-0.03, 0.1, 0.02, 0.2], [0.012, 0.1, 0.03, 0.18, -0.38]] },
  socketSet: { len: 0.24, hang: 0.215, thick: 0.03, grip: [0.2, 0.23], show: 0.05, outline: [[0, 0.105, 0.3, 0.17], [0, 0.215, 0.12, 0.03]] },
  crossScrewdriver: { len: 0.215, hang: 0.104, thick: 0.014, flip: true, pegs: [[-0.0065, -0.1125], [0.0065, -0.1125]], grip: [0, 0.105], show: 0.21, outline: [[0, 0.05, 0.03, 0.1], [0, 0.16, 0.008, 0.11]] },
  hammer: { len: 0.32, hang: 0.28, thick: 0.014, grip: [0, 0.2], show: 0.3, outline: [[0, 0.15, 0.03, 0.3], [-0.01, 0.305, 0.12, 0.04]] },
  pointsFile: { len: 0.15, hang: 0.055, thick: 0.007, flip: true, pegs: [[-0.0065, -0.0625], [0.0065, -0.0625]], grip: [0, 0.06], show: 0.14, outline: [[0, 0.03, 0.016, 0.06], [0, 0.105, 0.009, 0.09]] },
};

