// The plain data her clothes are made of (garmentMesh.js), as the garments typed so far read it. Types only: garmentMesh.js keeps the
// code, and these move into it when it is converted.

/** A point or a direction, [x, y, z]. */
export type V3 = number[];

/** A point of her body or a garment: where it is stood (`rest`) and in the bind pose (`bind`), its skinning and its normal. */
export interface GarmentVert {
  rest: V3;
  bind?: V3;
  normal?: V3;
  weights: number[][]; // [bone index, weight] pairs, at most 4
  skin: number[]; // the affine map from bind to rest, 3x4 by rows
  edge?: string;
  apart?: boolean;
}

/** A mesh of them: triangles as three indices into `verts`. */
export interface GarmentMesh { verts: GarmentVert[], tris: number[][] }

/** Her body, as the garments are fitted to it. */
export interface BodyData {
  verts: GarmentVert[];
  index: ArrayLike<number>;
  bones: Record<string, V3> & { Neck: V3 };
  boneNames: string[];
  paint(i: number): string | undefined;
  middle?: (y: number) => number;
}
