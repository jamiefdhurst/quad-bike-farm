// What the farm map shows moving (hud/mapView.ts): you, the girls, every vehicle, the trailers and the things you carry about, each where it
// is now. Out of game.ts (#1891), as the map is the only reader; it reads the game through `MarkersGame`, only what it marks.

import * as THREE from 'three';
import { CHARACTERS } from '../npc/characters.ts';
import { PREMIX_CAN_COLOURS, DIESEL_CAN_COLOURS } from '../items/jerryCan.ts';
import { needs } from '../core/needs.ts';
import type { MapMarker } from './mapView.ts';

/** Something on the map, by its model. */
interface Modelled { model: THREE.Object3D }

/** The game, as the map's markers read it. */
export interface MarkersGame {
  camera: THREE.Camera;
  companions: { root: THREE.Object3D, stranded: unknown }[];
  units: { id: string, model: string, quad: { position: { x: number, z: number }, yaw: number }, barnFind?: { tarpOff: boolean } | null,
    spec: { bodyColor?: number, name: string } }[];
  trailer: Modelled; tipTrailer: Modelled; sprayer: Modelled; harrows: Modelled;
  petrolCan: Modelled; premixCan: Modelled; dieselCan: Modelled; toolbox: Modelled; leads: Modelled;
  oilBottle: Modelled; coolantBottle: Modelled; antiGelBottle: Modelled; plugAdditive: Modelled; feedBucket: Modelled;
  brushwood: (Modelled & { used: boolean })[];
  woodPieces?: (Modelled & { onGround: boolean, kind: string })[] | null;
  batteries: Map<string, Modelled & { out: boolean, name: string }>;
}

/** A thing, its colour and its name. */
type Marked = [Modelled, string, string];

// Where each thing is found, reused each time the map is drawn rather than made afresh.
const v = new THREE.Vector3();
const d = new THREE.Vector3();
const BIG = new Set(['hartley', 'yak', 'tor', 'crag']);

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Everything the map marks, where it is now. */
export function mapMarkers(g: MarkersGame): MapMarker[] {
  const at = (obj: THREE.Object3D): THREE.Vector3 => obj.getWorldPosition(v);
  const yawOf = (obj: THREE.Object3D): number => (obj.getWorldDirection(d), Math.atan2(d.x, d.z));
  const markers: MapMarker[] = [];
  g.camera.getWorldPosition(v);
  g.camera.getWorldDirection(d);
  markers.push({ kind: 'you', x: v.x, z: v.z, yaw: Math.atan2(d.x, d.z), label: 'You' });
  g.companions.forEach((c, i) => {
    const ch = CHARACTERS[i];
    at(c.root);
    markers.push({ kind: 'girl', x: v.x, z: v.z, colour: ch.mapColour, label: c.stranded ? `${ch.name} (needs help)` : ch.name, short: ch.name[0], help: !!c.stranded });
  });
  for (const u of g.units) {
    const q = u.quad;
    const hidden = u.barnFind && !u.barnFind.tarpOff;
    markers.push({
      kind: 'vehicle', x: q.position.x, z: q.position.z, yaw: q.yaw, big: BIG.has(u.model),
      colour: hidden ? '#8b8270' : hex(needs(u.spec.bodyColor, `${u.id}'s colour`)), label: hidden ? 'Under the tarp' : u.spec.name,
    });
  }
  const trailers: [Modelled, string][] = [[g.trailer, 'Bale trailer'], [g.tipTrailer, 'Tipping trailer'], [g.sprayer, 'Sprayer'], [g.harrows, 'Harrows']];
  for (const [t, label] of trailers) {
    at(t.model);
    markers.push({ kind: 'trailer', x: v.x, z: v.z, yaw: yawOf(t.model), colour: '#9a9a96', label });
  }
  const items: Marked[] = [
    [g.petrolCan, '#b8241c', 'Petrol can'],
    [g.premixCan, hex(PREMIX_CAN_COLOURS.colour), 'Pre-mix can'],
    [g.dieselCan, hex(DIESEL_CAN_COLOURS.colour), 'Diesel can'],
    [g.toolbox, '#c8452c', 'Toolbox'],
    [g.leads, '#222222', 'Jump leads'],
    [g.oilBottle, '#e8e2c8', 'Oil bottle'],
    [g.coolantBottle, '#3fb3a0', 'Coolant bottle'],
    [g.antiGelBottle, '#e8c21c', 'Diesel anti-gel'],
    [g.plugAdditive, '#c3261c', 'Plug-saver'],
    [g.feedBucket, '#c9a553', 'Feed bucket'],
    ...g.brushwood.filter((h) => !h.used).map((h): Marked => [h, '#6b4d30', 'Brushwood']),
    ...(g.woodPieces ?? []).filter((w) => w.onGround && w.kind === 'round').map((w): Marked => [w, '#7a5a3a', 'Round']),
    ...[...g.batteries.values()].filter((b) => b.out).map((b): Marked => [b, '#c2231b', b.name]),
  ];
  for (const [item, colour, label] of items) {
    at(item.model);
    markers.push({ kind: 'item', x: v.x, z: v.z, colour, label });
  }
  return markers;
}
