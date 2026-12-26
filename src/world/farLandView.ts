// The far landscape's meshes (#708, farLand.js): the ring of ground with its painted texture, the road and the river running on, and the far farms.
// Three draw calls for the ground and its roads and river, one for the farms and the trees along the river.

import * as THREE from 'three';
import { FAR_PARAMS, farRects, outsideBy, createFarHeight, farRingData, farFieldPlan, farClusters, farDashes, farRoadAt, farRoadHedges, smoothPath, densify, ribbon, bankTrees, FAR_ROADS, FAR_RIVER, FAR_ROAD_START, WATER } from './farLand.ts';
import { buildFarVersion } from './farVersion.ts';
import { farHedgeTriangles } from './hedgeFar.ts';
import { context2d } from '../core/pageElement.ts';

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** What the far land reads of the layout: the skirt's margin, the land's lie and the neighbour's land. */
export interface FarLandLayout { outerMargin: number; landform: Parameters<typeof createFarHeight>[0]['landform']; neighbourLand?: unknown }

const css = ([r, g, b]: number[]) => `rgb(${Math.round(255 * r ** (1 / 2.2))},${Math.round(255 * g ** (1 / 2.2))},${Math.round(255 * b ** (1 / 2.2))})`;

/** Paints the plan (farFieldPlan) onto a canvas covering `outer`: fields, the hedges between them and the trees along them. */
export function paintFarGround(canvas: HTMLCanvasElement, plan: ReturnType<typeof farFieldPlan>, outer: Rect, fill: number[]): void {
  const ctx = context2d(canvas, 'the far land');
  const sx = canvas.width / (outer.maxX - outer.minX);
  const sz = canvas.height / (outer.maxZ - outer.minZ);
  const px = (x: number) => (x - outer.minX) * sx;
  const pz = (z: number) => (z - outer.minZ) * sz;
  ctx.fillStyle = css(fill);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const f of plan.fields) {
    ctx.fillStyle = css(f.color);
    ctx.beginPath();
    f.corners.forEach(([x, z], k) => (k ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z))));
    ctx.closePath();
    ctx.fill();
    // A field is not one tone: a lighter and a darker patch in it.
    const [x0, z0] = f.corners[0];
    const [x2, z2] = f.corners[2];
    ctx.fillStyle = `rgba(255,255,230,${f.wood ? 0.04 : 0.07})`;
    ctx.fillRect(px(x0 + (x2 - x0) * 0.15), pz(z0 + (z2 - z0) * 0.2), (x2 - x0) * 0.4 * sx, (z2 - z0) * 0.35 * sz);
    ctx.fillStyle = 'rgba(20,30,10,0.07)';
    ctx.fillRect(px(x0 + (x2 - x0) * 0.5), pz(z0 + (z2 - z0) * 0.5), (x2 - x0) * 0.4 * sx, (z2 - z0) * 0.4 * sz);
  }
  // Hedge lines wider than they are, so they still read from a long way off (the mipmaps soften them with distance).
  ctx.lineCap = 'round';
  for (const wall of [false, true]) {
    ctx.strokeStyle = wall ? 'rgba(170,166,150,0.55)' : 'rgba(26,38,18,0.85)';
    ctx.lineWidth = Math.max(1.4, (wall ? 3 : 6) * sx);
    ctx.beginPath();
    for (const h of plan.hedges) {
      if (h.wall !== wall) continue;
      ctx.moveTo(px(h.a[0]), pz(h.a[1]));
      ctx.lineTo(px(h.b[0]), pz(h.b[1]));
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,50,24,0.85)';
  ctx.beginPath();
  for (const [x, z, r] of plan.trees) {
    ctx.moveTo(px(x) + r * sx, pz(z));
    ctx.arc(px(x), pz(z), Math.max(1, r * sx), 0, 6.283);
  }
  ctx.fill();
}

const NEAR = 900; // m from the skirt the finer-painted part of the ring reaches
const solid = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...extra });

const geometryOf = ({ positions, index, colors }: { positions: number[], index: number[], colors?: number[] }, uvs: number[] | null = null) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors?.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

/**
 * The far landscape for the new farm, a group to add to the scene: the ring of ground out to `reach` m from the skirt's edge (terrain.ts's outer
 * ring, `layout.outerMargin` m beyond the ground), its roads and river, and its farms. `heights.heightAt` is the ground's own, which the ring meets.
 */
export function createFarLand({ layout, bounds, heights, renderer }: {
  layout: FarLandLayout, bounds: Rect, heights: { heightAt(x: number, z: number): number }, renderer?: THREE.WebGLRenderer | null,
}): THREE.Group {
  const { inner, outer } = farRects(bounds, layout.outerMargin);
  const heightAt = createFarHeight({ landform: layout.landform, groundAt: heights.heightAt, inner });
  const group = new THREE.Group();
  group.name = 'farLand';

  // The ground in two meshes that meet along a shared edge, each with a painted texture of its own: the near one (out to `NEAR` m from the skirt) at about
  // 2.4 m a texel, the far one over the whole at about 4.5, so what is near is not made of blocks.
  const plan = farFieldPlan({ outer, inner, heightAt, land: layout.neighbourLand });
  const reach = NEAR + FAR_PARAMS.maxStep;
  const nearRect = { minX: inner.minX - reach, maxX: inner.maxX + reach, minZ: inner.minZ - reach, maxZ: inner.maxZ + reach };
  const part = (name: string, rect: Rect, select: (x: number, z: number) => boolean) => {
    const data = farRingData({ inner, outer, heightAt, uvRect: rect, select });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FAR_PARAMS.texture;
    paintFarGround(canvas, plan, rect, [0.37, 0.49, 0.23]);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
    const mesh = new THREE.Mesh(geometryOf(data, data.uvs), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
    mesh.name = name;
    mesh.userData.size = canvas.width;
    group.add(mesh);
  };
  part('farGroundNear', nearRect, (x: number, z: number) => outsideBy(inner, x, z) < NEAR);
  part('farGroundFar', outer, (x: number, z: number) => outsideBy(inner, x, z) >= NEAR);

  // The road on south and the A-road either way, and the river with its trees, laid just over the ground.
  // 40 m between points, and 8 m (4 for a road) where the skirt's own 4 m cells are, so a ribbon does not dip into a bump in them.
  const path = (points: number[][], step = 8) => densify(smoothPath(points, 40), step, (x: number, z: number) => outsideBy(inner, x, z) < 60);
  const flat = (shape: Parameters<typeof geometryOf>[0], offset: number, look: THREE.MeshStandardMaterialParameters, uvs: number[] | null = null) => {
    const m = new THREE.Mesh(geometryOf(shape, uvs), solid(0xffffff, { polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset, ...look }));
    m.receiveShadow = false;
    return m;
  };
  // Each starts as wide, as low and as dark as the drawn road ends, so nobody sees the one stop and the other begin (#1539).
  for (const r of FAR_ROADS) {
    const way = path(r.points, 4);
    const road = ribbon(way, r.halfWidth, heightAt, 0.4, (d) => farRoadAt(r, d));
    const dashes = farDashes(r, way, heightAt);
    const base = road.positions.length / 3;
    const m = flat({
      positions: [...road.positions, ...dashes.positions], colors: [...road.colors, ...dashes.colors], index: [...road.index, ...dashes.index.map((v) => v + base)],
    }, -2, { vertexColors: true }, [...road.uvs, ...dashes.uvs]);
    m.name = `far-${r.id}`;
    group.add(m);
  }
  const riverPath = path(FAR_RIVER.points);
  const river = flat(ribbon(riverPath, FAR_RIVER.halfWidth, heightAt, 0.35), -3, { color: new THREE.Color(WATER[0], WATER[1], WATER[2]) });
  river.name = 'far-river';
  group.add(river);

  // Farms, the trees along the river, as far-only shapes in one mesh (farVersion.ts).
  const roadPaths = FAR_ROADS.map((r) => path(r.points));
  const nearPath = (x: number, z: number, r: number) => [...roadPaths, riverPath].some((p) => p.some(([px, pz]) => Math.hypot(px - x, pz - z) < r));
  const farms = farClusters({ inner, outer, heightAt, keepClear: (x: number, z: number) => nearPath(x, z, 140) });
  const trees = bankTrees(riverPath).map(([x, z, half, height]) => ({ x, z, hx: half, hz: half, y: heightAt(x, z), height, color: 0x3b5a36 }));
  // The A-road's hedges run on beside it, in the same mesh (#1539).
  const strips = farHedgeTriangles(FAR_ROADS.flatMap((r) => farRoadHedges(r, heightAt)));
  const shapes = { strips, buildings: farms.shapes.buildings, walls: [...farms.shapes.walls, ...trees] };
  const built = buildFarVersion('farFarms', shapes);
  built.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = false;
  });
  group.add(built);
  group.userData.hedgeVertices = strips.positions.length / 3; // the last of the farms' mesh
  group.userData.farms = farms.sites;
  group.userData.heightAt = heightAt;
  group.userData.rects = { inner, outer };
  return group;
}

/** Gives the hedges running on beside the A-road the leaves' colour of the season, as the hedges they carry on have (`leafTint`, hedgeFar.ts). `farLand` is `createFarLand`'s group. */
export function tintFarHedges(farLand: THREE.Object3D | undefined, tint: number[]): void {
  const count = farLand?.userData.hedgeVertices;
  const mesh = farLand?.getObjectByName('farFarmsMesh');
  if (!count || !(mesh instanceof THREE.Mesh)) return;
  const color = mesh.geometry.getAttribute('color');
  for (let i = color.count - count; i < color.count; i++) color.setXYZ(i, color.getX(i) * tint[0], color.getY(i) * tint[1], color.getZ(i) * tint[2]);
  color.needsUpdate = true;
}

/**
 * Lays a drawn road's own tarmac on the far road `id` that carries it on (#1539), for one you stand close to the join of: its colours become what the texture is
 * lightened by, nothing at the join, so the grain and the wheel tracks run on and pale with distance.
 */
export function layTarmacOn(farLand: THREE.Object3D | undefined, id: string, texture: THREE.Texture): void {
  const mesh = farLand?.getObjectByName(`far-${id}`);
  if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial) || mesh.material.map) return;
  mesh.material.map = texture;
  const [r, g, b] = FAR_ROAD_START.tone;
  const color = mesh.geometry.getAttribute('color');
  for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) / r, color.getY(i) / g, color.getZ(i) / b);
  color.needsUpdate = true;
}
