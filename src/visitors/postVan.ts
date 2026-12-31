// The post's Crag made ready for her round (#1554): the farm's own Crag whole (vehicle/vehicleBodies.ts `postCrag`), with the day's post in the back, its
// dials drawn, and its few hundred meshes merged once for good, as nobody will ever take it to bits. Then what moves on it in play: the body shaking on its
// springs as the engine runs, over wheels that stand still, and the handbrake. All of it is made with the traffic's stock behind the start card
// (trafficView.ts), and its copies share its geometry, so a call builds nothing.

import * as THREE from 'three';
import { part } from '../vehicle/part.ts';
import { HANDBRAKE_OFF, HANDBRAKE_ON } from '../vehicle/cabModel.ts';
import { isSmallPart } from '../world/farDetail.ts';
import { mergeByMaterial, mergeCandidate, mergeShadows, shadowMergeable, shadowOnly, type MergeItem, type SingleMesh } from '../world/staticMerge.ts';
import { LOAD_X } from '../world/postRound.ts';
import { DEF_LOAD_SPOTS } from '../vehicle/cragBody.ts';
import { PARCEL, parcelModel, type ParcelSize } from './postieView.ts';

/** The parcel for the farm on the load, by its node's name: hidden once she has it (postieView.ts). */
export const LOAD_PARCEL = 'postParcel';

/** What else is in the back, for the rest of her round: each box's size, and its middle from the first load spot, on the floor or on the one before it. */
export const ROUND_BOXES: readonly { size: ParcelSize, x: number, z: number, on: number, turn: number }[] = [
  { size: { w: 0.38, h: 0.22, d: 0.33 }, x: -0.065, z: 0.03, on: 0, turn: 0 },
  { size: { w: 0.27, h: 0.15, d: 0.2 }, x: -0.085, z: 0.05, on: 0.22, turn: 0.14 },
];
const SHADOW = 'postShadow'; // the name of a mesh that only casts a shadow, hidden from the camera
const PARCEL_Z = 0.027; // m ahead of its spot: clear of the handle inside the back door, and of the bench's back

/** Stands the day's post on the Crag's own load spots: the parcel she takes on her side of it, and two boxes that stay. */
export function loadPost(model: THREE.Object3D): void {
  const [far, near] = ['bedCargo0', 'bedCargo1'].map((n) => {
    const spot = model.getObjectByName(n);
    if (!spot) throw new TypeError(`the post's Crag has no ${n}`);
    return spot;
  });
  for (const b of ROUND_BOXES) {
    const box = parcelModel(b.size);
    box.name = 'postBox';
    box.position.set(b.x, b.on + b.size.h / 2, b.z);
    box.rotation.y = b.turn;
    far.add(box);
  }
  const parcel = parcelModel();
  parcel.name = LOAD_PARCEL;
  parcel.position.set(LOAD_X - DEF_LOAD_SPOTS[1].x, PARCEL.h / 2, PARCEL_Z);
  near.add(parcel);
}

/** The dials as they are with the engine running and the Crag stood: nothing drives this one, so they are drawn once. */
function drawDials(model: THREE.Object3D): void {
  const dash: unknown = model.userData.dash;
  if (typeof dash !== 'object' || dash === null || !('update' in dash) || typeof dash.update !== 'function') return;
  dash.update({ ignition: true, running: true, keyOn: true, neutral: true, rpm: 800, speedMph: 0, tripMiles: 31.6, odoMiles: 148212, hours: 0, fuelLevel: 0.6, reserveLevel: 0.1, gauge: null });
  delete model.userData.dash;
}

/** A merged geometry with its arrays cut to what is drawn of it: they are made with room to spare, for merges that are written again. */
function cutToSize(g: THREE.BufferGeometry): void {
  for (const [name, a] of Object.entries(g.attributes)) {
    if (!(a instanceof THREE.BufferAttribute)) continue;
    const used = a.updateRanges[0]?.count ?? a.array.length;
    g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(0, used), a.itemSize, a.normalized));
  }
  if (g.index) g.setIndex(new THREE.BufferAttribute(g.index.array.slice(0, g.drawRange.count), 1));
  g.userData = {};
}

/**
 * Merges what is drawn under `host` by material, once for good, but for what is under one of `apart`, and draws its shadow as one mesh. What the far detail
 * leaves out from across the farm (the bolts, the inside's trim) is merged by itself, so it still is.
 */
function mergeForGood(host: THREE.Object3D, apart: ReadonlySet<THREE.Object3D>): void {
  host.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(host.matrixWorld).invert();
  const [near, off]: MergeItem[][] = [[], []];
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible || (o !== host && apart.has(o))) return;
    for (const c of o.children) walk(c);
    if (!mergeCandidate(o) || !o.material.visible || o.children.length) return;
    const small = isSmallPart(o);
    if (small) o.castShadow = false; // as the far detail has it on every vehicle
    (small || o.userData.farOff ? off : near).push({ mesh: o, matrix: new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld) });
  };
  walk(host);
  const shadows = mergeShadows([...near, ...off].filter((i) => shadowMergeable(i.mesh)));
  for (const m of shadows.casters) m.castShadow = false;
  const made: SingleMesh[] = [];
  const merged = (list: readonly MergeItem[]): SingleMesh[] => {
    const { proxies, merged: gone } = mergeByMaterial(list);
    for (const m of gone) m.removeFromParent();
    made.push(...proxies);
    return proxies;
  };
  merged(near);
  const farOff = merged(off);
  for (const p of [...made, ...shadows.proxies]) {
    cutToSize(p.geometry);
    const shadow = shadows.proxies.includes(p);
    p.userData = shadow ? { shadowProxy: true } : farOff.includes(p) ? { farOff: true } : {}; // the renderer's walk keeps a hidden mesh only by that mark (world/standStill.ts)
    if (shadow) p.name = SHADOW;
    host.add(p);
  }
}

/** Takes out the unnamed groups that merging has left with nothing in them. */
function pruneEmpty(o: THREE.Object3D): void {
  for (const c of [...o.children]) {
    pruneEmpty(c);
    if (!c.children.length && !c.name && (c.type === 'Group' || c.type === 'Object3D')) c.removeFromParent();
  }
}

const MOVES = ['doorRight', 'backDoor', 'parkBrakeLever', LOAD_PARCEL];

/** Makes a `postCrag` ready for the stock: loaded, its dials drawn, and merged but for what moves. */
export function readyPostVan(model: THREE.Object3D): void {
  loadPost(model);
  drawDials(model);
  const body = model.getObjectByName('body');
  if (!body) throw new TypeError('the post\'s Crag has no body');
  const apart = new Set(MOVES.map((n) => {
    const o = model.getObjectByName(n);
    if (!o) throw new TypeError(`the post's Crag has no ${n}`);
    return o;
  }));
  for (const host of [body, ...apart]) mergeForGood(host, apart);
  pruneEmpty(body);
  body.userData.apart = true; // the far detail's own merge leaves it be: it is done, and it shakes
}

/** Has the van's shadow drawn while it is out on the farm (`on`), and not while it waits in the stock. */
export function castVan(model: THREE.Object3D, on: boolean): void {
  for (const p of model.getObjectsByProperty('name', SHADOW)) {
    if (on) shadowOnly.add(p);
    else shadowOnly.delete(p);
  }
}

/** How far the body is off its rest on its springs (vibration/vibrationModel.ts). */
export interface BodyShake { heave: number; pitch: number; roll: number }

/** The van this frame: its body shaken on its springs, as the farm's own is (vehicle/quad.ts), over wheels that don't move, and its handbrake pulled on or let off. */
export function poseVan(model: THREE.Object3D, shake: BodyShake | null, parked: boolean): void {
  const body = part(model, 'body');
  if (body) {
    body.position.y = shake?.heave ?? 0;
    body.rotation.set(shake?.pitch ?? 0, 0, shake?.roll ?? 0);
  }
  const lever = part(model, 'parkBrakeLever');
  if (lever) lever.rotation.x += ((parked ? HANDBRAKE_ON : HANDBRAKE_OFF) - lever.rotation.x) * 0.3; // eased, as cabModel.ts has it
}
