// Where the look bench's camera stands for its shots (#2155): four sides and a close-up of the main face, framed as tools/shot.mjs frames a piece
// in the game, so a round on the bench and the last shot in place are judged from the same places. Pure: the boxes come from bench.ts.

/** A point, as [x, y, z]. */
export type Vec3 = [number, number, number];

/** One mesh's world box and how many triangles it draws. */
export interface MeshBox { min: Vec3; max: Vec3; centre: Vec3; tris: number }

/** A shot: its label (the file's name), where the camera stands and what it looks at. */
export interface BenchView { label: string; eye: Vec3; look: Vec3 }

/** The four sides a piece can face. */
const FACES = [
  { side: '+x', axis: 0, dir: 1 },
  { side: '-x', axis: 0, dir: -1 },
  { side: '+z', axis: 2, dir: 1 },
  { side: '-z', axis: 2, dir: -1 },
] as const;

const vec = (f: (i: 0 | 1 | 2) => number): Vec3 => [f(0), f(1), f(2)];

/**
 * The five shots of a piece whose meshes have `boxes`, for a camera of `fov` degrees tall on a view `aspect` wide to its height: north, east,
 * south and west from far enough back that the whole piece fits, from a little above its middle, then `closeup-<side>` square on to the main
 * face (the side with the largest area, sides within a tenth of it chosen between by the triangles in their outer quarter), filling the frame.
 */
export function benchViews(boxes: readonly MeshBox[], fov = 50, aspect = 1100 / 700): BenchView[] {
  if (!boxes.length) throw new Error('the piece has no meshes to frame');
  const min = vec((i) => Math.min(...boxes.map((b) => b.min[i])));
  const max = vec((i) => Math.max(...boxes.map((b) => b.max[i])));
  const centre = vec((i) => (min[i] + max[i]) / 2);
  const extent = vec((i) => max[i] - min[i]);
  const [cx, cy, cz] = centre;
  const tanHalf = Math.tan((fov / 2) * (Math.PI / 180));
  const reach = Math.max(extent[0], extent[2], extent[1] * 1.5); // the width the view must hold; a tall thing is judged by its height
  const back = Math.max(3, (reach / 2 / tanHalf) * 0.85 + Math.max(extent[0], extent[2]) / 2);
  const height = Math.min(cy + extent[1] * 0.25 + 0.6, max[1] + 2);
  const sides: Array<[string, number, number]> = [['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0]];
  const views: BenchView[] = sides.map(([label, dx, dz]) => ({ label, eye: [cx + dx * back, height, cz + dz * back], look: centre }));

  const faces = FACES.map((f) => {
    const cut = f.dir > 0 ? max[f.axis] - extent[f.axis] / 4 : min[f.axis] + extent[f.axis] / 4;
    const tris = boxes.filter((b) => (f.dir > 0 ? b.centre[f.axis] >= cut : b.centre[f.axis] <= cut)).reduce((s, b) => s + b.tris, 0);
    const width = f.axis === 0 ? extent[2] : extent[0];
    return { ...f, tris, width, height: extent[1], depth: extent[f.axis], area: width * extent[1] };
  });
  const largest = Math.max(...faces.map((f) => f.area));
  faces.sort((a, b) => (a.area >= largest * 0.9 && b.area >= largest * 0.9 ? b.tris - a.tris : b.area - a.area));
  const f = faces[0];
  const fit = Math.max(f.height / 2 / tanHalf, f.width / 2 / (tanHalf * aspect)) * 1.15;
  const away = f.depth / 2 + fit;
  views.push({ label: `closeup-${f.side}`, eye: [cx + (f.axis === 0 ? f.dir * away : 0), cy, cz + (f.axis === 2 ? f.dir * away : 0)], look: centre });
  return views;
}
