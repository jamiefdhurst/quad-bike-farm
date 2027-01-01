// The A-road drawn beyond its tarmac, and the junctions where the lane and the village street give way to it (#687): hedges down both sides with
// a collider along them (the neighbour's own hedge stands along the west side where her land is), hedgerow trees, the verge's plants, cat's eyes down the middle,
// and at each junction a give-way sign, a fingerpost (or the village's flag and the road's direction signs, directionSigns.ts), and a grit bin or heap, plus the bus bay with its bus stop flag.
// Where each stands is aRoadFittings.js; the road itself is drawn by props.ts with the one road mesh builder.

import * as THREE from 'three';
import { roadNetwork, type Road } from './roads.ts';
import { laneHedgeRuns } from './laneHedges.ts';
import { modelScene } from './assets.ts';
import { layHedges, laneTreesAt } from './backLaneProps.ts';
import { laneTreeSpots, FLAG_POST } from './lanePlaces.ts';
import { buildVerge } from './laneVerge.ts';
import { HedgeSwap, leafTint } from './hedgeFar.ts';
import { tintFarHedges } from './farLandView.ts';
import { matrixAt } from './hillProps.ts';
import { tiledInstances } from './tiledInstances.ts';
import { junctionSites, junctionFittings, junctionBreaks, directionSignsOf, placeFlagFaces, PLACE_FLAG_FOOT, catsEyes, layByOf, aRoadGaps } from './aRoadFittings.ts';
import * as signs from './roadSigns.ts';
import { printSigns, standSign, standFlag, joinSigns, signModel, type SignParts } from './directionSigns.ts';
import * as furniture from './roadFurniture.ts';
import { buildGritBin } from './gritBin.ts';
import { groundAbout } from './pitLitter.ts';
import { busStopFlag } from './kits/streetFurniture.ts';
import type { BuildContext } from './buildContext.ts';

export const A_ROAD_HEDGE_HEIGHT = 2.0; // m: a trimmed roadside hedge, lower than a single-track lane's
const SIGN_FOOT = 0.04; // m: a post stands this far into the ground, so nothing shows a gap on a slope

export { aRoadGaps } from './aRoadFittings.ts'; // where its hedge breaks: pure, for the farm's list of placed things (farmPlacement.js, #1187)

/** Builds the A-road's hedges, trees and verge, and its junctions' and bus bay's furniture. `c` is the props context (props.ts). Null on a farm without an A-road. */
export function buildARoadProps(c: BuildContext): { group: THREE.Group, hedgeSwap: HedgeSwap, road: Road } | null {
  const { scene, layout, heights, fixedBox, random } = c;
  const net = roadNetwork(layout);
  const a = net.road('aRoad');
  if (!a) return null;
  const group = new THREE.Group();
  group.name = 'junctions';
  const gaps = aRoadGaps(net, a, layout);
  const { near, far } = layHedges(c, a, laneHedgeRuns(a, gaps), 'aRoadHedgesFar', A_ROAD_HEDGE_HEIGHT);
  tintFarHedges(scene.getObjectByName('farLand'), leafTint(modelScene(c.models, 'hedge'))); // the hedges that carry on from these past the road's end (#1539)

  // Hedgerow trees, oaks and ash alternately, in the hedge line with a trunk collider each: where they stand is lanePlaces.ts, which the farm's list reads (#1228).
  laneTreesAt(c, laneTreeSpots(a, random, gaps));
  buildVerge(c, a, (s: number, side: number) => gaps.some((g) => Math.abs(s - g.s) < g.half + 1 && (g.side === undefined || g.side === side)));

  // Cat's eyes: a twin-lens stud in the middle of the road every `eyes` m, flush with the tarmac, in tiles so the far ones are culled.
  const body = new THREE.BoxGeometry(0.16, 0.025, 0.2);
  const lens = new THREE.MeshStandardMaterial({ color: 0xf2f2e8, roughness: 0.25, metalness: 0.5 });
  const lift = (a.lift ?? 0.07) + 0.02 + (a.camber ?? 0);
  const eyes = catsEyes(a, a.eyes ?? 18, junctionBreaks(net, a)).map((e) => matrixAt(e.x, heights.heightAt(e.x, e.z) + lift, e.z, e.yaw, 1));
  const stud = tiledInstances(body, lens, eyes, { name: 'catsEyes', receiveShadow: false });
  scene.add(stud);

  // The junctions' furniture.
  const proto: Partial<Record<string, () => THREE.Group>> = {
    giveWay: () => signs.buildGiveWaySign(),
    gritHeap: () => furniture.buildGritHeap(),
  };
  const fittings = junctionFittings(junctionSites(net, layout.junctions));
  // Every direction sign's face is on one sheet, and they are drawn together at the end (#1532).
  const directions = directionSignsOf(net, layout);
  const flagFaces = new Map(fittings.flatMap((f) => (f.place ? [[f.site, placeFlagFaces(f.site, f.place)] as const] : [])));
  const sheet = printSigns([...directions.flatMap((d) => d.faces), ...[...flagFaces.values()].flat()]);
  const parts: SignParts[] = [];
  const stood = (p: SignParts, x: number, y: number, z: number, yaw: number): void => {
    const m = matrixAt(x, y, z, yaw, 1);
    parts.push({ printed: p.printed.applyMatrix4(m), steel: p.steel.applyMatrix4(m) });
  };
  for (const f of fittings) {
    const flag = f.kind === 'placeFlag' ? flagFaces.get(f.site) : null;
    if (flag) {
      stood(standFlag(...flag, sheet, PLACE_FLAG_FOOT), f.x, heights.heightAt(f.x, f.z), f.z, f.yaw);
      fixedBox(f.x, heights.heightAt(f.x, f.z) + 1.1, f.z, 0.07, 1.1, 0.07, 0);
      continue;
    }
    const obj = f.kind === 'fingerpost'
      ? signs.buildFingerpostArms(random, [{ lines: f.lines, yaw: 0 }])
      : f.kind === 'gritBin' ? buildGritBin({ id: f.site, ground: groundAbout(heights.heightAt, f, SIGN_FOOT) }) : made(proto[f.kind], f.kind);
    obj.position.set(f.x, heights.heightAt(f.x, f.z) - SIGN_FOOT, f.z);
    obj.rotation.y = f.yaw;
    group.add(obj);
    const high = f.kind === 'gritBin' ? 0.35 : f.kind === 'gritHeap' ? 0 : 1.1;
    if (high > 0) fixedBox(f.x, heights.heightAt(f.x, f.z) + high, f.z, f.kind === 'gritBin' ? 0.5 : 0.07, high, f.kind === 'gritBin' ? 0.32 : 0.07, f.kind === 'gritBin' ? f.yaw : 0);
  }
  // The bus bay's bus stop flag, at its south end.
  const by = layByOf(a, layout.aRoadFittings.layBy);
  if (by) {
    const flag = busStopFlag('road', { times: true });
    flag.position.set(by.flag.x, heights.heightAt(by.flag.x, by.flag.z) - SIGN_FOOT, by.flag.z);
    flag.rotation.y = by.flag.yaw - Math.PI / 2; // at the traffic that stops there, not across the road (#1548)
    group.add(flag);
    fixedBox(by.flag.x, heights.heightAt(by.flag.x, by.flag.z) + 1.5, by.flag.z, FLAG_POST, 1.5, FLAG_POST); // listed as lanePlaces.ts `busStopThing` (#1228)
  }
  for (const d of directions) {
    const y = heights.heightAt(d.x, d.z);
    const grounds = d.posts.map((p) => heights.heightAt(p.x, p.z) - y);
    stood(standSign(d.faces, sheet, d.foot, d.posts.map((p, i) => ({ x: (i ? 1 : -1) * Math.hypot(p.x - d.x, p.z - d.z), ground: grounds[i] }))), d.x, y, d.z, d.yaw);
    for (const [i, p] of d.posts.entries()) fixedBox(p.x, y + grounds[i] + 1.1, p.z, 0.07, 1.1, 0.07, 0);
  }
  if (parts.length) group.add(signModel(joinSigns(parts), sheet, 'directionSigns'));
  scene.add(group);
  return { group, hedgeSwap: new HedgeSwap(near, far), road: a };
}

/** A junction's fitting made by its kind's maker; one with no maker throws, as calling the missing one did. */
function made(make: (() => THREE.Group) | undefined, kind: string): THREE.Group {
  if (!make) throw new TypeError(`no junction fitting called ${kind}`);
  return make();
}
